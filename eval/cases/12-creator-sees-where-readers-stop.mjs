import { createApiClient } from '../../src/shared/apiClient.ts';
export default {
  title: '작가가 모든 작품에서 독자가 어디서 멈췄는지 한 번에 본다',
  input:
    '독자 넷이 「마법학원 꼴찌석」을 연다. 한 명은 열기만 하고, 한 명은 말만 걸고, 한 명은 1화를 마치고, 한 명은 결말까지 간다.',
  expected:
    '작가의 통계에 시작 4, 대화 3, 결말 1이 나오고, 멈춘 곳은 1회차 1명과 2회차 1명이다. 다른 사람은 이 숫자를 볼 수 없다.',
  criteria: {
    counts: '시작 4, 대화 3, 결말 1로 나오는가?',
    stops: '끝내지 않은 대화가 1회차 1개, 2회차 1개로 나오는가?',
    unplayedListed: '아무도 열지 않은 작품도 시작 0으로 목록에 있는가?',
    othersSeeNothing: '작품이 없는 사람에게는 빈 목록이 나오는가?',
    noPersonalData: '응답에 독자 id와 대화 내용이 없는가?',
  },
  async run(world) {
    const slug = 'academy-last-seat',
      id = world.workId(slug),
      open = (name) => world.reader(name).open(slug);
    const owner = (
      await world.db.query(
        'SELECT u.privy_did FROM works w JOIN users u ON u.id=w.owner_id WHERE w.id=$1',
        [id],
      )
    ).rows[0].privy_did;
    const read = async (did) =>
      (
        await createApiClient({
          getAccessToken: async () => did.replace('did:privy:', ''),
        }).request('/api/studio/insights')
      ).data;
    // Other cases read the same works, so this case counts only what it adds.
    const before = await read(owner).catch(() => []),
      was = before.find((item) => item.id === id);
    await open('case-12-a');
    await (await open('case-12-b')).say('READER_LINE', '리네트가 돌아본다.');
    await (await open('case-12-c')).say('READER_LINE', '글자가 켜진다.\n{{episode:ep-1}}');
    const last = await open('case-12-d');
    await last.say('READER_LINE', '글자가 켜진다.\n{{episode:ep-1}}');
    await last.say('READER_LINE', '합격이다.\n{{episode:ep-2}}');
    await last.say('리네트에게 털어놓는다', '새벽 연습장이다.');
    await last.say('READER_LINE', '글자가 바뀐다.\n{{episode:ep-3}}');
    const rows = await read(owner).catch(() => []),
      row = rows.find((item) => item.id === id),
      other = await read('did:privy:case-12-a').catch(() => null);
    const added = (key) => (row && was ? row[key] - was[key] : null),
      stopped = row && was ? row.stops.map((n, i) => n - (was.stops[i] ?? 0)) : [];
    const readers = (
        await world.db.query('SELECT user_id FROM chats WHERE work_id=$1', [id])
      ).rows.map((item) => item.user_id),
      text = JSON.stringify(rows);
    return {
      counts: added('started') === 4 && added('talked') === 3 && added('finished') === 1,
      stops: stopped.length >= 2 && stopped.every((n, i) => n === (i < 2 ? 1 : 0)),
      unplayedListed:
        before.length === world.works.length &&
        (world.works.some((work) => before.find((item) => item.id === work.id)?.started === 0) ||
          rows.length === world.works.length),
      othersSeeNothing: Array.isArray(other) && other.length === 0,
      noPersonalData:
        rows.length > 0 &&
        !text.includes('READER_LINE') &&
        readers.every((reader) => !text.includes(reader)),
    };
  },
};
