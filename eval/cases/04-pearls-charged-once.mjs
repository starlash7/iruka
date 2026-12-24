import { completed, startingPearls } from '../world.mjs';
export default {
  title: '펄은 성공한 응답에만 한 번 빠진다',
  input: `펄 ${startingPearls}개로 메시지를 보내고, 같은 요청을 한 번 더 보내고, 모델 오류가 나는 메시지를 보낸다.`,
  expected: '성공한 응답에서만 2개가 빠지고, 재전송과 실패에서는 잔액이 그대로다.',
  criteria: {
    chargedOnSuccess: '성공한 뒤 잔액이 정확히 2개 줄었는가?',
    replayIsFree: '같은 요청을 다시 보낸 뒤에도 잔액이 같은가?',
    replayAddsNothing: '같은 요청을 다시 보낸 뒤에도 메시지 수가 같은가?',
    failureReported: '모델 오류가 난 요청이 completed로 끝나지 않았는가?',
    refundedOnFailure: '실패한 뒤 잔액이 그대로이고 묶인 펄이 0개인가?',
  },
  async run(world) {
    const { api, open } = world.reader('case-04'),
      chat = await open('villainess-tea');
    const parentMessageId = (await chat.view()).chat.activeMessageId,
      request = { key: 'case-04-send', parentMessageId };
    await chat.say('차를 따른다', '찻잔에서 김이 오른다.', request);
    const paid = await api.getBalance(),
      messages = (await chat.view()).messages.length;
    await chat.say('차를 따른다', '두 번째 답은 나오면 안 된다.', request);
    const replayed = await api.getBalance(),
      messagesAfter = (await chat.view()).messages.length;
    const failed = await chat
      .say('잔을 든다', () => {
        throw new Error('model down');
      })
      .catch(() => []);
    const refunded = await api.getBalance();
    return {
      chargedOnSuccess: paid.available === startingPearls - 2 && paid.reserved === 0,
      replayIsFree: replayed.available === paid.available,
      replayAddsNothing: messagesAfter === messages,
      failureReported: !completed(failed),
      refundedOnFailure: refunded.available === paid.available && refunded.reserved === 0,
    };
  },
};
