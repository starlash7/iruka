-- BNB Smart Chain: pearls can be paid in BNB or USDT, and creators claim USDT for pearls readers paid for.
-- Checkpoints restart from the first ledger row on every new contract, so ranges are unique per contract.
-- Rows anchored on the previous network stay as they are; nothing reads them once another contract is configured.
ALTER TABLE pearl_orders ADD COLUMN asset text NOT NULL DEFAULT 'ETH' CHECK (asset IN ('ETH','BNB','USDT'));

ALTER TABLE ledger_checkpoints DROP CONSTRAINT ledger_checkpoints_from_seq_key;
CREATE UNIQUE INDEX ledger_checkpoints_range_idx ON ledger_checkpoints(chain_id, contract, from_seq);

-- share (pearls) was a record only. payout is what the creator can claim, in the smallest USDT unit.
ALTER TABLE creator_settlements ALTER COLUMN share DROP NOT NULL;
ALTER TABLE creator_settlements
  ADD COLUMN paid_spent bigint NOT NULL DEFAULT 0 CHECK (paid_spent >= 0 AND paid_spent <= spent),
  ADD COLUMN payout numeric(78,0) NOT NULL DEFAULT 0 CHECK (payout >= 0),
  ADD COLUMN claimed_at timestamptz;
CREATE INDEX creator_settlements_unclaimed_idx ON creator_settlements(creator_id, checkpoint_id) WHERE claimed_at IS NULL AND payout > 0;
