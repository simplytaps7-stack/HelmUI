-- Testimonials: the consultant's public name (read from a profile link, or typed) and the link itself. Only public_name is shown on the public page.
ALTER TABLE "feedback" ADD COLUMN IF NOT EXISTS "profile_url" varchar(300) NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "feedback" ADD COLUMN IF NOT EXISTS "public_name" varchar(120) NOT NULL DEFAULT '';
