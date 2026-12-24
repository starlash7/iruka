import { t } from '../../shared/language';
import { useEffect, useState, type ReactNode } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { Button } from '../../ui';
import { useReader } from '../discover/ReaderProvider';
import { useReaderLogin } from '../discover/useReaderLogin';
import { loadGuestTrial, readGuest, startGuestTrial, type GuestTrial } from '../auth/guestSession';

/** `trialLogin` is set while reading without a login: the way out when the trial runs out. */
type Render = (access: { trialLogin?: () => void }) => ReactNode;
export function StartChatAccess({
  authEnabled,
  children,
  onLoginPending,
}: {
  authEnabled: boolean;
  children: Render;
  onLoginPending: (pending: boolean) => void;
}) {
  const { development } = useReader();
  if (development) return <>{children({})}</>;
  if (!authEnabled) return <p role="status">{t('로그인 설정이 필요해요.')}</p>;
  return <AuthenticatedStart onLoginPending={onLoginPending}>{children}</AuthenticatedStart>;
}

function AuthenticatedStart({
  children,
  onLoginPending,
}: {
  children: Render;
  onLoginPending: (pending: boolean) => void;
}) {
  const { ready, authenticated, user } = usePrivy();
  const [error, setError] = useState('');
  const [trial, setTrial] = useState<GuestTrial | null>(null);
  const [starting, setStarting] = useState(false);
  const signedOut = ready && !authenticated;
  useEffect(() => {
    if (!signedOut) return;
    let active = true;
    void loadGuestTrial().then((value) => {
      if (active) setTrial(value);
    });
    return () => {
      active = false;
    };
  }, [signedOut]);
  const openLogin = useReaderLogin({
    next:
      typeof window === 'undefined'
        ? '/account'
        : `${window.location.pathname}?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(window.location.search)), start: '1' })}`,
    onError: () => {
      setError(t('로그인하지 못했어요. 다시 시도해 주세요.'));
      onLoginPending(false);
    },
  });
  const login = () => {
    setError('');
    onLoginPending(true);
    openLogin();
  };
  async function tryFirst() {
    setError('');
    setStarting(true);
    try {
      await startGuestTrial();
      setTrial({ state: 'active' });
    } catch (error) {
      setError(error instanceof Error ? error.message : t('체험을 시작하지 못했어요.'));
    }
    setStarting(false);
  }
  // The login never waits for the trial check; only a browser already holding a pass does.
  if (!ready || (authenticated && !user) || (signedOut && !trial && readGuest()))
    return <p role="status">{t('로그인 확인 중…')}</p>;
  if (authenticated) return <>{children({})}</>;
  if (trial?.state === 'active') return <>{children({ trialLogin: login })}</>;
  return (
    <SignedOutStart
      turns={trial?.state === 'offer' ? trial.turns : 0}
      starting={starting}
      error={error}
      onLogin={login}
      onTry={() => void tryFirst()}
    />
  );
}
/** `turns` is 0 when trials are off or used up; then only the login is offered. */
export function SignedOutStart({
  turns,
  starting,
  error,
  onLogin,
  onTry,
}: {
  turns: number;
  starting: boolean;
  error: string;
  onLogin: () => void;
  onTry: () => void;
}) {
  return (
    <div className="reader-start">
      <p>{t('로그인하고 이야기를 시작해 보세요.')}</p>
      <Button onClick={onLogin}>{t('로그인')}</Button>
      {turns > 0 && (
        <>
          <Button variant="secondary" disabled={starting} onClick={onTry}>
            {starting ? t('준비하는 중…') : t('로그인 없이 {turns}번 대화해 보기', { turns })}
          </Button>
          <p className="chat-ai-notice">
            {t(
              '체험 대화는 30일 동안 보관해요. 그 안에 이 브라우저에서 로그인하면 내 대화로 옮겨져요.',
            )}
          </p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
