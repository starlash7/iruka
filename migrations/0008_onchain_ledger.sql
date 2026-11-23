-- GIWA on-chain ledger: pearl purchases paid on chain, Merkle checkpoints of the ledger, and
-- creator settlement records anchored with each checkpoint. No personal data goes on chain.
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='credit_ledger'::regclass AND contype='c' LOOP
    EXECUTE format('ALTER TABLE credit_ledger DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;
ALTER TABLE credit_ledger
  ADD CONSTRAINT credit_ledger_bucket_check CHECK (bucket IN ('free','paid')),
  ADD CONSTRAINT credit_ledger_kind_check CHECK (kind IN ('grant','reserve','charge','release','purchase')),
  ADD CONSTRAINT credit_ledger_key_length CHECK (length(idempotency_key) BETWEEN 1 AND 200),
  ADD CONSTRAINT credit_ledger_amount_sign CHECK (
    (kind IN ('grant','release','purchase') AND amount > 0) OR (kind='reserve' AND amount < 0) OR (kind='charge' AND amount = 0)),
  ADD CONSTRAINT credit_ledger_turn_required CHECK (kind IN ('grant','purchase') OR turn_request_id IS NOT NULL),
  ADD CONSTRAINT credit_ledger_purchase_paid CHECK ((kind='purchase') = (bucket='paid'));

CREATE TABLE pearl_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id text NOT NULL UNIQUE CHECK (order_id ~ '^0x[0-9a-f]{64}$'),
  user_id uuid NOT NULL REFERENCES users(id),
  package_id text NOT NULL,
  pearls integer NOT NULL CHECK (pearls > 0),
  price_wei numeric(78,0) NOT NULL CHECK (price_wei > 0),
  chain_id integer NOT NULL,
  contract text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid')),
  tx_hash text UNIQUE CHECK (tx_hash IS NULL OR tx_hash ~ '^0x[0-9a-f]{64}$'),
  payer text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  CHECK ((status='paid') = (tx_hash IS NOT NULL AND paid_at IS NOT NULL))
);
CREATE INDEX pearl_orders_user_idx ON pearl_orders(user_id, created_at DESC);

CREATE TABLE ledger_checkpoints (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  from_seq bigint NOT NULL UNIQUE CHECK (from_seq >= 0),
  to_seq bigint NOT NULL CHECK (to_seq > from_seq),
  root text NOT NULL CHECK (root ~ '^0x[0-9a-f]{64}$'),
  leaf_count integer NOT NULL CHECK (leaf_count > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','submitted','anchored')),
  chain_id integer NOT NULL,
  contract text NOT NULL,
  chain_index integer,
  tx_hash text UNIQUE,
  block_number bigint,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  anchored_at timestamptz,
  CHECK ((status='anchored') = (tx_hash IS NOT NULL AND anchored_at IS NOT NULL AND chain_index IS NOT NULL))
);

CREATE TABLE creator_settlements (
  checkpoint_id bigint NOT NULL REFERENCES ledger_checkpoints(id),
  work_id uuid NOT NULL REFERENCES works(id),
  creator_id uuid NOT NULL REFERENCES users(id),
  spent bigint NOT NULL CHECK (spent > 0),
  share bigint NOT NULL CHECK (share >= 0 AND share <= spent),
  PRIMARY KEY (checkpoint_id, work_id)
);
CREATE INDEX creator_settlements_creator_idx ON creator_settlements(creator_id, checkpoint_id DESC);

REVOKE ALL ON pearl_orders, ledger_checkpoints, creator_settlements FROM PUBLIC;
