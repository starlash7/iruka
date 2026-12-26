import { t } from '../../shared/language';
import { useRef, useState } from 'react';
import { Button, Confirm, Modal, Select, showSnackbar } from '../../ui';
import type { ChatFolderDto } from '../../shared/contracts';
import type { ChatSummary, ReaderApi } from '../discover/readerApi';

export type LibraryAction =
  | { kind: 'chat-edit' | 'chat-delete'; chat: ChatSummary }
  | { kind: 'folder-create' }
  | { kind: 'folder-edit' | 'folder-delete'; folder: ChatFolderDto };
export function LibraryDialog({
  action,
  folders,
  api,
  onClose,
  onSaved,
}: {
  action: LibraryAction;
  folders: ChatFolderDto[];
  api: ReaderApi;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(
    'chat' in action ? action.chat.title : 'folder' in action ? action.folder.name : '',
  );
  const [folderId, setFolderId] = useState('chat' in action ? (action.chat.folderId ?? '') : '');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const lock = useRef(false),
    form = useRef<HTMLFormElement>(null);
  if (action.kind === 'chat-delete' || action.kind === 'folder-delete') {
    const isChat = 'chat' in action;
    return (
      <Confirm
        title={isChat ? t('대화 삭제') : t('폴더 삭제')}
        action={t('삭제')}
        busyAction={t('삭제 중…')}
        onConfirm={async () => {
          if ('chat' in action) await api.deleteChat(action.chat.chat.id);
          else await api.deleteFolder(action.folder.id);
          showSnackbar(t('삭제했어요.'));
          // Its button is gone with it, so the focus is the caller's to place, not to give back.
          lock.current = true;
          onSaved();
        }}
        onClose={() => {
          if (!lock.current) onClose();
        }}
      >
        {isChat
          ? t('대화를 삭제하면 보관함에서 다시 이어갈 수 없어요. 삭제할까요?')
          : t('폴더를 삭제해도 대화는 지워지지 않고 미분류로 옮겨져요.')}
      </Confirm>
    );
  }
  const isChat = action.kind === 'chat-edit',
    title = isChat
      ? t('대화 이름·폴더 변경')
      : action.kind === 'folder-create'
        ? t('새 폴더')
        : t('폴더 이름 변경');
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      switch (action.kind) {
        case 'chat-edit':
          await api.updateChat(action.chat.chat.id, {
            title: name.trim(),
            folderId: folderId || null,
          });
          break;
        case 'folder-create':
          await api.saveFolder(name.trim());
          break;
        case 'folder-edit':
          await api.saveFolder(name.trim(), action.folder.id);
          break;
      }
      form.current?.closest('dialog')?.close();
      onSaved();
    } catch (error) {
      setError(error instanceof Error ? error.message : t('저장하지 못했어요.'));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      initialFocus="input"
      open
      title={title}
      onClose={() => {
        if (!lock.current) onClose();
      }}
    >
      <form
        ref={form}
        className="reader library-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label className="ui-field">
          {isChat ? t('대화 이름') : t('폴더 이름')}
          <input
            autoFocus
            value={name}
            maxLength={isChat ? 80 : 50}
            required
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {action.kind === 'chat-edit' && (
          <Select
            label={t('폴더')}
            options={[
              { value: '', label: t('미분류') },
              ...folders.map((folder) => ({ value: folder.id, label: folder.name })),
            ]}
            value={folderId}
            disabled={busy}
            onChange={setFolderId}
          />
        )}
        {error && (
          <p role="alert" className="reader-error">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy || !name.trim()}>
          {busy ? t('처리 중…') : t('저장')}
        </Button>
      </form>
    </Modal>
  );
}
