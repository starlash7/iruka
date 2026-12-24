import { formatEther, getAddress, isAddress, type Hex } from 'viem';
import { connect, deployLedger } from './deploy.ts';
import { bnbTestnet } from '../../server/chain/config.ts';
// Deploys IrukaLedger and its test USDT to BNB Smart Chain testnet. Needs explicit --confirm so a stray run never spends gas.
// DEPLOYER_KEY signs; KEEPER_ADDRESS commits checkpoints and signs claims; TREASURY_ADDRESS receives purchases.
const env = process.env;
if (!process.argv.includes('--confirm'))
  throw new Error(
    'Usage: DEPLOYER_KEY=… KEEPER_ADDRESS=… TREASURY_ADDRESS=… [USDT_ADDRESS=…] [CREATOR_SHARE_BPS=5000] [BNB_RPC_URL=…] node --experimental-strip-types scripts/chain/deploy-ledger.ts --confirm',
  );
const key = env.DEPLOYER_KEY?.trim();
if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key))
  throw new Error('DEPLOYER_KEY must be a 32-byte hex key');
const address = (name: string) => {
  const value = env[name]?.trim() ?? '';
  if (!isAddress(value)) throw new Error(`${name} must be an address`);
  return getAddress(value);
};
const keeper = address('KEEPER_ADDRESS'),
  treasury = address('TREASURY_ADDRESS'),
  usdt = env.USDT_ADDRESS?.trim() ? address('USDT_ADDRESS') : undefined;
const creatorShareBps = Number(env.CREATOR_SHARE_BPS ?? 5000);
const connection = connect(key as Hex, env.BNB_RPC_URL?.trim() || undefined);
if ((await connection.client.getChainId()) !== bnbTestnet.chainId)
  throw new Error(`BNB_RPC_URL must be ${bnbTestnet.name} (${bnbTestnet.chainId})`);
const before = await connection.client.getBalance({ address: connection.account.address });
const deployed = await deployLedger(connection, { keeper, treasury, creatorShareBps, usdt });
const spent =
  before - (await connection.client.getBalance({ address: connection.account.address }));
console.log(
  JSON.stringify({
    ...deployed,
    chainId: bnbTestnet.chainId,
    deployer: connection.account.address,
    creatorShareBps,
    gasSpent: `${formatEther(spent)} tBNB`,
  }),
);
