-- TN-2 / G6: links a client uses (without logging in) to upload documents missing from a tax notice case.
CREATE TABLE IF NOT EXISTS "tax_doc_requests" (
  "id" varchar(64) PRIMARY KEY,
  "notice_id" varchar(64) NOT NULL REFERENCES "tax_notices"("id") ON DELETE CASCADE,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" varchar(64) NOT NULL,
  "docs" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "message" text NOT NULL DEFAULT '',
  "expires_at" timestamptz NOT NULL,
  "revoked_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "tax_doc_requests_token_idx" ON "tax_doc_requests" ("token_hash");
CREATE INDEX IF NOT EXISTS "tax_doc_requests_notice_idx" ON "tax_doc_requests" ("notice_id", "created_at");
