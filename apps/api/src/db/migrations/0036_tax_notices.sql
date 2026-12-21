CREATE TABLE IF NOT EXISTS "tax_notices" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "ref" varchar(64) NOT NULL,
  "client" varchar(200) NOT NULL,
  "dept" varchar(20) NOT NULL,
  "section" varchar(40) NOT NULL,
  "title" varchar(300) NOT NULL DEFAULT '',
  "din" varchar(120),
  "period" varchar(40) NOT NULL,
  "received" varchar(40) NOT NULL DEFAULT '',
  "deadline" varchar(10) NOT NULL,
  "priority" varchar(20) NOT NULL DEFAULT 'Normal',
  "status" varchar(40) NOT NULL DEFAULT 'Investigation',
  "assigned_ca" varchar(200) NOT NULL DEFAULT '',
  "data" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tax_notices_user_ref_idx" ON "tax_notices" ("user_id", "ref");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tax_notices_user_deadline_idx" ON "tax_notices" ("user_id", "deadline");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tax_notice_events" (
  "id" varchar(64) PRIMARY KEY,
  "notice_id" varchar(64) NOT NULL REFERENCES "tax_notices"("id") ON DELETE CASCADE,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "actor" varchar(200) NOT NULL DEFAULT '',
  "text" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tax_notice_events_notice_idx" ON "tax_notice_events" ("notice_id", "created_at");
