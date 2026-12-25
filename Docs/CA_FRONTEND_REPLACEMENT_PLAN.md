# CA Tax Notice Frontend Replacement Plan (Backend preserved)

## Scope
- Complete replacement of `apps/web` frontend only.
- Preserve backend completely: `apps/api`, `apps/browser-worker`, `infra`, `kde-computer`, DB schema/migrations, jobs/worker, auth, approvals/audit/idempotency, executors, LLM/harness/skills/workflows, connectors, OCR, browser/desktop, LiveKit, push/telegram.
- No backend contract break. Any backend change must be additive and separately implemented.

## Canonical spec
- `Docs/ca-tax/end_to_end.md` is the full CA product/workflow spec to implement (user-provided, canonical).
- `Docs/ca-tax/CA_PRODUCT_SPEC.md` is the condensed implementation summary.
- `Docs/ca-tax/NOTICE_CASE_WORKFLOW.md` is the state/gate reference.
- `Docs/CA_UI_TO_BACKEND_MAPPING.md` maps UI to existing backend contracts.

- Docs/ca-tax/ADDITIONAL_WORKFLOW_URGENT_NOTICE.md is the urgent notice requirement-pack template (19-item ITR/restaurant scrutiny checklist) to instantiate as case issues/requirements/evidence tasks.

## Current frontend (to remove)
- React 19 + Vite 7 + TS SPA with monolithic context store (`store.tsx`), manual `api.ts`, 85k custom CSS, RE-only shell (`real-estate/*`), legacy mixed screens.
- Mounted product today: Real Estate landing/workspace. RE concepts leak into types/store/cards/catalog.

## Target frontend stack
- Vite 7 + React 19 + TypeScript `strict`.
- TanStack Router (typed routes/guards/deep links) + TanStack Query (server cache/mutations/SSE).
- Tailwind CSS v4 + shadcn/ui (Radix) + Lucide, tokenized professional theme (charcoal sidebar, warm ivory workspace, muted bronze/olive, restrained status colors).
- React Hook Form + Zod (aligned to backend Zod).
- Rich editor (Tiptap) for response drafting, PDF/file preview, markdown renderer.
- Lazy modules: @xyflow/react (workflow graph), livekit-client (voice), browser/desktop panels.
- Tests: Vitest + RTL + Playwright smoke. Build output remains `dist` for Nginx/Tauri/Capacitor.

## Product object model (CA)
- Primary object: **Notice Case**.
- Case aggregates: notice, client/taxpayer, issues/observations, requirements, documents/evidence, reconciliation, research/position, draft versions, reviews, approvals, submission/ack, follow-up, activity/audit.
- UI term -> existing backend primitive:
  - Notice Case = `task` (kind=`notice_case`, metadata holds notice/tax/client/deadline/amount/status fields) + linked `thread` + `files` + `actions` + `workflow runs` + `activity`.
  - Evidence/annexure = `file` + metadata (`caseId`, `issueId`, `evidenceStatus`, `version`, `annexureNo`, `source`).
  - Issues/requirements/reconciliation/position = case task plan/state + structured artifacts/cards in task state/message cards.
  - Draft version = file/artifact + activity event; approved package = frozen file IDs/version + action hash.
  - Approval = existing action approval (hash/expiry/idempotent/audit) + workflow approval step.
  - Submission/ack = action result metadata + acknowledgement file + activity event; never "submitted" without confirmation record.
  - Audit = action_audits + activity_entries + workflow run events + file/job logs.

## Navigation / screens
Sidebar:
- WORKSPACE: Overview, Notices & Responses, Clients, Documents & Evidence
- INTELLIGENCE: Helm AI, Tax Intelligence / Research
- EXECUTION: Workflows, Review & Approvals, Submissions, Compliance Calendar
- MANAGEMENT: Team, Reports, Activity & Audit, Settings / Help
Top bar: case search, + New notice, notifications, profile.

Case workspace tabs: Summary | Notice | Issues | Documents | Reconciliation | Research | Response | Review | Submission | Activity.

P0 MVP screens:
1. Auth/workspace shell (dev/Google), role-aware nav.
2. Overview dashboard (priority attention, deadlines, pending docs/review/approval/submission, recent activity, Helm AI prompt).
3. Notices & Responses list/filter/sort.
4. Notice intake + extraction verification (upload, editable extracted fields, duplicate/missing/uncertain flags).
5. Case workspace (all tabs).
6. Client portal (simple explanation, requests, guided upload, progress, ask CA).
7. Drafting + review + mandatory approval gate.
8. Submission tracking + acknowledgement record.
9. Notifications/activity/audit.

P1: reconciliation worksheet, tax research workspace, calendar/team/reports/admin, workflows/browser/desktop/skills/connectors ops surfaces.
P2: official portal integration/assisted pack, advanced analytics/exports.

## Frontend implementation phases
1. **Foundation**: delete old `src`; create app shell/theme/tokens/layout; typed API client (`/v1` fetch, cookie/CSRF, ApiError envelope, SSE run stream); TanStack Router/Query providers; auth guard; feature flags.
2. **Domain API layer**: typed DTOs/hooks for me/auth/notifications/tasks/files/activity/actions/chat/threads/calendar/workflows/search/connections; case adapter maps task+file+activity+action into Notice Case model.
3. **Core CA screens**: Overview, Notices list, New Notice intake/verify, Case workspace, Documents, Draft/Review/Approval, Submission, Client portal, Notifications.
4. **Harness surfaces**: Helm AI chat drawer (case/global) with tool/approval/file/browser cards; workflow run timeline; audit timeline; browser/desktop session panel; skill/procedure/workflow admin.
5. **Requirement templates**: apply notice-type templates (incl. urgent 19-item scrutiny pack) to auto-create issue/requirement rows, owners, due dates, evidence slots, reconciliations, and NA-justification fields.
6. **P1 modules**: clients, research, reconciliation, calendar, team, reports, settings/connections.
7. **Cutover**: remove RE assets/routes/copy; update web metadata; verify build/typecheck/smoke; keep backend unchanged.

## File operations (frontend)
- Replace entirely: `apps/web/src/**`, `apps/web/index.html` branding/boot, `apps/web/public/**` branding.
- Remove: `src/real-estate/**`, RE types/store/api DTOs/cards, mock RE data, workflowCatalog RE content.
- Keep build targets: `apps/web/dist` output, Vite proxy/Nginx/Tauri/Capacitor compatibility.

## Acceptance gates
- `pnpm --filter @helm/web typecheck` PASS.
- `pnpm --filter @helm/web build` PASS.
- Smoke against real API: login, create/upload notice, case list/detail, chat SSE, action approve/deny audited+idempotent, file upload/download, workflow run visible, browser session open/control, notification read.
- No RE routes/copy/branding in shipped UI.
- No backend/API contract/harness regression.

## Backend preservation rules
- Do not rename/drop DB tables, migrations, routes, or job kinds used by backend.
- Do not weaken approval/audit/idempotency/auth/owner-scope.
- Keep harness2, tool registry, executors, worker, Composio/OCR/browser/desktop/LiveKit/push/telegram intact.
- RE routes may remain unused by CA UI; deprecation only by separate approved backend task.
