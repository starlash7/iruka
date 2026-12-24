import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, collect } from './chat-fixture.mjs';
import { createChatService } from '../server/chat/index.ts';
import { createReaderService } from '../server/chat/reader.ts';
import { episodeProgress, storyState, pickEnding } from '../src/shared/episodes.ts';
import { postprocessOutput } from '../server/chat/engine/postprocess.ts';
import { validateDraft } from '../server/studio/validate.ts';
import { createCommunityService } from '../server/community/index.ts';
import { makeDraft } from '../src/features/studio/draft.ts';

const episodes = [
  { id: 'e1', title: '입궁', goal: '상궁을 만난다' },
  { id: 'e2', title: '독이 든 차', goal: '단서를 찾는다' },
];

test('episode progress follows completed ids in author order', () => {
  assert.deepEqual(episodeProgress(episodes, []).current, episodes[0]);
  assert.equal(episodeProgress(episodes, ['e2']).index, 0, 'skipping ahead does not count');
  assert.equal(episodeProgress(episodes, ['e1']).current.id, 'e2');
  assert.equal(episodeProgress(episodes, ['e1', 'e2']).finished, true);
  assert.equal(episodeProgress([], []).finished, false);
});

test('only the current episode marker is accepted and hidden from text', () => {
  const current = { id: 'e1', title: '입궁' };
  assert.deepEqual(postprocessOutput('끝 {{episode:e1}}', { episode: current }), {
    text: '끝',
    epilogue: null,
    images: [],
    statuses: [],
    endings: [],
    episodes: [{ episodeId: 'e1', title: '입궁' }],
    stats: {},
  });
  assert.deepEqual(postprocessOutput('끝 {{episode:e2}}', { episode: current }).episodes, []);
  assert.deepEqual(postprocessOutput('끝 {{episode:e1}}').episodes, []);
});

test('studio validates episodes and links hidden guides to them', () => {
  const draft = makeDraft();
  draft.publicSnapshot.episodes = episodes;
  draft.privateConfig.episodeGuides = [{ episodeId: 'e1', direction: '상궁이 먼저 말을 건다' }];
  assert.equal(validateDraft(draft).publicSnapshot.episodes.length, 2);
  for (const suggestions of [['a', 'b', 'c', 'd'], ['가'.repeat(101)], [1]]) {
    draft.privateConfig.episodeGuides = [{ episodeId: 'e1', direction: '', suggestions }];
    assert.throws(() => validateDraft(draft));
  }
  draft.privateConfig.episodeGuides = [
    { episodeId: 'e1', direction: '', suggestions: ['상궁에게 묻는다', '', ''] },
  ];
  assert.deepEqual(validateDraft(draft).privateConfig.episodeGuides[0].suggestions, [
    '상궁에게 묻는다',
    '',
    '',
  ]);
  for (const suggestions of [['a', 'b', 'c', 'd'], ['가'.repeat(101)], 'a']) {
    draft.privateConfig.suggestions = suggestions;
    assert.throws(() => validateDraft(draft));
  }
  draft.privateConfig.suggestions = ['창밖을 본다'];
  assert.deepEqual(validateDraft(draft).privateConfig.suggestions, ['창밖을 본다']);
  delete draft.privateConfig.suggestions;
  draft.privateConfig.episodeGuides = [{ episodeId: 'missing', direction: 'x' }];
  assert.throws(() => validateDraft(draft));
  draft.privateConfig.episodeGuides = [];
  draft.publicSnapshot.episodes = [{ id: 'e1', title: 'a', goal: 'b', secret: 'x' }];
  assert.throws(() => validateDraft(draft));
});

test('a turn sees the current episode, completes it, and the reader view advances on that branch', async () => {
  const f = await fixture(
    { episodeGuides: [{ episodeId: 'e1', direction: 'HIDDEN_EPISODE_DIRECTION' }] },
    { episodes },
  );
  try {
    const prompts = [];
    const model = {
      async *stream({ messages }) {
        prompts.push(JSON.stringify(messages));
        yield { type: 'delta', text: '상궁이 고개를 끄덕인다. {{episode:e1}} {{episode:e2}}' };
        yield { type: 'usage', inputTokens: 1, outputTokens: 1 };
      },
    };
    const stream = createChatService({ ...f, model }, f.options);
    const reader = createReaderService(f.db);
    const start = await reader.getView(f.user.id, f.chat.id);
    assert.deepEqual(start.episodes, episodes);
    const events = await collect(
      stream.streamTurn(f.input('one', '안녕하세요', start.chat.activeMessageId)),
    );
    assert.ok(
      prompts[0].includes('HIDDEN_EPISODE_DIRECTION') && prompts[0].includes('{{episode:e1}}'),
      'current episode and marker reach the model',
    );
    assert.deepEqual(
      events.filter((e) => e.type === 'episode').map((e) => e.episodeId),
      ['e1'],
      'only the current episode completes',
    );
    const after = await reader.getView(f.user.id, f.chat.id);
    const done = after.messages.filter((m) => m.episode).map((m) => m.episode.id);
    assert.deepEqual(done, ['e1']);
    assert.ok(!JSON.stringify(after).includes('HIDDEN_EPISODE_DIRECTION'), 'guides stay private');
    await collect(stream.streamTurn(f.input('two', '다음', after.chat.activeMessageId)));
    assert.ok(prompts[1].includes('독이 든 차'), 'next turn is in episode 2');
  } finally {
    await f.db.close();
  }
});

const branching = [
  { id: 'a1', title: '입궁', goal: '상궁을 만난다' },
  {
    id: 'a2',
    title: '갈림길',
    goal: '진실을 듣는다',
    choice: {
      prompt: '어떻게 할까?',
      options: [
        { id: 'tell', label: '왕에게 고한다' },
        { id: 'alone', label: '혼자 해결한다', next: 'b1' },
      ],
    },
  },
  { id: 'k1', title: '왕의 편', goal: '왕을 설득한다', final: true },
  { id: 'b1', title: '홀로서기', goal: '증거를 모은다', final: true },
];
const stats = [{ id: 'trust', label: '신뢰도', initial: 1, min: 0, max: 3 }];

test('decision points wait for a choice, jump to the chosen route, and stats clamp', () => {
  let state = storyState(
    branching,
    [{ episodes: ['a1'] }, { episodes: ['a2'], stats: { trust: 5 } }],
    stats,
  );
  assert.equal(state.awaiting.id, 'a2');
  assert.equal(state.stats.trust, 3, 'clamped to max');
  assert.equal(
    storyState(branching, [{ episodes: ['a1', 'a2'] }, { episodes: ['k1'] }]).completed.includes(
      'k1',
    ),
    false,
    'no progress while a decision waits',
  );
  state = storyState(
    branching,
    [{ episodes: ['a1', 'a2'] }, { choice: { episodeId: 'a2', optionId: 'alone' } }],
    stats,
  );
  assert.equal(state.current.id, 'b1');
  state = storyState(
    branching,
    [
      { episodes: ['a1', 'a2'] },
      { choice: { episodeId: 'a2', optionId: 'tell' } },
      { episodes: ['k1'] },
    ],
    stats,
  );
  assert.equal(
    state.finished,
    true,
    'a final episode ends the story instead of flowing into another route',
  );
  const endings = [
    { id: 'truth', rule: { choices: ['tell'], stats: [{ id: 'trust', min: 2 }] } },
    { id: 'lonely', rule: { choices: ['alone'] } },
    { id: 'plain' },
  ];
  assert.equal(
    pickEnding(endings, { choices: [{ optionId: 'tell' }], stats: { trust: 2 } }).id,
    'truth',
  );
  assert.equal(
    pickEnding(endings, { choices: [{ optionId: 'tell' }], stats: { trust: 1 } }).id,
    'plain',
    'rule-less ending is the fallback',
  );
  assert.equal(pickEnding(endings, { choices: [{ optionId: 'alone' }], stats: {} }).id, 'lonely');
});

test('choosing by sending an option label routes the story and the server decides the ending', async () => {
  const endings = [
    {
      id: 'truth',
      title: '진실',
      condition: '',
      text: '',
      imageUrl: null,
      rule: { choices: ['tell'] },
    },
    {
      id: 'lonely',
      title: '고독',
      condition: '',
      text: '',
      imageUrl: null,
      rule: { choices: ['alone'] },
    },
  ];
  const f = await fixture({ endings }, { episodes: branching, stats });
  try {
    const replies = [
      '{{episode:a1}} {{stat:trust+1}}',
      '{{episode:a2}}',
      '결심했구나. {{ending:truth}}',
      '증거를 모았다. {{episode:b1}}',
    ];
    const prompts = [];
    const model = {
      async *stream({ messages }) {
        prompts.push(JSON.stringify(messages));
        yield { type: 'delta', text: replies.shift() };
        yield { type: 'usage', inputTokens: 1, outputTokens: 1 };
      },
    };
    const stream = createChatService({ ...f, model }, f.options),
      reader = createReaderService(f.db);
    let view = await reader.getView(f.user.id, f.chat.id);
    const turn = async (key, content) => {
      const events = await collect(
        stream.streamTurn(f.input(key, content, view.chat.activeMessageId)),
      );
      view = await reader.getView(f.user.id, f.chat.id);
      return events;
    };
    let events = await turn('t1', '안녕');
    assert.deepEqual(events.find((e) => e.type === 'story').stats, { trust: 1 });
    await turn('t2', '진실을 말해줘');
    assert.ok(prompts[1].includes('입궁') === false || prompts[1].includes('갈림길'));
    events = await turn('t3', '혼자 해결한다');
    assert.ok(prompts[2].includes('readerChose'), 'the model hears the decision');
    assert.deepEqual(events.find((e) => e.type === 'story').choice, {
      episodeId: 'a2',
      optionId: 'alone',
    });
    assert.equal(
      events.some((e) => e.type === 'ending'),
      false,
      'model ending markers are ignored when rules exist',
    );
    events = await turn('t4', '증거를 찾는다');
    assert.deepEqual(
      events.filter((e) => e.type === 'ending').map((e) => e.endingId),
      ['lonely'],
    );
    assert.equal(view.messages.find((m) => m.story?.choice)?.story.choice.optionId, 'alone');
    assert.deepEqual(view.stats, stats);
    const community = createCommunityService(f.db);
    const collection = await community.endingCollection(f.work.id, f.user.id);
    assert.deepEqual(
      collection.endings,
      [
        { id: 'truth', title: null, reached: false },
        { id: 'lonely', title: '고독', reached: true },
      ],
      'unreached endings stay ???',
    );
    assert.deepEqual(collection.visited.options, ['alone']);
    assert.equal((await community.endingCollection(f.work.id, null)).reached, 0);
    const insights = await community.workInsights(f.work.id, f.user.id);
    assert.equal(insights.plays, 1);
    assert.equal(insights.options.alone, 1);
    assert.equal(insights.endings.lonely, 1);
    assert.equal(insights.episodes.a1, 1);
    await assert.rejects(
      community.workInsights(f.work.id, f.other.id),
      'insights are creator-only',
    );
  } finally {
    await f.db.close();
  }
});

test('the client stream accepts episode and story events', async () => {
  const { validateChatEvent } = await import('../src/shared/stream.ts');
  assert.equal(
    validateChatEvent({
      type: 'episode',
      requestId: 'r',
      sequence: 1,
      episodeId: 'ep-1',
      title: '입궁',
    }).episodeId,
    'ep-1',
  );
  assert.deepEqual(
    validateChatEvent({
      type: 'story',
      requestId: 'r',
      sequence: 2,
      choice: null,
      stats: { clue: 1 },
    }).stats,
    { clue: 1 },
  );
  assert.throws(() =>
    validateChatEvent({ type: 'story', requestId: 'r', sequence: 3, stats: { clue: 'x' } }),
  );
});
