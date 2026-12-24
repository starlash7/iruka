import type { Database } from '../../db/index.ts';
import type { MessageDto, PrivateWorkConfig } from '../../../src/shared/contracts.ts';
import type { ModelMessage } from '../../core/interfaces.ts';
import { pickEnding, storyState, type StoryStep } from '../../../src/shared/episodes.ts';
import { loreBudget, selectLorebook } from '../../../src/shared/lorebook.ts';
import { loadMemories } from '../memory.ts';
import { getPresentations, toStorySteps } from '../presentations.ts';
import { loadVersion } from '../repository.ts';
import { recall } from '../storyMemory.ts';

/**
 * Stage 1 of 3. Turns the path the reader took into facts: where the story stands, which notes this
 * scene touches and which lore it brings up. Everything here comes from what the server recorded,
 * never from what a model says it remembers.
 */
export async function understand(
  db: Database,
  { chatId, path, said }: { chatId: string; path: MessageDto[]; said: string },
) {
  const version = await loadVersion(db, chatId);
  const presentations = await getPresentations(
    db,
    path.map((message) => message.id),
  );
  const history = toHistory(path, presentations);
  const { pinned, notes } = await loadMemories(db, chatId, path);
  return {
    version,
    said,
    history,
    /** The reader's own memo, sent with every reply. */
    memo: pinned.map((memory) => memory.content),
    recalled: recall(notes, [...history.slice(-2).map((message) => message.content), said]),
    lore: findLore(version.config, history, said),
    ...findPosition(version, presentations, said),
  };
}
export type StoryNow = Awaited<ReturnType<typeof understand>>;
type Version = Awaited<ReturnType<typeof loadVersion>>;
type Presentations = Awaited<ReturnType<typeof getPresentations>>;

/** Earlier messages as the model reads them. When a reply is redone, the path ends with the reader's message, which is sent on its own. */
function toHistory(path: MessageDto[], presentations: Presentations): ModelMessage[] {
  const earlier = path.at(-1)?.role === 'user' ? path.slice(0, -1) : path;
  return earlier.map((message) => {
    // Status windows are stored apart from the text. The model gets its own back, or it forgets the time and stops writing them.
    const statuses =
      presentations
        .find((item) => item.messageId === message.id)
        ?.statuses.map((status) => `\`\`\`status\n${status}\n\`\`\``) ?? [];
    return { role: message.role, content: [message.content, ...statuses].join('\n\n') };
  });
}

/** The author's lore for this scene: entries that are always on, and those whose keywords just came up. */
export function findLore(
  { lorebook = [] }: Partial<PrivateWorkConfig>,
  history: ModelMessage[],
  said: string,
) {
  const recent = [...history.slice(-6).map((message) => message.content), said];
  return {
    always: selectLorebook(lorebook, [], loreBudget, true).map((entry) => entry.content),
    triggered: selectLorebook(lorebook, recent, loreBudget).map((entry) => entry.content),
  };
}
export type Lore = ReturnType<typeof findLore>;

/** Folds every recorded step on this path into the current episode, the choices made and the stats. */
function findPosition({ config, snapshot }: Version, presentations: Presentations, said: string) {
  const episodes = snapshot.episodes ?? [],
    stats = snapshot.stats ?? [],
    endings = config.endings ?? [];
  const steps = episodes.length || stats.length ? toStorySteps(presentations) : [];
  let state = storyState(episodes, steps, stats);
  // A decision point is answered by sending one option's label as the message (regeneration keeps it).
  const fork = state.awaiting;
  const option = fork?.choice?.options.find((item) => item.label.trim() === said.trim());
  const choice = fork && option ? { episodeId: fork.id, optionId: option.id } : null;
  if (choice) state = storyState(episodes, [...steps, { choice }], stats);
  return {
    episodes,
    stats,
    endings,
    steps,
    state,
    choice,
    /** The label of the option the reader just took. */
    chosen: option?.label ?? null,
    /** With ending rules, or a single ending after the last episode, the server decides the ending; model markers are ignored. */
    serverPicksEnding:
      endings.some((ending) => ending.rule) || (episodes.length > 0 && endings.length === 1),
  };
}

/** The counts after a reply that records this step, whether it finishes the story, and the ending the server then shows. */
export function outcomeOf(story: StoryNow, step: StoryStep) {
  const { episodes, stats, endings, steps, state, choice, serverPicksEnding } = story;
  const after = storyState(episodes, [...steps, { ...step, choice }], stats);
  const finished = after.finished && !state.finished;
  return {
    finished,
    stats: after.stats,
    ending: finished && serverPicksEnding ? pickEnding(endings, after) : null,
  };
}
