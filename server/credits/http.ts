import { randomUUID } from 'node:crypto';
import type { Database } from '../db/index.ts';
import { authenticateRequest, type TokenVerifier } from '../core/auth.ts';
import { getOrCreateUser } from '../core/accounts.ts';
import { ApiError } from '../core/errors.ts';
import { jsonResponse, errorResponse, readJson } from '../core/http.ts';
import type { TestCreditsService } from './index.ts';
import type { LedgerChain } from '../chain/client.ts';
import type { createPurchaseService } from '../chain/purchases.ts';
import type { createProofService } from '../chain/checkpoints.ts';

export interface CreditsChain {
  chain: LedgerChain;
  purchases: ReturnType<typeof createPurchaseService>;
  proofs: ReturnType<typeof createProofService>;
}
const unavailable = () => new ApiError('SERVICE_UNAVAILABLE', '충전과 정산을 준비하고 있어요.');

/** Integration owner mounts this handler for /api/credits/*; authentication is never optional. */
export function createCreditsHandler({
  db,
  verifyToken,
  credits,
  onchain,
}: {
  db: Database;
  verifyToken: TokenVerifier;
  credits: TestCreditsService;
  onchain?: CreditsChain;
}) {
  return async (request: Request): Promise<Response> => {
    const requestId = randomUUID();
    try {
      const identity = await authenticateRequest(request, verifyToken);
      const user = await getOrCreateUser(db, identity.privyDid);
      const url = new URL(request.url),
        path = url.pathname.replace(/\/$/, '');
      if (request.method === 'GET' && path === '/api/credits/balance')
        return jsonResponse(await credits.getBalance(user.id), requestId);
      if (request.method === 'GET' && path === '/api/credits/history') {
        const limit = url.searchParams.get('limit');
        const history = await credits.getHistory(user.id, {
          before: url.searchParams.get('before') ?? undefined,
          limit: limit === null ? 25 : Number(limit),
        });
        const anchored = BigInt(onchain ? await onchain.proofs.anchoredThrough() : '0');
        return jsonResponse(
          {
            ...history,
            entries: history.entries.map((entry) => ({
              ...entry,
              verification:
                BigInt(entry.sequence) <= anchored
                  ? ('anchored' as const)
                  : ('unverified' as const),
            })),
          },
          requestId,
        );
      }
      if (request.method === 'GET' && path === '/api/credits/packages')
        return jsonResponse(
          onchain
            ? {
                available: true,
                chainId: onchain.chain.chainId,
                contract: onchain.chain.contract,
                explorerUrl: onchain.chain.explorerUrl,
                packages: onchain.purchases.packages(),
              }
            : { available: false, packages: [] },
          requestId,
        );
      if (!onchain && /^\/api\/credits\/(orders|proofs|settlements)(\/|$)/.test(path))
        throw unavailable();
      if (!onchain) throw new ApiError('NOT_FOUND', '경로를 찾을 수 없어요.');
      if (request.method === 'POST' && path === '/api/credits/orders') {
        const { packageId, asset } = await readJson(request);
        return jsonResponse(
          await onchain.purchases.createOrder(user.id, packageId, asset),
          requestId,
        );
      }
      if (request.method === 'POST' && path === '/api/credits/settlements/claim')
        return jsonResponse(
          await onchain.proofs.claim(user.id, (await readJson(request)).wallet),
          requestId,
        );
      const confirm = /^\/api\/credits\/orders\/(0x[0-9a-f]{64})\/confirm$/.exec(path);
      if (request.method === 'POST' && confirm)
        return jsonResponse(
          await onchain.purchases.confirmOrder(
            user.id,
            confirm[1],
            (await readJson(request)).txHash,
          ),
          requestId,
        );
      if (request.method === 'GET' && path === '/api/credits/proofs') {
        const entry = url.searchParams.get('entry') ?? '';
        if (!/^[0-9a-f-]{36}$/.test(entry))
          throw new ApiError('INVALID_REQUEST', '내역을 확인해 주세요.');
        return jsonResponse(
          {
            chainId: onchain.chain.chainId,
            contract: onchain.chain.contract,
            items: await onchain.proofs.entryProofs(user.id, entry),
          },
          requestId,
        );
      }
      if (request.method === 'GET' && path === '/api/credits/settlements')
        return jsonResponse(
          {
            chainId: onchain.chain.chainId,
            contract: onchain.chain.contract,
            explorerUrl: onchain.chain.explorerUrl,
            ...(await onchain.proofs.settlements(user.id)),
          },
          requestId,
        );
      throw new ApiError('NOT_FOUND', '경로를 찾을 수 없어요.');
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}
