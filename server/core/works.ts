import type { Database } from '../db/index.ts';
import type {
  PublicWorkDto,
  PublicWorkDetailDto,
  CreatorWorkDto,
  PublicWorkSnapshot,
} from '../../src/shared/contracts.ts';
import { ApiError } from './errors.ts';
import { projectPublicSnapshot } from './publicSnapshot.ts';
/** Ending count of a work_versions row. Only the count is public; ending content stays private. */
export const endingCountColumn = `CASE WHEN jsonb_typeof(private_config->'endings')='array' THEN jsonb_array_length(private_config->'endings') ELSE 0 END AS ending_count`;
type WorkRow = {
  id: string;
  owner_id: string;
  show_creator: boolean;
  mode: 'character' | 'story';
  title: string;
  description: string;
  cover_url: string | null;
  tags: string[];
  created_at: Date;
};
export async function getPublicWork(db: Database, id: string): Promise<PublicWorkDetailDto> {
  const { rows } = await db.query<WorkRow>(
    `SELECT id,owner_id,show_creator,mode,title,description,cover_url,tags,created_at FROM works WHERE id=$1 AND visibility='public'`,
    [id],
  );
  if (!rows[0]) throw new ApiError('NOT_FOUND', '작품을 찾을 수 없어요.');
  const work = await mapWork(db, rows[0]);
  const version = work.publishedVersionId
    ? await db.query<{
        public_snapshot: Record<string, unknown>;
        assets: Array<{ code: string; label: string; url: string | null }>;
      }>(
        "SELECT public_snapshot,private_config->'assets' AS assets FROM work_versions WHERE id=$1",
        [work.publishedVersionId],
      )
    : null;
  return {
    ...work,
    snapshot: version?.rows[0]
      ? projectPublicSnapshot(version.rows[0].public_snapshot, version.rows[0].assets ?? [])
      : null,
  };
}
async function mapWork(db: Database, row: WorkRow): Promise<PublicWorkDto> {
  const versions = await db.query<{ id: string; ending_count: number }>(
    `SELECT id,${endingCountColumn} FROM work_versions WHERE work_id=$1 AND published_at IS NOT NULL ORDER BY version DESC LIMIT 1`,
    [row.id],
  );
  const profile = row.show_creator
    ? (
        await db.query<{ nickname: string }>(
          'SELECT nickname FROM user_profiles WHERE user_id=$1',
          [row.owner_id],
        )
      ).rows[0]
    : undefined;
  return {
    id: row.id,
    ...(profile ? { creatorName: profile.nickname } : {}),
    mode: row.mode,
    title: row.title,
    description: row.description,
    coverUrl: row.cover_url,
    tags: row.tags,
    publishedVersionId: versions.rows[0]?.id ?? null,
    createdAt: new Date(row.created_at).toISOString(),
    endingCount: Number(versions.rows[0]?.ending_count ?? 0),
  };
}
export async function getCreatorWork(
  db: Database,
  id: string,
  userId: string,
): Promise<CreatorWorkDto> {
  const { rows } = await db.query<WorkRow>(
    `SELECT id,owner_id,show_creator,mode,title,description,cover_url,tags,created_at FROM works WHERE id=$1 AND owner_id=$2`,
    [id, userId],
  );
  if (!rows[0]) throw new ApiError('NOT_FOUND', '작품을 찾을 수 없어요.');
  const versions = await db.query<{
    id: string;
    version: number;
    private_config: Record<string, unknown>;
    public_snapshot: Partial<PublicWorkSnapshot>;
    created_at: Date;
  }>(
    `SELECT id,version,private_config,public_snapshot,created_at FROM work_versions WHERE work_id=$1 ORDER BY version DESC`,
    [id],
  );
  return {
    work: { ...(await mapWork(db, rows[0])), creatorId: rows[0].owner_id },
    versions: versions.rows.map((v) => ({
      id: v.id,
      workId: id,
      version: v.version,
      systemPrompt:
        typeof v.private_config.systemPrompt === 'string' ? v.private_config.systemPrompt : '',
      hiddenSettings: v.private_config,
      publicSnapshot: v.public_snapshot,
      createdAt: new Date(v.created_at).toISOString(),
    })),
  };
}

/** Runtime projection: injected implementations may carry extra private columns. */
export function projectPublicWork(work: PublicWorkDto): PublicWorkDto {
  return {
    id: work.id,
    ...(typeof work.creatorName === 'string' ? { creatorName: work.creatorName } : {}),
    mode: work.mode,
    title: work.title,
    description: work.description,
    coverUrl: work.coverUrl,
    tags: work.tags.filter((tag): tag is string => typeof tag === 'string'),
    publishedVersionId: work.publishedVersionId,
    createdAt: work.createdAt,
    endingCount:
      Number.isSafeInteger(work.endingCount) && work.endingCount > 0 ? work.endingCount : 0,
  };
}
