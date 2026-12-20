-- 0031_re_lead_cadence: follow-up/nurture cadence state per lead (step, start, stop reason)
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "cadence" jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS "re_leads_follow_up_due_idx" ON "re_leads" ("next_follow_up_at");
