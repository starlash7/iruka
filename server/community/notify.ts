import type { Database } from '../db/index.ts';
export type NotificationKind = 'comment' | 'favorite' | 'purchase' | 'settlement';
type Queryable = Pick<Database, 'query'>;
/** In-app notice; skipped when the actor is the recipient. Shown by GET /api/me/notifications. */
export async function notify(
  db: Queryable,
  input: {
    userId: string;
    kind: NotificationKind;
    body: string;
    workId?: string | null;
    actorId?: string;
  },
) {
  if (input.actorId && input.actorId === input.userId) return;
  await db.query('INSERT INTO notifications(user_id,kind,work_id,body) VALUES($1,$2,$3,$4)', [
    input.userId,
    input.kind,
    input.workId ?? null,
    input.body.slice(0, 200),
  ]);
}
