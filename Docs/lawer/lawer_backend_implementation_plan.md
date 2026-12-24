# Legal Companion — Backend Implementation Plan (Domain 08 Lawyer AI Agent Workspace)

**Branch:** `Domain-Plan-08-Lawer-AI-Agent-Workspace`  
**Scope:** Backend only (no UI/frontend implementation in this plan). Frontend files will be provided later; backend must be ready to support them.  
**Status:** PLANNED / NOT STARTED (docs gate only). No code/schema/migrations/routes/tests/tracker implementation before the selected slice is aligned and authorized per `Docs/implement.md`.  
**Source spec:** User product spec (2026-12-24) — AI Legal Case Management and Research Agent (lawyer-controlled).  
**Read-only:** `Docs/Plan_Backend.md` never changed unless user explicitly says ok.

---

## 0. Decision / cleanup policy (real-estate removal)

This branch currently contains real-estate lead backend (`re_*` tables, `re-*` routes/libs, lead workflows/tests, real-estate docs/assets). Target is a **Lawyer Companion** backend.

**Plan (backend-safe, staged):**
1. **Do not delete real-estate code/docs blindly in one shot.** First inventory and map replacements.
2. **Freeze real-estate feature expansion** on this branch.
3. **Introduce legal domain tables/routes in parallel (additive)**, then switch frontend/API consumers to legal endpoints.
4. **Remove real-estate routes/libs/tests/migrations references** only after legal replacement is verified and no active callers remain.
5. **Docs:** keep real-estate docs as historical reference only if needed; preferred is move to `Docs/_archive/real-estate/` or delete in a dedicated cleanup slice after user confirmation. Do not keep them as active product spec.
6. **DB:** do not drop existing `re_*` tables in early slices; add new `legal_*` tables. A later cleanup migration/drop requires explicit sign-off and backup note.

**"f.md file keep or change" (real-estate files):** change active planning to legal docs; keep real-estate files only as archive/reference during migration, then remove when legal backend is the only active domain on this branch.

---

## 1. What already exists (reuse, do not rebuild)

Existing Helm backend capabilities to reuse:

- **Auth/sessions/owner-scope/CSRF/rate-limit:** `auth.ts`, `me.ts`, middleware, Step 12 controls.
- **Files/upload/storage/signed URLs:** `files.ts`, `file-storage.ts`, `file-access.ts`.
- **Document processing pipeline:** `document-processing.ts`, `document-extract.ts`, `document-detection.ts`, `document-search.ts`, `document-compare.ts`, OCR client/artifacts/jobs.
- **Agent/chat runtime:** `chat.ts`, `chat-v1.ts`, `agent.ts`, `agent-runtime.ts`, `agent-tools.ts`, `ai.ts`, `execution.ts`, `execution-router.ts`.
- **Workflows/playbooks/jobs/worker:** `workflow-runs.ts`, `playbooks.ts`, `jobs.ts`, `worker.ts`, `auto-record.ts`.
- **Approvals/audit:** `approval-policy.ts`, `actions.ts`, `action_audits`.
- **Memory/notifications/activity/tasks/goals/ideas:** existing routes/libs.
- **Calendar/mail/connections:** existing integrations (optional for lawyer MVP).
- **Observability/self-improve/push:** already present.

**Gap:** no legal domain model (matters/cases, clients, legal sources/books/journals, case events/history versions, citations, evidence links, court deadlines, legal research results, drafting artifacts provenance).

---

## 2. Product principles (backend enforcement)

1. **Lawyer is final decision-maker.** AI drafts/proposes/extracts; destructive/external/legal-submission actions require explicit approval path (reuse Step 3 approvals) unless user policy says otherwise.
2. **Source-traceable facts.** Every extracted fact/citation/timeline event stores source file/page/paragraph/offset and extraction confidence/status.
3. **No fabricated citations.** Research results must carry source URL/document id, retrieval time, verification status; never mark "good law" without treatment/check metadata.
4. **Two histories kept separate:** client *case history* vs *judicial precedent/treatment history*.
5. **Versioned, auditable updates.** Case history updates are proposed diffs; approval publishes new version; previous versions immutable.
6. **Case-level isolation.** Owner-scope + matter/case ACL; no cross-case leakage in search/retrieval.
7. **Original text preserved.** Store original extracted text + normalized text + page map; AI explanation stored separately.

---

## 3. Target backend domain model (additive)

### 3.1 Core legal tables (new)

- `legal_clients` — client/contact/conflict-check notes (minimal PII), owner-scoped.
- `legal_matters` — case/matter workspace: type, jurisdiction, court, case number, parties, status, assigned lawyer, opened/closed dates.
- `legal_matter_members` — matter-level access (future team); owner default.
- `legal_documents` — links existing `files` to matter + document type (agreement/notice/order/FIR/evidence/journal/book scan/etc.), privilege/confidentiality flags.
- `legal_sources` — legal library source: constitution/act/book/journal/judgment/manual upload; edition, jurisdiction, publisher, publication year/date, license/source URL.
- `legal_source_units` — hierarchy nodes: book/part/chapter/article/section/subsection/paragraph/page block; parent_id, order, ref label, page_start/end.
- `legal_source_pages` — page-level text/OCR, bbox/layout metadata ref, checksum, source file id.
- `legal_citations` — normalized citation records (statute/article/case citation) linked to source units/pages.
- `legal_case_events` — extracted/proposed/approved timeline events: event date, title, description, event type, fact status (alleged/verified/admitted/disputed), source doc/page, confidence.
- `legal_case_history_versions` — immutable approved snapshots/diffs; version, created_by, approved_by, approved_at, summary.
- `legal_case_history_changes` — change log: add/update/delete event, before/after, reason, source, actor, approval state.
- `legal_evidence_items` — evidence register rows linked to facts/events/documents; verification status.
- `legal_research_queries` — lawyer question, jurisdiction, matter id, constraints.
- `legal_research_results` — result items: authority type (statute/judgment/journal), citation, court, date, treatment, relevance, source refs, verification status.
- `legal_judgment_treatments` — precedent treatment history (followed/distinguished/overruled/etc.), separate from case history.
- `legal_drafts` — draft type, matter id, source inputs, generated text, citations/evidence refs, status (draft/review/approved/exported), version.
- `legal_deadlines` — hearing/deadline/compliance items; due date, source order/doc, status, reminder job id.
- `legal_updates` — detected legal/case updates (new order/amendment/judgment/journal) with impact analysis and approval state.

### 3.2 Reuse existing tables

- `files`, `file_derivatives`, `document_*` for storage/OCR/extraction.
- `actions`/`action_audits` for approvals.
- `jobs`/outbox for ingestion/update pipelines.
- `activity_entries`/notifications for timeline.
- `chat_*`/agent runs for instruction execution.
- `playbooks`/workflow runs for repeatable legal workflows.

---

## 4. API surface (planned, additive)

### 4.1 Matter/case

- `POST /v1/legal/matters` create matter
- `GET /v1/legal/matters` list/filter
- `GET /v1/legal/matters/:id` detail + summary counts
- `PATCH /v1/legal/matters/:id` update
- `POST /v1/legal/matters/:id/clients` / client linking

### 4.2 Legal library ingestion

- `POST /v1/legal/sources` register/upload source metadata (book/journal/act/judgment)
- `POST /v1/legal/sources/:id/ingest` enqueue ingestion
- `GET /v1/legal/sources` list/filter
- `GET /v1/legal/sources/:id` detail + ingestion status
- `GET /v1/legal/sources/:id/units` hierarchy
- `GET /v1/legal/sources/:id/pages/:page` original page text + file ref
- `GET /v1/legal/search?q=&sourceId=&matterId=` source-traceable search

### 4.3 Case history/evidence

- `POST /v1/legal/matters/:id/documents` link uploaded file
- `POST /v1/legal/matters/:id/extract` enqueue extraction/timeline proposal
- `GET /v1/legal/matters/:id/timeline` approved timeline
- `GET /v1/legal/matters/:id/timeline/proposed` pending extracted events/conflicts
- `POST /v1/legal/matters/:id/timeline/approve` approve/publish version
- `GET /v1/legal/matters/:id/history/versions` immutable versions
- `GET /v1/legal/matters/:id/evidence` evidence register

### 4.4 Research

- `POST /v1/legal/research` run/retrieve research (async job for external)
- `GET /v1/legal/research/:id` result with citations/treatment/status
- `POST /v1/legal/research/:id/verify` mark verified/rejected by lawyer

### 4.5 Drafting

- `POST /v1/legal/drafts` generate draft from approved matter context
- `GET /v1/legal/drafts/:id` draft + citations/evidence refs
- `PATCH /v1/legal/drafts/:id` lawyer edits/version
- `POST /v1/legal/drafts/:id/approve` mark approved

### 4.6 Deadlines/updates

- `GET/POST/PATCH /v1/legal/matters/:id/deadlines`
- `GET /v1/legal/updates` detected updates
- `POST /v1/legal/updates/:id/apply` propose/apply after approval

All endpoints: Zod validation, owner-scope, standard error envelope, no fake success.

---

## 5. Implementation phases (backend slices)

### Phase L0 — Docs/inventory gate (this slice)
- Inventory real-estate backend touchpoints (`re_*` schema/routes/libs/tests/env/UI calls).
- Confirm legal naming (`legal_*`) and migration numbering strategy.
- Prepare step/test/approve entries before code.

### Phase L1 — Legal matter foundation
- Tables: clients, matters, matter members, matter documents.
- CRUD/list/detail APIs.
- Link existing uploaded files to matter.
- Activity/audit entries.

### Phase L2 — Legal source ingestion (books/journals/constitution PDFs)
- Source registry + ingestion jobs.
- Reuse document-processing/OCR; add hierarchy extraction/index records.
- Page-level retrieval and source search with provenance.
- Verification status: queued/processing/verified/partial/failed.

### Phase L3 — Case history engine (centerpiece)
- Extract events/facts from matter documents.
- Proposed timeline + conflict detection.
- Approve/publish versioned history; immutable change log.
- New order/document update proposes diff; never silent overwrite.

### Phase L4 — Evidence register and document analysis
- Evidence rows linked to facts/events/pages.
- Missing/duplicate/conflict flags.
- Source-open references (file + page/offset).

### Phase L5 — Legal research workflow
- Research query/result records.
- Internal library search first; external connectors only via authorized sources.
- Citation/treatment fields; "unverified" default.

### Phase L6 — Drafting workflow
- Draft generation from approved case history + retrieved sources.
- Citation/evidence attachment.
- Versioning + lawyer approval.

### Phase L7 — Court tracking / deadlines / updates
- Deadline extraction from orders.
- Reminder jobs/notifications.
- Legal update monitor records (manual/authorized source adapters first).

### Phase L8 — Real-estate removal cleanup
- Remove/disable `re-*` routes/libs/tests after legal replacements verified.
- Archive/remove real-estate docs/assets from active paths (user-confirmed).
- DB cleanup migration only with explicit approval.

---

## 6. Step gate template (for every slice)

Before coding each slice:
1. Update `Docs/steps.md` with slice scope/files/tests/risks.
2. Add test IDs/cases to `Docs/test.md`.
3. Add approve row to `Docs/approve.md`.
4. Confirm no Plan_Backend.md rule violation.

After coding:
1. Static checks (`pnpm --filter @helm/api typecheck`, `build`, relevant web typecheck if touched).
2. Run targeted payload_api smoke/regression.
3. Record evidence in `Docs/test.md` / `Docs/book-api.md` / `Docs/implement.md`.
4. Mark sign-off only with real user instruction/evidence.

---

## 7. Immediate next backend slice recommended (L1)

**L1 — Legal matter foundation** (smallest useful slice):
- Add `legal_clients`, `legal_matters`, `legal_matter_documents` schema + migration.
- Add owner-scoped routes: create/list/get/patch matter, link file.
- Add smoke test: auth required, owner scope, create/list/get/patch/link file, invalid payload 400.
- No AI extraction yet; no real-estate deletion yet.

This gives frontend a stable case workspace API while L2/L3 are built.

---

## 8. Risks / decisions needed

- **Licensing:** commercial books/journals must be user-provided/licensed; backend should store license/source metadata.
- **External legal sources:** India Code / SCI / eCourts connectors need explicit allowed-source policy and rate/robots/legal review; default to manual upload + user-provided URLs.
- **OCR quality:** scanned legal books need layout/page fidelity checks; partial ingestion must be visible.
- **Citation correctness:** LLM output cannot be authoritative; store verification state and source evidence.
- **Data privacy:** matters contain sensitive PII/legal data; strict owner/matter ACL, redacted logs, no cross-matter retrieval.
- **Migration naming:** branch already has `0026_re_workspace_role.sql` etc.; legal migrations must continue safely without colliding with existing applied migrations.

---

## 9. Mapping to user-requested phases

- User Phase 1 (Library setup) -> L2
- User Phase 2 (Client onboarding/case creation) -> L1
- User Phase 3 (Accurate case history) -> L3 (centerpiece)
- User Phase 4 (Research/precedent discovery) -> L5
- User Phase 5 (Document analysis/evidence) -> L4
- User Phase 6 (Drafting) -> L6
- User Phase 7 (Court tracking/progress) -> L7
- User Phase 8 (Client communication) -> reuse mail/calendar/notifications + legal drafts/approvals
- User Phase 9 (Continuous legal knowledge updates) -> L7/L2 update engine
- User Phase 10 (Daily workflow) -> composed agent tools over L1-L7
