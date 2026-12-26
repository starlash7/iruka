import { t } from '../../shared/language';
import { HomeSearch } from './HomeSearch';
import { officialTag } from '../../shared/contracts';
import type { ReactNode } from 'react';
import { Chat, Compass, House, Pen, Search, User } from '../../ui/icons';
import { useReader } from './ReaderProvider';
import { ChatList } from '../chat/ChatList';
import './reader.css';
import './discovery-ui.css';
import './polish.css';
import { ReaderAccountMenu } from './ReaderAccountMenu';
import { HeaderNotifications } from './HeaderNotifications';
import { HeaderCredits } from './HeaderCredits';
import { LanguageSwitch } from '../../ui/LanguageSwitch';
import { SiteFooter } from '../../ui/SiteFooter';
const IrukaMark = (_props: { size?: number; weight?: string }) => (
  <img className="reader-nav-mark" src="/brand/iruka-logomark.svg" alt="" width="22" height="22" />
);
export function ReaderLayout({
  children,
  active = 'home',
  chat = false,
  headerSearch,
}: {
  children: ReactNode;
  active?: string;
  chat?: boolean;
  headerSearch?: ReactNode;
}) {
  const { href, development } = useReader();
  // Every browsing page shares home's header search so the top bar reads the same everywhere.
  headerSearch ??= !chat && active !== 'login' ? <HomeSearch /> : undefined;
  return (
    <div className={`reader ${chat ? 'reader--chat' : ''} ${headerSearch ? 'reader--home' : ''}`}>
      {development && (
        <div className="reader-dev" role="status">
          {t('개발 미리보기 · 테스트 응답')}
        </div>
      )}
      <div className="reader-layout">
        <aside className="reader-sidebar">
          <a className="reader-wordmark" href={href('/')}>
            <img src="/brand/iruka-logomark.svg" alt="" width="42" height="42" />
            <img
              className="reader-brand-name"
              src="/brand/iruka-wordmark-small.webp"
              alt="Iruka"
              width="120"
              height="37"
            />
            <span>{t('이야기가 이어지는 곳')}</span>
          </a>
          <nav aria-label={t('작품 메뉴')}>
            {[
              { id: 'home', path: '/', label: t('홈'), Icon: House },
              { id: 'search', path: '/search', label: t('탐색'), Icon: Compass },
              {
                id: 'only',
                path: `/tags/${encodeURIComponent(officialTag)}`,
                label: 'Iruka ONLY',
                Icon: IrukaMark,
              },
              { id: 'chats', path: '/chats', label: t('내 대화'), Icon: Chat },
              { id: 'studio', path: '/studio', label: t('스튜디오'), Icon: Pen },
            ].map(({ id, path, label, Icon }) => (
              <a key={id} href={href(path)} aria-current={active === id ? 'page' : undefined}>
                <Icon size={22} weight={active === id ? 'fill' : 'bold'} />
                {label}
              </a>
            ))}
          </nav>
          <ChatList compact />
          <a className="reader-account" href={href('/account')}>
            <User size={18} />
            {t('내 계정')}
          </a>
        </aside>
        <div className="reader-main">
          {!chat && (
            <header className="reader-top">
              <a className="reader-mobile-brand" href={href('/')} aria-label={t('Iruka 홈')}>
                <img src="/brand/iruka-logomark.svg" alt="" width="32" height="32" />
              </a>
              {headerSearch ?? (
                <span className="reader-location">
                  {(
                    {
                      home: t('홈'),
                      search: t('탐색'),
                      only: 'Iruka ONLY',
                      ranking: t('랭킹'),
                      work: t('작품 상세'),
                      chats: t('내 대화'),
                      favorites: t('찜한 작품'),
                      notifications: t('알림'),
                      studio: t('크리에이터 스튜디오'),
                      account: t('내 계정'),
                      credits: t('내 펄'),
                      personas: t('내 페르소나'),
                      login: t('로그인'),
                    } as Record<string, string>
                  )[active] ?? 'Iruka'}
                </span>
              )}
              <div className="reader-top-actions">
                <a
                  className={headerSearch ? 'reader-search-link' : undefined}
                  aria-label={t('작품 검색')}
                  href={href('/search')}
                >
                  <Search size={21} />
                </a>
                <LanguageSwitch />
                {active !== 'login' && (
                  <>
                    <HeaderNotifications />
                    <HeaderCredits />
                    <ReaderAccountMenu />
                  </>
                )}
              </div>
            </header>
          )}
          {children}
          {!chat && <SiteFooter />}
        </div>
      </div>
      <nav className="reader-mobile-nav" aria-label={t('모바일 메뉴')}>
        <a href={href('/')} aria-current={active === 'home' ? 'page' : undefined}>
          <House size={24} weight={active === 'home' ? 'fill' : 'bold'} />
          {t('홈')}
        </a>
        <a href={href('/chats')} aria-current={active === 'chats' ? 'page' : undefined}>
          <Chat size={24} weight={active === 'chats' ? 'fill' : 'bold'} />
          {t('대화')}
        </a>
        <a href={href('/studio')} aria-current={active === 'studio' ? 'page' : undefined}>
          <Pen size={24} weight={active === 'studio' ? 'fill' : 'bold'} />
          {t('만들기')}
        </a>
        <a href={href('/account')} aria-current={active === 'account' ? 'page' : undefined}>
          <User size={24} weight={active === 'account' ? 'fill' : 'bold'} />
          {t('계정')}
        </a>
      </nav>
    </div>
  );
}
