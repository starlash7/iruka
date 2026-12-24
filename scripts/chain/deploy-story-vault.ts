import { formatEther, isAddress, type Hex } from 'viem';
import { connect, deployStoryVaultFactory } from './deploy.ts';
import { bnbTestnet, pearlPackages } from '../../server/chain/config.ts';
// Deploys the Flap story vault factory to BNB Smart Chain testnet. Needs explicit --confirm so a stray run never spends gas.
const env = process.env,
  key = env.DEPLOYER_KEY?.trim(),
  ledger = env.BNB_LEDGER_ADDRESS?.trim() ?? '';
if (
  !process.argv.includes('--confirm') ||
  !key ||
  !/^0x[0-9a-fA-F]{64}$/.test(key) ||
  !isAddress(ledger)
)
  throw new Error(
    'Usage: DEPLOYER_KEY=… BNB_LEDGER_ADDRESS=… [BNB_RPC_URL=…] node --experimental-strip-types scripts/chain/deploy-story-vault.ts --confirm',
  );
const connection = connect(key as Hex, env.BNB_RPC_URL?.trim() || undefined);
if ((await connection.client.getChainId()) !== bnbTestnet.chainId)
  throw new Error(`BNB_RPC_URL must be ${bnbTestnet.name} (${bnbTestnet.chainId})`);
// The largest pearl package is the most one sponsored order can cost.
const maxPerOrder = pearlPackages.reduce(
  (max, item) => (item.prices.BNB > max ? item.prices.BNB : max),
  0n,
);
console.log(
  JSON.stringify({
    factory: await deployStoryVaultFactory(connection, { ledger, maxPerOrder }),
    ledger,
    maxPerOrder: `${formatEther(maxPerOrder)} BNB`,
    chainId: bnbTestnet.chainId,
  }),
);
