import { t } from '../../shared/language';
import { useEffect, useRef, useState } from 'react';
import { useLogin, useLoginWithOAuth, usePrivy } from '@privy-io/react-auth';
import { LoginCard } from './LoginCard';
import { safeLoginReturn } from './loginRedirect';

type Busy = 'google' | 'wallet' | null;
export function PrivyLogin() {
  const { ready, authenticated, user } = usePrivy();
  const [error, setError] = useState(''),
    [busy, setBusy] = useState<Busy>(null);
  const pending = useRef(false),
    initiated = useRef(false),
    returned = useRef(false);
  const oauth = useLoginWithOAuth({
    onError: () => {
      pending.current = false;
      setBusy(null);
      setError(t('Google 로그인이 취소되었거나 연결하지 못했어요. 다시 시도해 주세요.'));
    },
  });
  // Privy's own window lists the wallets and asks for the signature. Closing it is not an error.
  const { login } = useLogin({
    onError: (code) => {
      pending.current = false;
      setBusy(null);
      if (code !== 'exited_auth_flow')
        setError(t('지갑으로 로그인하지 못했어요. 다시 시도해 주세요.'));
    },
  });
  useEffect(() => {
    if (!ready || !authenticated || !user || returned.current) return;
    if (window.location.pathname !== '/login' && !initiated.current) return;
    returned.current = true;
    const next = safeLoginReturn(new URLSearchParams(window.location.search).get('next'));
    window.location.replace(next);
  }, [ready, authenticated, user]);
  const disabled = !ready || authenticated || !!busy || oauth.loading;
  async function google() {
    if (pending.current || disabled) return;
    pending.current = true;
    initiated.current = true;
    setBusy('google');
    setError('');
    try {
      await oauth.initOAuth({ provider: 'google' });
    } catch {
      pending.current = false;
      setBusy(null);
      setError(t('Google에 연결하지 못했어요. 다시 시도해 주세요.'));
    }
  }
  function wallet() {
    if (pending.current || disabled) return;
    pending.current = true;
    initiated.current = true;
    setBusy('wallet');
    setError('');
    login({ loginMethods: ['wallet'], walletChainType: 'ethereum-only' });
  }
  return (
    <LoginCard
      disabled={disabled}
      busy={busy ?? (oauth.loading ? 'google' : null)}
      message={
        !ready ? t('로그인 준비 중…') : authenticated ? t('내 이야기로 이동 중…') : undefined
      }
      error={error || undefined}
      onGoogle={() => void google()}
      onWallet={wallet}
    />
  );
}
