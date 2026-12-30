import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/db/index.ts';
import { migrateProductDatabase } from '../server/product/migrate.ts';
import { createProduct } from '../server/product/index.ts';
import { TestModelService } from '../server/core/testAdapters.ts';
import { createReaderApi } from '../src/features/discover/readerApi.ts';
import { makeDraft } from '../src/features/studio/draft.ts';
import { png } from './fixtures/png.mjs';

async function setup(
  model = new TestModelService(['READER_PRIVATE_REPLY'], { inputTokens: 3, outputTokens: 2 }),
  imageStorage,
) {
  const db = await openDatabase();
  await migrateProductDatabase(db);
  const product = createProduct({
    db,
    verifyToken: async (token) => ({ privyDid: `did:privy:${token}` }),
    model,
    safety: { check: async () => true },
    models: {
      test: {
        maxContextTokens: 4000,
        maxOutputCharacters: 4000,
        reservedCredits: 1,
        actualCredits: () => 1,
      },
    },
    testGrant: { amount: 20, key: 'erasure' },
    imageStorage,
  });
  const request = async (path, method = 'GET', body, token = 'reader') =>
    product.handler(
      new Request(`http://local${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) =>
    product.handler(new Request(new URL(String(input), 'http://local'), init));
  return {
    db,
    product,
    request,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}
async function publishWork(request, token, title) {
  const draft = makeDraft();
  draft.title = title;
  draft.privateConfig.systemPrompt = '비공개 원고';
  draft.publicSnapshot.openings = [
    {
      id: 'first',
      title: '시작',
      prologue: '도서관',
      firstMessage: '어서 오세요',
      suggestedReplies: [],
    },
  ];
  const saved = (await (await request('/api/studio/works', 'POST', draft, token)).json()).data;
  await request(
    `/api/studio/works/${saved.work.id}/publish`,
    'POST',
    { revision: saved.revision },
    token,
  );
  await request(
    '/api/me/profile',
    'PUT',
    { nickname: `${title} 작가`, bio: '', avatar: null },
    token,
  );
  const work = (
    await (await request(`/api/studio/works/${saved.work.id}`, 'GET', undefined, token)).json()
  ).data;
  await request(
    `/api/studio/works/${saved.work.id}`,
    'PUT',
    { ...work.draft, showCreator: true, revision: work.revision },
    token,
  );
  return saved.work.id;
}
async function buildReader(request, workId) {
  const api = createReaderApi({ getAccessToken: async () => 'reader' });
  await request('/api/me/profile', 'PUT', {
    nickname: 'READER_NICKNAME',
    bio: 'READER_BIO',
    avatar: null,
  });
  const persona = (
    await (
      await request('/api/me/personas', 'POST', {
        name: 'READER_PERSONA',
        description: 'READER_PERSONA_DESC',
      })
    ).json()
  ).data;
  const chat = await api.startChat({
    workId,
    openingId: 'first',
    personaId: persona.id,
    model: 'test',
  });
  const view = await api.getChat(chat.id);
  for await (const _ of api.streamTurn(
    chat.id,
    {
      content: 'READER_PRIVATE_MESSAGE',
      parentMessageId: view.chat.activeMessageId,
      model: 'test',
    },
    { idempotencyKey: 't1' },
  )) {
  }
  await api.saveMemo(chat.id, 'READER_PRIVATE_MEMO');
  const folder = await api.saveFolder('READER_FOLDER');
  await api.updateChat(chat.id, { title: 'READER_CHAT_TITLE', folderId: folder.id });
  await api.setFavorite(workId, true);
  return { api, chat };
}
const erase = (request, token = 'reader', body = { confirm: '탈퇴' }) =>
  request('/api/me', 'DELETE', body, token);

test('withdrawal erases personal data, keeps the anonymous ledger, and a new login starts empty', async () => {
  const { db, request, restore } = await setup();
  try {
    const workId = await publishWork(request, 'creator', '도서관 이야기');
    const { chat } = await buildReader(request, workId);
    const before =
      (await request('/api/me')).status === 200 && (await (await request('/api/me')).json()).data;
    const ledgerBefore = (
      await db.query('SELECT count(*)::int AS n FROM credit_ledger WHERE user_id=$1', [before.id])
    ).rows[0].n;
    assert.ok(ledgerBefore > 0);

    assert.equal(
      (await erase(request, 'reader', {})).status,
      400,
      'explicit confirmation is required',
    );
    const response = await erase(request);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).data, { deleted: true });

    const dump = JSON.stringify(
      (
        await db.query(
          `SELECT
   (SELECT json_agg(m) FROM messages m JOIN chats c ON c.id=m.chat_id WHERE c.user_id=$1) AS messages,
   (SELECT json_agg(c) FROM chats c WHERE c.user_id=$1) AS chats,
   (SELECT json_agg(t) FROM turn_requests t WHERE t.user_id=$1) AS turns,
   (SELECT json_agg(p) FROM user_profiles p WHERE p.user_id=$1) AS profiles,
   (SELECT json_agg(p) FROM personas p WHERE p.user_id=$1) AS personas,
   (SELECT json_agg(f) FROM chat_folders f WHERE f.user_id=$1) AS folders,
   (SELECT json_agg(m) FROM chat_memories m JOIN chats c ON c.id=m.chat_id WHERE c.user_id=$1) AS memories,
   (SELECT json_agg(f) FROM work_favorites f WHERE f.user_id=$1) AS favorites,
   (SELECT json_agg(u) FROM users u WHERE u.id=$1) AS users`,
          [before.id],
        )
      ).rows[0],
    );
    for (const secret of [
      'READER_PRIVATE_MESSAGE',
      'READER_PRIVATE_REPLY',
      'READER_PRIVATE_MEMO',
      'READER_PERSONA',
      'READER_NICKNAME',
      'READER_BIO',
      'READER_FOLDER',
      'READER_CHAT_TITLE',
      'did:privy:reader',
    ])
      assert.ok(!dump.includes(secret), secret);
    const user = (await db.query('SELECT privy_did,deleted_at FROM users WHERE id=$1', [before.id]))
      .rows[0];
    assert.match(user.privy_did, /^did:privy:deleted:/);
    assert.ok(user.deleted_at);
    assert.equal(
      (await db.query('SELECT count(*)::int AS n FROM credit_ledger WHERE user_id=$1', [before.id]))
        .rows[0].n,
      ledgerBefore,
      'ledger is append-only and kept anonymously',
    );

    const again = (await (await request('/api/me')).json()).data;
    assert.notEqual(again.id, before.id, 'same login becomes a new empty account');
    assert.equal((await (await request('/api/chats')).json()).data.length, 0);
    assert.equal(
      (await (await request('/api/credits/balance')).json()).data.available,
      0,
      'rejoining within a day gets no new free grant',
    );
    assert.doesNotMatch(
      JSON.stringify((await db.query('SELECT * FROM account_erasures')).rows),
      /did:privy/,
      'only a hash of the login is kept',
    );
    assert.equal((await request(`/api/chats/${chat.id}/view`)).status, 404);
    assert.equal(
      (await erase(request, 'reader')).status,
      200,
      'a fresh account can also be withdrawn',
    );
  } finally {
    restore();
    await db.close();
  }
});

test('a withdrawn creator disappears from discovery while other readers keep their conversations', async () => {
  const { db, request, restore } = await setup();
  try {
    const workId = await publishWork(request, 'creator', '사라질 작품');
    const { api, chat } = await buildReader(request, workId);
    assert.deepEqual(
      await createReaderApi({ getAccessToken: async () => 'creator' }).deleteAccount(),
      { deleted: true },
    );
    assert.equal((await api.listWorks()).length, 0);
    assert.equal((await request(`/api/works/${workId}`)).status, 404);
    const view = await api.getChat(chat.id);
    assert.ok(view.messages.length >= 2, 'pinned version still serves existing readers');
    assert.ok(!JSON.stringify(view).includes('작가'), 'creator name is not shown');
    assert.equal(
      (
        await db.query(
          'SELECT count(*)::int AS n FROM studio_drafts d JOIN works w ON w.id=d.work_id WHERE w.id=$1',
          [workId],
        )
      ).rows[0].n,
      0,
    );
  } finally {
    restore();
    await db.close();
  }
});

test('withdrawal waits for running replies and rejects unauthenticated requests', async () => {
  let release, started;
  const gate = new Promise((resolve) => (release = resolve)),
    began = new Promise((resolve) => (started = resolve));
  const slow = {
    async *stream() {
      started();
      await gate;
      yield { type: 'delta', text: '늦은 응답' };
      yield { type: 'usage', inputTokens: 1, outputTokens: 1 };
    },
  };
  const { db, product, request, restore } = await setup(slow);
  try {
    const workId = await publishWork(request, 'creator', '진행 중');
    const api = createReaderApi({ getAccessToken: async () => 'reader' });
    const chat = await api.startChat({
      workId,
      openingId: 'first',
      personaId: null,
      model: 'test',
    });
    const view = await api.getChat(chat.id);
    const running = (async () => {
      for await (const _ of api.streamTurn(
        chat.id,
        { content: 'hi', parentMessageId: view.chat.activeMessageId, model: 'test' },
        { idempotencyKey: 'slow' },
      )) {
      }
    })();
    await began;
    assert.equal((await erase(request)).status, 409);
    release();
    await running;
    assert.equal((await erase(request)).status, 200);
    assert.equal(
      (
        await product.handler(
          new Request('http://local/api/me', {
            method: 'DELETE',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ confirm: '탈퇴' }),
          }),
        )
      ).status,
      401,
    );
  } finally {
    restore();
    await db.close();
  }
});
test('withdrawal removes drafts nobody ever read, with their images, and keeps published works', async () => {
  const files = new Map();
  const { db, request, product, restore } = await setup(undefined, {
    put: async (key, bytes) => void files.set(key, bytes),
    get: async (key) => files.get(key) ?? null,
    removeWork: async (id) => {
      for (const key of files.keys()) if (key.startsWith(id)) files.delete(key);
    },
  });
  try {
    const published = await publishWork(request, 'creator', '도서관 이야기'),
      draft = (await (await request('/api/studio/works', 'POST', makeDraft(), 'creator')).json())
        .data.work.id;
    for (const id of [published, draft]) {
      const response = await product.handler(
        new Request(`http://local/api/studio/works/${id}/images`, {
          method: 'POST',
          headers: { authorization: 'Bearer creator', 'content-type': 'image/png' },
          body: png(),
        }),
      );
      assert.equal(response.status, 201);
    }
    assert.equal((await erase(request, 'creator')).status, 200);
    assert.deepEqual(
      [...files.keys()].map((key) => key.split('/')[0]),
      [published],
    );
    const left = await db.query('SELECT id FROM works');
    assert.deepEqual(
      left.rows.map((row) => row.id),
      [published],
    );
    assert.equal(
      (await db.query('SELECT 1 FROM studio_assets WHERE work_id=$1', [draft])).rows.length,
      0,
    );
  } finally {
    restore();
    await db.close();
  }
});
