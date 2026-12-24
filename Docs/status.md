# HelmUI Status (Job Search Agent — AI Job Acquisition / Recruitment Coordination)

**Updated:** 2026-12-24  
**Branch:** `Domain-Plan-07-AI_Job_search_Apply_Agent-Workspace`  
**Source:** code inspection on this branch + `Docs/job-search-agent_implementation_plan.md` + `Docs/implement.md`.  
**Rule:** Percentages are engineering-readiness estimates (not production proof). "Done" means verified/evidenced in code+docs; "Planned" means documented but not implemented.

## 1. Reality snapshot

| Track | % | Implemented (real) | Planned / missing |
|---|---:|---|---|
| Backend platform (Steps 4-12 + safety base) | 78% | Auth/DB/routes, chat SSE/tool-calling, actions/approvals/audit, worker, AI runtime, mail/calendar/browser/desktop foundations, Hachi H1 safety | Prod hardening, RBAC, full observability/backups/CI, broader tests |
| Workflow/agent substrate (13-20, AEX partial) | 72% | Playbooks/runs/recording/flow, workflow steps 0-7 + release gate, browser/desktop basics, Harness 2 self-improvement foundation | AEX S2-S4 live checks + S5-S7, policy/UI polish, full end-user execution proof |
| Job Acquisition Agent domain | 0% | No recruitment-mission domain code implemented on this branch (shared agent backend present; `jobs.ts` route stub exists) | WU-01..WU-15: candidate intelligence, mandate, discovery, employer verification, HR contacts, qualification, pursuit lock, application submission, HR communication, interview scheduling/prep/lifecycle, offer management, monitoring, career intelligence |
| **Overall Job Acquisition Agent goal** | **10%** | Shared platform + plan | Domain slices JB-1..JB-14 + JF-1..JF-10 with evidence/sign-off |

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
- Job acquisition domain routes/schema (candidate profiles, evidence, mandates, opportunities, employer verifications, HR contacts, qualifications, pursuits, application packages, interviews, calendar events, offers, recruitment events)
- Ranking/qualification scoring engine (rubric + HR eligibility)
- Quality gate for job sources (boilerplate/stale/spam filter)
- Document generation (tailored CV/cover letter PDF, contact lookup)
- Agent orchestration for recruitment-mission cycles
- MCP server exposure
- React job-acquisition frontend workspace

## 4. Planned execution (per `Docs/job-search-agent_implementation_plan.md`)
- **JB-1:** Candidate profile + evidence schema + CV parsing/ingestion API
- **JB-2:** Recruitment mandate schema + permission levels L1/L2/L3 API
- **JB-3:** Multi-source discovery + opportunity schema
- **JB-4:** Employer verification schema + verification-run API
- **JB-5:** HR contact + conversation schema + outreach API
- **JB-6:** Qualification assessment schema + HR eligibility API
- **JB-7:** Opportunity pursuit/lock schema + release logic
- **JB-8:** Application package + submission schema + vault
- **JB-9:** Interview scheduling + calendar/Meet integration
- **JB-10:** Interview preparation + mock/voice coaching hooks
- **JB-11:** Offer management schema + negotiation tracking
- **JB-12:** Agent orchestration: hybrid recruitment-mission cycle
- **JB-13:** MCP server exposure
- **JB-14:** Evals harness
- **JF-1..JF-10:** React workspace (shell/dashboard, onboarding, mandate, discovery, qualification/pursuit, application, HR communication, interview, offer, closure)

## 5. Controls (must hold)
- AI never autonomously sends/applies; all external sends require user approval via Action/approval model.
- User holds final judgment on every application/offer; AI drafts, user decides.
- Offer acceptance/rejection/signing is a candidate decision only — Helm never does it.
- Employer confirmation is a separate verification status (not just a numerical score).
- Three independent states tracked: `opportunity_status`, `qualification_status`, `pursuit_status`.
- Owner-scoped routes; no cross-user data leakage.
- No secrets committed.

## 6. Next step
Prepare JB-1 implementation docs (candidate profile + evidence schema + CV ingestion API contract + test cases) aligned to `Docs/implement.md` gates, then implement slice-by-slice.
'@ | Set-Content -LiteralPath "Docs\status.md" -Encoding UTF8
"ok"