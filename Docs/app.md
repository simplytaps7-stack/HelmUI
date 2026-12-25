# Helm CA Tax Notice Product (active frontend direction)

> Backend is preserved. This file defines the CA frontend replacement target and how it maps to existing Helm backend capabilities.

## Product
Helm is a Tax Notice Intelligence, Compliance and Response Management workspace for CAs, tax teams, and business clients.
Primary object: **Notice Case**.
Core flow: Notice received -> Understand -> Organize -> Collect -> Verify -> Draft -> Review -> Approve -> Submit -> Monitor -> Close.

## Non-negotiables
- Human approval required before final response submission.
- AI output is assistive; uncertain extraction/legal interpretation must be flagged.
- No "submitted" state without acknowledgement/reference evidence.
- Preserve existing backend: auth, DB, jobs, harness/skills/workflows, approvals/audit/idempotency, connectors, OCR, browser/desktop.
- No backend contract break; additive only.

## Frontend modules (replace RE UI)
- Workspace: Overview, Notices & Responses, Clients, Documents & Evidence.
- Intelligence: Helm AI, Tax Intelligence / Research.
- Execution: Workflows, Review & Approvals, Submissions, Compliance Calendar.
- Management: Team, Reports, Activity & Audit, Settings/Help.
- Case tabs: Summary, Notice, Issues, Documents, Reconciliation, Research, Response, Review, Submission, Activity.

## Backend mapping (existing)
- Case = task (`kind=notice_case`) + metadata.
- Case chat/drafting = thread + `/v1/chat/runs` SSE + cards/tool traces.
- Evidence = files + metadata/version/issue links + OCR/document jobs.
- Approval gate = `/v1/actions` approve/deny/audit/hash/expiry/idempotency + workflow approvals.
- Submission = action result metadata + acknowledgement file + activity event.
- Audit = action audits + activity entries + workflow run events + file/job logs.
- Ops surfaces reused: playbooks/workflow-runs, skills/procedure-skills, browser/computer sessions, connections/mail/calendar, notifications, search.

## Implementation plan
See:
- `Docs/CA_FRONTEND_REPLACEMENT_PLAN.md`
- `Docs/CA_UI_TO_BACKEND_MAPPING.md`
- `Docs/CA_DOC_CLEANUP_PLAN.md`
- `Docs/ca-tax/end_to_end.md` (canonical full CA spec)
- `Docs/ca-tax/CA_PRODUCT_SPEC.md` (condensed spec)
- `Docs/ca-tax/NOTICE_CASE_WORKFLOW.md` (states/gates)
- `Docs/ca-tax/ADDITIONAL_WORKFLOW_URGENT_NOTICE.md` (urgent 19-item scrutiny/ITR notice requirement pack; instantiate as case issues/requirements/evidence).
