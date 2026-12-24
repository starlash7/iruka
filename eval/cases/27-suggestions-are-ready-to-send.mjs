const whole =
  '*준비해 둔 증거 대신, 발터의 주머니 끝을 가리킨다* 후작님, 그 주머니에서 흘러나온 풀잎부터 확인해 보시지요. 저는 기다릴 수 있습니다.';
const endless =
  '역무원에게 다가가 이 역이 왜 생겼는지, 담요를 덮은 사람들은 누구인지, 세하의 오빠는 어디에 있는지, '
    .repeat(3)
    .trim();
export default {
  title: '추천 답변은 고치지 않고 바로 보낼 수 있는 독자의 말이다',
  input:
    '「막차는 던전행」과 영어 작품 「Last Train to the Dungeon」에서 추천 답변을 누른다. 모델은 이름표를 붙이거나 60자가 넘는 문장을 돌려준다.',
  expected:
    '이름표는 빠지고 문장은 낱말 중간에서 끊기지 않는다. 영어 장면이면 그 장면의 언어로 쓰라는 말이 요청 끝에 한 번 더 붙는다.',
  criteria: {
    readerSpeaks: '추천 답변에 @이름@ 표시가 0개이고 말은 그대로 남는가?',
    sentenceArrivesWhole: '60자가 넘는 문장이 끝까지 오는가?',
    neverCutMidWord: '너무 긴 문장도 원문의 낱말이 끝나는 곳에서 줄고 …로 끝나는가?',
    sceneLanguageRepeated:
      '영어 장면의 요청 마지막 줄이 장면의 언어를 다시 요구하고, 한국어 장면의 요청에는 그 줄이 없는가?',
  },
  async run(world) {
    const ask = async (name, slug, scene, answer) => {
      const chat = await world.reader(name).open(slug);
      let request = '';
      await chat.say('…', scene);
      const items = await chat.suggest((input) => {
        request = input.messages.at(-1).content;
        return JSON.stringify(answer);
      });
      return { items, request };
    };
    const korean = await ask('case-27', 'last-train-dungeon', '*세하가 돌아본다.*', [
      '@세하@ 그 빛나는 거, 지금 꺼내도 돼?',
      whole,
      endless,
    ]);
    const english = await ask('case-27-en', 'last-train-dungeon-en', '*Seha looks back.*', [
      'Why?',
      '*I wait*',
      'Run',
    ]);
    const cut = korean.items[2] ?? '',
      kept = cut.replace(/…$/, ''),
      again = /language of (this|the) scene/;
    return {
      readerSpeaks: korean.items[0] === '그 빛나는 거, 지금 꺼내도 돼?',
      sentenceArrivesWhole: korean.items[1] === whole,
      neverCutMidWord:
        cut.endsWith('…') &&
        kept.length > 60 &&
        endless.startsWith(kept) &&
        /[\s,]/.test(endless[kept.length]),
      sceneLanguageRepeated:
        again.test(english.request.split('\n').at(-1)) && !again.test(korean.request),
    };
  },
};
