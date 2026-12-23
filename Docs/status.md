# HelmUI Status (Volunteer Agent)

**Updated:** 2026-12-23  
**Branch:** `Domain-Plan-06-AI_Community_Volunteer_Agent-Workspace`  
**Source:** code inspection on this branch + `Docs/volunteer/*` plan.  
**Rule:** Percentages are engineering-readiness estimates (not production proof). "Done" means verified/evidenced in code+docs.

## 1. Reality snapshot

| Track | % | Implemented (real) | Planned / missing |
|---|---:|---|---|
| Backend platform (shared) | 78% | Auth/DB sessions, CSRF/rate limit, chat SSE + tool-calling, actions/approvals/audit, worker/jobs, files/calendar/mail/connections, browser/desktop, AI runtime/caps, Hachi safety foundations | Prod hardening, org RBAC, full observability/backups/CI, broader tests |
| Workflow/agent substrate | 72% | Playbooks/runs/recording/graph, workflow engine, agent runtime, Harness2/Safety Sentinel foundations | Volunteer-specific skills/workflows, live E2E checks, policy UI polish |
| Volunteer domain product | 0% | No volunteer schema/routes/UI implemented on this branch (real-estate domain is currently wired in code) | Full replacement per `Docs/volunteer/implementation_plan.md` |
| **Overall Volunteer Agent goal** | **10%** | Reusable platform + volunteer plan | Domain model, APIs, workflows, UI replacement, verification |

## 2. Current code truth (important)
- This branch still contains **real-estate code** (`apps/web/src/real-estate/*`, `/v1/re/*` routes/libs, RE migrations/schema usage). It must be replaced/removed during implementation.
- Shared platform capabilities are reusable for Volunteer Agent: chat, approvals, tasks/calendar/files, notifications, workflow engine, messaging connectors, worker/jobs, audit.

## 3. Planned execution (volunteer)
- **V-0:** Docs alignment (this plan) — done.
- **V-1:** Volunteer data model (additive migration).
- **V-2:** Org/project/volunteer CRUD + dashboard summary.
- **V-3:** Chat project planning + approval-before-publish.
- **V-4:** Registration/matching/assignment.
- **V-5:** Messaging/reminders (approval + consent + idempotency).
- **V-6:** Attendance/evidence/verification/reporting.
- **V-7:** Frontend full replacement (org dashboard + volunteer experience + agent workspace).
- **V-8:** RE cleanup + regression evidence.

## 4. Controls (must hold)
- Organisation controls decisions; agent coordinates.
- Approval before external sends/publish/donation requests/sensitive assignments; explicit human auth for money.
- No auto messages without consent; no duplicate sends/assignments.
- Verified outcomes distinct from reported outcomes; evidence-backed impact claims.
- No autonomous handling of vulnerable-beneficiary/child-safety/misconduct/emergency decisions.

## 5. Next step
Prepare V-1 implementation docs (schema + API contract + test cases) aligned to `Docs/implement.md` gates, then implement.
