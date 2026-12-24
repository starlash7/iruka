import { types, completed } from '../world.mjs';
export default {
  title:
    '모델이 회차를 끝내지 않아도 6번째 응답에서 다음 화로 넘어가고, 인물은 같은 질문을 두 번 하지 않는다',
  input:
    '「막차는 던전행」 1화에서 메시지를 7번 보낸다. 모델은 회차 표시를 한 번도 쓰지 않는다. 2번째 답에서 세하가 "뭘 맡길지 정했어?"라고 묻지만 독자는 딴말을 한다.',
  expected:
    '1~5번째에는 1화에 머물고, 6번째에 1화가 끝나며, 7번째는 2화 지시를 받는다. 3번째부터는 이미 한 질문을 다시 묻지 말고 다음 일을 벌이라는 지시를 받는다.',
  criteria: {
    everyTurnCompletes: '일곱 번의 응답이 모두 completed로 끝났는가?',
    noEarlyClose: '1~5번째 응답에서 끝난 회차가 0개인가?',
    closesOnSixth: '6번째 응답에서 끝난 회차가 ep-1 하나인가?',
    nextEpisodePrompted: '7번째에 모델이 받은 지시의 현재 회차가 ep-2인가?',
    knowsWhatWasAsked:
      '3번째 요청의 story_now에 세하가 한 질문만 "이미 한 질문"으로 들어가는가? 독자의 질문과 짧은 되물음은 빠지는가?',
    asksOnlyOnce:
      '회차의 두 번째 답변부터, 이미 한 질문과 제안을 다시 꺼내지 말고 다음 일을 벌이되 독자의 결정을 대신하지 말라고 지시하는가?',
    questionStaysOutOfRules: '이야기 속 질문이 플랫폼 규칙이 가는 system 역할에는 0번 나오는가?',
    newEpisodeStartsClean: '새 회차의 첫 요청에는 앞 회차의 질문이 목록에 없는가?',
  },
  async run(world) {
    const chat = await world.reader('case-02').open('last-train-dungeon'),
      turns = [],
      rules = [],
      asked = [],
      question = '그래서, 뭘 맡길지 정했어?';
    for (let i = 1; i <= 7; i++)
      turns.push(
        await chat.say(`${i}번째 칸을 살핀다. 저건 뭐야, 유령인가?`, ({ messages }) => {
          rules.push(
            messages
              .filter((message) => message.role === 'system')
              .map((message) => message.content)
              .join('\n'),
          );
          const now = messages.find((message) => message.content.startsWith('{"kind":"story_now"'));
          asked.push(JSON.parse(now.content).episode.alreadyAsked ?? []);
          return i === 2 ? `*세하가 멈춘다.*\n\n@세하@ 응? ${question}` : '세하가 앞장선다.';
        }),
      );
    return {
      everyTurnCompletes: turns.every(completed),
      noEarlyClose: turns.slice(0, 5).every((turn) => !types(turn, 'episode').length),
      closesOnSixth:
        types(turns[5], 'episode')
          .map((event) => event.episodeId)
          .join() === 'ep-1',
      nextEpisodePrompted: rules[6].includes('current episode is ep-2 '),
      knowsWhatWasAsked: !asked[1].length && asked[2].join('|') === question,
      asksOnlyOnce:
        [0, 6].every((at) => !/not put again/.test(rules[at])) &&
        [1, 2, 3, 4].every((at) =>
          /not put again.*without deciding anything for the main character/.test(rules[at]),
        ) &&
        /alreadyAsked/.test(rules[2]),
      questionStaysOutOfRules: rules.every((text) => !text.includes('뭘 맡길지')),
      newEpisodeStartsClean: !asked[6].length,
    };
  },
};
