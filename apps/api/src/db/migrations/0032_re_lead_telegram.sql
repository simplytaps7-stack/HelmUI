-- 0032_re_lead_telegram: Telegram chat linked to a lead (bots can only message users who started them; set from the opt-in link)
ALTER TABLE "re_leads" ADD COLUMN IF NOT EXISTS "telegram_chat_id" varchar(64) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS "re_leads_telegram_chat_idx" ON "re_leads" ("telegram_chat_id") WHERE "telegram_chat_id" <> '';
