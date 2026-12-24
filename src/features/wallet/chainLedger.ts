import { locale, t } from '../../shared/language.ts';
import { createPublicClient, encodeFunctionData, formatUnits, http, toHex, type Hex } from 'viem';
import { bnbTestnet } from '../../bnbChain';
import { irukaLedgerAbi } from '../../shared/irukaLedgerAbi';
import { testUsdtAbi } from '../../shared/testUsdtAbi';
import {
  hashLedgerLeaf,
  hashSettlementLeaf,
  sameCheckpoint,
  verifyMerkleProof,
  type LedgerLeaf,
  type SettlementLeaf,
} from '../../shared/ledgerProof';
import type { BnbWallet } from '../discover/account/walletTypes';

export type PayAsset = 'BNB' | 'USDT';
export interface PearlPackageDto {
  id: string;
  pearls: number;
  prices: Record<PayAsset, string>;
}
export interface PackagesDto {
  available: boolean;
  chainId?: number;
  contract?: Hex;
  explorerUrl?: string;
  packages: PearlPackageDto[];
}
export interface OrderDto {
  orderId: Hex;
  contract: Hex;
  chainId: number;
  asset: PayAsset;
  valueWei: string;
  pearls: number;
  status: 'pending' | 'paid';
  txHash: Hex | null;
}
export interface CheckpointProof {
  index: number;
  fromSeq: string;
  toSeq: string;
  root: Hex;
  txHash: Hex;
  blockNumber: string;
  explorerUrl: string;
}
export interface PublicLedger {
  chainId: number;
  contract: Hex;
  explorerUrl: string;
  total: number;
  checkpoints: Array<CheckpointProof & { leafCount: number; createdAt: string }>;
}
export interface EntryProof {
  leaf: LedgerLeaf;
  leafHash: Hex;
  proof: Hex[];
  checkpoint: CheckpointProof;
}
export interface SettlementProof {
  leaf: SettlementLeaf;
  leafHash: Hex;
  proof: Hex[];
  checkpoint: CheckpointProof;
}
export interface ClaimDto {
  contract: Hex;
  chainId: number;
  creatorTag: Hex;
  wallet: Hex;
  deadline: string;
  total: string;
  signature: Hex;
  items: SettlementProof[];
}

const client = createPublicClient({
  chain: bnbTestnet,
  transport: http(bnbTestnet.rpcUrls.default.http[0]),
});
/** BNB and USDT on this chain both use 18 decimals. Rounds down, so it never shows more than there is. */
export function formatCoin(value: string | bigint): string {
  const [whole, fraction = ''] = formatUnits(BigInt(value), 18).split('.'),
    short = fraction.slice(0, 4).replace(/0+$/, '');
  return BigInt(value) > 0n && whole === '0' && !short
    ? t('0.0001 미만')
    : `${Number(whole).toLocaleString(locale())}${short ? `.${short}` : ''}`;
}

/** Sends one contract call from the user's wallet and waits until it is mined. */
async function send(
  wallet: BnbWallet,
  chainId: number,
  call: { to: Hex; data: Hex; value?: bigint },
  onSubmitted?: () => void,
): Promise<Hex> {
  await wallet.switchChain(chainId);
  const provider = await wallet.getEthereumProvider();
  const hash = await provider.request({
    method: 'eth_sendTransaction',
    params: [
      { from: wallet.address, to: call.to, data: call.data, value: toHex(call.value ?? 0n) },
    ],
  } as never);
  if (typeof hash !== 'string' || !hash.startsWith('0x'))
    throw new Error(t('지갑이 거래를 보내지 않았어요.'));
  onSubmitted?.();
  const receipt = await client.waitForTransactionReceipt({ hash: hash as Hex });
  if (receipt.status !== 'success') throw new Error(t('거래가 실패했어요.'));
  return receipt.transactionHash;
}
const payToken = (contract: Hex) =>
  client.readContract({ address: contract, abi: irukaLedgerAbi, functionName: 'payToken' });

/** Pays a server-issued order. USDT needs a separate approval first, for exactly this amount. */
export async function payOrder(
  wallet: BnbWallet,
  order: OrderDto,
  onStep: (label: string) => void,
): Promise<Hex> {
  const amount = BigInt(order.valueWei),
    waiting = () => onStep(t('BNB Chain에서 거래 확인 중…'));
  onStep(t('지갑에서 결제를 승인해 주세요'));
  if (order.asset === 'BNB')
    return send(
      wallet,
      order.chainId,
      {
        to: order.contract,
        value: amount,
        data: encodeFunctionData({
          abi: irukaLedgerAbi,
          functionName: 'purchase',
          args: [order.orderId],
        }),
      },
      waiting,
    );
  const token = await payToken(order.contract),
    owner = wallet.address as Hex;
  if (
    (await client.readContract({
      address: token,
      abi: testUsdtAbi,
      functionName: 'balanceOf',
      args: [owner],
    })) < amount
  )
    throw new Error('insufficient USDT');
  if (
    (await client.readContract({
      address: token,
      abi: testUsdtAbi,
      functionName: 'allowance',
      args: [owner, order.contract],
    })) < amount
  ) {
    onStep(t('지갑에서 USDT 사용을 허용해 주세요 (1/2)'));
    await send(
      wallet,
      order.chainId,
      {
        to: token,
        data: encodeFunctionData({
          abi: testUsdtAbi,
          functionName: 'approve',
          args: [order.contract, amount],
        }),
      },
      waiting,
    );
    onStep(t('지갑에서 결제를 승인해 주세요 (2/2)'));
  }
  return send(
    wallet,
    order.chainId,
    {
      to: order.contract,
      data: encodeFunctionData({
        abi: irukaLedgerAbi,
        functionName: 'purchaseWithToken',
        args: [order.orderId, amount],
      }),
    },
    waiting,
  );
}
/** Mints worthless test dollars to the caller. The test network has no other way to get this token. */
export async function getTestUsdt(wallet: BnbWallet, contract: Hex, chainId: number) {
  return send(wallet, chainId, {
    to: await payToken(contract),
    data: encodeFunctionData({ abi: testUsdtAbi, functionName: 'faucet' }),
  });
}
/** Sends the server-signed claim. The contract checks every amount against the anchored roots itself. */
export async function claimSettlements(
  wallet: BnbWallet,
  claim: ClaimDto,
  onSubmitted?: () => void,
): Promise<Hex> {
  return send(
    wallet,
    claim.chainId,
    {
      to: claim.contract,
      data: encodeFunctionData({
        abi: irukaLedgerAbi,
        functionName: 'claim',
        args: [
          claim.creatorTag,
          claim.wallet,
          BigInt(claim.deadline),
          claim.signature,
          claim.items.map(({ leaf, proof, checkpoint }) => ({
            checkpointIndex: BigInt(checkpoint.index),
            fromSeq: BigInt(leaf.fromSeq),
            toSeq: BigInt(leaf.toSeq),
            workTag: leaf.workTag,
            spent: BigInt(leaf.spent),
            paidSpent: BigInt(leaf.paidSpent),
            payout: BigInt(leaf.payout),
            proof,
          })),
        ],
      }),
    },
    onSubmitted,
  );
}

const readCheckpoint = (contract: Hex, index: number) =>
  client.readContract({
    address: contract,
    abi: irukaLedgerAbi,
    functionName: 'checkpoint',
    args: [BigInt(index)],
  });
/** Anyone's check: the browser asks the chain itself, not our server, what this checkpoint says. */
export const verifyCheckpoint = async (contract: Hex, item: PublicLedger['checkpoints'][number]) =>
  sameCheckpoint(item, await readCheckpoint(contract, item.index));

/** Verifies in the browser: the leaf hashes to what the server says, the proof reaches the root, and the contract stores that root. */
export async function verifyOnChain(
  contract: Hex,
  item: { leafHash: Hex; proof: Hex[]; checkpoint: CheckpointProof },
  leafHash: Hex,
): Promise<boolean> {
  if (
    leafHash.toLowerCase() !== item.leafHash.toLowerCase() ||
    !verifyMerkleProof(leafHash, item.proof, item.checkpoint.root)
  )
    return false;
  const stored = await readCheckpoint(contract, item.checkpoint.index);
  return (
    stored.root.toLowerCase() === item.checkpoint.root.toLowerCase() &&
    stored.toSeq.toString() === item.checkpoint.toSeq
  );
}
export const verifyEntry = (contract: Hex, item: EntryProof) =>
  verifyOnChain(contract, item, hashLedgerLeaf(item.leaf));
export const verifySettlement = (contract: Hex, item: SettlementProof) =>
  verifyOnChain(contract, item, hashSettlementLeaf(item.leaf));

/** A linked outside wallet first: an embedded one usually holds no coins to pay the network fee. */
export function pickWallet<T extends { type: string; linked: boolean; walletClientType: string }>(
  wallets: readonly T[],
): T | undefined {
  const owned = wallets.filter((wallet) => wallet.type === 'ethereum' && wallet.linked);
  return owned.find((wallet) => !wallet.walletClientType.startsWith('privy')) ?? owned[0];
}
export function walletError(error: unknown, fallback: string): string {
  const text = error instanceof Error ? error.message : '';
  return /reject|denied|cancel/i.test(text)
    ? t('지갑에서 취소했어요.')
    : /insufficient/i.test(text)
      ? t('지갑 잔액이 부족해요.')
      : fallback;
}
