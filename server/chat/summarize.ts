import { randomUUID } from 'node:crypto';
import type { Database } from '../db/index.ts';
import type { ModelService } from '../core/interfaces.ts';
import { loadPath } from './repository.ts';
import { requireSafeText, type SafetyService } from './safety.ts';
import { generateOutput } from './generate.ts';
import { loadMemories } from './memory.ts';
import { parseNotes, recordRequest, writeRecord } from './storyMemory.ts';
/** Longest stretch read at once. What is left over waits for the next record, so an old long chat catches up piece by piece. */
const stretchLength = 60000;
type Job = { id: string; chat_id: string; anchor_id: string; lease_token: string };
/** Trusted worker entry: no public HTTP trigger, provider keys, or embedding calls. */
export async function runSummaryJobs({
  db,
  model,
  safety,
  limit = 10,
}: {
  db: Database;
  model: ModelService;
  safety: SafetyService;
  limit?: number;
}): Promise<number> {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw Error('Invalid batch limit');
  let processed = 0;
  // Select each job at most once per invocation, even if it fails immediately.
  const attempted: string[] = [];
  while (processed < limit) {
    const job = await db.transaction(async (tx) => {
      const { rows } = await tx.query<Job>(
        `SELECT j.* FROM chat_summary_jobs j JOIN chat_state s ON s.chat_id=j.chat_id
        WHERE s.deleted_at IS NULL AND j.attempts<3 AND NOT(j.id=ANY($1::uuid[]))
        AND (j.state IN ('queued','failed') OR (j.state='running' AND j.expires_at<=now()))
        ORDER BY j.id FOR UPDATE OF j SKIP LOCKED LIMIT 1`,
        [attempted],
      );
      if (!rows[0]) return null;
      const token = randomUUID();
      await tx.query(
        "UPDATE chat_summary_jobs SET state='running',lease_token=$2,expires_at=now()+interval '60 seconds',attempts=attempts+1 WHERE id=$1",
        [rows[0].id, token],
      );
      return { ...rows[0], lease_token: token };
    });
    if (!job) break;
    processed++;
    attempted.push(job.id);
    try {
      const path = await loadPath(db, job.chat_id, job.anchor_id),
        { notes: known, recordedUntil } = await loadMemories(db, job.chat_id, path);
      const scenes: typeof path = [];
      let characters = 0;
      for (const message of path.slice(recordedUntil + 1)) {
        if (scenes.length && characters + message.content.length > stretchLength) break;
        scenes.push(message);
        characters += message.content.length;
      }
      // A line and the reply to it are recorded together.
      if (scenes.length > 1 && scenes.at(-1)!.role === 'user') scenes.pop();
      let record: { anchorId: string; content: string } | null = null;
      if (scenes.length) {
        const { rows } = await db.query<{ persona_snapshot: { name?: string } | null }>(
          'SELECT persona_snapshot FROM chats WHERE id=$1',
          [job.chat_id],
        );
        const output = await generateOutput(
            model,
            recordRequest({ known, scenes, mainCharacter: rows[0]?.persona_snapshot?.name }),
            AbortSignal.timeout(30000),
            6000,
          ),
          notes = parseNotes(output.text, known);
        if (notes.length)
          await requireSafeText(
            safety,
            notes.map((note) => `${note.about}: ${note.text}`).join('\n'),
            'output',
          );
        record = { anchorId: scenes.at(-1)!.id, content: writeRecord(notes) };
      }
      await db.transaction(async (tx) => {
        await tx.query('SELECT id FROM chats WHERE id=$1 FOR UPDATE', [job.chat_id]);
        const valid = await tx.query(
          `SELECT j.id FROM chat_summary_jobs j JOIN chat_state s ON s.chat_id=j.chat_id WHERE j.id=$1 AND j.lease_token=$2 AND j.state='running' AND j.expires_at>now() AND s.deleted_at IS NULL FOR UPDATE OF j`,
          [job.id, job.lease_token],
        );
        if (!valid.rows.length) return;
        await loadPath(tx, job.chat_id, job.anchor_id);
        if (record)
          await tx.query(
            "INSERT INTO chat_memories(chat_id,kind,anchor_id,content) VALUES($1,'summary',$2,$3) ON CONFLICT DO NOTHING",
            [job.chat_id, record.anchorId, record.content],
          );
        await tx.query(
          "UPDATE chat_summary_jobs SET state='done',expires_at=NULL WHERE id=$1 AND lease_token=$2",
          [job.id, job.lease_token],
        );
      });
    } catch {
      await db.query(
        "UPDATE chat_summary_jobs SET state='failed',expires_at=NULL WHERE id=$1 AND lease_token=$2 AND state='running'",
        [job.id, job.lease_token],
      );
    }
  }
  return processed;
}
