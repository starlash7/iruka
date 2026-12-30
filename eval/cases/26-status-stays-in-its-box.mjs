import { types, completed } from '../world.mjs';
const text = (events) =>
    types(events, 'delta')
      .map((event) => event.text)
      .join(''),
  statuses = (events) => types(events, 'status').map((event) => event.status);
export default {
  title: '상태창 글은 상태창에만 나오고 이야기 본문에 섞이지 않는다',
  input:
    '「막차는 던전행」에서 모델이 상태창을 표시 없이 본문 끝에 그냥 쓰거나, 상태창과 본문에 두 번 쓴다. 본문 중간의 쪽지에도 상태창과 같은 말이 나온다. 상태창 앞에 `<br>`만 적은 줄을 넣기도 한다.',
  expected:
    '본문 끝의 상태 줄은 상태창 하나로만 나온다. 이야기 속 쪽지와 대사는 그대로 남는다. 모델은 다음 응답을 쓸 때 앞에서 쓴 상태창을 다시 본다.',
  criteria: {
    everyTurnCompletes: '모든 응답이 completed로 끝났는가?',
    looseLinesMoved: '표시 없이 쓴 상태 세 줄이 본문에서 빠지고 상태창 하나로 나오는가?',
    shownOnce: '상태창과 본문에 두 번 쓴 응답에서 상태창이 하나이고 본문에 상태 줄이 0개인가?',
    noStrayTag: '상태창 앞에 `<br>`만 적은 줄이 본문에 0개인가?',
    storyKept: '본문 중간의 쪽지와 쌍점이 든 마지막 대사가 그대로 남는가?',
    seesItsOwnStatus:
      '다음 요청에서 앞 응답의 본문 뒤에 그 상태창이 ```status 칸으로 붙어 있고, 독자 화면의 본문에는 없는가?',
  },
  async run(world) {
    const chat = await world.withPrivate(
      'last-train-dungeon',
      () => ({ statusTemplate: '시각: \n현재 층: \n손에 든 분실물: ' }),
      () => world.reader('case-26').open('last-train-dungeon'),
    );
    let earlier = [];
    const status = '시각: 01:10\n현재 층: 던전 1층\n손에 든 분실물: 빛나는 물건';
    const loose = await chat.say(
      '오른쪽 문을 본다',
      `*불이 꺼진다.*\n\n${status}\n{{stat:bond+1}}`,
    );
    const twice = await chat.say('손잡이를 잡는다', ({ messages }) => {
      earlier = messages.map((message) => message.content);
      return `*문이 열린다.*\n\n시각: 01:20\n현재 층: 던전 1층\n\n\`\`\`status\n${status}\n\`\`\``;
    });
    const tagged = await chat.say(
      '계단을 내려간다',
      `*발소리가 멎는다.*\n\n<br>\n\n\`\`\`status\n${status}\n\`\`\``,
    );
    const note = '*쪽지를 편다.*\n\n시각: 자정\n현재 층: 모름\n\n@세하@ 잘 들어: 오른쪽이야.',
      kept = await chat.say('쪽지를 읽는다', note);
    return {
      everyTurnCompletes: [loose, twice, tagged, kept].every(completed),
      looseLinesMoved:
        text(loose) === '*불이 꺼진다.*' &&
        statuses(loose).length === 1 &&
        statuses(loose)[0] === status,
      shownOnce:
        text(twice) === '*문이 열린다.*' &&
        statuses(twice).length === 1 &&
        statuses(twice)[0] === status,
      noStrayTag: text(tagged) === '*발소리가 멎는다.*' && statuses(tagged)[0] === status,
      storyKept: text(kept) === note && !statuses(kept).length,
      seesItsOwnStatus:
        earlier.includes(`*불이 꺼진다.*\n\n\`\`\`status\n${status}\n\`\`\``) &&
        (await chat.view()).messages.every(
          (message) => !message.content.includes('현재 층: 던전 1층'),
        ),
    };
  },
};
