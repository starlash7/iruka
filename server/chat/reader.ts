import type { Database } from '../db/index.ts';
import { loadChat, mapMessage, type MessageRow } from './repository.ts';
import { getPresentations } from './presentations.ts';
import { bannerFields } from '../discover/index.ts';
import { projectPublicSnapshot } from '../core/publicSnapshot.ts';
import { createMemoryService } from './memory.ts';
import type { SafetyService } from './safety.ts';
import type { ChatListQuery } from './library.ts';

/** Projects only public fields from the version pinned to this conversation. */
export function createReaderService(db: Database, safety?: SafetyService) {
  async function getView(userId: string, chatId: string) {
    const { chat, openingId } = await loadChat(db, userId, chatId);
    const { rows } = await db.query<{
      title: string;
      cover_url: string | null;
      public_snapshot: Record<string, unknown>;
      endings: Array<{ id: string; text?: string }> | null;
      latest_snapshot: Record<string, unknown> | null;
    }>(
      `SELECT COALESCE(c.title,v.private_config->'workMetadata'->>'title',w.title) AS title,COALESCE(v.private_config->'workMetadata'->>'coverUrl',w.cover_url) AS cover_url,v.public_snapshot,v.private_config->'endings' AS endings,
        (SELECT public_snapshot FROM work_versions WHERE work_id=w.id AND published_at IS NOT NULL ORDER BY version DESC LIMIT 1) AS latest_snapshot
       FROM chats c JOIN works w ON w.id=c.work_id JOIN work_versions v ON v.id=c.work_version_id WHERE c.id=$1`,
      [chatId],
    );
    const snapshot = projectPublicSnapshot(rows[0].public_snapshot);
    // A chat keeps the version it began on. Pictures that version did not have yet come from the one published now.
    const latest = projectPublicSnapshot(rows[0].latest_snapshot ?? {});
    const characters = snapshot.characters.map((character) => ({
      ...character,
      imageUrl:
        character.imageUrl ??
        latest.characters.find((item) => item.id === character.id)?.imageUrl ??
        null,
    }));
    const endings = rows[0].endings ?? [];
    // The author's ending text leaves the server only for an ending this conversation reached.
    const endingText = (id: string) =>
      (endings.find((item) => item.id === id)?.text ?? '')
        .replaceAll('{{user}}', chat.personaSnapshot?.name ?? '당신')
        .replaceAll('{{char}}', snapshot.characters[0]?.name ?? '등장인물');
    const messages = (
      await db.query<MessageRow>(
        'SELECT * FROM messages WHERE chat_id=$1 AND deleted_at IS NULL ORDER BY created_at,id',
        [chatId],
      )
    ).rows.map(mapMessage);
    const presentations = await getPresentations(
      db,
      messages.map((m) => m.id),
    );
    const memories = await createMemoryService(db, safety).listMemories(userId, chatId);
    const pending = (
      await db.query<{ id: string; status: string }>(
        'SELECT t.id,t.status FROM turn_requests t JOIN chat_turn_leases l ON l.turn_id=t.id WHERE t.chat_id=$1',
        [chatId],
      )
    ).rows[0];
    return {
      chat,
      title: rows[0].title,
      coverUrl: rows[0].cover_url ?? null,
      bannerUrl:
        bannerFields(rows[0].public_snapshot).bannerUrl ??
        bannerFields(rows[0].latest_snapshot).bannerUrl ??
        null,
      characters,
      messages: messages.map((message) => {
        const presentation = presentations.find((p) => p.messageId === message.id);
        const ending = presentation?.endings[0],
          episode = presentation?.episodes[0];
        return {
          ...message,
          images: presentation?.images ?? [],
          status: presentation?.statuses.join('\n') ?? '',
          ending: ending
            ? { id: ending.endingId, title: ending.title, text: endingText(ending.endingId) }
            : null,
          episode: episode ? { id: episode.episodeId, title: episode.title } : null,
          story:
            presentation?.story &&
            (presentation.story.choice || Object.keys(presentation.story.stats ?? {}).length)
              ? presentation.story
              : null,
        };
      }),
      memo: memories
        .filter((m) => m.kind === 'pinned')
        .map((m) => m.content)
        .join('\n'),
      guide: snapshot.playGuide,
      episodes: snapshot.episodes ?? [],
      stats: snapshot.stats ?? [],
      endingCount: endings.length,
      suggestedReplies: snapshot.openings.find((o) => o.id === openingId)?.suggestedReplies ?? [],
      pendingTurn: pending ? { id: pending.id, status: pending.status } : null,
    };
  }
  return {
    getView,
    async listChats(userId: string, query: ChatListQuery = {}) {
      const { rows } = await db.query<{ id: string; folder_id: string | null; updated_at: Date }>(
        `SELECT c.id,c.folder_id,GREATEST(c.created_at,COALESCE((SELECT max(m.created_at) FROM messages m WHERE m.chat_id=c.id AND m.deleted_at IS NULL),c.created_at)) AS updated_at
      FROM chats c JOIN chat_state s ON s.chat_id=c.id WHERE c.user_id=$1 AND s.deleted_at IS NULL
      AND ($2::uuid IS NULL OR c.work_id=$2) AND ($3::text IS NULL OR ($3='unfiled' AND c.folder_id IS NULL) OR c.folder_id::text=$3)
      ORDER BY updated_at DESC,c.created_at DESC,c.id DESC LIMIT $4 OFFSET $5`,
        [
          userId,
          query.workId ?? null,
          query.folderId ?? null,
          query.limit ?? 50,
          query.offset ?? 0,
        ],
      );
      const result = [];
      // List rows need only title and active-message preview; full views (all messages, presentations, memories) are per-chat reads.
      for (const row of rows) {
        const { chat } = await loadChat(db, userId, row.id);
        const summary = (
          await db.query<{ title: string; preview: string | null; cover_url: string | null }>(
            `SELECT COALESCE(c.title,v.private_config->'workMetadata'->>'title',w.title) AS title,COALESCE(v.private_config->'workMetadata'->>'coverUrl',w.cover_url) AS cover_url,
         (SELECT left(m.content,160) FROM messages m WHERE m.id=$2 AND m.chat_id=c.id AND m.deleted_at IS NULL) AS preview
         FROM chats c JOIN works w ON w.id=c.work_id JOIN work_versions v ON v.id=c.work_version_id WHERE c.id=$1`,
            [row.id, chat.activeMessageId],
          )
        ).rows[0];
        result.push({
          chat,
          title: summary.title,
          folderId: row.folder_id,
          updatedAt: new Date(row.updated_at).toISOString(),
          preview: summary.preview ?? '',
          coverUrl: summary.cover_url ?? null,
        });
      }
      return result;
    },
  };
}
