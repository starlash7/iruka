import { concat, encodeAbiParameters, keccak256, stringToHex, type Hex } from 'viem';

/** Ledger leaf as disclosed to its owner. Only Merkle roots of these leaves go on chain. */
export interface LedgerLeaf {
  seq: string;
  entryId: string;
  userTag: Hex;
  kind: string;
  amount: string;
  turnTag: Hex;
  createdAt: number;
}
/** Creator settlement leaf for one work inside one checkpoint range. */
export interface SettlementLeaf {
  fromSeq: string;
  toSeq: string;
  workTag: Hex;
  creatorTag: Hex;
  spent: string;
  /** Part of `spent` that readers had paid for. Free pearls earn nothing. */
  paidSpent: string;
  /** What the creator can claim, in the smallest USDT unit. */
  payout: string;
}
/** One checkpoint as our server lists it, against what the contract stores under the same index. */
export function sameCheckpoint(
  shown: { fromSeq: string; toSeq: string; root: string; leafCount: number },
  stored: { fromSeq: bigint; toSeq: bigint; root: string; leafCount: number },
): boolean {
  return (
    shown.root.toLowerCase() === stored.root.toLowerCase() &&
    BigInt(shown.fromSeq) === stored.fromSeq &&
    BigInt(shown.toSeq) === stored.toSeq &&
    shown.leafCount === stored.leafCount
  );
}
export const zeroTag: Hex = `0x${'0'.repeat(64)}`;
const tag = (domain: string, id: string): Hex => keccak256(stringToHex(`iruka:${domain}:${id}`));
export const userTag = (userId: string) => tag('user', userId);
export const workTag = (workId: string) => tag('work', workId);
export const turnTag = (turnId: string | null) => (turnId ? tag('turn', turnId) : zeroTag);
const uuidWord = (id: string): Hex => `0x${id.replace(/-/g, '').toLowerCase().padEnd(64, '0')}`;

export function hashLedgerLeaf(leaf: LedgerLeaf): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: 'string' },
        { type: 'uint64' },
        { type: 'bytes32' },
        { type: 'bytes32' },
        { type: 'string' },
        { type: 'int256' },
        { type: 'bytes32' },
        { type: 'uint64' },
      ],
      [
        'iruka.entry.v1',
        BigInt(leaf.seq),
        uuidWord(leaf.entryId),
        leaf.userTag,
        leaf.kind,
        BigInt(leaf.amount),
        leaf.turnTag,
        BigInt(leaf.createdAt),
      ],
    ),
  );
}
/** Must match settlementLeaf in contracts/src/IrukaLedger.sol. */
export function hashSettlementLeaf(leaf: SettlementLeaf): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: 'string' },
        { type: 'uint64' },
        { type: 'uint64' },
        { type: 'bytes32' },
        { type: 'bytes32' },
        { type: 'uint256' },
        { type: 'uint256' },
        { type: 'uint256' },
      ],
      [
        'iruka.settlement.v2',
        BigInt(leaf.fromSeq),
        BigInt(leaf.toSeq),
        leaf.workTag,
        leaf.creatorTag,
        BigInt(leaf.spent),
        BigInt(leaf.paidSpent),
        BigInt(leaf.payout),
      ],
    ),
  );
}
const hashPair = (a: Hex, b: Hex): Hex =>
  keccak256(a.toLowerCase() < b.toLowerCase() ? concat([a, b]) : concat([b, a]));

/** Sorted-pair Merkle tree; an odd node is promoted unchanged to the next level. */
export function merkleRoot(leaves: readonly Hex[]): Hex {
  if (!leaves.length) throw new Error('empty tree');
  let level = [...leaves];
  while (level.length > 1) {
    const next: Hex[] = [];
    for (let i = 0; i < level.length; i += 2)
      next.push(i + 1 < level.length ? hashPair(level[i], level[i + 1]) : level[i]);
    level = next;
  }
  return level[0];
}
export function merkleProof(leaves: readonly Hex[], index: number): Hex[] {
  if (index < 0 || index >= leaves.length) throw new Error('leaf index out of range');
  const proof: Hex[] = [];
  let level = [...leaves],
    position = index;
  while (level.length > 1) {
    const sibling = position ^ 1;
    if (sibling < level.length) proof.push(level[sibling]);
    const next: Hex[] = [];
    for (let i = 0; i < level.length; i += 2)
      next.push(i + 1 < level.length ? hashPair(level[i], level[i + 1]) : level[i]);
    level = next;
    position = Math.floor(position / 2);
  }
  return proof;
}
export function verifyMerkleProof(leaf: Hex, proof: readonly Hex[], root: Hex): boolean {
  return (
    proof.reduce<Hex>((node, sibling) => hashPair(node, sibling), leaf).toLowerCase() ===
    root.toLowerCase()
  );
}
