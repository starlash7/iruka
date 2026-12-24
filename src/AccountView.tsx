import { t } from './shared/language';
import type { User } from '@privy-io/react-auth';

import { ReaderAccountArt } from './features/discover/ReaderIdentity';

export type AccountViewProps = {
  walletPanel?: import('react').ReactNode;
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
  walletPanel,
}: AccountViewProps) {
  if (!ready || (authenticated && !user)) {
    return (
      <button disabled type="button">
        {t('계정 확인 중…')}
      </button>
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
            {user.wallet?.address && !walletPanel && (
              <>
                <dt>{t('연결된 지갑')}</dt>
                <dd style={{ overflowWrap: 'anywhere' }}>{user.wallet.address}</dd>
              </>
            )}
          </dl>
          {walletPanel}
          <button
            className="iruka-secondary-button"
            disabled={busy}
            onClick={onLogout}
            type="button"
          >
            {busy ? t('로그아웃 중…') : t('로그아웃')}
          </button>
        </>
      ) : (
        <>
          <p>{t('Google 또는 지갑으로 로그인')}</p>
          <button className="iruka-action-button" onClick={onLogin} type="button">
            {t('로그인')}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
