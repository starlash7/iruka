import { t } from '../../shared/language';
import { AuthActions } from '../../AuthActions';
import { Page } from '../../ui';
import type { RoutePageProps } from '../../routes/paths';
import { usePrivy } from '@privy-io/react-auth';
import { MyProfile } from './profile/MyProfile';
import { AccountWithdrawal } from './AccountWithdrawal';

export default function AccountPage({ authEnabled = false }: RoutePageProps) {
  return (
    <Page title={t('내 계정')}>
      {authEnabled ? <AuthenticatedAccount /> : <AuthActions enabled={false} />}
    </Page>
  );
}
function AuthenticatedAccount() {
  const { ready, authenticated, user } = usePrivy();
  // Privy restores the session asynchronously; until it settles, hold the profile's shape instead of flashing the login screen.
  if (!ready || (authenticated && !user))
    return (
      <div className="my-profile my-profile--loading" role="status" aria-label={t('계정 확인 중')}>
        <div className="my-profile-cover" />
        <div className="my-profile-skeleton">
          <span />
          <span />
        </div>
      </div>
    );
  if (!authenticated || !user) return <AuthActions enabled />;
  return (
    <>
      <MyProfile key={user.id} identity={user.id} googleName={user.google?.name} />
      <div className="profile-footer">
        <AccountWithdrawal />
      </div>
    </>
  );
}
