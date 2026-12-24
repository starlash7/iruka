import { types, completed } from '../world.mjs';
export default {
  title: '모델이 회차를 끝내지 않아도 6번째 응답에서 다음 화로 넘어간다',
  input: '「막차는 던전행」 1화에서 메시지를 7번 보낸다. 모델은 회차 표시를 한 번도 쓰지 않는다.',
  expected: '1~5번째에는 1화에 머물고, 6번째에 1화가 끝나며, 7번째는 2화 지시를 받는다.',
  criteria: {
    everyTurnCompletes: '일곱 번의 응답이 모두 completed로 끝났는가?',
    noEarlyClose: '1~5번째 응답에서 끝난 회차가 0개인가?',
    closesOnSixth: '6번째 응답에서 끝난 회차가 ep-1 하나인가?',
    nextEpisodePrompted: '7번째에 모델이 받은 지시의 현재 회차가 ep-2인가?',
  },
  async run(world) {
    const chat = await world.reader('case-02').open('last-train-dungeon'),
      turns = [];
    let system = '';
    for (let i = 1; i <= 7; i++)
      turns.push(
        await chat.say(`${i}번째 칸을 살핀다`, ({ messages }) => {
          system = messages
            .filter((message) => message.role === 'system')
            .map((message) => message.content)
            .join('\n');
          return '세하가 앞장선다.';
        }),
      );
    return {
      everyTurnCompletes: turns.every(completed),
      noEarlyClose: turns.slice(0, 5).every((turn) => !types(turn, 'episode').length),
      closesOnSixth:
        types(turns[5], 'episode')
          .map((event) => event.episodeId)
          .join() === 'ep-1',
      nextEpisodePrompted: system.includes('current episode is ep-2 '),
    };
  },
};
