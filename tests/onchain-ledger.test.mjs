import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/db/index.ts';
import { migrateProductDatabase } from '../server/product/migrate.ts';
import { createProduct } from '../server/product/index.ts';
import { TestModelService } from '../server/core/testAdapters.ts';
import { makeDraft } from '../src/features/studio/draft.ts';
import {
  hashLedgerLeaf,
  hashSettlementLeaf,
  merkleProof,
  merkleRoot,
  verifyMerkleProof,
  userTag,
} from '../src/shared/ledgerProof.ts';
import { keccak256, stringToHex, toHex } from 'viem';
import { createFakeChain } from '../eval/fakeChain.mjs';
import { pearlPackages, pearlValue, readChainConfig } from '../server/chain/config.ts';

test('merkle proofs verify for every leaf of odd and even trees', () => {
  for (const size of [1, 2, 3, 5, 8, 13]) {
    const leaves = Array.from({ length: size }, (_, i) => keccak256(stringToHex(`leaf-${i}`)));
    const root = merkleRoot(leaves);
    leaves.forEach((leaf, i) =>
      assert.ok(verifyMerkleProof(leaf, merkleProof(leaves, i), root), `size ${size} index ${i}`),
    );
    assert.equal(
      verifyMerkleProof(keccak256(stringToHex('other')), merkleProof(leaves, 0), root),
      size === 1 ? false : false,
    );
  }
});

const word = (value) => toHex(value, { size: 32 });
test('the settlement leaf is the one the contract computes', () => {
  // Same vector as testSettlementLeafVector in contracts/test/IrukaLedger.t.sol.
  assert.equal(
    hashSettlementLeaf({
      fromSeq: '3',
      toSeq: '9',
      workTag: word(1),
      creatorTag: word(2),
      spent: '12',
      paidSpent: '5',
      payout: '20000000000000000',
    }),
    '0xaa4e7d2e40ec09acc970315ad5012bd9054b90dfa071ed932d2374068a0be5c7',
  );
});
test('no package pays creators more than their part of its USDT price', () => {
  for (const item of pearlPackages)
    assert.ok(BigInt(item.pearls) * pearlValue <= item.prices.USDT, item.id);
});
test('only BNB testnet is configured, and an address from a retired network never turns payments on', () => {
  const address = `0x${'ab'.repeat(20)}`;
  assert.equal(readChainConfig({ IRUKA_LEDGER_ADDRESS: address }), undefined);
  assert.equal(readChainConfig({ BNB_LEDGER_ADDRESS: address, CHAIN_ID: '91342' }).chainId, 97);
  assert.throws(() => readChainConfig({ BNB_LEDGER_ADDRESS: 'nope' }), /BNB_LEDGER_ADDRESS/);
});

test('purchases credit pearls once, checkpoints anchor the ledger and owners verify proofs', async () => {
  const db = await openDatabase();
  await migrateProductDatabase(db);
  const chain = createFakeChain();
  const product = createProduct({
    db,
    verifyToken: async (token) => ({ privyDid: `did:privy:${token}` }),
    model: new TestModelService(['이야기를 이어가요.'], { inputTokens: 5, outputTokens: 5 }),
    safety: { check: async () => true },
    models: {
      test: {
        maxContextTokens: 4000,
        maxOutputCharacters: 4000,
        reservedCredits: 3,
        actualCredits: () => 3,
      },
    },
    testGrant: { amount: 10, key: 'grant' },
    chain: {
      client: chain,
      checkpointIntervalMs: 3_600_000,
      creatorShareBps: 5000,
      settleDelayMs: 0,
    },
  });
  const call = async (path, method = 'GET', body, token = 'reader') => {
    const response = await product.handler(
      new Request(`http://local${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return { status: response.status, body: await response.json() };
  };
  try {
    // Creator publishes; reader chats one turn (3 pearls).
    const draft = makeDraft();
    draft.title = '정산 작품';
    draft.privateConfig.systemPrompt = 'SECRET';
    draft.publicSnapshot.openings = [
      { id: 'first', title: '시작', prologue: '시작', firstMessage: '안녕', suggestedReplies: [] },
    ];
    const saved = (await call('/api/studio/works', 'POST', draft, 'creator')).body.data;
    assert.equal(
      (
        await call(
          `/api/studio/works/${saved.work.id}/publish`,
          'POST',
          { revision: saved.revision },
          'creator',
        )
      ).status,
      201,
    );
    assert.equal((await call('/api/credits/balance')).body.data.available, 10);
    const chat = (
      await call('/api/chats', 'POST', {
        workId: saved.work.id,
        openingId: 'first',
        personaId: null,
        model: 'test',
      })
    ).body.data.chat;
    const view = (await call(`/api/chats/${chat.id}/view`)).body.data;
    const turn = await product.handler(
      new Request(`http://local/api/chats/${chat.id}/turns`, {
        method: 'POST',
        headers: {
          authorization: 'Bearer reader',
          'content-type': 'application/json',
          'idempotency-key': 'turn-1',
        },
        body: JSON.stringify({
          content: '안녕',
          parentMessageId: view.chat.activeMessageId,
          model: 'test',
        }),
      }),
    );
    await turn.text();
    assert.equal((await call('/api/credits/balance')).body.data.available, 7);

    // Purchase: server order, on-chain event, idempotent confirm.
    const packages = (await call('/api/credits/packages')).body.data;
    assert.equal(packages.available, true);
    assert.equal(packages.contract, chain.contract);
    const order = (
      await call('/api/credits/orders', 'POST', { packageId: 'pearl-100', asset: 'BNB' })
    ).body.data;
    assert.match(order.orderId, /^0x[0-9a-f]{64}$/);
    assert.equal(order.valueWei, '1000000000000000');
    const txHash = keccak256(stringToHex('purchase-tx'));
    assert.equal(
      (await call(`/api/credits/orders/${order.orderId}/confirm`, 'POST', { txHash })).status,
      409,
      'unconfirmed tx',
    );
    chain.purchases.set(txHash, {
      orderId: order.orderId,
      payer: '0x00000000000000000000000000000000000000b0',
      asset: 'BNB',
      value: 999n,
      blockNumber: 5n,
    });
    assert.equal(
      (await call(`/api/credits/orders/${order.orderId}/confirm`, 'POST', { txHash })).status,
      409,
      'underpaid',
    );
    chain.purchases.set(txHash, {
      orderId: order.orderId,
      payer: '0x00000000000000000000000000000000000000b0',
      asset: 'BNB',
      value: 1000000000000000n,
      blockNumber: 5n,
    });
    assert.equal(
      (await call(`/api/credits/orders/${order.orderId}/confirm`, 'POST', { txHash }, 'intruder'))
        .status,
      404,
      'other users cannot confirm',
    );
    assert.equal(
      (await call(`/api/credits/orders/${order.orderId}/confirm`, 'POST', { txHash })).body.data
        .status,
      'paid',
    );
    assert.equal(
      (await call(`/api/credits/orders/${order.orderId}/confirm`, 'POST', { txHash })).body.data
        .status,
      'paid',
      'replay is idempotent',
    );
    assert.equal((await call('/api/credits/balance')).body.data.available, 107);
    const other = (
      await call('/api/credits/orders', 'POST', { packageId: 'pearl-100', asset: 'BNB' })
    ).body.data;
    chain.purchases.set(keccak256(stringToHex('x')), {
      orderId: order.orderId,
      payer: '0x00000000000000000000000000000000000000b0',
      asset: 'BNB',
      value: 1000000000000000n,
      blockNumber: 6n,
    });
    assert.equal(
      (
        await call(`/api/credits/orders/${other.orderId}/confirm`, 'POST', {
          txHash: keccak256(stringToHex('x')),
        })
      ).status,
      409,
      'event must name this order',
    );

    // Keeper seals and anchors; nothing personal goes into the commit.
    await product.maintain();
    await product.maintain();
    assert.equal(chain.commits.length, 1);
    assert.doesNotMatch(
      JSON.stringify(chain.commits, (_, v) => (typeof v === 'bigint' ? v.toString() : v)),
      /reader|creator|did:privy|안녕/,
    );
    const history = (await call('/api/credits/history')).body.data.entries;
    assert.ok(history.length >= 3);
    assert.ok(history.every((entry) => entry.verification === 'anchored'));
    const root = chain.commits[0].root;
    for (const entry of history) {
      const proofs = (await call(`/api/credits/proofs?entry=${entry.id}`)).body.data.items;
      assert.ok(proofs.length >= 1);
      for (const item of proofs) {
        assert.equal(hashLedgerLeaf(item.leaf), item.leafHash);
        assert.equal(item.checkpoint.root, root);
        assert.ok(verifyMerkleProof(item.leafHash, item.proof, item.checkpoint.root));
      }
    }
    assert.equal(
      (await call(`/api/credits/proofs?entry=${history[0].id}`, 'GET', undefined, 'intruder')).body
        .data.items.length,
      0,
      'proofs are owner-only',
    );

    // Creator settlement: the 3 pearls were free ones, so they are recorded but earn nothing. Provable against the same root.
    const settlements = (await call('/api/credits/settlements', 'GET', undefined, 'creator')).body
      .data;
    assert.equal(settlements.totalSpent, 3);
    assert.equal(settlements.totalPaidSpent, 0);
    assert.equal(settlements.claimable, '0');
    const item = settlements.items[0];
    assert.equal(item.status, 'anchored');
    assert.equal(item.title, '정산 작품');
    assert.equal(hashSettlementLeaf(item.proof.leaf), item.proof.leafHash);
    assert.ok(verifyMerkleProof(item.proof.leafHash, item.proof.proof, root));
    assert.equal(
      item.proof.leaf.creatorTag,
      userTag(
        (await db.query("SELECT id FROM users WHERE privy_did='did:privy:creator'")).rows[0].id,
      ),
    );

    // A new contract starts again from the first row; the rows anchored on the old one stay.
    const moved = createFakeChain({ contract: `0x${'cc'.repeat(20)}` });
    const after = createProduct({
      db,
      verifyToken: async (token) => ({ privyDid: `did:privy:${token}` }),
      chain: {
        client: moved,
        checkpointIntervalMs: 3_600_000,
        creatorShareBps: 5000,
        settleDelayMs: 0,
      },
    });
    await after.maintain();
    await after.maintain();
    assert.equal(moved.commits[0].fromSeq, 0n);
    assert.ok(moved.commits[0].toSeq >= chain.commits[0].toSeq);
    assert.equal(
      (await db.query("SELECT count(*)::int AS n FROM ledger_checkpoints WHERE status='anchored'"))
        .rows[0].n,
      2,
    );

    // Next range continues exactly where the last ended.
    const next = createProduct({
      db,
      verifyToken: async (token) => ({ privyDid: `did:privy:${token}` }),
      testGrant: { amount: 5, key: 'grant-2' },
      chain: { client: chain, checkpointIntervalMs: 0, creatorShareBps: 5000, settleDelayMs: 0 },
    });
    await next.handler(
      new Request('http://local/api/credits/balance', {
        headers: { authorization: 'Bearer newcomer' },
      }),
    );
    await next.maintain();
    assert.equal(chain.commits.length, 2);
    assert.equal(chain.commits[1].fromSeq, chain.commits[0].toSeq);
  } finally {
    await db.close();
  }
});

test('creators claim only what paid pearls earned, oldest first, and an empty pool or a missing wallet says so', async () => {
  const db = await openDatabase();
  await migrateProductDatabase(db);
  const chain = createFakeChain({ pool: 0n });
  const product = createProduct({
    db,
    verifyToken: async (token) => ({ privyDid: `did:privy:${token}` }),
    model: new TestModelService(['응답'], { inputTokens: 5, outputTokens: 5 }),
    safety: { check: async () => true },
    models: {
      test: {
        maxContextTokens: 4000,
        maxOutputCharacters: 4000,
        reservedCredits: 3,
        actualCredits: () => 2,
      },
    },
    testGrant: { amount: 3, key: 'grant' },
    chain: { client: chain, checkpointIntervalMs: 0, creatorShareBps: 5000, settleDelayMs: 0 },
  });
  const call = async (path, body, token = 'reader') => {
    const response = await product.handler(
      new Request(`http://local${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: body && JSON.stringify(body),
      }),
    );
    return { status: response.status, body: await response.json() };
  };
  try {
    const draft = makeDraft();
    draft.title = '정산';
    draft.privateConfig.systemPrompt = 'SECRET';
    draft.publicSnapshot.openings = [
      { id: 'first', title: '시작', prologue: '시작', firstMessage: '안녕', suggestedReplies: [] },
    ];
    const saved = (await call('/api/studio/works', draft, 'creator')).body.data;
    await call(
      `/api/studio/works/${saved.work.id}/publish`,
      { revision: saved.revision },
      'creator',
    );
    await call('/api/credits/balance');
    const order = (await call('/api/credits/orders', { packageId: 'pearl-100', asset: 'USDT' }))
      .body.data;
    assert.equal(
      (await call(`/api/credits/orders/${order.orderId}/confirm`, { txHash: chain.pay(order) }))
        .status,
      200,
    );
    const chat = (
      await call('/api/chats', {
        workId: saved.work.id,
        openingId: 'first',
        personaId: null,
        model: 'test',
      })
    ).body.data.chat;
    const say = async (key) => {
      const parentMessageId = (await call(`/api/chats/${chat.id}/view`)).body.data.chat
        .activeMessageId;
      await (
        await product.handler(
          new Request(`http://local/api/chats/${chat.id}/turns`, {
            method: 'POST',
            headers: {
              authorization: 'Bearer reader',
              'content-type': 'application/json',
              'idempotency-key': key,
            },
            body: JSON.stringify({ content: '안녕', parentMessageId, model: 'test' }),
          }),
        )
      ).text();
      await product.maintain();
      await product.maintain();
    };
    // 3 free pearls: the first turn uses 2 free, the second 1 free and 1 paid, the third 2 paid.
    await say('a');
    await say('b');
    await say('c');
    const earned = (3n * pearlValue) / 2n,
      wallet = `0x${'11'.repeat(20)}`;
    const list = (await call('/api/credits/settlements', undefined, 'creator')).body.data;
    assert.equal(list.claimable, earned.toString());
    assert.deepEqual(
      list.items.map((item) => item.paidSpent),
      [2, 1, 0],
    );
    assert.equal(
      (await call('/api/credits/settlements/claim', { wallet: 'nope' }, 'creator')).status,
      400,
    );
    assert.equal(
      (await call('/api/credits/settlements/claim', { wallet }, 'creator')).status,
      409,
      'nothing in the pool yet',
    );
    chain.readPool = async () => 10n ** 18n;
    const claim = (await call('/api/credits/settlements/claim', { wallet }, 'creator')).body.data;
    assert.equal(claim.total, earned.toString());
    assert.deepEqual(
      claim.items.map((item) => item.leaf.paidSpent),
      ['1', '2'],
    );
    assert.doesNotMatch(JSON.stringify(claim), /did:privy|SECRET/);
    // The list keeps opening while the network is down, and never shows a claim as paid before the contract does.
    const readClaimed = chain.readClaimed;
    chain.readClaimed = async () => {
      throw new Error('rpc down');
    };
    assert.equal(
      (await call('/api/credits/settlements', undefined, 'creator')).body.data.claimed,
      '0',
    );
    chain.readClaimed = async (leaves) => leaves.map(() => true);
    const paid = (await call('/api/credits/settlements', undefined, 'creator')).body.data;
    assert.equal(paid.claimed, earned.toString());
    assert.equal(paid.claimable, '0');
    assert.equal(paid.items[0].status, 'claimed');
    chain.readClaimed = readClaimed;
  } finally {
    await db.close();
  }
});
