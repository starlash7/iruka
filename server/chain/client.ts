import {
  createPublicClient,
  createWalletClient,
  decodeEventLog,
  defineChain,
  http,
  zeroAddress,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { irukaLedgerAbi } from '../../src/shared/irukaLedgerAbi.ts';
import { bnbTestnet, type ChainConfig, type PayAsset } from './config.ts';

export interface PurchaseEvent {
  orderId: Hex;
  payer: string;
  asset: PayAsset;
  value: bigint;
  blockNumber: bigint;
}
export interface ClaimRequest {
  creatorTag: Hex;
  wallet: Hex;
  deadline: bigint;
}
/** The only chain operations the server needs. Tests replace it with an in-memory fake. */
export interface LedgerChain {
  chainId: number;
  contract: Hex;
  explorerUrl: string;
  canCommit: boolean;
  commitCheckpoint(input: {
    fromSeq: bigint;
    toSeq: bigint;
    root: Hex;
    leafCount: number;
  }): Promise<Hex>;
  /** Null while the transaction is not yet mined/confirmed. Throws when it reverted. */
  readCheckpointReceipt(txHash: Hex): Promise<{ index: number; blockNumber: bigint } | null>;
  /** The payment for this order. Whoever sent the transaction may have paid several orders in it. */
  readPurchase(txHash: Hex, orderId: Hex): Promise<PurchaseEvent | null>;
  /** Signs that this creator chose this wallet. Amounts are never signed: the contract reads them from anchored leaves. */
  signClaim(input: ClaimRequest): Promise<Hex>;
  readClaimed(leaves: readonly Hex[]): Promise<readonly boolean[]>;
  /** USDT left in the contract to pay creators. */
  readPool(): Promise<bigint>;
}
export function createLedgerChain(config: ChainConfig): LedgerChain {
  const chain = defineChain({
    id: config.chainId,
    name: bnbTestnet.name,
    nativeCurrency: { name: 'Test BNB', symbol: 'tBNB', decimals: 18 },
    rpcUrls: { default: { http: [config.rpcUrl] } },
  });
  const client = createPublicClient({ chain, transport: http(config.rpcUrl) });
  const wallet = config.keeperKey
    ? createWalletClient({
        chain,
        transport: http(config.rpcUrl),
        account: privateKeyToAccount(config.keeperKey),
      })
    : undefined;
  async function confirmedReceipt(hash: Hex) {
    const receipt = await client.getTransactionReceipt({ hash }).catch(() => null);
    if (!receipt) return null;
    if (receipt.status !== 'success') throw new Error('transaction reverted');
    if (
      config.confirmations > 0 &&
      (await client.getBlockNumber({ cacheTime: 0 })) - receipt.blockNumber + 1n <
        BigInt(config.confirmations)
    )
      return null;
    return receipt;
  }
  // Events come only from our contract, so who called it does not matter: a story vault or a smart wallet may pay too.
  function events(receipt: NonNullable<Awaited<ReturnType<typeof confirmedReceipt>>>) {
    return receipt.logs
      .filter((log) => log.address.toLowerCase() === config.contract.toLowerCase())
      .flatMap((log) => {
        try {
          return [decodeEventLog({ abi: irukaLedgerAbi, data: log.data, topics: log.topics })];
        } catch {
          return [];
        }
      });
  }
  return {
    chainId: config.chainId,
    contract: config.contract,
    explorerUrl: config.explorerUrl,
    canCommit: !!wallet,
    async commitCheckpoint({ fromSeq, toSeq, root, leafCount }) {
      if (!wallet) throw new Error('keeper key is not configured');
      return wallet.writeContract({
        address: config.contract,
        abi: irukaLedgerAbi,
        functionName: 'commitCheckpoint',
        args: [fromSeq, toSeq, root, leafCount],
      });
    },
    async readCheckpointReceipt(txHash) {
      const receipt = await confirmedReceipt(txHash);
      if (!receipt) return null;
      const event = events(receipt).find((item) => item.eventName === 'CheckpointCommitted');
      if (!event) throw new Error('checkpoint event missing');
      return {
        index: Number((event.args as { index: bigint }).index),
        blockNumber: receipt.blockNumber,
      };
    },
    async readPurchase(txHash, orderId) {
      const receipt = await confirmedReceipt(txHash);
      if (!receipt) return null;
      const event = events(receipt).find(
        (item) =>
          item.eventName === 'PearlPurchased' &&
          (item.args as { orderId: Hex }).orderId.toLowerCase() === orderId.toLowerCase(),
      );
      if (!event) throw new Error('purchase event missing');
      const args = event.args as { orderId: Hex; payer: string; token: Hex; value: bigint };
      return {
        orderId: args.orderId,
        payer: args.payer,
        asset: args.token === zeroAddress ? 'BNB' : 'USDT',
        value: args.value,
        blockNumber: receipt.blockNumber,
      };
    },
    async signClaim({ creatorTag, wallet: to, deadline }) {
      if (!wallet) throw new Error('keeper key is not configured');
      return wallet.signTypedData({
        domain: {
          name: 'IrukaLedger',
          version: '1',
          chainId: config.chainId,
          verifyingContract: config.contract,
        },
        types: {
          Claim: [
            { name: 'creatorTag', type: 'bytes32' },
            { name: 'wallet', type: 'address' },
            { name: 'deadline', type: 'uint256' },
          ],
        },
        primaryType: 'Claim',
        message: { creatorTag, wallet: to, deadline },
      });
    },
    readClaimed: (leaves) =>
      client.readContract({
        address: config.contract,
        abi: irukaLedgerAbi,
        functionName: 'claimedLeaves',
        args: [leaves],
      }),
    readPool: () =>
      client.readContract({ address: config.contract, abi: irukaLedgerAbi, functionName: 'pool' }),
  };
}
