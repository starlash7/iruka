import { readFile } from 'node:fs/promises';
const yes = () => true;
export default {
  title: '실제 모델 채점은 허락 없이 돈을 쓰지 않고, 봐주는 채점자를 믿지 않는다',
  input:
    'eval:live의 채점 코드를 대본 채점자로 돌린다. 모두 "예"라고 하는 채점자, 모두 "아니오"라고 하는 채점자, 답을 빠뜨리는 채점자, 제대로 보는 채점자, 그리고 두 작품을 8번씩 읽는 연습 실행.',
  expected:
    '일부러 망친 대화를 못 잡거나 멀쩡한 대화를 떨어뜨리는 채점자로는 시작하지 않는다. 빠진 답은 "아니오"다. 쓰는 모델과 채점 모델이 같으면 거절하고, 호출 한도를 넘지 않으며, 두 작품을 끝까지 읽고 채점한다.',
  criteria: {
    lenientGraderIsRejected: '모두 "예"라고 하는 채점자를 거절하는가?',
    harshGraderIsRejected: '모두 "아니오"라고 하는 채점자를 거절하는가?',
    missingAnswerIsNo: '채점자가 빠뜨린 질문은 "아니오"로 세는가?',
    honestGraderIsAccepted:
      '망친 대화의 모든 질문에 "아니오", 멀쩡한 대화의 모든 질문에 "예"라고 하는 채점자는 통과하는가?',
    sameModelIsRejected: '쓰는 모델과 채점 모델이 같으면 거절하는가?',
    callsAreCapped: '한도가 2번이면 세 번째 호출에서 멈추는가?',
    readsBothStories: '연습 실행이 한국어와 영어 작품을 8번씩 읽고 모든 질문에 답을 얻는가?',
    freeByDefault: 'npm run eval:live는 --live 없이 키를 읽지 않고, .env 파일을 열지 않는가?',
  },
  async run() {
    const { calibrate, grade, questions, samples, limited, requireOtherModel } =
        await import('../live/grade.mjs'),
      { readStories } = await import('../live/play.mjs');
    const grader = (decide) => async (prompt) =>
      JSON.stringify(
        Object.fromEntries(
          Object.keys(questions).map((id) => [id, { yes: decide(prompt, id), why: '대본' }]),
        ),
      );
    const honest = grader((prompt) => !prompt.includes(samples.bad.turns[0].reply)),
      rejects = async (run) => {
        try {
          await run();
          return false;
        } catch {
          return true;
        }
      };
    const partial = await grade(
      async () => '{"answersReader":{"yes":true,"why":""}}',
      samples.good,
    );
    const twice = limited(2, async () => 'ok');
    await twice();
    await twice();
    const beforeFetch = globalThis.fetch;
    let stories;
    try {
      stories = await readStories();
    } finally {
      globalThis.fetch = beforeFetch;
    }
    const graded = [];
    for (const story of stories) graded.push(await grade(honest, story));
    const { scripts } = JSON.parse(
        await readFile(new URL('../../package.json', import.meta.url), 'utf8'),
      ),
      runner = await readFile(new URL('../live/run.mjs', import.meta.url), 'utf8');
    return {
      lenientGraderIsRejected: await rejects(() => calibrate(grader(yes))),
      harshGraderIsRejected: await rejects(() => calibrate(grader(() => false))),
      missingAnswerIsNo:
        partial.answersReader.yes === true &&
        Object.entries(partial)
          .filter(([id]) => id !== 'answersReader')
          .every(([, answer]) => answer.yes === false) &&
        Object.keys(partial).length === Object.keys(questions).length,
      honestGraderIsAccepted: !(await rejects(() => calibrate(honest))),
      sameModelIsRejected:
        (await rejects(async () => requireOtherModel('a', 'a'))) &&
        !(await rejects(async () => requireOtherModel('a', 'b'))),
      callsAreCapped: await rejects(() => twice()),
      readsBothStories:
        stories.map((story) => story.language).join() === 'Korean,English' &&
        stories.every(
          (story) =>
            story.turns.length === 8 && story.turns.every((turn) => turn.completed && turn.reply),
        ) &&
        graded.every((answers) => Object.values(answers).every((answer) => answer.yes === true)),
      freeByDefault:
        !scripts['eval:live'].includes('env-file') &&
        /key = live \? process\.env\.ANTHROPIC_API_KEY : null/.test(runner) &&
        runner.split('process.env').length === 2,
    };
  },
};
