import { isAddress, getAddress, type Hex } from 'viem';
export type PayAsset = 'BNB' | 'USDT';
export interface PearlPackage {
  id: string;
  pearls: number;
  prices: Record<PayAsset, bigint>;
}
const unit = 10n ** 18n;
/** Test-network prices. Server-owned: the browser only names a package id and an asset. */
export const pearlPackages: readonly PearlPackage[] = [
  { id: 'pearl-100', pearls: 100, prices: { BNB: unit / 1000n, USDT: unit } },
  { id: 'pearl-550', pearls: 550, prices: { BNB: unit / 200n, USDT: 5n * unit } },
  { id: 'pearl-1200', pearls: 1200, prices: { BNB: unit / 100n, USDT: 10n * unit } },
];
/** USDT a paid pearl counts for in creator payouts. Below the cheapest package price per pearl, so a payout never exceeds the creator part of the sale. */
export const pearlValue = (unit * 8n) / 1000n;
/** Real money needs a legal and security review first, so the test network is the only one the code accepts. */
export const bnbTestnet = {
  chainId: 97,
  name: 'BNB Smart Chain Testnet',
  rpcUrl: 'https://bsc-testnet-rpc.publicnode.com',
  explorerUrl: 'https://testnet.bscscan.com',
};
export interface ChainConfig {
  chainId: number;
  rpcUrl: string;
  contract: Hex;
  explorerUrl: string;
  /** Keeper key signs checkpoints and creator claims. Without it purchases still verify; anchoring and claims are off. */
  keeperKey?: Hex;
  checkpointIntervalMs: number;
  creatorShareBps: number;
  confirmations: number;
}
/** Reads BNB Smart Chain settings. Returns undefined (chain features off) until the contract address is set. Errors name settings, never values. */
export function readChainConfig(env: NodeJS.ProcessEnv): ChainConfig | undefined {
  const contract = env.BNB_LEDGER_ADDRESS?.trim();
  if (!contract) return undefined;
  if (!isAddress(contract)) throw new Error('BNB_LEDGER_ADDRESS must be an address');
  const keeperKey = env.CHAIN_KEEPER_KEY?.trim();
  if (keeperKey && !/^0x[0-9a-fA-F]{64}$/.test(keeperKey))
    throw new Error('CHAIN_KEEPER_KEY must be a 32-byte hex key');
  const number = (name: string, fallback: number, min: number, max: number) => {
    const value = Number(env[name] ?? fallback);
    if (!Number.isInteger(value) || value < min || value > max)
      throw new Error(`${name} must be ${min}-${max}`);
    return value;
  };
  return {
    chainId: bnbTestnet.chainId,
    rpcUrl: env.BNB_RPC_URL?.trim() || bnbTestnet.rpcUrl,
    contract: getAddress(contract),
    explorerUrl: bnbTestnet.explorerUrl,
    ...(keeperKey ? { keeperKey: keeperKey as Hex } : {}),
    checkpointIntervalMs: number('CHECKPOINT_INTERVAL_MS', 3_600_000, 10_000, 86_400_000),
    creatorShareBps: number('CREATOR_SHARE_BPS', 5000, 0, 10000),
    confirmations: number('CHAIN_CONFIRMATIONS', 1, 0, 64),
  };
}
