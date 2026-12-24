import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createModelRuntime } from '../../server/models/index.ts';
import { calibrate, grade, limited, questions, requireOtherModel, samples } from './grade.mjs';
import { dollars, measure } from './measure.mjs';
import { readStories } from './play.mjs';

// Usage: npm run eval:live                              free: scripted replies and a scripted grader, to check the tool itself
//        ANTHROPIC_API_KEY=... npm run eval:live -- --live   paid: at most 40 calls. Only when the user asked for it.
//        --writer=<model> --grader=<model>              which models to use
const live = process.argv.includes('--live'),
  option = (name, standard) =>
    process.argv.find((item) => item.startsWith(`--${name}=`))?.split('=')[1] ?? standard;
const writer = option('writer', 'claude-haiku-5-5'),
  grader = option('grader', 'claude-opus-5-6'),
  mostCalls = 40;
requireOtherModel(writer, grader);
// A model without a known price stops here, before anything is paid for.
if (live) for (const model of [writer, grader]) dollars(model, { input: 0, output: 0 });
const key = live ? process.env.ANTHROPIC_API_KEY : null;
if (live && !key)
  throw new Error('--live에는 ANTHROPIC_API_KEY가 필요해요. 키는 .env에서 읽지 않아요.');
// One limit for both models, on the request itself, so a second try inside the server counts too. The world replaces fetch, so the real one is kept here.
const send = limited(mostCalls, globalThis.fetch),
  used = {};
const connect = (modelId) => {
  const policy = {
    maxContextTokens: 32000,
    maxOutputCharacters: 8000,
    reservedCredits: 3,
    actualCredits: () => 2,
  };
  const { model } = createModelRuntime({
    provider: 'anthropic',
    apiKey: key,
    modelId,
    timeoutMs: 55000,
    maxOutputTokens: 6000,
    policy,
    safety: { id: 'eval-live', check: async () => true },
    fetch: async (...args) => send(...args),
  });
  return {
    async *stream(input) {
      for await (const event of model.stream(input)) {
        if (event.type === 'usage') {
          const sum = (used[modelId] ??= { calls: 0, input: 0, output: 0 });
          sum.calls++;
          sum.input += event.inputTokens;
          sum.output += event.outputTokens;
        }
        yield event;
      }
    },
  };
};
const judge = live && connect(grader);
const ask = async (prompt) => {
  if (!live)
    return JSON.stringify(
      Object.fromEntries(
        Object.keys(questions).map((id) => [
          id,
          { yes: !prompt.includes(samples.bad.turns[0].reply), why: '대본' },
        ]),
      ),
    );
  let text = '';
  for await (const event of judge.stream({
    messages: [{ role: 'user', content: prompt }],
    signal: AbortSignal.timeout(60000),
  }))
    if (event.type === 'delta') text += event.text;
  return text;
};
// The grader is tested first: if it cannot be trusted, the stories are not paid for.
await calibrate(ask);
const stories = await readStories(live ? connect(writer) : undefined),
  answers = await Promise.all(stories.map((story) => grade(ask, story)));
let passed = 0,
  total = 0;
const report = [
  `# 실제 모델 채점${live ? '' : ' (연습: 대본 응답, 무료)'}`,
  '',
  `쓰는 모델 ${writer}, 채점 모델 ${grader}`,
];
stories.forEach((story, at) => {
  const rows = [
    [
      '모든 응답이 끝까지 왔는가?',
      { yes: story.turns.every((turn) => turn.completed && turn.reply), why: '' },
    ],
    ...Object.entries(answers[at]).map(([id, answer]) => [questions[id], answer]),
  ];
  report.push('', `## ${story.title}`, '');
  for (const [question, answer] of rows) {
    total++;
    if (answer.yes) passed++;
    else console.log(`아니오  ${story.title}  ${question}  ${answer.why}`);
    report.push(`- ${answer.yes ? '예' : '아니오'}: ${question} ${answer.why}`);
  }
  for (const turn of story.turns) report.push('', `> ${turn.line}`, '', turn.reply);
});
const folder = fileURLToPath(new URL('../../.context/live/', import.meta.url)),
  file = `${folder}${new Date().toISOString().replace(/[:.]/g, '-')}${live ? '' : '-practice'}.md`;
report.push('', `사용량: ${JSON.stringify(used)}`);
mkdirSync(folder, { recursive: true });
writeFileSync(file, report.join('\n'), { mode: 0o600 });
console.log(`\n${live ? '실제 모델' : '연습(무료)'}: 예 ${passed}/${total}. 전체 대화: ${file}`);
if (live) {
  const result = measure({
      date: new Date().toISOString().slice(0, 10),
      writer,
      grader,
      turns: stories.flatMap((story) => story.turns),
      used,
      yes: passed,
      questions: total,
    }),
    cost = Object.entries(used).reduce((sum, [model, use]) => sum + dollars(model, use), 0);
  writeFileSync(new URL('latest.json', import.meta.url), `${JSON.stringify(result, null, 1)}\n`);
  console.log(
    `사용량: ${JSON.stringify(used)}, 약 $${cost.toFixed(3)}\n측정값(eval/live/latest.json): ${JSON.stringify(result)}`,
  );
}
process.exit(passed === total ? 0 : 1);
