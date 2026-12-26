import { t } from '../../shared/language';
import { useEffect, useState } from 'react';
import { Lock, Trophy } from '../../ui/icons';
import { ReaderSession } from './ReaderSession';
import { storyArt } from '../media/storyArt';
import { useReader } from './ReaderProvider';
import type { EndingCollection } from './readerApi';

/** Ending slots for this work: reached endings by title, the rest locked as ???. */
export function WorkEndings({
  workId,
  count,
  coverUrl,
  authEnabled,
}: {
  coverUrl?: string | null;
  workId: string;
  count: number;
  authEnabled: boolean;
}) {
  if (count < 1) return null;
  return (
    <section className="reader-detail-section" id="work-endings">
      <ReaderSession enabled={authEnabled}>
        {(session) => (
          <Slots
            key={session.identity ?? 'guest'}
            workId={workId}
            count={count}
            coverUrl={coverUrl}
            ready={session.ready}
            signedIn={!!session.identity}
          />
        )}
      </ReaderSession>
    </section>
  );
}
function Slots({
  workId,
  count,
  coverUrl,
  ready,
  signedIn,
}: {
  coverUrl?: string | null;
  workId: string;
  count: number;
  ready: boolean;
  signedIn: boolean;
}) {
  const { api } = useReader();
  const [data, setData] = useState<EndingCollection | null>(null);
  // Before the login is known the answer would be thrown away and asked again.
  useEffect(() => {
    if (!ready) return;
    let active = true;
    api
      .getEndings(workId)
      .then((value) => {
        if (active) setData(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [api, workId, ready]);
  const slots =
    data?.endings ??
    Array.from({ length: count }, (_, n) => ({ id: String(n), title: null, reached: false }));
  return (
    <>
      <h2>
        {t('엔딩 모음')}{' '}
        <span className="work-episodes-count">
          {data?.reached ?? 0} / {data?.total ?? count}
        </span>
      </h2>
      <ul className="work-endings">
        {slots.map((slot, index) => (
          <li key={slot.id} className={slot.reached ? 'is-reached' : undefined}>
            {coverUrl && (
              <img className="work-ending-art" {...storyArt(coverUrl, 240)} alt="" loading="lazy" />
            )}
            {slot.reached ? (
              <Trophy size={18} aria-hidden="true" />
            ) : (
              <Lock size={18} aria-hidden="true" />
            )}
            <span>{t('엔딩 {value}', { value: index + 1 })}</span>
            <strong>{slot.reached ? slot.title : '???'}</strong>
          </li>
        ))}
      </ul>
      <p className="work-endings-note">
        {signedIn
          ? t('다른 선택을 하면 다른 엔딩을 볼 수 있어요.')
          : t('로그인하면 내가 본 엔딩이 여기에 모여요.')}
      </p>
    </>
  );
}
