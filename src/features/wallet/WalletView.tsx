import { locale, t } from '../../shared/language';
import type { ReactNode } from 'react';
import { Refresh } from '../../ui/icons';
import { PearlIcon } from '../../ui/PearlIcon';
import { StateArtwork } from '../../ui/StateArtwork';
import { Button, Loading, Page } from '../../ui';
import type { CreditBalanceDto } from '../../shared/contracts';
import type { CreditHistoryEntry } from '../../../server/credits/index';
import './wallet.css';

/** The server already sends one line per chat turn (net use); grants and other rows keep their own line. */
const labelFor = (kind: CreditHistoryEntry['kind']) =>
  kind === 'turn'
    ? t('대화')
    : kind === 'grant'
      ? t('무료 지급')
      : kind === 'purchase'
        ? t('펄 충전')
        : t('조정');
export interface WalletViewProps {
  balance?: CreditBalanceDto;
  entries: CreditHistoryEntry[];
  busy: boolean;
  error?: string;
  nextCursor?: string | null;
  onRefresh: () => void;
  onMore: () => void;
  /** Purchase panel and per-entry proof check; both stay hidden until the chain is configured. */
  shop?: ReactNode;
  renderVerify?: (entry: CreditHistoryEntry) => ReactNode;
}
export function WalletView({
  balance,
  entries,
  busy,
  error,
  nextCursor,
  onRefresh,
  onMore,
  shop,
  renderVerify,
}: WalletViewProps) {
  return (
    <Page
      className="credit-page"
      title={t('내 펄')}
      description={t('이야기를 이어가는 데 쓴 펄을 확인하세요.')}
      actions={
        <Button variant="secondary" disabled={busy} onClick={onRefresh}>
          <Refresh size={16} />
          {t('새로고침')}
        </Button>
      }
    >
      {busy && <Loading>{t('불러오는 중…')}</Loading>}
      {error && (
        <div className="credit-error" role="alert">
          <p>{error}</p>
          <Button variant="secondary" disabled={busy} onClick={onRefresh}>
            {t('다시 시도')}
          </Button>
        </div>
      )}
      {balance && (
        <>
          <dl className="credit-balance">
            <div>
              <dt>
                <PearlIcon size={18} />
                {t('보유 펄')}
              </dt>
              <dd>{balance.available.toLocaleString(locale())}</dd>
            </div>
          </dl>
          {shop}
          <section aria-labelledby="credit-history-title">
            <h2 id="credit-history-title">{t('사용 내역')}</h2>
            {entries.length === 0 ? (
              <div className="reader-state reader-state--empty">
                <StateArtwork kind="pearls" />
                <p>{t('아직 내역이 없어요.')}</p>
              </div>
            ) : (
              <ul className="credit-history">
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <div>
                      <strong>{labelFor(entry.kind)}</strong>
                      <time dateTime={entry.createdAt}>
                        {new Intl.DateTimeFormat(locale(), {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                          timeZone: 'Asia/Seoul',
                        }).format(new Date(entry.createdAt))}
                      </time>
                    </div>
                    <div className="credit-entry-value">
                      <strong>
                        {entry.amount > 0 ? '+' : ''}
                        {entry.amount.toLocaleString(locale())}
                      </strong>
                      {renderVerify?.(entry)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {nextCursor && (
              <Button variant="secondary" disabled={busy} onClick={onMore}>
                {t('더 보기')}
              </Button>
            )}
          </section>
        </>
      )}
    </Page>
  );
}
