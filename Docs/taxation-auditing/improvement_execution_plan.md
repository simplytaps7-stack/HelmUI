# Taxation & Auditing Workspace — Improvement Execution Plan

**Domain:** Taxation & Auditing (Advisor/Preparer + Reviewer/Owner)  
**Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace`  
**Purpose:** Same improvement model as real-estate: chat-first execution, role-aware workspace, autonomous internal steps, human approval for risky/external actions, evidence/audit, governed memory/self-improvement.

## 1. Product goal
Run tax and audit operations end-to-end: client intake -> document collection -> classification/extraction -> reconciliation/review -> filing/audit package preparation -> approval -> submission/support -> close, with AI assistance and explicit approvals.

## 2. Roles
- **Advisor/Preparer:** collects docs, prepares workpapers/returns, drafts responses, tracks deadlines/tasks.
- **Reviewer/Owner:** reviews risk/issues, approves filings/submissions/external communications, signs off.

## 3. Non-negotiables
- No external auto-send (client/regulator/email/portal submission) without explicit approval.
- No filing/submission/sign-off without required human review/approval and evidence.
- No silent data loss. Active records/approvals/in-flight runs/audit evidence never auto-deleted.
- "Done" only with verified backend evidence (IDs/timestamps/audit).
- Sensitive financial/tax data is owner/role-scoped and auditable; no secrets/credentials stored in memory.

## 4. End-to-end flow
Client/case intake -> document request/collection -> classify/extract/validate -> reconcile issues -> draft return/workpaper/response -> reviewer approval -> submit/file (approved) -> track response/deadline -> close with evidence.

## 5. Workflow catalog (initial)

### Advisor/Preparer (A1-A10)
- A1 Client/case intake + checklist
- A2 Document request/follow-up draft
- A3 Document classification/extraction
- A4 Missing/invalid document chase
- A5 Reconciliation/issue list
- A6 Return/workpaper draft prep
- A7 Client query response draft (approval before send)
- A8 Deadline reminder/escalation draft
- A9 Filing package assembly
- A10 Post-submission tracking

### Reviewer/Owner (R1-R10)
- R1 Daily compliance brief
- R2 Risk/issue review queue
- R3 Return/workpaper review
- R4 Filing/submission approval
- R5 Client communication approval
- R6 Deadline/SLA breach escalation
- R7 Audit evidence/sign-off review
- R8 Team workload assignment
- R9 Exception/override decisions
- R10 Compliance/audit report

## 6. Chat execution model
- `/workflow` picker (Advisor/Reviewer role-aware) + natural commands.
- Execution Plan card before side effects: autonomous vs approval-required steps.
- Real-time stepper: queued/running/waiting approval/done/failed/skipped.
- Live behind-the-scenes panel (planned): User/Helm/Agent/model/Hachi/Audit/Self-improvement events.
- Chat controls: run, approve/edit/decline, pause/resume, retry safe step, open audit/evidence.

## 7. Autonomy vs approval

| Autonomous (internal) | Approval required |
|---|---|
| read/search/summarize, classify/extract, checklist updates, dedupe checks, reminders/tasks, issue drafting, internal notes/logs | external sends, portal/government submissions, filing/sign-off, money/penalty/commitment actions, destructive delete/overwrite |

## 8. Modules to implement
- Client/case management
- Document intake/classification/extraction/verification
- Deadline/compliance calendar
- Workpaper/return preparation
- Review/approval/sign-off
- Communication hub (approval-gated)
- Issue/risk tracking
- Analytics dashboard (AI vs human/review load)

## 9. Architecture / tech to reuse
- Reuse platform: auth, chat, action approvals, audit, worker/jobs, files, mail/calendar, browser/computer, notifications/activity, Hachi safety, Harness 2.
- Add tax/audit entities/APIs only when step-approved.
- Use idempotent runs/events for side effects; evidence IDs on every step.

## 10. Visual/UI plan (highest attractiveness, simple)
- CopilotKit generative flow/stepper in chat for live execution.
- Motion.dev pointer for guided/replay (move/click ripple/highlight) — demo/replay only, no silent destructive actions.
- Live execution/audit panel with tabs (Flow/Timeline/Tools/Models/Safety/Approvals/Audit/Self-improvement).
- Simple cards, clear status colors, no clutter, mobile/desktop responsive, `prefers-reduced-motion` support.

### Visual rollback rule (mandatory)
1. Baseline screenshot/note before change.
2. Small isolated change (feature-flag/component/CSS scope).
3. Report affected files + what user sees + request review.
4. If not good, revert immediately to last approved visual state.
5. No silent visual drift or unrelated refactors.

## 11. Settings / reset / retention (planned)
- Settings center: profile/identity, role, AI/safety, notifications, browser/computer defaults, memory/retention, connected apps, data controls.
- Manual reset-to-fresh-state with preview/confirm/audit (scope selectable).
- Optional 7-day performance auto-reset (off by default) clears heavy/transient state.
- Carry forward governed long-term memory, selected summaries/history, required audit/auth/connection records.
- Never blindly delete active cases/filings/approvals/in-flight runs/audit evidence.

## 12. Memory & self-improvement (governed)
- Memory now: only platform `remember` note baseline exists; full M1-M5 planned.
- Tax/audit memory targets: client preferences, approved templates/checklists, jurisdiction/process notes (approved), case summaries (provenance + TTL + delete).
- Self-improvement: Harness 2 foundation exists. Expansion planned for autonomous draft-only improvements to skills/tools/prompts/memory/evals; human approval for publish/policy/permissions/external effects.

## 13. Execution order
1. TAX-0 data hardening
2. TAX-1 document intake/extraction vertical slice
3. TAX-2 filing prep/review slice
4. Role-aware UI + case activity queues
5. Chat `/workflow` + live stepper
6. Deadlines/comms/audit evidence flows
7. Analytics + live visual (RE-UI-EXEC-1 style) + settings/reset
