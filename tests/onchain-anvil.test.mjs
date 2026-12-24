import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'vite';
import { encodeAbiParameters, parseAbi, parseEther } from 'viem';
import { connect, deployLedger, deployStoryVaultFactory } from '../scripts/chain/deploy.ts';
import { importSeedWorks } from '../scripts/seed/importWorks.ts';
import { createLedgerChain } from '../server/chain/client.ts';
import { readChainConfig } from '../server/chain/config.ts';
import { openDatabase } from '../server/db/index.ts';
import { migrateProductDatabase } from '../server/product/migrate.ts';
import { createProduct } from '../server/product/index.ts';

const hasAnvil = spawnSync('anvil', ['--version']).status === 0;
/** The whole money path with the real contract, server and browser code. CI has no anvil, so run this before touching any of them. */
test(
  'on a local chain: buy with BNB, buy with USDT, chat, anchor, and the creator claims once',
  { skip: !hasAnvil && 'anvil not installed' },
  async () => {
    const port = 8545 + Math.floor(Math.random() * 500),
      rpcUrl = `http://127.0.0.1:${port}`;
    const anvil = spawn('anvil', ['--chain-id', '97', '--port', String(port), '--silent']);
    let vite, db;
    const rpcBefore = process.env.VITE_BNB_RPC_URL;
    try {
      // Anvil's well-known first account key; it exists on every local anvil and holds nothing anywhere else.
      const keeperKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
        operator = connect(keeperKey, rpcUrl);
      for (let i = 0; ; i++) {
        try {
          await operator.client.getChainId();
          break;
        } catch (error) {
          if (i > 50) throw error;
          await new Promise((done) => setTimeout(done, 100));
        }
      }
      const [keeper, reader, creator, treasury] = await operator.client.request({
        method: 'eth_accounts',
      });
      const deployed = await deployLedger(operator, { keeper, treasury, creatorShareBps: 5000 });
      const config = readChainConfig({
        BNB_LEDGER_ADDRESS: deployed.contract,
        BNB_RPC_URL: rpcUrl,
        CHAIN_KEEPER_KEY: keeperKey,
      });
      db = await openDatabase();
      await migrateProductDatabase(db);
      const [work] = await importSeedWorks(db);
      const model = {
        async *stream() {
          yield { type: 'delta', text: '이야기가 이어진다.' };
          yield { type: 'usage', inputTokens: 1, outputTokens: 1 };
        },
      };
      const product = createProduct({
        db,
        model,
        verifyToken: async (token) => ({ privyDid: `did:privy:${token}` }),
        safety: { check: async () => true },
        models: {
          m: {
            maxContextTokens: 16000,
            maxOutputCharacters: 8000,
            reservedCredits: 3,
            actualCredits: () => 3,
          },
        },
        chain: {
          client: createLedgerChain(config),
          checkpointIntervalMs: 0,
          creatorShareBps: config.creatorShareBps,
          settleDelayMs: 0,
        },
      });
      const owner = (
        await db.query(
          'SELECT u.privy_did FROM users u JOIN works w ON w.owner_id=u.id WHERE w.id=$1',
          [work.id],
        )
      ).rows[0].privy_did.replace('did:privy:', '');
      const send = (who, path, body, headers = {}) =>
        product.handler(
          new Request(`http://local${path}`, {
            method: body ? 'POST' : 'GET',
            headers: {
              authorization: `Bearer ${who}`,
              'content-type': 'application/json',
              ...headers,
            },
            body: body && JSON.stringify(body),
          }),
        );
      const call = async (who, path, body) => {
        const json = await (await send(who, path, body)).json();
        if (!json.data) throw new Error(`${path}: ${JSON.stringify(json)}`);
        return json.data;
      };
      process.env.VITE_BNB_RPC_URL = rpcUrl;
      vite = await createServer({
        appType: 'custom',
        logLevel: 'error',
        optimizeDeps: { noDiscovery: true },
        server: { hmr: false, middlewareMode: true },
      });
      const browser = await vite.ssrLoadModule('/src/features/wallet/chainLedger.ts');
      // Anvil signs for its own accounts, so forwarding the request is what a browser wallet does after the user approves.
      const walletOf = (address) => ({
        address,
        switchChain: async () => {},
        getEthereumProvider: async () => operator.client,
      });
      const erc20 = (address) =>
        operator.client.readContract({
          address: deployed.usdt,
          abi: [
            {
              type: 'function',
              name: 'balanceOf',
              stateMutability: 'view',
              inputs: [{ type: 'address' }],
              outputs: [{ type: 'uint256' }],
            },
          ],
          functionName: 'balanceOf',
          args: [address],
        });
      const buy = async (asset) => {
        const order = await call('reader', '/api/credits/orders', {
          packageId: 'pearl-100',
          asset,
        });
        const txHash = await browser.payOrder(walletOf(reader), order, () => {});
        return call('reader', `/api/credits/orders/${order.orderId}/confirm`, { txHash });
      };

      const treasuryBefore = await operator.client.getBalance({ address: treasury });
      assert.ok(
        (await buy('BNB')).status === 'paid' &&
          (await operator.client.getBalance({ address: treasury })) - treasuryBefore ===
            parseEther('0.001'),
        'BNB 결제: 100펄 지급, 0.001 BNB 입금',
      );
      assert.ok(
        await buy('USDT').then(
          () => false,
          (error) => /insufficient/.test(error.message),
        ),
        'USDT가 없으면 결제를 보내지 않음',
      );
      await browser.getTestUsdt(walletOf(reader), deployed.contract, 97);
      assert.ok(
        (await buy('USDT')).status === 'paid' &&
          (await erc20(deployed.contract)) === parseEther('0.5') &&
          (await erc20(treasury)) === parseEther('0.5'),
        'USDT 결제: 1 USDT의 절반은 작가 몫으로 컨트랙트에 남음',
      );
      const plain = await operator.wallet.sendTransaction({ to: reader, value: 1n });
      await operator.client.waitForTransactionReceipt({ hash: plain });
      await assert.rejects(
        createLedgerChain(config).readPurchase(plain, `0x${'0'.repeat(64)}`),
        /purchase event missing/,
      );
      assert.ok((await call('reader', '/api/credits/balance')).available === 200, '잔액 200펄');

      // A Flap token's trading tax pays another reader's order. Flap's portal is the only caller the factory accepts, so anvil plays it.
      const portal = '0x027e3704fC5C16522e9393d04C60A3ac5c0d775f',
        factory = await deployStoryVaultFactory(operator, {
          ledger: deployed.contract,
          maxPerOrder: parseEther('0.01'),
        });
      const vaultAbi = parseAbi([
        'function newVault(address,address,address,bytes) returns (address)',
        'function sponsor(bytes32,uint256)',
      ]);
      await operator.client.request({ method: 'anvil_impersonateAccount', params: [portal] });
      await operator.client.request({
        method: 'anvil_setBalance',
        params: [portal, '0xde0b6b3a7640000'],
      });
      const create = {
        address: factory,
        abi: vaultAbi,
        functionName: 'newVault',
        account: portal,
        args: [
          deployed.usdt,
          '0x0000000000000000000000000000000000000000',
          creator,
          encodeAbiParameters([{ type: 'string' }], [work.id]),
        ],
      };
      const { result: vault } = await operator.client.simulateContract(create);
      await operator.client.waitForTransactionReceipt({
        hash: await operator.wallet.writeContract(create),
      });
      await operator.client.waitForTransactionReceipt({
        hash: await operator.wallet.sendTransaction({ to: vault, value: parseEther('0.002') }),
      });
      const gift = await call('guest-reader', '/api/credits/orders', {
        packageId: 'pearl-100',
        asset: 'BNB',
      });
      const giftTx = await operator.wallet.writeContract({
        address: vault,
        abi: vaultAbi,
        functionName: 'sponsor',
        args: [gift.orderId, BigInt(gift.valueWei)],
      });
      await operator.client.waitForTransactionReceipt({ hash: giftTx });
      assert.ok(
        (
          await call('guest-reader', `/api/credits/orders/${gift.orderId}/confirm`, {
            txHash: giftTx,
          })
        ).status === 'paid' &&
          (await call('guest-reader', '/api/credits/balance')).available === 100,
        'Flap 거래세가 독자의 주문을 대신 내면 독자가 100펄을 받음',
      );

      const detail = await call('reader', `/api/works/${work.id}`),
        chat = (
          await call('reader', '/api/chats', {
            workId: work.id,
            openingId: (detail.snapshot ?? detail.work.snapshot).openings[0].id,
            personaId: null,
            model: 'm',
          })
        ).chat;
      for (let i = 0; i < 4; i++) {
        const parentMessageId = (await call('reader', `/api/chats/${chat.id}/view`)).chat
          .activeMessageId;
        await (
          await send(
            'reader',
            `/api/chats/${chat.id}/turns`,
            { content: '다음', parentMessageId, model: 'm' },
            { 'idempotency-key': `t${i}` },
          )
        ).text();
      }
      await product.maintain();
      await product.maintain();
      const before = await call(owner, '/api/credits/settlements');
      assert.ok(
        before.claimable === parseEther('0.048').toString(),
        `유료 펄 12개 사용 → 받을 정산 ${browser.formatCoin(before.claimable)} USDT`,
      );
      assert.ok(
        await browser.verifySettlement(before.contract, before.items[0].proof),
        '정산 기록이 체인의 값과 일치',
      );
      const claim = await call(owner, '/api/credits/settlements/claim', { wallet: creator });
      assert.ok(
        await browser
          .claimSettlements(walletOf(creator), {
            ...claim,
            items: claim.items.map((item) => ({
              ...item,
              leaf: { ...item.leaf, payout: parseEther('0.4').toString() },
            })),
          })
          .then(
            () => false,
            () => true,
          ),
        '금액을 부풀린 요청은 컨트랙트가 거절',
      );
      await browser.claimSettlements(walletOf(creator), claim);
      assert.ok((await erc20(creator)) === parseEther('0.048'), '작가 지갑에 0.048 USDT 도착');
      assert.ok(
        await browser.claimSettlements(walletOf(creator), claim).then(
          () => false,
          () => true,
        ),
        '같은 정산을 두 번 받을 수 없음',
      );
      const after = await call(owner, '/api/credits/settlements');
      assert.ok(
        after.claimable === '0' &&
          after.claimed === parseEther('0.048').toString() &&
          after.items[0].status === 'claimed',
        '화면 데이터가 "받음"으로 바뀜',
      );
    } finally {
      await vite?.close();
      await db?.close();
      anvil.kill();
      if (rpcBefore === undefined) delete process.env.VITE_BNB_RPC_URL;
      else process.env.VITE_BNB_RPC_URL = rpcBefore;
    }
  },
);
