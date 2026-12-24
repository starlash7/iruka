import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Database } from '../db/index.ts';
import type { TokenVerifier } from '../core/auth.ts';
import { authenticateRequest } from '../core/auth.ts';
import { getOrCreateUser } from '../core/accounts.ts';
import { eraseAccount } from '../core/accountErasure.ts';
import { ApiError } from '../core/errors.ts';
import { jsonResponse, readJson, requireText } from '../core/http.ts';
import { appendEntry } from '../credits/ledger.ts';
import { copyChat } from '../chat/conversations.ts';

export interface GuestOptions {
  /** Signs guest tokens. Changing it ends every running trial. */
  secret: string;
  /** New trials per KST day across the whole service: the ceiling on what trials can cost. */
  dailyLimit: number;
}
export const guestTurns = 5;
// Stopped and failed replies give the pearls back but still cost a model call, so requests are capped too.
const guestLimits = { requests: 10, chats: 3, perAddress: 3, messageLength: 1000, keepDays: 30 };
const prefix = 'guest.',
  didPrefix = 'did:privy:guest:',
  grantKey = 'grant:guest-trial';
const needLogin = () => new ApiError('UNAUTHORIZED', '로그인이 필요해요.');
export const isGuestRequest = (request: Request) =>
  !!request.headers.get('authorization')?.startsWith(`Bearer ${prefix}`);
const kstDay = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
/** One IPv6 customer usually holds a whole /64, so its addresses count as one. */
function addressKey(value: string | null) {
  const ip = value?.trim() || 'unknown';
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.toLowerCase().split('::'),
    left = head ? head.split(':') : [],
    right = tail ? tail.split(':') : [];
  return [
    ...left,
    ...(tail === undefined ? [] : Array(Math.max(0, 8 - left.length - right.length)).fill('0')),
    ...right,
  ]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ''))
    .join(':');
}
/** Trial reading without a login. A guest is a user row with a signed token and a one-time grant; it can only talk.
 * Everything else asks for a login, and logging in moves the conversations into the account. */
export function createGuestService({
  db,
  verifyToken,
  turnCredits,
  options,
}: {
  db: Database;
  verifyToken: TokenVerifier;
  turnCredits: number;
  options: GuestOptions;
}) {
  // In memory on purpose: visitor addresses are never written down. A restart resets it; the daily limit is in the database.
  let day = '';
  const used = new Map<string, number>();
  const addressUse = (key: string) => {
    if (day !== kstDay()) {
      day = kstDay();
      used.clear();
    }
    return used.get(key) ?? 0;
  };
  const sign = (id: string) =>
    createHmac('sha256', options.secret).update(`iruka-guest:${id}`).digest('base64url');
  const issuedToday = async (tx: Database) =>
    Number(
      (
        await tx.query<{ n: string }>(
          "SELECT count(*)::text AS n FROM credit_ledger WHERE idempotency_key=$1 AND created_at>=date_trunc('day',now() AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul'",
          [grantKey],
        )
      ).rows[0].n,
    );
  async function guestUser(token: string) {
    const match = /^guest\.([0-9a-f-]{36})\.([\w-]{43})$/.exec(token);
    if (!match) throw needLogin();
    if (!timingSafeEqual(Buffer.from(sign(match[1])), Buffer.from(match[2]))) throw needLogin();
    // A claimed or expired guest has lost this id, so its token stops working.
    const did = didPrefix + match[1],
      row = (
        await db.query<{ id: string }>(
          'SELECT id FROM users WHERE privy_did=$1 AND deleted_at IS NULL',
          [did],
        )
      ).rows[0];
    if (!row) throw needLogin();
    return { id: row.id, did };
  }
  async function issue(address: string) {
    if (addressUse(address) >= guestLimits.perAddress)
      throw new ApiError(
        'RATE_LIMITED',
        '오늘 체험을 모두 사용했어요. 로그인하면 계속할 수 있어요.',
      );
    // Counted before the insert so simultaneous requests cannot slip through.
    used.set(address, addressUse(address) + 1);
    const id = randomUUID();
    try {
      await db.transaction(async (tx) => {
        await tx.query('SELECT pg_advisory_xact_lock(20261222)');
        if ((await issuedToday(tx)) >= options.dailyLimit)
          throw new ApiError(
            'RATE_LIMITED',
            '오늘 준비한 체험이 모두 끝났어요. 로그인하면 계속할 수 있어요.',
          );
        const user = await getOrCreateUser(tx, didPrefix + id);
        await appendEntry(tx, {
          userId: user.id,
          kind: 'grant',
          amount: guestTurns * turnCredits,
          key: grantKey,
        });
      });
    } catch (error) {
      used.set(address, addressUse(address) - 1);
      throw error;
    }
    return { token: `${prefix}${id}.${sign(id)}`, turns: guestTurns };
  }
  async function claim(token: string, userId: string) {
    // Not 401: the caller's own login is fine, so the client must be able to tell the two apart.
    const gone = () => new ApiError('NOT_FOUND', '옮길 체험 대화가 없어요.'),
      guest = await guestUser(token).catch(() => {
        throw gone();
      });
    return db.transaction(async (tx) => {
      // Two tabs can claim at once; the second finds the guest already gone.
      if (
        !(
          await tx.query('SELECT 1 FROM users WHERE id=$1 AND deleted_at IS NULL FOR UPDATE', [
            guest.id,
          ])
        ).rows.length
      )
        throw gone();
      const { rows } = await tx.query<{ id: string; leaf: string }>(
        `SELECT c.id,s.active_message_id AS leaf FROM chats c JOIN chat_state s ON s.chat_id=c.id
     WHERE c.user_id=$1 AND s.deleted_at IS NULL AND s.active_message_id IS NOT NULL AND EXISTS(SELECT 1 FROM messages m WHERE m.chat_id=c.id AND m.role='user' AND m.deleted_at IS NULL) ORDER BY c.created_at`,
        [guest.id],
      );
      const chats: Array<{ from: string; to: string }> = [];
      for (const row of rows)
        chats.push({
          from: row.id,
          to: await copyChat(tx, {
            fromUserId: guest.id,
            chatId: row.id,
            messageId: row.leaf,
            toUserId: userId,
          }),
        });
      await eraseAccount(tx, guest.id);
      return { chats };
    });
  }
  return {
    verifyToken: async (token: string) =>
      token.startsWith(prefix) ? { privyDid: (await guestUser(token)).did } : verifyToken(token),
    /** Deny by default: a new endpoint is closed to guests until it is listed here. */
    async admit(request: Request, path: string) {
      const method = request.method,
        chat = /^\/api\/chats(\/|$)/.test(path);
      const open =
        chat ||
        (method === 'GET' &&
          (path === '/api/me/credits' ||
            path === '/api/me/personas' ||
            /^\/api\/(works|discover)(\/|$)/.test(path)));
      const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
      if (!open || !token) throw needLogin();
      const guest = await guestUser(token);
      if (method !== 'POST') return;
      // A record of the story is a model call; trials are too short to need one.
      if (path.endsWith('/summaries')) throw needLogin();
      if (
        (path === '/api/chats' || path.endsWith('/branch')) &&
        (await db.query('SELECT 1 FROM chats WHERE user_id=$1', [guest.id])).rows.length >=
          guestLimits.chats
      )
        throw new ApiError('RATE_LIMITED', '로그인하면 새 이야기를 더 시작할 수 있어요.');
      if (path.endsWith('/turns')) {
        const { content } = await readJson(request.clone());
        if (typeof content === 'string' && content.length > guestLimits.messageLength)
          throw new ApiError(
            'INVALID_REQUEST',
            `체험에서는 한 번에 ${guestLimits.messageLength.toLocaleString()}자까지 보낼 수 있어요.`,
          );
        const { rows } = await db.query<{ status: string }>(
          'SELECT status FROM turn_requests WHERE user_id=$1',
          [guest.id],
        );
        if (
          rows.length >= guestLimits.requests ||
          rows.filter((row) => row.status === 'succeeded').length >= guestTurns
        )
          throw new ApiError('FORBIDDEN', '체험이 끝났어요. 로그인하면 이어서 할 수 있어요.');
      }
    },
    async handle(request: Request, path: string, requestId: string) {
      if (path === '/api/guest' && request.method === 'GET')
        return jsonResponse(
          {
            turns: guestTurns,
            available:
              addressUse(addressKey(request.headers.get('x-iruka-client-ip'))) <
                guestLimits.perAddress && (await issuedToday(db)) < options.dailyLimit,
          },
          requestId,
        );
      if (path === '/api/guest' && request.method === 'POST')
        return jsonResponse(
          await issue(addressKey(request.headers.get('x-iruka-client-ip'))),
          requestId,
          201,
        );
      if (path === '/api/guest/claim' && request.method === 'POST') {
        const user = await getOrCreateUser(
          db,
          (await authenticateRequest(request, verifyToken)).privyDid,
        );
        return jsonResponse(
          await claim(requireText((await readJson(request)).token, 200), user.id),
          requestId,
        );
      }
      throw new ApiError('NOT_FOUND', '경로를 찾을 수 없어요.');
    },
    /** Trials nobody claimed are erased like a withdrawn account. */
    async maintain() {
      const { rows } = await db.query<{ id: string }>(
        `SELECT id FROM users WHERE privy_did LIKE '${didPrefix}%' AND created_at<now()-make_interval(days=>$1) LIMIT 100`,
        [guestLimits.keepDays],
      );
      for (const row of rows)
        await eraseAccount(db, row.id).catch(() =>
          console.error('Guest cleanup failed; retrying next cycle'),
        );
    },
  };
}
