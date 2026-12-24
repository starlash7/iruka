import { t } from '../../shared/language';
import { useEffect, useId, useRef, useState } from 'react';
import { LanguageSwitch } from '../../ui/LanguageSwitch';
import { usePrivy } from '@privy-io/react-auth';
import { LogOut, ChevronDown } from 'lucide-react';
import { useTransferBusy } from './account/transferActivity';
import { useReaderLogin } from './useReaderLogin';
import { useReader } from './ReaderProvider';
import { ReaderAvatar } from './ReaderIdentity';
import { useProfile } from '../user/profile/useProfile';
import { getDisplayName } from '../user/profile/displayName';

/** Chain network and wallet linking live only in account settings; the chat header shows the account alone. */
export function ReaderAccountMenu() {
  const { href } = useReader();
  return (
    <>
      {import.meta.env.VITE_PRIVY_APP_ID?.trim() ? (
        <PrivyReaderAccount />
      ) : (
        <a className="reader-login" href={href('/login')}>
          {t('로그인')}
        </a>
      )}
    </>
  );
}
function PrivyReaderAccount() {
  const { href } = useReader();
  const { ready, authenticated, user, logout } = usePrivy();
  const { data: profile } = useProfile(authenticated ? user?.id : undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const login = useReaderLogin({
    onError: () => setError(t('로그인하지 못했어요. 다시 시도해 주세요.')),
  });
  async function signOut() {
    setBusy(true);
    setError('');
    try {
      await logout();
      window.location.assign(href('/account'));
    } catch {
      setError(t('로그아웃하지 못했어요. 다시 시도해 주세요.'));
    } finally {
      setBusy(false);
    }
  }
  if (!ready || (authenticated && !user))
    return (
      <button className="reader-login" disabled>
        {t('확인 중')}
      </button>
    );
  if (!authenticated || !user)
    return (
      <div>
        <button className="reader-login" onClick={login}>
          {t('로그인')}
        </button>
        {error && <span role="alert">{error}</span>}
      </div>
    );
  return (
    <ReaderProfileMenu
      identity={user.id}
      name={getDisplayName(profile?.nickname, user.google?.name)}
      image={profile?.avatar}
      error={error}
      busy={busy}
      onLogout={() => void signOut()}
    />
  );
}
export function ReaderProfileMenu({
  identity,
  name,
  image,
  error,
  busy,
  onLogout,
}: {
  identity: string;
  name: string;
  image?: string | null;
  error?: string;
  busy?: boolean;
  onLogout: () => void;
}) {
  const { href } = useReader();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [settings, setSettings] = useState(false);
  const transferBusy = useTransferBusy();
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div
      className="reader-profile"
      ref={root}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpen(false);
      }}
    >
      <button
        ref={trigger}
        className="reader-profile-trigger"
        aria-label={t('내 계정: {name}', { name })}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <ReaderAvatar identity={identity} image={image} />
      </button>
      <div className="reader-profile-popover" id={id} hidden={!open}>
        <div className="reader-profile-identity">
          <ReaderAvatar identity={identity} image={image} />
          <span>
            <strong>{name}</strong>
          </span>
        </div>
        <a href={href('/account')}>
          <img src="/assets/iruka-icon-account.webp" alt="" />
          {t('내 계정')}
        </a>
        <button aria-expanded={settings} onClick={() => setSettings(!settings)}>
          <img src="/assets/iruka-icon-settings.webp" alt="" />
          {t('설정')}
          <ChevronDown size={16} />
        </button>
        {settings && (
          <div className="reader-profile-settings">
            <a href={href('/favorites')}>{t('찜한 작품')}</a>
            <a href={href('/personas')}>{t('페르소나 관리')}</a>
            <a href={href('/credits')}>{t('내 펄')}</a>
            <LanguageSwitch />
          </div>
        )}
        <button disabled={busy || transferBusy} onClick={onLogout}>
          <LogOut size={20} />
          {busy ? t('로그아웃 중…') : t('로그아웃')}
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
