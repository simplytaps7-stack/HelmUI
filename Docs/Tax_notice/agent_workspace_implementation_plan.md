# Tax Notice Workspace — Agent + Chat Activity + Workflows Implementation Plan

**Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace`  
**Status:** PLAN (docs only). No code, schema, migration, route, test, or tracker change is made by this file.  
**Gate:** Per `Docs/implement.md` rules, no implementation for a step happens before the step document is prepared and aligned to the current approved step. Evidence goes to `Docs/test.md`/`Docs/book-api.md`; sign-off to `Docs/approve.md` only on real user instruction.

---

## 1. Current state (assessed by full repo scan, all branches 01–08)

### What EXISTS on this branch (already built + tested)
| Component | Evidence |
|-----------|----------|
| Tax notice domain | `apps/api/src/routes/tax-notices.ts`, `lib/tax-intake.ts`, `lib/tax-evidence.ts`, `lib/tax-case.ts`, migrations `0036`–`0038` |
| Tax notice smoke | `tn0` 26/26, `tn1` 15/15, `tn2` 24/24, `tn3_6` 60/60; assistant 11/11 (+2/2); background 7/7; memory recall 12/12 |
| UI tests | Playwright `ui_tn0_persistence` 15/15, `ui_tn1_intake` 15/15, `ui_tn2_evidence` 12/12, `ui_tn3_6` 17/17, `ui_assistant` 6/6 |
| Static checks | API/web typecheck + build PASS |
| Agent backend | Present across ALL branches: `agent-runtime.ts`, `agent-tools.ts`, routes `/v1/agent/*`, tables `agentRuns/agentRunCycles/agentRunEvents/agentToolRuns/actions/actionAudits`, worker `agent.run` job |
| Docs tracking | `Docs/status.md` (~99% overall, awaiting physical UI sign-off), `Docs/book-api.md`, `Docs/test.md` TN-00..TN-23 |

### What is MISSING on this branch (the target of this plan)
| Area | Gap |
|------|-----|
| **React workspace frontend** | `apps/web/src/tax/*` does not exist yet. The premium dashboard is only a static HTML file (`Docs/Tax_notice/helm-premium-tax-notice-dashboard.html`). No React replacement. |
| **Chat activity in workspace** | No chat activity panel/feed inside the workspace. Assistant exists (`test_tax_assistant.py`) but not wired as a persistent workspace activity dock. |
| **Workflows in workspace** | No workflow runner/playbook UI inside the workspace. Playbooks engine exists (Steps 13–16) but not exposed as a workspace tab. |
| **Agent tool permissions** | All 24+ tools available to every user; no per-user/org enable/disable or role-based allowlist. |
| **Agent cost / budget per run** | Global caps only; no per-run token/cost attribution to a tax case. |
| **Agent memory injection** | `llmPickTool` gets only `objective/cycle/mode/meta`; no conversation memory or prior-run context. |
| **RE tools in shared registry** | `lead_*` real-estate tools sit in the shared agent tool manifest and must be filtered out for the tax domain. |
| **Human-in-the-loop tool selection** | Only side-effect sends go through approval; agent autonomously picks tools; no pre-execution tool-call approval. |

---

## 2. Target state

The static HTML dashboard (`Docs/Tax_notice/helm-premium-tax-notice-dashboard.html`) is replaced by a **React workspace** under `apps/web/src/tax/` containing:

- **Overview / Notice & Response** (dashboard): stats cards, notice register table, upcoming deadlines, workspace activity feed
- **Case investigation page** with tabs: Overview, Issues & questions, Documents & evidence, Reconciliation, Legal research, Response draft, Review & approval, Activity timeline
- **Review & Approval** page: pending CA reviews
- **Workspace activity** dock: persistent chat activity + agent run timeline
- **Workflows** section: playbook/workflow runner UI inside the workspace
- **New notice** register modal: upload → extraction → case registration

The React workspace talks to the existing tax-notice backend (`/v1/tax/notices`, `/v1/tax/firm`, `/v1/tax/requests`) plus agent backend (`/v1/agent/*`, `/v1/workflow-runs`, `/v1/actions`, `/v1/tasks`) with owner/org scoping and approval gates.

---

## 3. Backend slices (implementation order)

### Slice T-B1 — Agent governance hardening (tax domain)
**Goal:** Make the shared agent backend safe for the tax workspace before wiring it into UI.
- Filter `lead_*` real-estate tools out of the agent tool manifest for the tax branch; register tax-relevant tools (`read_email`, `search_document_evidence`, `search_email`, `list_mail`, `draft_email`, `create_task`, `list_tasks`, `remember`, `track_website`, `open_screen`).
- Add per-user/org tool allowlist: `user_preferences` or new `agent_tool_allowlist` table; middleware `requireToolPermission(tool)` used by `agent-tools.ts` execute route.
- Add per-agent-run cost/token attribution: extend `agentRuns` metadata or `agentToolRuns` with `tokensUsed`/`costCents`; read from `ai_usage` where possible.
- Add memory injection into `llmPickTool`: pass recent thread context + prior run summary into the tool-selection prompt.
- Add optional pre-execution tool approval: `requiresToolApproval` flag per tool; when set, execute route creates an `Action` (`awaiting_review`) instead of running.
- **Verification:** `pnpm --filter @helm/api typecheck && build`; smoke tests for allowlist enforcement (disallowed tool → 403), approval action creation for flagged tool, cost attribution recorded.

### Slice T-B2 — Chat activity backend
**Goal:** Persist workspace chat activity as owner-scoped events tied to a tax case.
- Add `workspace_activity` table (or reuse `activityEntries` + `threadMessages`) keyed by `caseId`/`noticeId`, `userId`, `actor` (user|agent|system), `eventType`, `payload`, `createdAt`.
- API: `GET /v1/tax/notices/:id/activity` (list activity for a case), `POST /v1/tax/notices/:id/activity` (append event), `GET /v1/tax/activity` (global feed).
- Wire agent run events into activity: on `run.completed`, `tool.execution`, `approval.decided`, write an activity row linked to the case.
- **Verification:** smoke tests create/read activity for a case; confirm owner-scope isolation (user B cannot read user A's case activity).

### Slice T-B3 — Workflows in workspace
**Goal:** Expose the existing playbook/workflow engine (Steps 13–16) as workspace tabs.
- API already present: `/v1/playbooks`, `/v1/workflow-runs`, `/v1/workflow-runs/:id`, `/v1/workflow-runs/:id/events`, `/v1/workflow-runs/:id/cancel`.
- Add tax-case-scoped workflow API: `GET /v1/tax/notices/:id/workflows` (list workflows for a case), `POST /v1/tax/notices/:id/workflows` (start a workflow run tied to a case).
- Add agent → workflow resumption: `resumeAgentRunAfterWorkflow` already exists; ensure tax workspace can trigger a hybrid agent run that invokes a playbook and resumes.
- **Verification:** smoke tests start a playbook run from a case context; confirm run events flow to activity; confirm resume after terminal workflow state.

### Slice T-B4 — Tax notice + agent integration (end-to-end)
**Goal:** A coordinator can ask the agent to work a tax case end-to-end.
- Chat command / assistant action: "investigate notice NTC-2026-0148" → creates an `agentRun` (mode=hybrid) linked to the case, with objective = case facts + missing evidence.
- Agent picks tools: `search_document_evidence` (case evidence), `search_email` (client comms), `create_task` (follow-ups), `draft_email` (client request) → approval-gated send.
- Agent writes results back to case evidence/investigation fields via tax routes; updates activity feed.
- CA approves/rejects draft via `/v1/tax/notices/:id/approve` (already exists in `tax-notices.ts`).
- **Verification:** end-to-end smoke: register notice → start agent investigation → agent gathers evidence → draft created → CA approves → submission recorded. All steps audited.

---

## 4. Frontend slices (React workspace replacing HTML dashboard)

### Slice T-F1 — React workspace shell + dashboard
**Goal:** Replace static HTML with a React workspace.
- Create `apps/web/src/tax/Workspace.tsx` (main shell), `apps/web/src/tax/Landing.tsx` (notice register), `apps/web/src/tax/CaseWork.tsx` (case page with tabs), `apps/web/src/tax/ClientUpload.tsx` (upload modal), `apps/web/src/tax/rules.ts` (labels only), `apps/web/src/tax/tax-workspace.css`.
- Rewire `apps/web/src/App.tsx` to render `TaxLanding` (auth required) → `TaxWorkspace` instead of real-estate components.
- Dashboard components: stats cards (Total notices, Action required, Urgent, Drafting, Pending approval, Submitted), notice register table (client, dept, section, deadline, priority, status), upcoming deadlines, workspace activity feed.
- Navigation: Overview, Clients, Documents, Tax Computation, Advance Tax, Tax Verification, Notice & Response, Review & Approval, Reports & Export.
- **Verification:** `pnpm --filter @helm/web typecheck && build`; dashboard loads with auth; notice table renders from API.

### Slice T-F2 — Case investigation page (React tabs)
**Goal:** React case page mirroring HTML tabs: Overview, Issues & questions, Documents & evidence, Reconciliation, Legal research, Response draft, Review & approval, Activity timeline.
- `CaseWork.tsx` tabbed layout; each tab backed by tax API (`/v1/tax/notices/:id` for case, evidence, investigation, legal verify, strategy, draft, approve, return, submission, follow-ups).
- Evidence register table linked to issues with source document + page reference.
- Reconciliation table (ledger vs bank vs invoices) with mismatch blocking approval.
- Draft editor: assembled from verified investigation results; unsupported facts visibly flagged; final-ready blocked until validation passes or exception recorded.
- **Verification:** UI smoke per tab loads; draft cannot be submitted without validation; mismatch warning shows.

### Slice T-F3 — Chat activity + agent dock in workspace
**Goal:** Persistent chat activity dock + agent run timeline inside the workspace.
- `Chat.tsx`-style dock (floating or side panel) on every case page: sends messages, receives assistant replies, shows agent run status (queued/running/waiting_approval/completed/failed), tool calls, approval cards.
- Activity feed: recent case events (extraction completed, evidence gaps identified, draft updated, CA approved) with actor + timestamp + result.
- Agent run cards: show current cycle, selected tool, tool input/output, decision reason, time remaining, deadline.
- **Verification:** chat persists messages to backend; agent run status updates via SSE polling; approval card appears for side-effect tools.

### Slice T-F4 — Workflows section in workspace
**Goal:** Workflow runner UI inside the workspace.
- Workflows tab: list playbook runs for a case, start a run, view live step states (queued/running/waiting_approval/completed/failed), live event stream, cancel.
- Hybrid agent → playbook integration: agent can invoke a playbook; run pauses; CA approves/resumes; run resumes same pending step.
- **Verification:** UI smoke starts a workflow run from case; live step states update; approve/resume flow completes.

---

## 5. Execution order (gated per implement.md)

| Order | Slice | Docs required first | Gate before code |
|-------|-------|---------------------|------------------|
| 1 | T-B1 Agent governance hardening | Step doc for agent allowlist/cost/memory/approval | implement.md step alignment |
| 2 | T-B2 Chat activity backend | Step doc for workspace_activity API | implement.md step alignment |
| 3 | T-B3 Workflows in workspace | Step doc for case-scoped workflow API | implement.md step alignment |
| 4 | T-B4 Tax notice + agent E2E | Step doc for agent→case integration | implement.md step alignment |
| 5 | T-F1 React workspace shell + dashboard | UI baseline capture + step doc | visual rollback rule |
| 6 | T-F2 Case investigation page (tabs) | Step doc per tab group | visual rollback rule |
| 7 | T-F3 Chat activity + agent dock | Step doc for chat dock | visual rollback rule |
| 8 | T-F4 Workflows section | Step doc for workflow UI | visual rollback rule |

**Mandatory rules (do not violate):**
- No code/schema/migrations/routes/tests/tracker updates for a step before the step document is prepared and aligned to the current approved step (`Docs/implement.md`).
- `Plan_Backend.md` is read-only; do not edit.
- `Docs/implement.md` rules are locked; do not add/change/remove/reword unless explicitly asked.
- Mark items complete only when implemented and verified with evidence; record in `Docs/test.md`/`Docs/book-api.md`; physical sign-off in `Docs/approve.md` only from user instruction.
- Never commit secrets (`.env`, keys, tokens). The uploaded `.env` holds live keys; keep them out of the repo.
- Visual/UI safety rule: before any visual change capture baseline (files/screenshot/note); after each visual change report affected files + what user sees + request review; if not good, revert immediately to last approved visual state; respect `prefers-reduced-motion`.

---

## 6. Verification plan (per slice)

**Static checks (every slice):**
- `pnpm --filter @helm/api typecheck`
- `pnpm --filter @helm/api build`
- `pnpm --filter @helm/web typecheck`

**Backend smoke (T-B1..T-B4):**
- New `payload_api/tax/test_tax_agent_*.py` for allowlist, activity, workflows, E2E agent→case.
- Regressions: existing `tn0..tn6` suites must stay green.

**Frontend smoke (T-F1..T-F4):**
- Playwright: dashboard loads, notice table from API, case tabs load, chat dock persists, workflow run starts/resumes, approval card appears, draft blocked without validation.
- Physical UI sign-off only from user (`Docs/approve.md`).

---

## 7. Open decision (must lock before implementation)
- **Agent tool approval model:** Does the CA/coordinator approve each agent tool call before execution, or only side-effect sends? Recommendation: tool-level `requiresApproval` flag; tax-sensitive tools (draft_email, create_task with external recipients) require approval; read-only tools (`search_document_evidence`, `list_tasks`) run autonomously.
- **Organisation scope:** Tax workspace is firm-scoped (G4 firm roles: owner adds CAs/associates). Tool allowlist and activity feed must be org-scoped, not just user-scoped.

---

## 8. Risks
- Real-estate `lead_*` tools in shared manifest could leak into tax UI — must filter per domain.
- Agent memory injection into LLM could increase token cost/caps — enforce per-run budget.
- Background jobs tracked in memory only; restart leaves status "Drafting" — document as known limitation, defer persistent job store to later slice.
- nginx 15 MB upload limit configured but untested — test in T-F1 file upload.

## 9. Client document collection additions (new intake items to implement)
The following client document list is added to the tax notice onboarding/workflow as new fields and evidence patterns to collect from the client before/during investigation.

| # | Item | Covered by current backend? | Backend gap to fill |
|---|------|----------------------------|---------------------|
| 1 | Note on all income sources; business profile of each restaurant outlet | No | New intake field: income sources + multi-outlet business profile |
| 2 | Computation of total income | No | New field: total income computation + supporting schedule |
| 3 | P&L, Balance Sheet, tax audit report (3CA/3CB + 3CD) | Partial (`/audit/i`, `/books of account/i`) | Explicit P&L / Balance Sheet / 3CA-3CB / 3CD evidence rows |
| 4 | Bank and FD list, full-year statements, FD certificates | Partial (bank statements only) | FD list / FD certificates evidence pattern |
| 5 | Billing/accounting software names, versions, users, period used | No | New intake field: software stack + period of use |
| 6 | Monthly MIS; PetPooja bill edit/delete (audit-log) reports | No | PetPooja audit-log evidence pattern |
| 7 | Bill-wise sales export from PetPooja, per outlet | No | New field: bill-wise sales export per outlet |
| 8 | Deleted/modified bill list with reason | No | New field: deleted/modified bills with reasons |
| 9 | Daily cash register: sales, expenses, bank deposits, closing balance | Partial (`/bank\|deposit\|cash/i` only) | Daily cash register model (sales/expenses/deposits/closing balance) |
| 10 | PetPooja turnover vs ITR reconciliation for ₹24,76,018 | Partial (`/reconcil/i`, `/turnover/i`) | Formal turnover vs ITR reconciliation row with the specific figure |
| 11 | Day-wise and branch-wise cash expense register | No | New field: day-wise / branch-wise cash expense register |
| 12 | Per outlet: staff count, tables, annual sales, salary register | Partial (`/salary/i` → Form 16 only) | Staff count / tables / annual sales per outlet |
| 13 | Reasons for cash payments; ₹10,000 cash limit (Section 40A(3)) | No | New rule: Section 40A(3) cash-payment check |
| 14 | Cash expenses reconciled to cash book and ledgers | Partial (`/reconcil/i`, `/expen/i`) | Explicit cash book vs ledger reconciliation row |
| 15 | GSTR-1, GSTR-3B (and GSTR-9 if filed); note on how sales recorded | Partial (GSTR-1/3B only) | GSTR-9 template + sales-recording note field |
| 16 | 26AS vs AIS vs GST returns vs ITR reconciliation | Partial (generic reconciliation only) | Formal 4-way reconciliation table (ITR vs AIS vs 26AS vs GST) |
| 17 | Declaration of legal proceedings / stay orders, or nil declaration | No | New declaration field |
| 18 | Evidence for each deduction or exemption claimed | Partial (`requiredDocs` per issue) | Ensure every deduction/exemption issue maps to evidence rows |
| 19 | Mark N/A questions as "Not Applicable" | Covered (`State` includes `Not applicable`) | No gap — already supported |

### Backend changes needed for these additions
- New intake fields in `apps/api/src/lib/tax-intake.ts` (income sources, business profile, software stack, cash register, staff/tables/sales, legal proceedings declaration, sales-recording note).
- New evidence patterns: FD certificates, PetPooja audit-log, bill-wise sales export, deleted/modified bills, daily cash register, branch-wise register, GSTR-9, 3CA/3CB/3CD.
- New rule: Section 40A(3) ₹10,000 cash limit check.
- Formal reconciliation tables: PetPooja turnover vs ITR (₹24,76,018), cash book vs ledger, 4-way (ITR vs AIS vs 26AS vs GST).
- All new evidence rows feed the existing `matchEvidence()` → `CaseInfo.evidence` flow with states (Verified / Extracted-not-verified / Incomplete / Conflicting / Missing / Not applicable).
- Rule packs updated so restaurants/multi-outlet notices classify correctly and apply the right evidence rows.

### Verification
- Smoke tests: each new intake field saves and loads; each new evidence pattern matches correct documents; Section 40A(3) check flags cash payments > ₹10,000; reconciliation rows compute difference correctly; N/A marking works for non-applicable questions.
- All under `Docs/implement.md` gates — no code before step docs are prepared and aligned.

## 10. AI-Assisted Notice Reply Cycle (CA-in-the-loop)

**Problem:** Government sends notices under multiple sections and provisions that change over time. A CA/tax professional cannot practically track and understand every rule manually each time.

**Solution:** AI sits in the middle between the government notice and the CA. It performs deep research across the rule packs, statutes, and the case evidence, then prepares a draft reply strategy and all documents needed for the government response — organized under sections so the CA can review and understand them. The CA holds final judgment: approve (documents exactly required as per rules are accepted for the government notification) or return with additional instructions. AI reworks until approval, then completes the cycle (send/complete).

### 10.1 Cycle flow

1. **Notice input & intake** — User uploads/pastes the government notice. Tax intake extracts DIN, PAN/GSTIN, taxpayer, section, period, dates, questions, and flags missing items.
2. **Deep research by AI** — Agent runs a hybrid run (mode=hybrid) using `search_document_evidence` (case files), `search_email` (client communications), and legal research library (statute pointers for the section, verified/unverified status). It builds a reply strategy per issue.
3. **Draft preparation** — AI assembles the draft reply point-wise, organized under sections/provisions, with annexure references and supporting document links. Unsupported facts and unresolved gaps stay visibly flagged.
4. **CA review** — CA sees each document under its section, with:
   - Department's ask (section, provision, amount)
   - AI's position/strategy and reasoning
   - Supporting vs contradicting vs missing evidence
   - Legal citations (Verified vs Unverified)
   - Required client documents (still missing)
5. **CA decision:**
   - **Approve & lock** — Approves the draft. AI marks all required documents as exactly required per rules, ready for the government notification. Cycle moves to submission (acknowledgement number required; text + annexure fingerprints sha256 stored; frozen afterwards). Portal filing is done by the person — Helm never logs in or files.
   - **Return to Helm with additional instructions** — CA gives instructions (re-verify, redraft, add document, change position). AI re-runs the cycle with the new instructions, re-researches, re-drafts, and comes back. Versions keep every decision; round 3 flags the case; a 4th return is refused (CA finishes by hand). Any edit after approval withdraws approval.
6. **Intelligent information collection** — While cycling, AI asks the CA/client for missing information following proper rules (what is needed, why, under which section), records actor/timestamp/result in activity feed.
7. **Completion** — Once approved, cycle completes; submission recorded with fingerprint; follow-up notices linked both ways (WU-16).

### 10.2 Backend slices for this cycle (gated per implement.md)

| Slice | What it adds |
|-------|--------------|
| T-B5 | AI deep-research wrapper: agent run linked to case, mode=hybrid, tools restricted to read-only + approval-gated sends, legal-research integration, per-issue strategy generation |
| T-B6 | Section-organized draft builder: assemble point-wise reply under sections/provisions, annexure references, flag unsupported facts |
| T-B7 | CA approve/return loop: versioned rounds, approval action (awaiting_review → approved/returned), exception recording, withdraw-on-edit |
| T-B8 | Instruction-driven re-run: CA additional instructions → new agent run cycle → re-research → re-draft → return to CA |

### 10.3 Frontend slices

| Slice | What it adds |
|-------|--------------|
| T-F5 | CA review view: department ask vs AI position side-by-side under each section, evidence status, legal citation verification controls, approve/return buttons |
| T-F6 | Instruction input: CA types additional instructions, attaches documents, submits re-run request |
| T-F7 | Cycle timeline: intake → research → draft → CA review → (approve/return loop n times) → submission → completion |

### 10.4 Controls (must hold)
- AI never autonomously sends or submits to government. All external sends require CA approval via the Action/approval model.
- Legal citations are `Unverified` until a CA checks against `.gov.in`/`.nic.in` official text.
- Unsupported facts and unresolved gaps remain visibly flagged; final-ready status blocked until validation passes or exception recorded.
- Human judgment is the gate: CA approves or instructs; AI does not decide legal positions.
- Audit trail: every cycle, every version, every instruction, every approval recorded with actor, timestamp, result.

### 10.5 Verification
- Smoke tests: notice intake → agent deep research → draft under sections → CA approve → submission recorded; CA return with instruction → re-run → re-draft → CA approve; round-3 flag; 4th return refused.
- Regressions: existing `tn0..tn6` suites stay green.
- Physical UI sign-off only from user (`Docs/approve.md`).


