import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let formatBnbNativeBalance;
let getBnbNativeBalance;
let server;

before(async () => {
  server = await createServer({
    appType: 'custom',
    cacheDir: '.context/account-bnb-balance.test',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });

  const balanceModule = await server.ssrLoadModule('/src/features/discover/account/bnbBalance.ts');

  ({ formatBnbNativeBalance, getBnbNativeBalance } = balanceModule);
});

after(async () => {
  await server?.close();
});

test('formats zero and tiny BNB balances without implying spendable value', () => {
  assert.equal(typeof formatBnbNativeBalance, 'function');
  assert.equal(formatBnbNativeBalance(0n), '0 tBNB');
  assert.equal(formatBnbNativeBalance(1n), '<0.0001 tBNB');
});

test('formats BNB balances with four stable decimal places', () => {
  assert.equal(typeof formatBnbNativeBalance, 'function');
  assert.equal(formatBnbNativeBalance(1_234_560_000_000_000n), '0.0012 tBNB');
  assert.equal(formatBnbNativeBalance(1_234_567_890_000_000_000n), '1.2345 tBNB');
});

test('reads the connected address through an injectable BNB balance reader', async () => {
  assert.equal(typeof getBnbNativeBalance, 'function');

  const address = '0x0000000000000000000000000000000000000001';
  let requestedAddress;
  const balance = await getBnbNativeBalance(address, {
    async getBalance({ address: nextAddress }) {
      requestedAddress = nextAddress;
      return 42n;
    },
  });

  assert.equal(balance, 42n);
  assert.equal(requestedAddress, address);
});

test('rejects an invalid BNB balance address before reading the network', async () => {
  assert.equal(typeof getBnbNativeBalance, 'function');

  await assert.rejects(
    getBnbNativeBalance('not-an-address', {
      async getBalance() {
        throw new Error('reader must not run');
      },
    }),
    /valid EVM address/,
  );
});
