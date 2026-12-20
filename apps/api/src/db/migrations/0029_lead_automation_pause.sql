-- 0029_lead_automation_pause: per-owner kill switch for autonomous lead sends (Autonomy policy v2 guardrail)
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "lead_automation_paused" boolean NOT NULL DEFAULT false;
