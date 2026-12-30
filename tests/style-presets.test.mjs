import test from 'node:test';
import assert from 'node:assert/strict';
import { assemblePrompt } from '../server/chat/engine/sceneBrief.ts';
import { getStylePreset, stylePresetIds } from '../server/models/stylePresets.ts';
import { createModelCatalog } from '../server/models/catalog.ts';
import { createChatService } from '../server/chat/index.ts';
import { getLocalModelRuntime } from '../server/product/modelRuntime.ts';
import { compareStyles, loadSeedScenarios } from '../server/models/styleComparison.ts';
import { TestModelService } from '../server/core/testAdapters.ts';
import { fixture, collect } from './chat-fixture.mjs';
import { storiesRoot } from '../scripts/seed/stories.ts';

const base = {
  mode: 'story',
  config: { systemPrompt: 'AUTHOR_PROMPT', outputRules: 'AUTHOR_RULES' },
  snapshot: {},
  memories: [],
  history: [],
  content: '안녕',
  maxTokens: 8000,
};

test('a style preset reaches only the platform system message, after the platform rules', () => {
  const plain = assemblePrompt(base),
    styled = assemblePrompt({ ...base, style: 'STYLE_PRESET_TEXT' });
  assert.equal(styled.messages[0].role, 'system');
  assert.ok(styled.messages[0].content.startsWith(plain.messages[0].content));
  assert.match(styled.messages[0].content, /STYLE_PRESET_TEXT/);
  assert.ok(!JSON.stringify(styled.messages.slice(1)).includes('STYLE_PRESET_TEXT'));
  assert.ok(
    !styled.messages[0].content.includes('AUTHOR_PROMPT'),
    'author text never enters the system role',
  );
  assert.deepEqual(styled.messages.slice(1), plain.messages.slice(1));
});

test('presets are named, Korean, defer to the work format and keep the user in control', () => {
  assert.ok(stylePresetIds.length >= 3);
  for (const id of stylePresetIds) {
    const text = getStylePreset(id);
    assert.match(text, /작품의 출력 규칙/);
    assert.match(text, /사용자/);
    assert.ok(text.length < 2000, id);
  }
  assert.throws(() => getStylePreset('missing'));
  assert.throws(() => getStylePreset('constructor'));
});

test('each turn uses the style of the model chosen for that turn', async () => {
  const f = await fixture();
  try {
    const seen = [];
    const model = (name) => ({
      async *stream({ messages }) {
        seen.push([name, messages[0].content]);
        yield { type: 'delta', text: 'ok' };
        yield { type: 'usage', inputTokens: 1, outputTokens: 1 };
      },
    });
    const policy = (style) => ({
      maxContextTokens: 4000,
      maxOutputCharacters: 8000,
      reservedCredits: 1,
      actualCredits: () => 1,
      style,
    });
    const catalog = createModelCatalog({
      a: { name: 'A', model: model('a'), policy: policy('STYLE_A') },
      b: { name: 'B', model: model('b'), policy: policy('STYLE_B') },
    });
    const service = createChatService(
      { ...f, model: catalog.model },
      { ...f.options, models: catalog.models },
    );
    await collect(
      service.streamTurn({
        ...f.input('1'),
        body: { content: 'hello', parentMessageId: null, model: 'b' },
      }),
    );
    assert.deepEqual(
      seen.map(([name]) => name),
      ['b'],
    );
    assert.match(seen[0][1], /STYLE_B/);
    assert.doesNotMatch(seen[0][1], /STYLE_A/);
  } finally {
    await f.db.close();
  }
});

test('local multi-model config picks presets by name and rejects unknown presets', async () => {
  const entry = (style) => ({
    name: '모델',
    style,
    modelId: 'gpt-5.4-mini',
    timeoutMs: 20000,
    maxOutputTokens: 800,
    policy: {
      maxContextTokens: 8000,
      maxOutputCharacters: 4000,
      reservedCredits: 1,
      actualCredits: () => 1,
    },
  });
  const safety = {
    id: 'test-only-policy',
    async check() {
      return true;
    },
  };
  const env = { LOCAL_LIVE_MODEL: '1', OPENAI_API_KEY: 'server-test-key' };
  const result = await getLocalModelRuntime(env, async () => ({
    createOptions: () => ({ safety, models: { serial: entry(stylePresetIds[0]) } }),
  }));
  assert.equal(result.models.serial.style, getStylePreset(stylePresetIds[0]));
  await assert.rejects(
    getLocalModelRuntime(env, async () => ({
      createOptions: () => ({ safety, models: { serial: entry('missing') } }),
    })),
  );
});

test('style comparison runs every scenario on every model and writes a side-by-side report', async () => {
  const scenarios = await loadSeedScenarios(storiesRoot);
  assert.ok(scenarios.length >= 2);
  for (const scenario of scenarios) assert.ok(scenario.content.trim() && scenario.title);
  const policy = (style) => ({
    maxContextTokens: 16000,
    maxOutputCharacters: 4000,
    reservedCredits: 1,
    actualCredits: () => 1,
    style,
  });
  const seen = [];
  const model = (label) => ({
    async *stream(input) {
      seen.push(input.messages[0].content);
      yield* new TestModelService([`${label} 답변`], { inputTokens: 3, outputTokens: 2 }).stream(
        input,
      );
    },
  });
  const catalog = createModelCatalog({
    x: { name: '모델 X', model: model('X'), policy: policy('STYLE_X') },
    y: { name: '모델 Y', model: model('Y'), policy: policy('STYLE_Y') },
  });
  const report = await compareStyles({ scenarios: scenarios.slice(0, 2), ...catalog });
  assert.equal(seen.length, 4);
  assert.equal(seen.filter((text) => text.includes('STYLE_X')).length, 2);
  for (const text of ['모델 X', '모델 Y', 'X 답변', 'Y 답변', scenarios[0].title])
    assert.match(report, new RegExp(text));
  assert.ok(
    !report.includes('PRIVATE') && !report.includes(scenarios[0].systemPrompt),
    'private work settings stay out of the report',
  );
});
