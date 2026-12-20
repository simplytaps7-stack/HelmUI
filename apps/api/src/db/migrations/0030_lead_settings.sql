-- 0030_lead_settings: per-owner lead automation settings (send window, cap, assignment rules)
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "lead_settings" jsonb NOT NULL DEFAULT '{}'::jsonb;
