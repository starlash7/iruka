import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createTestDatabase } from './helpers/db.ts';
import { migrateStudio } from '../server/studio/migrate.ts';
import { importSeedWorks, seedSlugs } from '../scripts/seed/importWorks.ts';
import { validateDraft } from '../server/studio/validate.ts';
import { createHash } from 'node:crypto';
import { createStudioService } from '../server/studio/index.ts';
import { updateSeedWorks } from '../scripts/seed/updateWorks.ts';
import { getPublicWork } from '../server/core/works.ts';
import { hasStories, storiesRoot } from '../scripts/seed/stories.ts';
test('real manuscript seeds validate, import once and keep private fields out of public responses', async () => {
  const db = await createTestDatabase();
  try {
    await migrateStudio(db);
    for (const slug of seedSlugs) {
      const text = await readFile(new URL(`${slug}/work.json`, storiesRoot), 'utf8');
      const draft = validateDraft(JSON.parse(text), true);
      const csv = await readFile(new URL(`${slug}/assets.csv`, storiesRoot), 'utf8');
      for (const a of draft.assets ?? []) assert.ok(csv.includes(`${a.id},${a.code},`));
      assert.doesNotMatch(text, /\{\{img::|(?<!\{)\{user\}(?!\})/);
      // A stand-in is short on purpose; only the author's own prompt has a length to keep.
      if (hasStories) assert.ok(draft.privateConfig.systemPrompt.length > 1000);
    }
    const first = await importSeedWorks(db),
      second = await importSeedWorks(db);
    assert.deepEqual(
      first.map((x) => x.id),
      second.map((x) => x.id),
    );
    assert.ok(second.every((x) => !x.created));
    assert.equal((await db.query('SELECT id FROM work_versions')).rows.length, seedSlugs.length);
    for (const row of first) {
      const pub = JSON.stringify(await getPublicWork(db, row.id));
      assert.doesNotMatch(
        pub,
        /systemPrompt|hiddenContext|openingContexts|condition|privateConfig/,
      );
      const { privateConfig } = JSON.parse(
        await readFile(new URL(`${row.slug}/work.json`, storiesRoot), 'utf8'),
      );
      for (const secret of [
        privateConfig.systemPrompt,
        ...privateConfig.endings.flatMap((ending) => [ending.condition, ending.text]),
      ])
        assert.ok(!pub.includes(JSON.stringify(secret).slice(1, -1)));
    }
  } finally {
    await db.close();
  }
});
test('a rewritten seed is published as a new version, and a manuscript edited in the studio is never overwritten', async () => {
  const db = await createTestDatabase();
  try {
    await migrateStudio(db);
    const slug = 'villainess-tea',
      source = await readFile(new URL(`${slug}/work.json`, storiesRoot), 'utf8');
    const id = (await importSeedWorks(db)).find((x) => x.slug === slug).id;
    const owner = (await db.query('SELECT owner_id FROM works WHERE id=$1', [id])).rows[0].owner_id;
    const service = createStudioService({ db, officialUserIds: [owner] });
    // Put the database back to "an older manuscript was imported".
    const old = JSON.stringify({ ...JSON.parse(source), description: '예전 소개' });
    const store = async (text) => {
      const work = await service.getWork(owner, id);
      const saved = await service.saveDraft(owner, {
        ...JSON.parse(text),
        id,
        revision: work.revision,
        assets: work.draft.assets,
      });
      await service.publishVersion(owner, id, saved.revision);
    };
    await store(old);
    await db.query('UPDATE studio_seed_imports SET source_hash=$2 WHERE slug=$1', [
      slug,
      createHash('sha256').update(old).digest('hex'),
    ]);
    const versions = async () =>
      (await db.query('SELECT id FROM work_versions WHERE work_id=$1', [id])).rows.length;
    const before = await versions();
    await assert.rejects(
      updateSeedWorks(db, [slug], async () => source),
      /이전 원고/,
    );
    await store(JSON.stringify({ ...JSON.parse(old), description: '작가가 고친 소개' }));
    await assert.rejects(
      updateSeedWorks(db, [slug], async () => old),
      /덮어쓰지 않아요/,
    );
    await store(old);
    assert.deepEqual(await updateSeedWorks(db, [slug], async () => old), [
      { slug, id, changed: true },
    ]);
    assert.equal(await versions(), before + 3);
    assert.equal((await getPublicWork(db, id)).description, JSON.parse(source).description);
    assert.deepEqual(await updateSeedWorks(db, [slug], async () => old), [
      { slug, id, changed: false },
    ]);
    assert.ok((await importSeedWorks(db)).every((x) => !x.created));
  } finally {
    await db.close();
  }
});
