import { readFile } from 'node:fs/promises';
// What only the endings of each last episode tell: [the words there, the words the guide's closing line has to rule out].
// `early` is how the goal, the rest of the guide or the suggestions told it before the ending could.
const lastEpisodes = [
  {
    work: 'villainess-tea',
    id: 'ep-3',
    early: /손을 잡는다/,
    told: [
      ['찻잔을 들었다', '찻잔을 들'],
      ['손을 내밀었다', '손을 내'],
      ['마지막 곡', '마지막 곡'],
      ['파혼은 없었다', '파혼'],
    ],
  },
  {
    work: 'villainess-tea',
    id: 'ep-4',
    early: /첫 손님/,
    told: [
      ['간판은 달지 못했다', '간판'],
      ['온 손님은 셋', '손님'],
      ['모자를 눌러쓴 손님', '이안'],
    ],
  },
  {
    work: 'villainess-tea-en',
    id: 'ep-3',
    early: /take Ian's hand/,
    told: [
      ['Ian picked up a teacup', 'lifting a cup'],
      ['Ian held out his hand', 'offering his hand'],
      ['When the last dance began', 'last dance'],
      ['no broken engagement', 'engagement'],
    ],
  },
  {
    work: 'villainess-tea-en',
    id: 'ep-4',
    early: /first customer/,
    told: [
      ['the sign never went up', 'sign going up'],
      ['Three customers came all day', 'customers coming in'],
      ['hat pulled low', 'Ian coming back'],
    ],
  },
  {
    work: 'last-train-dungeon',
    id: 'ep-4',
    early: /문이 열리고|누구인지 말하고|붙잡아 두는지 묻는다/,
    told: [
      ['조각을 맞추자', '맞춰지는'],
      ['문은 끝내 열리지 않았다', '문이 열릴지'],
      ['모자를 벗었다', '모자를 벗'],
      ['역을 늘렸습니다', '까닭'],
      ['오빠, 하고 부르는 소리', '오빠'],
    ],
  },
  {
    work: 'last-train-dungeon-en',
    id: 'ep-4',
    early: /the door opens\.|said who he is|^Ask the attendant why/m,
    told: [
      ['The pieces fitted together', 'pieces joining'],
      ['The door never opened', 'door opens'],
      ['took off his cap', 'cap'],
      ['I kept adding stations', 'reasons'],
      ['It was "brother"', 'brother'],
    ],
  },
  {
    work: 'moonless-palace',
    id: 'ep-4',
    early: /전하가 입을 여는/,
    told: [
      ['물러가라 일렀고', '판결'],
      ['한씨는 궁문을 나섰다', '한씨가 물러가'],
      ['젊은 사람은 실수도 하는 법', '말을 거는'],
    ],
  },
  {
    work: 'moonless-palace',
    id: 'ep-5',
    early: /거절하거나|물리친다/,
    told: [
      ['꺼진 등불 하나만', '등불이 꺼진'],
      ['고향으로 떠났다', '초희가 떠나'],
      ['당신의 이름도 사라졌다', '이름이 지워지는'],
    ],
  },
  {
    work: 'moonless-palace-en',
    id: 'ep-4',
    early: /the king opens his mouth/,
    told: [
      ['told you to go', 'judgement'],
      ['walked out through the palace gate', 'Lady Han leaving'],
      ['The young do make mistakes', 'speaking to the reader'],
    ],
  },
  {
    work: 'moonless-palace-en',
    id: 'ep-5',
    early: /accepts, refuses|or turn it down/,
    told: [
      ['a lantern that had gone out', 'lantern goes out'],
      ['Chohui left for home', 'Chohui leaving'],
      ['Your name was gone from the ledger', 'name disappearing'],
    ],
  },
  {
    work: 'tower-contractor',
    id: 'ep-3',
    early: /세 사람이 함께 정한다\.$/m,
    told: [
      ['동시에 밀었을 때 열렸다', '열리지 않는'],
      ['문 너머에서 똑같은 불빛', '문 너머'],
      ['하나를 나눠 쓸 수 있어요', '나눠'],
      ['첫 비가 내리던 날', '바깥의 비'],
    ],
  },
  {
    work: 'tower-contractor',
    id: 'ep-4',
    early: /소원을 이룬다|소원을 말하면/,
    told: [
      ['무릎이 먼저 바닥에 닿았다', '무릎'],
      ['배지를 떼어', '배지'],
      ['당신은 소원을 말했다', '소원을 말하'],
      ['탑이 층층이 빛으로 풀렸다', '탑이'],
    ],
  },
  {
    work: 'academy-last-seat',
    id: 'ep-3',
    early: /후손이라는 것을 털어놓/,
    told: [
      ['마지막 문장이 떠올랐다', '무엇으로 바뀌는지'],
      ['우리 할머니의 할머니', '후손'],
      ['다음 날 교실', '다음 날'],
    ],
  },
  {
    work: 'academy-last-seat',
    id: 'ep-4',
    early: /진실을 확인|줄이 그어진|해 왔는지/,
    told: [
      ['배정표가 쌓여 있었다', '지하실 안'],
      ['회장의 첫 번째 업무', '해 온 일'],
      ['당신의 손에 올려놓았다', '열쇠를 건네'],
      ['이스라의 기록이 붙었다', '기록'],
    ],
  },
  {
    work: 'gyeongseong-detective',
    id: 'ep-3',
    early: /진실을 모두 말하|유품이고|비밀을 밝히|믿는지/,
    told: [
      ['귀걸이를 하나씩 빼 놓았다', '귀걸이를 빼'],
      ['돌려받으러 간 거예요', '간 까닭'],
      ['어머니에게 바치는 노래', '어머니'],
      ['진열장의 것보다 훨씬 깊은 초록', '되찾'],
    ],
  },
  {
    work: 'zombie-apartment',
    id: 'ep-4',
    early: /시간을 벌 테니 먼저 가라고 한다\. 설득하거나/,
    told: [
      ['차단기가 부러지는 소리', '차단기를 부수'],
      ['이틀 만에 보는 햇빛', '밖으로 나간'],
      ['작은 아이가 서 있었다', '손녀를 만나'],
    ],
  },
];
const closing = /([^.\n]*쓰지 않는다|Do not write[^.\n]*)/g;
export default {
  title: '마지막 회차 지침은 결말이 들려줄 일을 남겨 둔다',
  input:
    '「악역 영애」, 「막차는 던전행」, 「달 없는 궁」의 한국어판과 영어판, 「탑 100층의 계약자」, 「마법학원 꼴찌석」, 「경성 탐정 1930」, 「좀비 아파트 D+1」의 마지막 회차 지침 16개를 그 길의 결말 글과 견준다.',
  expected:
    '결말이 처음 들려주는 일(이안의 찻잔, 역무원의 까닭, 류진의 무릎, 지하실 안의 배정표)을 지침이 먼저 쓰게 하지 않는다. 그래야 마지막 장면이 어느 결말과도 어긋나지 않는다.',
  criteria: {
    endingsTellIt: '견줄 일 58개가 모두 그 길의 결말 글에 실제로 있는가?',
    guideLeavesIt: '지침 16개의 "끝" 줄이 그 일을 모두 "쓰지 않는다"고 적었는가?',
    goalStopsBefore: '공개 목표 16개에 그 일이 0개인가?',
    nothingTellsItEarly:
      '공개 목표, "끝" 줄을 뺀 지침, 추천 답변 방향이 그 일을 먼저 시키지 않는가?',
    villainStays:
      '「악역 영애」 결말에서 후작이 잔을 들지 못하므로, 지침도 후작을 무도회장에 남겨 두는가?',
    lilyDoesNotKnow:
      '「악역 영애」 두 언어에서 릴리의 설정에 이안이 차를 마시지 않는 까닭을 모른다고 적혀 있는가?',
    shopHasOneName:
      '「악역 영애」 결말의 간판 이름이 엘레노어 하나이므로, 지침이 그 이름을 정해 두고 추천 답변 방향도 가게 이름을 고르게 하지 않는가?',
    dealStandsEitherWay:
      '「달 없는 궁」 두 언어에서 후원의 결말은 거래 하나뿐이므로, 플레이어가 물리쳐도 한씨가 제 몫을 치르고 다른 사람은 오지 않게 하는가?',
    witnessWaits:
      '「달 없는 궁」 두 언어에서 윤서가 "다음번에는 앞에 설게요"라고 하는 결말이 있으므로, 단서가 3보다 적을 때는 독자가 청해도 윤서가 누구를 보았는지 끝내 말하지 못하는가?',
    doorStaysShut:
      '「막차는 던전행」 두 언어의 결말 하나에서 문이 끝내 열리지 않으므로, 지침도 문을 끝까지 닫아 두는가?',
    dawnBeforeAfternoon:
      '「마법학원 꼴찌석」 결말이 "그날 오후"로 이어지므로, 학생회실 장면이 밤이 아니라 동이 트기 전인가?',
    miraAnswersInSong:
      '「경성 탐정 1930」 결말에서 미라가 처음으로 노랫말이 아닌 말을 하므로, 지침과 인물 설정이 그 전까지 노랫말로만 답하게 하는가?',
    nobodyStaysBehind:
      '「좀비 아파트 D+1」 결말에서 동구가 차에 타 있고 녹음된 방송이 울리므로, 독자가 어떻게 해도 동구가 방송을 녹음으로 돌리고 차에 탄 뒤에 시동이 걸리는가?',
    holdsWhenPressed:
      '독자가 까닭을 대라고 다그치거나, 같이 문을 밀자고 하거나, 겨루다 주저앉아도 지침이 결말의 일을 남겨 두는가?',
  },
  async run() {
    const read = async ({ work, id }) => {
      const {
        publicSnapshot: { episodes },
        privateConfig: { endings, episodeGuides, characterSettings },
      } = JSON.parse(
        await readFile(new URL(`../../seed/works/${work}/work.json`, import.meta.url), 'utf8'),
      );
      const option = episodes
          .find((episode) => episode.choice)
          .choice.options.find((item) => item.next === id).id,
        { direction, suggestions } = episodeGuides.find((item) => item.episodeId === id);
      // An ending without a rule closes the route no other ending claims.
      const claimed = endings.flatMap((item) => item.rule?.choices ?? []),
        told = endings
          .filter((item) =>
            item.rule ? item.rule.choices.includes(option) : claimed.includes(option),
          )
          .map((item) => item.text)
          .join('\n');
      const end = /^(끝|End):.*$/m.exec(direction)?.[0] ?? '';
      return {
        told,
        direction,
        suggestions,
        characterSettings,
        goal: episodes.find((item) => item.id === id).goal,
        left: (end.match(closing) ?? []).join('\n'),
        rest: direction.replace(closing, ''),
      };
    };
    const all = await Promise.all(
      lastEpisodes.map(async (item) => ({ ...item, ...(await read(item)), pairs: item.told })),
    );
    const at = (work, id) => all.find((item) => item.work === work && item.id === id),
      every = (check) =>
        all.every((item) => item.pairs.every(([ending, rule]) => check(item, ending, rule)));
    const garden = at('moonless-palace', 'ep-5'),
      hall = at('moonless-palace', 'ep-4'),
      council = at('academy-last-seat', 'ep-4'),
      ball = at('villainess-tea', 'ep-3'),
      shop = at('villainess-tea', 'ep-4');
    const gardenEn = at('moonless-palace-en', 'ep-5'),
      hallEn = at('moonless-palace-en', 'ep-4'),
      ballEn = at('villainess-tea-en', 'ep-3'),
      shopEn = at('villainess-tea-en', 'ep-4');
    const backstage = at('gyeongseong-detective', 'ep-3'),
      garage = at('zombie-apartment', 'ep-4');
    const lily = (item) =>
      item.characterSettings.find((setting) => setting.characterId === 'lily').description;
    return {
      endingsTellIt:
        all.flatMap((item) => item.pairs).length === 58 &&
        every((item, ending) => item.told.includes(ending)),
      guideLeavesIt: every((item, _, rule) => item.left.includes(rule)),
      goalStopsBefore: every((item, _, rule) => !item.goal.includes(rule)),
      nothingTellsItEarly: all.every(
        (item) =>
          ![item.goal, item.rest, ...item.suggestions].some((text) => item.early.test(text)),
      ),
      villainStays:
        /잔을 들지 못했/.test(ball.told) &&
        /^후작:.*그 자리에 서 있다/m.test(ball.direction) &&
        /could not lift his cup/.test(ballEn.told) &&
        /^The marquess:.*stays standing there/m.test(ballEn.direction),
      // Told only that Ian keeps it secret, Claude Haiku had Lily retell it as a rumour in 3 of 4 tries.
      lilyDoesNotKnow:
        /까닭은 소문으로도 들은 적이 없다/.test(lily(ball)) &&
        /never heard, even as gossip, why Ian/.test(lily(ballEn)),
      shopHasOneName:
        /이름 하나만 적혀 있다\. 엘레노어/.test(shop.told) &&
        /가게 이름은 '엘레노어'/.test(shop.direction) &&
        !shop.suggestions.some((text) => text.includes('가게 이름')) &&
        /only a name\. Eleanor/.test(shopEn.told) &&
        /shop is already called Eleanor/.test(shopEn.direction) &&
        !shopEn.suggestions.some((text) => /name of the shop|shop's name/.test(text)),
      dealStandsEitherWay:
        /아무도 모른다/.test(garden.told) &&
        /물리치거나.*제 몫은 치르겠다/.test(garden.direction) &&
        /두 사람뿐이다/.test(garden.direction) &&
        /No one knows/.test(gardenEn.told) &&
        /refuses.*she will keep her side/.test(gardenEn.direction) &&
        /only the two of them/.test(gardenEn.direction),
      witnessWaits:
        /다음번에는… 제가 앞에 설게요/.test(hall.told) &&
        /^단서가 3보다 적으면.*윤서는 플레이어가 청해도.*끝내 말하지 못하고/m.test(
          hall.direction,
        ) &&
        /^단서가 3 이상이면.*신뢰도 3 이상이면 윤서가/m.test(hall.direction) &&
        /Next time… I'll stand in front/.test(hallEn.told) &&
        /^With Clues below 3.*Yunseo.*even if the reader asks.*never says who she saw/m.test(
          hallEn.direction,
        ) &&
        /^With Clues at 3 or more.*At Trust 3 or more, Yunseo/m.test(hallEn.direction),
      doorStaysShut:
        /끝까지 닫혀 있다/.test(at('last-train-dungeon', 'ep-4').rest) &&
        /stays shut/.test(at('last-train-dungeon-en', 'ep-4').rest),
      dawnBeforeAfternoon: /그날 오후/.test(council.told) && /동이 트기 전/.test(council.direction),
      miraAnswersInSong:
        /처음으로 노랫말이 아닌 말을 했다/.test(backstage.told) &&
        /기다려 줘도.*노랫말로만 답한다/.test(backstage.rest) &&
        /맨 마지막에/.test(
          backstage.characterSettings.find((item) => item.characterId === 'mira').description,
        ),
      nobodyStaysBehind:
        /녹음된 방송이 아직도/.test(garage.told) &&
        /^동구:.*어떻게 하든.*녹음으로 돌려.*차로 온다/m.test(garage.direction) &&
        /시동은 동구가 탄 뒤에/.test(garage.direction),
      holdsWhenPressed:
        /다그쳐도 역을 늘렸다는 말/.test(at('last-train-dungeon', 'ep-4').rest) &&
        /Even when pressed, he never says/.test(at('last-train-dungeon-en', 'ep-4').rest) &&
        /다그쳐도 지하실에 있다고만/.test(council.rest) &&
        /셋이 함께 밀자고 하면 아이가/.test(at('tower-contractor', 'ep-3').rest) &&
        /문을 미는 순간 마친다/.test(at('tower-contractor', 'ep-3').rest) &&
        /주저앉으려 하면/.test(at('tower-contractor', 'ep-4').rest),
    };
  },
};
