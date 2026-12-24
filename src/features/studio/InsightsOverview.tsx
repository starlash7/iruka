import { t } from '../../shared/language';
import { useEffect, useMemo, useState } from 'react';
import { getAccessToken } from '@privy-io/react-auth';
import { BarChart3 } from 'lucide-react';
import { createApiClient } from '../../shared/apiClient';

interface WorkInsight {
  id: string;
  title: string;
  started: number;
  talked: number;
  finished: number;
  stops: number[];
}
const sum = (rows: WorkInsight[], key: 'started' | 'talked' | 'finished') =>
  rows.reduce((total, row) => total + row[key], 0);
/** Where most unfinished conversations stopped, by episodes finished; null when none did. */
function worstStop(stops: number[]) {
  const most = Math.max(0, ...stops),
    seen = stops.indexOf(most);
  return most ? `${seen ? t('회차 {seen}개 본 뒤', { seen }) : t('첫 회차 도중')} (${most})` : null;
}
/** All published works at a glance: conversations started, talked in, finished, and where the rest stopped. */
export function InsightsOverview({ enabled }: { enabled: boolean }) {
  const api = useMemo(
    () =>
      createApiClient({
        getAccessToken: () => (enabled ? getAccessToken() : Promise.resolve(null)),
      }),
    [enabled],
  );
  const [rows, setRows] = useState<WorkInsight[] | null>(null);
  useEffect(() => {
    let active = true;
    api.request<WorkInsight[]>('/api/studio/insights').then(
      (r) => {
        if (active) setRows(r.data);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [api]);
  return rows?.length ? <InsightsTable rows={rows} /> : null;
}
export function InsightsTable({ rows }: { rows: WorkInsight[] }) {
  const played = rows.filter((row) => row.started);
  return (
    <details className="studio-insights">
      <summary>
        <BarChart3 size={16} aria-hidden="true" />
        {t('전체 통계')}{' '}
        <span>
          {t('시작 {value} · 결말 {value2}', {
            value: sum(rows, 'started'),
            value2: sum(rows, 'finished'),
          })}
        </span>
      </summary>
      {!played.length ? (
        <p className="studio-help">{t('아직 시작된 대화가 없어요.')}</p>
      ) : (
        <>
          <table className="studio-overview">
            <thead>
              <tr>
                <th scope="col">{t('작품')}</th>
                <th scope="col">{t('시작')}</th>
                <th scope="col">{t('대화')}</th>
                <th scope="col">{t('결말')}</th>
                <th scope="col">{t('가장 많이 멈춘 곳')}</th>
              </tr>
            </thead>
            <tbody>
              {played.map((row) => (
                <tr key={row.id}>
                  <th scope="row">
                    <a href={`/studio/${encodeURIComponent(row.id)}`}>{row.title}</a>
                  </th>
                  <td>{row.started}</td>
                  <td>{row.talked}</td>
                  <td>{row.finished}</td>
                  <td>{worstStop(row.stops) ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="studio-help">
            {t(
              '대화 수 기준이에요. 시작은 대화방을 연 것, 대화는 메시지를 한 번 이상 보낸 것이에요. 내가 해 본 대화도 들어 있고, 지운 대화는 빠져요.',
            )}
          </p>
        </>
      )}
    </details>
  );
}
