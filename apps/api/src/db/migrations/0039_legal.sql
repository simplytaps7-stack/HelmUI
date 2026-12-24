CREATE TABLE IF NOT EXISTS "user_credentials" (
  "user_id" varchar(64) PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "password_hash" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_clients" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "name" varchar(300) NOT NULL DEFAULT '',
  "email" varchar(320) NOT NULL DEFAULT '',
  "phone" varchar(40) NOT NULL DEFAULT '',
  "organisation" varchar(300) NOT NULL DEFAULT '',
  "notes" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_matters" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "title" varchar(300) NOT NULL DEFAULT '',
  "matter_type" varchar(80) NOT NULL DEFAULT 'general',
  "jurisdiction" varchar(160) NOT NULL DEFAULT '',
  "court" varchar(240) NOT NULL DEFAULT '',
  "case_number" varchar(160) NOT NULL DEFAULT '',
  "stage" varchar(120) NOT NULL DEFAULT '',
  "status" varchar(24) NOT NULL DEFAULT 'active',
  "confidentiality" varchar(24) NOT NULL DEFAULT 'confidential',
  "parties" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "issues" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "summary" text NOT NULL DEFAULT '',
  "assigned_to" varchar(200) NOT NULL DEFAULT '',
  "opened_on" varchar(10),
  "closed_on" varchar(10),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_matter_clients" (
  "matter_id" varchar(64) NOT NULL REFERENCES "legal_matters"("id") ON DELETE cascade,
  "client_id" varchar(64) NOT NULL REFERENCES "legal_clients"("id") ON DELETE cascade,
  "role" varchar(80) NOT NULL DEFAULT 'client',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("matter_id","client_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_matter_members" (
  "matter_id" varchar(64) NOT NULL REFERENCES "legal_matters"("id") ON DELETE cascade,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "role" varchar(24) NOT NULL DEFAULT 'owner',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("matter_id","user_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_documents" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "matter_id" varchar(64) NOT NULL REFERENCES "legal_matters"("id") ON DELETE cascade,
  "file_id" varchar(64) NOT NULL REFERENCES "files"("id") ON DELETE cascade,
  "title" varchar(500) NOT NULL DEFAULT '',
  "document_type" varchar(60) NOT NULL DEFAULT 'other',
  "document_date" varchar(10),
  "privileged" boolean NOT NULL DEFAULT false,
  "checksum" varchar(64) NOT NULL DEFAULT '',
  "status" varchar(24) NOT NULL DEFAULT 'queued',
  "page_count" integer NOT NULL DEFAULT 0,
  "error" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_sources" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "file_id" varchar(64) REFERENCES "files"("id") ON DELETE set null,
  "kind" varchar(24) NOT NULL DEFAULT 'book',
  "title" varchar(500) NOT NULL DEFAULT '',
  "authors" varchar(500) NOT NULL DEFAULT '',
  "publisher" varchar(300) NOT NULL DEFAULT '',
  "edition" varchar(160) NOT NULL DEFAULT '',
  "jurisdiction" varchar(160) NOT NULL DEFAULT '',
  "court" varchar(240) NOT NULL DEFAULT '',
  "citation" varchar(300) NOT NULL DEFAULT '',
  "published_on" varchar(10),
  "licence" varchar(300) NOT NULL DEFAULT '',
  "source_url" text NOT NULL DEFAULT '',
  "status" varchar(24) NOT NULL DEFAULT 'queued',
  "page_count" integer NOT NULL DEFAULT 0,
  "unit_count" integer NOT NULL DEFAULT 0,
  "checksum" varchar(64) NOT NULL DEFAULT '',
  "supersedes_id" varchar(64) REFERENCES "legal_sources"("id") ON DELETE set null,
  "warnings" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "error" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_source_units" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "source_id" varchar(64) NOT NULL REFERENCES "legal_sources"("id") ON DELETE cascade,
  "parent_id" varchar(64),
  "unit_type" varchar(24) NOT NULL DEFAULT '',
  "ref_label" varchar(200) NOT NULL DEFAULT '',
  "title" varchar(500) NOT NULL DEFAULT '',
  "order_index" integer NOT NULL DEFAULT 0,
  "page_start" integer NOT NULL DEFAULT 1,
  "char_start" integer NOT NULL DEFAULT 0,
  "page_end" integer NOT NULL DEFAULT 1,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_source_pages" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "source_id" varchar(64) REFERENCES "legal_sources"("id") ON DELETE cascade,
  "document_id" varchar(64) REFERENCES "legal_documents"("id") ON DELETE cascade,
  "matter_id" varchar(64) REFERENCES "legal_matters"("id") ON DELETE cascade,
  "page" integer NOT NULL,
  "text" text NOT NULL DEFAULT '',
  "method" varchar(24) NOT NULL DEFAULT 'digital',
  "checksum" varchar(64) NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "legal_pages_owner_ck" CHECK (("source_id" IS NULL) <> ("document_id" IS NULL) AND (("document_id" IS NULL) = ("matter_id" IS NULL)))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_citations" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "source_id" varchar(64) REFERENCES "legal_sources"("id") ON DELETE cascade,
  "document_id" varchar(64) REFERENCES "legal_documents"("id") ON DELETE cascade,
  "matter_id" varchar(64) REFERENCES "legal_matters"("id") ON DELETE cascade,
  "kind" varchar(24) NOT NULL DEFAULT '',
  "raw" varchar(400) NOT NULL DEFAULT '',
  "normalized" varchar(400) NOT NULL DEFAULT '',
  "page" integer NOT NULL DEFAULT 1,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_case_events" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "matter_id" varchar(64) NOT NULL REFERENCES "legal_matters"("id") ON DELETE cascade,
  "event_date" varchar(10),
  "title" varchar(300) NOT NULL DEFAULT '',
  "description" text NOT NULL DEFAULT '',
  "event_type" varchar(40) NOT NULL DEFAULT 'other',
  "fact_status" varchar(24) NOT NULL DEFAULT 'alleged',
  "document_id" varchar(64) REFERENCES "legal_documents"("id") ON DELETE set null,
  "page" integer,
  "quote" text NOT NULL DEFAULT '',
  "active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_case_history_versions" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "matter_id" varchar(64) NOT NULL REFERENCES "legal_matters"("id") ON DELETE cascade,
  "version" integer NOT NULL,
  "summary" text NOT NULL DEFAULT '',
  "snapshot" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "diff" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "approved_by" varchar(200) NOT NULL DEFAULT '',
  "approved_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_case_history_changes" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "matter_id" varchar(64) NOT NULL REFERENCES "legal_matters"("id") ON DELETE cascade,
  "change_type" varchar(16) NOT NULL DEFAULT '',
  "event_id" varchar(64) REFERENCES "legal_case_events"("id") ON DELETE cascade,
  "before" jsonb,
  "after" jsonb,
  "reason" text NOT NULL DEFAULT '',
  "actor" varchar(24) NOT NULL DEFAULT 'lawyer',
  "document_id" varchar(64) REFERENCES "legal_documents"("id") ON DELETE set null,
  "page" integer,
  "quote" text NOT NULL DEFAULT '',
  "confidence" integer NOT NULL DEFAULT 0,
  "conflicts" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "state" varchar(16) NOT NULL DEFAULT 'proposed',
  "version_id" varchar(64) REFERENCES "legal_case_history_versions"("id") ON DELETE set null,
  "fingerprint" varchar(64) NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "decided_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_evidence_items" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "matter_id" varchar(64) NOT NULL REFERENCES "legal_matters"("id") ON DELETE cascade,
  "document_id" varchar(64) REFERENCES "legal_documents"("id") ON DELETE set null,
  "event_id" varchar(64) REFERENCES "legal_case_events"("id") ON DELETE set null,
  "label" varchar(120) NOT NULL DEFAULT '',
  "title" varchar(300) NOT NULL DEFAULT '',
  "evidence_type" varchar(60) NOT NULL DEFAULT 'document',
  "page" integer,
  "quote" text NOT NULL DEFAULT '',
  "party" varchar(200) NOT NULL DEFAULT '',
  "status" varchar(24) NOT NULL DEFAULT 'unverified',
  "notes" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_research_queries" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "matter_id" varchar(64) REFERENCES "legal_matters"("id") ON DELETE cascade,
  "question" text NOT NULL DEFAULT '',
  "jurisdiction" varchar(160) NOT NULL DEFAULT '',
  "status" varchar(24) NOT NULL DEFAULT 'completed',
  "answer" text NOT NULL DEFAULT '',
  "answer_source" varchar(24) NOT NULL DEFAULT 'none',
  "answer_note" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_research_results" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "query_id" varchar(64) NOT NULL REFERENCES "legal_research_queries"("id") ON DELETE cascade,
  "rank" integer NOT NULL DEFAULT 0,
  "source_id" varchar(64) REFERENCES "legal_sources"("id") ON DELETE set null,
  "authority_type" varchar(24) NOT NULL DEFAULT '',
  "title" varchar(500) NOT NULL DEFAULT '',
  "citation" varchar(400) NOT NULL DEFAULT '',
  "court" varchar(240) NOT NULL DEFAULT '',
  "decided_on" varchar(10),
  "page" integer NOT NULL DEFAULT 1,
  "quote" text NOT NULL DEFAULT '',
  "treatment" varchar(40) NOT NULL DEFAULT 'not_checked',
  "verification" varchar(24) NOT NULL DEFAULT 'unverified',
  "verification_note" text NOT NULL DEFAULT '',
  "verified_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_judgment_treatments" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "source_id" varchar(64) NOT NULL REFERENCES "legal_sources"("id") ON DELETE cascade,
  "treatment" varchar(24) NOT NULL DEFAULT '',
  "by_citation" varchar(400) NOT NULL DEFAULT '',
  "court" varchar(240) NOT NULL DEFAULT '',
  "decided_on" varchar(10),
  "by_source_id" varchar(64) REFERENCES "legal_sources"("id") ON DELETE set null,
  "page" integer,
  "note" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_drafts" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "matter_id" varchar(64) NOT NULL REFERENCES "legal_matters"("id") ON DELETE cascade,
  "draft_type" varchar(60) NOT NULL DEFAULT '',
  "title" varchar(300) NOT NULL DEFAULT '',
  "instructions" text NOT NULL DEFAULT '',
  "content" text NOT NULL DEFAULT '',
  "citations" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "warnings" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "generated_by" varchar(24) NOT NULL DEFAULT 'template',
  "status" varchar(24) NOT NULL DEFAULT 'draft',
  "version" integer NOT NULL DEFAULT 1,
  "revisions" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "history_version" integer,
  "approved_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_deadlines" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "matter_id" varchar(64) NOT NULL REFERENCES "legal_matters"("id") ON DELETE cascade,
  "title" varchar(300) NOT NULL DEFAULT '',
  "kind" varchar(32) NOT NULL DEFAULT 'deadline',
  "due_at" timestamp with time zone NOT NULL,
  "court" varchar(240) NOT NULL DEFAULT '',
  "notes" text NOT NULL DEFAULT '',
  "status" varchar(16) NOT NULL DEFAULT 'open',
  "document_id" varchar(64) REFERENCES "legal_documents"("id") ON DELETE set null,
  "page" integer,
  "quote" text NOT NULL DEFAULT '',
  "fingerprint" varchar(64) NOT NULL DEFAULT '',
  "reminded" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_updates" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "matter_id" varchar(64) REFERENCES "legal_matters"("id") ON DELETE cascade,
  "kind" varchar(32) NOT NULL DEFAULT '',
  "title" varchar(400) NOT NULL DEFAULT '',
  "summary" text NOT NULL DEFAULT '',
  "source_id" varchar(64) REFERENCES "legal_sources"("id") ON DELETE cascade,
  "document_id" varchar(64) REFERENCES "legal_documents"("id") ON DELETE cascade,
  "source_url" text NOT NULL DEFAULT '',
  "effective_on" varchar(10),
  "impact" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" varchar(16) NOT NULL DEFAULT 'new',
  "decided_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_matters_user_id_updated_at_idx" ON "legal_matters" ("user_id","updated_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_documents_matter_id_idx" ON "legal_documents" ("matter_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_sources_user_id_updated_at_idx" ON "legal_sources" ("user_id","updated_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_source_units_source_id_order_index_idx" ON "legal_source_units" ("source_id","order_index");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_citations_user_id_normalized_idx" ON "legal_citations" ("user_id","normalized");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_case_events_matter_id_event_date_idx" ON "legal_case_events" ("matter_id","event_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_case_history_changes_matter_id_state_idx" ON "legal_case_history_changes" ("matter_id","state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_evidence_items_matter_id_idx" ON "legal_evidence_items" ("matter_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_research_queries_user_id_created_at_idx" ON "legal_research_queries" ("user_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_research_results_query_id_idx" ON "legal_research_results" ("query_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_judgment_treatments_source_id_idx" ON "legal_judgment_treatments" ("source_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_drafts_matter_id_idx" ON "legal_drafts" ("matter_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_deadlines_user_id_status_due_at_idx" ON "legal_deadlines" ("user_id","status","due_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_updates_user_id_status_idx" ON "legal_updates" ("user_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_clients_user_id_idx" ON "legal_clients" ("user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "legal_case_history_versions_matter_id_version_uq" ON "legal_case_history_versions" ("matter_id","version");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "legal_case_history_changes_matter_id_fingerprint_uq" ON "legal_case_history_changes" ("matter_id","fingerprint");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "legal_source_pages_source_id_page_uq" ON "legal_source_pages" ("source_id","page");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "legal_source_pages_document_id_page_uq" ON "legal_source_pages" ("document_id","page");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "legal_documents_matter_id_file_id_uq" ON "legal_documents" ("matter_id","file_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "legal_deadlines_fingerprint_uq" ON "legal_deadlines" ("matter_id","fingerprint") WHERE "fingerprint" <> '';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_source_pages_fts_idx" ON "legal_source_pages" USING gin (to_tsvector('english', "text"));
--> statement-breakpoint
-- Approved history versions are immutable: a new approval always adds a new version.
CREATE OR REPLACE FUNCTION legal_history_version_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'legal_case_history_versions rows are immutable'; END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "legal_history_version_no_update" ON "legal_case_history_versions";
--> statement-breakpoint
CREATE TRIGGER "legal_history_version_no_update" BEFORE UPDATE ON "legal_case_history_versions" FOR EACH ROW EXECUTE FUNCTION legal_history_version_immutable();
