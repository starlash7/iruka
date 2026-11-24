-- Per-message story effects: stat deltas and the decision taken on this turn.
ALTER TABLE chat_message_presentations ADD COLUMN story jsonb NOT NULL DEFAULT '{}';
