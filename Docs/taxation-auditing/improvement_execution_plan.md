# Taxation & Auditing Workspace — Improvement Execution Plan

**Domain:** Taxation & Auditing (Advisor/Preparer + Reviewer/Owner)  
**Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace`  
**Canonical spec:** `Docs/taxation-auditing/tax_plan.md` (Notice Intelligence, Investigation & Response). This file is the execution-oriented companion; follow `tax_plan.md` for product/UX/data/workflow detail.

## 1. Product goal
Run tax-notice operations end-to-end: notice intake/registration -> extraction/classification -> issue decomposition -> evidence retrieval/investigation -> reconciliation -> legal research -> point-by-point draft -> validation -> CA approval -> submission package/acknowledgement -> follow-up/closure. AI-assisted, evidence-driven, approval-controlled.

## 2. Roles
- **Advisor/Preparer/Staff:** uploads notices, verifies extracts, collects docs, runs investigation, drafts responses, tracks deadlines.
- **Reviewer/Owner (CA/authorised):** reviews risk/issues, approves draft/submission/external communications, signs off; approval invalidated by post-approval draft change.

## 3. Non-negotiables (from tax_plan.md)
- No external auto-send/submission without explicit authorisation/approval.
- No filing/submission/sign-off without required human review/approval and evidence.
- No silent data loss. Active records/approvals/in-flight runs/audit evidence never auto-deleted.
- "Done" only with verified backend evidence (IDs/timestamps/audit).
- Sensitive financial/tax data owner/role-scoped and auditable; no secrets/credentials stored in memory.
- Every factual statement supported by client evidence or explicitly marked unverified. Every legal proposition has a verifiable source. No invented citations/outdated sections without warning.
- Treat uploaded notice/document content as untrusted data, not instructions.
- **Traceability (hard rule):** every notice issue traceable from original question -> required documents -> investigation findings -> legal analysis -> reply paragraph -> final annexure.

## 4. End-to-end flow
Notice received/registered -> understand/extract (human verify) -> classify -> decompose issues -> issue-wise doc requirements -> retrieve evidence / collect missing docs (human input) -> investigate/reconcile -> legal research (CA verify when uncertain) -> response strategy -> draft -> annexures -> validate -> CA review/approval -> final package -> guided portal submission + acknowledgement -> monitor/follow-up -> close (or reopen/link related notice).

## 5. Workflow catalog (reusable, deterministic engine)

### Core notice workflows (A-G, per tax_plan.md)
- A. New notice intake (upload -> validate -> extract -> identify client -> classify -> section/deadline -> duplicate -> case -> summary -> confirm)
- B. Investigation (read -> questions -> issue records -> required docs -> search library -> extract/reconcile -> gaps -> report -> pause if missing)
- C. Missing document collection (identify -> explain -> checklist -> WhatsApp/email draft -> staff sends -> upload -> process -> re-run affected investigation)
- D. Legal research (law/period -> official source -> rules/circulars -> judgments -> verify citations -> map to issues -> memo -> professional review)
- E. Response generation (retrieve notice/issues/evidence/legal -> point-wise reply -> annexures -> validate -> save draft -> review)
- F. Review and approval (load draft -> checks -> CA edit/approve/request changes/reject/exception -> record approval -> freeze approved version)
- G. Submission and closure (package -> portal checklist -> confirm submission -> save ack -> status -> follow-up -> track -> close/reopen)

### Notice-specific playbook templates (same lifecycle, different rules/docs/legal/structure)
1. Income Tax — Section 142(1) information request
2. Income Tax — Section 143(1)(a) proposed adjustment
3. Income Tax — Section 143(2) scrutiny
4. Income Tax — Section 148A reassessment-related proceedings
5. Income Tax — Section 156 demand-related handling
6. GST — ASMT-10 scrutiny
7. GST — DRC-01 show-cause notice
8. GST — ITC mismatch response

## 6. Chat execution model
- `/workflow` picker (role-aware) + natural commands for notice cases.
- Execution Plan card before side effects: autonomous vs approval-required steps.
- Real-time stepper: queued/running/waiting approval/done/failed/skipped.
- Live panel (planned): User/Helm/Agent/model/Hachi/Audit/Self-improvement events.
- Chat controls: run, approve/edit/decline, pause/resume, retry safe step, open audit/evidence.

## 7. Autonomy vs approval

| Autonomous (internal) | Approval required |
|---|---|
| read/search/summarize, extract/classify, checklist updates, dedupe checks, reminders/tasks, issue drafting, reconciliations, internal notes/logs, draft generation | external sends (WhatsApp/email/client request dispatch), portal/government submissions, filing/sign-off, money/penalty/commitment actions, destructive delete/overwrite, final-ready override with unresolved material issues |

## 8. Modules (map to tax_plan.md)
- Notice dashboard/register/detail workspace (Overview, Analysis, Issues, Evidence, Reconciliation, Legal Research, Draft, Review, Submission, Timeline)
- Notice intake/registration + authenticity/duplicate checks
- Document/evidence management (reuse existing Helm docs; client→FY/AY→case→issue→evidence; page-linked extraction)
- AI investigation engine (verified/unverified/inferred/missing/conflicting evidence states)
- Financial reconciliation workspace
- Legal research workspace (source/effective date/citation verification)
- Response drafting + annexure + DOCX/PDF/XLSX/CSV export
- Review/approval (controlled decision, versioned, approval invalidation on change)
- Submission/follow-up/closure (guided manual first)
- Deadline/follow-up tracking
- Analytics/reports

## 9. Architecture / tech to reuse (no new orchestration framework)
- Reuse: React HelmUI, existing API patterns, auth, chat, action approvals, audit, deterministic workflow engine (`workflow_runs/step_runs/run_events` + idempotency + approval pause/resume + SSE), files/document extraction pipeline, mail/calendar, browser/computer, notifications/activity, Hachi safety, Harness 2.
- Add notice-domain entities/APIs only when step-approved (see `tax_plan.md` §15C suggested additive entities). Reuse existing clients/documents/users/tax records/workflow infra; no duplicate stores.
- One Helm agent with controlled domain tools/skills (notice reading, tax-doc analysis, evidence retrieval, reconciliation, legal research, drafting, doc generation, submission prep). Agent does not authoritatively decide calculations/deadlines/legal validity.

## 10. Visual/UI plan
- Dedicated **Notice & Response** section/nav per `tax_plan.md` §2.
- Investigation workspace with 10 tabs; notice PDF + extracted panel; issue table; evidence/recon/legal/draft split views.
- CopilotKit generative flow/stepper in chat for live execution (planned); Motion.dev pointer demo/replay only.
- Simple cards, clear status colors, responsive, `prefers-reduced-motion`.

### Visual rollback rule (mandatory)
1. Baseline screenshot/note before change.
2. Small isolated change.
3. Report affected files + what user sees + request review.
4. If not good, revert immediately to last approved visual state.
5. No silent visual drift or unrelated refactors.

## 11. Settings / reset / retention (planned)
- Settings: profile/identity, role, AI/safety, notifications, memory/retention, connected apps, data controls.
- Manual reset-to-fresh-state with preview/confirm/audit; optional 7-day performance auto-reset (off by default).
- Never blindly delete active cases/filings/approvals/in-flight runs/audit evidence.

## 12. Memory & self-improvement (governed)
- Memory now: platform `remember` note baseline only; full M1-M5 planned.
- Targets: client preferences, approved templates/checklists, jurisdiction/process notes (approved), case summaries (provenance + TTL + delete). No secrets/credentials.
- Self-improvement: Harness 2 foundation exists; expansion draft-only + human approval for publish/policy/permissions/external effects.

## 13. Execution order (aligned to tax_plan.md §17)
1. Phase 1 — Notice foundation (dashboard/register/upload/client assoc/classification/deadline/detail/entities/events)
2. Phase 2 — Issue extraction & investigation (questions/issues/doc search/evidence map/missing-doc/investigation summary)
3. Phase 3 — Reconciliation & legal research (recon/matching/findings/official sources/verification/memo)
4. Phase 4 — Response drafting (point-wise draft, evidence refs, annexures, exports, versions, completeness checks)
5. Phase 5 — Approval & submission (review, pause/resume, version lock, checklist, ack, status, closure)
6. Phase 6 — Advanced automation (email intake, client requests, WhatsApp, reminders, guided browser submission, reusable workflows, multi-notice relations)

Gate: no code/schema/migration/route/test for a phase before step docs prepared and explicitly approved (`Docs/implement.md`).
