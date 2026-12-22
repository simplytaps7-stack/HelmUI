ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "telegram_chat_id" varchar(40) DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "contact_opt_out_at" timestamp with time zone;
