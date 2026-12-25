-- TN-5 / G4: CA firm roles. The owner's account holds the firm's cases; members see them with a role (ca = may approve/submit, associate = prepares only).
CREATE TABLE IF NOT EXISTS "tax_firm_members" (
  "id" varchar(64) PRIMARY KEY,
  "owner_user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "email" varchar(320) NOT NULL,
  "role" varchar(20) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "tax_firm_members_email_idx" ON "tax_firm_members" ("email");
CREATE INDEX IF NOT EXISTS "tax_firm_members_owner_idx" ON "tax_firm_members" ("owner_user_id");
