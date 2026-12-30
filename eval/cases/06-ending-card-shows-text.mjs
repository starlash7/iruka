import { readFile } from 'node:fs/promises';
import { completed } from '../world.mjs';
import { storiesRoot } from '../../scripts/seed/stories.ts';
export default {
  title: '결말에 닿으면 작가가 쓴 결말 글이 보인다',
  input:
    '「달 없는 궁」을 단서 없이 읽고 "홀로 범인을 쫓는다"를 골라 끝낸다. 끝내기 직전과 직후의 대화 화면 데이터를 읽는다.',
  expected:
    '끝나기 전에는 결말 글이 하나도 없고, 끝난 뒤에는 본 결말의 글만 있다. 못 본 결말의 글과 결말 조건은 나오지 않는다.',
  criteria: {
    everyTurnCompletes: '다섯 번의 응답이 모두 completed로 끝났는가?',
    hiddenBefore: '끝나기 전 화면 데이터에 결말 글이 0개인가?',
    textShown: '마지막 메시지의 결말 글이 원고에 적힌 그 길의 결말 글과 같은가?',
    othersHidden: '끝난 뒤 화면 데이터에 다른 결말의 글과 결말 조건이 0개인가?',
  },
  async run(world) {
    const { endings } = JSON.parse(
      await readFile(new URL('moonless-palace/work.json', storiesRoot), 'utf8'),
    ).privateConfig;
    const chat = await world.reader('case-06').open('moonless-palace'),
      inJson = (text) => JSON.stringify(text).slice(1, -1);
    const turns = [
      await chat.say('그릇을 살핀다', '윤서가 끄덕인다.\n{{episode:ep-1}}'),
      await chat.say('냄새를 맡는다', '쓴 냄새가 난다.\n{{episode:ep-2}}'),
      await chat.say('장부를 본다', '먹빛이 다르다.\n{{episode:ep-3}}'),
      await chat.say('홀로 범인을 쫓는다', '후원으로 향한다.'),
    ];
    const before = JSON.stringify(await chat.view());
    turns.push(await chat.say('등불을 든다', '발소리가 멎는다.\n{{episode:ep-5}}'));
    const view = await chat.view(),
      after = JSON.stringify(view),
      seen = endings.find((item) => item.rule?.choices.includes('go-alone'));
    return {
      everyTurnCompletes: turns.every(completed),
      hiddenBefore: endings.every((item) => !before.includes(inJson(item.text))),
      textShown:
        view.messages.find((item) => item.id === view.chat.activeMessageId)?.ending?.text ===
        seen.text,
      othersHidden: endings.every(
        (item) =>
          (item === seen || !after.includes(inJson(item.text))) &&
          !after.includes(inJson(item.condition)),
      ),
    };
  },
};
