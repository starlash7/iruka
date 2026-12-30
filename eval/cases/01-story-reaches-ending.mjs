import { readFile } from 'node:fs/promises';
import { types, completed } from '../world.mjs';
import { storiesRoot } from '../../scripts/seed/stories.ts';
export default {
  title: '「달 없는 궁」을 갈림길을 지나 결말까지 읽는다',
  input:
    '단서 3개를 모으며 1~3화를 읽고 "전하께 모든 것을 고한다"를 골라 4화를 끝낸다. 모델은 회차 표시를 {{episode: ep-1 }}처럼 띄어 쓰기도 한다.',
  expected: '고른 길의 4화로 가고, 단서를 모아야 열리는 결말로 끝난다.',
  criteria: {
    everyTurnCompletes: '다섯 번의 응답이 모두 끊기지 않고 completed로 끝났는가?',
    episodesInOrder: '끝난 회차가 ep-1, ep-2, ep-3, ep-4 순서인가?',
    choiceRecorded: '갈림길 응답에 tell-king 선택이 기록됐는가?',
    choiceKeepsRouteOpen: '선택 직후 응답에서 끝난 회차와 결말이 0개인가?',
    rightEnding: '마지막 응답의 결말이, 원고에서 단서를 조건으로 건 그 결말 하나인가?',
    markersHidden: '화면 데이터의 모든 메시지에 "{{"가 없는가?',
  },
  async run(world) {
    const { endings } = JSON.parse(
        await readFile(new URL('moonless-palace/work.json', storiesRoot), 'utf8'),
      ).privateConfig,
      earned = endings.find(
        ({ rule }) => rule?.choices.includes('tell-king') && rule.stats?.[0].id === 'clue',
      );
    const chat = await world.reader('case-01').open('moonless-palace');
    const turns = [
      await chat.say('윤서에게 궁의 규칙을 묻는다', '윤서가 규칙을 일러 준다.\n{{episode: ep-1 }}'),
      await chat.say(
        '탕약을 살핀다',
        '탕약에서 쓴 냄새가 난다.\n{{stat:clue+2}}\n{{episode:ep-2}}',
      ),
      await chat.say('장부를 대조한다', '두 장부가 어긋난다.\n{{stat:clue+1}}\n{{episode:ep-3}}'),
      await chat.say('전하께 모든 것을 고한다', '당신은 어전으로 향한다.\n{{episode:ep-4}}'),
      await chat.say('증거를 올린다', '전하가 장부를 덮는다.\n{{episode:ep-4}}'),
    ];
    const view = await chat.view();
    return {
      everyTurnCompletes: turns.every(completed),
      episodesInOrder:
        turns.flatMap((turn) => types(turn, 'episode').map((event) => event.episodeId)).join() ===
        'ep-1,ep-2,ep-3,ep-4',
      choiceRecorded: types(turns[3], 'story')[0]?.choice?.optionId === 'tell-king',
      choiceKeepsRouteOpen: !types(turns[3], 'episode').length && !types(turns[3], 'ending').length,
      rightEnding:
        types(turns[4], 'ending')
          .map((event) => event.endingId)
          .join() === earned.id,
      markersHidden:
        view.messages.length > 0 &&
        view.messages.every((message) => !message.content.includes('{{')),
    };
  },
};
