CREATE TABLE IF NOT EXISTS "findings" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "domain" varchar(64) NOT NULL DEFAULT 'general',
  "subject_type" varchar(64) NOT NULL DEFAULT '',
  "subject_id" varchar(64) NOT NULL DEFAULT '',
  "severity" varchar(16) NOT NULL DEFAULT 'medium',
  "title" varchar(500) NOT NULL,
  "detail" text NOT NULL DEFAULT '',
  "evidence" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" varchar(32) NOT NULL DEFAULT 'open',
  "history" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "source" varchar(32) NOT NULL DEFAULT 'user',
  "check_id" varchar(64),
  "run_id" varchar(64),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "findings_user_status_idx" ON "findings" ("user_id","status","updated_at");
--> statement-breakpoint
ALTER TABLE "ai_usage" ADD COLUMN IF NOT EXISTS "run_id" varchar(64);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_usage_run_idx" ON "ai_usage" ("run_id");
