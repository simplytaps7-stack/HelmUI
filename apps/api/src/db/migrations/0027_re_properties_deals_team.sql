-- 0027_re_properties_deals_team
CREATE TABLE IF NOT EXISTS "re_properties" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "title" varchar(300) NOT NULL,
  "area" varchar(200) NOT NULL DEFAULT '',
  "price_label" varchar(120) NOT NULL DEFAULT '',
  "price_aed" bigint,
  "status" varchar(40) NOT NULL DEFAULT 'available',
  "kind" varchar(60) NOT NULL DEFAULT 'villa',
  "beds" integer,
  "baths" integer,
  "sqft" integer,
  "description" text NOT NULL DEFAULT '',
  "image_url" text NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "re_properties_user_updated_idx" ON "re_properties" ("user_id","updated_at");

CREATE TABLE IF NOT EXISTS "re_deals" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "title" varchar(300) NOT NULL,
  "client_name" varchar(200) NOT NULL DEFAULT '',
  "property_id" varchar(64) REFERENCES "re_properties"("id") ON DELETE SET NULL,
  "lead_id" varchar(64) REFERENCES "re_leads"("id") ON DELETE SET NULL,
  "stage" varchar(40) NOT NULL DEFAULT 'qualified',
  "value_aed" bigint,
  "commission_aed" bigint,
  "currency" varchar(12) NOT NULL DEFAULT 'AED',
  "notes" text NOT NULL DEFAULT '',
  "expected_close_at" timestamptz,
  "closed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "re_deals_user_updated_idx" ON "re_deals" ("user_id","updated_at");
CREATE INDEX IF NOT EXISTS "re_deals_stage_idx" ON "re_deals" ("user_id","stage");

CREATE TABLE IF NOT EXISTS "re_team_members" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(200) NOT NULL,
  "role" varchar(120) NOT NULL DEFAULT '',
  "email" varchar(320) NOT NULL DEFAULT '',
  "phone" varchar(40) NOT NULL DEFAULT '',
  "status" varchar(32) NOT NULL DEFAULT 'active',
  "focus" varchar(300) NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "re_team_members_user_updated_idx" ON "re_team_members" ("user_id","updated_at");
