import { t } from '../shared/language';
import { useReader } from '../features/discover/ReaderProvider';
import './site-footer.css';
import { LanguageSwitch } from './LanguageSwitch';

export function SiteFooter() {
  const { href } = useReader();
  return (
    <footer className="site-footer">
      <div className="footer-brand">
        <a className="footer-brand-link" href={href('/')} aria-label={t('Iruka 홈')}>
          <img src="/brand/iruka-logomark.svg" alt="" width="36" height="36" />
          <img
            className="footer-wordmark"
            src="/brand/iruka-wordmark-small.webp"
            alt="Iruka"
            width="108"
            height="34"
          />
        </a>
        <p>© 2026 UNIT TX. All rights reserved.</p>
      </div>
      <nav className="footer-column" aria-label={t('서비스')}>
        <h2>{t('서비스')}</h2>
        <a href={href('/')}>{t('작품 탐색')}</a>
        <a href={href('/studio')}>{t('작품 만들기')}</a>
        <a href={href('/chats')}>{t('내 대화')}</a>
        <a href={href('/ledger')}>{t('공개 장부')}</a>
      </nav>
      <nav className="footer-column" aria-label={t('문의')}>
        <h2>{t('고객지원')}</h2>
        <a href="mailto:support@unittx.io">{t('문의하기')}</a>
        <LanguageSwitch />
      </nav>
    </footer>
  );
}
