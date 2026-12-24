-- Volunteer Agent domain + password sign-in. Additive only; real-estate tables are untouched.
CREATE TABLE IF NOT EXISTS "user_credentials" (
  "user_id" varchar(64) PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "password_hash" varchar(300) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_organizations" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "name" varchar(200) NOT NULL DEFAULT '',
  "description" text NOT NULL DEFAULT '',
  "work_types" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "locations" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "contact_email" varchar(320) NOT NULL DEFAULT '',
  "contact_phone" varchar(40) NOT NULL DEFAULT '',
  "policies" text NOT NULL DEFAULT '',
  "timezone" varchar(64) NOT NULL DEFAULT 'UTC',
  "currency" varchar(8) NOT NULL DEFAULT 'INR',
  "verification" varchar(16) NOT NULL DEFAULT 'unverified',
  "verification_note" text NOT NULL DEFAULT '',
  "created_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_org_members" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "role" varchar(16) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_volunteers" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "user_id" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "name" varchar(200) NOT NULL DEFAULT '',
  "email" varchar(320) NOT NULL DEFAULT '',
  "phone" varchar(40) NOT NULL DEFAULT '',
  "telegram_chat_id" varchar(64) NOT NULL DEFAULT '',
  "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "interests" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "availability" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "location" varchar(200) NOT NULL DEFAULT '',
  "notes" text NOT NULL DEFAULT '',
  "consent" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "opted_out" boolean NOT NULL DEFAULT false,
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_invites" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "token_hash" varchar(128) NOT NULL UNIQUE,
  "role" varchar(16) NOT NULL DEFAULT '',
  "volunteer_id" varchar(64) REFERENCES "vol_volunteers"("id") ON DELETE cascade,
  "created_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_projects" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "name" varchar(200) NOT NULL DEFAULT '',
  "category" varchar(60) NOT NULL DEFAULT 'Other',
  "objective" text NOT NULL DEFAULT '',
  "outcome_target" varchar(300) NOT NULL DEFAULT '',
  "location" varchar(300) NOT NULL DEFAULT '',
  "starts_at" timestamp with time zone,
  "ends_at" timestamp with time zone,
  "volunteers_needed" integer NOT NULL DEFAULT 0,
  "instructions" text NOT NULL DEFAULT '',
  "safety_notes" text NOT NULL DEFAULT '',
  "status" varchar(24) NOT NULL DEFAULT 'draft',
  "action_id" varchar(64),
  "created_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "published_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_project_tasks" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "project_id" varchar(64) NOT NULL REFERENCES "vol_projects"("id") ON DELETE cascade,
  "title" varchar(300) NOT NULL DEFAULT '',
  "description" text NOT NULL DEFAULT '',
  "needed" integer NOT NULL DEFAULT 1,
  "status" varchar(24) NOT NULL DEFAULT 'not_started',
  "sensitive" boolean NOT NULL DEFAULT false,
  "due_at" timestamp with time zone,
  "position" integer NOT NULL DEFAULT 0,
  "verified_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "verified_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_registrations" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "project_id" varchar(64) NOT NULL REFERENCES "vol_projects"("id") ON DELETE cascade,
  "volunteer_id" varchar(64) NOT NULL REFERENCES "vol_volunteers"("id") ON DELETE cascade,
  "status" varchar(16) NOT NULL DEFAULT 'registered',
  "note" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_assignments" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "project_id" varchar(64) NOT NULL REFERENCES "vol_projects"("id") ON DELETE cascade,
  "task_id" varchar(64) NOT NULL REFERENCES "vol_project_tasks"("id") ON DELETE cascade,
  "volunteer_id" varchar(64) NOT NULL REFERENCES "vol_volunteers"("id") ON DELETE cascade,
  "status" varchar(16) NOT NULL DEFAULT 'suggested',
  "reason" varchar(300) NOT NULL DEFAULT '',
  "responded_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_resources" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "project_id" varchar(64) NOT NULL REFERENCES "vol_projects"("id") ON DELETE cascade,
  "name" varchar(200) NOT NULL DEFAULT '',
  "quantity" integer NOT NULL DEFAULT 1,
  "unit" varchar(40) NOT NULL DEFAULT '',
  "status" varchar(16) NOT NULL DEFAULT 'needed',
  "source" varchar(200) NOT NULL DEFAULT '',
  "owner" varchar(200) NOT NULL DEFAULT '',
  "pledged_value" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_messages" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "project_id" varchar(64) REFERENCES "vol_projects"("id") ON DELETE cascade,
  "kind" varchar(24) NOT NULL DEFAULT 'update',
  "channel" varchar(16) NOT NULL DEFAULT 'inapp',
  "audience" varchar(24) NOT NULL DEFAULT 'confirmed',
  "recipient_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "subject" varchar(300) NOT NULL DEFAULT '',
  "body" text NOT NULL DEFAULT '',
  "status" varchar(24) NOT NULL DEFAULT 'draft',
  "send_at" timestamp with time zone,
  "sent_at" timestamp with time zone,
  "action_id" varchar(64),
  "created_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_message_deliveries" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "message_id" varchar(64) NOT NULL REFERENCES "vol_messages"("id") ON DELETE cascade,
  "recipient" varchar(320) NOT NULL DEFAULT '',
  "status" varchar(24) NOT NULL DEFAULT 'sending',
  "result" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_attendance" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "project_id" varchar(64) NOT NULL REFERENCES "vol_projects"("id") ON DELETE cascade,
  "volunteer_id" varchar(64) NOT NULL REFERENCES "vol_volunteers"("id") ON DELETE cascade,
  "checked_in_at" timestamp with time zone NOT NULL DEFAULT now(),
  "checked_out_at" timestamp with time zone,
  "minutes" integer NOT NULL DEFAULT 0,
  "confirmed_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_field_updates" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "project_id" varchar(64) NOT NULL REFERENCES "vol_projects"("id") ON DELETE cascade,
  "task_id" varchar(64) REFERENCES "vol_project_tasks"("id") ON DELETE set null,
  "kind" varchar(16) NOT NULL DEFAULT 'update',
  "body" text NOT NULL DEFAULT '',
  "status" varchar(16) NOT NULL DEFAULT 'open',
  "author" varchar(200) NOT NULL DEFAULT '',
  "created_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "resolved_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "resolution" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_evidence" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "project_id" varchar(64) NOT NULL REFERENCES "vol_projects"("id") ON DELETE cascade,
  "task_id" varchar(64) REFERENCES "vol_project_tasks"("id") ON DELETE set null,
  "kind" varchar(24) NOT NULL DEFAULT 'confirmation',
  "note" text NOT NULL DEFAULT '',
  "quantity" integer,
  "unit" varchar(60) NOT NULL DEFAULT '',
  "file_id" varchar(64) REFERENCES "files"("id") ON DELETE set null,
  "submitted_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "submitter_name" varchar(200) NOT NULL DEFAULT '',
  "status" varchar(24) NOT NULL DEFAULT 'submitted',
  "reviewed_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "review_note" text NOT NULL DEFAULT '',
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_feedback" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "project_id" varchar(64) NOT NULL REFERENCES "vol_projects"("id") ON DELETE cascade,
  "volunteer_id" varchar(64) NOT NULL REFERENCES "vol_volunteers"("id") ON DELETE cascade,
  "rating" integer NOT NULL,
  "would_return" boolean NOT NULL DEFAULT true,
  "comment" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "vol_reports" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "org_id" varchar(64) NOT NULL REFERENCES "vol_organizations"("id") ON DELETE cascade,
  "project_id" varchar(64) NOT NULL REFERENCES "vol_projects"("id") ON DELETE cascade,
  "summary" text NOT NULL DEFAULT '',
  "data" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "vol_org_members_org_user_uq" ON "vol_org_members" ("org_id","user_id");
CREATE INDEX IF NOT EXISTS "vol_org_members_user_idx" ON "vol_org_members" ("user_id");
CREATE INDEX IF NOT EXISTS "vol_volunteers_org_idx" ON "vol_volunteers" ("org_id");
CREATE UNIQUE INDEX IF NOT EXISTS "vol_volunteers_org_user_uq" ON "vol_volunteers" ("org_id","user_id") WHERE "user_id" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "vol_projects_org_idx" ON "vol_projects" ("org_id","status");
CREATE INDEX IF NOT EXISTS "vol_project_tasks_project_idx" ON "vol_project_tasks" ("project_id");
CREATE UNIQUE INDEX IF NOT EXISTS "vol_registrations_project_volunteer_uq" ON "vol_registrations" ("project_id","volunteer_id");
CREATE UNIQUE INDEX IF NOT EXISTS "vol_assignments_task_volunteer_uq" ON "vol_assignments" ("task_id","volunteer_id");
CREATE INDEX IF NOT EXISTS "vol_assignments_project_idx" ON "vol_assignments" ("project_id");
CREATE INDEX IF NOT EXISTS "vol_resources_project_idx" ON "vol_resources" ("project_id");
CREATE INDEX IF NOT EXISTS "vol_messages_org_idx" ON "vol_messages" ("org_id","created_at");
CREATE UNIQUE INDEX IF NOT EXISTS "vol_message_deliveries_uq" ON "vol_message_deliveries" ("message_id","recipient");
CREATE UNIQUE INDEX IF NOT EXISTS "vol_attendance_project_volunteer_uq" ON "vol_attendance" ("project_id","volunteer_id");
CREATE INDEX IF NOT EXISTS "vol_field_updates_project_idx" ON "vol_field_updates" ("project_id");
CREATE INDEX IF NOT EXISTS "vol_evidence_project_idx" ON "vol_evidence" ("project_id");
CREATE UNIQUE INDEX IF NOT EXISTS "vol_feedback_project_volunteer_uq" ON "vol_feedback" ("project_id","volunteer_id");
CREATE INDEX IF NOT EXISTS "vol_reports_project_idx" ON "vol_reports" ("project_id","created_at");
CREATE INDEX IF NOT EXISTS "activity_entries_vol_org_idx" ON "activity_entries" ((metadata->>'volOrgId'), "created_at") WHERE metadata->>'volOrgId' IS NOT NULL;
