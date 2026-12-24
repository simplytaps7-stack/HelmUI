ALTER TABLE "edu_students" ADD COLUMN IF NOT EXISTS "guardian_phone" varchar(40) NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "edu_students" ADD COLUMN IF NOT EXISTS "telegram_chat_id" varchar(40) NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "edu_students" ADD COLUMN IF NOT EXISTS "guardian_telegram_chat_id" varchar(40) NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "edu_integrations" (
  "user_id" varchar(64) PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "sync_url" varchar(500) NOT NULL DEFAULT '',
  "sync_secret" varchar(80) NOT NULL DEFAULT '',
  "crm_provider" varchar(16) NOT NULL DEFAULT '',
  "whatsapp_template" jsonb,
  "campus_areas" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "edu_inbound_ref_idx" ON "activity_entries" ("user_id", ("metadata"->>'inboundRef'), ("metadata"->>'studentId')) WHERE "metadata"->>'inboundRef' IS NOT NULL;
