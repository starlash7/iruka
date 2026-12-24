import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { startingPearls } from '../world.mjs';
const root = new URL('../../', import.meta.url),
  wallet = '0x00000000000000000000000000000000000000C1',
  earned = 32n * 10n ** 15n,
  freeTurns = startingPearls / 2 - 1;
export default {
  title: 'BNB나 USDT로 펄을 사고, 작가는 유료로 쓰인 만큼만 자기 지갑으로 한 번 받는다',
  input: `독자가 무료 펄 ${startingPearls}개 중 28개를 쓴 뒤 100펄을 BNB로, 100펄을 USDT로 산다. 그다음 응답 5개(펄 10개)를 더 받고, 작가가 정산을 두 번 요청한다.`,
  expected:
    '같은 거래는 한 번만 충전된다. 무료로 쓰인 펄에는 정산이 없고, 남은 무료 펄 2개를 뺀 유료 펄 8개의 절반인 0.032 USDT만 한 번 나간다. 로그인은 구글과 지갑 둘 다 된다.',
  criteria: {
    bnbCreditsOnce: 'BNB 결제를 두 번 확인해도 100펄만 늘었는가?',
    usdtCredits: 'USDT 결제로 100펄이 늘었는가?',
    wrongCoinRefused: 'USDT 주문을 BNB로 낸 거래는 거절되는가?',
    freeUseEarnsNothing: '무료 펄만 쓰인 동안 작가가 받을 금액이 0인가?',
    paidUseEarnsHalf: '무료 2개와 유료 8개가 쓰인 뒤 받을 금액이 정확히 0.032 USDT인가?',
    othersGetNothing: '다른 사용자가 정산을 요청하면 거절되는가?',
    paidOnce: '작가 지갑이 받은 돈이 0.032 USDT이고, 두 번째 요청은 거절되는가?',
    walletNotNeeded: '지갑 없는 독자가 끝까지 대화할 수 있었는가?',
    loginOffersBoth: '로그인 화면에 구글과 지갑 버튼이 하나씩 있는가?',
    noOtherWallet: '지갑을 쓰는 화면이 펄 충전과 작가 정산 둘뿐인가?',
  },
  async run(world) {
    const { chain, call, maintain } = world,
      reader = 'case-20',
      chat = await world.reader(reader).open('villainess-tea');
    const slug = 'villainess-tea',
      owner = (
        await world.db.query(
          'SELECT u.privy_did FROM users u JOIN works w ON w.owner_id=u.id WHERE w.id=$1',
          [world.workId(slug)],
        )
      ).rows[0].privy_did.replace('did:privy:', '');
    const balance = async () => (await call(reader, '/api/credits/balance')).data.available;
    const settle = async () => {
      await maintain();
      await maintain();
      return (await call(owner, '/api/credits/settlements')).data;
    };
    const before = BigInt((await settle())?.claimable ?? -1);
    let spoken = 0;
    const say = async (count) => {
      for (let i = 0; i < count; i++) {
        await chat.say('차를 마신다', `찻잔이 ${++spoken}번째로 빈다.`);
      }
    };
    await say(freeTurns);
    const left = await balance(),
      free = await settle();
    const order = async (asset) =>
        (await call(reader, '/api/credits/orders', { packageId: 'pearl-100', asset })).data,
      confirm = (item, txHash) =>
        call(reader, `/api/credits/orders/${item?.orderId}/confirm`, { txHash });
    const bnb = await order('BNB'),
      bnbTx = chain.pay(bnb);
    await confirm(bnb, bnbTx);
    await confirm(bnb, bnbTx);
    const afterBnb = await balance();
    const usd = await order('USDT'),
      wrong = await confirm(usd, chain.pay(usd, { asset: 'BNB' }));
    await confirm(usd, chain.pay(usd));
    const afterUsdt = await balance();
    await say(5);
    const paid = await settle(),
      stranger = await call(reader, '/api/credits/settlements/claim', { wallet });
    const claim = await call(owner, '/api/credits/settlements/claim', { wallet });
    if (claim.status === 200) chain.claim(claim.data);
    const again = await call(owner, '/api/credits/settlements/claim', { wallet });
    const server = await createServer({
      appType: 'custom',
      logLevel: 'error',
      optimizeDeps: { noDiscovery: true },
      server: { hmr: false, middlewareMode: true },
    });
    let login = '';
    try {
      login = renderToStaticMarkup(
        createElement(
          (await server.ssrLoadModule('/src/features/auth/LoginCard.tsx')).LoginCard,
          {},
        ),
      );
    } finally {
      await server.close();
    }
    const usesWallet = [];
    for (const name of execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'src'], {
      cwd: root,
      encoding: 'utf8',
    }).split('\n'))
      if (
        /\.tsx?$/.test(name) &&
        /\buse(?:Create|Connect)?Wallets?\b/.test(
          await readFile(new URL(name, root), 'utf8').catch(() => ''),
        )
      )
        usesWallet.push(name);
    return {
      noOtherWallet:
        usesWallet.sort().join() ===
        'src/features/studio/SettlementPanel.tsx,src/features/wallet/PearlShop.tsx',
      bnbCreditsOnce: left === 2 && afterBnb === 102,
      usdtCredits: afterUsdt === 202,
      wrongCoinRefused: wrong.status === 409,
      freeUseEarnsNothing: BigInt(free?.claimable ?? -1) === before && before === 0n,
      paidUseEarnsHalf: BigInt(paid?.claimable ?? -1) === earned,
      othersGetNothing: stranger.status === 409,
      paidOnce: chain.paid.get(wallet) === earned && again.status === 409,
      walletNotNeeded: spoken === freeTurns + 5 && (await balance()) === 192,
      loginOffersBoth:
        login.split('Google로 계속하기').length === 2 &&
        login.split('지갑으로 계속하기').length === 2,
    };
  },
};
