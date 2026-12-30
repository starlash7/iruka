import type { Database } from '../db/index.ts';
import { ApiError } from './errors.ts';
/** Withdraws an account. Personal content (profile, personas, messages, memos, folders, favorites, comments, notifications, drafts, turn
 * responses) is deleted or emptied; the append-only credit ledger and turn identities stay as anonymous rows.
 * The Privy link is replaced, so the same login afterwards creates a new empty account. Published works are hidden
 * from discovery but kept so other readers' pinned conversations keep working. Idempotent.
 * Returns the works nobody could ever read; their rows are gone and the caller removes their image files. */
export async function eraseAccount(db: Database, userId: string): Promise<string[]> {
  return db.transaction(async (tx) => {
    const user = (
      await tx.query<{ deleted_at: Date | null }>(
        'SELECT deleted_at FROM users WHERE id=$1 FOR UPDATE',
        [userId],
      )
    ).rows[0];
    if (!user) throw new ApiError('NOT_FOUND', '계정을 찾을 수 없어요.');
    if (user.deleted_at) return [];
    if (
      (
        await tx.query(
          "SELECT 1 FROM turn_requests WHERE user_id=$1 AND status IN ('pending','running') LIMIT 1",
          [userId],
        )
      ).rows.length
    )
      throw new ApiError('CONFLICT', '진행 중인 응답이 끝난 뒤 다시 시도해 주세요.');
    await tx.query("SELECT set_config('iruka.account_erasure','on',true)");
    const drafts = (
      await tx.query<{ id: string }>(
        'SELECT id FROM works w WHERE owner_id=$1 AND NOT EXISTS(SELECT 1 FROM work_versions v WHERE v.work_id=w.id AND v.published_at IS NOT NULL)',
        [userId],
      )
    ).rows.map((row) => row.id);
    const ownChats = 'SELECT id FROM chats WHERE user_id=$1',
      ownWorks = 'SELECT id FROM works WHERE owner_id=$1';
    for (const sql of [
      `DELETE FROM chat_message_presentations WHERE message_id IN (SELECT id FROM messages WHERE chat_id IN (${ownChats}))`,
      `DELETE FROM chat_memories WHERE chat_id IN (${ownChats})`,
      `DELETE FROM chat_summary_jobs WHERE chat_id IN (${ownChats})`,
      `UPDATE messages SET content='',deleted_at=COALESCE(deleted_at,now()) WHERE chat_id IN (${ownChats})`,
      `UPDATE chat_state SET deleted_at=COALESCE(deleted_at,now()) WHERE chat_id IN (${ownChats})`,
      "UPDATE chats SET persona_id=NULL,persona_snapshot='{}',title=NULL,folder_id=NULL WHERE user_id=$1",
      'UPDATE turn_requests SET response=NULL WHERE user_id=$1 AND response IS NOT NULL',
      'DELETE FROM chat_folders WHERE user_id=$1',
      'DELETE FROM work_favorites WHERE user_id=$1',
      "UPDATE work_comments SET body='',deleted_at=COALESCE(deleted_at,now()) WHERE user_id=$1",
      'DELETE FROM notifications WHERE user_id=$1',
      'DELETE FROM personas WHERE user_id=$1',
      'DELETE FROM user_profiles WHERE user_id=$1',
      `DELETE FROM studio_drafts WHERE work_id IN (${ownWorks})`,
      `DELETE FROM work_versions WHERE published_at IS NULL AND work_id IN (${ownWorks})`,
      "UPDATE works SET visibility='private',show_creator=false WHERE owner_id=$1",
      "INSERT INTO account_erasures(did_hash) SELECT encode(sha256(convert_to(privy_did,'UTF8')),'hex') FROM users WHERE id=$1",
      "UPDATE users SET privy_did='did:privy:deleted:'||id::text,deleted_at=now() WHERE id=$1",
    ])
      await tx.query(sql, [userId]);
    // Nobody else ever saw these, so nothing of them stays.
    await tx.query('DELETE FROM studio_assets WHERE work_id=ANY($1::uuid[])', [drafts]);
    await tx.query('DELETE FROM works WHERE id=ANY($1::uuid[])', [drafts]);
    return drafts;
  });
}
