import { fromApi, locale, t } from '../../shared/language';
import { useEffect, useState, type FormEvent } from 'react';
import { Chat } from '../../ui/icons';
import { ReaderSession } from './ReaderSession';
import { useReader } from './ReaderProvider';
import type { CommentItem } from './readerApi';
import { timeAgo } from './timeAgo';
import { Button, Confirm, showSnackbar } from '../../ui';

const limit = 300;
/** Work comments: anyone reads, signed-in readers write, authors delete their own, the creator hides any. */
export function WorkComments({ workId, authEnabled }: { workId: string; authEnabled: boolean }) {
  return (
    <section
      className="reader-detail-section work-comments"
      id="work-comments"
      aria-labelledby="work-comments-title"
    >
      <ReaderSession enabled={authEnabled}>
        {(session) => (
          <CommentThread key={session.identity ?? 'guest'} workId={workId} {...session} />
        )}
      </ReaderSession>
    </section>
  );
}
function CommentThread({
  workId,
  identity,
  ready,
  login,
}: {
  workId: string;
  identity: string | null;
  ready: boolean;
  login?: () => void;
}) {
  const { api } = useReader();
  const [items, setItems] = useState<CommentItem[]>([]),
    [total, setTotal] = useState(0),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [body, setBody] = useState(''),
    [busy, setBusy] = useState(false),
    [formError, setFormError] = useState(''),
    [removing, setRemoving] = useState<CommentItem | null>(null);
  async function load(offset = 0) {
    setLoading(true);
    setError('');
    try {
      const page = await api.listComments(workId, offset);
      setItems((current) => (offset ? [...current, ...page.comments] : page.comments));
      setTotal(page.total);
    } catch (error) {
      setError(error instanceof Error ? error.message : t('댓글을 불러오지 못했어요.'));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (ready) void load();
  }, [api, workId, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !body.trim()) return;
    setBusy(true);
    setFormError('');
    try {
      const item = await api.addComment(workId, body);
      setItems((current) => [item, ...current]);
      setTotal((value) => value + 1);
      setBody('');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : t('댓글을 남기지 못했어요.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2 id="work-comments-title">
        {t('댓글')} <span className="work-comments-count">{total.toLocaleString(locale())}</span>
      </h2>
      {identity ? (
        <form className="ui-input-box work-comment-form" onSubmit={submit}>
          <textarea
            aria-label={t('댓글 쓰기')}
            placeholder={t('이 작품의 감상을 남겨 주세요.')}
            value={body}
            maxLength={limit}
            rows={2}
            onChange={(event) => setBody(event.target.value)}
          />
          <div className="work-comment-form-bar">
            <span>
              {body.length}/{limit}
            </span>
            <Button type="submit" size="sm" disabled={busy || !body.trim()}>
              {busy ? t('등록 중') : t('등록')}
            </Button>
          </div>
          {formError && (
            <p role="alert" className="work-comment-error">
              {formError}
            </p>
          )}
        </form>
      ) : (
        <Button
          size="sm"
          className="work-comment-login"
          disabled={!ready || !login}
          onClick={login}
        >
          {t('로그인하고 댓글 남기기')}
        </Button>
      )}
      {error ? (
        <p role="alert" className="work-comment-error">
          {error}
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            {t('다시 시도')}
          </Button>
        </p>
      ) : !loading && !items.length ? (
        <p className="work-comments-empty">
          <Chat size={18} aria-hidden="true" />
          {t('아직 댓글이 없어요. 첫 감상을 남겨 보세요.')}
        </p>
      ) : (
        <ul className="work-comment-list">
          {items.map((item) => (
            <li key={item.id}>
              <div className="work-comment-meta">
                <strong>{fromApi(item.authorName)}</strong>
                <time dateTime={item.createdAt}>{timeAgo(item.createdAt)}</time>
                {(item.mine || item.canHide) && (
                  <button type="button" onClick={() => setRemoving(item)}>
                    {item.mine ? t('삭제') : t('숨기기')}
                  </button>
                )}
              </div>
              <p>{item.body}</p>
            </li>
          ))}
        </ul>
      )}
      {items.length < total && !loading && (
        <Button
          variant="secondary"
          size="sm"
          className="work-comments-more"
          onClick={() => void load(items.length)}
        >
          {t('댓글 더 보기')}
        </Button>
      )}
      {removing && (
        <Confirm
          title={removing.mine ? t('댓글 삭제') : t('댓글 숨기기')}
          action={removing.mine ? t('삭제') : t('숨기기')}
          busyAction={removing.mine ? t('삭제 중…') : t('처리 중…')}
          onConfirm={async () => {
            await api.removeComment(workId, removing.id);
            setItems((current) => current.filter((entry) => entry.id !== removing.id));
            setTotal((value) => Math.max(0, value - 1));
            if (removing.mine) showSnackbar(t('삭제했어요.'));
          }}
          onClose={() => setRemoving(null)}
        >
          {removing.mine ? t('댓글을 삭제할까요?') : t('이 댓글을 작품에서 숨길까요?')}
        </Confirm>
      )}
    </>
  );
}
