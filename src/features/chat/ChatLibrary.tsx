import { t } from '../../shared/language';
import { ArrowRight, FolderPlus, Pencil, Trash } from '../../ui/icons';
import { storyPreview } from '../media/storyLine';
import { WorkCover } from '../discover/WorkGrid';
import { useEffect, useRef, useState } from 'react';
import { Button, Loading } from '../../ui';
import { useReader } from '../discover/ReaderProvider';
import { useResource } from '../discover/useResource';
import { usePages } from '../discover/usePages';
import { ResourceState } from '../discover/ResourceState';
import { LibraryDialog, type LibraryAction } from './LibraryDialog';
import { libraryChanged, notifyLibrary } from './libraryEvents';
import './chat-library.css';

export function ChatLibrary() {
  const { api, href } = useReader();
  const [folderId, setFolderId] = useState(''),
    [revision, setRevision] = useState(0),
    [action, setAction] = useState<LibraryAction | null>(null);
  const folders = useResource(() => api.listFolders(), [api, revision]);
  const chats = usePages(
    (offset) => api.listChats({ folderId: folderId || undefined, offset, limit: 50 }),
    [api, folderId, revision],
    50,
    (item) => item.chat.id,
  );
  useEffect(() => {
    const update = () => setRevision((value) => value + 1);
    window.addEventListener(libraryChanged, update);
    return () => window.removeEventListener(libraryChanged, update);
  }, []);
  const heading = useRef<HTMLHeadingElement>(null),
    trigger = useRef<HTMLButtonElement | null>(null);
  function open(action: LibraryAction, button: HTMLButtonElement) {
    trigger.current = button;
    button.focus();
    setAction(action);
  }
  const selected = folders.data?.find((folder) => folder.id === folderId);
  return (
    <section className="chat-library" aria-label={t('대화 보관함')}>
      <div className="library-heading">
        <h2 ref={heading} tabIndex={-1}>
          {t('대화 보관함')}
        </h2>
        <Button
          variant="secondary"
          size="sm"
          onClick={(event) => open({ kind: 'folder-create' }, event.currentTarget)}
        >
          <FolderPlus size={17} />
          {t('새 폴더')}
        </Button>
      </div>
      <nav className="reader-chips library-folders" aria-label={t('대화 폴더')}>
        {[
          { id: '', name: t('전체') },
          { id: 'unfiled', name: t('미분류') },
          ...(folders.data ?? []),
        ].map((folder) => (
          <button
            key={folder.id}
            type="button"
            aria-pressed={folderId === folder.id}
            onClick={() => setFolderId(folder.id)}
          >
            {folder.name}
          </button>
        ))}
      </nav>
      {folders.loading && <Loading>{t('폴더를 불러오는 중…')}</Loading>}
      {folders.error && <ResourceState error={folders.error} retry={folders.reload} />}
      {selected && (
        <div className="library-folder-tools">
          <span>{selected.name}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={(event) =>
              open({ kind: 'folder-edit', folder: selected }, event.currentTarget)
            }
          >
            {t('폴더 이름 변경')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={(event) =>
              open({ kind: 'folder-delete', folder: selected }, event.currentTarget)
            }
          >
            {t('폴더 삭제')}
          </Button>
        </div>
      )}
      {chats.loading || chats.error ? (
        <ResourceState {...chats} retry={chats.reload} />
      ) : !chats.data?.length ? (
        <ResourceState
          empty={t('이 폴더에 대화가 없어요.')}
          artwork="conversations"
          action={{ href: href('/'), label: t('이야기 둘러보기') }}
        />
      ) : (
        <ul className="library-chats">
          {chats.data.map((item) => (
            <li key={item.chat.id}>
              <a
                className="library-chat-link"
                href={href(`/chat/${encodeURIComponent(item.chat.id)}`)}
              >
                <span className="library-chat-cover">
                  <WorkCover url={item.coverUrl ?? null} title={item.title} />
                </span>
                <span className="library-chat-copy">
                  <strong>{item.title}</strong>
                  <p>{storyPreview(item.preview) || t('대화를 이어가세요.')}</p>
                  <span className="library-resume">
                    {t('이어하기')}
                    <ArrowRight size={15} />
                  </span>
                </span>
              </a>
              <div className="library-chat-tools">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={folders.loading || !!folders.error}
                  aria-label={t('{title} 이름·폴더 변경', { title: item.title })}
                  onClick={(event) => open({ kind: 'chat-edit', chat: item }, event.currentTarget)}
                >
                  <Pencil size={16} />
                  <span>{t('이름·폴더')}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t('{title} 대화 삭제', { title: item.title })}
                  onClick={(event) =>
                    open({ kind: 'chat-delete', chat: item }, event.currentTarget)
                  }
                >
                  <Trash size={16} />
                  <span>{t('삭제')}</span>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {chats.moreError && <p role="alert">{chats.moreError.message}</p>}
      {chats.hasMore && (
        <Button
          variant="secondary"
          disabled={chats.loadingMore}
          onClick={() => void chats.loadMore()}
        >
          {chats.loadingMore
            ? t('불러오는 중…')
            : chats.moreError
              ? t('추가 불러오기 다시 시도')
              : t('대화 더 보기')}
        </Button>
      )}
      {action && (
        <LibraryDialog
          action={action}
          api={api}
          folders={folders.data ?? []}
          onClose={() => {
            setAction(null);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
          onSaved={() => {
            if (action.kind === 'folder-delete' && action.folder.id === folderId) setFolderId('');
            setAction(null);
            notifyLibrary();
            requestAnimationFrame(() => heading.current?.focus());
          }}
        />
      )}
    </section>
  );
}
