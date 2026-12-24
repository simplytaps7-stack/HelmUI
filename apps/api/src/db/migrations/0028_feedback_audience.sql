-- Judges and users are separate groups; only users' testimonials may be shown.
ALTER TABLE "feedback" ADD COLUMN IF NOT EXISTS "audience" varchar(10) NOT NULL DEFAULT 'user';
