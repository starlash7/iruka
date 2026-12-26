import { fromApi, t } from '../../shared/language';
import { useEffect, useState } from 'react';
import { Bell, ChatText, Coins, Heart } from '../../ui/icons';
import { PearlIcon } from '../../ui/PearlIcon';
import { CollectionHeading } from './CollectionHeading';
import { ReaderSession } from './ReaderSession';
import { ResourceState } from './ResourceState';
import { SignInNotice } from './SignInNotice';
import { useReader } from './ReaderProvider';
import type { NotificationItem } from './readerApi';
import { timeAgo } from './timeAgo';
import { Button } from '../../ui';

const icons = {
  comment: <ChatText size={18} />,
  favorite: <Heart size={18} weight="fill" />,
  purchase: <PearlIcon size={18} />,
  settlement: <Coins size={18} />,
};
export default function NotificationsPage() {
  return (
    <section className="discovery-page notifications-page">
      <CollectionHeading
        title={t('알림')}
        eyebrow="NOTIFICATIONS"
        description={t('내 작품의 댓글과 찜, 펄 충전과 정산 기록을 알려드려요.')}
      />
      <ReaderSession>
        {(session) =>
          session.identity ? (
            <Notifications key={session.identity} />
          ) : (
            <SignInNotice {...session} />
          )
        }
      </ReaderSession>
    </section>
  );
}
function Notifications() {
  const { api, href } = useReader();
  const [items, setItems] = useState<NotificationItem[] | null>(null),
    [error, setError] = useState('');
  async function load() {
    setError('');
    try {
      const result = await api.listNotifications();
      setItems(result.items);
      if (result.unread) {
        await api.readNotifications();
        window.dispatchEvent(new Event('iruka:notifications-read'));
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : t('알림을 불러오지 못했어요.'));
    }
  }
  useEffect(() => {
    void load();
  }, [api]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error)
    return (
      <p role="alert" className="notice-error">
        {error}
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          {t('다시 시도')}
        </Button>
      </p>
    );
  if (!items) return <p className="notice-loading">{t('알림을 불러오는 중이에요.')}</p>;
  if (!items.length) return <ResourceState empty={t('아직 알림이 없어요.')} />;
  const target = (item: NotificationItem) =>
    item.kind === 'purchase'
      ? href('/credits')
      : item.kind === 'settlement'
        ? href('/studio')
        : item.workId
          ? href(
              `/works/${encodeURIComponent(item.workId)}${item.kind === 'comment' ? '#work-comments' : ''}`,
            )
          : href('/');
  return (
    <ul className="notice-list">
      {items.map((item) => {
        return (
          <li key={item.id} className={item.read ? undefined : 'is-unread'}>
            <a href={target(item)}>
              <span className={`notice-icon notice-icon--${item.kind}`}>
                {icons[item.kind] ?? <Bell size={18} />}
              </span>
              <span className="notice-body">
                <span>{fromApi(item.body)}</span>
                <time dateTime={item.createdAt}>{timeAgo(item.createdAt)}</time>
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
