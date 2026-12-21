# Tax Notice Workspace - Planning

## Purpose
Manage tax notices from receipt to defensible response and submission. AI extracts, investigates, reconciles, drafts, and validates; CA reviews/approves before any external submission.

## Primary sources
- Workflow (execution): `Docs/Tax_notice/tax_notice_response_reply.md` (WU-01..WU-16, rules, scenarios).
- UI reference: `Docs/Tax_notice/helm_premium_landing_page.html`, `Docs/Tax_notice/helm_premium_notice_workspace.html`.
- Existing prototype: `apps/web/src/tax/*` (localStorage notice model, rule packs, draft/rebuild/check/approval flow).

## Workspace sections (aligned to UI + workflow)

### Overview / Dashboard
- Notice register (dept/priority/status/search), upcoming deadlines, workspace activity.
- KPIs: total notices, action required, urgent (<=3 days), drafting, pending approval, approved/submitted.

### Notice Register / Intake (WU-01, WU-02)
- Register notice: client, dept (Income Tax/GST), section, title, DIN/reference, period/AY, received date, due date, priority, assigned CA, original document.
- AI extract: notice metadata, authority, questions/allegations, amounts, deadlines, verification flags.
- Human checkpoint: confirm taxpayer identity, authenticity, critical dates.

### Case Workbench (WU-03..WU-12)
- **Overview:** notice summary, deadline, department/section/period/DIN, assigned CA, status.
- **Issues & questions (WU-03):** issue-wise checklist with original ask, required action, status, amount/period/page reference.
- **Documents & evidence (WU-04/WU-05/WU-06):** required-doc list per issue; evidence register (doc, issue, availability Available/Partial/Missing, verification state Verified/Extracted-not-verified/Incomplete/Conflicting/Missing/Not applicable); missing-doc request.
- **Reconciliation (WU-08):** source A/B, amount A/B, difference, matched/unmatched, explanation, supporting docs (ITR/AIS/26AS/books/bank/GST as applicable).
- **Legal rules/research (WU-09):** applicable Act/section/rule/circular/case per issue; verified citations only; unverified refs blocked from “verified”.
- **Response draft (WU-10/WU-11/WU-12):** CA response strategy per issue; AI point-wise draft from verified facts/evidence/legal; annexure index/numbering; no factual-gap assumptions.
- **Review & approval (WU-13/WU-14):** validation report (notice coverage, factual, evidence, legal, submission readiness); CA approve/request revision/request docs/change strategy/reject; material change invalidates approval.
- **Activity timeline:** every extraction, request, verification, draft attempt, approval, submission event.

### Review & Approval
- Queue of notices Pending approval / Needs consultant input.
- CA actions recorded with actor/time/note.
- **Decision loop (WU-14):** Approve -> version accepted and locked -> WU-15. Not approved -> CA gives the task to AI in the case chat -> AI re-verifies (back to evidence/reconciliation/legal) or redrafts -> rule check/rebuild -> new version back to CA with what changed. Repeat until approved; every round versioned (draft, CA task, AI result, checks); after 3 unapproved rounds the case is flagged for manual CA handling.

### Submission & Follow-up (WU-15/WU-16)
- Final pack: approved response + annexures + portal checklist.
- Authorised portal submission (manual/external), acknowledgement/reference/date stored.
- Monitor subsequent communications/hearings/orders; reopen or close case.

## Data model (target, maps to workflow/prototype)
- Notice/Case: id, client, taxpayer identifiers (PAN/GSTIN), dept, act, section, category, title, din/ref, period/AY/FY, received/deadline dates, priority, status, assigned CA/owner, source doc refs.
- Issue: noticeId, question text, page/para ref, amount, period, requested info, expected evidence, finding/response approach/state.
- Evidence: noticeId/issueId, doc ref, type, period, availability, verification state, extracted fields, conflicts, notes.
- Reconciliation: noticeId/issueId, sourceA/B, amountA/B, difference, matched/unmatched, explanation, evidence refs.
- Legal note: noticeId/issueId, authority/citation, provision/rule/circular/case, applicability period, verification status, source link/ref.
- Draft/attempt: noticeId, version, text, checks, failed rules, source (AI/rebuild), instruction, createdBy/at.
- Approval: noticeId, draft version, decision, by, at, comment/exception; invalidated when draft changes.
- CA task (revision round): noticeId, draft version, round no, task text from case chat, kind (re-verify/redraft), by, at, AI result, new version, status.
- Submission: noticeId, portal, submittedAt, acknowledgement/ref, submitted files.
- Timeline/audit: noticeId, event, actor, detail, timestamps, evidence refs.

## Status model
Registered/Intake -> Investigation -> Evidence review -> Drafting -> Pending approval -> Needs consultant input / Approved -> Submitted -> Awaiting department action / Hearing scheduled / Further info requested / Assessment completed / Demand raised / Relief granted / Appeal required / Closed/Reopened.

## Execution rules (must hold)
- No factual-gap assumptions in drafts.
- Missing/unreadable/incorrect-client/deadline-uncertain/conflicting evidence/financial mismatch => pause/escalate per WU rules.
- Unverified legal citations never presented as verified.
- Every cited annexure must exist and be traceable.
- CA approval required before submission; material change after approval requires fresh approval.
- Submission unconfirmed => do not mark submitted.
- Every step has evidence (IDs, timestamps, actor, source refs).

## Phased implementation
| Phase | Work units | Outcome |
|---|---|---|
| P0 Prep | docs + mapping | Repo/docs ready; WU plan is source of truth; prototype mapped |
| P1 Intake | WU-01..WU-03 | Register/upload notice, extract/verify/classify, issue decomposition |
| P2 Evidence | WU-04..WU-06 | Doc requirements, retrieval/matching, verification states |
| P3 Analysis | WU-07..WU-09 | Issue investigation, reconciliation, legal research with verification gate |
| P4 Draft/Validate | WU-10..WU-13 | Strategy, AI draft+annexures, validation loop (first complete vertical slice: 142(1)) |
| P5 Approve/Submit | WU-14..WU-15 | CA approval gate, submission package/acknowledgement |
| P6 Follow-up/Reuse | WU-16 | Subsequent notices/hearings/orders; reuse for GST/other IT notices |
