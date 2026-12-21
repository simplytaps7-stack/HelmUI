# Taxation & Auditing Workspace — Status

**Updated:** 2026-12-21  
**Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace`  
**Scope:** Taxation & auditing domain (Notice Intelligence, Investigation & Response). Planning/status only (no code implementation in this doc).  
**Rule:** Follow `Docs/implement.md` gates. No code/schema/migration/route/test/tracker updates for a step before step docs are prepared and the step is approved.

## 1. Reality snapshot

| Track | % | Implemented (real) | Planned / missing |
|---|---:|---|---|
| Shared platform base (frontend/backend/db/auth/chat/actions/audit/worker/AI runtime) | 78% | Core HelmUI frontend + backend foundation exists (see `Docs/implement.md`): auth, chat SSE/tool-calling, actions/approvals/audit, agent runtime, worker/jobs, files, mail/calendar, browser/computer sessions, notifications/activity, Hachi H1, Harness 2 foundation | Domain wiring for Notice & Response, RBAC hardening, observability/prod readiness |
| Tax/audit workspace UI/docs base | 25% | Platform UI exists; no Notice & Response domain screens wired. Canonical domain spec added: `Docs/taxation-auditing/tax_plan.md` (full Notice Intelligence, Investigation & Response spec). Execution companion updated: `improvement_execution_plan.md`. | Notice & Response nav/screens/components wired to live APIs (dashboard, register, investigation workspace, evidence, recon, legal, draft, approval, submission, timeline) |
| Tax/audit end-to-end execution | 0% | No dedicated notice-domain entities/routes/services/workflows implemented | Phase 1-6 delivery with evidence/sign-off |
| **Overall tax/audit domain goal** | **15%** | Shared platform base + domain planning/spec docs | Implement domain slices with evidence/sign-off |

## 2. Implemented now (real)
- Shared platform capabilities available to reuse (no domain wiring): React HelmUI, API patterns, auth, chat SSE/tool-calling, approvals/audit, deterministic workflow engine primitives, files/document extraction pipeline, mail/calendar, browser/computer, notifications/activity, Hachi H1 safety, Harness 2 governed self-improvement foundation.
- Domain planning/spec docs (this branch): `tax_plan.md` (canonical spec), `improvement_execution_plan.md` (execution companion), `status.md`.
- Not implemented: notice-domain DB entities, notice APIs/services, notice UI screens, notice workflows/playbooks, evidence/reconciliation/legal/draft engines, submission tracking.

## 3. Planned to implement (execution backlog)

Source: `Docs/taxation-auditing/tax_plan.md` (canonical). Order requires step docs + explicit approval before implementation.

| Phase | Planned to implement | Status | Evidence required |
|---|---|---|---|
| P1 Notice foundation | Dashboard/register/upload/client association/classification/deadline extraction/detail workspace; additive DB entities; activity events; critical-field verification + authenticity/duplicate checks | Planned | migration + API validation + tests + UI/API evidence |
| P2 Issue extraction & investigation | Extract questions/issues; issue records; existing doc-library search; evidence mapping; missing-doc identification; investigation summary; pause for human input when missing | Planned | traceable issue records + evidence checklist + audit |
| P3 Reconciliation & legal research | Financial reconciliation/transaction matching/issue findings; official legal-source retrieval; citation/period verification; research memorandum | Planned | recon records + verified legal refs + UI/API evidence |
| P4 Response drafting | Point-wise AI draft; evidence refs; annexure index; DOCX/PDF/XLSX/CSV export; draft versions; automated completeness checks (block final-ready on unresolved material issues unless recorded override) | Planned | draft/version/artifact IDs + validation report |
| P5 Approval & submission | Review interface; approval pause/resume; version lock; approval invalidation on post-approval edit; submission checklist/ack upload/status tracking/case closure | Planned | approval audit + submission/ack records |
| P6 Advanced automation | Email attachment intake; client doc requests (WhatsApp/email draft, approval-gated send); reminders; guided browser-assisted submission; reusable validated notice workflows; multi-notice/assessment relations | Planned | gated side effects + workflow/run evidence |

### Cross-cutting constraints (all phases)
- Traceability: every issue traceable from original question -> required documents -> investigation findings -> legal analysis -> reply paragraph -> final annexure.
- Reuse existing Helm clients/documents/users/tax records/workflow infrastructure; no duplicate stores/new orchestration framework.
- External sends/submissions/filing/sign-off require explicit human approval/authorisation; guided manual submission first.
- Untrusted notice/document content; verified/unverified/inferred/missing/conflicting evidence states; no invented legal citations.

## 4. Next execution (when approved)
- Prepare **Phase 1 / TAX-NR foundation** step docs (data model/entities + notice register/detail contract + traceability IDs) aligned to `tax_plan.md`; get explicit approval before any code/schema/migration/route/test. Then implement Phase 1 vertical slice. Track evidence in step/test/book/approve docs as applicable.

## 5. Frontend replacement — Notice & Response workspace (2026-12-21)
User explicitly approved a full frontend replacement on this branch ("complete authority and approval").

**What changed**
- `apps/web/src/App.tsx` now renders: loading → `tax/Landing.tsx` (from `helm_premium_landing_page.html`) when signed out → `tax/Workspace.tsx` (from `helm_premium_notice_workspace.html`) when signed in. Old real-estate shell removed.
- Workspace: Overview (stats, register, deadlines, activity), Notice register (filters, search, CSV export), Notice investigation (Overview, Issues, Evidence, Reconciliation, Legal research, Response draft, Review & approval, Activity timeline), Clients, Documents, Review & Approval.
- Assistant (reused, same backends as Domain-Plan-04): AI assistant with sessions + Browser/Computer mode, floating assistant dock, Browser & research, Computer, Activity, Workflows, OneSphere (Ideas/Goals/Tasks), Apps & connectors, Settings & identity (compute mode, memory, sign out). Case buttons send the notice + linked evidence files to the assistant.
- Persistence: a notice is its uploaded file (folder `Notices`) with a `notice` metadata record. API change: `PATCH /v1/files/:id` accepts `notice` (≤200 KB) and `toPublicFile` returns it. No migration.
- Rules in the UI: approval is valid only for the draft version it was given on (editing invalidates it and returns status to Drafting); approving with unresolved issues requires a recorded exception note; "Mark submitted" needs a valid approval; Helm never files on the user's behalf; legal refs can only be marked verified with a source URL.
- Store: no auto dev-session at boot (landing shows); `signInWithGoogle`/`signInDev`/`signOut`; per-session compute mode; Chat session bar ported from Domain-Plan-04.

**Evidence (local run: Postgres 16 + API `node dist/index.js` + Vite, Playwright Chromium)**
- `pnpm --filter @helm/api typecheck` ✓, `pnpm --filter @helm/api build` ✓, `pnpm --filter @helm/web typecheck` ✓, `pnpm --filter @helm/web build` ✓.
- `node --experimental-strip-types apps/web/src/tax/notice.test.ts` ✓ (deadline math, case IDs, approval invalidation, stats).
- E2E: landing → local sign-in → register notice (PDF upload) → add issue → save draft v1 → send for approval → approve with exception → edit to v2 → approval shown invalidated and "Mark submitted" disabled → reload: notice persists in register. All assistant pages rendered; phone layout (iPhone 13) checked with bottom nav + drawer.
- Not verified: live AI replies (no model key locally), live browser/computer sessions (no browser-worker/KDE container running), Google OAuth.
- Physical UI sign-off: **pending user sign-off**.
