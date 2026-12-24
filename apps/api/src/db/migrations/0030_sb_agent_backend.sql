ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "lead_automation_paused" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "lead_settings" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "maintenance" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "assigned_user_id" varchar(64) REFERENCES "users"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "priority" varchar(16) DEFAULT 'unscored' NOT NULL;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "contact_state" varchar(20) DEFAULT 'not_attempted' NOT NULL;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "consent" varchar(16) DEFAULT 'unknown' NOT NULL;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "score" integer;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "score_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "qualification" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "next_action" varchar(300) DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "lost_reason" varchar(300) DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "sla_due_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "first_response_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "last_contact_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "cadence" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "re_leads_assigned_idx" ON "re_leads" ("assigned_user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sb_services" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(200) NOT NULL,
  "category" varchar(80) DEFAULT '' NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "price" bigint,
  "price_label" varchar(80) DEFAULT '' NOT NULL,
  "area" varchar(120) DEFAULT '' NOT NULL,
  "status" varchar(16) DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sb_deals" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "title" varchar(300) NOT NULL,
  "lead_id" varchar(64) REFERENCES "re_leads"("id") ON DELETE SET NULL,
  "service_id" varchar(64) REFERENCES "sb_services"("id") ON DELETE SET NULL,
  "stage" varchar(32) DEFAULT 'qualified' NOT NULL,
  "value" bigint,
  "notes" text DEFAULT '' NOT NULL,
  "expected_close_at" timestamp with time zone,
  "closed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sb_team_members" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(200) NOT NULL,
  "role" varchar(120) DEFAULT '' NOT NULL,
  "email" varchar(320) DEFAULT '' NOT NULL,
  "phone" varchar(40) DEFAULT '' NOT NULL,
  "status" varchar(16) DEFAULT 'active' NOT NULL,
  "access" varchar(16) DEFAULT 'member' NOT NULL,
  "notes" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sb_records" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "kind" varchar(24) NOT NULL,
  "title" varchar(300) NOT NULL,
  "status" varchar(24) DEFAULT 'open' NOT NULL,
  "lead_id" varchar(64) REFERENCES "re_leads"("id") ON DELETE SET NULL,
  "data" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "due_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "feedback" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) REFERENCES "users"("id") ON DELETE SET NULL,
  "audience" varchar(10) DEFAULT 'user' NOT NULL,
  "name" varchar(120) NOT NULL,
  "email" varchar(200) NOT NULL,
  "phone" varchar(40) DEFAULT '' NOT NULL,
  "kind" varchar(20) NOT NULL,
  "rating" integer,
  "message" text NOT NULL,
  "page" varchar(60) DEFAULT '' NOT NULL,
  "may_publish" boolean DEFAULT false NOT NULL,
  "image" text,
  "image_type" varchar(30),
  "status" varchar(20) DEFAULT 'new' NOT NULL,
  "user_agent" varchar(300) DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sb_services_user_idx" ON "sb_services" ("user_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sb_deals_user_idx" ON "sb_deals" ("user_id","updated_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sb_deals_lead_idx" ON "sb_deals" ("lead_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sb_team_members_user_idx" ON "sb_team_members" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sb_team_members_email_idx" ON "sb_team_members" (lower("email"));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sb_records_user_kind_idx" ON "sb_records" ("user_id","kind","updated_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "feedback_created_idx" ON "feedback" ("created_at");
