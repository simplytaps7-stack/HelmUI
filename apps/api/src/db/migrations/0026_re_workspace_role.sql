-- 0026_re_workspace_role
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "workspace_role" varchar(32) DEFAULT 'agent' NOT NULL;
