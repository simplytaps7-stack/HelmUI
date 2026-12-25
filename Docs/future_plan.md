# Future Plan - CA Tax Notice Frontend + Preserved Backend

## Direction
- Replace frontend completely with CA Tax Notice & Compliance workspace.
- Preserve backend/harness/integrations.
- Use existing backend primitives first: tasks, threads/messages/chat runs, files/OCR, actions/approvals/audit, workflows/playbooks, activity, notifications, calendar, connections, browser/desktop.

## Canonical source
- `Docs/ca-tax/end_to_end.md` (full user-provided CA end-to-end workflow/spec).

## Phase A - Doc/source alignment (active)
- [x] Remove RE docs.
- [x] Create CA replacement/mapping/cleanup plans.
- [x] Add CA spec docs under `Docs/ca-tax/` (`end_to_end.md`, condensed spec, workflow states).
- [x] Urgent notice requirement template (19 items: income/books/bank/POS/cash/GST/26AS-AIS-ITR/NA) documented for case instantiation.
- [ ] Update `implement.md` source set only with explicit user instruction (locked).

## Phase B - Frontend foundation
- New Vite+React+TS strict app shell.
- TanStack Router/Query.
- Tailwind + shadcn/ui + tokens.
- Typed API client + SSE + auth guards.

## Phase C - CA MVP (P0)
- Overview dashboard.
- Notices & Responses list.
- Notice intake + extraction verification.
- Notice Case workspace tabs.
- Documents/evidence vault.
- Helm AI drafting (case-aware).
- Review + mandatory approval gate.
- Submission + acknowledgement record.
- Client portal (guided requests/uploads/progress).
- Notifications/activity/audit.

## Phase D - P1
- Reconciliation workspace.
- Tax intelligence/research workspace.
- Compliance calendar.
- Team/workload.
- Reports/admin.
- Workflow/skills/browser/desktop ops surfaces.

## Phase E - P2/P3
- Assisted/official portal submission integrations (where authorized).
- Advanced analytics/exports.
- Firm policy templates and automation rules.
- Enterprise controls.

## Backend preservation checklist
- No DB migration drops/renames.
- No route contract breaks.
- No weakening of auth/owner-scope/approval/audit/idempotency.
- Harness2, jobs/worker, executors, connectors, OCR, browser/desktop remain intact.
