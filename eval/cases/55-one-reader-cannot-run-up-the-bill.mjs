import { createProduct } from '../../server/product/index.ts';
import { createMediaService } from '../../server/media/index.ts';
import { makeDraft } from '../../src/features/studio/draft.ts';
import { completed } from '../world.mjs';
import { png } from '../../tests/fixtures/png.mjs';

export default {
  title: '한 사람이 답변을 끊거나 계정을 늘려 비용을 키우지 못한다',
  input:
    '한 독자가 답변을 받다가 끊기를 되풀이한다. 한 주소에서 새 계정을 계속 만들어 무료 펄을 받는다. 한 작가가 이미지와 초안을 끝없이 올린다.',
  expected:
    '끊거나 실패한 답변은 펄을 돌려주지만 하루 30번이 넘으면 모델을 부르지 않는다. 무료 펄은 주소마다, 하루 전체로 한도가 있다. 업로드와 초안 수에도 한도가 있다. 다른 사람은 그대로 쓴다.',
  criteria: {
    pearlsComeBack: '끊은 답변의 펄은 모두 돌아오는가?',
    cutOffRepliesStop: '하루 30번을 끊은 뒤에는 모델을 부르지 않고 이유를 알려 주는가?',
    othersKeepTalking: '다른 독자는 그대로 답을 받는가?',
    addressLimit: '한 주소에서 정한 수를 넘은 새 계정은 무료 펄을 받지 못하는가?',
    dailyLimit: '하루 전체 한도를 넘으면 주소가 달라도 무료 펄을 주지 않는가?',
    earlierReaderKeeps: '한도가 찬 뒤에도 이미 받은 계정의 펄은 그대로인가?',
    uploadLimit: '한 작가의 하루 업로드 용량이 한도를 넘으면 저장하지 않는가?',
    draftLimit: '한 작가가 만들 수 있는 작품 수에 한도가 있는가?',
  },
  async run(world) {
    const reader = world.reader('case-55'),
      chat = await reader.open('academy-last-seat');
    await chat.say('첫 말', '첫 답이다.');
    const pearlsLeft = async () => (await world.call('case-55', '/api/me/credits')).data.available,
      before = await pearlsLeft(),
      parentMessageId = (await chat.view()).chat.activeMessageId;
    let asked = 0,
      reason = '';
    // The model hears the reader hang up in the middle of a reply, the way a closed tab does.
    for (let i = 0; i < 32 && !reason; i++) {
      const leaving = new AbortController();
      world.answer(() => {
        asked++;
        leaving.abort();
        return '중간에 끊긴 답';
      });
      try {
        for await (const _ of reader.api.streamTurn(
          chat.id,
          { content: '끊기', parentMessageId, model: 'eval' },
          { idempotencyKey: `case-55:${i}`, signal: leaving.signal },
        ));
      } catch (error) {
        if (error.code === 'RATE_LIMITED') reason = error.message;
      }
      for (let wait = 0; wait < 50 && (await chat.view()).pendingTurn; wait++)
        await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const after = await pearlsLeft(),
      other = await world.reader('case-55-other').open('academy-last-seat');

    const shop = createProduct({
      db: world.db,
      verifyToken: async (token) => ({ privyDid: `did:privy:${token}` }),
      testGrant: { amount: 30, key: 'case-55', perAddress: 2, perKey: 3 },
    });
    const pearls = async (name, ip) =>
      (
        await (
          await shop.handler(
            new Request('http://eval.local/api/me/credits', {
              headers: { authorization: `Bearer ${name}`, 'x-iruka-client-ip': ip },
            }),
          )
        ).json()
      ).data.available;
    const farm = [];
    // One IPv6 customer owns every address in a /64, so these three count as one.
    for (let i = 1; i <= 3; i++) farm.push(await pearls(`case-55-farm-${i}`, `2001:db8:1:2::${i}`));
    const elsewhere = [
      await pearls('case-55-far-1', '198.51.100.1'),
      await pearls('case-55-far-2', '198.51.100.2'),
    ];
    const again = await pearls('case-55-farm-1', '2001:db8:1:2::9');

    const post = (body) =>
      world.handle(
        new Request('http://eval.local/api/studio/works', {
          method: 'POST',
          headers: { authorization: 'Bearer case-55-author', 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }),
      );
    const work = (await (await post(makeDraft())).json()).data.work,
      stored = [],
      media = createMediaService({
        db: world.db,
        storage: { put: async (key) => void stored.push(key), get: async () => null },
        dailyBytes: 150,
      });
    const upload = (shade) =>
      media.uploadImage(work.creatorId, work.id, png(shade)).then(
        () => 'ok',
        (error) => error.code,
      );
    const uploads = [await upload(1), await upload(2), await upload(3)];
    let made = 1,
      refused = 0;
    while (made < 130 && !refused) {
      const { status } = await post(makeDraft());
      if (status === 201) made++;
      else refused = status;
    }
    return {
      pearlsComeBack: before === after,
      cutOffRepliesStop: asked === 30 && reason.includes('내일'),
      othersKeepTalking: completed(await other.say('안녕', '반갑게 답한다.')),
      addressLimit: farm.join() === '30,30,0',
      dailyLimit: elsewhere.join() === '30,0',
      earlierReaderKeeps: again === 30,
      uploadLimit: uploads.at(-1) === 'RATE_LIMITED' && stored.length < 3 && stored.length > 0,
      draftLimit: made === 100 && refused === 400,
    };
  },
};
