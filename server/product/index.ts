import { randomUUID } from 'node:crypto';
import type { Database } from '../db/index.ts';
import { authenticateRequest, type TokenVerifier } from '../core/auth.ts';
import { getOrCreateUser } from '../core/accounts.ts';
import { jsonResponse, errorResponse } from '../core/http.ts';
import { createApiHandler } from '../app.ts';
import { createChatDatabase } from '../chat/database.ts';
import { createChatService, type ChatOptions } from '../chat/index.ts';
import { createCreditsService } from '../credits/index.ts';
import { createCreditsHandler } from '../credits/http.ts';
import { createDiscoveryService } from '../discover/index.ts';
import { createDiscoverHandler } from '../../api/discover/index.ts';
import { createStudioHandler } from '../../api/studio/handler.ts';
import { createChatApiHandler } from '../../api/chats/handler.ts';
import { createSuggestionService } from '../chat/suggestions.ts';
import { createUnavailableServices, type ModelService } from '../core/interfaces.ts';
import { recoverExpiredTurns } from '../chat/recovery.ts';
import { runSummaryJobs } from '../chat/summarize.ts';
import type { ImageStorage } from '../media/storage.ts';
import { createLibraryHandler } from '../library/http.ts';
import { ApiError } from '../core/errors.ts';
import { createCommunityHandler, communityPath } from '../community/http.ts';
import { createGuestService, isGuestRequest, type GuestOptions } from '../guest/index.ts';
import type { LedgerChain } from '../chain/client.ts';
import { createPurchaseService } from '../chain/purchases.ts';
import { createChainKeeper, createProofService } from '../chain/checkpoints.ts';

export interface ProductOptions extends ChatOptions {
  db: Database;
  verifyToken: TokenVerifier;
  model?: ModelService;
  /** Display names by model id. Ids without a name are listed by id. */
  modelNames?: Readonly<Record<string, string>>;
  imageStorage?: ImageStorage;
  /** Summary model calls need separate operator approval; lease recovery is always enabled. */
  runSummaries?: boolean;
  /** Ids that can answer now; other listed models show as unavailable. Omit when every listed model is mounted. */
  availableModelIds?: readonly string[];
  /** Explicit local/test fixture policy. Never read grant values from a request. */
  testGrant?: { amount: number; key: string | (() => string) };
  /** Trial reading without a login. Omit to require a login for every conversation. */
  guest?: GuestOptions;
  /** BNB Smart Chain ledger contract: pearl purchases, checkpoint anchoring, proofs and creator claims. Omit to keep chain features off. */
  chain?: {
    client: LedgerChain;
    checkpointIntervalMs: number;
    creatorShareBps: number;
    settleDelayMs?: number;
  };
}
export function createProduct(options: ProductOptions) {
  const db = createChatDatabase(options.db),
    credits = createCreditsService({ db });
  const assets = async (versionId: string) => {
    const { rows } = await db.query<{
      assets: Array<{ code: string; url: string | null; label: string }>;
    }>("SELECT private_config->'assets' AS assets FROM work_versions WHERE id=$1", [versionId]);
    return (rows[0]?.assets ?? []).flatMap((asset) =>
      asset.url ? [{ code: asset.code, url: asset.url, alt: asset.label }] : [],
    );
  };
  const stream = options.model
    ? createChatService({ db, credits, model: options.model }, { ...options, assets })
    : createUnavailableServices().stream;
  const discovery = createDiscoveryService({ db });
  // Only models that can answer now count; a trial is priced for the cheapest one, which the client preselects.
  const answering = Object.entries(options.models ?? {})
    .filter(([id]) => options.availableModelIds?.includes(id) ?? true)
    .map(([, policy]) => policy.reservedCredits);
  const guest =
    options.guest && options.model && options.safety && answering.length
      ? createGuestService({
          db,
          verifyToken: options.verifyToken,
          turnCredits: Math.min(...answering),
          options: options.guest,
        })
      : undefined;
  const shared = { db, verifyToken: guest?.verifyToken ?? options.verifyToken };
  const suggestions =
    options.model && options.safety
      ? createSuggestionService({ db, model: options.model, safety: options.safety })
      : undefined;
  const chat = createChatApiHandler({ ...shared, stream, safety: options.safety, suggestions });
  const studio = createStudioHandler({ ...shared, imageStorage: options.imageStorage }),
    discover = createDiscoverHandler(discovery);
  const onchain = options.chain
    ? {
        chain: options.chain.client,
        purchases: createPurchaseService({ db, chain: options.chain.client }),
        proofs: createProofService({ db, chain: options.chain.client }),
      }
    : undefined;
  const keeper = options.chain
    ? createChainKeeper({
        db,
        chain: options.chain.client,
        intervalMs: options.chain.checkpointIntervalMs,
        creatorShareBps: options.chain.creatorShareBps,
        settleDelayMs: options.chain.settleDelayMs,
      })
    : undefined;
  const creditHandler = createCreditsHandler({ ...shared, credits, onchain });
  const core = createApiHandler({ ...shared, stream, credits, discovery });
  const library = createLibraryHandler(shared),
    community = createCommunityHandler(shared);
  return {
    db,
    credits,
    async handler(request: Request): Promise<Response> {
      const path = new URL(request.url).pathname.replace(/\/$/, '');
      try {
        if (path === '/api/models' && request.method === 'GET')
          return jsonResponse(
            Object.entries(options.models ?? {}).map(([id, policy]) => ({
              id,
              name: options.modelNames?.[id] ?? (id === 'test' ? '테스트 모델' : id),
              credits: policy.reservedCredits,
              available:
                !!options.model &&
                !!options.safety &&
                (options.availableModelIds?.includes(id) ?? true),
            })),
            randomUUID(),
          );
        if (path === '/api/guest' && request.method === 'GET' && !guest)
          return jsonResponse({ turns: 0, available: false }, randomUUID());
        if (guest && /^\/api\/guest(\/|$)/.test(path))
          return await guest.handle(request, path, randomUUID());
        const isGuest = !!guest && isGuestRequest(request);
        if (isGuest) await guest.admit(request, path);
        // Local integration grants are idempotent, independent of repeated balance reads.
        // Grant only where the balance is read or spent (balance, history, new turns), not on every authenticated call.
        if (
          options.testGrant &&
          !isGuest &&
          request.headers.has('authorization') &&
          (path === '/api/me/credits' ||
            path.startsWith('/api/credits/') ||
            (request.method === 'POST' && /^\/api\/chats\/[^/]+\/turns$/.test(path)))
        ) {
          const identity = await authenticateRequest(request, options.verifyToken);
          const user = await getOrCreateUser(db, identity.privyDid);
          // A login withdrawn in the last 24 hours rejoins without a new free grant.
          const rejoined =
            (
              await db.query(
                "SELECT 1 FROM account_erasures WHERE did_hash=encode(sha256(convert_to($1,'UTF8')),'hex') AND erased_at>now()-interval '24 hours' LIMIT 1",
                [identity.privyDid],
              )
            ).rows.length > 0;
          if (!rejoined)
            await credits.grantFreeCredits({
              userId: user.id,
              credits: options.testGrant.amount,
              grantKey:
                typeof options.testGrant.key === 'function'
                  ? options.testGrant.key()
                  : options.testGrant.key,
            });
        }
        if (path === '/api/chats' || path.startsWith('/api/chats/')) return chat(request);
        if (communityPath.test(path)) return community(request);
        if (path.startsWith('/api/studio/')) return studio(request);
        if (
          path === '/api/works' ||
          path.startsWith('/api/works/') ||
          path.startsWith('/api/discover/')
        )
          return discover(request);
        if (path === '/api/ledger' && request.method === 'GET') {
          if (!onchain) throw new ApiError('SERVICE_UNAVAILABLE', '장부 기록을 준비하고 있어요.');
          return jsonResponse(await onchain.proofs.publicLedger(), randomUUID());
        }
        if (path.startsWith('/api/credits/')) return creditHandler(request);
        if (/^\/api\/me\/(chat-folders|favorites)(\/|$)/.test(path)) return library(request);
        return core(request);
      } catch (error) {
        return errorResponse(error, randomUUID());
      }
    },
    async maintain() {
      await recoverExpiredTurns(db, credits);
      await db.query("DELETE FROM account_erasures WHERE erased_at<now()-interval '7 days'");
      await guest?.maintain();
      await keeper?.run().catch(() => console.error('Ledger keeper failed; retrying next cycle'));
      if (options.runSummaries && options.model && options.safety)
        await runSummaryJobs({ db, model: options.model, safety: options.safety });
    },
  };
}
