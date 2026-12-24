import { openDatabase as openDefaultDatabase, type Database } from '../db/index.ts';
import { migrateProductDatabase } from '../product/migrate.ts';
import { createProduct } from '../product/index.ts';
import { createTokenVerifier } from '../core/auth.ts';
import { createVolumeImageStorage } from '../media/localStorage.ts';
import type { ProductionConfig } from './config.ts';
import { loadPageHeaders } from './pageHeaders.ts';
import { createStaticSite } from './staticSite.ts';
import { getProductionModels } from './modelCatalog.ts';
import { readChainConfig } from '../chain/config.ts';
import type { GuestOptions } from '../guest/index.ts';
import { createLedgerChain } from '../chain/client.ts';
/** Trials need the proxy secret: only behind the Vercel proxy is the visitor's address, and so the per-address limit, real. */
function readGuestOptions({
  proxySecret,
  guestDailyTrials,
}: ProductionConfig): GuestOptions | undefined {
  return proxySecret && guestDailyTrials
    ? { secret: proxySecret, dailyLimit: guestDailyTrials }
    : undefined;
}
/** API and built pages on one handler. Models mount only when provider keys and moderation are configured
 * (see modelCatalog.ts); otherwise chat answers 503. Migrations run separately (npm run db:migrate) unless migrate is set. */
export async function createProductionApp(
  config: ProductionConfig,
  {
    openDatabase = () => openDefaultDatabase({ databaseUrl: config.databaseUrl }),
    migrate = false,
    env = process.env,
  }: { openDatabase?: () => Promise<Database>; migrate?: boolean; env?: NodeJS.ProcessEnv } = {},
) {
  const db = await openDatabase();
  try {
    if (migrate) await migrateProductDatabase(db);
    const chainConfig = readChainConfig(env);
    const chain = chainConfig
      ? {
          client: createLedgerChain(chainConfig),
          checkpointIntervalMs: chainConfig.checkpointIntervalMs,
          creatorShareBps: chainConfig.creatorShareBps,
        }
      : undefined;
    const product = createProduct({
      ...getProductionModels(env),
      db,
      chain,
      guest: readGuestOptions(config),
      imageStorage: createVolumeImageStorage(config.imageDirectory),
      verifyToken: createTokenVerifier({
        appId: config.privyAppId,
        verificationKey: config.privyVerificationKey,
      }),
    });
    const site = createStaticSite({
      root: config.staticDirectory,
      headers: await loadPageHeaders(),
    });
    return {
      handler: async (request: Request) => (await site(request)) ?? product.handler(request),
      maintain: config.runMaintenance ? () => product.maintain() : undefined,
      close: () => db.close(),
    };
  } catch (error) {
    await db.close();
    throw error;
  }
}
