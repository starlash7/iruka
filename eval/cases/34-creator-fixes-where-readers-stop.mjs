import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
export default {
  title: '작가가 독자가 멈춘 회차를 보고 그 회차를 바로 고친다',
  input:
    '독자 다섯이 「드래곤과 룸메이트」를 연다. 한 명은 열기만 하고, 한 명은 1화에서, 두 명은 2화 갈림길 앞에서 멈추고, 한 명은 결말까지 간다. 결말을 본 독자는 갈림길로 돌아가 멈춘다.',
  expected:
    '작품 통계에 1화 1번, 2화 2번이 나오고 가장 많이 멈춘 2화의 진행 방향으로 가는 버튼이 있다. 결말을 본 대화는 멈춘 것으로 세지 않는다.',
  criteria: {
    countsByEpisode: '멈춘 대화가 1화 1번, 2화 2번이고 다른 회차에는 없는가?',
    finishedIsNotAStop: '결말을 본 뒤 갈림길로 돌아간 대화를 멈춘 것으로 세지 않는가?',
    namesTheWorst: '화면에 가장 많이 멈춘 2화를 고치는 버튼이 하나 있는가?',
    opensThatField: '그 버튼이 2화의 진행 방향 칸을 여는가?',
    quietWithoutStops: '멈춘 대화가 없으면 버튼과 구역이 나오지 않는가?',
    noPersonalData: '응답에 독자 id와 대화 내용이 없는가?',
  },
  async run(world) {
    const slug = 'dragon-roommate',
      id = world.workId(slug),
      open = (name) => world.reader(name).open(slug);
    const row = (
      await world.db.query(
        'SELECT u.privy_did,v.public_snapshot,v.private_config FROM works w JOIN users u ON u.id=w.owner_id JOIN work_versions v ON v.work_id=w.id AND v.published_at IS NOT NULL WHERE w.id=$1 ORDER BY v.version DESC LIMIT 1',
        [id],
      )
    ).rows[0];
    const read = async () =>
        (
          await world.call(
            row.privy_did.replace('did:privy:', ''),
            `/api/studio/works/${id}/insights`,
          )
        ).data,
      before = (await read()).stops ?? {};
    const episodes = row.public_snapshot.episodes,
      [ep1, ep2] = episodes,
      option = ep2.choice.options[0].label;
    await open('case-34-a');
    await (await open('case-34-b')).say('READER_LINE', '드래곤이 하품한다.');
    const toFork = async (name) => {
      const chat = await open(name);
      await chat.say('READER_LINE', `짐을 푼다.\n{{episode:${ep1.id}}}`);
      await chat.say('READER_LINE', `문이 열린다.\n{{episode:${ep2.id}}}`);
      return chat;
    };
    await toFork('case-34-c');
    await toFork('case-34-d');
    const last = await toFork('case-34-e'),
      fork = (await last.view()).chat.activeMessageId;
    await last.say(option, '고개를 끄덕인다.');
    for (const { id: episode } of episodes.slice(2))
      if (!(await last.view()).messages.some((item) => item.ending))
        await last.say('READER_LINE', `불빛이 흔들린다.\n{{episode:${episode}}}`);
    const finished = (await last.view()).messages.some((item) => item.ending);
    await world.reader('case-34-e').api.selectBranch(last.id, fork);
    const data = await read(),
      stops = Object.fromEntries(
        Object.entries(data.stops ?? {})
          .map(([key, n]) => [key, n - (before[key] ?? 0)])
          .filter(([, n]) => n),
      );
    const readers = (
        await world.db.query('SELECT user_id FROM chats WHERE work_id=$1', [id])
      ).rows.map((item) => item.user_id),
      text = JSON.stringify(data);
    const server = await createServer({
      appType: 'custom',
      logLevel: 'error',
      optimizeDeps: { noDiscovery: true },
      server: { hmr: false, middlewareMode: true },
    });
    try {
      const { InsightsView } = await server.ssrLoadModule(
          '/src/features/studio/StudioInsights.tsx',
        ),
        { worstStop } = await server.ssrLoadModule('/src/features/studio/StudioInsights.tsx');
      const draft = { publicSnapshot: row.public_snapshot, privateConfig: row.private_config },
        render = (stops) =>
          renderToStaticMarkup(
            createElement(InsightsView, { data: { ...data, stops }, draft, onFix() {} }),
          );
      const shown = render({ [ep1.id]: 1, [ep2.id]: 2 }),
        quiet = render({});
      return {
        countsByEpisode:
          stops[ep1.id] === 1 && stops[ep2.id] === 2 && Object.keys(stops).length === 2,
        finishedIsNotAStop: finished && stops[ep2.id] === 2,
        namesTheWorst:
          shown.split('2화 진행 방향 고치기').length === 2 &&
          shown.split('진행 방향 고치기').length === 2,
        opensThatField:
          worstStop(episodes, { [ep1.id]: 1, [ep2.id]: 2 })?.field === 'episodes.1.direction',
        quietWithoutStops: !quiet.includes('고치기') && !quiet.includes('독자가 멈춘 곳'),
        noPersonalData:
          !text.includes('READER_LINE') && readers.every((reader) => !text.includes(reader)),
      };
    } finally {
      await server.close();
    }
  },
};
