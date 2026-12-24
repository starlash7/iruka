import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup as render } from 'react-dom/server';
import { createServer } from 'vite';
import { openDatabase } from '../server/db/index.ts';
import { migrateProductDatabase } from '../server/product/migrate.ts';
import { createProduct } from '../server/product/index.ts';
import { importSeedWorks } from '../scripts/seed/importWorks.ts';
import { ApiError } from '../server/core/errors.ts';
import { readProductionConfig } from '../server/production/config.ts';

async function world({
  guest = { secret: 'test-secret', dailyLimit: 20 },
  reply = async function* () {
    yield { type: 'delta', text: '답' };
    yield { type: 'usage', inputTokens: 1, outputTokens: 1 };
  },
} = {}) {
  const db = await openDatabase();
  await migrateProductDatabase(db);
  const works = await importSeedWorks(db);
  const make = (options) =>
    createProduct({
      db,
      model: { stream: reply },
      verifyToken: async (token) => {
        if (!token.startsWith('user-')) throw new ApiError('UNAUTHORIZED', '로그인이 필요해요.');
        return { privyDid: `did:privy:${token}` };
      },
      safety: { check: async () => true },
      models: {
        cheap: {
          maxContextTokens: 16000,
          maxOutputCharacters: 8000,
          reservedCredits: 3,
          actualCredits: () => 3,
        },
        dear: {
          maxContextTokens: 16000,
          maxOutputCharacters: 8000,
          reservedCredits: 10,
          actualCredits: () => 10,
        },
      },
      testGrant: { amount: 30, key: 'day' },
      guest: options,
    });
  let product = make(guest);
  const call = async (
    path,
    { method = 'GET', token, body, ip = '203.0.113.1', headers = {} } = {},
  ) => {
    const response = await product.handler(
      new Request(`http://test.local${path}`, {
        method,
        headers: {
          'content-type': 'application/json',
          'x-iruka-client-ip': ip,
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...headers,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    );
    const text = await response.text();
    let json = {};
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: response.status, data: json.data, error: json.error, text };
  };
  const issue = (ip) => call('/api/guest', { method: 'POST', ip });
  const start = async (token) =>
    await call('/api/chats', {
      method: 'POST',
      token,
      body: { workId: works[0].id, model: 'cheap' },
    });
  let n = 0;
  const say = async (token, chatId, content = '안녕', model = 'cheap') => {
    const parentMessageId =
      (await call(`/api/chats/${chatId}/view`, { token })).data?.chat.activeMessageId ?? null;
    return call(`/api/chats/${chatId}/turns`, {
      method: 'POST',
      token,
      headers: { 'idempotency-key': `k${++n}` },
      body: { content, model, parentMessageId },
    });
  };
  return {
    db,
    works,
    call,
    issue,
    start,
    say,
    restart(options = guest) {
      product = make(options);
    },
    maintain: () => product.maintain(),
    close: () => db.close(),
  };
}
test('trials are off unless configured, and the environment turns them on', async () => {
  const db = await openDatabase();
  await migrateProductDatabase(db);
  try {
    const off = createProduct({
        db,
        verifyToken: async () => {
          throw Error('no');
        },
      }),
      read = (path, init) => off.handler(new Request(`http://test.local${path}`, init));
    assert.deepEqual((await (await read('/api/guest')).json()).data, {
      turns: 0,
      available: false,
    });
    assert.notEqual((await read('/api/guest', { method: 'POST' })).status, 201);
  } finally {
    await db.close();
  }
  const env = {
    DATABASE_URL: 'postgres://x',
    PRIVY_APP_ID: 'a',
    PRIVY_VERIFICATION_KEY: 'k',
    APP_ORIGINS: 'https://example.test',
    IMAGE_DIRECTORY: '/i',
  };
  assert.equal(readProductionConfig(env).guestDailyTrials, undefined);
  assert.equal(readProductionConfig({ ...env, GUEST_DAILY_TRIALS: '100' }).guestDailyTrials, 100);
  assert.throws(() => readProductionConfig({ ...env, GUEST_DAILY_TRIALS: '많이' }));
});
test('a pass cannot be forged, reach another chat, or outgrow its limits', async () => {
  const w = await world();
  try {
    const { token } = (await w.issue()).data,
      [, id, signature] = token.split('.');
    const other = (await w.issue('203.0.113.9')).data.token;
    for (const bad of [
      `guest.${id}.${'A'.repeat(43)}`,
      `guest.${other.split('.')[1]}.${signature}`,
      'guest.',
      'guest.x.y',
    ])
      assert.equal((await w.call('/api/me/credits', { token: bad })).status, 401, bad);
    assert.deepEqual(
      (await w.call('/api/me/credits', { token })).data,
      { available: 15, reserved: 0 },
      'five cheapest replies, and no daily grant on top',
    );
    const chat = (await w.start(token)).data.chat.id,
      theirs = (await w.start(other)).data.chat.id;
    assert.equal((await w.call(`/api/chats/${theirs}/view`, { token })).status, 404);
    assert.equal((await w.say(token, chat, '가'.repeat(1001))).status, 400);
    for (let i = 0; i < 2; i++) assert.equal((await w.start(token)).status, 201);
    assert.equal((await w.start(token)).status, 429, 'three chats per trial');
  } finally {
    await w.close();
  }
});
test('failed replies return the pearls but still count, so a trial cannot call the model without end', async () => {
  let calls = 0;
  const w = await world({
    reply: async function* () {
      calls++;
      throw Error('provider down');
    },
  });
  try {
    const { token } = (await w.issue()).data,
      chat = (await w.start(token)).data.chat.id;
    for (let i = 0; i < 12; i++) await w.say(token, chat);
    assert.equal(calls, 10);
    assert.equal((await w.call('/api/me/credits', { token })).data.available, 15);
    assert.equal((await w.say(token, chat)).status, 403);
  } finally {
    await w.close();
  }
});
test('limits hold for simultaneous requests, across restarts and within one IPv6 network', async () => {
  const w = await world({ guest: { secret: 'test-secret', dailyLimit: 4 } });
  try {
    const same = await Promise.all(
      Array.from({ length: 5 }, (_, i) => w.issue(`2001:db8:1:2::${i + 1}`)),
    );
    assert.equal(same.filter((item) => item.status === 201).length, 3);
    assert.equal(
      (await w.call('/api/guest', { ip: '2001:db8:1:2:ffff::1' })).data.available,
      false,
    );
    w.restart();
    const rest = await Promise.all(Array.from({ length: 4 }, (_, i) => w.issue(`198.51.100.${i}`)));
    assert.equal(
      rest.filter((item) => item.status === 201).length,
      1,
      'the daily limit survives a restart',
    );
  } finally {
    await w.close();
  }
});
test('claiming moves conversations once, keeps the account balance and leaves nothing behind', async () => {
  const w = await world();
  try {
    const { token } = (await w.issue()).data,
      chat = (await w.start(token)).data.chat.id;
    await w.start(token);
    await w.say(token, chat, '비밀 이야기');
    const claim = () =>
      w.call('/api/guest/claim', { method: 'POST', token: 'user-a', body: { token } });
    const results = await Promise.all([claim(), claim()]);
    assert.deepEqual(results.map((item) => item.status).sort(), [200, 404]);
    const { chats } = results.find((item) => item.status === 200).data;
    assert.equal(chats.length, 1, 'chats without a message are not moved');
    assert.equal(chats[0].from, chat);
    assert.equal(
      (await w.call(`/api/chats/${chats[0].to}/view`, { token: 'user-a' })).data.messages.some(
        (m) => m.content === '비밀 이야기',
      ),
      true,
    );
    assert.equal((await w.call(`/api/chats/${chats[0].to}/view`, { token: 'user-b' })).status, 404);
    assert.equal(
      (await w.call('/api/me/credits', { token: 'user-a' })).data.available,
      30,
      'trial pearls do not move',
    );
    assert.equal(
      Number(
        (
          await w.db.query("SELECT count(*) AS n FROM messages WHERE chat_id=$1 AND content<>''", [
            chat,
          ])
        ).rows[0].n,
      ),
      0,
    );
    assert.equal(
      (await w.call('/api/guest/claim', { method: 'POST', token, body: { token } })).status,
      401,
      'a trial cannot claim itself',
    );
  } finally {
    await w.close();
  }
});
test('unclaimed trials are erased after thirty days, newer ones stay', async () => {
  const w = await world();
  try {
    const old = (await w.issue()).data.token,
      fresh = (await w.issue()).data.token,
      chat = (await w.start(old)).data.chat.id;
    await w.say(old, chat, '오래된 말');
    await w.db.query("UPDATE users SET created_at=now()-interval '31 days' WHERE privy_did=$1", [
      `did:privy:guest:${old.split('.')[1]}`,
    ]);
    await w.maintain();
    assert.equal((await w.call('/api/me/credits', { token: old })).status, 401);
    assert.equal((await w.call('/api/me/credits', { token: fresh })).status, 200);
    assert.equal(
      (await w.db.query("SELECT 1 FROM messages WHERE content='오래된 말'")).rows.length,
      0,
    );
  } finally {
    await w.close();
  }
});
test('the trial is offered next to the login only while it is available', async () => {
  const vite = await createServer({
    appType: 'custom',
    cacheDir: '.context/guest-trial-test-cache',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
  });
  try {
    const { SignedOutStart } = await vite.ssrLoadModule('/src/features/chat/StartChatAccess.tsx');
    const show = (turns) =>
      render(h(SignedOutStart, { turns, starting: false, error: '', onLogin() {}, onTry() {} }));
    assert.match(show(5), /로그인 없이 5번 대화해 보기/);
    assert.match(show(5), /30일/);
    assert.doesNotMatch(show(0), /로그인 없이/);
    assert.match(show(0), /로그인/);
  } finally {
    await vite.close();
  }
});
