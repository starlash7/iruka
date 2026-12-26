import { t } from './shared/language';
import type { User } from '@privy-io/react-auth';

import { ReaderAccountArt } from './features/discover/ReaderIdentity';
import { Button } from './ui';

export type AccountViewProps = {
  ready: boolean;
  authenticated: boolean;
  user: Pick<User, 'id' | 'email' | 'google' | 'wallet'> | null;
  busy?: boolean;
  error?: string;
  onLogin: () => void;
  onLogout: () => void;
};

export function AccountView({
  ready,
  authenticated,
  user,
  busy = false,
  error,
  onLogin,
  onLogout,
}: AccountViewProps) {
  if (!ready || (authenticated && !user)) {
    return (
      <Button variant="secondary" disabled>
        {t('계정 확인 중…')}
      </Button>
    );
  }

  return (
    <div className="account-content">
      {!authenticated && <ReaderAccountArt />}
      {authenticated && user ? (
        <>
          <h2>{t('로그인 정보')}</h2>
          <dl>
            <dt>{t('로그인 이름')}</dt>
            <dd>{user.google?.name?.trim() || t('Iruka 사용자')}</dd>
            {(user.email?.address || user.google?.email) && (
              <>
                <dt>{t('이메일')}</dt>
                <dd>{user.email?.address || user.google?.email}</dd>
              </>
            )}
            {user.wallet?.address && (
              <>
                <dt>{t('연결된 지갑')}</dt>
                <dd style={{ overflowWrap: 'anywhere' }}>{user.wallet.address}</dd>
              </>
            )}
          </dl>
          <Button variant="secondary" disabled={busy} onClick={onLogout}>
            {busy ? t('로그아웃 중…') : t('로그아웃')}
          </Button>
        </>
      ) : (
        <>
          <p>{t('Google 또는 지갑으로 로그인')}</p>
          <Button onClick={onLogin}>{t('로그인')}</Button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
