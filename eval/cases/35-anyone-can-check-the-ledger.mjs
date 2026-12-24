import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
export default {
  title: '누구나 로그인 없이 장부 기록을 체인과 대조할 수 있다',
  input:
    '독자가 대화한 뒤 장부가 체인에 기록된다. 로그인하지 않은 사람이 공개 기록을 열고, 체인과 다른 기록을 섞어 대조한다. 체인 기능이 꺼진 서버도 연다.',
  expected:
    '기록마다 체인과 같은 요약값과 거래 링크가 나온다. 아직 기록되지 않은 묶음, 사람, 작품, 정산을 받지 않은 금액은 나오지 않는다. 테스트넷이라고 적혀 있다.',
  criteria: {
    opensWithoutLogin: '로그인 없이 열리는가?',
    matchesTheChain: '보이는 기록이 모두 체인에 기록된 요약값, 범위, 개수와 같은가?',
    onlyAnchored: '영수증이 없는 묶음은 목록과 개수에 없는가?',
    catchesAMismatch: '요약값이 하나라도 다르면 대조가 실패하는가?',
    tellsNoSecrets: '응답에 사용자·작가·작품 id와 아직 받지 않은 정산 금액이 없는가?',
    saysTestnet: '화면에 테스트넷이고 금전 가치가 없다고 적혀 있는가?',
    listedForVisitors: '주소가 /ledger이고 바닥글에서 갈 수 있는가?',
  },
  async run(world) {
    const chat = await world.reader('case-35').open('villainess-tea');
    await chat.say('차를 따른다', '찻잔이 찬다.');
    await world.maintain();
    await world.maintain();
    const get = () =>
      globalThis
        .fetch('/api/ledger')
        .then(async (response) => ({ status: response.status, body: await response.json() }));
    const first = await get(),
      data = first.body.data ?? { checkpoints: [] };
    await world.db.query(
      `INSERT INTO ledger_checkpoints(from_seq,to_seq,root,leaf_count,chain_id,contract) SELECT max(to_seq),max(to_seq)+1,$1,1,$2,$3 FROM ledger_checkpoints WHERE chain_id=$2 AND contract=$3`,
      [`0x${'9'.repeat(64)}`, world.chain.chainId, world.chain.contract],
    );
    const pending = (await get()).body.data;
    await world.db.query('DELETE FROM ledger_checkpoints WHERE root=$1', [`0x${'9'.repeat(64)}`]);
    const ids = (
        await world.db.query(
          'SELECT id::text FROM users UNION SELECT id::text FROM works UNION SELECT creator_id::text FROM creator_settlements',
        )
      ).rows.map((row) => row.id),
      text = JSON.stringify(first.body);
    const { sameCheckpoint } = await import('../../src/shared/ledgerProof.ts'),
      { matchRoute } = await import('../../src/routes/paths.ts');
    const stored = (index) => world.chain.commits[index],
      [sample] = data.checkpoints;
    const server = await createServer({
      appType: 'custom',
      logLevel: 'error',
      optimizeDeps: { noDiscovery: true },
      server: { hmr: false, middlewareMode: true },
    });
    try {
      const { LedgerView } = await server.ssrLoadModule('/src/features/wallet/LedgerPage.tsx'),
        { SiteFooter } = await server.ssrLoadModule('/src/ui/SiteFooter.tsx'),
        { ReaderProvider } = await server.ssrLoadModule(
          '/src/features/discover/ReaderProvider.tsx',
        );
      const page = renderToStaticMarkup(createElement(LedgerView, { data })),
        footer = renderToStaticMarkup(
          createElement(ReaderProvider, { api: {} }, createElement(SiteFooter)),
        );
      return {
        opensWithoutLogin: first.status === 200,
        matchesTheChain:
          data.checkpoints.length > 0 &&
          data.checkpoints.length === Math.min(20, world.chain.commits.length) &&
          data.total === world.chain.commits.length &&
          data.checkpoints.every((item) => sameCheckpoint(item, stored(item.index))),
        onlyAnchored:
          pending?.total === data.total && pending.checkpoints.length === data.checkpoints.length,
        catchesAMismatch:
          !!sample &&
          !sameCheckpoint({ ...sample, root: `0x${'1'.repeat(64)}` }, stored(sample.index)) &&
          !sameCheckpoint(
            { ...sample, toSeq: String(BigInt(sample.toSeq) + 1n) },
            stored(sample.index),
          ) &&
          !sameCheckpoint({ ...sample, leafCount: sample.leafCount + 1 }, stored(sample.index)),
        tellsNoSecrets:
          ids.length > 5 &&
          ids.every((id) => !text.includes(id)) &&
          !/claimable|payout|spent/i.test(text),
        saysTestnet:
          page.includes('테스트넷') &&
          page.includes('금전 가치가 없') &&
          !!sample &&
          page.includes(sample.explorerUrl),
        listedForVisitors:
          matchRoute('/ledger')?.id === 'ledger' && footer.includes('href="/ledger"'),
      };
    } finally {
      await server.close();
    }
  },
};
