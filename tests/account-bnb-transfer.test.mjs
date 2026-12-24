import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let getBnbTransferInputState;
let createBnbTransfer;
let getSuccessfulBnbTransferHash;
let parseBnbTransferAmount;
let server;

before(async () => {
  server = await createServer({
    appType: 'custom',
    cacheDir: '.context/account-bnb-transfer.test',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });

  ({
    getBnbTransferInputState,
    createBnbTransfer,
    getSuccessfulBnbTransferHash,
    parseBnbTransferAmount,
  } = await server.ssrLoadModule('/src/features/discover/account/bnbTransfer.ts'));
});

after(async () => {
  await server?.close();
});

test('parses positive BNB amounts without floating point math', () => {
  assert.equal(parseBnbTransferAmount('0.001'), 1_000_000_000_000_000n);
  assert.equal(parseBnbTransferAmount(' 1.25 '), 1_250_000_000_000_000_000n);
});

test('rejects empty, zero, negative, and malformed transfer amounts', () => {
  for (const amount of ['', '0', '-1', 'not-a-number']) {
    assert.throws(() => parseBnbTransferAmount(amount), /valid amount/i);
  }
});

test('builds a same-chain transfer from the selected wallet', () => {
  assert.deepEqual(
    createBnbTransfer(
      '0x0000000000000000000000000000000000000001',
      '0x0000000000000000000000000000000000000002',
      '0.001',
    ),
    {
      from: '0x0000000000000000000000000000000000000001',
      to: '0x0000000000000000000000000000000000000002',
      value: '0x38d7ea4c68000',
    },
  );
});

test('rejects invalid or identical transfer addresses', () => {
  assert.throws(
    () => createBnbTransfer('invalid', '0x0000000000000000000000000000000000000002', '0.001'),
    /valid address/i,
  );
  assert.throws(
    () =>
      createBnbTransfer(
        '0x0000000000000000000000000000000000000001',
        '0x0000000000000000000000000000000000000001',
        '0.001',
      ),
    /different address/i,
  );
});

test('rejects the zero address as a transfer destination', () => {
  assert.throws(
    () =>
      createBnbTransfer(
        '0x0000000000000000000000000000000000000001',
        '0x0000000000000000000000000000000000000000',
        '0.001',
      ),
    /valid address/i,
  );
});

test('accepts only successful transfer receipts and returns the mined hash', () => {
  const minedHash = `0x${'33'.repeat(32)}`;

  assert.equal(
    getSuccessfulBnbTransferHash({
      status: 'success',
      transactionHash: minedHash,
    }),
    minedHash,
  );
  assert.throws(
    () =>
      getSuccessfulBnbTransferHash({
        status: 'reverted',
        transactionHash: minedHash,
      }),
    /reverted/i,
  );
});

test('rejects excess decimal precision instead of silently rounding a transfer', () => {
  assert.throws(() => parseBnbTransferAmount('1.0000000000000000009'), /valid amount/i);
  assert.equal(parseBnbTransferAmount('.001'), 1_000_000_000_000_000n);
});

test('withdraw input validation blocks invalid recipients and nonpositive amounts', () => {
  const address = '0x0000000000000000000000000000000000000002';
  for (const destination of ['', 'not-an-address', '0x0000000000000000000000000000000000000000']) {
    assert.equal(getBnbTransferInputState(destination, '0.001'), 'recipient');
  }
  for (const amount of ['', '0', '-1', 'NaN', '1.0000000000000000009']) {
    assert.equal(getBnbTransferInputState(address, amount), 'amount');
  }
  assert.equal(getBnbTransferInputState(address, '0.001'), 'ready');
});

test('cancelled or changed replacement receipts never complete the intended transfer', () => {
  const receipt = { status: 'success', transactionHash: `0x${'44'.repeat(32)}` };
  for (const reason of ['cancelled', 'replaced'])
    assert.throws(() => getSuccessfulBnbTransferHash(receipt, reason), /reverted/i);
  assert.equal(getSuccessfulBnbTransferHash(receipt, 'repriced'), receipt.transactionHash);
});
