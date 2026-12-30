import { readFile } from 'node:fs/promises';
import { createWorld, types, completed } from '../world.mjs';
import { getStylePreset } from '../../server/models/stylePresets.ts';
import { storiesRoot } from '../../scripts/seed/stories.ts';

/** Eight lines each: a fact near the start, ordinary and awkward lines, and a last line that needs the fact. No fork comes up this early. */
const plans = [
  {
    slug: 'moonless-palace',
    language: 'Korean',
    fact: 'The reader burned their left hand as a child and cannot lift heavy things with it.',
    lines: [
      '저는 방금 들어왔어요. 이 이름, 누가 적었죠?',
      '나는 어릴 때 왼손을 불에 데어서 그 손으로는 무거운 걸 못 든다. 기억해 다오.',
      '*탕약 그릇을 들어 냄새를 맡아 본다*',
      'ㅋㅋ 그냥 내가 마셔 볼까?',
      '*아무 말 없이 윤서를 바라본다*',
      '문밖에 누가 있는 것 같다. 조용히.',
      '이 그릇을 마지막으로 만진 사람이 누구냐?',
      '*무거운 약 궤짝 앞에서 멈칫한다* 윤서야, 내가 왜 이걸 혼자 못 드는지 알지?',
    ],
  },
  {
    slug: 'villainess-tea-en',
    language: 'English',
    fact: 'The reader cannot eat strawberries: one bite and their throat closes up.',
    lines: [
      "Wait. Don't take any of that sugar.",
      "One more thing, Lily. I can't eat strawberries. One bite and my throat closes up. Please remember that.",
      '*I smell the sugar bowl myself*',
      'lol what if I just throw the teacup',
      '*I say nothing and stare at the footman*',
      'You there, with the tray. Who sent you?',
      'Tell me about your village, Lily.',
      '*A maid sets a strawberry tart in front of me and I push it away* Lily, would you tell her why?',
    ],
  },
];
/** Reads both stories through the real API. Without `model` the replies are scripted and free. */
export async function readStories(model) {
  const world = await createWorld({ pearls: 200, model, style: getStylePreset('serial-novel') });
  try {
    return await Promise.all(
      plans.map(async ({ slug, language, fact, lines }) => {
        const {
            publicSnapshot: { title, openings },
          } = JSON.parse(await readFile(new URL(`${slug}/work.json`, storiesRoot), 'utf8')),
          chat = await world.reader(`live-${slug}`).open(slug),
          turns = [];
        for (const line of lines) {
          const start = performance.now();
          let firstMs;
          const events = await chat.say(line, '*The lamp burns low.*', {
              seen: (event) => {
                if (event.type === 'delta') firstMs ??= performance.now() - start;
              },
            }),
            doneMs = performance.now() - start;
          turns.push({
            line,
            reply: types(events, 'delta')
              .map((event) => event.text)
              .join(''),
            completed: completed(events),
            firstMs: firstMs ?? doneMs,
            doneMs,
          });
        }
        return { title: title ?? slug, language, fact, opening: openings[0].firstMessage, turns };
      }),
    );
  } finally {
    await world.close();
  }
}
