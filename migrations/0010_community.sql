CREATE TABLE work_comments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 work_id uuid NOT NULL REFERENCES works(id),
 user_id uuid NOT NULL REFERENCES users(id),
 body text NOT NULL CHECK (char_length(body) <= 300),
 created_at timestamptz NOT NULL DEFAULT now(),
 deleted_at timestamptz,
 hidden_at timestamptz
);
CREATE INDEX work_comments_work_idx ON work_comments(work_id,created_at DESC);
CREATE INDEX work_comments_user_idx ON work_comments(user_id,created_at DESC);
CREATE TABLE notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES users(id),
 kind text NOT NULL CHECK (kind IN ('comment','favorite','purchase','settlement')),
 work_id uuid REFERENCES works(id),
 body text NOT NULL CHECK (char_length(body) <= 200),
 created_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz
);
CREATE INDEX notifications_user_idx ON notifications(user_id,created_at DESC);
REVOKE ALL ON work_comments,notifications FROM PUBLIC;
