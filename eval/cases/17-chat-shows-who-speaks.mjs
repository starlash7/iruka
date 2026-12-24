import { access } from 'node:fs/promises';
const exists = (url) =>
  access(new URL(`../../public${url}`, import.meta.url)).then(
    () => true,
    () => false,
  );
export default {
  title: '대화 화면이 지금 말하는 캐릭터를 크게 보여 준다',
  input:
    '「막차는 던전행」으로 대화를 시작한다. 첫 장면에서는 세하와 그림이 없는 안내방송이 번갈아 말한다.',
  expected:
    '마지막에 말한 세하가 나온다. 준이 말하면 준으로 바뀐다. 그림이 없는 화자나 지문은 인물을 바꾸지 않는다. 이름이 겹치면 추측하지 않는다.',
  criteria: {
    openingSpeaker: '첫 장면에서 세하가 나오고 그림 파일이 있는가?',
    followsTalk: '다른 인물이 말하면 그 인물로 바뀌는가?',
    ignoresOthers: '그림이 없는 화자와 지문은 인물을 바꾸지 않는가?',
    neverGuesses: '아무도 말하지 않았거나 이름이 겹치면 인물을 비워 두는가?',
  },
  async run(world) {
    const { currentSpeaker } = await import('../../src/features/chat/currentSpeaker.ts');
    const chat = await world.reader('case-17').open('last-train-dungeon'),
      view = await chat.view(),
      cast = view.characters,
      opening = view.messages.map((message) => message.content);
    const name = (texts) => currentSpeaker(texts, cast)?.name ?? null,
      first = currentSpeaker(opening, cast);
    return {
      openingSpeaker: first?.name === '세하' && (await exists(first.imageUrl)),
      followsTalk: name([...opening, '*문이 열린다.*\n@준@ 명함 드릴까요?']) === '준',
      ignoresOthers:
        name([...opening, '@안내방송@ 이번 역은 던전 2층입니다.\n*준이 고개를 든다.*']) === '세하',
      neverGuesses:
        name(['*조용하다.*']) === null &&
        currentSpeaker(['@세하@ 응.'], [...cast, ...cast]) === null,
    };
  },
};
