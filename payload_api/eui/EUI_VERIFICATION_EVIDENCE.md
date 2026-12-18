# EUI Browser Verification Evidence

Date: 2026-12-17
Environment: local web Vite dev `http://localhost:5173`, local API `http://127.0.0.1:8787` (dist, NODE_ENV=development, ALLOW_DEV_SESSION=true), Postgres/desktop/browser-worker docker services running.

## Automated/Browser Checks
- **PASS** EUI-P1 landing: Landing renders HelmUI Education; CTA goes to /login; no visible "real estate" text and no `/v1/re/leads` ref in page body. Evidence: `P1_01_landing_desktop.png, 01_landing_desktop.png, P1_02_cta_to_login.png`
- **PASS** EUI-P2 login pages: /login, /login/teacher, /login/student render correct education role copy; Google sign-in CTA present; email/password fields present but password disabled (Google OAuth only); no fake password auth. Evidence: `P2_01_login_generic.png, P2_02_login_teacher.png, 03_login_teacher.png, P2_03_login_student.png, 04_login_student.png`
- **PASS** EUI-P2 Google OAuth start: Clicking Continue with Google navigated to real Google accounts OAuth URL with configured client_id and redirect_uri. Evidence: `P2_04_google_oauth_redirect.png, 05_google_oauth_redirect.png`
- **PASS (safe failure path)** EUI-P2 callback invalid-state handling: Direct callback `/v1/auth/google/callback?code=fake&state=bad` redirects safely to `http://localhost:5173/login?auth_error=invalid_oauth_state` (no JSON/crash). Evidence: `P2_05_oauth_callback_invalid_state.png`
- **PASS** EUI-P3 role selection/persistence: No-role dev session (role=null) showed role-select UI; Confirm Teacher workspace persisted role and routed to teacher workspace; `/v1/me` returned role=teacher. Evidence: `P3_01_role_select.png, 06_role_select.png, FINAL_P3_role_select.png, P3_02_teacher_selected.png, 07_after_role_confirm_teacher.png, FINAL_P3_teacher_confirmed.png`
- **PASS** EUI-P3 role locked: `POST /v1/me/role` student after teacher selection returned 409 `role_locked`. Evidence: `API smoke / Playwright eval`
- **PASS** EUI-P3 wrong-workspace redirect: Teacher-role session visiting `/student/overview` redirected to teacher workspace. Evidence: `P3_03_wrong_workspace_redirect.png, 08_wrong_workspace_redirect.png, FINAL_P3_wrong_workspace_redirect.png`
- **PASS** EUI-P4 teacher workspace nav + shared modules: Teacher overview/planning/classroom/students/assignments/assessments/resources/messages/schedule/insights loaded; shared chat/activity/workflows/apps/computer/browser/files/memory/overview routes rendered. Evidence: `P4_01_teacher_overview.png..P4_18_teacher_memory.png, 10-19 teacher screenshots`
- **PASS** EUI-P5 student workspace nav + shared modules: Student dev session role=student routed to /student/overview; assignments/calendar/goals/subjects/notes/learning/messages/progress/files/chat/activity/workflows/apps/computer/browser/memory routes rendered. Wrong workspace /teacher/overview redirected to /student. Evidence: `20_student_overview.png, 21_student_chat_shared.png, 22_student_wrong_workspace_redirect.png, P5_* screenshots`
- **PASS** EUI-P6 session restore/logout/guard: Session restore after reload/deep link kept workspace. Logout cleared session (`/v1/me` 401), redirected to login, and protected route after logout redirected to login (no auto-dev-session redirect loop). Evidence: `P6_01_session_restore.png, P6_02_restore_files.png, 09_session_restore.png, FINAL2_P6_after_logout_guard.png`
- **PASS** EUI-P7 responsive: Mobile (390x844) landing/login/teacher workspace/student workspace rendered; horizontal overflow <= 30px in checks. Evidence: `P7_01_mobile_landing.png, P7_02_mobile_login_teacher.png, P7_03_mobile_login_student.png, P7_04_mobile_teacher_overview.png, P7_05_mobile_teacher_chat.png, P7_06_mobile_student_overview.png, 25-29 mobile screenshots`

## Fixes Applied During Verification
- `apps/web/src/styles.css`: removed legacy "Real Estate/real-estate" labels/comments from unused prototype CSS so active rendered HTML/body has no real-estate branding text.
- `apps/api/src/routes/auth.ts`: Google OAuth callback now redirects safely to `/login?auth_error=...` on invalid/expired state or callback failure (no raw error page).
- `apps/web/src/store.tsx`: logout sets `sessionStorage.helm_logged_out=1`; bootstrap skips forced dev-session auto-login after logout (prevents protected-route redirect loop/regression while preserving D4 dev-session).

## Flow Correction (2026-12-17, user-reported)
- Corrected role flow to be separated:
  - Landing -> Teacher: `/login/teacher` only (teacher copy/actions), then teacher workspace.
  - Landing -> Student: `/login/student` only (student copy/actions), then student workspace.
  - Generic `/login` is a chooser (Teacher sign in / Student sign in), not a mixed teacher+student Google form.
- Removed role tabs from dedicated teacher/student login pages to prevent cross-role mixing.
- Browser evidence: `FLOW_FIX_01_teacher_login.png`, `FLOW_FIX_03_student_login.png`, `FLOW_FIX_05_login_chooser.png`, `FLOW_FIX_02_teacher_workspace.png`, `FLOW_FIX_04_student_workspace.png`.

## External Step Requiring User
- Real Google OAuth callback completion with a real Google account authorized for the configured OAuth client (`773936325688-...apps.googleusercontent.com`, redirect `http://localhost:8787/v1/auth/google/callback`) cannot be completed without user credentials/consent. Automated evidence confirms OAuth start redirects to real Google consent URL and callback invalid-state path is safe.
## Visual source-of-truth rebuild (Dec 18 2026)

- Rebuilt teacher/student workspaces as React design components from HTML sources:
  - `apps/web/src/education/teacher/TeacherDesign.tsx` + `teacher-design.css` (scoped from `Docs/educaton/HelmUI_Education_Teachers_Design.html`)
  - `apps/web/src/education/student/StudentDesign.tsx` + `student-design.css` (scoped from `Docs/educaton/HelmUI_Education_Students_Design.html`)
  - Wired by `apps/web/src/education/EducationApp.tsx` (teacher/student routes render design components; roles remain separated/fixed).
- Real shared modules preserved inside design UIs:
  - Teacher: `Computer`/`Browser` nav + topbar buttons route to real `ComputerScreen` (shared). `AI Agent Chat` route renders real `ChatScreen` (shared). Assistant panel is labeled design preview (no fake send).
  - Student: `computer`/`browser`/`chat` routes render real shared `ComputerScreen`/`ChatScreen` (and `AgentStatus`) with back-to-overview/sign-out. Assistant panel labeled design preview.
- Fixed CSS scoping collision with global `.sidebar/.main/.nav/.btn` styles (used `html body .teacher-design` / `html body .student-design` scope) and fixed student `@import` placement.
- Visual comparison evidence (Playwright, local dev server): `payload_api/eui/design_compare/ref_teacher_desktop.png`, `app_teacher_desktop_v6.png`, `app_teacher_full_v6.png`, `ref_teacher_mobile.png`; `ref_student_desktop.png`, `app_student_desktop_v5.png`, `app_student_full_v5.png`, `ref_student_mobile.png`, `app_student_mobile_v5.png`. Layout metrics: `metrics_ref_t.json` vs `metrics_app_t_v4.json`, `metrics_ref_s.json` vs `metrics_app_s_v4.json`.
- Mismatches remaining (not fully pixel-identical): teacher content is centered with design max-width (ref left-aligned within same shell), dynamic signed-in name replaces static "Alex"/profile labels (intentional), prototype assistant panels are preview-only (explicitly labeled) instead of fake persistence, and student "AI Computer & Browser" sidebar link scrolls to overview section (real modules available via routes/top controls).
- Checks after rebuild: `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/web build` PASS.
- Still external/not auto-verified: real Google OAuth end-to-end callback completion (requires user Google account/consent).
