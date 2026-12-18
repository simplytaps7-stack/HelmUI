# Education UI Replacement — Approved Step (Gate aligned; implementation authorized)

> Status: **APPROVED FOR IMPLEMENTATION** (user authorized 2026-12-17). Docs gate satisfied by this step doc + `Docs/steps.md` EUI section + `Docs/test.md` EUI cases + `Docs/approve.md` EUI physical checks.
> Rules: follow `Docs/implement.md` and `AGENTS.md`. `Docs/Plan_Backend.md` remains read-only. Preserve existing Helm/OneSphere architecture; replace Real Estate domain experience only.

## Final decisions (user-approved)
- **D1=B** Persist `role` (`teacher`|`student`) in DB and expose through `/v1/me`; enforce server-side role authorization for workspace access.
- **D2** Fixed per account. No unrestricted teacher/student switching.
- **D3=A** Remove Real Estate from web UI only. Keep existing RE API routes (`/v1/re/leads`) and DB tables untouched.
- **D4** Preserve real Google OAuth and existing development auth (`/v1/auth/dev-session` gated as before). No fake email/password login.
- **D5=B** Lightweight URL routes: `/` (landing), `/login`, `/login/teacher`, `/login/student`, `/teacher/*`, `/student/*` (+ safe redirects).
- **D6** Reuse existing real Helm modules wherever appropriate. Unsupported Education features are clearly labelled placeholders with no fake persistence.
- **D7** Web runtime replacement only.

## Must-preserve Helm/OneSphere capabilities
Shared Helm AI agent (existing chat), memory/conversation history, activity timeline/execution history, deterministic workflow engine/manual playbooks/autonomous chat-created workflows/recording/approval-rejection, shared OneSphere overview, apps/connectors infrastructure, Computer Workspace, Browser Workspace, existing auth/session/backend functionality. No duplicate systems.

## Auth/role/redirect contract (implementation)
- Google OAuth start/callback unchanged except safe `next` handling; callback lands in SPA route that maps to role workspace.
- `/v1/me` returns `user.role` (nullable for legacy users) and workspace summary; web blocks protected routes until role known.
- Role selection endpoint (owner-scoped, auth required): `POST /v1/me/role` {role} sets role only when currently null; once set role is immutable (409/clear error) except no DB-admin bypass added.
- Legacy user with null role: after auth redirect to `/login?next=...&selectRole=1` to choose role once; then route to role workspace. This preserves access (no lockout).
- Teacher workspace routes require role=teacher server-side (`GET /v1/me` role gate in UI + server auth remains owner-scoped; API endpoints remain same owner-scope). Student requires role=student. Wrong-role URL redirects to own workspace.
- Logout uses existing endpoint, clears session cookie/state, returns to landing/login.
- Dev session: keeps existing gate; new dev-session requests may include selected role for first-time local bootstrap; never enabled in production.

## Complete file map
Web: `apps/web/src/App.tsx` (replace RE shell with route-aware education app), `apps/web/src/store.tsx` (role state/bootstrap/logout/redirect), `apps/web/src/types.ts` (role + education sections), `apps/web/src/api.ts` (Me payload role), `apps/web/src/Chat.tsx` (education prompts), `apps/web/src/Root.tsx` (path routing), `apps/web/src/main.tsx`/`styles.css`/`index.html` (branding/styles), `apps/web/src/mockData.ts` (copy), new `apps/web/src/education/*` (Landing, Login, TeacherWorkspace, StudentWorkspace, shared UI/styles).
API: `apps/api/src/routes/me.ts` (role read/set endpoint), `apps/api/src/routes/auth.ts` (dev-session role for first bootstrap only), `apps/api/src/routes/shell.ts`/`db/schema.ts` (role field), migration `apps/api/src/db/migrations/0026_user_role.sql` + drizzle journal/meta update.
Docs: `Docs/steps.md`, `Docs/test.md`, `Docs/approve.md`, `Docs/implement.md` status note, this file.

## RE removal/remap
Remove RE section IDs/nav/screens/labels/prompts/CSS/lead UI calls from web. Keep `apps/api/src/routes/re-leads.ts`, mount in `apps/api/src/app.ts`, and `re_leads` schema/table untouched (D3=A). No `/v1/re/leads` requests from Education UI.

## Unsupported Education features (D6, no fake persistence)
Teacher: My Classes/Students/Attendance/Exams/Student Progress/Assignments authoring/gradebook/timetable editor shown as clearly labeled demo/placeholder panels unless mapped to existing real modules (Calendar->existing calendar, Communication->existing mail, Resources->existing files/library, AI Teaching Assistant->existing chat, Computer/Browser->existing workspaces, Workflows/Overview/Apps/Memory/Activity->existing real modules).
Student: Study Planning/Exam Prep/Scholarships/Admissions/Application tracker/Progress analytics as labeled placeholder/demo panels unless mapped to existing real tasks/goals/files/calendar/mail/chat modules. No new persistence.

## Acceptance criteria
- Landing/login/teacher-login/student-login routes render education UI (no RE branding).
- Google OAuth, dev-session (allowed env), logout, safe redirects, existing sessions all work.
- Role persisted server-side; role fixed after selection; wrong workspace route redirects to correct workspace.
- Teacher and Student workspaces both complete/navigable; shared Helm modules work (chat/memory/activity/workflows/approvals/overview/apps/connectors/computer/browser).
- No RE UI; no `/v1/re/leads` web calls; no broken sign-in/redirect loops.
- Typecheck/build/tests/browser verification evidence recorded.

## Risks handled
Role lockout avoided by one-time role selection for legacy null-role users. No fake email/password auth. No schema drop of RE data. Reuse existing owner-scope/session/CSRF/rate-limit behavior.
