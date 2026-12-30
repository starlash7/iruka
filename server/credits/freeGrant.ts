import type { Database } from '../db/index.ts';
import type { TestCreditsService } from './index.ts';
import { createDailyCounter } from '../security/dailyCounter.ts';

/** Server policy only: never read these values from a request. */
export interface FreeGrant {
  amount: number;
  key: string | (() => string);
  /** Accounts at one address that can receive this grant in a day. Wallet accounts cost nothing to make. */
  perAddress?: number;
  /** Accounts that can receive this grant in total: the ceiling on what free pearls can cost in a day. */
  perKey?: number;
}
/** Gives an account its free pearls once per key. Over a limit it gives nothing; the account still works with the pearls it has. */
export function createFreeGrant(db: Database, credits: TestCreditsService, grant: FreeGrant) {
  const accounts = createDailyCounter(),
    seen = createDailyCounter(),
    alerts = createDailyCounter();
  return async (user: { id: string; privyDid: string }, address: string) => {
    const grantKey = typeof grant.key === 'function' ? grant.key() : grant.key;
    const has = async (sql: string, values: string[]) =>
      (await db.query(sql, values)).rows.length > 0;
    if (
      await has('SELECT 1 FROM credit_ledger WHERE user_id=$1 AND idempotency_key=$2', [
        user.id,
        `grant:${grantKey}`,
      ])
    )
      return;
    // A login withdrawn in the last 24 hours rejoins without a new free grant.
    if (
      await has(
        "SELECT 1 FROM account_erasures WHERE did_hash=encode(sha256(convert_to($1,'UTF8')),'hex') AND erased_at>now()-interval '24 hours' LIMIT 1",
        [user.privyDid],
      )
    )
      return;
    // One page asks for the balance and the history at once; that is still one account.
    const known = seen.get(user.id) > 0;
    if (!known && grant.perAddress && accounts.get(address) >= grant.perAddress) return;
    if (grant.perKey) {
      const { rows } = await db.query<{ n: number }>(
        'SELECT count(*)::int AS n FROM credit_ledger WHERE idempotency_key=$1',
        [`grant:${grantKey}`],
      );
      if (rows[0].n >= grant.perKey) {
        if (!alerts.get(grantKey)) console.error('Free pearl limit reached; new grants paused');
        alerts.add(grantKey);
        return;
      }
    }
    if (!seen.get(user.id)) {
      seen.add(user.id);
      accounts.add(address);
    }
    await credits.grantFreeCredits({ userId: user.id, credits: grant.amount, grantKey });
  };
}
