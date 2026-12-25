# CA Tax Notice → Reply — Implementation Steps (Domain-Plan-09)

Status (2026-12-25): **MVP code in place, user sign-off pending.** Evidence: `Docs/test.md` rows CA-PORT-01, CA-FE-01, CA-ALERT-01, CA-DESK-01. Partly done: CA-6 (advanced reconciliation), CA-7 (live legal research) and the admin part of CA-15.
Branch: `Domain-Plan-09-Tax-Notice-To-Reply-Workspace` only. `Domain-Plan-03-Taxation-Auditing-Workspace` is the old branch and is no longer maintained.

Sources:
- `Docs/ca-tax/end_to_end.md` (canonical)
- `Docs/ca-tax/CA_PRODUCT_SPEC.md`
- `Docs/ca-tax/NOTICE_CASE_WORKFLOW.md`
- `Docs/ca-tax/ADDITIONAL_WORKFLOW_URGENT_NOTICE.md`
- `Docs/CA_FRONTEND_REPLACEMENT_PLAN.md`
- `Docs/CA_UI_TO_BACKEND_MAPPING.md`
- Mockups in `Docs/ca-tax/*.html`

## 0. Ground rules (apply to every step)
- **Backend is additive only.** No drops or renames of tables, routes or job kinds. Real-estate routes stay but are unused.
- **AI output is provisional** until a person verifies it. Never invent citations. Never call an allegation a confirmed violation.
- **Approvals:**
  - The final reply needs CA approval of the exact version.
  - Any material change after approval cancels it.
  - "Submitted" requires an acknowledgement reference or file.
  - Helm never files on a government portal by itself.
- **Every state change** writes an audit event with actor, time, reason and version.
- **Firm and client isolation:**
  - Every record carries firm ID, case ID, created by/at and updated by/at.
  - AI context contains only the current case's client.
- **Roles:** client, associate, CA, partner, admin. **Admin does not give approval authority**; approval is a separate permission.
- **Each step closes only with:**
  - typecheck and build passing;
  - a `payload_api/ca/test_ca_<step>.py` smoke test;
  - evidence in `Docs/test.md`;
  - status in `Docs/status.md`;
  - physical sign-off from the user in `Docs/approve.md`.

## 1. What already exists on this branch (reuse, do not rebuild)
| Capability | Where | CA use |
|---|---|---|
| Auth (Google/dev), sessions, CSRF, rate limits | `routes/auth.ts`, middleware | Login, roles added on top |
| Files, upload, signed URLs, OCR, document classify/extract/search/compare | `routes/files.ts`, `lib/document-*`, `ocr-*`, `business-document-classifier.ts` | Notice upload, evidence vault, extraction |
| Approvals: actions with hash, expiry and idempotency, plus audits | `routes/actions.ts`, `lib/approval-policy.ts`, `executors.ts` | CA approval gate, approved emails |
| Workflow engine: playbooks, runs, approval steps, recordings, schedules | `routes/playbooks.ts`, `workflow-runs.ts`, `lib/workflow-runs.ts`, `playbook-schedule.ts` | CA workflow catalog |
| Harness: tool registry, agent runtime, execution router, harness2 self-improvement, skills, procedure skills | `routes/agent-tools.ts`, `lib/agent-runtime.ts`, `execution-router.ts`, `harness2*.ts`, `self-improve.ts`, `skills.ts` | CA tools, chat-run workflows, improvement drafts |
| Chat with SSE and cards; deterministic `run <code>` fast path | `routes/chat-v1.ts` | Helm AI (case-aware) |
| Jobs and worker, notifications, push, calendar, mail (Composio) | `lib/jobs.ts`, `worker.ts`, `routes/notifications.ts`, `push.ts`, `calendar.ts`, `mail.ts` | Reminders, escalations, digests, client emails after approval |
| Browser (Playwright/CDP) and KDE computer sessions | `routes/browser-sessions.ts`, `computer-sessions.ts` | Research capture, assisted portal submission |
| Feedback (users and judges, screenshots, CSV, admin status) | `routes/feedback.ts`, migrations 0037/0038 | Re-word for CA |
| Domain pattern to copy: a records table and a workflow catalog (N1–N36) | `lib/re-ops.ts`, `re_records`, `routes/re-ops.ts` | Same pattern for CA |

## 2. Decision needed before CA-0 (default proposed)
The mapping doc suggests storing a case as a `task` with `kind=notice_case` in metadata. The spec (§15) instead asks for about 24 related entities, with queries by deadline, state, owner and client.

**Proposed default:** additive tables that follow the existing `re_records` pattern, linked to the existing tasks, files, actions, threads and workflow runs:
- `ca_cases`: firm, client, notice IDs, state, priority, deadlines, owners, indexed columns, `data` jsonb.
- `ca_records`: kind = client | taxpayer | issue | requirement | evidence_link | reconciliation | research | position | draft | review_comment | approval | submission | outcome | communication | settings | template, plus `data` jsonb.
- `ca_members`: firm, user, role, `can_approve`, `can_submit`.

Tasks stay the place for people's to-dos. Files stay the evidence store.

## 3. Backend steps (in build order)

### CA-0 Foundation
- Mount the CA product. The real-estate UI is no longer mounted; its routes stay.
- Migration for `ca_cases`, `ca_records` and `ca_members`.
- A firm context helper and role checks.
- An audit helper `caEvent(case, actor, event, reason, refs)` that writes to `activity_entries`.
- CA settings (reminder days, escalation hours, firm details).
- **Test:** isolation (another firm gets 404), roles, audit written.

### CA-1 Notice intake and extraction (spec Stage 01)
- Intake channels: upload (PDF or image, sent to OCR), pasted text, client-submitted, and email intake from Gmail, which is listed and never auto-filed.
- Extracted fields: DIN/reference, category, authority, taxpayer, PAN/GSTIN, notice type, section/rule, period, issue/service/deadline dates, amount, observations, requested information, attachments, channel, officer.
- Each field carries a confidence and its source page or line.
- Checks: missing pages, unreadable text, duplicate DIN, PAN/GSTIN mismatch, inconsistent dates, uncertain amounts, missing IDs, unverified authenticity, unclear deadline.
- **Checkpoint:** a case becomes active only after a person verifies the client and the notice.
- **Test:** extraction on sample GST and income-tax notices, duplicate blocked, cannot activate without verification.

### CA-2 Notice intelligence (Stage 02)
- AI produces three levels with sources:
  - Level A: a simple business explanation;
  - Level B: a professional brief;
  - Level C: exact references (paragraph, section, amount, page, confidence).
- It also produces the issue list, the information and evidence checklists, financial exposure, risk indicators, uncertainties and next actions.
- These are stored as provisional; a CA accepts or edits them.
- **Test:** every output has a source reference; nothing is marked as a confirmed violation; works without an AI key (rule-based fallback).

### CA-3 Case, owners, priority, timeline and state machine (Stage 03 and the workflow doc)
- An internal case ID, separate from the government ID.
- Owners: client, responsible CA, preparer, document-collection owner, reviewer, submission owner, escalation contact.
- Priority score from time remaining, category, amount, complexity, missing evidence, client responsiveness, open issues and review need.
- Timeline: statutory deadline plus internal milestones (evidence, reconciliation, draft, review, approval, planned submission, acknowledgement, follow-up).
- **One `transition(case, to, ctx)` function** holds all 29 states and the 9 checkpoints. Nothing else changes `state`.
- **Test:** every allowed move, each checkpoint refusal, and an audit record for every change.

### CA-4 Requirement plan and template packs (Stage 04 and the urgent pack)
- Each observation becomes an issue with these fields: original text, plain explanation, provision, information asked, documents, owner, due date, evidence status, whether reconciliation is needed, proposed response, review status.
- Requirement categories: information, document, calculation, reconciliation, legal analysis, declaration, approval, submission.
- **Template packs:** the 19-item urgent restaurant/ITR scrutiny pack (owners, evidence slots, and items #10, #14 and #16 need a CA-validated reconciliation).
- "Not applicable" needs a reason. Collection cannot start until a person confirms the requirements.
- **Test:** applying the pack creates 19 rows; an NA without a reason blocks; the confirmation checkpoint works.

### CA-5 Client collaboration and document requests (Stage 05)
- A client portal user, or a secure link with expiry.
- Guided requests: why it's needed, period, example, format, mandatory or not, due date, upload, "I don't have this", ask the CA.
- Multi-file upload, new versions with history, comments, a completion tracker, reminders.
- CA side: accept, reject (with reason, which notifies the client), replace or not applicable.
- Client-facing emails go out only through an approved action.
- **Test:** the client sees only their own case; version history; reject notifies the client; no email without approval.

### CA-6 Evidence intelligence and reconciliation (Stage 06)
- Classify and extract each upload with the existing pipeline.
- Evidence states: Requested → Received → Processing → Needs clarification / Rejected / Accepted → Linked to response → Superseded.
- Links between evidence and issues; duplicate and inconsistency flags.
- Reconciliation worksheets: authority figures vs returns vs books vs registers. Built-in sheets: 26AS/AIS/GST/ITR, POS (e.g. PetPooja) vs ITR, cash book vs ledgers, and the 40A(3) cash limit.
- The CA validates each sheet; only validated figures can reach a draft.
- **Test:** state moves, an unvalidated sheet is blocked from drafting, difference maths.

### CA-7 Legal research and response strategy (Stage 07)
- A provision knowledge base with effective dates and amendment history, kept separate from the source text.
- Optional web research in the browser session, which saves the source URL and the exact passage.
- Supporting and adverse authorities are labelled; conflicts are flagged.
- The CA records a position per issue (explain, provide information, evidence, accept or correct, contest, clarification, adjournment, specialist, escalate), separately from the AI's suggestion.
- **Test:** a citation without a stored source is refused; the position is recorded with actor and version.

### CA-8 AI-assisted drafting (Stage 08)
- Drafts use only verified information, accepted evidence, validated reconciliations, approved references and the CA's position.
- Structure: A header and reference, B introduction, C issue by issue, D conclusion, E annexure index, F verification and authorization.
- Options: whole draft or one issue, rewrite, insert citations or evidence references, annexure index, unanswered-observation check, client summary.
- **Draft readiness** is a checklist, not an accuracy score. Every save creates a version.
- **Test:** an unaccepted document can't be cited; every observation is answered or flagged; versions increase.

### CA-9 Professional review and mandatory approval (Stages 09–10)
- Review checklist: facts, evidence, legal, response.
- Comments anchored to a paragraph, document or issue; "blocking" flag.
- Actions: approve an issue, comment, ask for clarification or replacement, change position, return to preparer, reject, escalate, approve all.
- **Approval:**
  - Possible only when reviews are complete, there are no blocking comments, the final draft exists, the evidence package is assembled and an authorized approver signs.
  - It stores approver, role, time, version, exact attachments, a declaration and a fingerprint (hash).
  - Any material change to the reply or an attachment cancels it.
- **Test:** each refusal, an associate cannot approve, an admin without the approval permission cannot approve, cancellation after an edit.

### CA-10 Submission and acknowledgement (Stage 11)
- **Approach B (assisted manual) only.** Optionally the browser session opens the portal, but a person submits.
- Submission states: Not eligible → Ready → Awaiting authorized action → Initiated → Pending confirmation → Successful / Failed → Acknowledgement received → Acknowledgement verification pending.
- Checklist before Ready: approved and frozen package, correct reference, authorized representative, declarations, format and size.
- "Submitted" requires an acknowledgement number or file.
- **Test:** blocked without approval or freeze; blocked without acknowledgement; a failure is recorded and notified.

### CA-11 Monitoring, follow-up and closure (Stage 12)
- Outcomes: further information, additional notice, hearing, order, demand, other action, no update.
- A further notice links to the case or reopens it.
- **Closure checklist:** confirmed outcome, final communication, obligations recorded, no open tasks, reply and acknowledgement stored, CA closure approval, client notified, archived.
- **Test:** cannot close with an open item; reopen keeps the history.

### CA-12 Notifications, reminders, escalation and automation rules (spec §12, §14)
- All 15 notification types are routed to the right role. Channels: in-app, email after approval, push, daily/weekly digest.
- The §14 rule table runs on the existing jobs, worker and playbook schedules.
- Each rule records trigger, condition, action, owner, deadline, dependency, required evidence, required approval, exceptions, escalation, audit and completion.
- Deadline approaching with work incomplete → escalate according to policy.
- **Test:** each rule fires once (no duplicates); escalation timing; digest content.

### CA-13 Harness AI, workflows and playbooks (Helm AI, spec module 06–07)
- **CA agent tools** in the existing registry. Every tool is case-scoped, records an audit event, and its side effects need an approved approval step:
  `ca_read_notice`, `ca_register_case`, `ca_case_status`, `ca_plan_requirements`, `ca_apply_template`, `ca_request_documents`, `ca_check_evidence`, `ca_reconcile`, `ca_research`, `ca_record_position`, `ca_draft_reply`, `ca_review_check`, `ca_approve_reply`, `ca_return_draft`, `ca_submission_check`, `ca_record_submission`, `ca_record_outcome`, `ca_close_case`, `ca_deadline_scan`, `ca_workload`.
- **CA workflow catalog** of playbooks with codes, built in the same pattern as `re-ops` N1–N36. One playbook per stage, plus one end-to-end playbook, plus operations (deadline scan, digest, workload).
  - A Workflows page shows cards with steps and approvals marked.
  - Chat command `run <code> …`; `run <code>` alone returns a filled example; "generate demo data" creates a sample case and client.
- **Case-aware Helm AI:**
  - The chat panel inside a case sends that case's context only.
  - It can answer questions, explain, draft and start workflows.
  - Approve/Decline cards appear in the chat.
- **Self-improvement:** a failed run queues a harness2 improvement as a draft version. Runs always use the latest **published** version; a person publishes a draft.
- **Skills and procedure skills:** firm-specific playbooks (spec Phase 4) saved as skills; Safety Sentinel rules unchanged.
- **AI governance:**
  - Record which context was sent to the AI.
  - Redact data from other clients.
  - Keep the source of every AI output.
  - Retention settings.
- **Test:** each tool refuses side effects without approval; another client's data never reaches the prompt; every catalog workflow runs end to end on demo data from chat; a self-improvement draft does not run until published.

### CA-14 Feedback system
- Reuse `/v1/feedback`: users and judges, screenshot, guided first-run tour, admin list, CSV.
- Changes:
  - Re-word the categories and tour for the CA screens.
  - Attach the current screen and case ID (no client data in the text unless the user types it).
  - The admin key comes from the environment.
- **Test:** submit, list mine, admin list/patch/CSV, a judge's entry kept separate, rate limit.

### CA-15 Reports, audit and administration (spec modules 10–12)
- Reports: workload per person, turnaround, overdue, open by state, approvals waiting, submissions.
- Audit view and export (read-only) for all §audit events, including access to sensitive records.
- Admin screens: members and roles, approval/submission permissions, templates, integrations, firm settings, retention.
- **Test:** report numbers on seeded data; audit export complete; permission changes are audited.

## 4. Frontend steps (`Docs/CA_FRONTEND_REPLACEMENT_PLAN.md`), built alongside the backend steps
| Step | Screens | Needs backend |
|---|---|---|
| F-0 Shell | Website and sign-in from the mockups, role-aware sidebar (Notice & Response above Overview), top bar with search, "+ New notice" and notifications | CA-0 |
| F-1 Overview and Notices | Dashboard (attention, deadlines, pending documents/review/approval/submission, activity, Helm AI prompt) and the notices list with filters | CA-0, CA-3 |
| F-2 Intake | Upload or paste, extraction verification with editable fields and flags | CA-1, CA-2 |
| F-3 Case workspace | Tabs: Summary, Notice, Issues, Documents, Reconciliation, Research, Response, Review, Submission, Activity | CA-3 to CA-11 |
| F-4 Client portal | Plain explanation, requests, guided upload, progress, ask the CA | CA-5 |
| F-5 Review and approvals | Three-column review, Approval center, Submission center | CA-9, CA-10 |
| F-6 Helm AI, Workflows, Calendar, Reports, Admin, Feedback | Chat drawer, Workflows catalog, Compliance calendar, Reports, Activity & Audit, Settings, Feedback | CA-12 to CA-15 |

**Stack choice is open.** The plan asks for TanStack, Tailwind and shadcn. The lighter option keeps the current React and Vite setup and applies the mockups. Recommendation: keep the current setup for the MVP.

## 5. MVP cut (spec "Phase 1") — build first
- Backend: CA-0 → CA-1 → CA-3 → CA-4 → CA-5 → CA-8 → CA-9 → CA-10 → CA-11 → CA-12 (core rules only) → CA-13 (tools, catalog, chat) → CA-14.
- Frontend: F-0, F-1, F-2, F-3, F-4, F-5, plus Helm AI and Workflows from F-6.
- After the MVP: CA-2 (full intelligence), CA-6 (advanced reconciliation), CA-7 (research), CA-15 (reports and admin).

## 6. Open questions for the user
1. Data model: dedicated `ca_*` tables (proposed) or task metadata only?
2. Frontend stack: keep the current React/Vite setup (recommended) or move to TanStack, Tailwind and shadcn?
3. Branding: the dashboard mockup's title says "Helm Legal"; the spec says HelmUI / Helm. Which one?
4. Should proven code from the old Domain-Plan-03 branch (notice extraction, rule checks, the 19-item pack, NR workflows) be used as a starting point, or should everything be written fresh on this branch?
