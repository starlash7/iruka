import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openDatabase } from '../server/db/index.ts';
import { migrateProductDatabase } from '../server/product/migrate.ts';
import { importSeedWorks } from '../scripts/seed/importWorks.ts';
import { attachSeedArtwork } from '../scripts/seed/attachArtwork.ts';
import { addMissingSeedWorks } from '../scripts/seed/addMissing.ts';
import { storiesRoot } from '../scripts/seed/stories.ts';

test('adding works to production publishes only the missing ones, with covers, and leaves moved or older works alone', async () => {
  const db = await openDatabase();
  try {
    await migrateProductDatabase(db);
    const all = await importSeedWorks(db);
    await attachSeedArtwork(db);
    const id = (slug) => all.find((work) => work.slug === slug).id,
      added = ['moonless-palace-en', 'villainess-tea-en'];
    // Production today: the two editions are not there, two works belong to the operator, one holds an older manuscript.
    await db.query('DELETE FROM studio_seed_imports WHERE slug=ANY($1)', [added]);
    await db.query("UPDATE works SET visibility='private' WHERE id=ANY($1)", [added.map(id)]);
    const operator = (
      await db.query("INSERT INTO users(privy_did) VALUES('did:privy:operator') RETURNING id")
    ).rows[0].id;
    await db.query('UPDATE works SET owner_id=$1 WHERE id=ANY($2)', [
      operator,
      ['office-romance', '2096-deletion'].map(id),
    ]);
    await db.query(
      "UPDATE studio_seed_imports SET source_hash='older' WHERE slug='cafe-moonlight'",
    );
    const kept = all.map((work) => work.id).filter((workId) => !added.map(id).includes(workId));
    const state = async () =>
      JSON.stringify(
        (
          await db.query(
            'SELECT w.*,(SELECT count(*)::int FROM work_versions v WHERE v.work_id=w.id) AS versions FROM works w WHERE id=ANY($1) ORDER BY id',
            [kept],
          )
        ).rows,
      );
    const before = await state(),
      { created } = await addMissingSeedWorks(db);
    assert.deepEqual(created.map((work) => work.slug).sort(), added);
    assert.equal(await state(), before, 'existing works are untouched');
    for (const { id: workId, slug } of created) {
      const {
        rows: [work],
      } = await db.query(
        'SELECT cover_url,visibility,(SELECT count(*)::int FROM work_versions v WHERE v.work_id=works.id AND published_at IS NOT NULL) AS published FROM works WHERE id=$1',
        [workId],
      );
      assert.equal(work.cover_url, `/stories/${slug}/cover.jpg`);
      assert.equal(work.visibility, 'public');
      assert.ok(work.published > 0);
      const {
        rows: [row],
      } = await db.query('SELECT source_hash FROM studio_seed_imports WHERE slug=$1', [slug]);
      assert.equal(
        row.source_hash,
        createHash('sha256')
          .update(await readFile(new URL(`${slug}/work.json`, storiesRoot)))
          .digest('hex'),
      );
    }
    assert.deepEqual((await addMissingSeedWorks(db)).created, [], 'a second run adds nothing');
  } finally {
    await db.close();
  }
});
