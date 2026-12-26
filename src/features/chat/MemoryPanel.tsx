import { t } from '../../shared/language';
import { useState } from 'react';
import { Pencil, Trash } from '../../ui/icons';
import { Button, Loading } from '../../ui';
import type { StoryMemoryDto } from '../../shared/contracts';
import type { ReaderApi } from '../discover/readerApi';
import { useResource } from '../discover/useResource';
const groups = () =>
  [
    ['relation', t('관계')],
    ['promise', t('약속')],
    ['fact', t('알게 된 것')],
    ['event', t('있었던 일')],
  ] as const;
/** What the story remembers on the path being read. The reader can correct a note or delete it. */
export function MemoryPanel({ api, chatId }: { api: ReaderApi; chatId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="chat-memory" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{t('이야기 기억')}</summary>
      {open && <MemoryNotes api={api} chatId={chatId} />}
    </details>
  );
}
function MemoryNotes({ api, chatId }: { api: ReaderApi; chatId: string }) {
  const memories = useResource(() => api.listMemories(chatId), [api, chatId]);
  return (
    <MemoryList
      notes={memories.data?.filter((item) => item.kind !== 'pinned') ?? null}
      error={memories.error?.message}
      onEdit={async (id, content) => {
        await api.editMemory(chatId, id, content);
        memories.reload();
      }}
      onDelete={async (id) => {
        await api.deleteMemory(chatId, id);
        memories.reload();
      }}
    />
  );
}
export function MemoryList({
  notes,
  error,
  onEdit,
  onDelete,
}: {
  notes: readonly StoryMemoryDto[] | null;
  error?: string;
  onEdit: (id: string, content: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [active, setActive] = useState<{
      id: string;
      kind: 'edit' | 'delete';
      text: string;
    } | null>(null),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState('');
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFailed('');
    try {
      await action();
      setActive(null);
    } catch (problem) {
      setFailed(problem instanceof Error ? problem.message : t('저장하지 못했어요.'));
    } finally {
      setBusy(false);
    }
  }
  if (error) return <p role="alert">{error}</p>;
  if (!notes) return <Loading>{t('불러오는 중…')}</Loading>;
  return (
    <div className="chat-memory-groups">
      <p>
        {notes.length
          ? t('다음 장면을 쓸 때 참고하는 기억이에요. 틀린 내용은 고칠 수 있어요.')
          : t('여섯 번쯤 주고받으면 관계, 약속, 사건을 여기에 적어 둬요.')}
      </p>
      {groups().map(([kind, label]) => {
        const items = notes.filter((note) => note.kind === kind);
        return (
          !!items.length && (
            <section key={kind}>
              <h3>{label}</h3>
              <ul>
                {items.map((note) => {
                  const mine = active?.id === note.id ? active : null,
                    name = note.about || note.content;
                  return (
                    <li key={note.id}>
                      {mine?.kind === 'edit' ? (
                        <>
                          <label className="ui-field">
                            <textarea
                              autoFocus
                              aria-label={t('기억 내용')}
                              rows={3}
                              maxLength={200}
                              value={mine.text}
                              disabled={busy}
                              onChange={(event) => setActive({ ...mine, text: event.target.value })}
                            />
                          </label>
                          <div>
                            <Button
                              size="sm"
                              disabled={busy || !mine.text.trim()}
                              onClick={() => void run(() => onEdit(note.id, mine.text))}
                            >
                              {busy ? t('저장 중…') : t('저장')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => setActive(null)}
                            >
                              {t('취소')}
                            </Button>
                          </div>
                        </>
                      ) : mine ? (
                        <>
                          <p>{t('이 기억을 지울까요? 되돌릴 수 없어요.')}</p>
                          <div>
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => void run(() => onDelete(note.id))}
                            >
                              {busy ? t('처리 중…') : t('삭제')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => setActive(null)}
                            >
                              {t('취소')}
                            </Button>
                          </div>
                        </>
                      ) : (
                        <>
                          <p>
                            {note.about && !note.content.startsWith(note.about) && (
                              <b>{note.about}</b>
                            )}
                            {note.content}
                          </p>
                          <span>
                            <button
                              type="button"
                              aria-label={t('{name} 기억 수정', { name })}
                              onClick={() => {
                                setFailed('');
                                setActive({ id: note.id, kind: 'edit', text: note.content });
                              }}
                            >
                              <Pencil size={14} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={t('{name} 기억 삭제', { name })}
                              onClick={() => {
                                setFailed('');
                                setActive({ id: note.id, kind: 'delete', text: '' });
                              }}
                            >
                              <Trash size={14} aria-hidden="true" />
                            </button>
                          </span>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )
        );
      })}
      {failed && (
        <p role="alert" className="reader-error">
          {failed}
        </p>
      )}
    </div>
  );
}
