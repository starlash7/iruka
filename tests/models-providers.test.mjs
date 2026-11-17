import test from 'node:test';
import assert from 'node:assert/strict';
import {createModelRuntime} from '../server/models/index.ts';
import {options,input,collect} from './models-fixtures/responses.mjs';
// Synthetic, documented Anthropic Messages and Gemini streamGenerateContent SSE shapes. No live calls.
const sse=(frames,named)=>new Response(frames.map(f=>`${named?`event: ${f.type}\n`:''}data: ${JSON.stringify(f)}\n\n`).join(''),{headers:{'content-type':'text/event-stream'}});
const claudeFrames=(stop='end_turn')=>[
 {type:'message_start',message:{id:'msg_fixture',usage:{input_tokens:30,cache_read_input_tokens:10,output_tokens:1}}},
 {type:'content_block_start',index:0,content_block:{type:'text',text:''}},{type:'ping'},
 {type:'content_block_delta',index:0,delta:{type:'text_delta',text:'안녕'}},{type:'content_block_delta',index:0,delta:{type:'text_delta',text:'하세요'}},
 {type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:stop},usage:{output_tokens:8}},{type:'message_stop'},
];
const geminiFrames=(finish='STOP')=>[
 {candidates:[{content:{role:'model',parts:[{text:'안녕'}]}}]},
 {candidates:[{content:{role:'model',parts:[{text:'하세요'}]},finishReason:finish}],usageMetadata:{promptTokenCount:40,candidatesTokenCount:6,thoughtsTokenCount:2,totalTokenCount:48}},
];
const runtime=(provider,modelId,fetch)=>createModelRuntime({...options(fetch),provider,modelId});
test('Claude request moves system text out of messages and returns text with token totals',async()=>{
 let request;const r=runtime('anthropic','claude-sonnet-5-5',async(url,init)=>{request={url,init};return sse(claudeFrames(),true);});
 const result=await collect(r.model.stream(input()));
 assert.equal(request.url,'https://api.anthropic.com/v1/messages');assert.equal(request.init.headers['x-api-key'],'fixture-key-not-a-secret');
 const body=JSON.parse(request.init.body);assert.equal(body.model,'claude-sonnet-5-5');assert.equal(body.system,'Private setting + lore + memory');
 assert.deepEqual(body.messages,[{role:'assistant',content:'Selected branch only'},{role:'user',content:'Continue'}]);assert.equal(body.max_tokens,100);assert.equal(body.tools,undefined);
 assert.equal(result.filter(e=>e.type==='delta').map(e=>e.text).join(''),'안녕하세요');assert.deepEqual(result.at(-1),{type:'usage',inputTokens:40,outputTokens:8});
});
test('Gemini request uses systemInstruction and model role and counts thinking tokens as output',async()=>{
 let request;const r=runtime('gemini','gemini-2.5-flash',async(url,init)=>{request={url,init};return sse(geminiFrames(),false);});
 const result=await collect(r.model.stream(input()));
 assert.match(request.url,/\/models\/gemini-2\.5-flash:streamGenerateContent\?alt=sse$/);assert.equal(request.init.headers['x-goog-api-key'],'fixture-key-not-a-secret');
 const body=JSON.parse(request.init.body);assert.deepEqual(body.systemInstruction,{parts:[{text:'Private setting + lore + memory'}]});
 assert.deepEqual(body.contents.map(c=>c.role),['model','user']);assert.equal(body.generationConfig.maxOutputTokens,100);
 assert.equal(result.filter(e=>e.type==='delta').map(e=>e.text).join(''),'안녕하세요');assert.deepEqual(result.at(-1),{type:'usage',inputTokens:40,outputTokens:8});
});
for(const [provider,modelId,response] of [
 ['anthropic','claude-sonnet-5-5',()=>sse(claudeFrames('max_tokens'),true)],['anthropic','claude-sonnet-5-5',()=>sse([...claudeFrames().slice(0,4),{type:'error',error:{message:'PROVIDER_SECRET'}}],true)],
 ['anthropic','claude-sonnet-5-5',()=>sse(claudeFrames().slice(0,-1),true)],['gemini','gemini-2.5-flash',()=>sse(geminiFrames('SAFETY'),false)],
 ['gemini','gemini-2.5-flash',()=>sse(geminiFrames().slice(0,1),false)],['gemini','gemini-2.5-flash',()=>sse([{promptFeedback:{blockReason:'SAFETY'}}],false)],
])test(`${provider} incomplete, blocked or failed streams fail closed without provider detail`,async()=>{
 const r=runtime(provider,modelId,async()=>response());
 await assert.rejects(collect(r.model.stream(input())),error=>error.code==='SERVICE_UNAVAILABLE'&&!JSON.stringify(error).includes('PROVIDER_SECRET'));
});
test('provider and model ids are validated before any transport',()=>{
 let calls=0;const fetch=async()=>{calls++;};
 for(const [provider,modelId] of [['anthropic','gpt-5.4-mini'],['gemini','claude-sonnet-5-5'],['openai','claude-sonnet-5-5'],['other','x'],['anthropic','claude-../x'],['gemini','gemini-2.5/../x']])
  assert.throws(()=>runtime(provider,modelId,fetch),{code:'SERVICE_UNAVAILABLE'});
 assert.equal(calls,0);
});
