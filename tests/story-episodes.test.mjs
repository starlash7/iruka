import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,collect} from './chat-fixture.mjs';
import {createChatService} from '../server/chat/index.ts';
import {createReaderService} from '../server/chat/reader.ts';
import {episodeProgress} from '../src/shared/episodes.ts';
import {postprocessOutput} from '../server/chat/postprocess.ts';
import {validateDraft} from '../server/studio/validate.ts';
import {makeDraft} from '../src/features/studio/draft.ts';

const episodes=[{id:'e1',title:'입궁',goal:'상궁을 만난다'},{id:'e2',title:'독이 든 차',goal:'단서를 찾는다'}];

test('episode progress follows completed ids in author order',()=>{
 assert.deepEqual(episodeProgress(episodes,[]).current,episodes[0]);
 assert.equal(episodeProgress(episodes,['e2']).index,0,'skipping ahead does not count');
 assert.equal(episodeProgress(episodes,['e1']).current.id,'e2');
 assert.equal(episodeProgress(episodes,['e1','e2']).finished,true);
 assert.equal(episodeProgress([],[]).finished,false);
});

test('only the current episode marker is accepted and hidden from text',()=>{
 const current={id:'e1',title:'입궁'};
 assert.deepEqual(postprocessOutput('끝 {{episode:e1}}',{episode:current}),{text:'끝',images:[],statuses:[],endings:[],episodes:[{episodeId:'e1',title:'입궁'}]});
 assert.deepEqual(postprocessOutput('끝 {{episode:e2}}',{episode:current}).episodes,[]);
 assert.deepEqual(postprocessOutput('끝 {{episode:e1}}').episodes,[]);
});

test('studio validates episodes and links hidden guides to them',()=>{
 const draft=makeDraft();draft.publicSnapshot.episodes=episodes;draft.privateConfig.episodeGuides=[{episodeId:'e1',direction:'상궁이 먼저 말을 건다'}];
 assert.equal(validateDraft(draft).publicSnapshot.episodes.length,2);
 draft.privateConfig.episodeGuides=[{episodeId:'missing',direction:'x'}];
 assert.throws(()=>validateDraft(draft));
 draft.privateConfig.episodeGuides=[];draft.publicSnapshot.episodes=[{id:'e1',title:'a',goal:'b',secret:'x'}];
 assert.throws(()=>validateDraft(draft));
});

test('a turn sees the current episode, completes it, and the reader view advances on that branch',async()=>{
 const f=await fixture({episodeGuides:[{episodeId:'e1',direction:'HIDDEN_EPISODE_DIRECTION'}]},{episodes});
 try{
  const prompts=[];
  const model={async *stream({messages}){prompts.push(JSON.stringify(messages));yield {type:'delta',text:'상궁이 고개를 끄덕인다. {{episode:e1}} {{episode:e2}}'};yield {type:'usage',inputTokens:1,outputTokens:1};}};
  const stream=createChatService({...f,model},f.options);
  const reader=createReaderService(f.db);
  const start=await reader.getView(f.user.id,f.chat.id);
  assert.deepEqual(start.episodes,episodes);
  const events=await collect(stream.streamTurn(f.input('one','안녕하세요',start.chat.activeMessageId)));
  assert.ok(prompts[0].includes('HIDDEN_EPISODE_DIRECTION')&&prompts[0].includes('{{episode:e1}}'),'current episode and marker reach the model');
  assert.deepEqual(events.filter(e=>e.type==='episode').map(e=>e.episodeId),['e1'],'only the current episode completes');
  const after=await reader.getView(f.user.id,f.chat.id);
  const done=after.messages.filter(m=>m.episode).map(m=>m.episode.id);
  assert.deepEqual(done,['e1']);
  assert.ok(!JSON.stringify(after).includes('HIDDEN_EPISODE_DIRECTION'),'guides stay private');
  await collect(stream.streamTurn(f.input('two','다음',after.chat.activeMessageId)));
  assert.ok(prompts[1].includes('독이 든 차'),'next turn is in episode 2');
 }finally{await f.db.close();}
});
