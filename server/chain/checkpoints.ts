import { getAddress, isAddress, zeroAddress, type Hex } from 'viem';
import type { Database } from '../db/index.ts';
import {
  hashLedgerLeaf,
  hashSettlementLeaf,
  merkleProof,
  merkleRoot,
  turnTag,
  userTag,
  workTag,
  type LedgerLeaf,
  type SettlementLeaf,
} from '../../src/shared/ledgerProof.ts';
import type { LedgerChain } from './client.ts';
import { pearlValue } from './config.ts';
import { ApiError } from '../core/errors.ts';
import { notify } from '../community/notify.ts';

type EntryRow = {
  id: string;
  seq: string;
  user_id: string;
  kind: string;
  amount: string;
  turn_request_id: string | null;
  created: string;
};
type SettlementRow = {
  work_id: string;
  creator_id: string;
  spent: string;
  paid_spent: string;
  payout: string;
};
export interface CheckpointRow {
  id: string;
  from_seq: string;
  to_seq: string;
  root: Hex;
  leaf_count: number;
  status: 'pending' | 'submitted' | 'anchored';
  chain_index: number | null;
  tx_hash: Hex | null;
  block_number: string | null;
  created_at: string;
}
const maxLeaves = 2000;

const toLedgerLeaf = (row: EntryRow): LedgerLeaf => ({
  seq: row.seq,
  entryId: row.id,
  userTag: userTag(row.user_id),
  kind: row.kind,
  amount: row.amount,
  turnTag: turnTag(row.turn_request_id),
  createdAt: Number(row.created),
});
const toSettlementLeaf = (from: string, to: string, row: SettlementRow): SettlementLeaf => ({
  fromSeq: from,
  toSeq: to,
  workTag: workTag(row.work_id),
  creatorTag: userTag(row.creator_id),
  spent: row.spent,
  paidSpent: row.paid_spent,
  payout: row.payout,
});
async function entryRows(db: Database, from: string, to: string) {
  return (
    await db.query<EntryRow>(
      `SELECT id::text,seq::text,user_id::text,kind,amount::text,turn_request_id::text,extract(epoch FROM created_at)::bigint::text AS created
  FROM credit_ledger WHERE seq>$1::bigint AND seq<=$2::bigint ORDER BY seq`,
      [from, to],
    )
  ).rows;
}
/** Leaves in a fixed order: ledger rows by seq, then settlements by work id. Rows are append-only, so this is reproducible. */
async function checkpointLeaves(
  db: Database,
  checkpoint: { id: string; from_seq: string; to_seq: string },
) {
  const entries = await entryRows(db, checkpoint.from_seq, checkpoint.to_seq);
  const settlements = (
    await db.query<SettlementRow>(
      'SELECT work_id::text,creator_id::text,spent::text,paid_spent::text,payout::text FROM creator_settlements WHERE checkpoint_id=$1 ORDER BY work_id',
      [checkpoint.id],
    )
  ).rows;
  const ledger = entries.map(toLedgerLeaf),
    settled = settlements.map((row) =>
      toSettlementLeaf(checkpoint.from_seq, checkpoint.to_seq, row),
    );
  return {
    entries,
    ledger,
    settlements,
    settled,
    hashes: [...ledger.map(hashLedgerLeaf), ...settled.map(hashSettlementLeaf)],
  };
}

export interface ChainKeeper {
  run(): Promise<void>;
}
/**
 * What readers used on each work in (from, to], and how much of it they had paid for. Free pearls are used first, so the paid
 * pearls a reader has used by any moment are the highest point that (used − granted) had reached. Grants never bring that down.
 */
async function settle(tx: Database, from: string, to: string, creatorShareBps: number) {
  return (
    await tx.query<SettlementRow>(
      `WITH charges AS (
    SELECT c.user_id,c.seq,c.turn_request_id,(SELECT -sum(x.amount) FROM credit_ledger x WHERE x.turn_request_id=c.turn_request_id) AS used
     FROM credit_ledger c WHERE c.kind='charge' AND c.seq<=$2::bigint
      AND c.user_id IN (SELECT user_id FROM credit_ledger WHERE kind='charge' AND seq>$1::bigint AND seq<=$2::bigint)),
   steps AS (
    SELECT user_id,seq,turn_request_id,used,sum(used-granted) OVER (PARTITION BY user_id ORDER BY seq) AS debt FROM (
     SELECT user_id,seq,turn_request_id,used,0::bigint AS granted FROM charges
     UNION ALL SELECT user_id,seq,NULL,0,amount FROM credit_ledger WHERE kind='grant' AND seq<=$2::bigint AND user_id IN (SELECT user_id FROM charges)) e),
   paid AS (SELECT *,greatest(0,max(debt) OVER (PARTITION BY user_id ORDER BY seq)) AS paid_through FROM steps),
   turns AS (SELECT seq,turn_request_id,used,paid_through-lag(paid_through,1,0) OVER (PARTITION BY user_id ORDER BY seq) AS paid FROM paid)
  SELECT w.id::text AS work_id,w.owner_id::text AS creator_id,sum(t.used)::text AS spent,sum(t.paid)::text AS paid_spent,
    floor(sum(t.paid)*$3::numeric*$4::numeric/10000)::numeric(78,0)::text AS payout
   FROM turns t JOIN turn_requests r ON r.id=t.turn_request_id JOIN chats ch ON ch.id=r.chat_id JOIN works w ON w.id=ch.work_id
   WHERE t.seq>$1::bigint AND t.used>0 GROUP BY w.id,w.owner_id ORDER BY w.id`,
      [from, to, creatorShareBps, pearlValue.toString()],
    )
  ).rows;
}

/** Hourly: seal settled ledger rows into one checkpoint, then anchor its Merkle root on BNB Smart Chain. A new contract starts again from the first row. */
/** settleDelayMs keeps just-committed rows out so a slower transaction cannot land below a sealed range. */
export function createChainKeeper({
  db,
  chain,
  intervalMs,
  creatorShareBps,
  settleDelayMs = 60_000,
  now = () => Date.now(),
}: {
  db: Database;
  chain: LedgerChain;
  intervalMs: number;
  creatorShareBps: number;
  settleDelayMs?: number;
  now?: () => number;
}): ChainKeeper {
  let running = false;
  const deployment = [chain.chainId, chain.contract];
  async function createCheckpoint() {
    return db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock(20261124)');
      const open = await tx.query(
        "SELECT id FROM ledger_checkpoints WHERE status<>'anchored' AND chain_id=$1 AND contract=$2 LIMIT 1",
        deployment,
      );
      if (open.rows.length) return;
      const last = (
        await tx.query<{ to_seq: string | null; created_at: string | null }>(
          'SELECT max(to_seq)::text AS to_seq,max(created_at)::text AS created_at FROM ledger_checkpoints WHERE chain_id=$1 AND contract=$2',
          deployment,
        )
      ).rows[0];
      if (last.created_at && now() - new Date(last.created_at).getTime() < intervalMs) return;
      const from = last.to_seq ?? '0';
      const range = (
        await tx.query<{ to_seq: string | null }>(
          `SELECT max(seq)::text AS to_seq FROM (SELECT seq FROM credit_ledger
    WHERE seq>$1::bigint AND created_at<=now()-($2::bigint*interval '1 millisecond') ORDER BY seq LIMIT ${maxLeaves}) s`,
          [from, settleDelayMs],
        )
      ).rows[0];
      if (!range.to_seq) return;
      const to = range.to_seq;
      const settlements = await settle(tx, from, to, creatorShareBps);
      const leaves = [
        ...(await entryRows(tx, from, to)).map((row) => hashLedgerLeaf(toLedgerLeaf(row))),
        ...settlements.map((row) => hashSettlementLeaf(toSettlementLeaf(from, to, row))),
      ];
      const { rows } = await tx.query<{ id: string }>(
        `INSERT INTO ledger_checkpoints(from_seq,to_seq,root,leaf_count,chain_id,contract)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING id::text`,
        [from, to, merkleRoot(leaves).toLowerCase(), leaves.length, chain.chainId, chain.contract],
      );
      for (const row of settlements)
        await tx.query(
          'INSERT INTO creator_settlements(checkpoint_id,work_id,creator_id,spent,paid_spent,payout) VALUES($1,$2,$3,$4,$5,$6)',
          [rows[0].id, row.work_id, row.creator_id, row.spent, row.paid_spent, row.payout],
        );
    });
  }
  async function advance() {
    const { rows } = await db.query<CheckpointRow>(
      "SELECT id::text,from_seq::text,to_seq::text,root,leaf_count,status,tx_hash FROM ledger_checkpoints WHERE status<>'anchored' AND chain_id=$1 AND contract=$2 ORDER BY id LIMIT 1",
      deployment,
    );
    const checkpoint = rows[0];
    if (!checkpoint) return;
    if (!checkpoint.tx_hash) {
      try {
        const txHash = await chain.commitCheckpoint({
          fromSeq: BigInt(checkpoint.from_seq),
          toSeq: BigInt(checkpoint.to_seq),
          root: checkpoint.root,
          leafCount: checkpoint.leaf_count,
        });
        await db.query(
          "UPDATE ledger_checkpoints SET status='submitted',tx_hash=$2,error=NULL WHERE id=$1 AND tx_hash IS NULL",
          [checkpoint.id, txHash.toLowerCase()],
        );
      } catch (error) {
        await db.query('UPDATE ledger_checkpoints SET error=$2 WHERE id=$1', [
          checkpoint.id,
          String((error as Error).message ?? error).slice(0, 300),
        ]);
      }
      return;
    }
    try {
      const receipt = await chain.readCheckpointReceipt(checkpoint.tx_hash);
      if (!receipt) return;
      await db.transaction(async (tx) => {
        await tx.query(
          "UPDATE ledger_checkpoints SET status='anchored',chain_index=$2,block_number=$3,anchored_at=now(),error=NULL WHERE id=$1",
          [checkpoint.id, receipt.index, receipt.blockNumber.toString()],
        );
        const settled = await tx.query<{ creator_id: string; work_id: string; title: string }>(
          'SELECT s.creator_id::text,s.work_id::text,w.title FROM creator_settlements s JOIN works w ON w.id=s.work_id WHERE s.checkpoint_id=$1 AND s.payout>0',
          [checkpoint.id],
        );
        for (const row of settled.rows)
          await notify(tx, {
            userId: row.creator_id,
            kind: 'settlement',
            workId: row.work_id,
            body: `「${row.title}」 정산이 기록됐어요. 스튜디오에서 받을 수 있어요.`,
          });
      });
    } catch (error) {
      // A reverted commit is retried with a fresh transaction.
      await db.query(
        "UPDATE ledger_checkpoints SET status='pending',tx_hash=NULL,error=$2 WHERE id=$1",
        [checkpoint.id, String((error as Error).message ?? error).slice(0, 300)],
      );
    }
  }
  return {
    async run() {
      if (running || !chain.canCommit) return;
      running = true;
      try {
        await advance();
        await createCheckpoint();
        await advance();
      } finally {
        running = false;
      }
    },
  };
}

export interface ProofItem {
  leaf: LedgerLeaf;
  leafHash: Hex;
  proof: Hex[];
  checkpoint: CheckpointProof;
}
export interface SettlementProofItem {
  leaf: SettlementLeaf;
  leafHash: Hex;
  proof: Hex[];
  checkpoint: CheckpointProof;
}
export interface PublicLedger {
  chainId: number;
  contract: Hex;
  explorerUrl: string;
  total: number;
  checkpoints: Array<CheckpointProof & { leafCount: number; createdAt: string }>;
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
const claimBatch = 40,
  claimMinutes = 10;
const settlementSource =
  'FROM creator_settlements s JOIN works w ON w.id=s.work_id JOIN ledger_checkpoints c ON c.id=s.checkpoint_id WHERE s.creator_id=$1 AND c.chain_id=$2 AND c.contract=$3';
/** Owner-only Merkle proofs for anchored ledger rows and creator settlements. */
export function createProofService({ db, chain }: { db: Database; chain: LedgerChain }) {
  const deployment = [chain.chainId, chain.contract],
    cache = new Map<string, Awaited<ReturnType<typeof checkpointLeaves>>>();
  async function leavesFor(checkpoint: CheckpointRow) {
    let value = cache.get(checkpoint.id);
    if (!value) {
      value = await checkpointLeaves(db, checkpoint);
      if (
        value.hashes.length !== checkpoint.leaf_count ||
        merkleRoot(value.hashes).toLowerCase() !== checkpoint.root.toLowerCase()
      )
        throw new Error('checkpoint leaves do not match root');
      cache.set(checkpoint.id, value);
      if (cache.size > 20) cache.delete(cache.keys().next().value!);
    }
    return value;
  }
  const describe = (checkpoint: CheckpointRow): CheckpointProof => ({
    index: checkpoint.chain_index!,
    fromSeq: checkpoint.from_seq,
    toSeq: checkpoint.to_seq,
    root: checkpoint.root,
    txHash: checkpoint.tx_hash!,
    blockNumber: checkpoint.block_number!,
    explorerUrl: `${chain.explorerUrl}/tx/${checkpoint.tx_hash}`,
  });
  const anchoredColumns =
    'id::text,from_seq::text,to_seq::text,root,leaf_count,status,chain_index,tx_hash,block_number::text,created_at::text';
  return {
    async anchoredThrough(): Promise<string> {
      return (
        (
          await db.query<{ to_seq: string | null }>(
            "SELECT max(to_seq)::text AS to_seq FROM ledger_checkpoints WHERE status='anchored' AND chain_id=$1 AND contract=$2",
            deployment,
          )
        ).rows[0].to_seq ?? '0'
      );
    },
    /** The public list: what the contract stores for our newest checkpoints. Nothing here says who used pearls, on what, or what is still owed. */
    async publicLedger(): Promise<PublicLedger> {
      const { rows } = await db.query<CheckpointRow & { total: string }>(
        `SELECT ${anchoredColumns},count(*) OVER ()::text AS total FROM ledger_checkpoints WHERE status='anchored' AND chain_id=$1 AND contract=$2 ORDER BY chain_index DESC LIMIT 20`,
        deployment,
      );
      return {
        chainId: chain.chainId,
        contract: chain.contract,
        explorerUrl: chain.explorerUrl,
        total: Number(rows[0]?.total ?? 0),
        checkpoints: rows.map((row) => ({
          ...describe(row),
          leafCount: row.leaf_count,
          createdAt: new Date(row.created_at).toISOString(),
        })),
      };
    },
    async entryProofs(userId: string, entryId: string): Promise<ProofItem[]> {
      const { rows } = await db.query<{ seq: string }>(
        `SELECT l.seq::text FROM credit_ledger l WHERE l.user_id=$1 AND (l.id::text=$2 OR l.turn_request_id=(
     SELECT turn_request_id FROM credit_ledger WHERE id::text=$2 AND user_id=$1)) ORDER BY l.seq`,
        [userId, entryId],
      );
      const items: ProofItem[] = [];
      for (const { seq } of rows) {
        const checkpoint = (
          await db.query<CheckpointRow>(
            `SELECT ${anchoredColumns} FROM ledger_checkpoints WHERE status='anchored' AND from_seq<$1::bigint AND to_seq>=$1::bigint AND chain_id=$2 AND contract=$3`,
            [seq, ...deployment],
          )
        ).rows[0];
        if (!checkpoint) continue;
        const leaves = await leavesFor(checkpoint),
          index = leaves.entries.findIndex((row) => row.seq === seq);
        items.push({
          leaf: leaves.ledger[index],
          leafHash: leaves.hashes[index],
          proof: merkleProof(leaves.hashes, index),
          checkpoint: describe(checkpoint),
        });
      }
      return items;
    },
    async settlements(creatorId: string) {
      // The list still opens when the network does not answer; the claim itself insists on a fresh answer.
      await syncClaims(creatorId).catch(() =>
        console.error('Claim status refresh failed; showing the last known one'),
      );
      const { rows } = await db.query<{
        checkpoint_id: string;
        work_id: string;
        title: string;
        spent: string;
        paid_spent: string;
        payout: string;
        status: string;
        claimed: boolean;
        created_at: string;
      }>(
        `SELECT s.checkpoint_id::text,s.work_id::text,w.title,
     s.spent::text,s.paid_spent::text,s.payout::text,c.status,s.claimed_at IS NOT NULL AS claimed,c.created_at::text ${settlementSource} ORDER BY s.checkpoint_id DESC,w.title LIMIT 100`,
        [creatorId, ...deployment],
      );
      const totals = (
        await db.query<Record<'spent' | 'paid' | 'claimable' | 'claimed', string>>(
          `SELECT COALESCE(sum(s.spent),0)::text AS spent,COALESCE(sum(s.paid_spent),0)::text AS paid,
     COALESCE(sum(s.payout) FILTER (WHERE s.claimed_at IS NULL AND c.status='anchored'),0)::text AS claimable,COALESCE(sum(s.payout) FILTER (WHERE s.claimed_at IS NOT NULL),0)::text AS claimed ${settlementSource}`,
          [creatorId, ...deployment],
        )
      ).rows[0];
      const items = [];
      for (const row of rows)
        items.push({
          workId: row.work_id,
          title: row.title,
          spent: Number(row.spent),
          paidSpent: Number(row.paid_spent),
          payout: row.payout,
          status:
            row.status !== 'anchored'
              ? ('pending' as const)
              : row.claimed
                ? ('claimed' as const)
                : ('anchored' as const),
          createdAt: new Date(row.created_at).toISOString(),
          proof:
            row.status === 'anchored'
              ? await settlementProof(row.checkpoint_id, row.work_id)
              : null,
        });
      return {
        totalSpent: Number(totals.spent),
        totalPaidSpent: Number(totals.paid),
        claimable: totals.claimable,
        claimed: totals.claimed,
        items,
      };
    },
    /** Everything the creator's wallet needs to claim its oldest unpaid settlements in one transaction. */
    async claim(creatorId: string, wallet: unknown) {
      if (typeof wallet !== 'string' || !isAddress(wallet) || wallet === zeroAddress)
        throw new ApiError('INVALID_REQUEST', '받을 지갑 주소를 확인해 주세요.');
      if (!chain.canCommit)
        throw new ApiError('SERVICE_UNAVAILABLE', '정산 수령을 준비하고 있어요.');
      await syncClaims(creatorId);
      const rows = await unclaimed(creatorId, claimBatch);
      if (!rows.length) throw new ApiError('CONFLICT', '지금 받을 정산이 없어요.');
      const total = rows.reduce((sum, row) => sum + BigInt(row.payout), 0n);
      if ((await chain.readPool()) < total)
        throw new ApiError('CONFLICT', '정산 재원을 채우고 있어요. 잠시 후 다시 시도해 주세요.');
      const items = await Promise.all(
        rows.map((row) => settlementProof(row.checkpoint_id, row.work_id)),
      );
      const deadline = BigInt(Math.floor(Date.now() / 1000) + claimMinutes * 60),
        creatorTag = userTag(creatorId);
      return {
        contract: chain.contract,
        chainId: chain.chainId,
        creatorTag,
        wallet: getAddress(wallet),
        deadline: deadline.toString(),
        total: total.toString(),
        signature: await chain.signClaim({ creatorTag, wallet: getAddress(wallet), deadline }),
        items,
      };
    },
  };
  function unclaimed(creatorId: string, limit: number) {
    return db
      .query<{ checkpoint_id: string; work_id: string; payout: string }>(
        `SELECT s.checkpoint_id::text,s.work_id::text,s.payout::text ${settlementSource}
   AND c.status='anchored' AND s.claimed_at IS NULL AND s.payout>0 ORDER BY s.checkpoint_id,s.work_id LIMIT ${limit}`,
        [creatorId, ...deployment],
      )
      .then((result) => result.rows);
  }
  async function settlementProof(
    checkpointId: string,
    workId: string,
  ): Promise<SettlementProofItem> {
    const checkpoint = (
      await db.query<CheckpointRow>(
        `SELECT ${anchoredColumns} FROM ledger_checkpoints WHERE id=$1`,
        [checkpointId],
      )
    ).rows[0];
    const leaves = await leavesFor(checkpoint),
      index = leaves.settlements.findIndex((item) => item.work_id === workId),
      offset = leaves.ledger.length + index;
    return {
      leaf: leaves.settled[index],
      leafHash: leaves.hashes[offset],
      proof: merkleProof(leaves.hashes, offset),
      checkpoint: describe(checkpoint),
    };
  }
  /** The contract decides what is paid; claimed_at only remembers its answer. The oldest rows are the ones a claim takes first. */
  async function syncClaims(creatorId: string) {
    const rows = await unclaimed(creatorId, claimBatch * 2);
    if (!rows.length) return;
    const claimed = await chain.readClaimed(
      await Promise.all(
        rows.map(async (row) => (await settlementProof(row.checkpoint_id, row.work_id)).leafHash),
      ),
    );
    for (const [index, row] of rows.entries())
      if (claimed[index])
        await db.query(
          'UPDATE creator_settlements SET claimed_at=now() WHERE checkpoint_id=$1 AND work_id=$2 AND claimed_at IS NULL',
          [row.checkpoint_id, row.work_id],
        );
  }
}
