import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

const walletAddress = '0x0000000000000000000000000000000000000001';
const transactionHash = `0x${'44'.repeat(32)}`;

let clearPendingBnbTransfer;
let createPendingBnbTransfer;
let getPendingBnbTransfer;
let savePendingBnbTransfer;
let server;

function createStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}

before(async () => {
  server = await createServer({
    appType: 'custom',
    cacheDir: '.context/account-bnb-pending-transfer.test',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });

  ({
    clearPendingBnbTransfer,
    createPendingBnbTransfer,
    getPendingBnbTransfer,
    savePendingBnbTransfer,
  } = await server.ssrLoadModule('/src/features/discover/account/bnbPendingTransfer.ts'));
});

after(async () => {
  await server?.close();
});

test('persists an account transfer by sender until its receipt is confirmed', () => {
  const storage = createStorage();
  const pending = createPendingBnbTransfer({
    direction: 'withdraw',
    transactionHash,
    walletAddress,
  });

  savePendingBnbTransfer(storage, pending);

  assert.deepEqual(getPendingBnbTransfer(storage, walletAddress), pending);
});

test('does not clear a newer account transfer with an older hash', () => {
  const storage = createStorage();
  const pending = createPendingBnbTransfer({
    direction: 'deposit',
    transactionHash,
    walletAddress,
  });
  savePendingBnbTransfer(storage, pending);

  clearPendingBnbTransfer(storage, walletAddress, `0x${'55'.repeat(32)}`);
  assert.deepEqual(getPendingBnbTransfer(storage, walletAddress), pending);

  clearPendingBnbTransfer(storage, walletAddress, transactionHash);
  assert.equal(getPendingBnbTransfer(storage, walletAddress), undefined);
});

test('storage restrictions do not interrupt a submitted account transfer', () => {
  const restrictedStorage = {
    getItem: () => {
      throw new DOMException('Blocked', 'SecurityError');
    },
    removeItem: () => {
      throw new DOMException('Blocked', 'SecurityError');
    },
    setItem: () => {
      throw new DOMException('Blocked', 'SecurityError');
    },
  };
  const pending = createPendingBnbTransfer({
    direction: 'deposit',
    transactionHash,
    walletAddress,
  });

  assert.equal(getPendingBnbTransfer(restrictedStorage, walletAddress), undefined);
  assert.doesNotThrow(() => savePendingBnbTransfer(restrictedStorage, pending));
  assert.doesNotThrow(() =>
    clearPendingBnbTransfer(restrictedStorage, walletAddress, transactionHash),
  );
});

test('denied browser storage getter does not crash transfer restoration', () => {
  const previousWindow = globalThis.window;
  globalThis.window = {
    get localStorage() {
      throw new DOMException('Blocked', 'SecurityError');
    },
  };
  try {
    assert.equal(getPendingBnbTransfer(undefined, walletAddress), undefined);
    assert.doesNotThrow(() => clearPendingBnbTransfer(undefined, walletAddress));
  } finally {
    globalThis.window = previousWindow;
  }
});
