import { t } from '../../shared/language';
import { modelChoices } from './modelChoices';
import { pickModel, readChatModel, saveChatModel } from './chatModel';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Button, Select } from '../../ui';
import { Search, Sliders, X } from '../../ui/icons';
import { useReplySuggestions, ReplyIdea, SuggestionChips, AssistButtons } from './ComposerAssist';
import type { RoutePageProps } from '../../routes/paths';
import type { MessageDto } from '../../shared/contracts';
import type { ChatView } from '../discover/readerApi';
import { ReaderLayout } from '../discover/ReaderLayout';
import { useReader } from '../discover/ReaderProvider';
import { useResource } from '../discover/useResource';
import { ResourceState } from '../discover/ResourceState';
import { safeArt, storyArt } from '../media/storyArt';
import { storyMusic } from '../media/storyMusic';
import { MusicButton } from '../media/MusicButton';
import { useChatSession } from './useChatSession';
import { MessageList } from './MessageList';
import { EpisodeProgress, ChoiceCards, branchStory, readOptions } from './EpisodeProgress';
import { MemoPanel, MessageDialog } from './ChatPanels';
import { MemoryPanel } from './MemoryPanel';
import { MessageSearch } from './MessageSearch';
import { ReadingSettings } from './ReadingSettings';
import { defaultReading, readReading, findMessages } from './reading';
import { getMessageBranch } from './messageTree';
import { ReaderSession } from '../discover/ReaderSession';
import { SignInNotice } from '../discover/SignInNotice';
import { StoryImage } from '../media/StoryImage';
import { ListenButton } from '../media/ListenButton';
import { currentSpeaker } from './currentSpeaker';
import './chat.css';
import './voices.css';
/** As tall as its text. scrollHeight ignores the placeholder, so an empty box is measured with its hint written in it. */
function fitText(el: HTMLTextAreaElement) {
  const empty = !el.value;
  el.style.height = 'auto';
  if (empty) el.value = el.placeholder;
  const height = el.scrollHeight;
  if (empty) el.value = '';
  el.style.height = `${height}px`;
}
export default function ChatPage(props: RoutePageProps) {
  return (
    <ReaderSession enabled={props.authEnabled}>
      {(session) =>
        session.identity || session.guest ? (
          <ChatRoom
            key={`${session.identity ?? 'guest'}:${props.params.chatId}`}
            {...props}
            trialLogin={session.guest ? session.login : undefined}
          />
        ) : (
          <ReaderLayout active="chats" chat>
            <div className="reader-content">
              <h1>{t('대화')}</h1>
              <SignInNotice {...session} />
            </div>
          </ReaderLayout>
        )
      }
    </ReaderSession>
  );
}
/** `trialLogin` is set while reading without a login. */
export function ChatRoom({ params, trialLogin }: RoutePageProps & { trialLogin?: () => void }) {
  const { api, href, navigate } = useReader();
  const session = useChatSession(api, params.chatId);
  const models = useResource(() => api.getModels(), [api]);
  const counted = useResource(() => api.getBalance(), [api]);
  // After each reply the pearls are counted again. Until the new number comes the last one stands, so the next line can be sent at once.
  const lastCount = useRef(counted.data);
  if (counted.data) lastCount.current = counted.data;
  const balance =
    counted.loading && lastCount.current
      ? { ...counted, data: lastCount.current, loading: false }
      : counted;
  const [model, setModel] = useState(() => {
    try {
      return readChatModel(window.localStorage, params.chatId);
    } catch {
      return '';
    }
  });
  const [draft, setDraft] = useState('');
  const [panel, setPanel] = useState(false);
  useEffect(() => {
    if (!panel) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPanel(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [panel]);
  const [action, setAction] = useState<{ kind: 'edit' | 'delete'; message: MessageDto } | null>(
    null,
  );
  const composer = useRef<HTMLTextAreaElement>(null);
  const [mutationError, setMutationError] = useState<Error | null>(null);
  const [reading, setReading] = useState(() => {
    try {
      return readReading(window.localStorage);
    } catch {
      return { ...defaultReading };
    }
  });
  const [searchOpen, setSearchOpen] = useState(false),
    [query, setQuery] = useState(''),
    [hit, setHit] = useState(0);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const hits = session.view
    ? findMessages(
        getMessageBranch(session.view.messages, session.view.chat.activeMessageId),
        query,
      )
    : [];
  const hitIndex = hits.length ? hit % hits.length : 0;
  function closeSearch() {
    setSearchOpen(false);
    setQuery('');
    setHit(0);
    settingsButton.current?.focus();
  }
  const title = session.view?.title;
  useEffect(() => {
    if (title) document.title = `${title} | Iruka`;
  }, [title]);
  const selected = pickModel(models.data, model);
  const story = session.view
    ? branchStory(
        session.view.episodes ?? [],
        session.view.stats ?? [],
        getMessageBranch(session.view.messages, session.view.chat.activeMessageId),
        session.preview,
      )
    : null;
  const suggestions = useReplySuggestions(
    api,
    params.chatId,
    selected?.available ? selected.id : null,
    session.view?.chat.activeMessageId ?? null,
  );
  const lastIsAssistant =
    session.view?.messages.find((item) => item.id === session.view?.chat.activeMessageId)?.role ===
    'assistant';
  function insertNarration() {
    const el = composer.current;
    const start = el?.selectionStart ?? draft.length,
      end = el?.selectionEnd ?? draft.length;
    const picked = draft.slice(start, end);
    const next = `${draft.slice(0, start)}*${picked}*${draft.slice(end)}`;
    setDraft(next);
    requestAnimationFrame(() => {
      el?.focus();
      const caret = start + 1 + picked.length;
      el?.setSelectionRange(caret, caret);
    });
  }
  const insufficient =
    selected?.credits !== null &&
    selected?.credits !== undefined &&
    balance.data !== null &&
    balance.data.available < selected.credits;
  const pendingId = session.view?.pendingTurn?.id;
  const generationDisabledReason = session.busy
    ? t('요청을 처리하고 있어요.')
    : pendingId
      ? t('이전 응답을 처리하고 있어요. 상태를 자동으로 확인하고 있어요.')
      : session.locked
        ? t('이전 응답을 먼저 확인해 주세요.')
        : models.loading
          ? t('모델을 확인하고 있어요.')
          : models.error
            ? t('모델을 불러오지 못했어요.')
            : !selected?.available
              ? t('지금 사용할 수 있는 모델이 없어요.')
              : balance.loading
                ? t('펄을 확인하고 있어요.')
                : balance.error
                  ? t('펄을 불러오지 못했어요.')
                  : insufficient
                    ? trialLogin
                      ? t('체험이 끝났어요. 로그인하면 이 대화를 이어 갈 수 있어요.')
                      : t('펄이 부족해요.')
                    : null;
  const disabled = !!generationDisabledReason;
  const previousPending = useRef(pendingId);
  useEffect(() => {
    if (previousPending.current && !pendingId) balance.reload();
    previousPending.current = pendingId;
  }, [pendingId]);
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () =>
      document.documentElement.style.setProperty(
        '--reader-viewport',
        `${viewport?.height ?? window.innerHeight}px`,
      );
    update();
    viewport?.addEventListener('resize', update);
    return () => {
      viewport?.removeEventListener('resize', update);
      document.documentElement.style.removeProperty('--reader-viewport');
    };
  }, []);
  const hint = story?.awaiting ? t('선택지를 고르거나 직접 써도 돼요') : t('이야기를 이어가세요');
  const opened = !!session.view;
  useEffect(() => {
    if (composer.current) fitText(composer.current);
  }, [draft, hint, opened]);
  // The lines also break elsewhere when the web font arrives late or the width changes.
  useEffect(() => {
    const el = composer.current;
    if (!el) return;
    let width = el.clientWidth,
      frame = 0;
    const refit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fitText(el));
    };
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        refit();
      }
    });
    observer.observe(el);
    document.fonts.addEventListener('loadingdone', refit);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', refit);
    };
  }, [opened]);
  /** Goes on from the last message. The server takes no second line after one still waiting for its answer
   * (its answer was deleted), so other words are written over that line first. */
  async function say(content: string) {
    let view = session.view!;
    const last = view.messages.find((item) => item.id === view.chat.activeMessageId);
    if (last?.role === 'user' && last.content !== content) {
      const saved = await session.mutate(
        async () => (view = await api.editMessage(params.chatId, last.id, content)),
      );
      if (!saved) return false;
    }
    return answer(view, content);
  }
  async function answer(view: ChatView, content: string) {
    const parentMessageId = view.chat.activeMessageId,
      waiting = view.messages.find((item) => item.id === parentMessageId && item.role === 'user');
    const done = await session.send({
      content: waiting?.content ?? content,
      parentMessageId,
      model: selected!.id,
    });
    balance.reload();
    return done;
  }
  async function send() {
    if (disabled || !draft.trim()) return;
    if (await say(draft)) setDraft('');
    requestAnimationFrame(() => composer.current?.focus());
  }
  function onAction(kind: 'edit' | 'delete' | 'regenerate' | 'branch', message: MessageDto) {
    if (kind === 'edit' || kind === 'delete') {
      setMutationError(null);
      setAction({ kind, message });
      return;
    }
    if (kind === 'branch') {
      if (api.branchChat)
        void session.mutate(async () => {
          const view = await api.branchChat!(params.chatId, message.id);
          navigate(`/chat/${view.chat.id}`);
          return view;
        });
      return;
    }
    const line =
      message.role === 'user'
        ? message
        : session.view?.messages.find((item) => item.id === message.parentMessageId);
    if (line?.role === 'user' && selected && !disabled)
      void session
        .send({ content: line.content, parentMessageId: line.id, model: selected.id })
        .finally(balance.reload);
  }
  const failed = (session.error || session.canRetry || session.needsRefresh) && !session.busy;
  const opening = session.view
    ? getMessageBranch(session.view.messages, session.view.chat.activeMessageId)[0]?.content
    : undefined;
  const art = [session.view?.bannerUrl, session.view?.coverUrl].find(safeArt);
  const music = storyMusic(session.view?.coverUrl);
  const speaker = session.view
    ? currentSpeaker(
        [
          ...getMessageBranch(session.view.messages, session.view.chat.activeMessageId)
            .filter((message) => message.role === 'assistant')
            .map((message) => message.content),
          session.preview.text,
        ],
        session.view.characters,
      )
    : null;
  return (
    <ReaderLayout active="chats" chat>
      <div
        className={`chat-room${art ? ' chat-room--art' : ''}${art && speaker ? ' chat-room--stage' : ''}`}
        style={
          {
            '--chat-font-size': `${reading.fontSize}px`,
            '--chat-line-height': reading.lineHeight,
          } as CSSProperties
        }
      >
        {art && (
          <div className="chat-backdrop" aria-hidden="true">
            <img {...storyArt(art)} alt="" decoding="async" />
          </div>
        )}
        {art && speaker && (
          <aside className="chat-stage" aria-hidden="true" key={speaker.imageUrl}>
            <StoryImage url={speaker.imageUrl!} alt="" zoomable={false} />
            <strong>{speaker.name}</strong>
          </aside>
        )}
        <header className="chat-header">
          {trialLogin && session.view ? (
            <a
              href={href(`/works/${session.view.chat.workId}`)}
              aria-label={t('작품으로 돌아가기')}
            >
              ←
            </a>
          ) : (
            <a href={href('/chats')} aria-label={t('내 대화 목록')}>
              ←
            </a>
          )}
          <div className="chat-heading">
            <h1>{session.view?.title ?? t('대화')}</h1>
            {session.view && (
              <EpisodeProgress
                episodes={session.view.episodes ?? []}
                stats={session.view.stats ?? []}
                state={story!}
              />
            )}
          </div>
          {opening && <ListenButton content={opening} />}
          {music && <MusicButton key={music.url} music={music} />}
          <button
            ref={settingsButton}
            type="button"
            className="ui-button ui-button--ghost ui-button--icon"
            aria-label={t('대화 설정')}
            title={t('대화 설정')}
            aria-expanded={panel}
            onClick={() => setPanel((value) => !value)}
          >
            <Sliders size={20} />
          </button>
        </header>
        {session.loading && !session.view ? (
          <ResourceState loading loadingText={t('대화 준비 중')} />
        ) : !session.view ? (
          <ResourceState error={session.error} retry={session.reload} />
        ) : (
          <>
            {panel && (
              <aside className="chat-settings">
                <div className="ui-modal-header">
                  <h2>{t('대화 설정')}</h2>
                  <Button
                    variant="ghost"
                    icon
                    size="sm"
                    aria-label={t('닫기')}
                    title={t('닫기')}
                    onClick={() => {
                      setPanel(false);
                      settingsButton.current?.focus();
                    }}
                  >
                    <X size={20} aria-hidden="true" />
                  </Button>
                </div>
                <Button
                  variant="secondary"
                  className="chat-find"
                  onClick={() => {
                    setPanel(false);
                    setSearchOpen(true);
                  }}
                >
                  <Search size={16} aria-hidden="true" />
                  {t('대화에서 찾기')}
                </Button>
                <Select
                  label={t('대화 모델')}
                  options={modelChoices(models.data)}
                  value={selected?.id ?? ''}
                  placeholder={
                    models.loading
                      ? t('모델 확인 중…')
                      : models.error
                        ? t('모델 조회 실패')
                        : t('사용 가능한 모델 없음')
                  }
                  disabled={session.busy || models.loading || !selected}
                  onChange={(id) => {
                    setModel(id);
                    try {
                      saveChatModel(window.localStorage, params.chatId, id);
                    } catch {}
                  }}
                />
                {balance.data && (
                  <span className="reader-balance">
                    {trialLogin && selected?.credits
                      ? t('체험 {value}번 남음', {
                          value: Math.floor(balance.data.available / selected.credits),
                        })
                      : t('펄 {value}개 남음', { value: balance.data.available.toLocaleString() })}
                  </span>
                )}
                <ReadingSettings value={reading} onChange={setReading} />
                <MemoryPanel
                  key={`memory-${session.view.chat.activeMessageId}`}
                  api={api}
                  chatId={session.view.chat.id}
                />
                <MemoPanel key={session.view.chat.id} api={api} view={session.view} />
                {music && (
                  <p className="chat-music-credit">
                    {t('배경 음악')} ·{' '}
                    <a href={music.source} target="_blank" rel="noreferrer">
                      {music.title}
                    </a>
                    , {music.author} (CC0)
                  </p>
                )}
                <details>
                  <summary>{t('플레이 가이드')}</summary>
                  <p className="reader-prose">
                    {session.view.guide || t('등록된 가이드가 없어요.')}
                  </p>
                </details>
              </aside>
            )}
            {searchOpen && (
              <MessageSearch
                query={query}
                onQuery={(value) => {
                  setQuery(value);
                  setHit(0);
                }}
                index={hitIndex}
                count={hits.length}
                onStep={(step) => {
                  if (hits.length) setHit((hitIndex + step + hits.length) % hits.length);
                }}
                onClose={closeSearch}
              />
            )}
            <MessageList
              after={
                story ? (
                  <ChoiceCards
                    state={story}
                    read={readOptions(session.view.messages, story.awaiting?.id)}
                    disabled={disabled || session.busy}
                    onPick={(label) => {
                      if (!disabled) void say(label);
                    }}
                  />
                ) : null
              }
              coverUrl={session.view.coverUrl ?? null}
              artUrl={art}
              workId={session.view.chat.workId}
              workTitle={session.view.title}
              episodes={session.view.episodes ?? []}
              stats={session.view.stats ?? []}
              characters={session.view.characters}
              messages={session.view.messages}
              activeId={session.view.chat.activeMessageId}
              preview={session.preview}
              busy={session.busy}
              actionsDisabled={session.locked}
              regenerateDisabledReason={generationDisabledReason}
              onAction={onAction}
              onSelect={(id) => void session.mutate(() => api.selectBranch(params.chatId, id))}
              search={searchOpen ? query : ''}
              searchId={searchOpen ? (hits[hitIndex] ?? null) : null}
            />
            <div className="chat-composer">
              {(models.error || balance.error) && (
                <ResourceState
                  error={models.error || balance.error}
                  retry={() => {
                    models.reload();
                    balance.reload();
                  }}
                />
              )}
              {generationDisabledReason && (
                <p
                  id="chat-generation-status"
                  role="status"
                  className={session.busy || failed ? 'chat-quiet' : undefined}
                >
                  {generationDisabledReason}
                  {insufficient && !trialLogin && (
                    <>
                      {' '}
                      <a href={href('/credits')}>{t('펄 확인')}</a>
                    </>
                  )}
                  {insufficient && trialLogin && (
                    <>
                      {' '}
                      <Button onClick={trialLogin}>{t('로그인하고 이어 하기')}</Button>
                    </>
                  )}
                </p>
              )}
              {failed && (
                <div className="chat-inline-error" role="alert">
                  <p>{session.error?.message ?? t('이전 응답을 먼저 확인해 주세요.')}</p>
                  {session.canRetry && (
                    <Button
                      variant="secondary"
                      disabled={session.busy}
                      onClick={() =>
                        void session.retry().then((done) => {
                          if (done) setDraft('');
                          balance.reload();
                        })
                      }
                    >
                      {t('같은 요청 다시 확인')}
                    </Button>
                  )}
                  <Button variant="ghost" disabled={session.busy} onClick={session.reload}>
                    {t('대화 새로고침')}
                  </Button>
                </div>
              )}
              <span
                className={`chat-announcement${failed ? ' chat-quiet' : ''}`}
                role="status"
                aria-live="polite"
              >
                {session.notice}
              </span>
              {session.view.messages.length <= 1 && !suggestions.items.length && (
                <div className="reader-chips chat-suggestions">
                  {session.view.suggestedReplies.map((reply) => (
                    <button
                      key={reply}
                      type="button"
                      disabled={session.busy}
                      onClick={() => {
                        setDraft(reply);
                        composer.current?.focus();
                      }}
                    >
                      <ReplyIdea text={reply} />
                    </button>
                  ))}
                </div>
              )}
              <SuggestionChips
                suggestions={suggestions}
                disabled={session.busy}
                onPick={(text) => {
                  setDraft(text);
                  composer.current?.focus();
                }}
              />
              <form
                className="ui-input-box ui-input-box--story chat-composer-box"
                onSubmit={(event) => {
                  event.preventDefault();
                  void send();
                }}
              >
                <textarea
                  ref={composer}
                  aria-label={t('메시지')}
                  placeholder={hint}
                  // While an answer is being written the line stands in the chat; if none comes, it is back here.
                  value={session.busy && session.preview.said ? '' : draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={8000}
                  rows={1}
                  disabled={session.busy}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing &&
                      event.keyCode !== 229
                    ) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                />
                <AssistButtons
                  suggestions={suggestions}
                  canSuggest={!!lastIsAssistant && !session.locked}
                  disabled={session.busy}
                  onNarration={insertNarration}
                />
                {session.busy ? (
                  <Button
                    size="sm"
                    className="chat-send"
                    disabled={session.stopping}
                    onClick={session.stop}
                  >
                    {t('중단')}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="chat-send"
                    type="submit"
                    disabled={disabled || !draft.trim()}
                  >
                    {t('보내기')}
                  </Button>
                )}
              </form>
              <p className="chat-ai-notice">{t('AI가 생성한 응답이에요.')}</p>
            </div>
          </>
        )}
        <MessageDialog
          action={action}
          busy={session.busy}
          error={mutationError}
          onClose={() => setAction(null)}
          onConfirm={async (content) => {
            if (!action) return false;
            setMutationError(null);
            let view = session.view!;
            const saved = await session.mutate(async () => {
              try {
                return (view = await (action.kind === 'edit'
                  ? api.editMessage(params.chatId, action.message.id, content)
                  : api.deleteMessage(params.chatId, action.message.id)));
              } catch (error) {
                setMutationError(
                  error instanceof Error ? error : new Error(t('요청을 처리하지 못했어요.')),
                );
                throw error;
              }
            });
            if (!saved) return false;
            setAction(null);
            if (action.kind === 'edit' && !disabled) await answer(view, content);
            return true;
          }}
        />
      </div>
    </ReaderLayout>
  );
}
