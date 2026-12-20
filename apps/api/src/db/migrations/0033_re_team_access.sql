-- 0033_re_team_access: team member access level. agent = assigned leads only (default, unchanged); manager = all of the broker's leads + reassign.
ALTER TABLE "re_team_members" ADD COLUMN IF NOT EXISTS "access" varchar(16) NOT NULL DEFAULT 'agent';
