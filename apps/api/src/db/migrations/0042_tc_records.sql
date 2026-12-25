-- Tax operations cases (clients, audits, compliance calendar, filings, fee invoices, settings), shared by the CA firm.
CREATE TABLE IF NOT EXISTS "tc_records" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "firm_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "created_by" varchar(64) REFERENCES "users"("id") ON DELETE set null,
  "kind" varchar(40) NOT NULL,
  "title" varchar(300) NOT NULL,
  "status" varchar(40) NOT NULL DEFAULT 'open',
  "client_id" varchar(64) REFERENCES "tc_records"("id") ON DELETE set null,
  "data" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "due_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "tc_records_firm_kind_idx" ON "tc_records" ("firm_id","kind","status");
CREATE INDEX IF NOT EXISTS "tc_records_firm_due_idx" ON "tc_records" ("firm_id","due_at");
