import { readFile } from 'node:fs/promises';
import { types, completed } from '../world.mjs';
import { storiesRoot } from '../../scripts/seed/stories.ts';
const window = (...lines) => `\n\n\`\`\`status\n${lines.join('\n')}\n\`\`\``;
export default {
  title: '상태창에 보인 숫자는 서버도 세고, 결말도 그 숫자로 정해진다',
  input:
    '「Last Train to the Dungeon」에서 모델이 둘째 승차권 조각을 주면서 상태창에는 "Ticket Pieces: 2 / 3"이라고 쓰고 점수 표시를 빠뜨린다. 그 뒤 깊은 노선으로 끝까지 간다.',
  expected:
    '조각은 2로 세어지고, 조각 2부터 열리는 결말이 뜬다. 표시와 상태창이 같은 말을 하면 한 번만 세고, 상태창의 더 작은 숫자나 다른 줄에 섞인 숫자는 세지 않는다.',
  criteria: {
    everyTurnCompletes: '모든 응답이 completed로 끝났는가?',
    countedOnce: '표시와 상태창이 함께 1을 가리킨 응답에서 조각이 정확히 1 올랐는가?',
    forgottenPointCounts: '표시 없이 상태창만 2를 보인 응답에서 조각이 정확히 1 올랐는가?',
    nothingElseCounts: '상태창이 1로 줄었거나 다른 줄에 9가 섞인 응답에서 조각이 그대로인가?',
    endingAgrees: '조각 2부터 열리는 결말이 떴는가?',
  },
  async run(world) {
    const chat = await world.reader('case-28').open('last-train-dungeon-en'),
      turns = [];
    const say = async (content, text) => {
      const turn = await chat.say(content, text);
      turns.push(turn);
      return types(turn, 'story')[0]?.stats.pass ?? 0;
    };
    const first = await say(
      'I leave by the right-hand door.',
      `*The piece is cold.*\n{{stat:pass+1}}\n{{episode:ep-1}}${window('Time: 01:50', 'Ticket Pieces: 1')}`,
    );
    const second = await say(
      'I open the drawer.',
      `*A second piece slides out.*${window('Time: 03:10', 'Ticket Pieces: 2 / 3')}`,
    );
    const less = await say(
        'I look at the map.',
        `*Two lines cross.*${window('Time: 03:20', 'Ticket Pieces: 1')}`,
      ),
      mixed = await say(
        'I wait.',
        `*Two trains pull in.*\n{{episode:ep-2}}${window('Lost item in hand: umbrella, Ticket Pieces 9')}`,
      );
    const options = (await chat.view()).episodes.find((episode) => episode.id === 'ep-2').choice
        .options,
      deep = options.find((option) => option.next === 'ep-4');
    await say(deep.label, '*The train sinks.*');
    for (let left = 5; left >= 0; left--)
      await say('I walk on.', `*A lamp goes out.*${left ? '' : '\n{{episode:ep-4}}'}`);
    const { endings } = JSON.parse(
        await readFile(new URL('last-train-dungeon-en/work.json', storiesRoot), 'utf8'),
      ).privateConfig,
      earned = endings.find(({ rule }) => rule?.choices.includes(deep.id) && rule.stats);
    return {
      everyTurnCompletes: turns.every(completed),
      countedOnce: first === 1,
      forgottenPointCounts: second === 1,
      nothingElseCounts: less === 0 && mixed === 0,
      endingAgrees:
        turns
          .flatMap((turn) => types(turn, 'ending'))
          .map((event) => event.endingId)
          .join() === earned.id,
    };
  },
};
