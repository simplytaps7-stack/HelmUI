-- Preliminary product feedback from test users and judges (testimonials, issues, ideas), with an optional screenshot.
CREATE TABLE IF NOT EXISTS "feedback" (
  "id" varchar(64) PRIMARY KEY,
  "user_id" varchar(64) REFERENCES "users"("id") ON DELETE SET NULL,
  "role" varchar(20) NOT NULL DEFAULT '',
  "name" varchar(120) NOT NULL,
  "email" varchar(200) NOT NULL,
  "phone" varchar(40) NOT NULL DEFAULT '',
  "kind" varchar(20) NOT NULL,
  "rating" integer,
  "message" text NOT NULL,
  "page" varchar(60) NOT NULL DEFAULT '',
  "may_publish" boolean NOT NULL DEFAULT false,
  "image" text,
  "image_type" varchar(30),
  "status" varchar(20) NOT NULL DEFAULT 'new',
  "user_agent" varchar(300) NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "feedback_created_idx" ON "feedback" ("created_at");
CREATE INDEX IF NOT EXISTS "feedback_kind_idx" ON "feedback" ("kind", "status");
-- Judges and users are separate groups; only users' testimonials may be shown.
ALTER TABLE "feedback" ADD COLUMN IF NOT EXISTS "audience" varchar(10) NOT NULL DEFAULT 'user';
