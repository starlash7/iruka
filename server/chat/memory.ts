import type { Database } from '../db/index.ts';
import type { MessageDto, StoryMemoryDto } from '../../src/shared/contracts.ts';
import { ApiError } from '../core/errors.ts';
import { requireText } from '../core/http.ts';
import { loadChat, loadPath, assertIdle } from './repository.ts';
import { requireSafeText, type SafetyService } from './safety.ts';
import {
  currentNotes,
  noteLength,
  readRecord,
  recordEvery,
  writeRecord,
  type MemoryNote,
} from './storyMemory.ts';
type MemoryRow = {
  id: string;
  kind: 'pinned' | 'summary';
  content: string;
  anchor_id: string | null;
  created_at: Date;
};
type AnchoredNote = MemoryNote & { anchorId: string; createdAt: string };
const mapPinned = (row: MemoryRow): StoryMemoryDto => ({
  id: row.id,
  kind: 'pinned',
  about: '',
  content: row.content,
  anchorId: null,
  createdAt: new Date(row.created_at).toISOString(),
});
/** The reader's memo and the notes kept along one path. Notes anchored to another path are not read. */
export async function loadMemories(db: Database, chatId: string, path: readonly MessageDto[]) {
  const order = new Map(path.map((message, index) => [message.id, index]));
  const { rows } = await db.query<MemoryRow>(
    `SELECT * FROM chat_memories WHERE chat_id=$1 AND (kind='pinned' OR anchor_id=ANY($2::uuid[])) ORDER BY created_at DESC`,
    [chatId, [...order.keys()]],
  );
  const records = rows
    .filter((row) => row.kind === 'summary')
    .sort((a, b) => order.get(a.anchor_id!)! - order.get(b.anchor_id!)!);
  return {
    pinned: rows.filter((row) => row.kind === 'pinned').slice(0, 5),
    /** Position of the last message already recorded, or -1. */
    recordedUntil: records.length ? order.get(records.at(-1)!.anchor_id!)! : -1,
    notes: currentNotes(
      records.flatMap((row) =>
        readRecord(row.id, row.content).map((note): AnchoredNote => ({
          ...note,
          anchorId: row.anchor_id!,
          createdAt: new Date(row.created_at).toISOString(),
        })),
      ),
    ),
  };
}
/** Asks for a record once enough settled exchanges are waiting. The newest exchange is left out: the reader may still redo it. */
export async function queueRecord(
  tx: Database,
  chatId: string,
  path: readonly MessageDto[],
): Promise<void> {
  const settled = path.slice(0, -2);
  if (!settled.length) return;
  const ids = settled.map((message) => message.id);
  // Failed jobs count too, so a stretch the model cannot record is not asked for again after every reply.
  const { rows } = await tx.query<{ anchor_id: string }>(
    `SELECT anchor_id FROM chat_memories WHERE chat_id=$1 AND anchor_id=ANY($2::uuid[]) UNION SELECT anchor_id FROM chat_summary_jobs WHERE chat_id=$1 AND state<>'done' AND anchor_id=ANY($2::uuid[])`,
    [chatId, ids],
  );
  const last = Math.max(-1, ...rows.map((row) => ids.indexOf(row.anchor_id)));
  if (settled.slice(last + 1).filter((message) => message.role === 'user').length < recordEvery)
    return;
  await tx.query(
    'INSERT INTO chat_summary_jobs(chat_id,anchor_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
    [chatId, ids.at(-1)],
  );
}
export function createMemoryService(db: Database, safety?: SafetyService) {
  /** Changes one note in place, on whichever path it was kept. */
  async function changeNote(
    userId: string,
    chatId: string,
    id: string,
    change: (note: MemoryNote) => MemoryNote,
  ): Promise<StoryMemoryDto> {
    return db.transaction(async (tx) => {
      await loadChat(tx, userId, chatId, true);
      await assertIdle(tx, chatId);
      const { rows } = await tx.query<MemoryRow>(
        "SELECT * FROM chat_memories WHERE chat_id=$1 AND kind='summary' FOR UPDATE",
        [chatId],
      );
      for (const row of rows) {
        const notes = readRecord(row.id, row.content),
          index = notes.findIndex((note) => note.id === id && !note.forgotten);
        if (index < 0) continue;
        const note = (notes[index] = change(notes[index]));
        await tx.query('UPDATE chat_memories SET content=$2 WHERE id=$1', [
          row.id,
          writeRecord(notes),
        ]);
        return {
          id,
          kind: note.kind,
          about: note.about,
          content: note.text,
          anchorId: row.anchor_id,
          createdAt: new Date(row.created_at).toISOString(),
        };
      }
      throw new ApiError('NOT_FOUND', '기억을 찾을 수 없어요.');
    });
  }
  return {
    async listMemories(userId: string, chatId: string): Promise<StoryMemoryDto[]> {
      const { chat } = await loadChat(db, userId, chatId),
        { pinned, notes } = await loadMemories(
          db,
          chatId,
          await loadPath(db, chatId, chat.activeMessageId),
        );
      return [
        ...pinned.map(mapPinned),
        ...notes.map(({ id, kind, about, text, anchorId, createdAt }) => ({
          id,
          kind,
          about,
          content: text,
          anchorId,
          createdAt,
        })),
      ];
    },
    async savePinned(userId: string, chatId: string, content: string): Promise<StoryMemoryDto> {
      return db.transaction(async (tx) => {
        await loadChat(tx, userId, chatId, true);
        await assertIdle(tx, chatId);
        content = requireText(content, 4000);
        await requireSafeText(safety, content, 'input');
        const count = await tx.query(
          "SELECT id FROM chat_memories WHERE chat_id=$1 AND kind='pinned'",
          [chatId],
        );
        if (count.rows.length >= 5)
          throw new ApiError('INVALID_REQUEST', '고정 메모는 5개까지 저장할 수 있어요.');
        const { rows } = await tx.query<MemoryRow>(
          "INSERT INTO chat_memories(chat_id,kind,content) VALUES($1,'pinned',$2) RETURNING *",
          [chatId, content],
        );
        return mapPinned(rows[0]);
      });
    },
    async updateMemory(
      userId: string,
      chatId: string,
      id: string,
      content: string,
    ): Promise<StoryMemoryDto> {
      content = requireText(content, 4000);
      await requireSafeText(safety, content, 'input');
      const pinned = await db.transaction(async (tx) => {
        await loadChat(tx, userId, chatId, true);
        await assertIdle(tx, chatId);
        return (
          await tx.query<MemoryRow>(
            "UPDATE chat_memories SET content=$3 WHERE id=$1 AND chat_id=$2 AND kind='pinned' RETURNING *",
            [id, chatId, content],
          )
        ).rows[0];
      });
      if (pinned) return mapPinned(pinned);
      const text = requireText(content, noteLength).trim();
      return changeNote(userId, chatId, id, (note) => ({ ...note, text, edited: true }));
    },
    async deleteMemory(userId: string, chatId: string, id: string): Promise<void> {
      const pinned = await db.transaction(async (tx) => {
        await loadChat(tx, userId, chatId, true);
        await assertIdle(tx, chatId);
        return (
          await tx.query(
            "DELETE FROM chat_memories WHERE id=$1 AND chat_id=$2 AND kind='pinned' RETURNING id",
            [id, chatId],
          )
        ).rows[0];
      });
      if (!pinned)
        await changeNote(userId, chatId, id, ({ id: noteId, kind, about, replaces }) => ({
          id: noteId,
          kind,
          about,
          text: '',
          ...(replaces ? { replaces } : {}),
          forgotten: true,
        }));
    },
    async enqueueSummary(userId: string, chatId: string, anchorId: string) {
      return db.transaction(async (tx) => {
        const { chat } = await loadChat(tx, userId, chatId, true);
        const path = await loadPath(tx, chatId, chat.activeMessageId);
        const anchor = path.find((m) => m.id === anchorId);
        if (!anchor) throw new ApiError('NOT_FOUND', '현재 분기의 메시지가 아니에요.');
        // Editing a message is free and makes a new one, so only replies (which are paid for) can ask for a model call.
        if (anchor.role !== 'assistant')
          throw new ApiError('INVALID_REQUEST', '응답까지만 기억을 정리할 수 있어요.');
        const { rows } = await tx.query<{ id: string }>(
          'INSERT INTO chat_summary_jobs(chat_id,anchor_id) VALUES($1,$2) ON CONFLICT(chat_id,anchor_id) DO UPDATE SET anchor_id=EXCLUDED.anchor_id RETURNING id',
          [chatId, anchorId],
        );
        return { jobId: rows[0].id };
      });
    },
  };
}
