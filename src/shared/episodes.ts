/** Story structure (회차): the author fixes episodes, goals, decision points, stats and ending rules;
 * readers talk freely inside an episode. Progress is folded from what happened on one message path. */
export interface ChoiceOption {
  id: string;
  label: string;
  /** Episode to jump to; omitted means the next episode in order. */ next?: string | null;
}
export interface Episode {
  id: string;
  title: string;
  goal: string;
  /** Decision point shown when this episode's goal is reached. */ choice?: {
    prompt: string;
    options: ChoiceOption[];
  };
  /** Completing a final episode ends the story (ending rules are evaluated). */ final?: boolean;
}
export interface StoryStat {
  id: string;
  label: string;
  initial: number;
  min: number;
  max: number;
}
export interface EndingRule {
  choices?: string[];
  stats?: Array<{ id: string; min?: number; max?: number }>;
}
/** What one assistant message recorded. */
export interface StoryStep {
  episodes?: string[];
  choice?: { episodeId: string; optionId: string } | null;
  stats?: Record<string, number>;
}

export function clampStat(stat: StoryStat, value: number) {
  return Math.min(stat.max, Math.max(stat.min, value));
}
/** Folds recorded steps (in path order) into the reader's current position. */
export function storyState(
  episodes: readonly Episode[],
  steps: readonly StoryStep[],
  stats: readonly StoryStat[] = [],
) {
  const values: Record<string, number> = Object.fromEntries(
    stats.map((stat) => [stat.id, clampStat(stat, stat.initial)]),
  );
  const completed: string[] = [],
    choices: Array<{ episodeId: string; optionId: string }> = [];
  let current: Episode | null = episodes[0] ?? null,
    awaiting: Episode | null = null,
    finished = false;
  const after = (episode: Episode, next?: string | null) => {
    if (next) {
      const target = episodes.find((item) => item.id === next);
      if (target) return target;
    }
    if (episode.final) return null;
    return episodes[episodes.findIndex((item) => item.id === episode.id) + 1] ?? null;
  };
  for (const step of steps) {
    for (const [id, delta] of Object.entries(step.stats ?? {})) {
      const stat = stats.find((item) => item.id === id);
      if (stat && Number.isFinite(delta))
        values[id] = clampStat(stat, (values[id] ?? stat.initial) + delta);
    }
    if (step.choice && awaiting && step.choice.episodeId === awaiting.id) {
      const option = awaiting.choice?.options.find((item) => item.id === step.choice!.optionId);
      if (option) {
        choices.push({ ...step.choice });
        current = after(awaiting, option.next);
        awaiting = null;
        if (!current) finished = true;
      }
    }
    for (const id of step.episodes ?? []) {
      if (!current || awaiting || id !== current.id) continue;
      completed.push(id);
      if (current.choice?.options.length) {
        awaiting = current;
      } else {
        current = after(current);
        if (!current) finished = true;
      }
    }
  }
  const index = current ? episodes.findIndex((item) => item.id === current!.id) : episodes.length;
  return {
    current,
    awaiting,
    finished: episodes.length > 0 && finished,
    completed,
    choices,
    stats: values,
    index,
    total: episodes.length,
  };
}
/** First ending whose rule matches; rule-less endings are fallbacks after every ruled one. */
export function pickEnding<T extends { id: string; rule?: EndingRule }>(
  endings: readonly T[],
  state: { choices: Array<{ optionId: string }>; stats: Record<string, number> },
): T | null {
  const matches = (rule: EndingRule) =>
    (rule.choices ?? []).every((id) => state.choices.some((item) => item.optionId === id)) &&
    (rule.stats ?? []).every((cond) => {
      const value = state.stats[cond.id] ?? 0;
      return (
        (cond.min === undefined || value >= cond.min) &&
        (cond.max === undefined || value <= cond.max)
      );
    });
  return (
    endings.find((item) => item.rule && matches(item.rule)) ??
    endings.find((item) => !item.rule) ??
    null
  );
}
/** Back-compat helper used by simple linear progress views. */
export function episodeProgress(episodes: readonly Episode[], completedIds: readonly string[]) {
  const state = storyState(episodes, [{ episodes: [...completedIds] }]);
  return {
    index: state.index,
    total: state.total,
    current: state.current,
    finished: state.finished,
  };
}
