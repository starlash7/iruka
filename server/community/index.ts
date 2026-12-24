import type { Database } from '../db/index.ts';
import { ApiError } from '../core/errors.ts';
import { notify } from './notify.ts';
import { storyState, type Episode, type StoryStep } from '../../src/shared/episodes.ts';

export interface CommentDto {
  id: string;
  body: string;
  authorName: string;
  createdAt: string;
  mine: boolean;
  canHide: boolean;
}
export interface NotificationDto {
  id: string;
  kind: string;
  workId: string | null;
  body: string;
  createdAt: string;
  read: boolean;
}
const publicWork =
  "w.visibility='public' AND EXISTS(SELECT 1 FROM work_versions v WHERE v.work_id=w.id AND v.published_at IS NOT NULL)";
const commentGapSeconds = 15;

export interface OwnerInsight {
  id: string;
  title: string;
  started: number;
  talked: number;
  finished: number;
  stops: number[];
}
export function createCommunityService(db: Database) {
  return {
    async listComments(
      workId: string,
      viewerId: string | null,
      offset = 0,
    ): Promise<{ comments: CommentDto[]; total: number }> {
      const work = (
        await db.query<{ owner_id: string }>(
          `SELECT owner_id FROM works w WHERE id=$1 AND ${publicWork}`,
          [workId],
        )
      ).rows[0];
      if (!work) throw new ApiError('NOT_FOUND', '작품을 찾을 수 없어요.');
      const visible = 'c.work_id=$1 AND c.deleted_at IS NULL AND c.hidden_at IS NULL';
      const { rows } = await db.query<{
        id: string;
        body: string;
        nickname: string | null;
        created_at: Date;
        user_id: string;
      }>(
        `SELECT c.id,c.body,p.nickname,c.created_at,c.user_id FROM work_comments c
    LEFT JOIN user_profiles p ON p.user_id=c.user_id WHERE ${visible} ORDER BY c.created_at DESC,c.id DESC LIMIT 30 OFFSET $2`,
        [workId, offset],
      );
      const total = Number(
        (
          await db.query<{ n: string }>(
            `SELECT count(*)::text AS n FROM work_comments c WHERE ${visible}`,
            [workId],
          )
        ).rows[0].n,
      );
      return {
        total,
        comments: rows.map((row) => ({
          id: row.id,
          body: row.body,
          authorName: row.nickname ?? '익명 독자',
          createdAt: new Date(row.created_at).toISOString(),
          mine: row.user_id === viewerId,
          canHide: !!viewerId && work.owner_id === viewerId,
        })),
      };
    },
    async addComment(
      workId: string,
      userId: string,
      input: Record<string, unknown>,
    ): Promise<CommentDto> {
      if (Object.keys(input).some((key) => key !== 'body') || typeof input.body !== 'string')
        throw new ApiError('INVALID_REQUEST', '댓글 내용을 확인해 주세요.');
      const body = input.body.trim();
      if (!body || body.length > 300)
        throw new ApiError('INVALID_REQUEST', '댓글은 1~300자로 적어 주세요.');
      return db.transaction(async (tx) => {
        const work = (
          await tx.query<{ owner_id: string; title: string }>(
            `SELECT owner_id,title FROM works w WHERE id=$1 AND ${publicWork}`,
            [workId],
          )
        ).rows[0];
        if (!work) throw new ApiError('NOT_FOUND', '작품을 찾을 수 없어요.');
        await tx.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
        const recent = await tx.query(
          `SELECT 1 FROM work_comments WHERE user_id=$1 AND created_at>now()-interval '${commentGapSeconds} seconds' LIMIT 1`,
          [userId],
        );
        if (recent.rows.length)
          throw new ApiError('RATE_LIMITED', '잠시 후 다시 댓글을 남겨 주세요.');
        const row = (
          await tx.query<{ id: string; created_at: Date }>(
            'INSERT INTO work_comments(work_id,user_id,body) VALUES($1,$2,$3) RETURNING id,created_at',
            [workId, userId, body],
          )
        ).rows[0];
        const name =
          (
            await tx.query<{ nickname: string }>(
              'SELECT nickname FROM user_profiles WHERE user_id=$1',
              [userId],
            )
          ).rows[0]?.nickname ?? '익명 독자';
        await notify(tx, {
          userId: work.owner_id,
          actorId: userId,
          kind: 'comment',
          workId,
          body: `${name}님이 「${work.title}」에 댓글을 남겼어요: ${body.slice(0, 60)}`,
        });
        return {
          id: row.id,
          body,
          authorName: name,
          createdAt: new Date(row.created_at).toISOString(),
          mine: true,
          canHide: work.owner_id === userId,
        };
      });
    },
    /** The author deletes their own comment; the work's creator hides any comment on it. */
    async removeComment(workId: string, commentId: string, userId: string) {
      const { rows } = await db.query<{ user_id: string; owner_id: string }>(
        'SELECT c.user_id,w.owner_id FROM work_comments c JOIN works w ON w.id=c.work_id WHERE c.id=$1 AND c.work_id=$2 AND c.deleted_at IS NULL AND c.hidden_at IS NULL',
        [commentId, workId],
      );
      const row = rows[0];
      if (!row) throw new ApiError('NOT_FOUND', '댓글을 찾을 수 없어요.');
      if (row.user_id === userId)
        await db.query('UPDATE work_comments SET deleted_at=now() WHERE id=$1', [commentId]);
      else if (row.owner_id === userId)
        await db.query('UPDATE work_comments SET hidden_at=now() WHERE id=$1', [commentId]);
      else throw new ApiError('FORBIDDEN', '이 댓글을 지울 수 없어요.');
    },
    /** Ending collection for one reader: every ending slot of the published version, titles only for reached ones. */
    async endingCollection(workId: string, viewerId: string | null) {
      const version = (
        await db.query<{ endings: Array<{ id: string; title: string }> | null }>(
          `SELECT v.private_config->'endings' AS endings FROM works w JOIN work_versions v ON v.work_id=w.id AND v.published_at IS NOT NULL WHERE w.id=$1 AND w.visibility='public' ORDER BY v.version DESC LIMIT 1`,
          [workId],
        )
      ).rows[0];
      if (!version) throw new ApiError('NOT_FOUND', '작품을 찾을 수 없어요.');
      const reached = new Set(
        viewerId
          ? (
              await db.query<{ id: string }>(
                `SELECT DISTINCT e->>'endingId' AS id FROM chats c JOIN messages m ON m.chat_id=c.id AND m.deleted_at IS NULL
     JOIN chat_message_presentations p ON p.message_id=m.id CROSS JOIN LATERAL jsonb_array_elements(p.endings) e WHERE c.user_id=$1 AND c.work_id=$2`,
                [viewerId, workId],
              )
            ).rows.map((r) => r.id)
          : [],
      );
      const endings = (version.endings ?? []).map((e) =>
        reached.has(e.id)
          ? { id: e.id, title: e.title, reached: true }
          : { id: e.id, title: null, reached: false },
      );
      const visited = viewerId
        ? (
            await db.query<{ episodes: string[] | null; options: string[] | null }>(
              `SELECT array_agg(DISTINCT ep->>'episodeId') FILTER (WHERE ep IS NOT NULL) AS episodes,array_agg(DISTINCT p.story->'choice'->>'optionId') FILTER (WHERE p.story->'choice'->>'optionId' IS NOT NULL) AS options
     FROM chats c JOIN messages m ON m.chat_id=c.id AND m.deleted_at IS NULL JOIN chat_message_presentations p ON p.message_id=m.id LEFT JOIN LATERAL jsonb_array_elements(p.episodes) ep ON true WHERE c.user_id=$1 AND c.work_id=$2`,
              [viewerId, workId],
            )
          ).rows[0]
        : null;
      return {
        total: endings.length,
        reached: endings.filter((e) => e.reached).length,
        endings,
        visited: { episodes: visited?.episodes ?? [], options: visited?.options ?? [] },
      };
    },
    /** Creator-only reader insights: plays, episode completions, where the rest stopped, choice split and endings (distinct conversations). */
    async workInsights(workId: string, userId: string) {
      const work = (
        await db.query<{ owner_id: string }>('SELECT owner_id FROM works WHERE id=$1', [workId])
      ).rows[0];
      if (!work || work.owner_id !== userId)
        throw new ApiError('NOT_FOUND', '작품을 찾을 수 없어요.');
      const base = `FROM chats c JOIN chat_state s ON s.chat_id=c.id AND s.deleted_at IS NULL JOIN messages m ON m.chat_id=c.id AND m.deleted_at IS NULL JOIN chat_message_presentations p ON p.message_id=m.id WHERE c.work_id=$1`;
      const plays = Number(
        (
          await db.query<{ n: string }>(
            'SELECT count(*)::text AS n FROM chats c JOIN chat_state s ON s.chat_id=c.id AND s.deleted_at IS NULL WHERE c.work_id=$1',
            [workId],
          )
        ).rows[0].n,
      );
      const readers = Number(
        (
          await db.query<{ n: string }>(
            'SELECT count(DISTINCT c.user_id)::text AS n FROM chats c WHERE c.work_id=$1',
            [workId],
          )
        ).rows[0].n,
      );
      // Each unfinished conversation someone talked in stopped at one episode of the version it was reading. Finishing once is finishing, even when the reader went back to a decision.
      const stops: Record<string, number> = {};
      const { rows: open } = await db.query<{
        episodes: Episode[] | null;
        steps: Array<{ episodes: string[]; choice: StoryStep['choice'] }> | null;
      }>(
        `SELECT v.public_snapshot->'episodes' AS episodes,
      jsonb_agg(jsonb_build_object('episodes',(SELECT COALESCE(jsonb_agg(e->>'episodeId'),'[]'::jsonb) FROM jsonb_array_elements(p.episodes) e),'choice',p.story->'choice') ORDER BY m.created_at,m.id) FILTER (WHERE p.message_id IS NOT NULL) AS steps
     FROM chats c JOIN chat_state s ON s.chat_id=c.id AND s.deleted_at IS NULL JOIN work_versions v ON v.id=c.work_version_id JOIN messages m ON m.chat_id=c.id AND m.deleted_at IS NULL LEFT JOIN chat_message_presentations p ON p.message_id=m.id
     WHERE c.work_id=$1 GROUP BY c.id,v.id HAVING bool_or(m.role='user') AND NOT COALESCE(bool_or(p.endings<>'[]'::jsonb),false)`,
        [workId],
      );
      for (const { episodes, steps } of open) {
        const state = storyState(episodes ?? [], steps ?? []),
          at = state.awaiting ?? state.current;
        if (at) stops[at.id] = (stops[at.id] ?? 0) + 1;
      }
      const count = async (sql: string) =>
        Object.fromEntries(
          (await db.query<{ id: string; n: string }>(sql, [workId])).rows.map((r) => [
            r.id,
            Number(r.n),
          ]),
        );
      return {
        plays,
        readers,
        stops,
        episodes: await count(
          `SELECT e->>'episodeId' AS id,count(DISTINCT c.id)::text AS n ${base.replace('WHERE', 'CROSS JOIN LATERAL jsonb_array_elements(p.episodes) e WHERE')} GROUP BY 1`,
        ),
        options: await count(
          `SELECT p.story->'choice'->>'optionId' AS id,count(DISTINCT c.id)::text AS n ${base} AND p.story->'choice'->>'optionId' IS NOT NULL GROUP BY 1`,
        ),
        endings: await count(
          `SELECT e->>'endingId' AS id,count(DISTINCT c.id)::text AS n ${base.replace('WHERE', 'CROSS JOIN LATERAL jsonb_array_elements(p.endings) e WHERE')} GROUP BY 1`,
        ),
      };
    },
    /** Every published work of one creator: conversations opened, talked in and finished, and where the rest stopped
     * (`stops[n]` = conversations left after finishing n episodes). Counts only; no reader or message leaves here. */
    async ownerInsights(userId: string): Promise<OwnerInsight[]> {
      const { rows } = await db.query<{
        id: string;
        title: string;
        chat_id: string | null;
        talked: boolean;
        finished: boolean;
        episodes: number;
      }>(
        `SELECT w.id,w.title,c.id AS chat_id,
      EXISTS(SELECT 1 FROM messages m WHERE m.chat_id=c.id AND m.role='user' AND m.deleted_at IS NULL) AS talked,
      EXISTS(SELECT 1 FROM messages m JOIN chat_message_presentations p ON p.message_id=m.id WHERE m.chat_id=c.id AND m.deleted_at IS NULL AND p.endings<>'[]'::jsonb) AS finished,
      (SELECT count(DISTINCT e->>'episodeId')::int FROM messages m JOIN chat_message_presentations p ON p.message_id=m.id CROSS JOIN LATERAL jsonb_array_elements(p.episodes) e WHERE m.chat_id=c.id AND m.deleted_at IS NULL) AS episodes
     FROM works w LEFT JOIN (chats c JOIN chat_state s ON s.chat_id=c.id AND s.deleted_at IS NULL) ON c.work_id=w.id
     WHERE w.owner_id=$1 AND EXISTS(SELECT 1 FROM work_versions v WHERE v.work_id=w.id AND v.published_at IS NOT NULL) ORDER BY w.created_at,w.id`,
        [userId],
      );
      const works = new Map<string, OwnerInsight>();
      for (const row of rows) {
        const work = works.get(row.id) ?? {
          id: row.id,
          title: row.title,
          started: 0,
          talked: 0,
          finished: 0,
          stops: [],
        };
        works.set(row.id, work);
        if (!row.chat_id) continue;
        work.started++;
        if (row.talked) work.talked++;
        if (row.finished) work.finished++;
        else if (row.talked) {
          while (work.stops.length <= row.episodes) work.stops.push(0);
          work.stops[row.episodes]++;
        }
      }
      return [...works.values()].sort((a, b) => b.started - a.started);
    },
    async listNotifications(userId: string): Promise<{ items: NotificationDto[]; unread: number }> {
      const { rows } = await db.query<{
        id: string;
        kind: string;
        work_id: string | null;
        body: string;
        created_at: Date;
        read_at: Date | null;
      }>(
        'SELECT id,kind,work_id,body,created_at,read_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50',
        [userId],
      );
      const unread = Number(
        (
          await db.query<{ n: string }>(
            'SELECT count(*)::text AS n FROM notifications WHERE user_id=$1 AND read_at IS NULL',
            [userId],
          )
        ).rows[0].n,
      );
      return {
        unread,
        items: rows.map((row) => ({
          id: row.id,
          kind: row.kind,
          workId: row.work_id,
          body: row.body,
          createdAt: new Date(row.created_at).toISOString(),
          read: !!row.read_at,
        })),
      };
    },
    async readNotifications(userId: string) {
      await db.query(
        'UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL',
        [userId],
      );
      return { unread: 0 };
    },
  };
}
