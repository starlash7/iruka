import { pickEnding, type StoryStep } from '../../../src/shared/episodes.ts';
import { maxEpisodeReplies, type EpisodeTurn } from './replyDirection.ts';
import { assemblePrompt, type PromptInput } from './sceneBrief.ts';
import { outcomeOf, type StoryNow } from './understand.ts';

/**
 * Stage 2 of 3. Gives this one reply its job, such as opening an episode, moving it on or leading
 * into an ending, and packs everything the model needs for it into one request.
 */
export function direct(
  story: StoryNow,
  setting: Pick<PromptInput, 'openingId' | 'persona' | 'assets' | 'maxTokens' | 'style'>,
) {
  const episode = planEpisode(story);
  const { messages } = assemblePrompt({
    ...story.version,
    ...setting,
    episode,
    story: describeStory(story),
    memories: story.memo,
    recalled: story.recalled,
    lore: story.lore,
    history: story.history,
    content: story.said,
  });
  return { episode, messages };
}

/** What this reply is to its episode: the first, one on the way, or the last. Null at a fork, after the end, and in open-ended chats. */
function planEpisode(story: StoryNow): EpisodeTurn | null {
  const { version, state, steps, choice } = story;
  const active = state.awaiting ? null : state.current;
  if (!active) return null;
  // Replies since the story last advanced, so a stalled episode is wrapped up instead of looping.
  const advances = (step: StoryStep) => !!step.episodes?.length || !!step.choice;
  let turns = 0;
  while (turns < steps.length && !advances(steps[steps.length - 1 - turns])) turns++;
  // The reply that answered a fork already belongs to this route.
  const here = choice ? 0 : turns + (steps.at(-1 - turns)?.choice ? 1 : 0);
  const guide = version.config.episodeGuides?.find((item) => item.episodeId === active.id);
  return {
    id: active.id,
    number: state.index + 1,
    total: state.total,
    title: active.title,
    goal: active.goal,
    direction: guide?.direction ?? '',
    asked: here ? findQuestions(story.history, here) : null,
    opens: !!choice || (!turns && !steps.at(-1)?.choice),
    left: choice ? maxEpisodeReplies : Math.max(0, maxEpisodeReplies - 1 - turns),
    decision: active.choice?.options.length
      ? {
          prompt: active.choice.prompt,
          options: active.choice.options.map((option) => option.label),
        }
      : null,
    finale: planFinale(story, active.id),
  };
}

/** What the characters have asked in the last `replies` replies, newest last. Told only not to repeat themselves, models let a character
 * wait and ask the same thing again whenever the reader's message does not answer it. */
function findQuestions(history: StoryNow['history'], replies: number): string[] {
  const written = history.filter((message) => message.role === 'assistant').slice(-replies),
    found = written.flatMap(({ content }) =>
      (content.match(/[^.!?…\n*@"“”]+\?/g) ?? []).map((line) => line.trim()),
    );
  // Shorter ones, such as "Huh?", are a manner of speaking.
  return [...new Set(found.filter((line) => line.length >= 8 && line.length <= 160))].slice(-6);
}

/** The ending that closing this episode would bring as things stand, and those that one more point would turn it into. */
function planFinale(story: StoryNow, episodeId: string): EpisodeTurn['finale'] {
  const close = outcomeOf(story, { episodes: [episodeId] });
  if (!close.finished) return null;
  const raised = story.stats.flatMap(({ id: stat }) => {
    const next = outcomeOf(story, { episodes: [episodeId], stats: { [stat]: 1 } }).ending;
    return next && next.id !== close.ending?.id ? [{ stat, ending: next.id }] : [];
  });
  return { ending: close.ending?.id ?? null, raised };
}

/** The server's own record of the way here. It stays when the messages themselves no longer fit. */
function describeStory(story: StoryNow): Record<string, unknown> | undefined {
  const { episodes, stats, endings, state, chosen, serverPicksEnding } = story;
  if (!episodes.length && !stats.length) return undefined;
  const soFar = state.completed.flatMap((done) => {
    const past = episodes.find((episode) => episode.id === done);
    if (!past) return [];
    const picked = past.choice?.options.find((option) =>
      state.choices.some((item) => item.episodeId === done && item.optionId === option.id),
    );
    return [{ episode: past.title, ...(picked ? { readerChose: picked.label } : {}) }];
  });
  const fork = state.awaiting?.choice;
  const reached = state.finished && serverPicksEnding ? pickEnding(endings, state) : null;
  return {
    stats: stats.map(({ id, label, min, max }) => ({
      id,
      label,
      value: state.stats[id],
      min,
      max,
      marker: `{{stat:${id}+1}} / {{stat:${id}-1}}`,
    })),
    ...(soFar.length ? { soFar } : {}),
    ...(chosen !== null ? { readerChose: chosen } : {}),
    ...(fork
      ? {
          decisionPending: {
            prompt: fork.prompt,
            options: fork.options.map((option) => option.label),
            rule: 'Do not advance the plot; keep the scene at this decision.',
          },
        }
      : {}),
    ...(state.finished ? { finished: true } : {}),
    // The card is not a message, so a reader who keeps talking after it needs the model to know what it said.
    ...(reached ? { ending: { title: reached.title, text: reached.text } } : {}),
  };
}
