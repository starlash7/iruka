import { locale, t } from '../../shared/language';
import { useEffect, useState } from 'react';
import { ExternalLink, Verified } from '../../ui/icons';
import { ApiClientError, createApiClient } from '../../shared/apiClient';
import { Button, Loading, Page } from '../../ui';
import { verifyCheckpoint, type PublicLedger } from './chainLedger';
import './wallet.css';

const api = createApiClient({ getAccessToken: async () => null });
type Check = 'checking' | 'ok' | 'fail' | 'offline';
/** Open to everyone: the pearl ledger's checkpoints, and a check against the chain that does not go through our server. */
export default function LedgerPage() {
  const [data, setData] = useState<PublicLedger | null>(null),
    [error, setError] = useState(''),
    [round, setRound] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    api.request<PublicLedger>('/api/ledger').then(
      (response) => {
        if (active) setData(response.data);
      },
      (reason) => {
        if (active)
          setError(
            reason instanceof ApiClientError ? reason.message : t('장부 기록을 불러오지 못했어요.'),
          );
      },
    );
    return () => {
      active = false;
    };
  }, [round]);
  return (
    <Page
      title={t('공개 장부')}
      description={t('펄 사용 내역과 작가 정산을 나중에 바꾸면 드러나게 남긴 기록이에요.')}
    >
      {error ? (
        <div role="alert">
          <p>{error}</p>
          <Button variant="secondary" onClick={() => setRound((value) => value + 1)}>
            {t('다시 불러오기')}
          </Button>
        </div>
      ) : data ? (
        <LedgerView data={data} />
      ) : (
        <Loading>{t('장부 기록을 불러오는 중…')}</Loading>
      )}
    </Page>
  );
}
export function LedgerView({ data }: { data: PublicLedger }) {
  const [checks, setChecks] = useState<Record<number, Check>>({});
  async function check(item: PublicLedger['checkpoints'][number]) {
    const mark = (value: Check) => setChecks((current) => ({ ...current, [item.index]: value }));
    mark('checking');
    mark(
      await verifyCheckpoint(data.contract, item).then(
        (same) => (same ? 'ok' : 'fail'),
        () => 'offline',
      ),
    );
  }
  const label = {
    checking: t('확인 중…'),
    fail: t('체인과 달라요 · 다시 확인'),
    offline: t('체인 연결 실패 · 다시 시도'),
  };
  return (
    <>
      <ul className="ledger-notes">
        <li>
          {t(
            '새 내역을 한 시간 단위로 묶어 요약값을 BNB Smart Chain 테스트넷에 기록해요. 나중에 내역을 바꾸면 요약값이 달라져요.',
          )}
        </li>
        <li>
          <b>{t('체인과 대조')}</b>
          {t('를 누르면 내 브라우저가 체인에서 직접 읽은 값과 비교해요.')}
        </li>
        <li>
          {t(
            '누가 어떤 작품에 펄을 썼는지는 나오지 않아요. 내 내역은 내 펄에서, 작가 정산은 스튜디오에서 확인할 수 있어요.',
          )}
        </li>
        <li>{t('지금은 테스트넷이라 여기 기록된 코인과 정산에는 금전 가치가 없어요.')}</li>
      </ul>
      <p className="ledger-contract">
        {t('기록 {value}개 ·', { value: data.total.toLocaleString(locale()) })}{' '}
        <a href={`${data.explorerUrl}/address/${data.contract}`} target="_blank" rel="noreferrer">
          {t('컨트랙트 {value}…{value2}', {
            value: data.contract.slice(0, 6),
            value2: data.contract.slice(-4),
          })}
          <ExternalLink size={12} />
        </a>
      </p>
      {!data.checkpoints.length ? (
        <p>{t('아직 체인에 기록된 내역이 없어요.')}</p>
      ) : (
        <ul className="credit-history">
          {data.checkpoints.map((item) => {
            const state = checks[item.index];
            return (
              <li key={item.index}>
                <div>
                  <strong>
                    {t('{value}번째 기록 · 내역 {value2}건', {
                      value: item.index + 1,
                      value2: item.leafCount.toLocaleString(locale()),
                    })}
                  </strong>
                  <time dateTime={item.createdAt}>
                    {new Intl.DateTimeFormat(locale(), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      timeZone: 'Asia/Seoul',
                    }).format(new Date(item.createdAt))}{' '}
                    ·{' '}
                    <a href={item.explorerUrl} target="_blank" rel="noreferrer">
                      {t('거래 보기')}
                      <ExternalLink size={11} />
                    </a>
                  </time>
                </div>
                <div className="credit-entry-value">
                  {state === 'ok' ? (
                    <span role="status" className="entry-verify entry-verify--ok">
                      <Verified size={12} />
                      {t('체인과 같아요')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={`entry-verify${state === 'fail' || state === 'offline' ? ' entry-verify--fail' : ''}`}
                      disabled={state === 'checking'}
                      onClick={() => void check(item)}
                    >
                      <Verified size={12} />
                      {state ? label[state] : t('체인과 대조')}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
