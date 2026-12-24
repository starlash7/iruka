import { t } from '../../shared/language';
import { useState } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import type { Hex } from 'viem';
import type { CreditHistoryEntry } from '../../../server/credits/index';
import { verifyEntry, type EntryProof } from './chainLedger';

type Request = <T>(path: string, init?: RequestInit) => Promise<{ data: T }>;
type State =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'verified'; url: string }
  | { state: 'failed' };
/** Per-entry on-chain proof: anchored entries can be checked in the browser against the on-chain root. */
export function EntryVerify({ entry, request }: { entry: CreditHistoryEntry; request: Request }) {
  const [status, setStatus] = useState<State>({ state: 'idle' });
  if (entry.verification !== 'anchored')
    return <span className="entry-verify entry-verify--pending">{t('기록 대기')}</span>;
  async function verify() {
    setStatus({ state: 'checking' });
    try {
      const { data } = await request<{ contract: Hex; items: EntryProof[] }>(
        `/api/credits/proofs?entry=${entry.id}`,
      );
      const results = await Promise.all(data.items.map((item) => verifyEntry(data.contract, item)));
      setStatus(
        data.items.length && results.every(Boolean)
          ? { state: 'verified', url: data.items[0].checkpoint.explorerUrl }
          : { state: 'failed' },
      );
    } catch {
      setStatus({ state: 'failed' });
    }
  }
  if (status.state === 'verified')
    return (
      <a
        className="entry-verify entry-verify--ok"
        href={status.url}
        target="_blank"
        rel="noreferrer"
      >
        <ShieldCheck size={12} />
        {t('기록 확인됨')}
        <ExternalLink size={11} />
      </a>
    );
  if (status.state === 'failed')
    return (
      <button className="entry-verify entry-verify--fail" onClick={() => void verify()}>
        {t('확인 실패 · 다시 시도')}
      </button>
    );
  return (
    <button
      className="entry-verify"
      disabled={status.state === 'checking'}
      onClick={() => void verify()}
    >
      <ShieldCheck size={12} />
      {status.state === 'checking' ? t('확인 중…') : t('기록 확인')}
    </button>
  );
}
