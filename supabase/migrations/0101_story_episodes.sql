-- Episode completions are recorded per assistant message, so the current episode follows the selected branch.
ALTER TABLE chat_message_presentations ADD COLUMN episodes jsonb NOT NULL DEFAULT '[]';
