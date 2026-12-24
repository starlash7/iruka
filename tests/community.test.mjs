import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/db/index.ts';
import { migrateProductDatabase } from '../server/product/migrate.ts';
import { createProduct } from '../server/product/index.ts';
import { makeDraft } from '../src/features/studio/draft.ts';

test('comments: public read, signed-in write, author delete, creator hide, and notifications for the creator', async () => {
  const db = await openDatabase();
  await migrateProductDatabase(db);
  try {
    const product = createProduct({
      db,
      verifyToken: async (token) => ({ privyDid: `did:privy:${token}` }),
      safety: { check: async () => true },
    });
    const call = (path, method = 'GET', body, token = 'creator') =>
      product.handler(
        new Request(`http://local${path}`, {
          method,
          headers: {
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            'content-type': 'application/json',
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
    const data = async (...args) => {
      const response = await call(...args);
      assert.ok(response.ok, await response.clone().text());
      return (await response.json()).data;
    };
    const draft = makeDraft();
    draft.title = '댓글 작품';
    draft.privateConfig.systemPrompt = '숨김';
    draft.publicSnapshot.openings = [
      { id: 'first', title: '시작', prologue: '창가', firstMessage: '안녕', suggestedReplies: [] },
    ];
    const saved = await data('/api/studio/works', 'POST', draft);
    await data(`/api/studio/works/${saved.work.id}/publish`, 'POST', { revision: saved.revision });
    const path = `/api/works/${saved.work.id}/comments`;
    assert.deepEqual(await data(path, 'GET', undefined, null), { comments: [], total: 0 });
    assert.equal((await call(path, 'POST', { body: '익명' }, null)).status, 401);
    for (const body of [{ body: '' }, { body: '가'.repeat(301) }, { body: 'x', userId: 'a' }])
      assert.equal((await call(path, 'POST', body, 'reader')).status, 400);
    const first = await data(path, 'POST', { body: ' 재밌어요 ' }, 'reader');
    assert.equal(first.body, '재밌어요');
    assert.equal(first.mine, true);
    assert.equal(
      (await call(path, 'POST', { body: '또' }, 'reader')).status,
      429,
      'short gap between comments',
    );
    const other = await data(path, 'POST', { body: '별로' }, 'troll');
    const asCreator = await data(path);
    assert.equal(asCreator.total, 2);
    assert.ok(asCreator.comments.every((item) => item.canHide && !item.mine));
    assert.equal((await call(`${path}/${first.id}`, 'DELETE', undefined, 'troll')).status, 403);
    await data(`${path}/${other.id}`, 'DELETE');
    await data(`${path}/${first.id}`, 'DELETE', undefined, 'reader');
    assert.equal((await data(path, 'GET', undefined, null)).total, 0);
    await data(`/api/me/favorites/${saved.work.id}`, 'PUT', { saved: true }, 'reader');
    await data(`/api/me/favorites/${saved.work.id}`, 'PUT', { saved: true }, 'reader');
    await data(`/api/me/favorites/${saved.work.id}`, 'PUT', { saved: true });
    const notices = await data('/api/me/notifications');
    assert.equal(
      notices.unread,
      3,
      "two comments and one new favorite, none for the creator's own favorite",
    );
    assert.deepEqual(notices.items.map((item) => item.kind).sort(), [
      'comment',
      'comment',
      'favorite',
    ]);
    assert.deepEqual(await data('/api/me/notifications', 'GET', undefined, 'reader'), {
      items: [],
      unread: 0,
    });
    await data('/api/me/notifications/read', 'POST', {});
    assert.equal((await data('/api/me/notifications')).unread, 0);
    assert.equal((await call('/api/me/notifications', 'GET', undefined, null)).status, 401);
    assert.equal((await call(`/api/works/${saved.work.id}/comments/bad`, 'DELETE')).status, 400);
  } finally {
    await db.close();
  }
});
