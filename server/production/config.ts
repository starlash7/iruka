export interface ProductionConfig {
  databaseUrl: string;
  privyAppId: string;
  privyVerificationKey: string;
  allowedOrigins: string[];
  imageDirectory: string;
  staticDirectory: string;
  port: number;
  host: string;
  runMaintenance: boolean;
  trustedProxyHops: number;
  proxySecret?: string;
  guestDailyTrials?: number;
}
const required = [
  'DATABASE_URL',
  'PRIVY_APP_ID',
  'PRIVY_VERIFICATION_KEY',
  'APP_ORIGINS',
  'IMAGE_DIRECTORY',
] as const;
const isLocalHost = (url: URL) => url.hostname === 'localhost' || url.hostname === '127.0.0.1';
/** Reads production settings from the environment. Errors name settings, never values. */
export function readProductionConfig(env: NodeJS.ProcessEnv): ProductionConfig {
  const missing = required.filter((name) => !env[name]?.trim());
  if (missing.length) throw new Error(`Missing production settings: ${missing.join(', ')}`);
  for (const name of ['LOCAL_TEST_CHAT', 'LOCAL_LIVE_MODEL'])
    if (env[name] && env[name] !== '0')
      throw new Error(`${name} is local-only; unset it in production`);
  const allowedOrigins = env
    .APP_ORIGINS!.split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  for (const origin of allowedOrigins) {
    if (origin.includes('*')) throw new Error('APP_ORIGINS must list exact https origins');
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new Error('APP_ORIGINS must list exact origins');
    }
    if (
      url.origin !== origin ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalHost(url)))
    )
      throw new Error('APP_ORIGINS must list exact https origins');
  }
  const port = Number(env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be 1-65535');
  const maintenance = env.RUN_MAINTENANCE ?? '1';
  if (maintenance !== '0' && maintenance !== '1') throw new Error('RUN_MAINTENANCE must be 0 or 1');
  const trustedProxyHops = Number(env.TRUSTED_PROXY_HOPS ?? 0);
  if (!Number.isInteger(trustedProxyHops) || trustedProxyHops < 0 || trustedProxyHops > 5)
    throw new Error('TRUSTED_PROXY_HOPS must be 0-5');
  const proxySecret = env.API_PROXY_SECRET?.trim() || undefined;
  if (proxySecret && proxySecret.length < 32)
    throw new Error('API proxy value must be at least 32 characters');
  const guestDailyTrials = Number(env.GUEST_DAILY_TRIALS ?? 0);
  if (!Number.isInteger(guestDailyTrials) || guestDailyTrials < 0 || guestDailyTrials > 10000)
    throw new Error('GUEST_DAILY_TRIALS must be 0-10000');
  return {
    databaseUrl: env.DATABASE_URL!,
    privyAppId: env.PRIVY_APP_ID!,
    privyVerificationKey: env.PRIVY_VERIFICATION_KEY!,
    allowedOrigins,
    imageDirectory: env.IMAGE_DIRECTORY!,
    staticDirectory: env.STATIC_DIRECTORY?.trim() || 'dist',
    port,
    host: env.HOST?.trim() || '0.0.0.0',
    runMaintenance: maintenance === '1',
    trustedProxyHops,
    ...(proxySecret ? { proxySecret } : {}),
    ...(guestDailyTrials ? { guestDailyTrials } : {}),
  };
}
