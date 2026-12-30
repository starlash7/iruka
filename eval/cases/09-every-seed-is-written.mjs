import { readFile } from 'node:fs/promises';
import { types, completed } from '../world.mjs';
import { storiesRoot } from '../../scripts/seed/stories.ts';
// Phrases the draft generator put into every work. The two commissioned originals were written by hand in another layout.
const placeholders = [
  '캐릭터답게 생생한 말투',
  '이 이야기의 결말이 되었다',
  '안녕하세요. 여기는 어디죠?',
  '플레이어가 이 목표를 이야기 속에서 이루면 회차를 마친다',
  '마지막 회차를 마친다',
  '이야기는 한 장을 덮는다',
  '플레이어가 막 이 상황에 들어선 순간에서 시작한다',
];
// Their stat-ruled endings are all walked by case 07, and the English editions by case 22.
const featured = ['moonless-palace', 'villainess-tea', 'last-train-dungeon'].flatMap((slug) => [
  slug,
  `${slug}-en`,
]);
const originals = ['office-romance', '2096-deletion'];
const words = (text) => (text ?? '').replace(/\s/g, '').length;
export default {
  title: '모든 시드 작품이 틀 문장 없이 저마다의 원고를 갖고, 모든 갈림길이 결말 글로 끝난다',
  input: '시드 작품 28개의 원고를 읽고, 회차가 있는 작품은 갈림길마다 한 번씩 끝까지 간다.',
  expected:
    '틀 문장이 없고, 말투가 서로 다르고, 회차 지침과 결말 글이 충분히 길고, 어느 길로 가도 결말 글이 보인다. 추천 답변 방향이 작품마다 따로 쓰여 있다.',
  criteria: {
    allWorksRead: '원고 28개를 모두 읽었는가?',
    noPlaceholders: '모든 원고에 틀 문장이 0개인가?',
    charactersWritten:
      '손으로 쓴 원작 2개를 뺀 26개에서 모든 인물의 소개와 말투가 각각 공백 빼고 40자 이상인가?',
    voicesDiffer: '26개 작품의 말투 설정이 모두 서로 다른가?',
    guidesWritten: '모든 회차에 공백 빼고 120자 이상의 진행 지침이 있는가?',
    endingsWritten: '26개 작품의 모든 결말 글이 공백 빼고 100자 이상인가?',
    conditionsNotLabels: '결말 조건이 선택지 문구와 같은 결말이 0개인가?',
    openingHasScene: '26개 작품의 첫 메시지에 지문과 인물 대사가 모두 있고 추천 답변이 3개인가?',
    everyWorkEnds: '손으로 쓴 원작 2개를 뺀 26개 작품 모두에 회차와 결말이 있는가?',
    everyEndingReached:
      '07번과 22번이 보는 6개를 뺀 20개 작품의 모든 결말이 갈림길 가운데 하나에서 나오는가?',
    everyRouteEnds: '모든 갈림길이 결말 하나와 그 글로 끝나는가?',
    directionsWritten:
      '26개 작품의 모든 회차에(회차가 없으면 작품에) 추천 답변 방향이 3개씩 있는가?',
    directionsDiffer: '추천 답변 방향이 모두 서로 다른가?',
  },
  needsStories: [
    'noPlaceholders',
    'charactersWritten',
    'voicesDiffer',
    'guidesWritten',
    'endingsWritten',
    'conditionsNotLabels',
    'directionsWritten',
    'directionsDiffer',
  ],
  async run(world) {
    const all = await Promise.all(
      world.works.map(async ({ slug }) => {
        const text = await readFile(new URL(`${slug}/work.json`, storiesRoot), 'utf8');
        return { slug, text, ...JSON.parse(text) };
      }),
    );
    const written = all.filter((work) => !originals.includes(work.slug)),
      problems = [];
    const every = (list, check) =>
      list.map((work) => check(work) || (problems.push(work.slug), false)).every(Boolean);
    const wrong = [],
      reached = new Set();
    let count = 0,
      routes = 0;
    for (const work of written.filter((item) => item.publicSnapshot.episodes?.length)) {
      const { episodes } = work.publicSnapshot,
        fork = episodes.findIndex((item) => item.choice);
      for (const option of fork < 0 ? [null] : episodes[fork].choice.options) {
        routes++;
        const chat = await world.reader(`case-09-${++count}`).open(work.slug),
          turns = [];
        for (const episode of fork < 0 ? episodes : episodes.slice(0, fork + 1))
          turns.push(
            await chat.say('다음 장면을 읽는다', `장면이 이어진다.\n{{episode:${episode.id}}}`),
          );
        if (option) {
          turns.push(await chat.say(option.label, '고른 길로 들어선다.'));
          turns.push(await chat.say('끝까지 간다', `마지막 장면이다.\n{{episode:${option.next}}}`));
        }
        const ended = types(turns.at(-1), 'ending').map((event) => event.endingId),
          view = await chat.view();
        const shown = view.messages.find((item) => item.id === view.chat.activeMessageId)?.ending
            ?.text,
          ending = work.privateConfig.endings.find((item) => item.id === ended[0]);
        ended.forEach((id) => reached.add(`${work.slug}:${id}`));
        if (!turns.every(completed) || ended.length !== 1 || !shown || shown !== ending?.text)
          wrong.push(`${work.slug}:${option?.id ?? '끝'}→${ended}`);
      }
    }
    const voices = written.flatMap((work) =>
      work.privateConfig.characterSettings.map((item) => item.speechStyle),
    );
    const directionsOf = (work) =>
      work.publicSnapshot.episodes?.length
        ? work.publicSnapshot.episodes.map(
            (item) =>
              work.privateConfig.episodeGuides.find((g) => g.episodeId === item.id)?.suggestions ??
              [],
          )
        : [work.privateConfig.suggestions ?? []];
    const directions = written.flatMap((work) => directionsOf(work).flat());
    const answers = {
      allWorksRead: all.length === 28 && written.length === 26,
      noPlaceholders: every(all, (work) => placeholders.every((text) => !work.text.includes(text))),
      charactersWritten: every(written, (work) =>
        work.publicSnapshot.characters.every((item) => {
          const set = work.privateConfig.characterSettings.find((s) => s.characterId === item.id);
          return words(set?.description) >= 40 && words(set?.speechStyle) >= 40;
        }),
      ),
      voicesDiffer: new Set(voices).size === voices.length,
      guidesWritten: every(written, (work) =>
        (work.publicSnapshot.episodes ?? []).every(
          (item) =>
            words(
              work.privateConfig.episodeGuides.find((g) => g.episodeId === item.id)?.direction,
            ) >= 120,
        ),
      ),
      endingsWritten: every(written, (work) =>
        work.privateConfig.endings.every((item) => words(item.text) >= 100),
      ),
      conditionsNotLabels: every(all, (work) => {
        const labels = (work.publicSnapshot.episodes ?? []).flatMap((item) =>
          (item.choice?.options ?? []).map((o) => o.label),
        );
        return work.privateConfig.endings.every((item) => !labels.includes(item.condition));
      }),
      openingHasScene: every(written, (work) =>
        work.publicSnapshot.openings.every(
          (item) =>
            /^\*.+\*$/m.test(item.firstMessage) &&
            /^@.+@/m.test(item.firstMessage) &&
            item.suggestedReplies.length === 3,
        ),
      ),
      everyWorkEnds: every(
        written,
        (work) => work.publicSnapshot.episodes?.length > 0 && work.privateConfig.endings.length > 0,
      ),
      everyEndingReached: every(
        written.filter((work) => !featured.includes(work.slug)),
        (work) =>
          work.privateConfig.endings.every((item) => reached.has(`${work.slug}:${item.id}`)),
      ),
      everyRouteEnds: routes > 0 && !wrong.length,
      directionsWritten: every(written, (work) =>
        directionsOf(work).every(
          (list) => list.length === 3 && list.every((text) => words(text) >= 5),
        ),
      ),
      directionsDiffer: directions.length > 0 && new Set(directions).size === directions.length,
    };
    if (problems.length || wrong.length)
      console.log('      고칠 작품:', [...new Set(problems)].join(', '), wrong);
    return answers;
  },
};
