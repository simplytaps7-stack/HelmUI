# Taxation & Auditing Workspace — Status

**Updated:** 2026-12-20  
**Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace`  
**Scope:** Taxation & auditing domain. Planning/status only (no code implementation in this doc).  
**Rule:** Follow `Docs/implement.md` gates. No code/schema/migration/route/test/tracker updates for a step before step docs are prepared and the step is approved.

## 1. Reality snapshot

| Track | % | Implemented (real) | Planned / missing |
|---|---:|---|---|
| Shared platform base (auth/chat/actions/audit/worker/AI runtime) | 78% | Core backend/web foundation exists on platform (see `Docs/implement.md`) | Domain wiring, RBAC hardening, observability/prod readiness |
| Tax/audit workspace UI/docs base | 20% | Branch has platform docs; domain-specific execution docs being added now | Role-aware tax/audit UI wired to live APIs, end-to-end flows |
| Tax/audit end-to-end execution | 5% | No dedicated tax/audit execution engine implemented | Client/case slices, approvals, evidence, analytics |
| **Overall tax/audit domain goal** | **15%** | Base + planning start | Implement domain slices with evidence/sign-off |

## 2. Implemented now (real)
- Shared platform capabilities available to reuse: auth, chat SSE/tool-calling, actions/approvals/audit, agent runtime, worker/jobs, files, mail/calendar, browser/computer sessions, notifications/activity plumbing, Hachi H1 safety, Harness 2 governed self-improvement foundation.
- Domain-specific implementation not started.

## 3. Planned to implement (execution backlog)

| Priority | Planned to implement | Status | Evidence required |
|---|---|---|---|
| P0 | TAX-0 Data model: clients/entities, engagements/cases, tax periods, filings, documents/evidence, tasks, deadlines, issues/findings, approvals, audit refs | Planned | migration + API validation + tests + docs |
| P0 | TAX-1 Document intake + classification/extraction slice (upload -> classify -> extract key fields -> verify -> store evidence) | Planned | durable run + UI evidence + audit trail |
| P0 | TAX-2 Filing prep/review slice (collect docs -> checklist -> draft -> human review/approval -> submit-ready package) | Planned | approval-gated actions + evidence |
| P1 | Role-aware workspace (Advisor/Reviewer-Owner) dashboards and queues | Planned | UI + API wiring + role checks |
| P1 | Chat `/workflow` catalog + real-time stepper/audit | Planned | runnable workflow + live states |
| P1 | Deadline/calendar/compliance tracker (reminders, overdue, escalation) | Planned | scheduler/task/calendar evidence |
| P1 | Client communication drafts (approval before external send) | Planned | approval-gated send + audit |
| P1 | Audit workpaper/evidence management (request/receive/verify) | Planned | file/evidence links + audit |
| P2 | Risk/issue tracking + review notes + sign-off workflow | Planned | approval/sign-off evidence |
| P2 | Analytics dashboard (deadlines, filings, missing docs, review load, AI-vs-human) | Planned | metrics definitions + UI/API evidence |
| P2 | Live execution visual (CopilotKit generative flow + SSE trace + Motion pointer) | Planned | read-only live trace + visual rollback rule |
| P2 | Browser/Computer toggle in chat + persistent chat session history | Planned | toggle + persisted history/restore |
| P2 | Settings center + reset/retention (manual reset, optional 7-day performance reset; carry forward governed memory/selected summaries; never delete active records blindly) | Planned | settings UI + preview/confirm/audit |
| P2 | Memory M1-M5 (governed) for tax/audit context | Planned (platform pending) | memory table/API/retrieval/governance |
| P2 | Self-improvement expansion (governed) for skills/tools/prompts | Planned (Harness 2 foundation exists) | draft-only auto improvements + publish approval |
| P3 | External integrations (email/calendar/accounting/tax portals/document sources) with consent + approval gates | Planned | adapter contracts + idempotent sync tests |

## 4. Next execution (when approved)
- TAX-0 data hardening -> TAX-1 document intake/extraction vertical slice. Track in `steps.md`/`test.md`/`book-api.md`/`approve.md`.
