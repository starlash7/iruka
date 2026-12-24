import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { types, completed } from '../world.mjs';
import { routes } from './07-featured-works-are-written.mjs';
const hangul = /[가-힣]/,
  originals = Object.keys(routes);
// Lines Claude Haiku really wrote. The guard against leaking the author's notes blocks 64 letters in a row, which is only a dozen English words.
const spoken = {
  'moonless-palace-en': [
    'Two people check every bowl. Never go to the east palace at night. Never repeat what you hear in these halls. Someone has already broken the first one.',
  ],
  'villainess-tea-en': [
    '*Lily runs out to fetch the sweets and throws the shop door wide open.*',
    "@Ian@ You don't have to drink. Why didn't you tell me first?",
  ],
};
/** The parts a translation must not touch: ids, numbers and what leads where. */
const skeleton = (work) =>
  JSON.stringify({
    characters: work.publicSnapshot.characters.map((item) => item.id),
    openings: work.publicSnapshot.openings.map((item) => [item.id, item.suggestedReplies.length]),
    episodes: work.publicSnapshot.episodes.map(({ id, final, choice }) => [
      id,
      final,
      choice?.options.map((option) => [option.id, option.next]),
    ]),
    stats: work.publicSnapshot.stats.map(({ id, initial, min, max }) => [id, initial, min, max]),
    endings: work.privateConfig.endings.map(({ id, rule }) => [id, rule]),
    guides: work.privateConfig.episodeGuides.map((item) => [
      item.episodeId,
      item.suggestions.length,
    ]),
    settings: work.privateConfig.characterSettings.map((item) => item.characterId),
    examples: work.privateConfig.examples.length,
    statusLines: work.privateConfig.statusTemplate.split('\n').length,
  });
export default {
  title: '한국어를 모르는 독자도 영어판 세 편을 결말까지 읽는다',
  input:
    '「막차는 던전행」「악역 영애는 차를 끓인다」「달 없는 궁」 영어판의 원고를 읽고, 한국어판과 같은 길 11개로 끝까지 간다. 1화에서 추천 답변을 누른다.',
  expected:
    '독자에게 보이는 글과 작가 지침에 한글이 없고, 한국어판과 구조와 결말 규칙이 같으며, 모든 길이 약속한 영어 결말로 끝난다. 모델은 영어로 쓰라는 지시를 받고, 추천 답변도 장면의 언어를 따른다. 표지는 한국어 제목이 박힌 그림이 아니다.',
  criteria: {
    editionsExist: '대표작 세 편 모두 영어판이 있고 English 태그를 다는가?',
    noKorean: '원고와 그림 설명에 한글이 0자인가?',
    sameStory: '인물·회차·갈림길·상태 값·결말 규칙이 한국어판과 같은가?',
    everyRouteEndsRight: '모든 길이 약속한 결말과 그 글로 끝나는가?',
    toldToWriteEnglish: '모든 영어판의 대화 요청에 영어로 쓰라는 작품 지시가 들어 있는가?',
    styleYieldsLanguage: '모든 문체 설정이 작품이 정한 언어를 따르라고 하는가?',
    suggestionsFollowScene: '추천 답변 지시가 장면과 같은 언어를 요구하고 한국어로 못 박지 않는가?',
    spokenLinesPass: '실제 모델이 인물의 말로 쓴 문장이 비공개 글 유출로 막히지 않는가?',
    staysInStory: '새 영어판 두 편이 지문·대사·상태창만 쓰고 독자를 "you"로 부르라고 하는가?',
    coverWithoutKoreanTitle: '표지가 있고, 한국어 제목이 박힌 한국어판 표지와 다른 파일인가?',
  },
  async run(world) {
    const url = (file) => new URL(`../../${file}`, import.meta.url),
      read = (slug, file) => readFile(url(`seed/works/${slug}/${file}`), 'utf8');
    const { getStylePreset, stylePresetIds } = await import('../../server/models/stylePresets.ts');
    const { getPrivateTexts } = await import('../../server/chat/privateSettings.ts'),
      { containsPrivateOutput } = await import('../../server/chat/privateOutput.ts');
    const blocked = [],
      notes = [],
      wrong = [],
      missing = [],
      untold = [],
      changed = [],
      korean = [],
      covers = [];
    let asked = '',
      count = 0;
    for (const original of originals) {
      const slug = `${original}-en`,
        text = await read(slug, 'work.json').catch(() => null);
      if (!text) {
        missing.push(slug);
        continue;
      }
      const work = JSON.parse(text),
        presentation = await read(slug, 'presentation.json'),
        { episodes } = work.publicSnapshot,
        fork = episodes.findIndex((item) => item.choice);
      if (!work.tags.includes('English')) missing.push(slug);
      if (hangul.test(text + presentation)) korean.push(slug);
      if (skeleton(work) !== skeleton(JSON.parse(await read(original, 'work.json'))))
        changed.push(slug);
      if (
        spoken[slug]?.some((line) =>
          containsPrivateOutput(line, getPrivateTexts(work.privateConfig, work.publicSnapshot)),
        )
      )
        blocked.push(slug);
      if (
        spoken[slug] &&
        !(
          /A reply holds three things only/.test(work.privateConfig.outputRules) &&
          /The reader is .*always "you"/.test(work.privateConfig.systemPrompt)
        )
      )
        notes.push(slug);
      const hash = async (address) =>
        createHash('sha256')
          .update(await readFile(url(`public${address}`)))
          .digest('hex');
      if (
        (await hash(JSON.parse(presentation).coverUrl)) ===
        (await hash(JSON.parse(await read(original, 'presentation.json')).coverUrl))
      )
        covers.push(slug);
      for (const [i, [optionId, stat, amount, endingId]] of routes[original].entries()) {
        const chat = await world.reader(`case-22-${++count}`).open(slug),
          option = episodes[fork].choice.options.find((item) => item.id === optionId),
          turns = [];
        for (let at = 0; at <= fork; at++)
          turns.push(
            await chat.say('I look around.', (input) => {
              if (
                !at &&
                !input.messages.some((message) =>
                  message.content.includes('Write everything in natural English'),
                )
              )
                untold.push(slug);
              return `The doors open.${!at && amount ? `\n{{stat:${stat}+${amount}}}` : ''}\n{{episode:${episodes[at].id}}}`;
            }),
          );
        if (!i)
          await chat.suggest((input) => {
            asked = input.messages[0].content;
            return '["Run","*I wait*","Why?"]';
          });
        turns.push(
          await chat.say(option.label, 'You step in.'),
          await chat.say('To the end.', `The last scene.\n{{episode:${option.next}}}`),
        );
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
          wrong.push(`${slug}:${endingId}→${ended}`);
      }
    }
    for (const [name, list] of Object.entries({
      '영어판 없음': missing,
      '한글 남음': korean,
      '구조가 다름': changed,
      '다르게 끝난 길': wrong,
      '영어 지시 없음': untold,
      '표지가 같음': covers,
      '막히는 대사': blocked,
      '형식·시점 지시 없음': notes,
    }))
      if (list.length) console.log(`      ${name}:`, list);
    return {
      editionsExist: !missing.length,
      noKorean: !korean.length,
      sameStory: !changed.length,
      everyRouteEndsRight: count === 11 && !wrong.length,
      toldToWriteEnglish: count > 0 && !untold.length,
      styleYieldsLanguage: stylePresetIds.every((id) =>
        getStylePreset(id).includes('작품이 정한 언어'),
      ),
      suggestionsFollowScene: asked.includes('장면과 같은 언어') && !asked.includes('한국어'),
      spokenLinesPass: !blocked.length,
      staysInStory: !notes.length,
      coverWithoutKoreanTitle: !missing.length && !covers.length,
    };
  },
};
