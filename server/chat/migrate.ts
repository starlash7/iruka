import { readFile } from 'node:fs/promises';
import type { Database } from '../db/index.ts';
/** Chat-owned migrations, applied in order after the common runner. */
const chatMigrations = [
  ['0100', '0100_chat.sql'],
  ['0101', '0101_story_episodes.sql'],
  ['0102', '0102_story_state.sql'],
];
export async function migrateChatDatabase(db: Database): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock(20261014)');
    for (const [version, file] of chatMigrations) {
      if (
        (await tx.query('SELECT version FROM schema_migrations WHERE version=$1', [version])).rows
          .length
      )
        continue;
      await tx.query(
        await readFile(new URL(`../../supabase/migrations/${file}`, import.meta.url), 'utf8'),
      );
      await tx.query('INSERT INTO schema_migrations(version) VALUES($1)', [version]);
    }
  });
}
