import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fixture,collect} from './chat-fixture.mjs';
import {createChatService} from '../server/chat/index.ts';
import {TestModelService} from '../server/core/testAdapters.ts';
import {createSuggestionService,parseSuggestions} from '../server/chat/suggestions.ts';
test('suggestion parsing keeps up to three short unique strings and rejects non-arrays',()=>{
 assert.deepEqual(parseSuggestions('추천:\n["안녕?","*고개를 끄덕인다*","안녕?","넷","다섯"]'),['안녕?','*고개를 끄덕인다*','넷']);
 assert.throws(()=>parseSuggestions('그냥 문장'));assert.throws(()=>parseSuggestions('[1,2]'));
});
test('suggestions need an assistant reply, use the chosen model once per message and are owner-only',async()=>{
 const f=await fixture();
 try{
  await collect(createChatService({...f,model:new TestModelService(['Sol이 웃는다.'],{inputTokens:2,outputTokens:2})},f.options).streamTurn(f.input()));
  let calls=0,seen;const model={async *stream(input){calls++;seen=input;yield {type:'delta',text:'["좋아요","*손을 흔든다*","다른 길로 가자"]'};yield {type:'usage',inputTokens:1,outputTokens:1};}};
  const service=createSuggestionService({db:f.db,model,safety:f.safety}),signal=new AbortController().signal;
  assert.deepEqual(await service.suggest(f.user.id,f.chat.id,'test',signal),['좋아요','*손을 흔든다*','다른 길로 가자']);
  assert.deepEqual(await service.suggest(f.user.id,f.chat.id,'test',signal),['좋아요','*손을 흔든다*','다른 길로 가자']);
  assert.equal(calls,1);assert.equal(seen.modelId,'test');assert.ok(!JSON.stringify(seen.messages).includes('PRIVATE_SYSTEM_DO_NOT_EXPOSE'));
  await assert.rejects(service.suggest(f.other.id,f.chat.id,'test',signal));
  const unsafe=createSuggestionService({db:f.db,model:{async *stream(){yield {type:'delta',text:'["UNSAFE"]'};}},safety:f.safety});
  await assert.rejects(unsafe.suggest(f.user.id,f.chat.id,'test',signal),error=>error.code==='FORBIDDEN');
 }finally{await f.db.close();}
});
