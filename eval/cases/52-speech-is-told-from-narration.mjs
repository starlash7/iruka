import { lineSpans, quotedSpeech, splitPassages } from '../../src/features/chat/passages.ts';
import { findMessages } from '../../src/features/chat/reading.ts';

const shape = (content, mine) =>
  splitPassages(content, mine)
    .map(
      ({ kind, speaker, lines }) => `${kind}${speaker ? `(${speaker})` : ''}: ${lines.join('/')}`,
    )
    .join(' | ');
export default {
  title: '무엇이 지문이고 무엇이 누구의 대사인지 글만 보고 가른다',
  input:
    '실제 모델이 쓴 답변(지문과 대사가 번갈아 나옴), 행동과 말을 섞어 쓴 독자의 메시지, 쓰는 중이라 닫는 별표가 없는 줄, 별표를 쓰지 않는 작품의 답변.',
  expected:
    '답변은 지문과 대사로 나뉘고 대사에는 말한 사람이 붙는다. 독자의 행동은 독자의 말과 따로 나온다. 별표는 어디에도 남지 않는다.',
  criteria: {
    replySplits: '답변이 지문, 윤서의 대사, 지문 순서로 나뉘는가?',
    readerSplits: '독자가 한 줄에 쓴 행동과 말이 둘로 나뉘는가?',
    plainIsSpoken: '독자가 별표 없이 쓴 줄은 말로, 이야기의 별표 없는 줄은 지문으로 보는가?',
    writingHasNoStar: '아직 쓰는 중인 지문도 별표 없이 지문으로 보이는가?',
    starsKeepMeaning: '곱하기의 별표나 별표 두 개로 강조한 낱말을 행동으로 잘못 읽지 않는가?',
    voicesInside: '지문 안의 따옴표 대사만 고르고, 따옴표로 감싼 이름은 두는가?',
    searchMatchesScreen: '화면에 보이는 글 그대로 찾으면 찾아지는가?',
  },
  async run() {
    const mixed = '*무거운 약 궤짝 앞에서 멈칫한다* 윤서야, 내가 왜 이걸 못 드는지 알지?',
      spoken = quotedSpeech('순라군이 묻는다. “안에 누구 있소?” 문패에는 “내의원”이라고 적혀 있다.')
        .filter((part) => part.quoted)
        .map((part) => part.text);
    return {
      replySplits:
        shape('*등불이 흔들린다.*\n\n@윤서@ 안 돼요!\n\n*그릇을 밀어낸다.*') ===
        'told: *등불이 흔들린다.* | said(윤서): 안 돼요! | told: *그릇을 밀어낸다.*',
      readerSplits:
        shape(mixed, true) ===
        'told: 무거운 약 궤짝 앞에서 멈칫한다 | said: 윤서야, 내가 왜 이걸 못 드는지 알지?',
      plainIsSpoken:
        shape('문밖에 누가 있어.', true) === 'said: 문밖에 누가 있어.' &&
        shape('문밖에 누가 있다.') === 'told: 문밖에 누가 있다.',
      writingHasNoStar:
        JSON.stringify(lineSpans('*윤서가 장부를 다시')) ===
        JSON.stringify([{ kind: 'told', text: '윤서가 장부를 다시' }]),
      starsKeepMeaning:
        lineSpans('5 * 3 * 2는 서른').every((span) => span.kind === 'said') &&
        JSON.stringify(lineSpans('그건 **절대** 안 돼')) ===
          JSON.stringify([{ kind: 'said', text: '그건 절대 안 돼' }]),
      voicesInside: spoken.join() === '“안에 누구 있소?”',
      searchMatchesScreen:
        findMessages([{ id: 'a', content: mixed }], '멈칫한다 윤서야').join() === 'a',
    };
  },
};
