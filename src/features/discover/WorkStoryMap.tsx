import { t } from '../../shared/language';
import { useEffect, useState } from 'react';
import { GitBranch, Flag, Check } from 'lucide-react';
import type { Episode } from '../../shared/episodes';
import { ReaderSession } from './ReaderSession';
import { useReader } from './ReaderProvider';

/** Episode map: every episode in order, decision points with where each option leads, and what this reader has already seen. */
export function WorkStoryMap({
  workId,
  episodes,
  authEnabled,
}: {
  workId: string;
  episodes: Episode[];
  authEnabled: boolean;
}) {
  if (!episodes.length) return null;
  return (
    <section className="reader-detail-section" id="work-episodes">
      <ReaderSession enabled={authEnabled}>
        {(session) => (
          <MapBody
            key={session.identity ?? 'guest'}
            workId={workId}
            episodes={episodes}
            signedIn={!!session.identity}
          />
        )}
      </ReaderSession>
    </section>
  );
}
function MapBody({
  workId,
  episodes,
  signedIn,
}: {
  workId: string;
  episodes: Episode[];
  signedIn: boolean;
}) {
  const { api } = useReader();
  const [visited, setVisited] = useState<{ episodes: string[]; options: string[] }>({
    episodes: [],
    options: [],
  });
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    api
      .getEndings(workId)
      .then((value) => {
        if (active && value.visited) setVisited(value.visited);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [api, workId, signedIn]);
  const number = (id?: string | null) => (id ? episodes.findIndex((e) => e.id === id) + 1 : 0);
  const routes = episodes.filter((e) => e.choice?.options.length).length;
  return (
    <>
      <h2>
        {t('회차')}{' '}
        <span className="work-episodes-count">
          {t('{length}화', { length: episodes.length })}
          {routes ? t(' · 갈림길 {routes}곳', { routes }) : ''}
        </span>
      </h2>
      <ol className="work-episodes">
        {episodes.map((episode, index) => {
          const seen = visited.episodes.includes(episode.id);
          return (
            <li key={episode.id} className={seen ? 'is-seen' : undefined}>
              <span>
                {seen ? <Check size={12} aria-label={t('본 회차')} /> : null}
                {t('{value}화', { value: index + 1 })}
              </span>
              <div>
                <strong>
                  {episode.title}
                  {episode.final && (
                    <em className="work-episode-final">
                      <Flag size={11} aria-hidden="true" />
                      {t('엔딩')}
                    </em>
                  )}
                </strong>
                {episode.goal && <p>{episode.goal}</p>}
                {!!episode.choice?.options.length && (
                  <div className="work-episode-choice">
                    <p>
                      <GitBranch size={13} aria-hidden="true" />
                      {episode.choice.prompt || t('갈림길')}
                    </p>
                    <ul>
                      {episode.choice.options.map((option) => {
                        const picked = visited.options.includes(option.id);
                        const to = number(option.next) || (episode.final ? 0 : index + 2);
                        return (
                          <li key={option.id} className={picked ? 'is-picked' : undefined}>
                            <span>
                              {picked ? t('선택함 · ') : ''}
                              {option.label}
                            </span>
                            <b>
                              {to && to <= episodes.length ? t('→ {to}화', { to }) : t('→ 엔딩')}
                            </b>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {signedIn && (
        <p className="work-endings-note">{t('체크된 회차와 선택은 내가 플레이한 기록이에요.')}</p>
      )}
    </>
  );
}
