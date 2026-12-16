CREATE TABLE IF NOT EXISTS re_leads (
  id varchar(64) PRIMARY KEY,
  user_id varchar(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name varchar(200) NOT NULL,
  email varchar(320) NOT NULL DEFAULT '',
  phone varchar(40) NOT NULL DEFAULT '',
  interest varchar(300) NOT NULL DEFAULT '',
  budget varchar(80) NOT NULL DEFAULT '',
  source varchar(80) NOT NULL DEFAULT 'manual',
  stage varchar(32) NOT NULL DEFAULT 'new',
  notes text NOT NULL DEFAULT '',
  next_follow_up_at timestamptz,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS re_leads_user_activity_idx ON re_leads (user_id, last_activity_at);
