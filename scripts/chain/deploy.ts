import {
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  parseAbi,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { irukaLedgerAbi } from '../../src/shared/irukaLedgerAbi.ts';
import { testUsdtAbi } from '../../src/shared/testUsdtAbi.ts';
import { irukaLedgerBytecode, storyVaultFactoryBytecode, testUsdtBytecode } from './bytecode.ts';
import { bnbTestnet } from '../../server/chain/config.ts';

export function connect(key: Hex, rpcUrl = bnbTestnet.rpcUrl) {
  const chain = defineChain({
    id: bnbTestnet.chainId,
    name: bnbTestnet.name,
    nativeCurrency: { name: 'Test BNB', symbol: 'tBNB', decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
  });
  const account = privateKeyToAccount(key),
    transport = http(rpcUrl);
  return {
    account,
    wallet: createWalletClient({ chain, account, transport }),
    client: createPublicClient({ chain, transport, pollingInterval: 500 }),
  };
}
type Connection = ReturnType<typeof connect>;
async function deployed({ client }: Connection, hash: Hex) {
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success' || !receipt.contractAddress)
    throw new Error('deployment failed');
  return receipt.contractAddress;
}
/** Deploys the factory Flap calls to give a community token its Iruka story vault. */
export async function deployStoryVaultFactory(
  connection: Connection,
  input: { ledger: Hex; maxPerOrder: bigint },
) {
  return deployed(
    connection,
    await connection.wallet.deployContract({
      abi: parseAbi(['constructor(address ledger,uint256 maxPerOrder)']),
      bytecode: storyVaultFactoryBytecode,
      args: [input.ledger, input.maxPerOrder],
    }),
  );
}
/** Deploys the ledger, and a test USDT for it unless one is given. */
export async function deployLedger(
  connection: Connection,
  input: { keeper: Hex; treasury: Hex; creatorShareBps: number; usdt?: Hex },
) {
  const { wallet } = connection,
    mined = (hash: Hex) => deployed(connection, hash);
  const usdt =
    input.usdt ??
    (await mined(await wallet.deployContract({ abi: testUsdtAbi, bytecode: testUsdtBytecode })));
  const contract = await mined(
    await wallet.deployContract({
      abi: irukaLedgerAbi,
      bytecode: irukaLedgerBytecode,
      args: [input.keeper, input.treasury, usdt, input.creatorShareBps],
    }),
  );
  return { contract, usdt };
}
