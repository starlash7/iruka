import { useEffect, useState } from 'react';
import { t } from '../../shared/language';
import { loadGuestTrial } from '../auth/guestSession';

/** What Iruka is, for someone who is not signed in. The trial is mentioned only while the server gives one out. */
export function HomeIntro() {
  const [trial, setTrial] = useState(false);
  useEffect(() => {
    let active = true;
    void loadGuestTrial().then(({ state }) => active && setTrial(state === 'offer'));
    return () => {
      active = false;
    };
  }, []);
  return (
    <>
      <h1 className="home-intro">{t('내 선택으로 결말까지 가는 이야기')}</h1>
      <p className="home-lead">
        {t('AI 캐릭터와 대화하며 이야기를 이끌어 보세요.')}
        {trial && ` ${t('로그인 없이 바로 해 볼 수 있어요.')}`}
      </p>
    </>
  );
}
