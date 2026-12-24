import { locale, t } from '../../shared/language';
import { PearlIcon } from '../../ui/PearlIcon';
import { useReader } from './ReaderProvider';
import { useResource } from './useResource';
import { ReaderSession } from './ReaderSession';
/** Signed-in header balance, linking to the credit history. Hidden while loading or on error: no placeholder number. */
export function HeaderCredits() {
  return (
    <ReaderSession>
      {(session) => (session.identity ? <Balance key={session.identity} /> : null)}
    </ReaderSession>
  );
}
function Balance() {
  const { api, href } = useReader();
  const balance = useResource(() => api.getBalance(), [api]);
  if (!balance.data) return null;
  const amount = balance.data.available.toLocaleString(locale());
  return (
    <a
      className="reader-credits"
      href={href('/credits')}
      aria-label={t('펄 {amount}개', { amount })}
    >
      <PearlIcon size={16} />
      {amount}
    </a>
  );
}
