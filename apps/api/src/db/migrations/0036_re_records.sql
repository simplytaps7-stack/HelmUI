CREATE TABLE IF NOT EXISTS "re_records" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "kind" varchar(40) NOT NULL,
  "title" varchar(300) NOT NULL,
  "status" varchar(40) NOT NULL DEFAULT 'open',
  "lead_id" varchar(64) REFERENCES "re_leads"("id") ON DELETE set null,
  "property_id" varchar(64) REFERENCES "re_properties"("id") ON DELETE set null,
  "deal_id" varchar(64) REFERENCES "re_deals"("id") ON DELETE set null,
  "data" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "due_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "re_records_user_kind_idx" ON "re_records" ("user_id","kind","status");
CREATE INDEX IF NOT EXISTS "re_records_user_due_idx" ON "re_records" ("user_id","due_at");
