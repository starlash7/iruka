import { makeDraft } from '../../src/features/studio/draft.ts';
export default {
  title: '작가가 쓰다 만 초안을 지우고, 발행한 작품은 지워지지 않는다',
  input:
    '작가가 새 초안을 두 개 만들고 하나에 이미지 칸을 등록한 뒤 지운다. 다른 사람이 남은 초안을, 작가가 발행한 작품을 지우려고도 해 본다.',
  expected:
    '지운 초안만 목록에서 사라지고 다시 열리지 않는다. 남의 초안과 발행한 작품은 거절되고 그대로 남아 독자가 계속 읽는다.',
  criteria: {
    draftIsGone: '지운 초안이 목록에 없고 다시 열리지 않는가?',
    nothingLeftBehind: '지운 초안의 원고와 이미지 칸이 DB에 남지 않는가?',
    otherDraftStays: '지우지 않은 초안은 그대로인가?',
    strangerIsRefused: '다른 사람의 삭제 요청을 거절하는가?',
    publishedIsRefused: '발행한 작품의 삭제를 거절하는가?',
    readersKeepReading: '거절한 뒤에도 독자가 그 작품을 열 수 있는가?',
  },
  async run(world) {
    const published = world.workId('dragon-roommate'),
      did = (
        await world.db.query(
          'SELECT u.privy_did FROM works w JOIN users u ON u.id=w.owner_id WHERE w.id=$1',
          [published],
        )
      ).rows[0].privy_did,
      author = did.replace('did:privy:', '');
    const send = async (who, method, path = '', body) => {
      const response = await world.handle(
        new Request(`http://eval.local/api/studio/works${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${who}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body: body && JSON.stringify(body),
        }),
      );
      return { status: response.status, data: (await response.json()).data };
    };
    const first = (await send(author, 'POST', '', makeDraft())).data.work.id,
      second = (await send(author, 'POST', '', makeDraft())).data.work.id;
    await send(author, 'POST', `/${first}/assets`, { code: 'A', label: '문' });
    const stranger = await send('case-45-stranger', 'DELETE', `/${second}`),
      own = await send(author, 'DELETE', `/${first}`),
      refused = await send(author, 'DELETE', `/${published}`);
    const listed = (await send(author, 'GET')).data.map((item) => item.id),
      reopened = await send(author, 'GET', `/${first}`),
      left = (
        await world.db.query(
          'SELECT (SELECT count(*) FROM studio_drafts WHERE work_id=$1)::int+(SELECT count(*) FROM studio_assets WHERE work_id=$1)::int+(SELECT count(*) FROM works WHERE id=$1)::int AS rows',
          [first],
        )
      ).rows[0].rows;
    const page = await world.handle(new Request(`http://eval.local/api/works/${published}`));
    return {
      draftIsGone: own.status === 200 && !listed.includes(first) && reopened.status === 404,
      nothingLeftBehind: left === 0,
      otherDraftStays: listed.includes(second),
      strangerIsRefused: stranger.status === 403,
      publishedIsRefused: refused.status === 409 && listed.includes(published),
      readersKeepReading: page.status === 200,
    };
  },
};
