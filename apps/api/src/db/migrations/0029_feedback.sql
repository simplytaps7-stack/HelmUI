CREATE TABLE IF NOT EXISTS "feedback" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) REFERENCES "users"("id") ON DELETE SET NULL,
  "audience" varchar(16) NOT NULL DEFAULT 'user',
  "role" varchar(32) NOT NULL DEFAULT '',
  "name" varchar(120) NOT NULL,
  "email" varchar(200) NOT NULL,
  "phone" varchar(40) NOT NULL DEFAULT '',
  "kind" varchar(16) NOT NULL,
  "rating" integer,
  "message" text NOT NULL,
  "page" varchar(60) NOT NULL DEFAULT '',
  "may_publish" boolean NOT NULL DEFAULT false,
  "image" text,
  "image_type" varchar(32),
  "user_agent" varchar(300) NOT NULL DEFAULT '',
  "status" varchar(16) NOT NULL DEFAULT 'new',
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "feedback_created_idx" ON "feedback" ("created_at");
