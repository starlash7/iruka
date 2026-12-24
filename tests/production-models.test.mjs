import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getProductionModels } from '../server/production/modelCatalog.ts';
import { createOpenAIModeration } from '../server/production/moderation.ts';
const lineup = [
  'claude-haiku-5-5',
  'gpt-5.4-mini',
  'gemini-flash',
  'claude-sonnet-5-5',
  'gemini-pro',
  'claude-opus-5-5',
];
test('production lists every model but mounts only configured providers behind moderation', () => {
  for (const env of [{}, { ANTHROPIC_API_KEY: 'k' }]) {
    const off = getProductionModels(env);
    assert.equal(off.testGrant.amount, 30);
    assert.deepEqual(Object.keys(off.models), lineup);
    assert.deepEqual(off.availableModelIds, []);
    assert.equal(off.model, undefined);
    assert.equal(off.safety, undefined);
  }
  const only = getProductionModels({ OPENAI_API_KEY: 'k' });
  assert.deepEqual(Object.keys(only.models), lineup);
  assert.deepEqual(only.availableModelIds, [], 'GPT is paused while its balance is empty');
  assert.equal(only.testGrant.amount, 30);
  assert.match(only.testGrant.key(), /^daily-\d{4}-\d{2}-\d{2}$/);
  const all = getProductionModels({
    OPENAI_API_KEY: 'k',
    ANTHROPIC_API_KEY: 'k',
    GEMINI_API_KEY: 'k',
    GEMINI_FLASH_MODEL: 'gemini-3-flash',
    DAILY_FREE_CREDITS: '0',
  });
  assert.deepEqual(all.availableModelIds, [
    'claude-haiku-5-5',
    'gemini-flash',
    'claude-sonnet-5-5',
    'claude-opus-5-5',
  ]);
  assert.equal(all.models['claude-opus-5-5'].reservedCredits, 25);
  assert.equal(all.modelNames['gemini-flash'], 'Gemini Flash');
  assert.equal(all.testGrant, undefined);
  assert.throws(() => getProductionModels({ OPENAI_API_KEY: 'k', DAILY_FREE_CREDITS: '-1' }));
});
test('moderation blocks adult or harmful-instruction categories, allows story violence, and fails closed', async () => {
  const reply = (categories) => async () =>
    new Response(JSON.stringify({ results: [{ categories }] }), {
      headers: { 'content-type': 'application/json' },
    });
  assert.equal(
    await createOpenAIModeration('k', reply({ violence: true })).check('검을 휘둘렀다', 'output'),
    true,
  );
  assert.equal(
    await createOpenAIModeration('k', reply({ sexual: true })).check('x', 'input'),
    false,
  );
  await assert.rejects(
    createOpenAIModeration('k', async () => new Response('no', { status: 500 })).check(
      'x',
      'input',
    ),
  );
});
