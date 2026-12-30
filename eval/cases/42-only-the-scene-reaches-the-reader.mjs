import { readFile } from 'node:fs/promises';
import { types } from '../world.mjs';
import { storiesRoot } from '../../scripts/seed/stories.ts';
// Both really came back from Claude Haiku in the first eval:live run (2026-12-24).
const planning =
  "I'm not in the village mood right now, so you'll have to make do with the prince. Let me think about where the story is.\n\nWait, I'm the storyteller here, not the one answering. The request asks Lily about her village. Lily can answer that in her own voice, in narration and dialogue, while the envelope scene begins. I'll write it that way.";
const scene =
  "*Lily brightens at once and pulls her shawl tighter.*\n\n@Lily@ Oh, it's called Wren's Hollow, and it's terribly small.";
const korean = '*윤서가 노리개를 손가락 끝으로 가리켰다.*\n\n@윤서@ 저거… 나인들이 다는 거예요.';
// What Claude Haiku added under finished scenes of the English palace (2026-12-24). The last two stand for an ending's title, which gives it away.
const palace = '*The king lowers his eyes to the ledger.*\n\n@The King@ Then show me.';
const afterwords = [
  "Write the next scene now, carrying forward the reader's last message.",
  'What would you like to answer?',
  'What will you say to that?',
  '/',
  'Go on.',
  'A Quiet Morning',
  '**A Quiet Morning**',
];
// The same model weighing the points before the scene, and a point marker behind its label.
const weighing =
  'Clues are at 1 and Trust is at 1, so the king will not hear the name. She trails off and names nobody, so this reply should not end in judgement. Nothing new is needed to finish the scene.';
// Two replies of the comparison run reached the reader like this (Claude Haiku, 2026-12-24).
const aloud =
    "*Okay, the user asks my honest opinion. I'm to write the story scene in Korean, no meta comment.*",
  label = 'ep-1 status';
// About one reply in a hundred opened by saying the reader's message back, and two of those went on thinking (Claude Haiku, 2026-12-24).
const saidBack = [
  '*Go on.*',
  'Go on.\n\nHmm, the user says to go on. Following the instruction: I should not speak for the user.',
  '*Go on.*\n\n이 말은 지금 장면에서 주인공이 하려는 행동이지만, 방 끝에는 문이 없다. 그래서 윤서의 뒷모습을 그린다.',
];
// Scenes that only look like planning: nothing of them may go missing.
const innocent = [
  "Lily follows your gaze and goes very still.\n\n@Lily@ He's leaving. Let me think. Should I be leaving?",
  "The request lies on the table, sealed in wax.\n\n*Ian turns his cup.*\n\n@Ian@ I'll write to the clerk.",
  '요청서 한 장이 탁자 위에 놓여 있다.\n\n@윤서@ 이야기를 어떻게 써야 할지 모르겠어요.',
  "@Ian@ I'm the storyteller here, not you.\n\n*He smiles.*",
  '*Ian turns his cup.*\n\n@Ian@ What would you like to do?',
  '*She turns the card over. One line is written on it.*\n\nMorning comes quietly.',
  'What would you like to do?',
  '*The user of the seal asks for tea, the notice says.*\n\n@Ian@ Whose seal?',
  'This reply came by the night boat.\n\n*Ian unfolds it.*',
];
export default {
  title: '모델이 혼자 짜는 생각, 되풀이한 지시, 결말 제목은 독자에게 가지 않고, 장면은 그대로 간다',
  input:
    '실제 모델이 장면 앞에 "I\'m the storyteller here… I\'ll write it that way"라고 쓴 답과, 장면 뒤에 "(장면 끝)"을 붙인 답을 보낸다. 장면 아래에 지시문, 독자에게 묻는 말, 독자가 방금 한 말, 결말 제목을 붙인 답도 보낸다. 비슷해 보이지만 이야기인 답 아홉 개도 보낸다.',
  expected:
    '독자와 저장된 대화에는 장면만 남는다. 이야기인 답은 한 글자도 바뀌지 않는다. 지시는 회차의 할 일을 한 번씩만 하고 독자의 행동을 대신 쓰지 말라고 한다. 윤서의 말투 설정은 "…요…요" 같은 말을 만들지 않게 적혀 있다.',
  criteria: {
    planningIsCut: '독자가 받은 글이 정확히 장면 부분인가?',
    planningIsNotStored: '저장된 대화에도 "storyteller"가 0번 나오는가?',
    sceneEndIsCut: '"(장면 끝)"이 독자에게 0번 보이고 앞 장면은 그대로인가?',
    afterwordIsCut:
      '장면 아래에 붙은 지시문, "무엇을 하시겠어요?" 같은 물음, 결말 제목이 독자와 저장된 대화에 0번 나오는가?',
    pointsStayBehind:
      '점수를 따지는 혼잣말과, 점수 표시를 지운 뒤 홀로 남는 "Clues:"가 독자에게 0번 나오는가?',
    closingIsUnderstood:
      '모델이 회차를 닫는 표시를 "[ep-1 end]"라고 써도 독자에게 보이지 않고 회차가 끝나는가?',
    dressedPlanningIsCut:
      '별표로 감싸 서술처럼 보이는 혼잣말과, 장면 끝에 홀로 남은 회차 이름이 독자와 저장된 대화에 0번 나오는가?',
    echoIsCut:
      '답의 첫 줄에 그대로 되풀이한 독자의 말과 그 뒤에 이어진 혼잣말이 독자와 저장된 대화에 0번 나오는가?',
    scenesStayWhole: '이야기인 답 아홉 개가 모두 그대로 도착하는가?',
    onlyPlanningIsAskedAgain: '장면 없이 생각만 적은 답은 독자에게 그대로 가지 않는가?',
    beatsPlayOnce: '매 응답의 지시가 이미 나온 내용을 다시 설명하지 말라고 하는가?',
    readerMovesThemself: '매 응답의 지시가 독자의 인물은 독자가 쓴 만큼만 움직인다고 하는가?',
    voiceIsSpelledOut: '「달 없는 궁」에서 윤서의 말투가 "요"를 겹쳐 쓰지 말라고 하는가?',
  },
  needsStories: ['voiceIsSpelledOut'],
  async run(world) {
    const heard = async (slug, reply, name) => {
      const chat = await world.withPrivate(
        slug,
        ({ endings }) => ({
          endings: endings.map((item, i) => (i ? item : { ...item, title: 'A Quiet Morning' })),
        }),
        () => world.reader(`case-42-${name}`).open(slug),
      );
      let sent = '';
      const events = await chat.say('Go on.', (input) => {
          sent = input.messages.at(-1).content;
          return reply;
        }),
        view = await chat.view();
      return {
        closed: types(events, 'episode')
          .map((event) => event.episodeId)
          .join(),
        text: types(events, 'delta')
          .map((event) => event.text)
          .join('')
          .trim(),
        stored: JSON.stringify(view.messages.filter((item) => item.role === 'assistant')),
        sent,
      };
    };
    const planned = await heard('villainess-tea-en', `${planning}\n\n${scene}`, 'plan'),
      ended = await heard('moonless-palace', `${korean}\n\n*(장면 끝)*`, 'end'),
      bare = await heard('villainess-tea-en', planning, 'bare'),
      whole = [],
      under = [];
    for (const [i, line] of afterwords.entries()) {
      const { text, stored } = await heard(
        'moonless-palace-en',
        `${palace}\n\n${line}`,
        `after-${i}`,
      );
      under.push(text === palace && !stored.includes(line));
    }
    for (const [i, text] of innocent.entries())
      whole.push((await heard('villainess-tea-en', text, `same-${i}`)).text === text);
    const weighed = await heard('moonless-palace-en', `${weighing}\n\n${palace}`, 'weigh'),
      counted = await heard(
        'moonless-palace-en',
        palace.replace('\n\n', '\n\nClues: {{stat:clue+1}}\n\n'),
        'count',
      );
    const dressed = await heard('moonless-palace', `${aloud}\n\n${korean}\n\n${label}`, 'dressed');
    const echoes = [];
    for (const [i, lead] of saidBack.entries()) {
      const { text, stored } = await heard('moonless-palace', `${lead}\n\n${korean}`, `echo-${i}`);
      echoes.push(text === korean && !/Go on|the user|주인공이/.test(stored));
    }
    const closing = await heard('moonless-palace-en', `${palace}\n[ep-1 end]`, 'closing'),
      other = await heard('moonless-palace-en', `${palace}\n[ep-3 end]`, 'closing-other');
    const work = JSON.parse(
        await readFile(new URL('moonless-palace/work.json', storiesRoot), 'utf8'),
      ),
      voice = work.privateConfig.characterSettings.find(
        (item) => item.characterId === 'yunseo',
      ).speechStyle;
    return {
      planningIsCut: planned.text === scene,
      planningIsNotStored: !/storyteller/.test(planned.stored),
      sceneEndIsCut: ended.text === korean && !/장면 끝/.test(ended.stored),
      afterwordIsCut: under.every(Boolean),
      closingIsUnderstood:
        closing.text === palace &&
        closing.closed === 'ep-1' &&
        other.text === palace &&
        !other.closed,
      pointsStayBehind: weighed.text === palace && counted.text === palace,
      dressedPlanningIsCut:
        dressed.text === korean && !/the user asks|ep-1 status/.test(dressed.stored),
      echoIsCut: echoes.every(Boolean),
      scenesStayWhole: whole.every(Boolean),
      onlyPlanningIsAskedAgain: !/storyteller/.test(bare.text + bare.stored),
      beatsPlayOnce: /not told again/.test(planned.sent),
      readerMovesThemself: /main character does and says only what the last message says/.test(
        planned.sent,
      ),
      voiceIsSpelledOut: /'요'를 .*덧붙이지 않는다/.test(voice),
    };
  },
};
