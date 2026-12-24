import { readFile } from 'node:fs/promises';
import { types, completed } from '../world.mjs';
// One route per ending: the option picked, the stat markers the model earns, and the ending the manuscript promises.
// Case 22 walks the same routes in the English editions.
export const routes = {
  'moonless-palace': [
    ['tell-king', 'clue', 3, 'truth'],
    ['tell-king', 'clue', 2, 'unfinished'],
    ['go-alone', 'clue', 0, 'shadow-deal'],
  ],
  'villainess-tea': [
    ['stay', 'trust', 3, 'end-stay'],
    ['stay', 'trust', 2, 'end-stay-cold'],
    ['leave', 'fame', 2, 'end-leave'],
    ['leave', 'fame', 1, 'end-leave-quiet'],
  ],
  'last-train-dungeon': [
    ['up', 'bond', 3, 'end-up'],
    ['up', 'bond', 2, 'end-up-alone'],
    ['down', 'pass', 2, 'end-down'],
    ['down', 'pass', 1, 'end-down-lost'],
  ],
};
const placeholders = [
  '캐릭터답게 생생한 말투',
  '당신의 선택이 이 이야기의 결말이 되었다',
  '안녕하세요. 여기는 어디죠?',
  '플레이어가 이 목표를 이야기 속에서 이루면 회차를 마친다',
];
const words = (text) => text.replace(/\s/g, '').length;
export default {
  title: '먼저 보여줄 세 작품은 틀 문장 없이 모든 결말에 닿는다',
  input:
    '「달 없는 궁」「악역 영애는 차를 끓인다」「막차는 던전행」의 원고를 읽고, 결말마다 정해 둔 길로 한 번씩 끝까지 간다.',
  expected:
    '틀 문장이 없고, 말투·회차 지침·결말 글이 충분히 길고, 11개 길이 각각 약속한 결말로 끝난다.',
  criteria: {
    noPlaceholders: '세 원고에 틀 문장이 0개인가?',
    charactersWritten: '모든 인물의 소개와 말투가 각각 공백 빼고 40자 이상인가?',
    guidesWritten: '모든 회차에 공백 빼고 120자 이상의 진행 지침이 있는가?',
    endingsWritten: '모든 결말 글이 공백 빼고 100자 이상인가?',
    openingHasScene: '첫 메시지에 지문과 인물 대사가 모두 있고 추천 답변이 3개인가?',
    everyEndingCovered: '원고의 모든 결말이 길 목록에 있는가?',
    everyRouteEndsRight: '11개 길이 모두 약속한 결말과 그 글로 끝나는가?',
  },
  async run(world) {
    const works = await Promise.all(
      Object.keys(routes).map(async (slug) => [
        slug,
        await readFile(new URL(`../../seed/works/${slug}/work.json`, import.meta.url), 'utf8'),
      ]),
    );
    const all = works.map(([slug, text]) => ({ slug, text, ...JSON.parse(text) })),
      every = (check) => all.every(check);
    const wrong = [];
    let count = 0;
    for (const work of all)
      for (const [optionId, stat, amount, endingId] of routes[work.slug]) {
        const { episodes } = work.publicSnapshot,
          fork = episodes.findIndex((item) => item.choice),
          option = episodes[fork].choice.options.find((item) => item.id === optionId);
        // A fresh reader per route keeps every run inside the starting pearls.
        const chat = await world.reader(`case-07-${++count}`).open(work.slug),
          turns = [];
        for (let i = 0; i <= fork; i++)
          turns.push(
            await chat.say(
              `${i + 1}화를 읽는다`,
              `장면이 이어진다.${i === 0 && amount ? `\n{{stat:${stat}+${amount}}}` : ''}\n{{episode:${episodes[i].id}}}`,
            ),
          );
        turns.push(await chat.say(option.label, '고른 길로 들어선다.'));
        turns.push(await chat.say('끝까지 간다', `마지막 장면이다.\n{{episode:${option.next}}}`));
        const ended = types(turns.at(-1), 'ending')
            .map((event) => event.endingId)
            .join(),
          view = await chat.view(),
          shown = view.messages.find((item) => item.id === view.chat.activeMessageId)?.ending?.text;
        if (
          !turns.every(completed) ||
          ended !== endingId ||
          shown !== work.privateConfig.endings.find((item) => item.id === endingId)?.text
        )
          wrong.push(`${work.slug}:${endingId}→${ended}`);
      }
    if (wrong.length) console.log('      다르게 끝난 길:', wrong);
    return {
      noPlaceholders: every((work) => placeholders.every((text) => !work.text.includes(text))),
      charactersWritten: every((work) =>
        work.publicSnapshot.characters.every((item) => {
          const set = work.privateConfig.characterSettings.find((s) => s.characterId === item.id);
          return !!set && words(set.description) >= 40 && words(set.speechStyle) >= 40;
        }),
      ),
      guidesWritten: every((work) =>
        work.publicSnapshot.episodes.every(
          (item) =>
            words(
              work.privateConfig.episodeGuides.find((g) => g.episodeId === item.id)?.direction ??
                '',
            ) >= 120,
        ),
      ),
      endingsWritten: every((work) =>
        work.privateConfig.endings.every((item) => words(item.text) >= 100),
      ),
      openingHasScene: every((work) =>
        work.publicSnapshot.openings.every(
          (item) =>
            /^\*.+\*$/m.test(item.firstMessage) &&
            /^@.+@/m.test(item.firstMessage) &&
            item.suggestedReplies.length === 3,
        ),
      ),
      everyEndingCovered: every((work) =>
        work.privateConfig.endings.every((item) =>
          routes[work.slug].some((route) => route[3] === item.id),
        ),
      ),
      everyRouteEndsRight: count === 11 && !wrong.length,
    };
  },
};
