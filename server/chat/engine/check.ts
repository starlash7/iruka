import { ApiError } from '../../core/errors.ts';
import { getPrivateTexts } from '../privateSettings.ts';
import { requireSafeText, type SafetyService } from '../safety.ts';
import type { EventPayload } from '../turnLifecycle.ts';
import { getShownCounts, postprocessOutput, type ChatAsset } from './postprocess.ts';
import { asksForPoints, getEpilogues, type EpisodeTurn } from './replyDirection.ts';
import { outcomeOf, type StoryNow } from './understand.ts';

type Reply = ReturnType<typeof postprocessOutput>;

/**
 * Stage 3 of 3. Decides what is kept and shown. The whole reply passes the safety review and the
 * leak guard before the reader sees any of it, and the server, not the model, settles points,
 * episodes and the ending.
 */
export async function check(
  draft: string,
  story: StoryNow,
  episode: EpisodeTurn | null,
  setting: { safety: SafetyService; assets: ChatAsset[]; personaName?: string },
): Promise<{ text: string; events: EventPayload[] }> {
  const { config, snapshot } = story.version;
  const privateTexts = getPrivateTexts(config, snapshot);
  await requireSafeText(setting.safety, draft, 'output', privateTexts);
  const reply = postprocessOutput(draft, {
    said: story.said,
    assets: setting.assets,
    statusTemplate: config.statusTemplate,
    endings: config.endings,
    episode,
    stats: story.stats,
    epilogues: getEpilogues(episode?.finale, story.endings),
    personaName: setting.personaName,
    characterName: snapshot.characters?.[0]?.name,
  });
  settlePoints(reply, story, episode);
  settleEpisode(reply, story, episode);
  // The text has changed since the first review: markers are off and names are filled in.
  await requireSafeText(setting.safety, JSON.stringify(reply), 'output', privateTexts);
  if (isEmpty(reply)) throw new ApiError('INVALID_REQUEST', '빈 응답을 받았어요.');
  return { text: reply.text, events: toEvents(reply, story) };
}

/** Corrects the points in `reply` to what the scene earned. */
function settlePoints(reply: Reply, story: StoryNow, episode: EpisodeTurn | null) {
  const { stats } = story,
    finale = episode?.finale;
  const demanded = asksForPoints(story.said);
  if (demanded) for (const { id } of stats) if (reply.stats[id] > 0) delete reply.stats[id];
  // A scene that leads into the ending one more point would bring has earned that point, even when the model forgets to mark it.
  const earned = finale?.raised.find((item) => item.ending === reply.epilogue);
  if (earned) reply.stats[earned.stat] ??= 1;
  // So has one that a status window shows, because that is the count the reader sees. A scene that has led into its ending stays with it.
  if (demanded || (reply.epilogue && reply.epilogue === finale?.ending)) return;
  const counted = outcomeOf(story, { stats: reply.stats }).stats,
    shown = getShownCounts(reply.statuses);
  for (const { id, label } of stats) {
    const ahead = (shown.get(label.trim()) ?? 0) - counted[id];
    if (ahead > 0) reply.stats[id] = (reply.stats[id] ?? 0) + Math.min(3, ahead);
  }
}

/** Decides whether `reply` closes the current episode. */
function settleEpisode(reply: Reply, story: StoryNow, episode: EpisodeTurn | null) {
  // The reply that answers a decision opens the chosen route; it never closes that route at once.
  if (story.choice) reply.episodes.length = 0;
  if (!episode) return;
  // Nor does a point that changes the ending: the next reply gets to lead into the new one.
  if (episode.left && episode.finale?.ending) {
    const { ending } = outcomeOf(story, { episodes: [episode.id], stats: reply.stats });
    if (ending?.id !== episode.finale.ending) reply.episodes.length = 0;
  }
  // Safety net for models that skip the marker: the episode's last reply closes it.
  if (episode.left === 0 && !reply.episodes.length)
    reply.episodes.push({ episodeId: episode.id, title: episode.title });
}

const isEmpty = ({ text, images, statuses, endings, episodes, stats }: Reply) =>
  !text &&
  ![images, statuses, endings, episodes].some((list) => list.length) &&
  !Object.keys(stats).length;

/** What the reader's screen receives, in the order it is shown. */
function toEvents(reply: Reply, story: StoryNow): EventPayload[] {
  const events: EventPayload[] = [];
  for (const text of reply.text.match(/[\s\S]{1,256}/gu) ?? [])
    events.push({ type: 'delta', text });
  for (const image of reply.images) events.push({ type: 'image', ...image });
  for (const status of reply.statuses) events.push({ type: 'status', status });
  for (const ending of pickEndings(reply, story)) events.push({ type: 'ending', ...ending });
  for (const episode of reply.episodes) events.push({ type: 'episode', ...episode });
  if (story.choice || Object.keys(reply.stats).length)
    events.push({ type: 'story', choice: story.choice, stats: reply.stats });
  return events;
}

/** The author's rules pick the ending. A model's own marker counts only in works without rules. */
function pickEndings(reply: Reply, story: StoryNow): Reply['endings'] {
  if (!story.serverPicksEnding) return reply.endings;
  const { ending } = outcomeOf(story, {
    episodes: reply.episodes.map((item) => item.episodeId),
    stats: reply.stats,
  });
  return ending ? [{ endingId: ending.id, title: ending.title }] : [];
}
