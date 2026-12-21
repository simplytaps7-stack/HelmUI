# HelmUI Status (Tax Notice Workspace)

**Updated:** 2026-12-21  
**Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace` (local; tracks origin/Domain-Plan-03-Taxation-Auditing-Workspace)  
**Source:** `Docs/implement.md` + code inspection + `Docs/Tax_notice/tax_notice_response_reply.md` + `Docs/Tax_notice/tax_notice_planning.md`.  
**Rule:** Percentages are engineering-readiness estimates (not production proof). "Done" means verified/evidenced in code+docs; "Planned" means documented but not implemented.

## 1. Reality snapshot

| Track | % | Implemented (real) | Planned / missing |
|---|---:|---|---|
| Backend platform (Steps 4-12 + safety base) | 78% | Auth/DB/routes, chat SSE/tool-calling, actions/approvals/audit, worker, AI runtime, mail/calendar/browser/desktop foundations, Hachi H1 safety | Prod hardening, RBAC, full observability/backups/CI, broader tests |
| Workflow/agent substrate (13-20, AEX partial) | 72% | Playbooks/runs/recording/flow, workflow steps 0-7 + release gate, AEX S1-S4 (S2-S4 live checks pending), browser/desktop basics, Harness 2 self-improvement foundation | AEX S2-S4 live checks + S5-S7, policy/UI polish, full end-user execution proof, autonomous improvement-loop expansion |
| Tax notice workspace (prototype) | 35% | Landing + notice workspace UI (`apps/web/src/tax/*`), localStorage notice model/seed, rule-pack draft/check/rebuild, CA approve/request-revision states, Google-login e2e harness | Persisted backend/API, real intake/extraction/evidence/reconciliation/legal verification, annexure package, submission/acknowledgement, follow-up |
| Tax notice end-to-end (WU-01..WU-16) | 10% | Master workflow doc + planning doc prepared (`Docs/Tax_notice/tax_notice_response_reply.md`, `tax_notice_planning.md`); prototype covers partial WU-01/03/06/10/11/12/13/14 locally | TN-0..TN-6 implementation with evidence (first slice WU-01..WU-13 on realistic Section 142(1)) |
| **Overall tax notice goal** | **24%** | Platform foundation + UI prototype + execution plan ready | Implement TN slices with evidence/sign-off |

## 2. What is implemented (done/real)

### 2.1 Platform/base
- Express 5 + TS API, Postgres + Drizzle, React 19/Vite/TS web.
- DB session auth, Google OAuth, CSRF, rate limit, owner-scoped routes, health/ready checks.
- Chat: thread/messages, chat runs (SSE), tool-calling, stop/cancel, attachments.
- Actions/approvals: `awaiting_review -> executing -> succeeded/failed/outcome_unknown/denied/expired`; approval policy, action hash/expiry/idempotency/audit.
- Agent runtime + worker jobs (claim/heartbeat/reclaim/retries), activity/notifications, tasks/goals/files/mail/calendar/browser/desktop foundations.
- Workflow/playbooks: playbook/workflow routes + runs, recording, flow view, Step 0-7 workflow engine extension complete (recorded), AEX S1-S4 code done (S2-S4 live checks not yet run).

### 2.2 Tax notice workspace (prototype, local)
- Tax landing page and notice workspace UI (`apps/web/src/tax/Landing.tsx`, `Workspace.tsx`, `tax-landing.css`, `tax-workspace.css`).
- Notice/case local model + seed examples: Income Tax 142(1), 143(1)(a), GST 73/16 (`seed.ts`, `rules.ts`).
- Case workbench: overview, issues/questions, evidence register, reconciliation, legal rules, response draft, review/approval, activity timeline.
- Draft loop: `packFor/checkDraft/draftUntilValid` rule checks; CA can request rebuild/approve; material-change invalidation rule documented in workflow.
- Persistence: browser localStorage only (`helm:tax:notices`); no backend tax API/migrations.

## 3. What is planned (to execute)

### 3.1 Tax notice end-to-end (WU-01..WU-16)
- Source of truth: `Docs/Tax_notice/tax_notice_response_reply.md`.
- Planning/map: `Docs/Tax_notice/tax_notice_planning.md`.
- Rules: no factual-gap assumptions; unverified legal citations blocked; missing/conflicting evidence escalates; CA approval before submission; material change invalidates approval; unconfirmed submission not marked submitted.

| Phase | Work units | Outcome |
|---|---|---|
| TN-0 | Data model + API skeleton | Persisted notice/case/issues/evidence/recon/legal/draft/approval/submission/timeline (owner-scoped) |
| TN-1 | WU-01..WU-03 | Register/upload notice, AI extraction, verify/classify, issue decomposition |
| TN-2 | WU-04..WU-06 | Required-doc matrix, retrieval/match, verification states, missing-doc flow |
| TN-3 | WU-07..WU-09 | Issue findings, reconciliation worksheets, verified legal notes |
| TN-4 | WU-10..WU-13 | Strategy, point-wise draft, annexures, validation/rebuild loop |
| TN-5 | WU-14..WU-15 | CA review gate, final pack, portal submission record/acknowledgement |
| TN-6 | WU-16 | Subsequent proceedings + reuse for GST/other IT notice types |

**First delivery target:** TN-0..TN-4 on one realistic Section 142(1) notice (WU-01..WU-13 complete working journey), then TN-5.

## 4. Legacy
- Real-estate lead-to-deal docs/assets are legacy on this branch; see `Docs/Tax_notice/deck/ARCHIVED_RE_DECK.md` and git history. Reactivate only by explicit instruction.
