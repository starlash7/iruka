import { t } from '../../shared/language';
import { useEffect } from 'react';
import { Bell } from '../../ui/icons';
import { useReader } from './ReaderProvider';
import { useResource } from './useResource';
import { ReaderSession } from './ReaderSession';
/** Signed-in bell with an unread dot, linking to the notification list. */
export function HeaderNotifications() {
  return (
    <ReaderSession>
      {(session) => (session.identity ? <NoticeBell key={session.identity} /> : null)}
    </ReaderSession>
  );
}
function NoticeBell() {
  const { api, href } = useReader();
  const state = useResource(() => api.listNotifications(), [api]);
  useEffect(() => {
    const refresh = () => state.reload();
    window.addEventListener('iruka:notifications-read', refresh);
    return () => window.removeEventListener('iruka:notifications-read', refresh);
  }, [state.reload]);
  const unread = state.data?.unread ?? 0;
  return (
    <a
      className="reader-notice-bell"
      href={href('/notifications')}
      aria-label={unread ? t('알림 {unread}개 안 읽음', { unread }) : t('알림')}
    >
      <Bell size={21} />
      {unread > 0 && (
        <span className="reader-notice-dot" aria-hidden="true">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </a>
  );
}
