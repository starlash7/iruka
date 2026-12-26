import { t } from '../../shared/language';
import { pickModel, saveChatModel } from './chatModel';
import { useState } from 'react';
import { Button, Modal } from '../../ui';
import type { PublicWorkDetailDto } from '../../shared/contracts';
import { useReader } from '../discover/ReaderProvider';
import { useResource } from '../discover/useResource';
import { ResourceState } from '../discover/ResourceState';
import { StartChatAccess } from './StartChatAccess';
import { storyArt } from '../media/storyArt';
import { plainStoryText } from '../media/StoryText';
import { BookOpen, Check, Sparkles, UserRound } from 'lucide-react';
import { PearlIcon } from '../../ui/PearlIcon';
export function StartChatSheet({
  open,
  onClose,
  work,
  authEnabled = false,
}: {
  open: boolean;
  onClose: () => void;
  work: PublicWorkDetailDto;
  authEnabled?: boolean;
}) {
  const [loginPending, setLoginPending] = useState(false);
  return (
    <Modal open={open && !loginPending} title={t('이야기 시작하기')} onClose={onClose}>
      {open && (
        <StartChatAccess authEnabled={authEnabled} onLoginPending={setLoginPending}>
          {({ trialLogin }) => <StartChatForm work={work} trialLogin={trialLogin} />}
        </StartChatAccess>
      )}
    </Modal>
  );
}
function StartChatForm({
  work,
  trialLogin,
}: {
  work: PublicWorkDetailDto;
  trialLogin?: () => void;
}) {
  const { api, navigate } = useReader();
  const options = useResource(async () => {
    const [personas, models, balance] = await Promise.all([
      api.listPersonas(),
      api.getModels(),
      api.getBalance(),
    ]);
    return { personas, models, balance };
  }, [api]);
  const [opening, setOpening] = useState(() => {
    const requested =
      typeof window === 'undefined'
        ? null
        : new URLSearchParams(window.location.search).get('opening');
    return (
      work.snapshot?.openings.find((item) => item.id === requested)?.id ??
      work.snapshot?.openings[0]?.id ??
      ''
    );
  });
  const [persona, setPersona] = useState('');
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const models = options.data?.models.filter((item) => item.available) ?? [];
  const selected = pickModel(models, model);
  const insufficient =
    !!selected &&
    selected.credits !== null &&
    !!options.data &&
    options.data.balance.available < selected.credits;
  async function start() {
    if (!selected || busy) return;
    setBusy(true);
    setError(null);
    try {
      const chat = await api.startChat({
        workId: work.id,
        openingId: opening,
        personaId: persona || null,
        model: selected.id,
      });
      try {
        saveChatModel(window.localStorage, chat.id, selected.id);
      } catch {}
      navigate(`/chat/${encodeURIComponent(chat.id)}`);
    } catch (error) {
      setError(error instanceof Error ? error : new Error(t('대화를 시작하지 못했어요.')));
      setBusy(false);
    }
  }
  const openings = work.snapshot?.openings ?? [];
  const noModel = !options.loading && !options.error && !models.length;
  return (
    <div className="reader reader-start start-flow">
      <div className="start-head">
        {work.coverUrl && <img {...storyArt(work.coverUrl, 44)} alt="" width="44" height="66" />}
        <div>
          <strong>{work.title}</strong>
          <span>{t('어떤 장면에서 시작할까요?')}</span>
        </div>
      </div>
      <div className="start-openings" role="radiogroup" aria-label={t('시작 상황')}>
        {openings.map((item) => {
          const active = opening === item.id;
          return (
            <button
              type="button"
              role="radio"
              aria-checked={active}
              data-opening={item.id}
              key={item.id}
              className={`start-opening${active ? ' is-active' : ''}`}
              disabled={busy}
              onClick={() => setOpening(item.id)}
            >
              {item.imageUrl ? (
                <img src={item.imageUrl} alt="" className="start-opening-thumb" />
              ) : (
                <span className="start-opening-thumb start-opening-thumb--empty">
                  <BookOpen size={20} />
                </span>
              )}
              <span className="start-opening-copy">
                <strong>{item.title}</strong>
                <small>{plainStoryText(item.prologue).slice(0, active ? 220 : 90)}</small>
              </span>
              <span className="start-opening-check" aria-hidden="true">
                {active && <Check size={14} />}
              </span>
            </button>
          );
        })}
      </div>
      {options.error ? (
        <ResourceState {...options} retry={options.reload} />
      ) : (
        <div className="start-bar">
          <div className="start-options">
            <label className="start-chip">
              <UserRound size={14} />
              <select
                aria-label={t('페르소나')}
                value={persona}
                onChange={(event) => setPersona(event.target.value)}
                disabled={busy || options.loading}
              >
                <option value="">{t('기본 페르소나')}</option>
                {options.data?.personas.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="start-chip">
              <Sparkles size={14} />
              <select
                aria-label={t('모델')}
                value={selected?.id ?? ''}
                onChange={(event) => setModel(event.target.value)}
                disabled={busy || !models.length}
              >
                {!models.length && (
                  <option value="">
                    {options.loading ? t('모델 확인 중') : t('모델 준비 중')}
                  </option>
                )}
                {options.data?.models.map((item) => (
                  <option key={item.id} value={item.id} disabled={!item.available}>
                    {item.name}
                    {item.credits !== null ? t(' · {credits}펄', { credits: item.credits }) : ''}
                    {item.available ? '' : t(' (준비 중)')}
                  </option>
                ))}
              </select>
            </label>
            {options.data && (
              <span className="start-balance">
                <PearlIcon size={13} />
                {options.data.balance.available.toLocaleString()}
              </span>
            )}
          </div>
          {insufficient && (
            <p className="reader-error" role="alert">
              {trialLogin ? (
                <>
                  {t('체험이 끝났어요. 로그인하면 계속할 수 있어요.')}{' '}
                  <Button variant="ghost" size="sm" onClick={trialLogin}>
                    {t('로그인')}
                  </Button>
                </>
              ) : (
                t('펄이 부족해요. 내 펄에서 충전할 수 있어요.')
              )}
            </p>
          )}
          {error && <ResourceState error={error} />}
          <Button
            size="lg"
            className="start-cta"
            disabled={busy || options.loading || !selected || insufficient || !opening}
            onClick={start}
          >
            {busy ? t('시작하는 중…') : noModel ? t('대화 기능 준비 중') : t('이 상황으로 시작')}
          </Button>
          <p className="chat-ai-notice">
            {noModel
              ? t('곧 이야기를 시작할 수 있어요. 대화 응답은 AI가 생성해요.')
              : t('대화 응답은 AI가 생성해요.')}
          </p>
        </div>
      )}
    </div>
  );
}
