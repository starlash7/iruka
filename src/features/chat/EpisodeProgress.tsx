import { t } from '../../shared/language';
import { GitBranch, ChevronRight } from 'lucide-react';
import { storyArt } from '../media/storyArt';
import type { Episode, StoryStat, StoryStep } from '../../shared/episodes';
import { storyState } from '../../shared/episodes';
import type { ReaderMessage } from '../discover/readerApi';

type State = ReturnType<typeof storyState>;
/** Story steps recorded on the selected branch, plus the in-flight preview. */
export function branchStory(
  episodes: readonly Episode[],
  stats: readonly StoryStat[],
  branch: readonly ReaderMessage[],
  preview?: { episode?: { id: string } | null; story?: StoryStep | null },
): State {
  const steps: StoryStep[] = branch.map((m) => ({
    episodes: m.episode ? [m.episode.id] : [],
    choice: m.story?.choice ?? null,
    stats: m.story?.stats,
  }));
  if (preview?.episode || preview?.story)
    steps.push({
      episodes: preview.episode ? [preview.episode.id] : [],
      choice: preview.story?.choice ?? null,
      stats: preview.story?.stats,
    });
  return storyState(episodes, steps, stats);
}
/** The scene a reader goes back to before their last decision; null when this path had none. The reply that opened a route follows the reader's pick. */
export function lastFork(branch: readonly ReaderMessage[]): string | null {
  const at = branch.map((message) => !!message.story?.choice).lastIndexOf(true);
  return at < 2 ? null : branch[at - 2].id;
}
/** Options this conversation has already followed from one decision, on any path. */
export function readOptions(messages: readonly ReaderMessage[], episodeId?: string): string[] {
  return messages.flatMap(({ story }) =>
    story?.choice && story.choice.episodeId === episodeId ? [story.choice.optionId] : [],
  );
}
/** One quiet line under the title: where the story is. The goal and stats open on tap. */
export function EpisodeProgress({
  episodes,
  stats,
  state,
}: {
  episodes: readonly Episode[];
  stats: readonly StoryStat[];
  state: State;
}) {
  if (!episodes.length && !stats.length) return null;
  const number = state.finished ? state.total : Math.min(state.index + 1, state.total),
    goal = !state.awaiting && !state.finished && state.current?.goal;
  const line = !episodes.length ? (
    <span>{t('진행 상황')}</span>
  ) : (
    <>
      <b>{state.finished ? t('완결') : t('{number}화', { number })}</b>
      <span>
        {state.finished ? t('이야기를 끝까지 마쳤어요') : (state.awaiting ?? state.current)?.title}
      </span>
      <small>
        {number}/{state.total}
      </small>
    </>
  );
  if (!goal && !stats.length) return <p className="chat-progress-line">{line}</p>;
  return (
    <details
      className="chat-progress"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
    >
      <summary className="chat-progress-line">{line}</summary>
      <div className="chat-progress-panel">
        {goal && (
          <p>
            {t('이번 화 목표')}
            <strong>{goal}</strong>
          </p>
        )}
        {!!stats.length && (
          <ul className="chat-story-stats">
            {stats.map((stat) => {
              const value = state.stats[stat.id] ?? stat.initial;
              const span = Math.max(1, stat.max - stat.min);
              return (
                <li key={stat.id}>
                  <span>{stat.label}</span>
                  <b>{value}</b>
                  <i aria-hidden="true">
                    <em style={{ width: `${((value - stat.min) / span) * 100}%` }} />
                  </i>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </details>
  );
}
/** Decision point, shown in the story right after the episode that opened it. Picking sends the option's label. */
export function ChoiceCards({
  state,
  read = [],
  disabled,
  onPick,
}: {
  state: State;
  read?: readonly string[];
  disabled: boolean;
  onPick: (label: string) => void;
}) {
  const choice = state.awaiting?.choice;
  if (!choice) return null;
  return (
    <section className="chat-choice" aria-label={t('갈림길 선택')}>
      <p className="chat-choice-kicker">
        <GitBranch size={14} aria-hidden="true" />
        {t('갈림길')}
      </p>
      <h2>{choice.prompt || t('어떻게 할까요?')}</h2>
      <div>
        {choice.options.map((option) => (
          <button
            type="button"
            key={option.id}
            disabled={disabled}
            onClick={() => onPick(option.label)}
          >
            <span>
              {option.label}
              {read.includes(option.id) && <em>{t('읽은 길')}</em>}
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        ))}
      </div>
      <small>{t('직접 다른 행동을 써도 되지만, 이야기는 선택해야 다음 화로 넘어가요.')}</small>
    </section>
  );
}
/** Shown on the message that completed an episode, with what comes next. */
export function EpisodeComplete({
  episodes,
  episodeId,
  artUrl,
}: {
  episodes: readonly Episode[];
  episodeId: string;
  artUrl?: string;
}) {
  const index = episodes.findIndex((item) => item.id === episodeId);
  if (index < 0) return null;
  const episode = episodes[index],
    next = episode.choice?.options.length ? null : episode.final ? null : episodes[index + 1];
  return (
    <section className={`chat-episode-complete${artUrl ? ' has-art' : ''}`}>
      {artUrl && <img {...storyArt(artUrl, 740)} alt="" decoding="async" />}
      <span>{t('{value}화 완료', { value: index + 1 })}</span>
      <h2>{episode.title}</h2>
      {!episode.choice?.options.length && (
        <p>
          {next
            ? t('다음 이야기 · {value}화 {title}', { value: index + 2, title: next.title })
            : t('마지막 회차까지 마쳤어요.')}
        </p>
      )}
    </section>
  );
}
/** Stat changes and the decision recorded on one assistant message. */
export function StoryEffects({
  story,
  stats,
  episodes,
}: {
  story?: StoryStep | null;
  stats: readonly StoryStat[];
  episodes: readonly Episode[];
}) {
  if (!story) return null;
  const option = story.choice
    ? episodes
        .find((e) => e.id === story.choice!.episodeId)
        ?.choice?.options.find((o) => o.id === story.choice!.optionId)
    : null;
  const changes = Object.entries(story.stats ?? {}).filter(([, delta]) => delta);
  if (!option && !changes.length) return null;
  return (
    <div className="chat-story-effects">
      {option && (
        <span className="is-choice">
          <GitBranch size={12} aria-hidden="true" />
          {t('선택 · {label}', { label: option.label })}
        </span>
      )}
      {changes.map(([id, delta]) => (
        <span key={id} className={delta > 0 ? 'is-up' : 'is-down'}>
          {stats.find((s) => s.id === id)?.label ?? id} {delta > 0 ? `+${delta}` : delta}
        </span>
      ))}
    </div>
  );
}
