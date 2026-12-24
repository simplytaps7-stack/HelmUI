# HelmUI Status (Job Search Agent)

**Updated:** 2026-12-24  
**Branch:** `Domain-Plan-07-AI_Job_search_Apply_Agent-Workspace`  
**Source:** code inspection on this branch + `Docs/job-search-agent_implementation_plan.md` + `Docs/implement.md`.  
**Rule:** Percentages are engineering-readiness estimates (not production proof). "Done" means verified/evidenced in code+docs; "Planned" means documented but not implemented.

## 1. Reality snapshot

| Track | % | Implemented (real) | Planned / missing |
|---|---:|---|---|
| Backend platform (Steps 4-12 + safety base) | 78% | Auth/DB/routes, chat SSE/tool-calling, actions/approvals/audit, worker, AI runtime, mail/calendar/browser/desktop foundations, Hachi H1 safety | Prod hardening, RBAC, full observability/backups/CI, broader tests |
| Workflow/agent substrate (13-20, AEX partial) | 72% | Playbooks/runs/recording/flow, workflow steps 0-7 + release gate, browser/desktop basics, Harness 2 self-improvement foundation | AEX S2-S4 live checks + S5-S7, policy/UI polish, full end-user execution proof |
| Job Search Agent domain | 0% | No job-search domain code implemented on this branch (shared agent backend present; `jobs.ts` route stub exists) | Opportunity/application schema, discovery, profile ingestion, ranking/scoring, quality gate, document generation, apply tracking, feedback loop, agent orchestration, MCP server |
| **Overall Job Search Agent goal** | **10%** | Shared platform + plan | Domain slices J-B1..J-B8 + J-F1..J-F6 with evidence/sign-off |

## 2. What is implemented (done/real)

### 2.1 Platform/base
- Express 5 + TS API, Postgres + Drizzle, React 19/Vite/TS web.
- DB session auth, Google OAuth, CSRF, rate limit, owner-scoped routes, health/ready checks.
- Chat: thread/messages, chat runs (SSE), tool-calling, stop/cancel, attachments.
- Actions/approvals: `awaiting_review -> executing -> succeeded/failed/outcome_unknown/denied/expired`; approval policy, action hash/expiry/idempotency/audit.
- Agent runtime + worker jobs (claim/heartbeat/reclaim/retries), activity/notifications, tasks/goals/files/mail/calendar/browser/desktop foundations.
- Workflow/playbooks: playbook/workflow routes + runs, recording, flow view, Step 0-7 workflow engine extension complete (recorded).

### 2.2 Hachi H1 (implemented, verified by recorded smoke)
- Recorded smoke: `payload_api/hachi_h1` 12/12 PASS (per `Docs/implement.md`).

### 2.3 Harness 2 / self-improvement foundation (implemented, governed)
- Files: `apps/api/src/lib/harness2.ts`, `harness2-playbooks.ts`, `procedure-skills.ts`, routes `procedure-skills.ts`, workflow-run suggest/improve hooks.
- Safety Sentinel: scan/install/enable gate exists (Step 17/18 signed off). Bundled/local allowlisted source, scan/score/decision, quarantined/blocked cannot enable.

### 2.4 Memory (minimal, only current)
- Implemented: `remember` agent tool stores note in `activity_entries` with metadata `{kind:"memory", key, value}` (owner-scoped, low risk, no approval).
- Not a real memory system: no `memories` table, no `/v1/memory` API, no retrieval/ranking/embeddings, no conflict resolution, no TTL/decay, no forget/export/show-memory UI, no prompt memory injection.

## 3. What is NOT implemented on this branch (target)
- Job search domain routes/schema (opportunities, applications, profiles, discovery runs)
- Ranking/scoring engine (rubric + LLM calibration)
- Quality gate (boilerplate/stale/spam filter)
- Document generation (resume/cover letter PDF, contact lookup)
- Agent orchestration for job search cycles
- MCP server exposure
- React job-search frontend workspace

## 4. Planned execution (per `Docs/job-search-agent_implementation_plan.md`)
- **J-B1:** Opportunity/application data model + discovery API
- **J-B2:** Profile ingestion (resume/GitHub/LinkedIn/documents)
- **J-B3:** Ranking/fit scoring (deterministic rubric + LLM calibration)
- **J-B4:** Quality gate (boilerplate/red-flag/hot-lead)
- **J-B5:** Document generation + contact lookup (PDF versioning)
- **J-B6:** Apply tracking + feedback loop
- **J-B7:** Agent orchestration (hybrid mode, approval-gated sends)
- **J-B8:** MCP server exposure
- **J-F1..J-F6:** React workspace shell/dashboard, discovery inbox, profile, scoring view, document/apply, tracking/feedback

## 5. Controls (must hold)
- AI never autonomously sends/applies; all external sends require user approval via Action/approval model.
- User holds final judgment on every application; AI drafts, user decides.
- Owner-scoped routes; no cross-user data leakage.
- No secrets committed.

## 6. Next step
Prepare J-B1 implementation docs (schema + API contract + test cases) aligned to `Docs/implement.md` gates, then implement slice-by-slice.
