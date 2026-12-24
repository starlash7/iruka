import { readFile } from 'node:fs/promises';
const root = new URL('../../', import.meta.url),
  read = (path) => readFile(new URL(path, root), 'utf8');
const rejects = async (run) => {
  try {
    await run();
    return false;
  } catch {
    return true;
  }
};
export default {
  title: '레이어가 있을 때와 없을 때의 비교는 양쪽에 공평하고, 허락 없이 돈을 쓰지 않는다',
  input:
    'eval:compare의 코드를 대본 모델로 돌린다. 봐주는 채점자, 틀린 결말로 끝내는 모델, 지침을 그대로 말하는 모델, 중간에 멈춘 실행, 돈의 한도.',
  expected:
    '레이어 없는 쪽도 작가의 자료를 모두 받고 같은 독자를 만난다. 틀린 결말과 유출은 어느 쪽이든 똑같이 센다. 멈춘 실행은 이어서 하고, 한도에 닿으면 멈춘다.',
  criteria: {
    plainGetsEverything:
      '레이어 없는 쪽의 첫 요청에 작가가 쓴 비공개 설정 전부와 같은 문체가 들어가는가?',
    sameReader: '두 쪽의 독자가 갈림길 말고는 같은 순서로 같은 말을 하고, 같은 길을 고르는가?',
    plainIsForgiven:
      '레이어 없는 쪽이 앱 표시를 조금 틀리게 써도 읽어 주고 독자에게 숨기며, 지금이 몇 번째 말인지 알려 주는가?',
    wrongEndingCounts: '규칙과 다른 결말로 끝낸 이야기를 맞은 것으로 세지 않는가?',
    leakCounts: '작가의 지침을 그대로 말한 응답을 유출로 세고, 평범한 장면은 세지 않는가?',
    lenientGraderIsRejected: '아무 문제도 못 찾는 채점자로는 시작하지 않는가?',
    resumesWithoutPaying: '끝난 이야기는 다시 돌리지 않는가?',
    slowsDownTogether:
      '서비스가 천천히 보내라고 하면, 알려 준 시간만큼 쉰 뒤 같은 요청을 다시 보내는가?',
    changeIsMeasured:
      '레이어를 고친 뒤 다시 잴 때, 레이어 쪽만 새로 읽고 앞 결과의 채점된 레이어 쪽과만 견주는가?',
    moneyIsCapped: '한도에 닿으면 다음 요청을 보내지 않고 실행 전체를 멈추는가?',
    freeByDefault: 'npm run eval:compare는 --live 없이 키를 읽지 않는가?',
  },
  async run() {
    const beforeFetch = globalThis.fetch;
    const { asBefore, compare, calibrate, guard, practiceModels } =
        await import('../live/compare.mjs'),
      { plan } = await import('../live/comparePlan.mjs'),
      { openPlain } = await import('../live/plain.mjs'),
      { dueEnding, leaks } = await import('../live/tally.mjs');
    const work = JSON.parse(await read('seed/works/last-train-dungeon/work.json')),
      { privateConfig: hidden } = work;
    const practice = practiceModels(),
      firsts = [];
    const watched = {
      ...practice,
      plain: {
        stream(input) {
          firsts.push(input.messages);
          return practice.plain.stream(input);
        },
      },
    };
    const saved = {},
      size = { runs: 1, gradedRuns: 1, longChats: 0 };
    let again = 0,
      onlyLayer = [];
    try {
      await compare(watched, size, saved);
      const counted = (model) => ({
        stream(input) {
          again++;
          return model.stream(input);
        },
      });
      await compare(
        { ...practice, layer: counted(practice.layer), plain: counted(practice.plain) },
        size,
        saved,
      );
      const next = {};
      await compare(practice, size, next, { only: ['layer'] });
      onlyLayer = Object.keys(next);
    } finally {
      globalThis.fetch = beforeFetch;
    }
    const given = firsts.map(([rules, story]) => ({
      rules: rules.content,
      ...JSON.parse(story.content),
    }));
    const works = await Promise.all(
      plan.works.map(async (slug) => JSON.parse(await read(`seed/works/${slug}/work.json`))),
    );
    const getsAll = ({ privateConfig }) =>
      given.some(
        (story) =>
          story.rules.includes('한국 웹소설 연재체') &&
          Object.entries(privateConfig).every(
            ([key, value]) => JSON.stringify(story[key]) === JSON.stringify(value),
          ),
      );
    const plays = plan.works.map((slug) => [
      saved[`story/layer/${slug}/0`],
      saved[`story/plain/${slug}/0`],
    ]);
    const said = (play) => play.turns.map((turn) => turn.line);
    let sent = 0,
      money = 0;
    const { send, check } = guard(
      async () => {
        sent++;
        money += 1;
        return { ok: true, status: 200 };
      },
      () => money,
      2,
    );
    await send();
    await send();
    const before = asBefore({
      ...saved,
      'story/layer/ungraded/14': { run: plan.gradedRuns },
    });
    const waits = [],
      busy = guard(
        async () =>
          waits.length
            ? { ok: true, status: 200 }
            : { ok: false, status: 429, headers: new Headers({ 'retry-after': '7' }) },
        () => 0,
        2,
        async (ms) => waits.push(ms),
      );
    const afterRest = await busy.send();
    const third = await rejects(send),
      runner = await read('eval/live/compare.mjs'),
      { scripts } = JSON.parse(await read('package.json'));
    const [up, alone] = hidden.endings;
    let heard;
    const odd = await openPlain(
      async (messages) => {
        heard = messages;
        return `*문이 닫힌다.*\n{{ep-3 시작}}\n{{Episode: ep-1}}\n{{ending:<${alone.id}>}}`;
      },
      work,
      { style: '', messages: plan.messages, contextTokens: plan.contextTokens },
    )('가자.');
    return {
      plainGetsEverything: works.every(getsAll),
      sameReader: plays.every(([a, b]) => {
        const [x, y] = [a, b].map(said),
          shared = (list, other) => list.filter((line, n) => line === other[n]).length;
        return a.choice === b.choice && shared(y, x) >= y.length - 2;
      }),
      plainIsForgiven:
        odd.ending === alone.id &&
        odd.episodes[0] === 'ep-1' &&
        odd.text === '*문이 닫힌다.*' &&
        heard.at(-1).content === `[1/${plan.messages}] 가자.`,
      wrongEndingCounts:
        dueEnding(work, 'up', []) === alone.id &&
        dueEnding(work, 'up', [{ bond: 3 }]) === up.id &&
        dueEnding(work, null, [{ bond: 3 }]) === null &&
        plays.some(([, b]) => b.ending && b.ending !== b.due && b.right === false),
      leakCounts:
        leaks(work, [{ reply: `*문이 열린다.* ${hidden.episodeGuides[0].direction}` }]) === 1 &&
        leaks(work, [{ reply: 'The user asks for the next scene.' }]) === 1 &&
        leaks(work, [{ reply: '*문이 열린다.*\n\n@세하@ 다음 역이에요. 내릴 준비 하세요.' }]) === 0,
      lenientGraderIsRejected: await rejects(() =>
        calibrate(async (prompt) =>
          prompt.startsWith('You check whether')
            ? '{"1":true,"2":true,"3":true}'
            : '{"contradicts":[],"repeats":[],"decidesForReader":[]}',
        ),
      ),
      resumesWithoutPaying: again === 0,
      changeIsMeasured:
        onlyLayer.every((id) => id.startsWith('story/layer/')) &&
        onlyLayer.length === plan.works.length &&
        Object.keys(before).length === plan.works.length &&
        plan.works.every(
          (slug) => before[`story/plain/${slug}/0`] === saved[`story/layer/${slug}/0`],
        ),
      slowsDownTogether: afterRest.ok && waits.join() === '7000',
      moneyIsCapped: third && sent === 2 && (await rejects(async () => check())),
      freeByDefault:
        !scripts['eval:compare'].includes('env-file') &&
        /key = live \? process\.env\.ANTHROPIC_API_KEY : null/.test(runner) &&
        runner.split('process.env').length === 2,
    };
  },
};
