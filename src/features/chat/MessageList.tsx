import { t } from '../../shared/language';
import { isAiGenerated } from './aiDisclosure';
import { parseStoryLine } from '../media/storyLine';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../ui';
import { RotateCcw, Pencil, Split, Trash2 } from 'lucide-react';
import type { ReaderMessage as MessageDto } from '../discover/readerApi';
import { getMessageBranch, getSiblingMessages, latestLeaf } from './messageTree';
import type { StreamPreview } from './useChatSession';
import { ChatImage } from './ChatImage';
import { followsLatest, literalPattern } from './reading';
import { safeArt, storyArt } from '../media/storyArt';
import { StoryImage } from '../media/StoryImage';
import { StatusPanel } from './StatusPanel';
import { EpisodeComplete, StoryEffects, lastFork } from './EpisodeProgress';
import { EndingCard } from './EndingCard';
import type { Episode, StoryStat } from '../../shared/episodes';
export function MessageList({
  messages,
  activeId,
  preview,
  busy,
  actionsDisabled = false,
  regenerateDisabledReason = null,
  onAction,
  onSelect,
  search = '',
  searchId = null,
  characters = [],
  episodes = [],
  stats = [],
  workId = '',
  workTitle,
  after,
  coverUrl = null,
  artUrl,
}: {
  coverUrl?: string | null;
  /** The wide picture of the story: it opens the first scene and closes every episode. */
  artUrl?: string;
  workId?: string;
  workTitle?: string;
  after?: ReactNode;
  episodes?: Episode[];
  stats?: StoryStat[];
  messages: MessageDto[];
  activeId: string | null;
  preview: StreamPreview;
  busy: boolean;
  actionsDisabled?: boolean;
  regenerateDisabledReason?: string | null;
  onAction: (kind: 'edit' | 'delete' | 'regenerate' | 'branch', message: MessageDto) => void;
  onSelect: (id: string) => void;
  search?: string;
  searchId?: string | null;
  characters?: Array<{ name: string; imageUrl: string | null }>;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const top = useRef(0);
  const [below, setBelow] = useState(false);
  const branch = getMessageBranch(messages, activeId);
  function scrollToLatest() {
    viewport.current?.scrollTo({ top: viewport.current.scrollHeight, behavior: 'instant' });
    follow.current = true;
    setBelow(false);
  }
  // A chat that has only its opening scene starts at the top, so it is read from the beginning.
  const opening = branch.length < 2 && !busy && !preview.text;
  // A saved ending is read from its title, not from the buttons under it.
  const endingId = !busy && !preview.text && branch.at(-1)?.ending ? activeId : null;
  useEffect(() => {
    if (opening || endingId) return;
    if (follow.current) scrollToLatest();
    else setBelow(true);
  }, [activeId, preview.text, preview.images.length, !!preview.ending]);
  useEffect(() => {
    const el = viewport.current,
      card = endingId && Array.from(el?.querySelectorAll('.chat-ending') ?? []).at(-1);
    if (!el || !card) return;
    if (!follow.current) {
      setBelow(true);
      return;
    }
    el.scrollTop += card.getBoundingClientRect().top - el.getBoundingClientRect().top - 64;
    follow.current = false;
    setBelow(false);
  }, [endingId]);
  useEffect(() => {
    if (busy) scrollToLatest();
  }, [busy]);
  // Suggestions and longer drafts make the composer taller; the last line stays in view when that shrinks this list.
  useEffect(() => {
    const el = viewport.current;
    if (opening || !el) return;
    const observer = new ResizeObserver(() => {
      if (follow.current) scrollToLatest();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [opening]);
  useEffect(() => {
    if (searchId) {
      const element = Array.from(
        viewport.current?.querySelectorAll<HTMLElement>('[data-message-id]') ?? [],
      ).find((item) => item.dataset.messageId === searchId);
      element?.scrollIntoView({ block: 'nearest' });
      follow.current = false;
    }
  }, [searchId, search]);
  return (
    <div className="chat-scroll-wrap">
      <div
        className="chat-messages"
        ref={viewport}
        tabIndex={0}
        aria-label={t('대화 내용')}
        onScroll={() => {
          const el = viewport.current;
          if (!el) return;
          const fromBottom = el.scrollHeight - el.clientHeight - el.scrollTop;
          follow.current = followsLatest(follow.current, {
            top: el.scrollTop,
            previousTop: top.current,
            fromBottom,
          });
          top.current = el.scrollTop;
          if (fromBottom < 90) setBelow(false);
        }}
      >
        {artUrl && <SceneArt url={artUrl} title={episodes[0]?.title} />}
        {!branch.length && !busy && (
          <div className="reader-state">{t('첫 메시지를 보내 이야기를 시작하세요.')}</div>
        )}
        {branch.map((message, position) => {
          const siblings = getSiblingMessages(messages, message),
            fork = message.ending ? lastFork(branch.slice(0, position + 1)) : null,
            go = (step: number) =>
              onSelect(
                latestLeaf(
                  messages,
                  siblings[siblings.findIndex((item) => item.id === message.id) + step].id,
                ),
              );
          return (
            <article
              className={`chat-message chat-message--${message.role}${message.id === searchId ? ' chat-message--found' : ''}`}
              data-message-id={message.id}
              data-ai-generated={isAiGenerated(message) || undefined}
              key={message.id}
            >
              {message.role === 'user' && <div className="chat-speaker">{t('나')}</div>}
              <div className="chat-message-content">
                <Narrative content={message.content} search={search} characters={characters} />
              </div>
              {message.images?.map((image, index) => (
                <ChatImage key={index} {...image} />
              ))}
              <div className="chat-message-tools">
                {message.id === activeId &&
                  (message.role === 'user' ||
                    messages.some(
                      (item) => item.id === message.parentMessageId && item.role === 'user',
                    )) && (
                    <Button
                      variant="ghost"
                      icon
                      size="sm"
                      aria-label={t('재생성')}
                      title={regenerateDisabledReason ?? t('다시 생성')}
                      disabled={busy || actionsDisabled || !!regenerateDisabledReason}
                      aria-describedby={
                        regenerateDisabledReason ? 'chat-generation-status' : undefined
                      }
                      onClick={() => onAction('regenerate', message)}
                    >
                      <RotateCcw size={15} />
                    </Button>
                  )}
                {message.role === 'user' && (
                  <Button
                    variant="ghost"
                    icon
                    size="sm"
                    aria-label={t('수정')}
                    title={t('수정')}
                    disabled={busy || actionsDisabled}
                    onClick={(event) => {
                      event.currentTarget.focus();
                      onAction('edit', message);
                    }}
                  >
                    <Pencil size={15} />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  icon
                  size="sm"
                  aria-label={t('여기서 분기')}
                  title={t('여기서 새 대화로 분기')}
                  disabled={busy || actionsDisabled}
                  onClick={() => onAction('branch', message)}
                >
                  <Split size={15} style={{ transform: 'rotate(90deg)' }} />
                </Button>
                <Button
                  variant="ghost"
                  icon
                  size="sm"
                  className="chat-tool-danger"
                  aria-label={t('삭제')}
                  title={t('삭제')}
                  disabled={busy || actionsDisabled}
                  onClick={(event) => {
                    event.currentTarget.focus();
                    onAction('delete', message);
                  }}
                >
                  <Trash2 size={15} />
                </Button>
              </div>
              {message.status && (
                <StatusPanel text={message.status} open={message.id === activeId} />
              )}
              <StoryEffects story={message.story} stats={stats} episodes={episodes} />
              {message.episode && (
                <EpisodeComplete
                  episodes={episodes}
                  episodeId={message.episode.id}
                  artUrl={artUrl}
                />
              )}
              {message.ending && (
                <EndingCard
                  workId={workId}
                  workTitle={workTitle}
                  artUrl={safeArt(coverUrl) ? coverUrl : null}
                  title={message.ending.title}
                  text={message.ending.text}
                  onReturn={fork && !busy && !actionsDisabled ? () => onSelect(fork) : undefined}
                />
              )}
              {siblings.length > 1 && (
                <div className="chat-branches" aria-label={t('응답 분기')}>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy || actionsDisabled || siblings[0].id === message.id}
                    onClick={() => go(-1)}
                  >
                    {t('이전')}
                  </Button>
                  <span>
                    {siblings.findIndex((item) => item.id === message.id) + 1} / {siblings.length}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy || actionsDisabled || siblings.at(-1)?.id === message.id}
                    onClick={() => go(1)}
                  >
                    {t('다음')}
                  </Button>
                </div>
              )}
            </article>
          );
        })}
        {!busy && !preview.text && after}
        {(busy || preview.text) && (
          <article className="chat-message chat-message--assistant" data-ai-generated="true">
            <Speaker
              coverUrl={coverUrl}
              label={busy ? t('이야기를 쓰는 중') : t('미확정 응답')}
              typing={busy && !preview.text}
            />
            <Narrative content={preview.text} characters={characters} />
          </article>
        )}
        {preview.images.map((item, index) => (
          <ChatImage key={`${item.url}-${index}`} {...item} />
        ))}
        {preview.status && <StatusPanel text={preview.status} open />}
        <StoryEffects story={preview.story} stats={stats} episodes={episodes} />
        {preview.episode && (
          <EpisodeComplete episodes={episodes} episodeId={preview.episode.id} artUrl={artUrl} />
        )}
        {preview.ending && (
          <EndingCard
            live
            workId={workId}
            title={preview.ending.title}
            artUrl={safeArt(coverUrl) ? coverUrl : null}
          />
        )}
      </div>
      {below && !search && (
        <Button className="chat-latest" variant="secondary" size="sm" onClick={scrollToLatest}>
          {t('새 응답 ↓')}
        </Button>
      )}
    </div>
  );
}
/** The story's picture above its first line, like the opening page of a chapter. */
function SceneArt({ url, title }: { url: string; title?: string }) {
  return (
    <figure className="chat-scene">
      <img {...storyArt(url, 740)} alt="" decoding="async" />
      {title && (
        <figcaption>
          <span>{t('{value}화', { value: 1 })}</span>
          {title}
        </figcaption>
      )}
    </figure>
  );
}
export function Highlight({ text, query }: { text: string; query: string }) {
  const pattern = literalPattern(query);
  if (!pattern) return <>{text}</>;
  const parts = [];
  let start = 0;
  for (const match of text.matchAll(new RegExp(pattern.source, 'giu'))) {
    const index = match.index;
    parts.push(text.slice(start, index), <mark key={index}>{match[0]}</mark>);
    start = index + match[0].length;
  }
  parts.push(text.slice(start));
  return <>{parts}</>;
}
export function Narrative({
  content,
  search = '',
  characters = [],
}: {
  content: string;
  search?: string;
  characters?: Array<{ name: string; imageUrl: string | null }>;
}) {
  const render = (text: string) => <Highlight text={text} query={search} />;
  // Lines of narration between two speakers stand on one panel, so they stay readable over the picture.
  const passages: Array<{ speaker?: string; lines: string[] }> = [];
  for (const line of content.split('\n')) {
    const parsed = parseStoryLine(line),
      last = passages.at(-1);
    if (parsed.kind === 'dialogue')
      passages.push({ speaker: parsed.speaker, lines: [parsed.text] });
    else if (last && last.speaker === undefined) last.lines.push(line);
    else if (line.trim()) passages.push({ lines: [line] });
  }
  return (
    <div className="chat-narrative">
      {passages.map(({ speaker, lines }, index) => {
        if (speaker === undefined) {
          while (!lines.at(-1)!.trim()) lines.pop();
          return (
            <div className="chat-prose" key={index}>
              {lines.map((line, position) => {
                if (!line.trim()) return <div className="chat-blank" key={position} />;
                const parsed = parseStoryLine(line);
                return (
                  <p key={position}>
                    {parsed.kind === 'narration' ? (
                      <em>{render(parsed.text)}</em>
                    ) : (
                      render(parsed.text || '\u00a0')
                    )}
                  </p>
                );
              })}
            </div>
          );
        }
        const portraits = characters.filter((item) => item.name === speaker);
        return (
          <div className="chat-dialogue" key={index}>
            <div className="chat-character-heading">
              {portraits.length === 1 && portraits[0].imageUrl && (
                <StoryImage
                  className="chat-character-portrait"
                  url={portraits[0].imageUrl}
                  alt=""
                  zoomable={false}
                />
              )}
              <strong className="chat-character">{render(speaker)}</strong>
            </div>
            <p>{render(lines[0])}</p>
          </div>
        );
      })}
    </div>
  );
}
function Speaker({
  coverUrl,
  label,
  typing = false,
}: {
  coverUrl: string | null;
  label: string;
  typing?: boolean;
}) {
  return (
    <div className="chat-speaker chat-speaker--story">
      {safeArt(coverUrl) ? (
        <img className="chat-speaker-avatar" {...storyArt(coverUrl!, 40)} alt="" loading="lazy" />
      ) : (
        <span className="chat-speaker-avatar" aria-hidden="true" />
      )}
      <span>{label}</span>
      {typing && (
        <span className="chat-typing" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
    </div>
  );
}
