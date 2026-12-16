CREATE TABLE IF NOT EXISTS ai_usage (
  id varchar(64) PRIMARY KEY,
  user_id varchar(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  thread_id varchar(64),
  purpose varchar(64) NOT NULL DEFAULT 'chat',
  model varchar(200) NOT NULL DEFAULT '',
  prompt_tokens integer NOT NULL DEFAULT 0,
  completion_tokens integer NOT NULL DEFAULT 0,
  total_tokens integer NOT NULL DEFAULT 0,
  outcome varchar(32) NOT NULL DEFAULT 'ok',
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ai_usage_user_created_idx ON ai_usage (user_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ai_usage_thread_idx ON ai_usage (thread_id);
