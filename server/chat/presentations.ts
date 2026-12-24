import type { StoryStep } from '../../src/shared/episodes.ts';
import type { Database } from '../db/index.ts';
import type { EventPayload } from './turnLifecycle.ts';
export async function savePresentation(db: Database, messageId: string, events: EventPayload[]) {
  const images = events.flatMap((e) => (e.type === 'image' ? [{ url: e.url, alt: e.alt }] : []));
  const statuses = events.flatMap((e) => (e.type === 'status' ? [e.status] : []));
  const endings = events.flatMap((e) =>
    e.type === 'ending' ? [{ endingId: e.endingId, title: e.title }] : [],
  );
  const episodes = events.flatMap((e) =>
    e.type === 'episode' ? [{ episodeId: e.episodeId, title: e.title }] : [],
  );
  const story = events.find((e) => e.type === 'story');
  await db.query(
    'INSERT INTO chat_message_presentations(message_id,images,statuses,endings,episodes,story) VALUES($1,$2,$3,$4,$5,$6)',
    [
      messageId,
      JSON.stringify(images),
      JSON.stringify(statuses),
      JSON.stringify(endings),
      JSON.stringify(episodes),
      JSON.stringify(
        story && story.type === 'story'
          ? { choice: story.choice ?? null, stats: story.stats ?? {} }
          : {},
      ),
    ],
  );
}
type Presentations = Awaited<ReturnType<typeof getPresentations>>;
/** What each message on a path recorded, in the shape storyState folds. */
export const toStorySteps = (presentations: Presentations): StoryStep[] =>
  presentations.map((p) => ({
    episodes: p.episodes.map((e) => e.episodeId),
    choice: p.story.choice,
    stats: p.story.stats,
  }));
export const getStorySteps = async (db: Database, messageIds: string[]) =>
  toStorySteps(await getPresentations(db, messageIds));
export async function getPresentations(db: Database, messageIds: string[]) {
  const { rows } = await db.query<{
    message_id: string;
    images: Array<{ url: string; alt: string }>;
    statuses: string[];
    endings: Array<{ endingId: string; title: string }>;
    episodes: Array<{ episodeId: string; title: string }>;
    story: StoryStep | null;
  }>(`SELECT * FROM chat_message_presentations WHERE message_id=ANY($1::uuid[])`, [messageIds]);
  return messageIds.flatMap((id) => {
    const row = rows.find((r) => r.message_id === id);
    if (!row) return [];
    return [
      {
        messageId: row.message_id,
        images: row.images.map((i) => ({ url: i.url, alt: i.alt })),
        statuses: row.statuses,
        endings: row.endings.map((e) => ({ endingId: e.endingId, title: e.title })),
        episodes: (row.episodes ?? []).map((e) => ({ episodeId: e.episodeId, title: e.title })),
        story: { choice: row.story?.choice ?? null, stats: row.story?.stats ?? {} } as StoryStep,
      },
    ];
  });
}
