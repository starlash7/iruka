-- Account withdrawal: personal data is erased while append-only records stay as anonymous rows.
-- Pinned chat persona fields and finished turn responses may only be cleared inside an erasure
-- transaction (set_config('iruka.account_erasure','on',true)); every other change stays forbidden.
ALTER TABLE users ADD COLUMN deleted_at timestamptz;

CREATE OR REPLACE FUNCTION protect_chat_pins() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF ROW(NEW.user_id,NEW.work_id,NEW.work_version_id) IS DISTINCT FROM ROW(OLD.user_id,OLD.work_id,OLD.work_version_id) THEN
      RAISE EXCEPTION 'chat pins are immutable';
    END IF;
    IF ROW(NEW.persona_id,NEW.persona_snapshot) IS DISTINCT FROM ROW(OLD.persona_id,OLD.persona_snapshot)
      AND NOT (current_setting('iruka.account_erasure', true) = 'on' AND NEW.persona_id IS NULL AND NEW.persona_snapshot = '{}'::jsonb) THEN
      RAISE EXCEPTION 'chat pins are immutable';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM work_versions WHERE id=NEW.work_version_id AND published_at IS NOT NULL) THEN
    RAISE EXCEPTION 'chat requires a published work version';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION protect_turn_request() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'turn request identity is immutable'; END IF;
  IF ROW(NEW.id,NEW.user_id,NEW.chat_id,NEW.idempotency_key,NEW.payload_hash)
      IS DISTINCT FROM ROW(OLD.id,OLD.user_id,OLD.chat_id,OLD.idempotency_key,OLD.payload_hash) THEN
    RAISE EXCEPTION 'turn request identity is immutable';
  END IF;
  IF current_setting('iruka.account_erasure', true) = 'on' AND NEW.response IS NULL AND NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;
  IF OLD.status IN ('succeeded','failed','aborted') THEN
    RAISE EXCEPTION 'terminal turn request is immutable';
  END IF;
  IF OLD.status = 'running' AND NEW.status = 'pending' THEN RAISE EXCEPTION 'invalid turn transition'; END IF;
  RETURN NEW;
END $$;
