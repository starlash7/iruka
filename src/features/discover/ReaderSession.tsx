import { t } from '../../shared/language';
import { useEffect, useState, type ReactNode } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useReader } from './ReaderProvider';
import { useReaderLogin } from './useReaderLogin';
import { claimGuestTrial, readGuest } from '../auth/guestSession';

/** `guest`: nobody is signed in, but this browser holds a trial that can read its own conversations. */
type Session = {
  ready: boolean;
  identity: string | null;
  guest?: boolean;
  login?: () => void;
  error?: string;
};
type Props = { children: (session: Session) => ReactNode; enabled?: boolean };
export function ReaderSession({
  children,
  enabled = !!import.meta.env.VITE_PRIVY_APP_ID?.trim(),
}: Props) {
  const { development } = useReader();
  if (development) return <>{children({ ready: true, identity: 'development' })}</>;
  if (!enabled) return <>{children({ ready: true, identity: null })}</>;
  return <PrivySession>{children}</PrivySession>;
}
function PrivySession({ children }: Pick<Props, 'children'>) {
  const { ready, authenticated, user } = usePrivy();
  const { href } = useReader();
  const [error, setError] = useState('');
  const [claimed, setClaimed] = useState(false);
  const signedIn = ready && authenticated && !!user,
    claiming = signedIn && !claimed && !!readGuest();
  // Conversations from the trial get new ids in the account, so an open one moves to its new address.
  useEffect(() => {
    if (!claiming) return;
    let active = true;
    void claimGuestTrial().then((chats) => {
      const moved = chats.find((chat) => window.location.pathname === `/chat/${chat.from}`);
      if (moved) window.location.replace(href(`/chat/${moved.to}`));
      else if (active) setClaimed(true);
    });
    return () => {
      active = false;
    };
  }, [claiming]);
  const login = useReaderLogin({
    onError: () => setError(t('로그인하지 못했어요. 다시 시도해 주세요.')),
  });
  return (
    <>
      {children({
        ready: ready && (!authenticated || signedIn) && !claiming,
        identity: signedIn && !claiming ? user.id : null,
        guest: ready && !authenticated && !!readGuest(),
        login,
        error,
      })}
    </>
  );
}
