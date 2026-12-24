import { t } from '../../shared/language';
import { useEffect, useMemo, useState } from 'react';
import { getAccessToken } from '@privy-io/react-auth';
import { BarChart3 } from 'lucide-react';
import { createApiClient } from '../../shared/apiClient';
import type { StudioDraft } from './types';
import type { Episode } from '../../shared/episodes';
import type { PublishField } from './PublishReadiness';
import { Button } from '../../ui';

interface Insights {
  plays: number;
  readers: number;
  /** Unfinished conversations by the episode they stopped in. */ stops: Record<string, number>;
  episodes: Record<string, number>;
  options: Record<string, number>;
  endings: Record<string, number>;
}
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
/** The field to look at first: the direction of the episode most conversations stopped in. Null when none stopped in an episode that still exists. */
export function worstStop(
  episodes: readonly Episode[],
  stops: Readonly<Record<string, number>>,
): PublishField | null {
  const counts = episodes.map((episode) => stops[episode.id] ?? 0),
    most = Math.max(0, ...counts),
    at = counts.indexOf(most);
  return most
    ? {
        section: 'episodes',
        field: `episodes.${at}.direction`,
        label: t('{value}화 진행 방향 고치기', { value: at + 1 }),
      }
    : null;
}
/** Creator-only reader insights for a published work: where readers stop, how they choose, which endings they reach. */
export function StudioInsights({
  workId,
  draft,
  enabled,
  ...fix
}: {
  workId: string;
  draft: StudioDraft;
  enabled: boolean;
  onFix: (target: PublishField) => void;
  disabled?: boolean;
}) {
  const api = useMemo(
    () =>
      createApiClient({
        getAccessToken: () => (enabled ? getAccessToken() : Promise.resolve(null)),
      }),
    [enabled],
  );
  const [data, setData] = useState<Insights | null>(null);
  useEffect(() => {
    let active = true;
    api.request<Insights>(`/api/studio/works/${encodeURIComponent(workId)}/insights`).then(
      (r) => {
        if (active) setData(r.data);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [api, workId]);
  return data && <InsightsView data={data} draft={draft} {...fix} />;
}
export function InsightsView({
  data,
  draft,
  onFix,
  disabled,
}: {
  data: Insights;
  draft: StudioDraft;
  onFix: (target: PublishField) => void;
  disabled?: boolean;
}) {
  const episodes = draft.publicSnapshot.episodes ?? [],
    endings = draft.privateConfig.endings,
    worst = worstStop(episodes, data.stops),
    stopped = episodes.reduce((sum, episode) => sum + (data.stops[episode.id] ?? 0), 0);
  return (
    <details className="studio-insights" open>
      <summary>
        <BarChart3 size={16} aria-hidden="true" />
        {t('독자 통계')}{' '}
        <span>
          {t('플레이 {plays} · 독자 {readers}명', { plays: data.plays, readers: data.readers })}
        </span>
      </summary>
      {!data.plays ? (
        <p className="studio-help">{t('아직 플레이한 독자가 없어요.')}</p>
      ) : (
        <div className="studio-insights-body">
          {!!episodes.length && (
            <section>
              <h4>{t('회차 완료율')}</h4>
              {episodes.map((ep, i) => {
                const n = data.episodes[ep.id] ?? 0;
                return (
                  <div className="studio-bar" key={ep.id}>
                    <span>{t('{value}화 {title}', { value: i + 1, title: ep.title })}</span>
                    <i>
                      <em style={{ width: `${percent(n, data.plays)}%` }} />
                    </i>
                    <b>{percent(n, data.plays)}%</b>
                  </div>
                );
              })}
            </section>
          )}
          {worst && (
            <section>
              <h4>{t('독자가 멈춘 곳')}</h4>
              {episodes.map((ep, i) => {
                const n = data.stops[ep.id] ?? 0;
                return (
                  n > 0 && (
                    <div className="studio-bar" key={ep.id}>
                      <span>{t('{value}화 {title}', { value: i + 1, title: ep.title })}</span>
                      <i>
                        <em style={{ width: `${percent(n, stopped)}%` }} />
                      </i>
                      <b>{t('{n}번', { n })}</b>
                    </div>
                  )
                );
              })}
              <p className="studio-help">
                {t(
                  '결말을 보지 않은 대화가 마지막으로 있던 회차예요. 지금 읽는 중인 대화와 내가 해 본 대화도 들어 있어요.',
                )}
              </p>
              <Button variant="secondary" disabled={disabled} onClick={() => onFix(worst)}>
                {worst.label}
              </Button>
            </section>
          )}
          {episodes
            .filter((ep) => ep.choice?.options.length)
            .map((ep) => {
              const total = ep.choice!.options.reduce(
                (sum, o) => sum + (data.options[o.id] ?? 0),
                0,
              );
              return (
                <section key={ep.id}>
                  <h4>{t('갈림길 · {value}', { value: ep.choice!.prompt || ep.title })}</h4>
                  {ep.choice!.options.map((o) => (
                    <div className="studio-bar" key={o.id}>
                      <span>{o.label}</span>
                      <i>
                        <em style={{ width: `${percent(data.options[o.id] ?? 0, total)}%` }} />
                      </i>
                      <b>{percent(data.options[o.id] ?? 0, total)}%</b>
                    </div>
                  ))}
                </section>
              );
            })}
          {!!endings.length && (
            <section>
              <h4>{t('엔딩 도달')}</h4>
              {endings.map((e) => (
                <div className="studio-bar" key={e.id}>
                  <span>{e.title || t('이름 없는 엔딩')}</span>
                  <i>
                    <em style={{ width: `${percent(data.endings[e.id] ?? 0, data.plays)}%` }} />
                  </i>
                  <b>{t('{n}회', { n: data.endings[e.id] ?? 0 })}</b>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </details>
  );
}
