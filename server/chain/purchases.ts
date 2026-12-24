import { randomBytes } from 'node:crypto';
import type { Hex } from 'viem';
import type { Database } from '../db/index.ts';
import { ApiError } from '../core/errors.ts';
import { appendEntry, lockAccount } from '../credits/ledger.ts';
import { pearlPackages, type PayAsset } from './config.ts';
import type { LedgerChain } from './client.ts';
import { notify } from '../community/notify.ts';

export interface PearlOrderDto {
  orderId: Hex;
  contract: Hex;
  chainId: number;
  asset: PayAsset;
  valueWei: string;
  pearls: number;
  status: 'pending' | 'paid';
  txHash: Hex | null;
}
type OrderRow = {
  order_id: Hex;
  user_id: string;
  pearls: number;
  asset: PayAsset;
  price_wei: string;
  status: 'pending' | 'paid';
  tx_hash: Hex | null;
  contract: Hex;
  chain_id: number;
};
const orderColumns =
  'order_id,user_id,pearls,asset,price_wei::text,status,tx_hash,contract,chain_id';
const toDto = (row: OrderRow): PearlOrderDto => ({
  orderId: row.order_id,
  contract: row.contract,
  chainId: row.chain_id,
  asset: row.asset,
  valueWei: row.price_wei,
  pearls: row.pearls,
  status: row.status,
  txHash: row.tx_hash,
});

/** Pearl purchases: the server issues an order id, the wallet pays it in BNB or USDT, the server credits pearls only after reading the confirmed event. */
export function createPurchaseService({ db, chain }: { db: Database; chain: LedgerChain }) {
  return {
    packages: () =>
      pearlPackages.map((item) => ({
        id: item.id,
        pearls: item.pearls,
        prices: { BNB: item.prices.BNB.toString(), USDT: item.prices.USDT.toString() },
      })),
    async createOrder(userId: string, packageId: unknown, asset: unknown): Promise<PearlOrderDto> {
      const item = pearlPackages.find((entry) => entry.id === packageId);
      if (!item || (asset !== 'BNB' && asset !== 'USDT'))
        throw new ApiError('INVALID_REQUEST', '충전 상품을 확인해 주세요.');
      const orderId = `0x${randomBytes(32).toString('hex')}` as Hex;
      const { rows } = await db.query<OrderRow>(
        `INSERT INTO pearl_orders(order_id,user_id,package_id,pearls,asset,price_wei,chain_id,contract) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    RETURNING ${orderColumns}`,
        [
          orderId,
          userId,
          item.id,
          item.pearls,
          asset,
          item.prices[asset].toString(),
          chain.chainId,
          chain.contract,
        ],
      );
      return toDto(rows[0]);
    },
    async confirmOrder(userId: string, orderId: unknown, txHash: unknown): Promise<PearlOrderDto> {
      if (
        typeof orderId !== 'string' ||
        !/^0x[0-9a-f]{64}$/.test(orderId) ||
        typeof txHash !== 'string' ||
        !/^0x[0-9a-fA-F]{64}$/.test(txHash)
      )
        throw new ApiError('INVALID_REQUEST', '결제 정보를 확인해 주세요.');
      const hash = txHash.toLowerCase() as Hex;
      const order = (
        await db.query<OrderRow>(
          `SELECT ${orderColumns} FROM pearl_orders WHERE order_id=$1 AND user_id=$2`,
          [orderId, userId],
        )
      ).rows[0];
      if (!order) throw new ApiError('NOT_FOUND', '충전 주문을 찾을 수 없어요.');
      if (order.status === 'paid') {
        if (order.tx_hash !== hash)
          throw new ApiError('CONFLICT', '이미 다른 거래로 결제된 주문이에요.');
        return toDto(order);
      }
      let event;
      try {
        event = await chain.readPurchase(hash, orderId as Hex);
      } catch {
        throw new ApiError('CONFLICT', '이 거래로는 충전을 확인할 수 없어요.');
      }
      if (!event)
        throw new ApiError(
          'CONFLICT',
          '거래가 아직 확정되지 않았어요. 잠시 후 다시 확인해 주세요.',
        );
      if (
        event.orderId.toLowerCase() !== orderId ||
        event.asset !== order.asset ||
        event.value < BigInt(order.price_wei)
      )
        throw new ApiError('CONFLICT', '결제 금액이나 주문이 일치하지 않아요.');
      return db.transaction(async (tx) => {
        await lockAccount(tx, userId);
        const { rows } = await tx.query<OrderRow>(
          `UPDATE pearl_orders SET status='paid',tx_hash=$3,payer=$4,paid_at=now() WHERE order_id=$1 AND user_id=$2 AND status='pending'
     RETURNING ${orderColumns}`,
          [orderId, userId, hash, event.payer.toLowerCase()],
        );
        if (!rows[0]) {
          const current = (
            await tx.query<OrderRow>(`SELECT ${orderColumns} FROM pearl_orders WHERE order_id=$1`, [
              orderId,
            ])
          ).rows[0];
          if (current?.tx_hash === hash) return toDto(current);
          throw new ApiError('CONFLICT', '이미 처리된 주문이에요.');
        }
        await appendEntry(tx, {
          userId,
          kind: 'purchase',
          amount: rows[0].pearls,
          key: `purchase:${orderId}`,
          bucket: 'paid',
        });
        await notify(tx, {
          userId,
          kind: 'purchase',
          body: `펄 ${rows[0].pearls}개 충전이 BNB Chain에서 확인됐어요.`,
        });
        return toDto(rows[0]);
      });
    },
  };
}
