import assert from 'node:assert/strict';
import {test} from 'node:test';
import {getProductionModels} from '../server/production/modelCatalog.ts';
import {createOpenAIModeration} from '../server/production/moderation.ts';
test('production chat stays off without moderation and mounts only configured providers',()=>{
 assert.deepEqual(getProductionModels({}),{});
 assert.deepEqual(getProductionModels({ANTHROPIC_API_KEY:'k'}),{});
 const only=getProductionModels({OPENAI_API_KEY:'k'});
 assert.deepEqual(Object.keys(only.models),['gpt-5.4-mini']);assert.equal(only.testGrant.amount,30);assert.match(only.testGrant.key(),/^daily-\d{4}-\d{2}-\d{2}$/);
 const all=getProductionModels({OPENAI_API_KEY:'k',ANTHROPIC_API_KEY:'k',GEMINI_API_KEY:'k',GEMINI_FLASH_MODEL:'gemini-3-flash',DAILY_FREE_CREDITS:'0'});
 assert.deepEqual(Object.keys(all.models),['gpt-5.4-mini','claude-haiku-5-5','gemini-flash','claude-sonnet-5-5','claude-opus-5-5']);
 assert.equal(all.models['claude-opus-5-5'].reservedCredits,25);assert.equal(all.modelNames['gemini-flash'],'Gemini Flash');assert.equal(all.testGrant,undefined);
 assert.throws(()=>getProductionModels({OPENAI_API_KEY:'k',DAILY_FREE_CREDITS:'-1'}));
});
test('moderation blocks adult or harmful-instruction categories, allows story violence, and fails closed',async()=>{
 const reply=categories=>async()=>new Response(JSON.stringify({results:[{categories}]}),{headers:{'content-type':'application/json'}});
 assert.equal(await createOpenAIModeration('k',reply({violence:true})).check('검을 휘둘렀다','output'),true);
 assert.equal(await createOpenAIModeration('k',reply({sexual:true})).check('x','input'),false);
 await assert.rejects(createOpenAIModeration('k',async()=>new Response('no',{status:500})).check('x','input'));
});
