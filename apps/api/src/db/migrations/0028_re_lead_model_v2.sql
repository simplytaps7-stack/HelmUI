-- 0028_re_lead_model_v2: canonical lead stages, priority/contact state, assignment, SLA, data rules support
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "assigned_user_id" varchar(64) REFERENCES "users"("id") ON DELETE SET NULL;
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "priority" varchar(16) NOT NULL DEFAULT 'unscored';
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "contact_state" varchar(32) NOT NULL DEFAULT 'not_attempted';
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "consent" varchar(16) NOT NULL DEFAULT 'unknown';
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "score" integer;
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "score_reasons" jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "qualification" jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "next_action" varchar(300) NOT NULL DEFAULT '';
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "lost_reason" varchar(300) NOT NULL DEFAULT '';
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "sla_due_at" timestamptz;
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "first_response_at" timestamptz;
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "last_contact_at" timestamptz;
UPDATE "re_leads" SET "stage" = 'contacted' WHERE "stage" = 'follow_up';
UPDATE "re_leads" SET "stage" = 'offer' WHERE "stage" = 'negotiation';
CREATE INDEX IF NOT EXISTS "re_leads_assigned_idx" ON "re_leads" ("assigned_user_id");
CREATE INDEX IF NOT EXISTS "re_leads_user_email_idx" ON "re_leads" ("user_id", lower("email"));
CREATE INDEX IF NOT EXISTS "re_leads_user_phone_idx" ON "re_leads" ("user_id", "phone");
CREATE INDEX IF NOT EXISTS "re_team_members_email_idx" ON "re_team_members" (lower("email"));
