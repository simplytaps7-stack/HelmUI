ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "maintenance" jsonb NOT NULL DEFAULT '{}'::jsonb;
