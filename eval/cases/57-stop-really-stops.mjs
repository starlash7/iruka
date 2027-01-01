import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import proxy from '../../api/site.ts';
import { completed } from '../world.mjs';

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export default {
  title: '답변을 멈추면 서버도 멈추고 펄이 돌아온다',
  input:
    '독자가 답변을 기다리다 중단을 누른다. 운영처럼 사이에 있는 서버가 연결을 계속 열어 두어, 화면이 떠난 것을 API가 알 수 없다. 다른 독자도 그 답변을 멈춰 보려 한다.',
  expected:
    '멈춘 답변은 대화에 남지 않고 펄이 돌아온다. 남의 답변은 멈출 수 없고, 멈춘 뒤에는 바로 이어서 말할 수 있다.',
  criteria: {
    endsAsStopped: '중단을 누르면 모델을 기다리지 않고 바로 "중단됨"으로 끝나는가?',
    nothingSaved: '멈춘 답변과 보낸 말이 대화에 남지 않는가?',
    pearlsComeBack: '펄이 모두 돌아오는가?',
    strangerCannotStop: '다른 독자는 그 답변을 멈추지 못하는가?',
    lateStopIsHarmless: '이미 끝난 답변을 멈춰도 답변이 그대로인가?',
    talksOn: '멈춘 뒤 바로 다음 말을 보내 답을 받는가?',
    runsNextToTheApi:
      'API로 넘기는 서버가 지역을 고정할 수 있는 Vercel 함수이고 API와 같은 샌프란시스코에서 도는가? 미들웨어는 지역 설정을 따르지 않아 누를 때마다 1초를 기다린다.',
  },
  async run(world) {
    const reader = world.reader('case-57'),
      stranger = world.reader('case-57-other'),
      chat = await reader.open('academy-last-seat');
    const pearls = async () => (await world.call('case-57', '/api/me/credits')).data.available,
      first = await chat.say('첫 말', '첫 답이다.'),
      before = await pearls(),
      shown = (await chat.view()).messages.length;
    // The model answers only after a second and a half; the stop comes as soon as the reply has begun.
    let strangerGot = '',
      stopping;
    const stop = async (turnId) => {
      strangerGot = await stranger.api.stopTurn(chat.id, turnId).then(
        () => 'stopped',
        (error) => error.code,
      );
      await reader.api.stopTurn(chat.id, turnId);
    };
    const started = Date.now(),
      events = await chat.say('멈출 말', () => pause(1500).then(() => '늦게 온 답'), {
        seen: (event) => {
          if (event.type === 'ready') stopping = stop(event.turnId);
        },
      }),
      took = Date.now() - started;
    await stopping;
    const after = await chat.view(),
      returned = await pearls();
    await reader.api.stopTurn(chat.id, first[0].turnId);
    const config = JSON.parse(
      await readFile(new URL('../../vercel.json', import.meta.url), 'utf8'),
    );
    return {
      endsAsStopped:
        events.at(-1)?.type === 'done' && events.at(-1).status === 'cancelled' && took < 1400,
      nothingSaved: after.messages.length === shown,
      pearlsComeBack: returned === before,
      strangerCannotStop: strangerGot === 'NOT_FOUND',
      lateStopIsHarmless: (await chat.view()).messages.length === shown,
      talksOn: completed(await chat.say('다음 말', '다음 답이다.')),
      runsNextToTheApi:
        config.regions?.join() === 'sfo1' &&
        config.rewrites[0].destination === '/api/site' &&
        typeof proxy.fetch === 'function' &&
        !existsSync(new URL('../../middleware.ts', import.meta.url)),
    };
  },
};
