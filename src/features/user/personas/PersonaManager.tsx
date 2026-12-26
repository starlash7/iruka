import { t } from '../../../shared/language';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { StateArtwork } from '../../../ui/StateArtwork';
import { Button, Confirm, Input, Loading, Modal, Page, showSnackbar } from '../../../ui';
import type { PersonaDto } from '../../../shared/contracts';
import { validatePersona, type PersonaClient } from './client';
import './personas.css';

export function PersonaManager({ client }: { client: PersonaClient }) {
  const [personas, setPersonas] = useState<PersonaDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<PersonaDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<PersonaDto | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const newButton = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    client
      .list()
      .then((items) => {
        if (active) setPersonas(items);
      })
      .catch(() => {
        if (active) setLoadError(t('페르소나를 불러오지 못했어요. 다시 시도해 주세요.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client, revision]);
  function openEditor(persona: PersonaDto | 'new') {
    setName(persona === 'new' ? '' : persona.name);
    setDescription(persona === 'new' ? '' : persona.description);
    setError('');
    setEditor(persona);
  }
  function closeDialog() {
    if (pending.current) return;
    setEditor(null);
    setError('');
  }
  async function savePersona(event: FormEvent) {
    event.preventDefault();
    if (pending.current || !editor) return;
    const invalid = validatePersona({ name, description });
    if (invalid) {
      setError(invalid);
      return;
    }
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const saved =
        editor === 'new'
          ? await client.create({ name, description })
          : await client.update(editor.id, { name, description });
      setPersonas((items) =>
        editor === 'new'
          ? [...items, saved]
          : items.map((item) => (item.id === saved.id ? saved : item)),
      );
      setEditor(null);
      showSnackbar(t('저장했어요.'));
    } catch {
      setError(t('저장하지 못했어요. 입력 내용을 확인하고 다시 시도해 주세요.'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function deletePersona({ id }: PersonaDto) {
    await client.remove(id).catch(() => {
      throw new Error(t('삭제하지 못했어요. 다시 시도해 주세요.'));
    });
    setPersonas((items) => items.filter((item) => item.id !== id));
    showSnackbar(t('삭제했어요.'));
    // The button that opened the question is gone with its card.
    requestAnimationFrame(() => newButton.current?.querySelector('button')?.focus());
  }
  return (
    <Page
      className="personas"
      title={t('내 페르소나')}
      description={t('이야기 속 나의 모습을 관리하는 곳이에요.')}
      actions={
        <span ref={newButton}>
          <Button disabled={loading || !!loadError} onClick={() => openEditor('new')}>
            {t('새 페르소나')}
          </Button>
        </span>
      }
    >
      {loading && <Loading>{t('불러오는 중…')}</Loading>}
      {loadError && (
        <div>
          <p role="alert">{loadError}</p>
          <Button variant="secondary" onClick={() => setRevision((value) => value + 1)}>
            {t('다시 시도')}
          </Button>
        </div>
      )}
      {!loading && !loadError && !personas.length && (
        <div className="reader-state reader-state--empty">
          <StateArtwork kind="persona" />
          <h2>{t('이야기 속 나를 만들어 보세요')}</h2>
          <p>{t('아직 페르소나가 없어요. 이름과 소개를 저장하면 새 대화에서 선택할 수 있어요.')}</p>
        </div>
      )}
      {!loading && !loadError && (
        <ul className="persona-list">
          {personas.map((persona) => (
            <li key={persona.id} className="persona-card">
              <h2>{persona.name}</h2>
              <p className="persona-description">{persona.description || t('소개 없음')}</p>
              <div className="persona-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={t('{name} 수정', { name: persona.name })}
                  onClick={() => openEditor(persona)}
                >
                  {t('수정')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t('{name} 삭제', { name: persona.name })}
                  onClick={() => setDeleting(persona)}
                >
                  {t('삭제')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal
        initialFocus="input"
        open={!!editor}
        title={editor === 'new' ? t('새 페르소나') : t('페르소나 수정')}
        onClose={closeDialog}
      >
        <form className="persona-form" onSubmit={savePersona} aria-busy={busy}>
          <Input
            label={t('이름')}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={50}
            disabled={busy}
            autoFocus
          />
          <label className="ui-field">
            {t('소개')}
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              rows={5}
              disabled={busy}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="persona-actions">
            <Button type="submit" disabled={busy}>
              {busy ? t('저장 중…') : t('저장')}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={closeDialog}>
              {t('취소')}
            </Button>
          </div>
        </form>
      </Modal>
      {deleting && (
        <Confirm
          title={t('페르소나 삭제')}
          action={t('삭제')}
          busyAction={t('삭제 중…')}
          onConfirm={() => deletePersona(deleting)}
          onClose={() => setDeleting(null)}
        >
          {t('‘{name}’ 페르소나를 삭제할까요?', { name: deleting.name })}
        </Confirm>
      )}
    </Page>
  );
}
