import { createReaderApi } from '../../src/features/discover/readerApi.ts';
import { completed } from '../world.mjs';
export default {
  title: '로그인 없이 다섯 번 대화해 보고, 로그인하면 그 대화를 이어 간다',
  input:
    '로그인하지 않은 독자가 「마법학원 꼴찌석」에서 다섯 번 말하고 한 번 더 말한 뒤 로그인한다.',
  expected:
    '다섯 번은 답이 오고 여섯 번째는 막힌다. 로그인하면 대화가 내 계정으로 옮겨진다. 한 사람이나 하루 전체의 체험 수에는 한도가 있다.',
  criteria: {
    playsWithoutLogin: '로그인 없이 다섯 번 모두 답을 받는가?',
    stopsAtLimit: '여섯 번째 요청은 모델을 부르지 않고 막히는가?',
    onlyChat:
      '체험 중에는 찜, 댓글, 프로필, 스튜디오를 쓸 수 없고, 모델 비용이 드는 기억 정리도 따로 시킬 수 없는가?',
    conversationFollows: '로그인하면 나눈 대화가 새 계정에 그대로 있는가?',
    oldPassStops: '옮긴 뒤에는 체험 토큰으로 아무것도 할 수 없는가?',
    addressLimit: '같은 주소에서 하루 네 번째 체험은 거절되는가?',
    dailyLimit: '하루 전체 한도를 넘는 체험은 주소가 달라도 거절되는가?',
  },
  async run(world) {
    const call = async (path, { method = 'GET', token, body, ip = '203.0.113.1' } = {}) => {
      const response = await fetch(path, {
        method,
        headers: {
          'content-type': 'application/json',
          'x-iruka-client-ip': ip,
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, data: (await response.json().catch(() => ({}))).data };
    };
    const issue = (ip) => call('/api/guest', { method: 'POST', ip }),
      fail = Object.fromEntries(Object.keys(this.criteria).map((key) => [key, false]));
    const token = (await issue('203.0.113.1')).data?.token;
    if (!token) return fail;
    const guest = world.reader(token),
      chat = await guest.open('academy-last-seat');
    let replies = 0;
    for (let i = 1; i <= 5; i++)
      if (completed(await chat.say(`체험 ${i}`, `리네트가 ${i}번째로 답한다.`))) replies++;
    let called = false;
    await chat
      .say('체험 6', () => {
        called = true;
        return '나오면 안 되는 답';
      })
      .catch(() => {});
    const work = world.workId('academy-last-seat'),
      denied = await Promise.all([
        call('/api/me/favorites', { token }),
        call(`/api/works/${work}/comments`, { method: 'POST', token, body: { body: '안녕' } }),
        call('/api/me', { method: 'DELETE', token, body: { confirm: '탈퇴' } }),
        call('/api/studio/works', { token }),
        call('/api/credits/history', { token }),
        call(`/api/chats/${chat.id}/summaries`, {
          method: 'POST',
          token,
          body: { messageId: (await guest.api.getChat(chat.id)).chat.activeMessageId },
        }),
      ]);
    const claimed = (
        await call('/api/guest/claim', { method: 'POST', token: 'case-13', body: { token } })
      ).data,
      moved = claimed?.chats?.[0]?.to;
    const view = moved
      ? await createReaderApi({ getAccessToken: async () => 'case-13' }).getChat(moved)
      : null;
    const after = await call('/api/chats', { token });
    const second = await issue('203.0.113.1'),
      third = await issue('203.0.113.1'),
      fourth = await issue('203.0.113.1');
    const others = [];
    for (let i = 0; i < 4; i++) others.push((await issue(`198.51.100.${i}`)).status);
    return {
      playsWithoutLogin: replies === 5,
      stopsAtLimit: !called,
      onlyChat: denied.every((item) => item.status === 401),
      conversationFollows:
        !!view &&
        [1, 2, 3, 4, 5].every(
          (i) =>
            view.messages.some((m) => m.content === `체험 ${i}`) &&
            view.messages.some((m) => m.content.includes(`${i}번째로 답한다`)),
        ),
      oldPassStops: after.status === 401,
      addressLimit: second.status === 201 && third.status === 201 && fourth.status === 429,
      dailyLimit: others.join() === '201,201,429,429',
    };
  },
};
