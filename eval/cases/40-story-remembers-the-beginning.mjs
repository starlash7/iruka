import { readFile } from 'node:fs/promises';
import { getProductionModels } from '../../server/production/modelCatalog.ts';
import { completed } from '../world.mjs';
import { storiesRoot } from '../../scripts/seed/stories.ts';
const pad = (text) => `${text}\n${'궁궐의 밤은 길고 등불은 낮게 흔들린다. '.repeat(270)}`;
const card = (kind, about, text, updates = null) => ({ kind, about, text, updates });
export default {
  title: '이야기가 길어져도 첫 장면의 약속을 기억하고, 독자가 그 기억을 보고 고친다',
  input:
    '「달 없는 궁」에서 첫 장면에 약속을 하고, 문맥에 다 들어가지 않을 만큼 긴 응답을 받으며 13번 주고받는다. 중간에 기억을 고치고 지우고, 갈림길로 돌아가고, 대화를 나눈다.',
  expected:
    '6번 주고받을 때마다 기억이 정리되고, 원문이 문맥에서 빠진 뒤에도 약속과 지난 선택이 모델에 전달된다. 돌아간 길에는 다른 길의 기억이 없다.',
  criteria: {
    onInProduction: '운영 설정에서 기억 정리가 켜져 있는가?',
    trialCostsNothing: '6번째 응답까지는 기억 정리에 모델을 부르지 않는가?',
    recordsOnItsOwn:
      '7번째 응답 뒤 독자가 아무것도 하지 않아도 앞의 여섯 번이 한 번의 요청으로 정리되는가?',
    secretsStayOut: '기억을 정리하는 요청에 작가의 비공개 설정이 없는가?',
    promiseOutlivesTheWindow: '첫 약속의 원문이 문맥에서 빠진 요청에도 약속 기억이 들어 있는가?',
    choicesAreNeverLost: '끝낸 회차와 고른 갈림길이 매 요청에 서버 기록으로 들어 있는가?',
    readerCorrects: '독자가 고친 기억은 고친 대로, 지운 기억은 빠진 채로 다음 요청에 쓰이는가?',
    newerReplacesOlder: '관계가 바뀌면 새 기억만 남고 옛 기억은 요청에서 빠지는가?',
    giftOutlivesFeelings:
      '선물이나 약속을 고친 기억이 관계로 잘못 적혀 와도, 나중에 관계가 바뀔 때 함께 사라지지 않는가?',
    pathsDoNotMix: '갈림길로 돌아가면 그 뒤에 생긴 기억은 보이지 않고, 앞의 기억은 남는가?',
    copyKeepsMemory: '대화를 나눠 새로 만든 대화에도 기억이 이어지는가?',
    picksWhatMatters:
      '기억이 한도보다 많으면 지금 장면과 관련된 오래된 기억이 관련 없는 최근 기억보다 먼저 들어가는가?',
    promisesDoNotCrowdOut:
      '줄거리의 약속이 한도보다 많이 쌓여도, 독자가 지금 꺼낸 말과 관련된 첫 장면의 사실이 들어가고 최근 관계와 약속도 남는가?',
    brokenRecordRetries: '정리한 답이 형식에 어긋나면 저장하지 않고 다음에 다시 정리하는가?',
  },
  async run(world) {
    const { recall, parseNotes, currentNotes } = await import('../../server/chat/storyMemory.ts');
    const work = JSON.parse(
      await readFile(new URL('moonless-palace/work.json', storiesRoot), 'utf8'),
    );
    const label = work.publicSnapshot.episodes
      .flatMap((item) => item.choice?.options ?? [])
      .find((item) => item.id === 'go-alone').label;
    const reader = world.reader('case-40'),
      { api } = reader,
      chat = await reader.open('moonless-palace');
    const vow = '이 붉은 실을 그대의 누이에게 꼭 전하겠소',
      texts = async (id) =>
        (await api.listMemories(id))
          .filter((item) => item.kind !== 'pinned')
          .map((item) => item.content);
    const say = async (content, reply) => {
      let request = '';
      const events = await chat.say(content, (input) => {
        request = JSON.stringify(input.messages);
        return pad(reply);
      });
      if (!completed(events)) throw new Error(`응답 실패: ${JSON.stringify(events.at(-1))}`);
      return request;
    };
    // Chats of the cases before this one may be waiting for their record; finish those first. One run takes at most ten.
    while ((await world.remember(() => '[]')).length);
    const closes = { 2: 'ep-1', 4: 'ep-2', 7: 'ep-3' };
    let early = 0;
    for (let turn = 1; turn <= 7; turn++) {
      await say(
        turn === 1 ? vow : `${turn}번째로 둘러본다`,
        `윤서가 답한다.${closes[turn] ? `\n{{episode:${closes[turn]}}}` : ''}`,
      );
      if (turn === 6) early = (await world.remember(() => '[]')).length;
    }
    const broken = await world.remember(() => '정리할 것이 없습니다.'),
      afterBroken = await texts(chat.id);
    const first = await world.remember(() =>
      JSON.stringify([
        card('promise', '윤서', '당신은 붉은 실을 윤서의 누이에게 전하겠다고 약속했다.'),
        card('relation', '윤서', '윤서는 당신을 아직 경계한다.'),
        card('fact', '은그릇', '은그릇 바닥이 검게 변해 있었다.'),
      ]),
    );
    const atFork = (await chat.view()).chat.activeMessageId;
    const eighth = await say(label, '후원으로 향한다.');
    const list = await api.listMemories(chat.id),
      find = (text) => list.find((item) => item.content.includes(text));
    await api.editMemory(
      chat.id,
      find('붉은 실').id,
      '당신은 붉은 실을 윤서의 어머니에게 전하겠다고 약속했다.',
    );
    await api.deleteMemory(chat.id, find('은그릇').id);
    const ninth = await say('걸음을 옮긴다', '바람이 분다.');
    for (let turn = 10; turn <= 13; turn++) await say(`${turn}번째로 살핀다`, '발소리가 멎는다.');
    await world.remember(() =>
      JSON.stringify([card('relation', '윤서', '윤서는 이제 당신을 믿는다.')]),
    );
    const last = await say('윤서를 돌아본다', '윤서가 웃는다.'),
      lastTexts = await texts(chat.id),
      copy = await api.branchChat(chat.id, (await chat.view()).chat.activeMessageId);
    await api.selectBranch(chat.id, atFork);
    const back = await texts(chat.id);
    const many = [
      card('fact', '누이', '윤서의 누이는 북쪽 우물 곁에 산다.'),
      ...Array.from({ length: 90 }, (_, index) =>
        card('event', '행렬', `${index}번째 등롱 행렬이 지나가고 사람들이 흩어졌다가 다시 모였다.`),
      ),
    ].map((item, index) => ({ ...item, id: String(index) }));
    const picked = recall(many, ['북쪽 우물로 가서 누이를 찾는다']);
    // Ninety plot promises that share the scene's words, and three things the reader said about themselves long before.
    const said = [
        [
          '당신의 고향은 북쪽 끝 항구 마을이고, 열두 살에 배를 타고 떠나온 뒤로 한 번도 돌아가지 못했다고 윤서에게 말했다.',
          '내 고향이 어디라고 했지?',
        ],
        [
          '당신은 어릴 때 앓은 열병 때문에 어두운 곳에서는 앞을 거의 보지 못해, 등불이 없으면 혼자 걷기 어렵다고 말했다.',
          '이렇게 어두운데 내가 앞장서도 될까?',
        ],
        [
          '당신은 세상을 떠난 스승에게 피리를 배웠고, 스승이 남긴 대나무 피리를 늘 품에 넣고 다닌다고 윤서에게 말했다.',
          '*피리를 꺼낸다* 누구한테 배웠는지 기억해?',
        ],
      ],
      plot = Array.from({ length: 90 }, (_, index) =>
        card(
          'promise',
          '윤서',
          `윤서는 ${index}번째 등롱이 꺼지면 후원 문 앞에서 당신을 기다렸다가, 궁인들의 눈을 피해 함께 우물가로 가서 누이의 편지를 찾기로 당신과 약속했다.`,
        ),
      );
    const crowded = [
      ...said.map(([text]) => card('fact', '당신', text)),
      card('relation', '윤서', '윤서는 당신을 아직 경계한다.'),
      ...plot,
    ].map((item, index) => ({ ...item, id: String(index) }));
    const scene = '윤서가 등롱을 들고 후원 문 앞에서 당신을 기다린다. 등롱이 꺼지면 떠나기로 했다.';
    const answers = said.map(([, line]) => recall(crowded, [scene, scene, line]));
    const loan = parseNotes(
      JSON.stringify([card('fact', '옥비녀', '당신은 윤서에게 옥비녀를 맡겼다.')]),
      [],
    );
    const gift = parseNotes(
      JSON.stringify([card('relation', '윤서', '당신은 윤서에게 옥비녀를 아주 주었다.', 1)]),
      loan,
    );
    const trust = parseNotes(JSON.stringify([card('relation', '윤서', '윤서는 당신을 믿는다.')]), [
      ...loan,
      ...gift,
    ]);
    const held = currentNotes([...loan, ...gift, ...trust]).map((note) => note.text);
    return {
      onInProduction:
        getProductionModels({ OPENAI_API_KEY: 'eval', ANTHROPIC_API_KEY: 'eval' }).runSummaries ===
        true,
      trialCostsNothing: early === 0,
      recordsOnItsOwn:
        first.length === 1 &&
        first[0].includes(vow) &&
        first[0].includes('6번째로') &&
        !first[0].includes('7번째로'),
      secretsStayOut:
        !first[0].includes(work.privateConfig.systemPrompt.slice(0, 40)) &&
        work.privateConfig.endings.every((ending) => !first[0].includes(ending.text.slice(0, 40))),
      promiseOutlivesTheWindow:
        !eighth.includes(vow) && eighth.includes('누이에게 전하겠다고 약속했다'),
      choicesAreNeverLost:
        !last.includes(`"content":"${label}"`) &&
        last.includes(label) &&
        work.publicSnapshot.episodes.slice(0, 2).every((item) => last.includes(item.title)),
      readerCorrects:
        ninth.includes('어머니에게 전하겠다고') &&
        !ninth.includes('누이에게 전하겠다고') &&
        !ninth.includes('은그릇 바닥이 검게'),
      newerReplacesOlder:
        last.includes('이제 당신을 믿는다') &&
        !last.includes('아직 경계한다') &&
        lastTexts.length === 2,
      giftOutlivesFeelings: held.length === 2 && held[0].includes('아주 주었다'),
      pathsDoNotMix:
        back.some((text) => text.includes('아직 경계한다')) &&
        back.some((text) => text.includes('붉은 실')) &&
        !back.some((text) => text.includes('이제 당신을 믿는다')),
      copyKeepsMemory: JSON.stringify(await texts(copy.chat.id)) === JSON.stringify(lastTexts),
      promisesDoNotCrowdOut: answers.every(
        (notes, index) =>
          notes.some((note) => note.text === said[index][0]) &&
          notes.some((note) => note.kind === 'relation') &&
          notes.some((note) => note.text === plot.at(-1).text),
      ),
      picksWhatMatters: picked.length < many.length && picked.some((item) => item.about === '누이'),
      brokenRecordRetries: broken.length === 1 && !afterBroken.length && first.length === 1,
    };
  },
};
