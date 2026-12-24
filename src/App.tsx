import { t, tagLabel } from './shared/language';
import { useEffect } from 'react';
import { matchRoute, routePages } from './routes';
import { NotFoundState } from './ui/NotFoundState';
import type { RouteId } from './routes/paths';
import { useReader } from './features/discover/ReaderProvider';
import { ReaderLayout } from './features/discover/ReaderLayout';

/** Browser tab names. Work and chat pages replace theirs with the work's title once it loads. */
const titles: Partial<Record<RouteId, string>> = {
  ranking: t('랭킹'),
  search: t('작품 탐색'),
  chats: t('내 대화'),
  chat: t('대화'),
  favorites: t('찜한 작품'),
  notifications: t('알림'),
  studio: t('내 작품'),
  editor: t('작품 만들기'),
  login: t('로그인'),
  account: t('내 계정'),
  personas: t('페르소나'),
  credits: t('내 펄'),
  ledger: t('공개 장부'),
};
export default function App({ authEnabled = false }: { authEnabled?: boolean }) {
  const { href } = useReader();
  const route = matchRoute(window.location.pathname);
  const title = route?.id === 'tag' ? `#${tagLabel(route.params.tag)}` : route && titles[route.id];
  useEffect(() => {
    if (title) document.title = `${title} | Iruka`;
  }, [title]);
  const RoutePage = route ? routePages[route.id] : null;
  if (
    route &&
    RoutePage &&
    ['home', 'ranking', 'search', 'tag', 'work', 'chat', 'chats'].includes(route.id)
  )
    return (
      <>
        <a className="skip-link" href="#main">
          {t('본문으로 건너뛰기')}
        </a>
        <main id="main" tabIndex={-1}>
          <RoutePage params={route.params} authEnabled={authEnabled} />
        </main>
      </>
    );
  const active =
    route?.id === 'login'
      ? 'login'
      : route?.id === 'favorites'
        ? 'favorites'
        : route?.id === 'notifications'
          ? 'notifications'
          : route?.id === 'credits'
            ? 'credits'
            : route?.id === 'ledger'
              ? 'none'
              : route?.id === 'personas'
                ? 'personas'
                : route && ['studio', 'editor'].includes(route.id)
                  ? 'studio'
                  : 'account';
  return (
    <>
      <a className="skip-link" href="#main">
        {t('본문으로 건너뛰기')}
      </a>
      <main id="main" tabIndex={-1}>
        <ReaderLayout active={route ? active : 'none'}>
          <div className="reader-content reader-feature-content">
            {route && RoutePage ? (
              <RoutePage params={route.params} authEnabled={authEnabled} />
            ) : (
              <NotFoundState homeHref={href('/')} />
            )}
          </div>
        </ReaderLayout>
      </main>
    </>
  );
}
