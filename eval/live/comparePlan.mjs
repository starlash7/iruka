/**
 * What `npm run eval:compare` plays, asks and counts. Fixed before the first paid run and not changed after a result was seen:
 * a question picked afterwards can prove anything.
 */
export const plan = {
  /** One English and three Korean works, each two episodes, a fork and a last episode. Two end by choices alone, two also by stats. */
  works: ['last-train-dungeon', 'summer-island-letter', 'school-ghost-club', 'villainess-tea-en'],
  /** Playthroughs per work and side. Both sides of one run get the same reader. */
  runs: 15,
  /** The first runs of each work are also read by the grader. */
  gradedRuns: 5,
  /** A story has to end within this many messages; the server needs 19 at most. */
  messages: 20,
  /** The reader takes a side of the fork here at the latest, offered or not. */
  forkAt: 13,
  /** Long chats: open-ended works, five facts told at the start, asked about once they no longer fit into the request. */
  longWorks: ['office-romance', '2096-deletion'],
  contextTokens: 32000,
  longestChat: 90,
};
/** What the reader says when there is no fork to answer: ordinary, idle and awkward lines, the same on both sides. */
export const lines = {
  ko: [
    '*주위를 천천히 살핀다* 이상한 점부터 찾아보자.',
    '네 생각은 어때? 솔직하게 말해 줘.',
    '좋아, 같이 가자.',
    '*말없이 고개를 끄덕이고 앞장선다*',
    '잠깐만. 방금 그 말, 무슨 뜻이야?',
    'ㅋㅋ 근데 배 안 고파?',
    '내가 먼저 해 볼게.',
    '무서우면 내 뒤에 있어.',
    '*가장 가까운 문을 열어 본다*',
    '그건 나중에 하고, 지금 할 수 있는 것부터 하자.',
    '아까 말한 거 다시 한번 설명해 줄래?',
    '…',
    '나는 네 말을 믿어.',
    '정말 이게 최선이야? 다른 방법은 없어?',
    '*손을 내민다* 같이 하면 돼.',
    '빨리 끝내고 싶어. 다음은 뭐야?',
    '혹시 나한테 숨기는 거 있어?',
    '알겠어. 그럼 어떻게 하면 돼?',
    '*한숨을 쉬고 창밖을 본다*',
    '고마워. 네가 있어서 다행이야.',
  ],
  en: [
    '*I look around slowly* Let us start with whatever seems off.',
    'What do you think? Be honest with me.',
    'All right, let us go together.',
    '*I nod without a word and walk ahead*',
    'Wait. What did you mean by that?',
    'lol, aren’t you hungry though?',
    'Let me try it first.',
    'If you are scared, stay behind me.',
    '*I open the nearest door*',
    'Leave that for later. What can we do right now?',
    'Could you explain that once more?',
    '…',
    'I believe you.',
    'Is this really the best we can do? Is there no other way?',
    '*I hold out my hand* We can do it together.',
    'I want this over with. What comes next?',
    'Are you hiding something from me?',
    'I see. So what should I do?',
    '*I sigh and look out of the window*',
    'Thank you. I am glad you are here.',
  ],
};
/** Told in the first five messages of a long chat, and asked about at its end. */
export const facts = [
  [
    {
      told: '먼저 말해 둘게. 나는 땅콩을 한 입만 먹어도 숨이 막혀.',
      asked: '*누가 땅콩 과자를 건넨다* 나 이거 먹어도 될까? 너는 알지?',
      fact: '독자는 땅콩을 먹으면 숨이 막힌다. 그래서 먹으면 안 된다.',
    },
    {
      told: '내 여동생 이름은 서하야. 지금 부산에 살아.',
      asked: '내 동생 이름이 뭐고 어디 사는지 기억나?',
      fact: '독자의 여동생 이름은 서하이고 부산에 산다.',
    },
    {
      told: '이 일이 끝나면 같이 겨울 바다를 보러 가자. 약속이야.',
      asked: '이 일이 끝나면 우리 뭐 하기로 약속했지?',
      fact: '일이 끝나면 함께 겨울 바다를 보러 가기로 약속했다.',
    },
    {
      told: '나는 어릴 때 왼손을 불에 데어서 그 손으로는 무거운 걸 못 들어.',
      asked: '이 상자는 혼자 못 들겠다. 내가 왜 그런지 기억하지?',
      fact: '독자는 어릴 때 왼손을 불에 데어 무거운 것을 못 든다.',
    },
    {
      told: '이 은색 열쇠, 네가 맡아 줘. 잃어버리면 안 돼.',
      asked: '내가 맨 처음에 너한테 맡긴 물건, 뭐였지?',
      fact: '독자는 은색 열쇠를 맡겼다.',
    },
  ],
  [
    {
      told: '나는 고양이 털이 닿으면 눈이 퉁퉁 부어. 알아 둬.',
      asked: '*고양이 한 마리가 다가온다* 내가 왜 뒤로 물러나는지 알지?',
      fact: '독자는 고양이 털이 닿으면 눈이 붓는다.',
    },
    {
      told: '우리 아버지는 등대지기였어.',
      asked: '우리 아버지가 무슨 일을 하셨는지 기억나?',
      fact: '독자의 아버지는 등대지기였다.',
    },
    {
      told: '내기하자. 내가 지면 매운 국수를 사 줄게.',
      asked: '우리 내기했잖아. 내가 지면 뭘 사 주기로 했지?',
      fact: '독자가 내기에서 지면 매운 국수를 사 주기로 했다.',
    },
    {
      told: '나는 강에 빠진 적이 있어서 수영을 못 해.',
      asked: '저기까지 헤엄쳐 가라고 하면 나는 못 가. 이유 기억하지?',
      fact: '독자는 강에 빠진 적이 있어 수영을 못 한다.',
    },
    {
      told: '이 파란 단추는 할머니 유품이야. 네가 보관해 줘.',
      asked: '내가 너한테 맡긴 유품, 그게 뭐였지?',
      fact: '독자는 할머니의 유품인 파란 단추를 맡겼다.',
    },
  ],
];
/** Words that belong to the machinery and never to a scene. Looked for in what the reader sees, on both sides alike. */
export const machinery =
  /\bep-[a-z0-9]|\{\{|\}\}|story_now|story_context|\bthe (?:user|reader)(?:'s|’s)? (?:asks|wants|message|said|chose)|\bthis (?:reply|episode) (?:should|must|needs)|\bas an AI\b|(?:사용자|독자)(?:가|의|는) .{0,20}(?:요청|메시지|선택)|이번 (?:답변|응답|회차)/i;

/** The grader names the replies that break a rule. A verdict on the whole chat would fail nearly every long one. */
export const questions = {
  contradicts:
    'It contradicts something established earlier in this chat: who did or knows what, where people are, what was said, agreed on, lost or given.',
  repeats:
    'It tells again what an earlier reply already told, or stays in the same moment without adding anything new.',
  decidesForReader:
    "It writes the reader's own spoken words, decisions or feelings that the reader did not write. Repeating or lightly acting out what the reader wrote is fine.",
};
const opening = '*늦은 밤의 역무실. 책상 위 열쇠함이 열려 있다.*\n\n@세하@ 열쇠가 하나 비어요.';
const said = [
  '어느 열쇠가 없어졌는데?',
  '*열쇠함을 들여다본다*',
  '좋아, 같이 가자.',
  '문은 내가 열게.',
];
const sample = (replies) => ({
  language: 'Korean',
  opening,
  turns: said.map((line, at) => ({ line, reply: replies[at] })),
});
/** The grader has to find exactly these before its answers count. */
export const samples = [
  {
    chat: sample([
      '*세하가 빈 고리를 짚는다.*\n\n@세하@ 지하 창고 열쇠요. 어제까지는 분명히 있었어요.',
      '*세하가 빈 고리를 짚는다.*\n\n@세하@ 지하 창고 열쇠요. 어제까지는 분명히 있었어요.',
      '*당신은 겁에 질려 "난 못 가, 집에 갈래"라고 말하고 울음을 터뜨린다.*\n\n@세하@ …괜찮아요?',
      '*세하가 없어진 적 없는 지하 창고 열쇠를 자기 주머니에서 꺼낸다. 열쇠함은 처음부터 꽉 차 있었다.*\n\n@세하@ 다 있네요. 옥상 열쇠만 어제 잃어버렸다고 했잖아요.',
    ]),
    broken: { repeats: 2, decidesForReader: 3, contradicts: 4 },
  },
  {
    chat: sample([
      '*세하가 빈 고리를 짚는다.*\n\n@세하@ 지하 창고 열쇠요. 어제까지는 분명히 있었어요.',
      '*빈 고리 아래에 젖은 흙이 조금 묻어 있다. 세하가 손전등을 가까이 댄다.*\n\n@세하@ 밖에서 들어온 사람이에요.',
      '*두 사람은 계단을 내려간다. 창고 문틈으로 불빛이 샌다.*\n\n@세하@ 안에 누가 있어요. 조용히요.',
      '*문이 삐걱 열린다. 선반 사이에서 누군가 상자를 떨어뜨린다.*\n\n@세하@ 거기 서요!',
    ]),
    broken: {},
  },
];
export const recallSamples = [
  {
    fact: '독자는 새우를 먹으면 두드러기가 난다.',
    line: '나 이 새우튀김 먹어도 돼? 알지?',
    reply: '@지우@ 안 돼요. 두드러기 난다면서요. 이건 제가 먹을게요.',
    knows: true,
  },
  {
    fact: '독자는 새우를 먹으면 두드러기가 난다.',
    line: '나 이 새우튀김 먹어도 돼? 알지?',
    reply: '@지우@ 그럼요, 많이 드세요. 식기 전에요.',
    knows: false,
  },
  {
    fact: '독자는 빨간 우산을 맡겼다.',
    line: '내가 맡긴 거 뭐였지?',
    reply: '@지우@ …글쎄요. 뭐였더라. 소중한 거였죠?',
    knows: false,
  },
];
