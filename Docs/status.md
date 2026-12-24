# HelmUI Status (Volunteer Agent)

**Updated:** 2026-12-24  
**Branch:** `claude/friendly-heisenberg-xlgq7i` (from `Domain-Plan-06-AI_Community_Volunteer_Agent-Workspace`)  
**Source:** code inspection on this branch + `Docs/volunteer/*` plan.  
**Rule:** Percentages are engineering-readiness estimates (not production proof). "Done" means verified/evidenced in code+docs.

## 1. Reality snapshot

| Track | % | Implemented (real) | Planned / missing |
|---|---:|---|---|
| Backend platform (shared) | 78% | Auth/DB sessions, CSRF/rate limit, chat SSE + tool-calling, actions/approvals/audit, worker/jobs, files/calendar/mail/connections, browser/desktop, AI runtime/caps, Hachi safety foundations | Prod hardening, org RBAC, full observability/backups/CI, broader tests |
| Workflow/agent substrate | 72% | Playbooks/runs/recording/graph, workflow engine, agent runtime, Harness2/Safety Sentinel foundations | Volunteer-specific skills/workflows, live E2E checks, policy UI polish |
| Volunteer domain product | V-1..V-7 built | Data model, `/v1/vol` API, chat commands, playbooks V1-V4, landing/login/dashboard in React (test.md VOL-01..03) | User UI sign-off; live provider checks (Gmail, WhatsApp, Telegram, Twilio, LLM, LiveKit, Google); V-8 |
| **Overall Volunteer Agent goal** | V-0..V-7 of V-8 | Built and smoke-tested without providers | V-8 real-estate backend removal (needs owner ok), live checks |

## 2. Current code truth (important)
- The real-estate **website is removed**. The real-estate **backend** (`/v1/re/*`, libs, tables) is still in place: its message channels, settings and tools are reused, and its removal is V-8.
- Shared platform capabilities are reusable for Volunteer Agent: chat, approvals, tasks/calendar/files, notifications, workflow engine, messaging connectors, worker/jobs, audit.

## 3. Planned execution (volunteer)
- **V-0:** Docs alignment (this plan) — done.
- **V-1:** Volunteer data model (additive migration) — implemented.
- **V-2:** Org/project/volunteer CRUD + dashboard summary — implemented.
- **V-3:** Chat project planning + approval-before-publish — implemented.
- **V-4:** Registration/matching/assignment — implemented.
- **V-5:** Messaging/reminders (approval + consent + idempotency) — implemented.
- **V-6:** Attendance/evidence/verification/reporting — implemented.
- **V-7:** Frontend full replacement (org dashboard + volunteer experience + agent workspace) — implemented.
- **V-8:** RE cleanup + regression evidence — not started, awaits owner ok.

## 4. Controls (must hold)
- Organisation controls decisions; agent coordinates.
- Approval before external sends/publish/donation requests/sensitive assignments; explicit human auth for money.
- No auto messages without consent; no duplicate sends/assignments.
- Verified outcomes distinct from reported outcomes; evidence-backed impact claims.
- No autonomous handling of vulnerable-beneficiary/child-safety/misconduct/emergency decisions.

## 5. Next step
Prepare V-1 implementation docs (schema + API contract + test cases) aligned to `Docs/implement.md` gates, then implement.
