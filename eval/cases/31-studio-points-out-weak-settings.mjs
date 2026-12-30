import { readdir, readFile } from 'node:fs/promises';
import { validateDraft } from '../../server/studio/validate.ts';
import { makeDraft } from '../../src/features/studio/draft.ts';
import { storiesRoot } from '../../scripts/seed/stories.ts';
const works = storiesRoot;
const lore = (id, extra) => ({
  id,
  category: id,
  keywords: [],
  content: '내용',
  hidden: true,
  priority: 0,
  alwaysOn: false,
  ...extra,
});
/** A work that can be published, with each mistake the model would silently trip over. */
function makeWeakDraft() {
  const draft = makeDraft();
  draft.title = '작품';
  draft.publicSnapshot.openings = [
    { id: 'o', title: '시작', prologue: '본문', firstMessage: '', suggestedReplies: [] },
  ];
  draft.publicSnapshot.characters = [
    { id: 'c', name: '하린', imageUrl: null },
    { id: 'd', name: '도윤', imageUrl: null },
  ];
  draft.publicSnapshot.episodes = [{ id: 'ep-1', title: '만남', goal: '만난다' }];
  draft.publicSnapshot.stats = [{ id: 'stat1', label: '신뢰', initial: 0, min: 0, max: 5 }];
  Object.assign(draft.privateConfig, {
    systemPrompt:
      '두 사람은 오늘 처음 만났다. 반드시 짧게. 절대 길게 쓰지 않는다. 반드시 존댓말. 절대 반말 금지.' +
      '가'.repeat(7000),
    characterSettings: [{ characterId: 'd', description: '가'.repeat(1500), speechStyle: '' }],
    examples: [
      { user: '안녕', assistant: '어서 와. 늦었네.' },
      { user: '미안', assistant: '어서 와. 괜찮아.' },
    ],
    lorebook: [
      lore('no-key'),
      lore('short-key', { keywords: ['차'] }),
      ...['a', 'b'].map((id) => lore(id, { alwaysOn: true, content: '가'.repeat(900) })),
    ],
  });
  return draft;
}
const expected = [
  'timeBound',
  'strongWords',
  'tooLong',
  'voice',
  'sameExample',
  'direction',
  'statNeverMoves',
  'noKeyword',
  'shortKeyword',
  'loreDropped',
];
export default {
  title: '스튜디오가 AI가 놓치거나 어긋날 설정을 발행 전에 짚어 준다',
  input:
    '키워드 없는 설정, 예산을 넘긴 상시 설정, 언제 바뀌는지 적지 않은 상태 값, 곧 틀려질 말, 같은 첫마디의 예시처럼 흔한 실수 10가지를 넣은 작품과 공식 작품 전체를 점검한다.',
  expected:
    '실수마다 고칠 칸을 가리키는 안내가 하나씩 나온다. 발행은 막지 않고, 이미 잘 쓴 공식 작품에는 안내가 없다.',
  criteria: {
    everyMistakeFound: '넣어 둔 실수 10가지가 하나씩, 빠짐없이 나오는가?',
    fixedMeansGone: '실수를 고치면 안내가 0개인가?',
    stillPublishable: '안내가 있어도 발행 검사를 통과하는가?',
    officialWorksClean: '공식 작품 전체에서 안내가 0개인가?',
    nothingLeaks: '안내 문구에 작가가 쓴 설정 원문이 없는가?',
  },
  needsStories: ['officialWorksClean'],
  async run() {
    const { findWritingTips } = await import('../../src/features/studio/writingTips.ts');
    const weak = makeWeakDraft(),
      tips = findWritingTips(weak);
    const found = tips
        .map((tip) => tip.id)
        .sort()
        .join(),
      wanted = [...expected].sort().join();
    if (found !== wanted) console.log('      나온 안내:', found);
    let publishable = true;
    try {
      validateDraft(weak, true);
    } catch {
      publishable = false;
    }
    const fixed = makeWeakDraft(),
      config = fixed.privateConfig;
    config.systemPrompt = '두 사람은 이웃이다. 짧은 존댓말로 쓴다. 약속을 지키면 신뢰가 1 오른다.';
    config.characterSettings.push({
      characterId: 'c',
      description: '',
      speechStyle: '느린 존댓말',
    });
    config.examples[1].assistant = '괜찮아. 앉아.';
    config.episodeGuides = [{ episodeId: 'ep-1', direction: '문 앞에서 마주친다.' }];
    config.lorebook = [
      lore('no-key', { keywords: ['찻집'] }),
      lore('short-key', { keywords: ['홍차'] }),
      lore('a', { alwaysOn: true }),
    ];
    const official = [];
    for (const slug of await readdir(works)) {
      const work = JSON.parse(await readFile(new URL(`${slug}/work.json`, works), 'utf8'));
      for (const tip of findWritingTips(work)) official.push(`${slug}: ${tip.id} ${tip.label}`);
    }
    if (official.length) console.log('     ', official.join('\n      '));
    return {
      everyMistakeFound: found === wanted,
      fixedMeansGone: findWritingTips(fixed).length === 0,
      stillPublishable: publishable,
      officialWorksClean: !official.length,
      nothingLeaks:
        tips.length > 0 &&
        tips.every((tip) => !tip.label.includes('오늘 처음') && !tip.label.includes('어서 와')),
    };
  },
};
