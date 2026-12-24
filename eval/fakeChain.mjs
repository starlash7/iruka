import { encodeAbiParameters, keccak256, stringToHex } from 'viem';
import { hashSettlementLeaf, verifyMerkleProof } from '../src/shared/ledgerProof.ts';

/**
 * An in-memory stand-in for contracts/src/IrukaLedger.sol with the same rules: contiguous checkpoints, a claim pays only leaves
 * inside an anchored root, once, to the wallet the keeper signed for. The real contract is covered by `forge test` and
 * tests/onchain-anvil.test.mjs.
 */
export function createFakeChain({ contract = `0x${'aa'.repeat(20)}`, pool = 10n ** 21n } = {}) {
  const purchases = new Map(),
    commits = [],
    claimed = new Set(),
    paid = new Map();
  let transactions = 0;
  const hash = (text) => keccak256(stringToHex(`${contract}:${text}`));
  const sign = ({ creatorTag, wallet, deadline }) =>
    keccak256(
      encodeAbiParameters(
        [{ type: 'bytes32' }, { type: 'address' }, { type: 'uint256' }],
        [creatorTag, wallet, deadline],
      ),
    );
  return {
    commits,
    purchases,
    paid,
    chainId: 97,
    contract,
    explorerUrl: 'https://explorer.test',
    canCommit: true,
    async commitCheckpoint(input) {
      if (input.fromSeq !== (commits.at(-1)?.toSeq ?? 0n)) throw new Error('SequenceGap');
      commits.push(input);
      return hash(`commit-${commits.length}`);
    },
    async readCheckpointReceipt(tx) {
      const index = commits.findIndex((_, i) => hash(`commit-${i + 1}`) === tx);
      return index < 0 ? null : { index, blockNumber: 100n + BigInt(index) };
    },
    async readPurchase(tx) {
      return purchases.get(tx) ?? null;
    },
    signClaim: async (input) => sign(input),
    readClaimed: async (leaves) => leaves.map((leaf) => claimed.has(leaf)),
    readPool: async () => pool,
    /** What a wallet does. Returns the transaction hash the browser would send to the server. */
    pay(order, { asset = order.asset, value = BigInt(order.valueWei) } = {}) {
      const tx = hash(`pay-${++transactions}`);
      purchases.set(tx, {
        orderId: order.orderId,
        payer: `0x${'b0'.repeat(20)}`,
        asset,
        value,
        blockNumber: 5n,
      });
      return tx;
    },
    claim(input) {
      if (sign({ ...input, deadline: BigInt(input.deadline) }) !== input.signature)
        throw new Error('InvalidClaim');
      const leaves = input.items.map((item) => {
        const leaf = hashSettlementLeaf({ ...item.leaf, creatorTag: input.creatorTag });
        if (claimed.has(leaf)) throw new Error('AlreadyClaimed');
        if (!verifyMerkleProof(leaf, item.proof, commits[item.checkpoint.index].root))
          throw new Error('InvalidClaim');
        return leaf;
      });
      const total = input.items.reduce((sum, item) => sum + BigInt(item.leaf.payout), 0n);
      if (total > pool) throw new Error('TransferFailed');
      pool -= total;
      leaves.forEach((leaf) => claimed.add(leaf));
      paid.set(input.wallet, (paid.get(input.wallet) ?? 0n) + total);
      return total;
    },
  };
}
