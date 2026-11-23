-- Withdrawn logins: only a one-way hash of the Privy DID, kept briefly so delete-and-rejoin cannot
-- collect another free daily grant. Rows older than a week are purged by maintenance.
CREATE TABLE account_erasures (
  did_hash text NOT NULL CHECK (did_hash ~ '^[0-9a-f]{64}$'),
  erased_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX account_erasures_hash_idx ON account_erasures(did_hash, erased_at DESC);
REVOKE ALL ON account_erasures FROM PUBLIC;
