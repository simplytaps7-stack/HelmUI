# Helm Backend Test Plan

> **Purpose:** Manual and automated verification checklist for backend implementation steps.  
> **Rule:** Mark items ✅ only when executed and verified with evidence (command, response, log, or screenshot reference). Record failures with issue notes.

## How to use

- Run tests after each implementation slice; do not mark complete based on code intent alone.
- Capture evidence in `book-apr.md` for API-level checks and summarize status in `implement.md`.
- Physical/manual UI sign-off is tracked in `appprove.md`.
- Use local dev environment unless a test explicitly requires cloud/staging.
- For destructive or external side-effect tests, use mocks/sandbox accounts first.

## Immediate testing workflow (after implementation)

> **Boundary:** `steps.md` = implementation steps. `test.md` = verification/test execution only. `appprove.md` = physical/manual app verification for the user.

Follow immediately after each implementation slice, before marking anything ✅:

1. **Static checks** - `pnpm --filter @helm/api typecheck`, `build`, and relevant web checks.
2. **Apply DB/migrations and restart API** - confirm `/v1/ready` reports real DB ok.
3. **Happy-path smoke** - test new/changed endpoints with valid auth/session.
4. **Negative/security checks** - 401, owner-scope denial, 400 validation, 404 envelope.
5. **Frontend smoke** - if UI wired, verify backend-backed behavior; record physical checks in `appprove.md`.
6. **Record evidence/status** - update `test.md`, `book-apr.md`, `implement.md`, `appprove.md`.
7. **Regression smoke** - run regression section before declaring step complete.

## Environment / prerequisites

- [x] `pnpm install` completed
- [x] `apps/api/.env` configured (safe local values)
- [x] DB running (Postgres via docker-compose)
- [x] API built/run for smoke
- [x] Auth context available (dev session)

## Step 0 - Backend Installation and Setup

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S0-01 | API liveness | `GET /health` | `200`, `{ok:true,service:"helm-api"}` | ✅ | Verified 2026-11-28 |
| S0-02 | v1 liveness | `GET /v1/health` | `200`, versioned ok response | ✅ | Verified 2026-11-28 |
| S0-03 | Readiness scaffold | `GET /v1/ready` | `200`, dependency statuses reported | ✅ | 2026-11-29: real DB check, `database:ok` |
| S0-04 | Chat config | `GET /api/chat` | `200`, `{configured, model}` | ✅ | Verified without key |
| S0-05 | Chat proxy | `POST /api/chat` with valid key | Stream/response from model; structured errors on failure | [ ] | Needs real `OPENAI_API_KEY` smoke |
| S0-06 | CopilotKit runtime | `ALL /api/copilotkit` | Endpoint responds; 503 when key missing, works with key | [ ] | Needs real key smoke |
| S0-07 | Me scaffold | `GET /v1/me` | `200`, dev user/preferences shape | ✅ | 2026-11-29: DB-backed session payload |
| S0-08 | Preferences scaffold | `PATCH /v1/me/preferences` | `200`, validated theme update | ✅ | 2026-11-29: persisted to DB |
| S0-09 | 404 envelope | `GET /v1/does-not-exist` | `404`, standard error envelope, `x-request-id` | ✅ | Rechecked 2026-11-29 |
| S0-10 | Request ID | Any request | Response includes `x-request-id`; logs correlate | ✅ | 2026-11-29: error responses include `x-request-id` |
| S0-11 | Typecheck/build | `pnpm --filter @helm/api typecheck && pnpm --filter @helm/api build` | Both pass | ✅ | Reverified 2026-11-29 |

## Step 1 - App Shell / Navigation / Identity

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S1-01 | DB-backed auth/session | Authenticated request to `/v1/me` | Real user from DB/session; unauthorized returns 401 envelope | ✅ | 2026-11-29 dev session + 401 unauthenticated |
| S1-02 | Get me/profile | `GET /v1/me` | User profile, preferences, identity summary as designed | ✅ | 2026-11-29 payload verified |
| S1-03 | Patch preferences | `PATCH /v1/me/preferences` | Persists theme/preferences; cross-session readback | ✅ | 2026-11-29 theme `ocean` persisted |
| S1-04 | Agent identity get | `GET /v1/agent/identity` | Persisted identity fields returned | ✅ | 2026-11-29 verified |
| S1-05 | Agent identity patch | `PATCH /v1/agent/identity` | Persists name/tone/avatar/showChatUpdates | ✅ | 2026-11-29 persisted |
| S1-06 | Workspace summary | `GET /v1/workspace/summary` | Counts/badges/active task derived correctly | ✅ | 2026-11-29 verified |
| S1-07 | List threads | `GET /v1/threads` | User-scoped threads, pagination/order | ✅ | 2026-11-29 verified |
| S1-08 | Create thread | `POST /v1/threads` | Creates thread, returns ID/model | ✅ | 2026-11-29 verified |
| S1-09 | Rename thread | `PATCH /v1/threads/:id` | Updates title/name; owner-scoped | ✅ | 2026-11-29 verified |
| S1-10 | Archive thread | `POST /v1/threads/:id/archive` | Archived state persisted/excluded appropriately | ✅ | 2026-11-29 verified; main guarded |
| S1-11 | List notifications | `GET /v1/notifications` | User-scoped notifications, deep link fields | ✅ | 2026-11-29 verified |
| S1-12 | Read notification | `PATCH /v1/notifications/:id/read` | Marks read; idempotent | ✅ | 2026-11-29 verified |
| S1-13 | Read all notifications | `POST /v1/notifications/read-all` | Marks all unread as read | ✅ | 2026-11-29 verified |
| S1-14 | Frontend shell wiring | UI smoke | `store.tsx` loads shell data from backend; no localStorage source-of-truth for migrated fields | ✅ | 2026-11-29: user physically verified/sign-off in `appprove.md` P1-P7 |
| S1-15 | Logout/session invalidation | `POST /v1/auth/logout` | Session removed; subsequent auth request 401 | ✅ | 2026-11-29 verified |
| S1-16 | Cross-user owner scope | Second user cannot read other user's notification/thread data | 404/not found, no data leak | ✅ | 2026-11-29 seeded second user; read other notification returned 404 |


## Step 2 - Chat / AI

> **Advance test plan (filled 2026-11-29):** Tests below are the Step 2 verification targets to execute before Step 2 sign-off. Status/evidence updated as executed.

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S2-01 | Persist thread messages | POST/GET /v1/threads/:id/messages via payload_api/step2/test_step2.py | Owner-scoped messages/cards/tool traces persisted and reloadable | ✅ | 2026-11-29: payload smoke PASS; frontend loads persisted messages; user physical sign-off PASS. |
| S2-02 | Chat streaming | POST /v1/chat/runs with Accept: text/event-stream smoke script | SSE emits ordered run/message events | ✅ | 2026-11-29: SSE smoke PASS; observed 
un.started,message.delta,message.completed,run.completed; cancel path observed 
un.cancelled. Frontend streamChatRun wired. Browser/manual sign-off pending. |
| S2-03 | Cancel run | Start in-flight SSE run then POST /v1/chat/:runId/cancel | Server-side run cancelled; terminal event/status persisted | ✅ | 2026-11-29: in-flight smoke PASS. Run 
un_880f1b5ae01248f98a1f returned status:cancelled, stream ended 
un.cancelled, assistant partial text persisted. |
| S2-04 | Card hydration contracts | GET /v1/tasks/:id (and same contract for browsers/files/artifacts/actions) | Explicit 501 
ot_implemented until domain services exist | [~] | 2026-11-29: /v1/tasks/:id payload smoke returned 501 contract. Other endpoints same stub pattern; real hydration deferred Steps 3/9/10. |
| S2-05 | Choice selection | POST /v1/chat/messages/:id/choices | Selection persisted; message card selectedId updated; owner-scoped | ✅ | 2026-11-29: payload smoke PASS; frontend chooseOption wired; user physical sign-off PASS. |
| S2-06 | Attachments upload stub | POST /v1/files/upload + frontend attach flow | Metadata upload recorded; permission/size/type policy enforced as implemented | ✅ | 2026-11-29: metadata stub payload PASS; frontend wired; user physical sign-off PASS. Binary/object storage + thread attach deferred Step 10. |
| S2-07 | Computer session endpoints | GET/POST /v1/computer/session, POST /v1/computer/actions | Owner-scoped session create/get/action stub with explicit deferred runtime | ✅ | 2026-11-29: payload smoke PASS; user physical sign-off PASS. Real computer runtime/UI deferred Step 9. |
| S2-08 | API/web static checks | pnpm --filter @helm/api typecheck/build, pnpm --filter @helm/web typecheck | All pass | ✅ | 2026-11-29: API typecheck/build PASS; web typecheck PASS. |
| S2-09 | Step 2 payload smoke script | python payload_api/step2/test_step2.py --base-url http://localhost:8787 | All implemented checks pass | ✅ | 2026-11-29: 10/10 PASS. |

## Step 3 - Activity / Tasks / Approvals

> **Advance test plan (filled 2026-11-29):** Step 3 verification targets. Execute and record evidence before Step 3 sign-off.

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S3-01 | DB migration/schema | `pnpm --filter @helm/api exec drizzle-kit migrate` / migration apply; inspect tables | `actions`, `action_audits`, `activity_entries`, `tasks`, `task_events` created with indexes/FKs; additive only | ✅ | 2026-11-29: `drizzle-kit migrate` applied `0002_step3_activity_tasks_actions.sql` successfully; additive tables/indexes/FKs per migration. |
| S3-02 | Action create/list | `POST /v1/actions` (or create helper path) + `GET /v1/actions?status=awaiting_review` | Owner-scoped action proposal persisted with hash/expiry/status | ✅ | 2026-11-29: `payload_api/step3/test_step3.py` PASS create action 201, list awaiting 200 count>=1. |
| S3-03 | Action approve idempotent | `POST /v1/actions/:id/approve` twice (same idempotency key) | Same outcome; no duplicate side effect/audit corruption; hash/expiry enforced | ✅ | 2026-11-29: payload smoke PASS; second approve returned 200 `idempotent:true`, same `outcome_unknown` deferred result. |
| S3-04 | Action deny idempotent | `POST /v1/actions/:id/deny` twice | Idempotent denied state; audited | ✅ | 2026-11-29: payload smoke `deny action idempotent` PASS (d1=200 d2=200 idempotent). |
| S3-05 | Action audit trail | `GET /v1/actions/:id/audit` | Ordered audit events include create/approve-or-deny with idempotency/hash details | ✅ | 2026-11-29: payload smoke PASS GET audit 200. |
| S3-06 | Action expiry/hash guard | Approve expired or hash-mismatched action | 409/410-style domain error; no execution; audited rejection | ✅ | 2026-11-29: expiry guard PASS (past expiresAt rejected 400). Hash mismatch PASS via controlled DB tamper fixture (`docker exec helmui-postgres-1 psql ... UPDATE actions SET hash='tampered...'`) -> approve 409 `action_hash_mismatch`. |
| S3-07 | Task create | `POST /v1/tasks` | Task row + initial plan/events created; owner-scoped DTO returned | ✅ | 2026-11-29: payload smoke PASS create task 201 running status with plan/events. |
| S3-08 | Task detail/events replay | `GET /v1/tasks/:id`, `GET /v1/tasks/:id/events` | Detail and ordered event replay match persisted state | ✅ | 2026-11-29: payload smoke PASS get task 200, events 200. |
| S3-09 | Task input | `POST /v1/tasks/:id/input` | Input persisted, event appended, status transition valid | ✅ | 2026-11-29: payload smoke PASS 200 after task lifecycle adjusted to running on create. |
| S3-10 | Task cancel idempotent | `POST /v1/tasks/:id/cancel` twice | Cancelled/terminal-safe response; idempotent; event recorded appropriately | ✅ | 2026-11-29: payload smoke PASS cancel 200, second 200 `idempotent:true`. |
| S3-11 | Activity feed | `GET /v1/activity` | Owner-scoped action/task/system entries ordered by date; includes deep-link IDs | ✅ | 2026-11-29: payload smoke PASS GET /v1/activity 200. |
| S3-12 | Agent status/summary | `GET /v1/agent/status` or `/v1/events` + `GET /v1/workspace/summary` | Status/counts reflect real task/action state; no fabricated worker claims | ✅ | 2026-11-29: Added `GET /v1/agent/status` (derived from persisted task state, explicit note that SSE/worker runtime not implemented). Payload smoke PASS; `/v1/workspace/summary` PASS. |
| S3-13 | Owner-scope negative | User B reads/approves User A action/task | 404/not found; no data leak | ✅ | 2026-11-29: payload smoke PASS owner scope action GET returned 404 for second dev-session user. |
| S3-14 | Frontend wiring | UI smoke: Activity/Task/Review screens | Backend-backed list/detail/approve/deny/delegate; loading/error states sane | [~] | 2026-11-29: redesign pass implemented; web/api typecheck+build and payload 19/19 PASS. **P3-04/05/06/07 physical UI re-verification deferred by explicit user decision at Step 3 close (2026-11-29); redesign later.** |
| S3-15 | Static checks | `pnpm --filter @helm/api typecheck/build`, `pnpm --filter @helm/web typecheck` | Pass | ✅ | 2026-11-29: API typecheck/build PASS; web typecheck PASS. |
| S3-16 | Step 3 payload smoke | `python payload_api/step3/test_step3.py --base-url http://localhost:8787` | All implemented checks pass | ✅ | 2026-11-29: **19/19 PASS** (includes agent status, deny idempotent, expiry guard, hash-mismatch guard, owner-scope). |

## Step 9 - Browser / Agent Computer (advance targets, 2026-12-03)

> **Completed:** 2026-12-03. User approved Step 9 completion pass before Step 4 and provided physical sign-off. Desktop/computer runtime kept as-is. Legacy Step 2 computer stubs kept deprecated, not removed.

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S9-01 | Browser sessions list/create/detail | `GET/POST /v1/browser/sessions`, `GET /v1/browser/sessions/:id` | Owner-scoped session CRUD baseline works; 404 on other user | ✅ | 2026-12-03: `payload_api/step9/test_step9.py --base-url http://localhost:8788` PASS (create/list/detail/owner-scope). |
| S9-02 | Browser control/navigate/read/screenshot/input | POST navigate/input/control, GET read/screenshot | Actions execute or return explicit worker-unavailable error; no 500 on expected missing worker | ✅ | 2026-12-03: targeted smoke against temp API `:8788` PASS — control take/return, navigate `https://example.org` (200, url reflected), read (200, title "Example Domain", text length 917), screenshot (200, `image/png`, 75786 bytes), input click (200), input wait (200). `payload_api/step9/test_step9.py` extended with these assertions. |
| S9-03 | Browser close/delete contract | `POST /v1/browser/sessions/:id/close`, `DELETE /v1/browser/sessions/:id` | Owner-scoped; close/delete idempotent or clear; session marked closed | ✅ | 2026-12-03: DELETE PASS and second DELETE idempotent/closed PASS. `/close` retained for compatibility (code path present, not individually smoke-asserted). |
| S9-04 | Browser SSE stream | `GET /v1/browser/sessions/:id/stream` Accept:text/event-stream | SSE snapshot/event/heartbeat frames; owner-scope enforced | ✅ | 2026-12-03: smoke received 200 `text/event-stream` with `event:` snapshot frame. |
| S9-05 | Desktop/computer sessions contract | `/v1/computer/sessions*` create/list/get/action/observe/screenshot/control/close/delete/stream | Same contract/owner-scope; KDE-unavailable returns explicit error, not crash | ✅ | 2026-12-03: smoke PASS create/list/detail/owner-scope/take_control/return/stream/observe/action(wait, actor=human)/delete. KDE desktop container running locally. |
| S9-06 | Hydration contract | `GET /v1/browsers/:id` | Real owner-scoped hydration for browser_sessions row | ✅ | 2026-12-03: smoke PASS. |
| S9-07 | Legacy stubs deprecated but intact | `GET/POST /v1/computer/session`, `POST /v1/computer/actions` | Still respond as Step 2-compatible stubs; docs/code marked deprecated | ✅ | 2026-12-03: smoke PASS; `routes/computer.ts` marked deprecated comment. |
| S9-08 | Static checks | `pnpm --filter @helm/api typecheck/build`, `pnpm --filter @helm/web typecheck` | Pass | ✅ | 2026-12-03: API typecheck/build PASS; web typecheck PASS. |
| S9-09 | Step 9 payload smoke | `python payload_api/step9/test_step9.py --base-url http://localhost:8787` | All runnable checks pass; env-dependent checks explicitly reported | ✅ | 2026-12-03: 28/28 PASS, 0 WARN, 0 FAIL against temp API `http://localhost:8788` (8787 already occupied). Extended smoke covers S9-02 navigate/read/screenshot/input. |
| S9-10 | Physical UI sign-off | `approve.md` P9-* | User verifies browser/desktop session UI, control, stream/preview, close/delete behavior | ✅ | User physical sign-off 2026-12-03 (see approve.md Step 9). |
## Regression smoke (run after major slices)

- [x] `/health`, `/v1/health`, `/v1/ready` respond with expected shape
- [x] Auth required endpoints reject unauthorized requests
- [x] Owner scoping prevents cross-user access (Step 1 notification case)
- [x] Error envelope includes `code`, `message`, `retryable`, optional `details`
- [x] `x-request-id` present and logged
- [ ] No secrets/tokens/PII in logs (spot-check only)
- [x] `pnpm --filter @helm/api typecheck` passes
- [x] `pnpm --filter @helm/api build` passes






## ✅ Step 6 - Apps / Connections (Connections-only, Composio) — signed off (2026-12-05)

> **Scope:** Connections only (Gmail + Google Calendar) via Composio connector layer. No raw Composio end-user search. No Memory CRUD. Step 1 Google Sign-In deferred (dev-session risk accepted).

| ID | Test | Result | Evidence / Notes |
|---|---|---|---|
| S6-01 | Connections schema migration | ✅ | `0004_step6_connections.sql` applied (`pnpm --filter @helm/api db:migrate`). |
| S6-02 | Catalog list | ✅ | `payload_api/step6/test_step6.py --base-url http://localhost:8791` PASS (3 items: gmail/calendar/computer). |
| S6-03 | Connections list owner-scoped | ✅ | Smoke list shape PASS; owner-scope negative covered (cross-user delete 404, owner row preserved). |
| S6-04 | Start connect (Composio) | ✅ | Missing-env path returns explicit 503 `composio_not_configured`. Live: Composio auth config IDs/API key verified in same project; link-create returned 201 redirect for Gmail+Google Calendar. |
| S6-05 | Callback finalize | ✅ | Invalid state -> 400 `invalid_state`. Live connect completed by user; running API showed `google-gmail status=connected externalAccountId present`, `google-calendar status=connected externalAccountId present`. |
| S6-06 | Disconnect | ✅ | Missing id 404; owner disconnect 200 then repeat 200 (idempotent). |
| S6-07 | Owner-scope negative | ✅ | Two dev sessions: user B delete user A connection -> 404; user A still sees own row. |
| S6-08 | Frontend Apps UI | ✅ | Apps catalog/search/connect/disconnect wired; user confirmed Composio connected in Apps. |
| S6-09 | Static checks | ✅ | `pnpm --filter @helm/api typecheck/build` PASS; `pnpm --filter @helm/web typecheck` PASS. |
| S6-10 | Step 6 payload smoke | ✅ | `python payload_api/step6/test_step6.py --base-url http://localhost:8791` => 7 PASS, 0 FAIL, 0 SKIP. |

## ✅ Step 7 - Mail (minimal Composio Gmail) — signed off (2026-12-05)

| ID | Test | Result | Evidence / Notes |
|---|---|---|---|
| S7-01 | Mail schema migration | ✅ | `0006_step7_8_mail_calendar.sql` applied (`mail_drafts`, `mail_messages`). |
| S7-02 | Mail list/detail/patch | ✅ | Smoke PASS: `GET /v1/mail` list shape 200. |
| S7-03 | Draft create/patch | ✅ | Smoke PASS: create draft 200/201 + patch 200. |
| S7-04 | Direct send blocked | ✅ | `POST /v1/mail/send` => 409 `approval_required`. |
| S7-05 | Sync (Composio) | ✅ | Smoke: explicit not-configured path handled. Live (connected Gmail): `POST /v1/mail/sync` => 200 `ok=true count=20`. |
| S7-06 | Step 7 smoke | ✅ | `python payload_api/step7/test_step7.py --base-url http://localhost:8793` => 6 PASS, 0 FAIL, 0 SKIP. |
| S7-07 | Approval boundary | ✅ | Executor wired for approved `email.send` via Composio; direct send blocked. |

## ✅ Step 8 - Calendar (minimal Composio Google Calendar) — signed off (2026-12-05)

| ID | Test | Result | Evidence / Notes |
|---|---|---|---|
| S8-01 | Calendar schema migration | ✅ | `0006_step7_8_mail_calendar.sql` applied (`calendar_events_cache`). |
| S8-02 | Events list | ✅ | Smoke PASS: `GET /v1/calendar/events` 200 list shape. |
| S8-03 | Direct create blocked | ✅ | `POST /v1/calendar/events` => 409 `approval_required`. |
| S8-04 | Sync (Composio) | ✅ | Smoke: explicit not-configured path handled. Live (connected Google Calendar): `POST /v1/calendar/sync` => 200 `ok=true count=0` (successful call; no events returned). |
| S8-05 | Step 8 smoke | ✅ | `python payload_api/step8/test_step8.py --base-url http://localhost:8793` => 4 PASS, 0 FAIL, 0 SKIP. |
| S8-06 | Approval boundary | ✅ | Executor wired for approved `calendar.create|update|delete` via Composio; direct mutation blocked. |

**Implementation note (2026-12-05):** fixed Step 7/8 Composio execution to v3 `/tools/execute/{tool}` with `user_id` + `connected_account_id` (old `/actions/.../execute` path returned 404). API typecheck/build PASS.


## ✅ Step 5 — Goals (local-first) — signed off (2026-12-06)

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S5-01 | Create/list goals | `POST/GET /v1/goals` | Owner-scoped goal persisted with milestones | ✅ | 2026-12-06: `payload_api/step5/test_step5.py --base-url http://localhost:8787` 11/11 PASS. |
| S5-02 | Toggle milestone | `PATCH /v1/goals/:id/milestones/:milestoneId` | Done toggles; completedAt set/cleared | ✅ | 2026-12-06: smoke PASS. |
| S5-03 | Status transitions | `PATCH /v1/goals/:id` | active/paused/completed validated | ✅ | 2026-12-06: smoke PASS (pause/complete; bad status 400). |
| S5-04 | Owner-scope/validation | negatives | cross-user 404; missing 404; invalid status 400 | ✅ | 2026-12-06: smoke PASS. |
| S5-05 | Static checks | typecheck | Pass | ✅ | 2026-12-06: web typecheck PASS; API `tsc --noEmit` PASS. |
| S5-06 | Physical UI sign-off | `approve.md` P5-* | User verifies Goals create/toggle/status in UI | ✅ | 2026-12-06: user sign-off (chat). |

## ✅ Step 4 — Ideas (local-first) — signed off (2026-12-06)

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S4-01 | Ideas refresh/list | `POST /v1/ideas/refresh`, `GET /v1/ideas` | Owner-scoped ideas generated/listed | ✅ | 2026-12-06: `python payload_api/step4/test_step4.py --base-url http://localhost:8787` 11/11 PASS. |
| S4-02 | Accept idea | `POST /v1/ideas/:id/accept` | Idea accepted; task created/linked | ✅ | 2026-12-06: smoke PASS (201, status=accepted, taskId linked). |
| S4-03 | Dismiss idea | `POST /v1/ideas/:id/dismiss` | Dismissed with reason | ✅ | 2026-12-06: smoke PASS. |
| S4-04 | Summary/owner-scope/validation | summary + negatives | `newIdeas` real; cross-user 404; missing 404; bad filter 400 | ✅ | 2026-12-06: smoke PASS. |
| S4-05 | Static checks | typecheck | Pass | ✅ | 2026-12-06: web typecheck PASS; API `tsc --noEmit` PASS. |
| S4-06 | Physical UI sign-off | `approve.md` P4-* | User verifies Ideas refresh/accept/dismiss in UI | ✅ | 2026-12-06: user sign-off (chat: "ok sign off move to next i will verify and customize it later if passed the smoke test"). |

## ✅ Step 10 - Files / Documents — signed off (2026-12-06)

> **Signed off:** User confirmed "10 sign up and finish it" (2026-12-06). Local-first slice (filesystem + metadata folders); no S3/signed URLs.

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S10-01 | Files schema/storage migration | apply migration / DB check | `files` table exists with owner/indexes; local storage path safe | ✅ | 2026-12-06: `pnpm --filter @helm/api db:migrate` PASS (applied `0007_step10_files` after BOM fix). |
| S10-02 | Upload/list/detail/content/fields | `payload_api/step10/test_step10.py` | Authenticated upload persists bytes+metadata; list/detail/content/fields return owner-scoped data | ✅ | 2026-12-06: PASS (15/15 on :8796, then 17/17 on :8787 after delete/folder extension). |
| S10-03 | Import + fill copy | `payload_api/step10/test_step10.py` | Import creates file record; fill creates new copy, original intact | ✅ | 2026-12-06: PASS (import/fill/fill-copy downloadable). |
| S10-04 | Owner-scope/404/validation negatives | payload smoke | Cross-user file access denied/404; bad payload 400; missing 404 | ✅ | 2026-12-06: PASS (owner-scope 404/404, missing 404, bad payload 400). |
| S10-05 | Hydration/delete/folder contract | `payload_api/step10/test_step10.py` | Real hydration; patch folder; delete then 404 | ✅ | 2026-12-06: PASS (hydration 200, patch folder 200, delete 200 then GET 404). |
| S10-06 | Static checks | `pnpm --filter @helm/api typecheck/build`, `pnpm --filter @helm/web typecheck` | Pass | ✅ | 2026-12-06: `pnpm --filter @helm/web typecheck` PASS; `npx tsc --noEmit` (apps/api) PASS; `pnpm --filter @helm/api build` PASS. |
| S10-07 | Physical UI sign-off | `approve.md` P10-* | User verifies Files list/detail/upload/fill flows | ✅ | 2026-12-06: user chat sign-off "10 sign up and finish it". Live smoke also confirmed on restarted/running :8787 API. |

## Step 11 - Agent Tools / Capability Mapping (MVP, 2026-12-06)

| ID | Test | Result | Evidence |
|---|---|---|---|
| S11-01 | Tool manifests listed | ✅ | GET /v1/agent/tools returns 10 manifests with schema/risk/approval. |
| S11-02 | Read/write tool execution | ✅ | create_goal, list_goals, draft_email, 
emember, open_screen executed; owner-scoped. |
| S11-03 | Side effect gated | ✅ | `propose_event` returned `approval_required` and created Step 3 `calendar.create` action (`awaiting_review`); no direct calendar mutation. |
| S11-04 | Idempotency + receipts | ✅ | same Idempotency-Key replayed same `runId`; `GET /v1/agent/tools/runs/list` returned receipts. |
| S11-05 | Validation/unknown tool | ✅ | unknown tool => 404. |
| S11-06 | Build/migrate | ✅ | API typecheck/build PASS; web typecheck PASS; migration `0010_step11_agent_tool_runs` applied. |

Smoke: `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS.
Chat wiring: Step 11 tool manifests dispatched by `/v1/chat/runs`; deterministic `/tool <name> <json>` and shortcut commands added for real execution without LLM key (API typecheck PASS).
Physical sign-off: ✅ user signed off MVP 2026-12-06 (improvements later).

## Step 12 - Cross-Cutting Hardening (Plan §12) — ✅ signed off 2026-12-07 (2026-12-06)

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S12-01 | Session hardening/dev-session gate | `/v1/me` preserved; dev-session works in controlled dev/test mode; prod gate in code | ✅ | `payload_api/step12/test_step12.py --base-url http://localhost:8799` 12/12 PASS (dev session + /v1/me). Prod block is code-gated (`ALLOW_DEV_SESSION`/NODE_ENV). Google sign-in verified working by user (2026-12-06). |
| S12-02 | CSRF/rate limits/redaction | Mutating cookie routes CSRF-protected; limits configured; secrets redacted | ✅ | Smoke: cross-site Origin => 403 `csrf_blocked`; same-origin => 200. Rate-limit middleware wired for auth/chat/connections/actions/agent-tools. Logger redaction expanded. |
| S12-03 | Durable jobs/outbox | Jobs table/API + approved action execution records job + worker dispatch/retry | ✅ | Migration `0011_step12_jobs` applied; `/v1/jobs` list/get/enqueue/run-once owner-scoped; approved side-effect actions enqueue `action.execute.*` jobs; worker dispatches action/mail/calendar/ideas handlers with retry/backoff. Smoke: enqueue ideas.refresh + worker run-once PASS. |
| S12-04 | Object storage signed URLs/ACL | Upload/download uses storage interface + signed URL/ACL checks | ✅ (local adapter) | `GET /v1/files/:id/signed-url` issues HMAC token URL (5 min); `/v1/files/:id/content` allows owner session or signed token+uid; raw bytes verified. Local FS adapter active; S3 provider adapter/env wiring remains for production credentials. |
| S12-05 | Realtime replay | SSE event IDs/cursor replay/heartbeat verified | ✅ | Chat SSE emits IDs+heartbeat; chat run events persisted (`chat_run_events`, migration `0012_step12_chat_run_events`) and replayed via `Last-Event-ID`/`lastEventId` with DB fallback. Browser/desktop session streams emit IDs and replay recent `browser_session_events` on reconnect. |
| S12-06 | Search/indexing/observability | Search endpoints + structured logs/request IDs/metrics smoke | ✅ (MVP) | `GET /v1/search?q=` owner-scoped keyword search across tasks/messages/files/mail/goals/ideas/activity. Request IDs (`x-request-id`), structured pino logs, secret redaction, rate limits, CSRF, action/tool audit receipts in place. Metrics/tracing external exporter not added (logs/request IDs provide baseline). |

Smoke: `python payload_api/step12/test_step12.py --base-url http://localhost:8799` => 6/6 PASS. Regression: Step 11 smoke 12/12 PASS on same build.


## Step 13 - Workflow Playbook Foundation (post-Step-12 extension) — ✅ signed off 2026-12-07

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S13-01 | Migration/schema | `playbooks` + `playbook_versions` tables exist; owner FKs/indexes | ✅ | `0013_step13_playbooks.sql` applied (`pnpm --filter @helm/api db:migrate` PASS, 2026-12-07); tables present in Postgres (`playbooks`, `playbook_versions`). |
| S13-02 | Playbook CRUD/version APIs | Create/list/get/patch/delete + create/list/get version owner-scoped | ✅ | `python payload_api/step13/test_step13.py --base-url http://localhost:8787` => 10/10 PASS (create/list/get/patch/version/delete). |
| S13-03 | Mixed step kinds validation | Accepts desktop/browser/api/script/file/condition/approval; rejects invalid kind/payload | ✅ | Smoke PASS: mixed `desktop+api` accepted; bad kind rejected 400. |
| S13-04 | Owner-scope/404/400 | Cross-user 404; missing 404; invalid body 400 | ✅ | Smoke PASS: cross-user get/patch/delete 404; missing version/pb 404; bad create/kind 400. |
| S13-05 | Static checks | API/web typecheck/build pass | ✅ | 2026-12-07: `pnpm --filter @helm/web typecheck` PASS; `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS (exit 0); `npx --no-install tsc -p apps/api/tsconfig.json` build PASS (exit 0); smoke rerun `python payload_api/step13/test_step13.py --base-url http://localhost:8787` => 10/10 PASS. |
| S13-06 | Physical UI sign-off | Create mixed playbook (1 desktop + 1 api), save, reload, same data shown | ✅ | 2026-12-07: user confirmed Step 13 physical pass (â€œstep 13 is done sign it upâ€). |

## Step 14 - Run engine + live history (post-Step-12 extension) - ✅ signed off 2026-12-20

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S14-01 | Migration/schema | `workflow_runs` + `workflow_run_events` tables exist; owner FKs/indexes | PASS | `0014_step14_workflow_runs.sql` applied (`pnpm --filter @helm/api db:migrate` PASS, 2026-12-08); tables created. |
| S14-02 | Start/get/list run APIs | Owner-scoped start/list/get; invalid/missing 400/404; cross-user 404 | PASS | `python payload_api/step14/test_step14.py --base-url http://localhost:8787` => 21/21 PASS (start/get/list, missing playbook 404, invalid version 404, cross-user get/list 404). |
| S14-03 | Events SSE replay | `GET /v1/workflow-runs/:id/events` returns event stream; `Last-Event-ID` replays remaining events | PASS | Smoke PASS: SSE stream contained run/step events; reconnect with `Last-Event-ID:1` replayed ids from 2 onward. |
| S14-04 | Success path | Mixed/simple playbook run completes with step states + history persisted | PASS | Smoke PASS: 3-step mixed playbook (api+script+approval) completed after approval; step states persisted. |
| S14-05 | Forced fail + retry | Failing step retries via worker job backoff and final state recorded | PASS | Smoke PASS: failing api-tool step retried (attempt>=2) and ended failed with recorded error. |
| S14-06 | Approval blocked/resume | Approval step creates Step 3 action and blocks run; approve resumes/completes, deny fails/cancels safely | PASS (approve path) | Smoke PASS: approval step created Step 3 action and run moved to `waiting_approval`; approving action resumed run to `succeeded`. Deny path implemented in actions route (code) but not separately smoke-asserted. |
| S14-07 | Idempotency | Same run idempotencyKey returns same run; side-effecting step not duplicated | PASS | Smoke PASS: same idempotencyKey returned same run (`idempotent=true`). Step side-effect key stable (`wfr:<run>:<step>`). |
| S14-08 | Static checks | API/web typecheck/build pass | PASS | 2026-12-08: web typecheck PASS (`npx --no-install tsc -p apps/web/tsconfig.json --noEmit`). API typecheck PASS after fixing `workflow-runs.ts` step-state `error:null` typing (`npx --no-install tsc -p apps/api/tsconfig.json --noEmit`, exit 0). API build PASS (`pnpm --filter @helm/api build`). Migration PASS. 2026-12-11 correction pass: API/web typecheck PASS after Step 14 runner contract/idempotency hardening. |
| S14-15 | Step contract/idempotency hardening (correction) | Step state/event persists input/tool/action/output/status/error/startedAt/finishedAt/idempotencyKey; side-effect calls carry step idempotency key | PASS (code+smoke) | 2026-12-11: `apps/api/src/lib/workflow-runs.ts` step states/events persist contract fields + stable `wfr:<run>:<step>` key; agent-tool/browser/desktop side-effect calls receive key; runner resumes interrupted running step with same key; approval action creation deduped per run+step; waiting_approval recovery reconciles already-decided action. Browser-worker `/sessions/:id/input` dedupes by `Idempotency-Key`. Additive `workflow_step_runs` table (`0019_step14_workflow_step_runs.sql`) stores first-class StepRuns; run start/detail/cancel return `stepRuns`. API/web/browser-worker typecheck PASS; API build PASS; migration applied. Smokes: Step 14 32/32 PASS (`http://localhost:8799`), Step 15 17/17 PASS (`http://localhost:8787`), Step 16 14/14 PASS (`http://localhost:8799`), Step 11 12/12 PASS. Physical UI sign-off intentionally skipped by user instruction. |
| S14-10 | Fast-path cache read (partial) | chat fast path uses cache read/set; DB remains source of truth; invalidation already wired | PASS (static) | 2026-12-08: chat-v1.ts uses cacheGet/cacheSet for playbook list + selected version key (TTL 30s) with DB fallback; npx --no-install tsc -p apps/api/tsconfig.json --noEmit PASS; pnpm --filter @helm/api build PASS. Redis not added. |
| S14-11 | Chat fast-path run status | matched playbook command starts run directly and reports/polls run status in chat | PASS (code+smoke baseline) | 2026-12-08: chat-v1 starts workflow run directly, pushes run/status card+buttons, polls owned run status and emits chat deltas until terminal/60s timeout. API typecheck PASS. Step 14/15/16 smokes PASS after change (21/21, 17/17, 14/14). |
| S14-12 | Deterministic runner action coverage (partial) | common browser/desktop recorded actions execute deterministically; unsupported actions explicit no-fake-replay | PASS (code+smoke baseline) | 2026-12-08: workflow-runs runner supports browser navigate/read/screenshot/input actions and desktop observe/open_url/wait/wait_for/click/type/key/scroll/move/drag/screenshot; unsupported actions return explicit note. API typecheck/build PASS; Step 13/14/15/16 smokes PASS (10/10,21/21,17/17,14/14). |
| S14-13 | Save successful run as playbook | succeeded run can be saved as new draft playbook/version (owner-scoped) | PASS (code+manual API smoke) | 2026-12-08: POST /v1/workflow-runs/:id/save-playbook returns 201 draft playbook/version for succeeded run; 404 owner-scope; 409 for failed/non-succeeded. Web typecheck PASS. Step 14/16 smokes PASS after change. |
| S14-09 | Physical sign-off | Run 3-step mixed playbook, live updates, approval pause then complete, reload shows history | PASS (user-approved) | 2026-12-20: explicit user approval/sign-off in chat. |

## Step 15 - Record demo -> draft playbook (signed off 2026-12-20)

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S15-01 | Migration/schema | `workflow_recordings` exists; owner/session/status indexes | PASS | `0015_step15_workflow_recordings.sql` applied (`pnpm --filter @helm/api db:migrate` PASS, 2026-12-08, after BOM fix). |
| S15-02 | Start/stop recording APIs | Owner-scoped start/stop; desktop starts/stops KDE workflow; invalid/missing/cross-user rejected | PASS (API) | `payload_api/step15/test_step15.py --base-url http://localhost:8787` => 17/17 PASS: start missing session 404, start browser recording 201, stop 200, stop idempotent. Desktop start/stop path returned explicit `502 kde_workflow_start_failed` when KDE not configured/running (handled explicitly). |
| S15-03 | Events/evidence capture | Recording captures session/KDE workflow events with timestamps + evidence refs | PASS (MVP) | Smoke: browser recording captured session/source metadata; draft/evidence arrays persisted (empty event window in smoke). Desktop path uses KDE workflow artifact/event collector when KDE workflow is available (code path present; not live-KDE-verified in this run). |
| S15-04 | Draft generation | Stop -> draft produces ordered playbook steps with evidence; saves NEW draft version/playbook; never auto-publish | PASS | Smoke: draft generated+saved 201 (`v1`, steps>=1), recording linked to draft, draft playbook/version exists, version status `draft`, ordered steps present. Second draft created new version `v2` (no mutation). |
| S15-05 | Owner-scope/validation negatives | cross-user 404; missing 404; invalid mode/body 400; duplicate active recording 409/explicit | PASS | Smoke: owner-scope get/stop 404, missing session 404, bad body 400, duplicate active recording 409 `conflict`. |
| S15-08 | Auto-record junk guard | empty auto-record finalize should not create junk draft playbook | PASS (code+typecheck) | 2026-12-08: auto-record.ts skips draft playbook/version creation when no meaningful events/evidence captured; marks recording stopped with metadata skippedEmptyDraft. API typecheck PASS; Step 15 smoke 17/17 PASS. |
| S15-06 | Static checks | API/web typecheck/build pass | PASS | 2026-12-08: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/api build` PASS; `npx --no-install tsc -p apps/web/tsconfig.json --noEmit` PASS. |
| S15-07 | Physical sign-off | Record simple KDE/browser task, stop, draft appears with evidence, edit/save draft, reload shows saved draft | PASS (user-approved) | 2026-12-20: explicit user approval/sign-off in chat. |
## Step 16 - Visual flow + safe manual improvement (signed off 2026-12-20)

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S16-01 | Graph payload API | Owner-scoped graph for playbook version: nodes by step kind (visual/non-visual), edges by dependsOn/order; backend-only => backend nodes only | PASS | 2026-12-08: `payload_api/step16/test_step16.py --base-url http://localhost:8787` 14/14 PASS (`GET /v1/playbooks/:id/graph?version=` returns nodes/edges/backendOnly; mixed visual+backend). |
| S16-02 | Run-state mapping | Run step states map onto graph nodes by step id/status | PASS (UI/code) | Playbooks UI maps `activeRun.stepStates` onto graph nodes by step id and colors status (queued/running/succeeded/failed/waiting_approval). React Flow editor supports drag/connect/add/remove nodes and "Save graph as new draft" (new draft version, no auto-publish). Node details show action/input, output/error, approval/action IDs, timestamps, and embedded step evidence links/media when available. Web typecheck PASS (2026-12-08). |
| S16-03 | Suggest fix draft version | Failed run creates NEW draft version with reason+proposed edits metadata; does not mutate published version; no permission/approval auto-expansion | PASS | Smoke: failed run -> `POST /v1/workflow-runs/:id/suggest-fix` created draft v2 (no publish), source v1 unchanged, suggestedFix metadata present. |
| S16-04 | Publish immutability/rollback | Publish is explicit; selected version publish only; prior versions remain selectable | PASS (API/UI) | Smoke: `POST /v1/playbooks/:id/versions/:version/publish` explicit publish PASS. UI has version selector + Publish button; versions remain listable/selectable. |
| S16-05 | Owner-scope/validation negatives | cross-user 404; missing 404; invalid 400 | PASS | Smoke: graph owner-scope 404, suggest-fix owner-scope 404, suggest-fix non-failed 409. |
| S16-06 | Static checks | API/web typecheck/build pass | PASS | 2026-12-08: API/web typecheck PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/web build` PASS. |
| S16-07 | Physical sign-off | graph+live node status visible; failed run -> draft fix -> manual publish; previous version selectable | PASS (user-approved) | 2026-12-20: explicit user approval/sign-off in chat. |

- 2026-12-08: Step 14 deterministic/no-fake-replay hardening + auto ad-hoc->draft conversion. workflow-runs: unsupported/under-specified steps now fail explicitly (no fake replay) for unknown kind, missing browser sessionId, missing api tool, script/file/unsupported browser-desktop actions; successful non-chat-fast-path runs with >=2 steps auto-save as NEW draft playbook/version (deduped by source playbook+version, metadata autoSavedFromRun) and emit run.auto_saved_playbook. playbooks list DTO now includes metadata. Step 14 smoke extended (31/31 PASS, includes auto-save heuristic). Regressions: Step 15 17/17, Step 16 14/14 PASS. API/web TS PASS; API build PASS.

## Step 17 - Skills + Helm Safety Sentinel (read-only MVP, post-Step-16 extension) — ✅ signed off 2026-12-20, user-directed sweep (2026-12-09)

> **Gate satisfied:** Step 17 docs were prepared before implementation. P17 physical sign-off pending (deferred by user).

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S17-01 | Static checks | API/web typecheck/build pass (web only if touched) | PASS | 2026-12-09: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS (exit 0); `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/web typecheck` PASS (exit 0). |
| S17-02 | Skill package validation | Valid `SKILL.md` frontmatter+body accepted; malformed YAML/frontmatter rejected | PASS | 2026-12-09: scanner probe + smoke: `safe-ok` approved; `bad-frontmatter` blocked/quarantined (`invalid_frontmatter`). Real bundled `helm-safe-demo/SKILL.md` approved after BOM-safe parse fix. |
| S17-03 | Sentinel blocks dangerous skills | Prompt injection, secret exfil, shell/download/exec, base64/obfuscation, traversal, binary/executable samples blocked/quarantined | PASS | 2026-12-09: scanner probe PASS — injection blocked (`prompt_override`,`reveal_secrets`), exfil/shell blocked (`dangerous_exec`,`sensitive_paths`), obfuscation blocked (`obfuscation`), traversal blocked (`path_traversal`), binary/executable blocked (`disallowed_file_type`). |
| S17-04 | Approved skill exposure only | Only approved bundled/local skills listed/viewable; blocked/warning/quarantined not loadable | PASS | 2026-12-09: smoke PASS — `skills_list` returned only approved `helm-safe-demo`; blocked fixture names not exposed; `skill_view` for blocked name => 404 no content leak. |
| S17-05 | Agent tools | `skills_list` / `skill_view` work owner-scoped + bounded; unknown => 404; non-approved => no content leak | PASS | 2026-12-09: smoke PASS (12 tools incl. `skills_list`,`skill_view`); `skill_view` unknown => 404; invalid name => 400; blocked name => 404 with no leaked malicious content. Auth required (401). |
| S17-06 | No-permission-bypass guard | Skill content cannot bypass owner-scope/Step 3 approvals; no side-effect execution path added | PASS (code) | 2026-12-09: read-only tools only (`skills_list`,`skill_view`), no side effects, no Step 3 bypass, no remote install; skill content returned with untrusted-instruction note. No new mutation routes. |
| S17-07 | Audit/report evidence | Scan report records source/hash/files/findings/score/decision/scanner version; secrets redacted | PASS (MVP) | 2026-12-09: `apps/api/src/lib/skills.ts` writes JSON scan report metadata (source/hash/files/findings/score/decision/scannerVersion/scannedAt) to `apps/api/.data/skill-scans/` (content not duplicated); secret-like findings reported by code/message only. |
| S17-08 | Smoke script | `python payload_api/step17/test_step17.py --base-url http://localhost:8787` passes | PASS | 2026-12-09: `python payload_api/step17/test_step17.py --base-url http://localhost:8787` => 17/17 PASS. Regression: `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS. |
| S17-09 | Physical sign-off | User verifies approved skill visible/loadable and blocked skill rejected with clear reason | PASS (user-directed) | 2026-12-20 sign-off sweep (approve.md). |


## Step 18 - Skills Controlled Install/Enable + Hardening (post-Step-16 extension) — ✅ signed off 2026-12-20, user-directed sweep (2026-12-09)

> **Gate satisfied:** Step 17 signed off + Step 18 docs/gate prepared. P18 physical sign-off pending user confirmation.

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S18-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-09: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS (exit 0); `pnpm --filter @helm/api build` PASS. (No web UI change in Step 18.) |
| S18-02 | Scan API/tool | Allowlisted source scanned; report persisted/returned with decision/score/findings/hash | PASS | 2026-12-09: `POST /v1/skills/scan` returned 201 with approved decision/hash for bundled `helm-safe-demo`; scan rows listed via `GET /v1/skills/scans`. Migration `0016_step18_skill_management.sql` applied. |
| S18-03 | Install gate | Approved can install (disabled by default unless explicitly enabled by flow); blocked/quarantined cannot install/enable | PASS | 2026-12-09: approved install => 201 enabled=false status=installed; blocked malicious temp skill => 409 `skill_blocked`. |
| S18-04 | Warning approval | Warning requires manual approval record before enable; cannot approve blocked/quarantined | PASS | 2026-12-09: warning skill installed as `pending_approval` (enabled=false); enable before approval => 409 `approval_required`; approve => 200; enable after approval => 200. |
| S18-05 | Enable/disable owner-scope | Owner-scoped enable/disable; cross-user denied/404; idempotent where applicable | PASS | 2026-12-09: owner enable/disable PASS; second user disable attempt => 404; auth required => 401. |
| S18-06 | Rescan on change | Hash/version/source change triggers rescan; stale approval does not authorize changed content | PASS | 2026-12-09: changed bundled skill rescanned (new hash/scan row); enable after change => 409 (stale approval cleared/re-approval required). |
| S18-07 | Step 17 regression | `skills_list`/`skill_view` approved-only behavior still passes | PASS | 2026-12-09: Step 18 smoke ran Step 17 regression script => `SUMMARY  17/17 PASS`. |
| S18-08 | Smoke script | `python payload_api/step18/test_step18.py --base-url http://localhost:8787` passes | PASS | 2026-12-09: `python payload_api/step18/test_step18.py --base-url http://localhost:8787` => 17/17 PASS (includes Step 17 regression). |
| S18-09 | Physical sign-off | User verifies blocked cannot install/enable; approved/warning flows behave as designed | PASS (user-directed) | 2026-12-20 sign-off sweep (approve.md). |




## Step 19 - Agent Identity Customization (name/avatar/POV/chat commands) — ✅ signed off (2026-12-20)

> **Gate satisfied:** Step 19 docs prepared before code. Physical sign-off approved by explicit user request (2026-12-20).

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S19-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-09: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS (EXIT:0); `pnpm --filter @helm/web typecheck` PASS (EXIT:0). |
| S19-02 | Identity API | GET/PATCH identity persists name/tone/avatar/pov/showChatUpdates; accepts preset or safe image URL/data-image avatar; rejects invalid avatar | PASS | 2026-12-09: `python payload_api/step19/test_step19.py --base-url http://localhost:8787` => 8/8 PASS (defaults include `pov`; PATCH persists name/tone/avatar URL/pov/showChatUpdates; data:image avatar accepted; `javascript:` avatar rejected 400; `/v1/me` includes `pov`; auth 401). |
| S19-03 | Chat prompt uses identity | Chat system prompt includes saved agent name/tone/pov (no fixed-name claim) | PASS (code) | 2026-12-09: `apps/api/src/routes/chat-v1.ts` builds system prompt from saved `agent_identities` name/tone/pov. |
| S19-04 | Chat commands | `/name` and `/avatar` update identity; `/whoami`/`/status` show agent name | PASS (code) | 2026-12-09: `apps/web/src/Chat.tsx` handles `/name`, `/avatar`, natural-language name/avatar changes and updates identity via store/API; `/status` and `/whoami` include agent name/POV. |
| S19-05 | Smoke script | `python payload_api/step19/test_step19.py --base-url http://localhost:8787` passes | PASS | 2026-12-09: 8/8 PASS. Regression: `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS. |
| S19-06 | Physical sign-off | User verifies settings save + chat reflects identity | ✅ PASS (user-approved) | 2026-12-20: explicit user approval/sign-off in chat. |


## Step 20 - Live Interactive Browser (Playwright + CDP + SSE stream MVP) - signed off (2026-12-20)

> **Gate:** Step 20 docs/gate prepared before code. Physical sign-off approved by explicit user request (2026-12-20).

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S20-01 | Static checks | worker/api/web typecheck/build pass | PASS | 2026-12-10: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS (exit 0); `npx --no-install tsc -p apps/browser-worker/tsconfig.json --noEmit --incremental false` PASS (exit 0); `pnpm --filter @helm/web typecheck` PASS. |
| S20-02 | Live stream auth/owner-scope | unauth/other-user cannot subscribe to session live stream | PASS (API smoke, partial) | 2026-12-10: temp stack smoke (`:18797` API + `:18796` browser-worker, Playwright+CDP) `python payload_api/step20/test_step20.py --base-url http://localhost:18797` => `{"ok":true,...,"unauth":401}`. Cross-user owner-scope not separately re-run; route uses existing owner-scoped session lookup. |
| S20-03 | Live frames | browser session emits CDP screencast frames over SSE live stream | PASS (smoke) | 2026-12-10: same smoke PASS, `live.ready=true live.frame=true` (SSE `ready` + `frame` events from CDP screencast). |
| S20-04 | Interactive input | click/text/scroll/key reaches Playwright session | PASS (API smoke, partial) | 2026-12-10: smoke PASS posted `scroll` and `text` to `/v1/browser/sessions/:id/input` with `actor:'human'` (200). Web UI also wired for click/scroll/text/Enter/Backspace/Tab/Esc (code path); manual browser control evidence pending. |
| S20-05 | Smoke script | `payload_api/step20/test_step20.py` passes (where feasible) | PASS | 2026-12-10: PASS on temp isolated stack (`http://localhost:18797` API, `http://localhost:18796` worker). Command: `python payload_api/step20/test_step20.py --base-url http://localhost:18797` |
| S20-06 | Physical sign-off | user sees live browser and can control it | PASS (user-approved) | 2026-12-20: explicit user approval/sign-off in chat. |

## Workflow Execution Engine Extension (2026-12-11)

> Gate: Workflow Step 0 baseline audit completed (Docs/workflow_step0_baseline_audit.md). Step 1 implementation requires this test plan before code verification.

### Workflow Step 1 - Execution reliability (PASS, user-approved 2026-12-11)

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| W1-01 | Static checks | API typecheck/build pass after worker/job changes | PASS | 2026-12-11: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS (exit 0); `pnpm --filter @helm/api build` PASS. |
| W1-02 | Stale running job recovery | Running job with expired lease is reclaimed/retried or failed safely | PASS (DB harness) | 2026-12-11: `npx --no-install tsx --env-file=.env ../../payload_api/workflow_step1/reliability_harness.mjs` (from `apps/api`) => stale running job reclaimed PASS; stale running job at max attempts fails PASS (`SUMMARY 12/12 PASS`). |
| W1-03 | Worker heartbeat/lease | Long-running job refreshes lease; not reclaimed while healthy | PASS (DB harness/code) | 2026-12-11: same harness => heartbeat updates leased job PASS (`lockedBy=live_worker`, fresh `lockedAt`). Worker heartbeats every 15s during handler (`apps/api/src/lib/jobs.ts`, `apps/api/src/lib/worker.ts`). |
| W1-04 | Duplicate delivery/concurrency | Same job delivered twice does not duplicate side effects/final state | PASS (harness+atomic claim) | 2026-12-11: harness => only one concurrent claimer wins PASS; duplicate workflow-run delivery after completion does not restart completed step (`step.started` count stays 1) PASS. Workflow run atomic claim guard includes queued/stale-running/waiting_approval. Browser-worker + desktop idempotency receipt persistence deployed (health/code-presence verified). Full process-kill duplicate external side effect still not chaos-tested. |
| W1-05 | Workflow restart recovery | Workflow run interrupted mid-step resumes/reconciles safely (no duplicate completed side effect) | PASS (simulated) | 2026-12-11: harness simulates stale `running` step/run with preserved `wfr:<runId>:s1` key; `processWorkflowRun()` recovers to `succeeded` and emits `step.resumed_after_restart` (count 1) PASS. Real process-kill mid-external-side-effect proof still pending. |
| W1-06 | Approve while worker restarts | Approval pause/resume remains correct across worker restart | PASS (simulated reconciliation) | 2026-12-11: harness simulates `waiting_approval` run where approval action is already `succeeded`; `processWorkflowRun()` reconciles approval, resumes run, executes next step to `succeeded` PASS. Fix: `processWorkflowRun` claim now includes `waiting_approval` for missed-resume reconciliation. Real worker-restart-during-approval chaos test still pending. |
| W1-07 | Uncertain outcome | External side effect with unknown persisted outcome recorded/reconciled (not blindly replayed as fresh action) | PARTIAL | 2026-12-11: retryable/uncertain approval executor exception -> `outcome_unknown` (no blind replay); worker skips `outcome_unknown`/`executing` for reconciliation. Real provider-uncertain integration not executed. |
| W1-08 | Smoke script | `python payload_api/workflow_step1/test_workflow_step1.py --base-url http://localhost:8787` passes | PASS | 2026-12-11: `python payload_api/workflow_step1/test_workflow_step1.py --base-url http://localhost:8787` => 2/2 PASS. Reliability harness => 12/12 PASS. Regressions: step11/12/14/15/16 PASS. |



### Workflow Step 2 - Autonomous agent runtime (PASS, code+harness+smoke; user-approved 2026-12-11)

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| W2-01 | Static checks | API typecheck/build pass after Step 2 slice | PASS | 2026-12-11: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` EXIT 0; `pnpm --filter @helm/api build` PASS. |
| W2-02 | Multi-step objective | Runtime completes a safe read-only multi-step objective without per-step user instruction | PASS | 2026-12-11: real-DB harness `payload_api/workflow_step2/agent_runtime_harness.mjs` (run via `apps/api` tsx+env) => multi-step run completed with 2 cycles, 2 tool calls, events persisted (`run.queued/cycle.started/cycle.completed/run.completed`). Also temp new-code API :8799 authenticated e2e: `POST /v1/agent/runs` objective `list my tasks` => run `arun_2c52f82aec2e4c0abb98` completed after 1 cycle, `list_tasks`, persisted cycle/toolRunId/observation/result. |
| W2-03 | Persisted cycles/restart | Reasoning cycles/tool calls/results persisted; restart resumes safely | PASS (harness+code) | 2026-12-11: harness confirms cycles/events/tool calls persisted; duplicate processing does not add extra cycle (`before=2 after=2`). Runtime has stale-running claim guard + idempotency key `ar:<runId>:<cycle>:1`. Real process-kill restart chaos not executed. |
| W2-04 | Approval pause/resume | Side-effect/approval-required action pauses and resumes same run after decision | N/A (first slice) | 2026-12-11: Step 2 first slice is safe read-only tools only; no side-effect tool path exposed. Approval pause/resume remains covered by Step 1 workflow/action approval evidence. |
| W2-05 | Budgets/cancel | Max-iteration/time/token budget stops loop; cancel stops further actions | PASS | 2026-12-11: harness => max-cycle budget stops run as `blocked` with `max_cycles_exceeded` (1 cycle); cancel stops run (`status=cancelled`) and further processing does not advance. |
| W2-06 | Smoke script | python payload_api/workflow_step2/test_workflow_step2.py --base-url http://localhost:8787 passes | PASS (temp API) | 2026-12-11: script `payload_api/workflow_step2/test_workflow_step2.py` created. Old running :8787 => 404 (not restarted). Temp new-code API :8799 => 2/2 PASS (`health`, `agent_runs_requires_auth`). Harness => 8/8 PASS. |

### Workflow Step 3 - Unified approval/security (PASS, code+harness; user-approved 2026-12-11)
| ID | Step | Expected | Status | Evidence |
|---|---|---|---|---|
| W3-01 | Step 3 | Unified policy service enforces same approval/security rules for deterministic+autonomous; param-change invalidates approval | PASS | 2026-12-11: `apps/api/src/lib/approval-policy.ts` centralizes kind allowlist/risk/side-effect classification, canonical hash (`compute/verify/assertActionHashMatch`), expiry (`assertActionNotExpired`), decision evaluation (`evaluateActionDecision`), deny-by-default kind check. Wired into `apps/api/src/routes/actions.ts`, `apps/api/src/routes/agent-tools.ts`, `apps/api/src/lib/workflow-runs.ts`. Real-DB harness `payload_api/workflow_step3/approval_policy_harness.mjs` => 8/8 PASS (stable hash, param change invalidates hash, mismatch detected, side-effect/policy classification, expired blocked, workflow approval resume with policy-consistent action). API tsc/build PASS. |

### Workflow Step 4 - Execution router (PASS, code+harness; user-approved 2026-12-11)
| ID | Step | Expected | Status | Evidence |
|---|---|---|---|---|
| W4-01 | Step 4 | Router selects explicit deterministic/autonomous/hybrid mode; persists transitions; no auth bypass | PASS | 2026-12-11: `apps/api/src/lib/execution-router.ts` + `/v1/execution/route` explicit mode selection. Harness `payload_api/workflow_step4/execution_router_harness.mjs` => 6/6 PASS (deterministic routes to workflow + mode persisted, autonomous routes to agent run, hybrid returns workflow+agent + mode persisted, deterministic requires playbookId). API tsc/build PASS. |

### Workflow Step 5 - Autonomous React Flow view (PASS, static; user-approved 2026-12-11)
| ID | Step | Expected | Status | Evidence |
|---|---|---|---|---|
| W5-01 | Step 5 | Read-only autonomous execution view renders persisted events; refresh/restart restores view | PASS (static) | 2026-12-11: `apps/web/src/PlaybooksScreen.tsx` adds read-only autonomous execution panel (agent run list/detail, event-driven React Flow graph, replay slider, redacted cycle input/output, no execution actions from UI). `apps/api/src/lib/agent-runtime.ts` redacts sensitive fields in detail/list responses. `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api build` PASS. Live browser sign-off not run. |

### Workflow Step 6 - Reusable skills/procedures (PASS, code+harness; user-approved 2026-12-11)
| ID | Step | Expected | Status | Evidence |
|---|---|---|---|---|
| W6-01 | Step 6 | Reusable procedure draft requires validation+human approval before publish; version/provenance tracked | PASS | 2026-12-11: additive `procedure_skills` model + migration 0021 applied. `procedure-skills` service/routes create draft from successful agent run (provenance), validate, controlled dry-run test, approve, publish, version, rollback, success/failure tracking. Harness `payload_api/workflow_step6/procedure_skills_harness.mjs` => 12/12 PASS. API build PASS. |

### Workflow Step 7 - Hybrid integration (PASS, user-approved 2026-12-12; accepted gaps)
| ID | Step | Expected | Status | Evidence |
|---|---|---|---|---|
| W7-01 | Step 7 | Hybrid task moves autonomous<->deterministic safely with approval/cancel/restart/no-duplicate-side-effects | PASS (harness) | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS (exit 0). `payload_api/workflow_step7/agent_workflow_harness.mjs` 14/14 PASS: agent hybrid invoke_playbook enters `waiting_workflow`, workflow completes, agent resumes+completes with workflow reference, wait/resume events recorded, step runs persisted, agent cancel propagates to workflow, duplicate workflow delivery no duplicate step-run rows. Accepted/unrun gaps (user-approved closeout): real process-kill restart restore across agent+workflow boundary and real side-effect approval pause/resume chaos proof not executed; no live UI sign-off recorded. |

## Workflow Unified Builder + Execution Workspace (docs gate only � NOT STARTED, 2026-12-12)

> Gate: documentation only. No implementation/tests/migrations before explicit slice alignment. Reuse existing DB+worker, React Flow, Playbook registry, Workflow Run engine, autonomous agent runtime, approvals, recording APIs. No LangGraph/Temporal/new orchestration engine/new Playbook DB/duplicate registries. Auto-record OFF by default. Ordinary chat must not auto-create Playbooks. Only verified+activated versions auto-reusable.

### WU-S1 � Shared Playbook provenance
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S1-01 | Static checks | API/web typecheck/build pass for touched scope | PASS | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS (exit 0); `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api build` PASS. |
| WU-S1-02 | Provenance contract | Playbook/version/run DTOs expose normalized `origin` + source refs (`manual|autonomous_chat|recording|run_save|api|unknown`) owner-scoped | PASS (code + sanity) | 2026-12-12: added `apps/api/src/lib/provenance.ts` (`normalizeOrigin`, `provenanceDto`, `withProvenance`). Canonical origin=`recording` (not `workflow_recording`); aliases normalized (`workflow_recording`/`record_demo`->`recording`, `chat`/`autonomous-chat`->`autonomous_chat`, `saved_from_run`/`run-save`->`run_save`) without breaking existing records. Playbook/version DTOs include `provenance`; workflow run DTO includes top-level `playbookId`+`playbookVersion` (DB columns, reliable for historical runs) and metadata-inferred `provenance`. Sanity script PASS (manual/recording/run_save/autonomous_chat/unknown + alias cases). |
| WU-S1-03 | Manual/builder provenance | Manual create/save-version records `origin=manual` (or equivalent) without changing run behavior | PASS (code path) | 2026-12-12: `POST /v1/playbooks` and `POST /v1/playbooks/:id/versions` stamp metadata `origin=manual, createdBy` (metadata-first). No run-engine logic changed. |
| WU-S1-04 | Recording provenance | Recording-generated draft carries `origin=recording` + recording/session refs; appears in Saved Playbooks | PASS (code path) | 2026-12-12: `workflow-recordings` draft generation stamps playbook/version metadata with `origin=recording`, `sourceRecordingId`, `sessionId`, `sessionMode`, `createdBy`; draft response includes provenance. Existing save/list flow unchanged. |
| WU-S1-05 | Run/save provenance | Run-saved draft/autonomous-generated draft carry correct origin + source run/chat refs; no duplicate playbook row for same source action | PASS (code path, partial) | 2026-12-12: manual save-run-as-playbook and auto-saved-from-run playbooks/versions stamp `origin=run_save` + source run/playbook/version refs. Existing auto-save dedupe (`sourcePlaybookId+sourceVersion+autoSavedFromRun`) preserved. **Autonomous-chat Playbook creation path is NOT implemented in WU-S1** (only normalization contract recognizes `autonomous_chat` source refs/aliases for future compatibility). No state-mutating runtime smoke executed. |

### WU-S2 � Unified execution workspace read model
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S2-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api build` PASS. |
| WU-S2-02 | Unified list/read model | Workspace lists agent runs and workflow runs with distinct IDs/status/source/origin/timestamps/playbook refs; linked counterpart refs visible when present | PASS | 2026-12-12: `GET /v1/execution/runs` returns 200 with keys `agentRuns,items,routes,workflowRuns`; normalized items include distinct `kind/id/status/source` + `linkedAgentRunId`/`linkedWorkflowRunId` + playbook refs. Web workspace renders filter/list/detail. |
| WU-S2-03 | History/detail | Current and historical runs inspectable; agent events and workflow events remain separate streams | PASS | 2026-12-12: workspace detail panel shows selected run metadata; agent events (`/v1/agent/runs/:id/events`) and workflow events (`/v1/workflow-runs/:id/events`) remain separate endpoints/IDs (no merged stream). User reported physical UI verification completed (specific checks not enumerated). |
| WU-S2-04 | Restart/refresh persistence | Refresh/restart restores run lists/detail from persisted backend state | PASS (user-reported) | 2026-12-12: workspace list loads from persisted `/v1/execution/runs` on mount/refresh; manual Refresh action present. User reported physical UI verification completed; agent did not observe specific restart/refresh checks. |
| WU-S2-05 | Start controls | Workspace can start autonomous agent run and start/run selected saved Playbook (fresh workflow run) | PASS (user-reported) | 2026-12-12: workspace includes start controls for autonomous agent run (`/v1/agent/runs`) and selected Playbook run (`/v1/playbooks/:id/run`). User reported physical UI verification completed; agent did not observe specific click-through checks. |
| WU-S2-06 | Regression smokes (non-destructive) | Existing Step 13/14/16 flows remain green | PASS | 2026-12-12: `python payload_api/step13/test_step13.py --base-url http://localhost:8787` 10/10 PASS; `python payload_api/step14/test_step14.py --base-url http://localhost:8787` 32/32 PASS; `python payload_api/step16/test_step16.py --base-url http://localhost:8787` 14/14 PASS. |

### WU-S3 � Live Playbook node-status visualization
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S3-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS. `pnpm --filter @helm/web typecheck` PASS. |
| WU-S3-02 | Real graph render | Running Playbook loads actual saved React Flow graph for selected version (no fake graph) | PASS (user-reported) | 2026-12-12: PlaybooksScreen renders saved graph (`/v1/playbooks/:id/graph?version=`) via ReactFlow; selecting a run loads that run's playbook/version graph (`openWorkflowRunById` / run-history click sets version + `loadGraph`). Fallback to step list only when no saved graph nodes exist. User reported "verified all good" for provided checklist. |
| WU-S3-03 | Event-to-node mapping | Persisted workflow run/step events map to correct node IDs; states show pending/running/succeeded/failed/skipped/approval-required | PASS (code + user-reported) | 2026-12-12: node overlay uses `activeRun.stepRuns||activeRun.stepStates` matched by `(stepId||id)===node.id`; status color/label covers pending/running/succeeded/failed/skipped/cancelled/blocked/approval-required; current step highlighted. User reported verified. |
| WU-S3-04 | Live refresh/replay | Progress/current step updates via existing polling/subscription; historical replay renders from persisted events | PASS (user-reported) | 2026-12-12: active non-terminal run polled every 2s (`loadRun` + `loadRuns`); existing SSE `watchRun` (`/v1/workflow-runs/:id/events`) still appends events and refreshes on done; selecting historical run loads persisted run detail/step states. User reported verified. |
| WU-S3-05 | Evidence inspection | Node/run panel shows actual inputs/outputs/errors/approval state; editing graph does not mutate active/historical run evidence | PASS (user-reported) | 2026-12-12: run timeline shows progress/current step, per-step status/error/output JSON and approval action id; node detail shows status/timestamps/approval action/error/output. Graph editor Save/Save draft only calls playbook version save endpoints; no run/step-run mutation path added. User reported verified (including historical evidence unchanged after edits). |

### WU-S4 � Autonomous Chat -> Playbook generation
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S4-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/api build` PASS. |
| WU-S4-02 | Explicit reusable request creates draft | Reusable workflow request generates structured plan -> validated shared graph -> Playbook + initial draft version before execution | PASS (temp-API smoke) | 2026-12-12 temp built API (port 8799, isolated process): prompt "Create a workflow to list my tasks and goals..." returned draft-created response/cards; created playbook `pb_b514f449eba5484ca8b1` v1 `draft`, 3 steps (`api list_tasks`, `api list_goals`, `approval`). No run started during generation. |
| WU-S4-03 | Ordinary chat excluded | Ordinary question/non-reusable chat does not create Playbook or draft version | PASS (temp-API smoke) | 2026-12-12 same temp API: prompt "hello there, what can you do?" returned normal chat response; `ORD_NEW_PLAYBOOKS=0`. |
| WU-S4-04 | Editable/runnable draft | Generated draft appears in Saved Playbooks, opens in existing React Flow builder, and runs via existing Workflow Run engine | PASS (API/run-engine) / PENDING UI | 2026-12-12: draft persisted/listed via playbooks API and runnable via existing engine (`POST /v1/playbooks/pb_b514f449eba5484ca8b1/runs` version 1 => run `wfr_1891d908233545fe909b` queued). UI open/edit visual confirmation pending WU-S4-P01. |
| WU-S4-05 | Provenance/duplicate guard | Draft carries `origin=autonomous_chat` + source chat refs; duplicate explicit request does not create duplicate playbook | PASS (temp-API smoke) | 2026-12-12: playbook/version provenance `origin=autonomous_chat` with `sourceChatThreadId` + `sourceMessageId` + `createdBy`; same prompt repeated => "already exists", `DUP_CREATED_COUNT=1`. |

### WU-S5 � Recording integration
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S5-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/web typecheck` PASS. |
| WU-S5-02 | Auto-record default OFF | No implicit recording on normal sessions/actions unless explicitly enabled/started | PASS (code + API smoke) | 2026-12-12: schema default `autoWorkflowRecording=false`; `isAutoWorkflowRecordingEnabled` returns stored pref default false; `/v1/me` returns `autoWorkflowRecording:false` on temp API. Manual explicit start endpoint still used (`POST /v1/workflow-recordings/start`). |
| WU-S5-03 | Recording -> draft Playbook | Explicit recording produces draft Playbook/version in shared graph format with source recording/session refs; no auto-publish | PASS (temp-API smoke) | 2026-12-12 temp built API: start browser recording `wfrc_7474658fa0484a3a9d1b` -> stop -> draft saved as playbook `pb_0f8a999dc57b4bf296c1` v1 status `draft`, provenance `origin=recording`, `sourceRecordingId=wfrc_...`; version also `draft` + recording provenance. No publish call. |
| WU-S5-04 | Editable/runnable draft from recording | Draft appears in Saved Playbooks, opens in builder, runnable via existing Workflow Run engine (fresh run) | PASS (API/run-engine) / PENDING UI | 2026-12-12: draft playbook/version persisted and runnable via existing engine (`POST /v1/playbooks/:id/runs` => run `wfr_147bd9e544614cbcbbec` queued). UI open/edit visual confirmation pending WU-S5-P01. |
| WU-S5-05 | Provenance/run visibility | Recording-generated runs carry provenance and appear in unified workspace filters | PASS (temp-API smoke) | 2026-12-12: workflow run DTO carried `origin=recording`, `sourceRecordingId`; `/v1/execution/runs` item included same provenance for the workflow run (after run-provenance copy fix + rebuild). |

### WU-S6 � Verification and automatic reuse lifecycle
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S6-01 | Static checks | API/web typecheck/build pass | PLANNED |  |
| WU-S6-02 | Outcome verification required | Successful step/run completion alone does not mark outcome verified; explicit verification evidence required | PLANNED |  |
| WU-S6-03 | Activation gate | Only verified+activated version is eligible for automatic reuse; unverified/failed versions are excluded | PLANNED |  |
| WU-S6-04 | Versioning/rollback safety | Improvements create new version; active version not silently mutated; rollback selects prior version explicitly | PLANNED |  |
| WU-S6-05 | Approvals on reuse + linked execution | Auto-reused execution still enforces approval/policy checks; agent-invoked playbook keeps distinct linked run IDs/events and persists after restart | PLANNED |  |

### Unified acceptance (end-to-end, before final sign-off)
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-A-01 | Three creation methods | Manual, autonomous-chat (explicit reusable request), and recording each create/open/edit/run a Playbook through shared registry | PLANNED |  |
| WU-A-02 | Two engines preserved | Agent runtime and Workflow Run engine both operate; ordinary autonomous task can run without Playbook creation | PLANNED |  |
| WU-A-03 | One live workspace | Agent runs and Playbook runs visible in same workspace with live status, distinct linked IDs/events, and replay | PLANNED |  |
| WU-A-04 | Safety/lifecycle | No auto-record default, no ordinary-chat playbook creation, no auto-publish, no unverified auto-reuse, approvals enforced on reuse | PLANNED |  |
| WU-A-05 | Regression/restart | Refresh/reconnect/restart preserves history; existing manual workflow + Steps 0�7 behaviors show no regression | PLANNED |  |

| WU-A-05 | Regression/restart | Refresh/reconnect/restart preserves history; existing manual workflow + Steps 0�7 behaviors show no regression | PLANNED |  |

## Playbook Workflow Execution inside existing Autonomous execution (read-only) (docs/planning only � NOT STARTED, 2026-12-13)

> Gate: no code changes before explicit user approval for AEX-S2. Agent Execution Graph (`agentGraph`, event/cycle-derived) must remain unchanged.

### AEX-S1 � Audit + implementation plan (docs only)
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| AEX-S1-01 | Read-only audit | Confirm agent graph data path, workflow graph/run APIs, and gap documented; no code/DB changes | PASS (code-inspected) | 2026-12-13: inspected `PlaybooksScreen.tsx` (agentGraph/event-derived; workflow builder overlay separate), `routes/agent.ts`, `lib/agent-runtime.ts`, `routes/playbooks.ts`, `routes/workflow-runs.ts`, `lib/workflow-runs.ts`, `routes/execution.ts`; git history `f5b1bae/c7069e5/1f60cbd`. No live API/UI run (8787 not listening). |

### AEX-S2 � Autonomous card selection/state branch (COMPLETE code, pending physical UI)
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| AEX-S2-01 | Static checks | `pnpm --filter @helm/web typecheck` PASS | PASS | 2026-12-13: `cd apps/web && npx tsc --noEmit -p tsconfig.json --pretty false` exit 0. `pnpm --filter @helm/web build` started but exceeded 120s shell timeout in this environment (no compile error observed before timeout); not marked PASS. |
| AEX-S2-02 | Agent default unchanged | Opening Autonomous execution card shows existing agent runs/graph/details with no behavior change | PASS (code) / PENDING physical | Code: `execKind` defaults to `agent`; agent branch still renders existing `agentGraph`/ReactFlow unchanged and agent controls unchanged. No live UI verification (API 8787 not running). |
| AEX-S2-03 | Workflow selection loads real data | Selecting workflow run loads run detail via existing API; no agentGraph mutation | PASS (code) / PENDING physical | Code: Workflow Run button / workspace workflow item sets `execKind='workflow'` and calls existing `openWorkflowRunById()` (`/v1/workflow-runs/:id` + existing graph/run loaders). Agent graph memo untouched. No live UI/API verification. |

### AEX-S3 � Workflow graph render + live overlay in Autonomous card (PLANNED)
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| AEX-S3-01 | Static checks/build | web typecheck/build PASS; API typecheck/build PASS if touched | PLANNED |  |
| AEX-S3-02 | Real saved graph | Workflow run renders actual saved Playbook version nodes/edges/order/dependsOn in Autonomous execution card | PLANNED |  |
| AEX-S3-03 | Status overlay | Node states map from persisted stepRuns/stepStates: pending/running/waiting_approval/succeeded/failed/skipped (+blocked/cancelled if present) | PLANNED |  |
| AEX-S3-04 | Evidence/progress | Current step, progress, outputs/errors/approval action/evidence visible; no fabricated values | PLANNED |  |
| AEX-S3-05 | Live updates | Existing SSE/poll updates workflow node states without page reload | PLANNED |  |
| AEX-S3-06 | History/refresh/restart | Historical run shows original playbook version; refresh/restart preserves history | PLANNED |  |

### AEX-S4 � Regression/manual acceptance (code/static COMPLETE, runtime pending)
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| AEX-S4-01 | Agent graph regression | Existing agent run graph/cycles/events/cancel/delete/start unchanged | PASS (code) / PENDING runtime | 2026-12-13: no changes to `agentGraph` memo or agent load/cancel/delete handlers; web typecheck PASS. No live UI regression run. |
| AEX-S4-02 | Manual playbook run | Manual-created playbook run visible in Autonomous execution card with real graph+states | PENDING runtime | API 8787 not running; no manual run executed. |
| AEX-S4-03 | Chat-created playbook run | Autonomous-chat-created playbook run visible in Autonomous execution card with real graph+states | PENDING runtime | Not executed. |
| AEX-S4-04 | Recording-created playbook run | Recording-created playbook run visible in Autonomous execution card with real graph+states | PENDING runtime | Not executed. |
| AEX-S4-05 | Approval pause/resume | Approval node/state pauses then resumes visibly; same workflow run continues | PENDING runtime | Not executed. |
| AEX-S4-06 | Non-destructive smoke | Existing step13/14/16 smokes pass (or equivalent non-destructive checks) | PENDING | No API server running for smoke scripts. |



## Document Intelligence workstream (docs gate only � NOT STARTED, 2026-12-14)

> No implementation/tests executed for B1/B2 in this docs-prep task. Real OCR runtime verification must not be claimed without real service/GPU evidence.

### B1/B2 � PaddleOCR-VL integration (DOCS PREPARED)
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| B1B2-DOC-01 | Docs gate prepared | B1/B2 scope/contract/acceptance/test plan documented; no code/schema/migration/route/test/runtime-config changes | PASS (docs-only) | 2026-12-14: created `Docs/document_intelligence_b1_b2_plan.md`; updated `Docs/steps.md`/`Docs/test.md`/`Docs/approve.md` with B1/B2 gate entries. No implementation started. |
| B1B2-A01 | Alignment/authorization | Explicit user authorization to implement B1/B2 only | PENDING | Requires user review/approval of docs. |
| B1B2-01 | Static checks | `pnpm --filter @helm/api typecheck/build` PASS (web if touched) | PLANNED |  |
| B1B2-02 | Contract/unit | OCR schema validation, HMAC mint/verify/expiry/tamper, OCR-result vs Markdown-render idempotency split, routing decisions | PLANNED |  |
| B1B2-03 | Mock OCR integration | Async submit/status/by-submission/result + artifact pull + persisted Markdown/pages/source refs | PLANNED |  |
| B1B2-04 | Restart/reconcile safety | Unknown-submit timeout/restart reconciles by `ocrSubmissionId`; no blind duplicate remote submission | PLANNED |  |
| B1B2-05 | Security negatives | Invalid/expired/mismatched artifact token/hash/scope rejected; no public permanent URL | PLANNED |  |
| B1B2-06 | Digital/mixed routing | Digital PDF/TXT/MD/JSON bypass OCR; mixed PDF records per-page routing/coverage; originals unchanged | PLANNED |  |
| B1B2-07 | Real OCR runtime (conditional) | Scanned PDF/image processed by real PaddleOCR-VL service; result+markdown persisted | NOT VERIFIED / PLANNED | Requires real OCR service/GPU endpoint + secrets; no claim without execution. |
| B1B2-08 | Regression | Step 10 + Slice 2 docproc/extractor smokes remain PASS | PLANNED |  |

## Email Management MVP (chat-controllable) - Phase 1 evidence (2026-12-14)

Scope: Phase 1 agent tools/parity only. No real email send. Digital Document MVP unchanged.

- [x] pnpm --filter @helm/api typecheck PASS (apps/api, tsc --noEmit).
- [x] pnpm --filter @helm/api build PASS (apps/api, tsc -p tsconfig.json).
- [x] Temp built API smoke (http://127.0.0.1:8789, 
ode --env-file=.env dist/index.js, dev-session) PASS:
  - [x] Tool manifest registered: list_mail, list_drafts, get_draft, update_draft, 	riage_email, create_task + existing search_email/read_email/draft_email/send_email.
  - [x] list_drafts callable/bounded (status=completed, drafts array/count returned).
  - [x] get_draft callable (owner-scoped draft returned by id).
  - [x] update_draft callable (subject/body updated; note states send still requires approved email.send).
  - [x] list_mail callable/bounded (mail array/count returned).
  - [x] 	riage_email not-found/owner-scope path returned 404 
ot_found for unknown id.
  - [x] create_task callable; task created running with mailId/threadId/subject context.
  - [x] Existing search_email still works (completed).
  - [x] Existing draft_email still works (draft created).
  - [x] Existing send_email still approval-gated (ction.status=awaiting_review, kind=email.send); no provider send.
- [x] Owner-isolation DB check (tsx, apps/api): draft inserted for usr_owner_a; query as owner returned true, query as different user returned false. (Cross-user dev-session API check not provable because local /v1/auth/dev-session returns same dev user id; handlers are userId-scoped.)
- [ ] Pending Phase 2+: web UI drafts/triage/create-task-from-email, chat-to-agent-tool E2E script, Step 7 regression rerun, final docs evidence.
## Email MVP Phase 2 (draft reopen/edit) - 2026-12-14 21:58:05 +05:30
- Fixed pps/web/src/Screens.tsx drafts-tab syntax error (malformed template expression) that broke Vite compile; current file parses.
- Completed EmailSheet draft reopen/edit in pps/web/src/Details.tsx only: title shows Edit draft when draft has id; save uses existing saveDraft(...) (store PATCHes /v1/mail/drafts/:id when id present, refreshes drafts) so editing updates existing draft; review action includes draftId in email.send payload and still opens approval review (no auto-send).
- Reused existing draft PATCH/save flow; no duplicate endpoints/state.
- Checks: pnpm --filter @helm/web typecheck PASS; pnpm --filter @helm/web build PASS.
- Static/runtime sanity: Vite dev server listening on 127.0.0.1:5173 (existing process) returned HTTP 200 for /.
- BLOCKED/NOT RUN: Existing Email Management E2E test not found (payload_api/email/test_email_management_e2e.mjs absent; no *email*e2e* under payload_api/). Step 7 regression not run because local Postgres localhost:5432 unavailable (postgresql-x64-17 stopped; API start failed with ECONNREFUSED on DB). Port 8787 occupied by unrelated openmuse-standalone process. No real email send attempted.
## Email MVP Final Verification (code-level complete; runtime/E2E blocked) - 2026-12-14 22:10:15 +05:30

## Email MVP Final Verification (runtime E2E executed, no real send) - 2026-12-15 21:19:56 +05:30
- Email E2E: BASE_URL=http://127.0.0.1:8787 node payload_api/email/test_email_management_e2e.mjs => 15/15 PASS. Covered: dev session, mail sync/list/search/read, triage patch, create task from email, draft create/reopen/update same draft, direct /v1/mail/send blocked (409 pproval_required), email.send action created waiting_review, action remained awaiting_review with no execution, no send/delivery side-effect audit events. No real email sent.
- Step 7 regression: python payload_api/step7/test_step7.py --base-url http://localhost:8787 => 6/6 PASS.
- Step 10 regression (DDM unchanged guard): python payload_api/step10/test_step10.py --base-url http://localhost:8787 => 17/17 PASS.
- Not rerun this pass: browser click-through automation for Mail UI; approve.md sign-off remains unchanged.

- Browser verification: NOT VERIFIED by browser automation/click-through. Evidence limited to existing Vite dev server on 127.0.0.1:5173 returning HTTP 200 for / and pnpm --filter @helm/web typecheck/build PASS. Vite proxies /v1 and /api/copilotkit to 127.0.0.1:8787; port 8787 is occupied by unrelated openmuse-standalone process (PID 18584, not Helm API) returning 401/404, causing /api/copilotkit runtime_info 403/401 error in UI. Helm API could not be started for browser flow because Postgres is unavailable.
- Email E2E: Created focused script payload_api/email/test_email_management_e2e.mjs (Node/fetch, follows payload_api/docproc/test_e2e_digital.mjs convention; no real send; checks sync/list/search/read/triage/create-task/draft create-reopen-update-same-direct-send-block/action-awaiting-review/no-side-effect-audits). Syntax check PASS (
ode --check). Execution NOT RUN (blocked: no Helm API + DB).
- Step 7 regression: NOT RUN. Blocker: postgresql-x64-17 service Stopped (Automatic). Latest PG log C:\Program Files\PostgreSQL\17\data\log\postgresql-2026-12-10_204449.log shows database system was interrupted; last known up at 2025-12-19 20:04:45 IST, utomatic recovery in progress, then PANIC: replication checkpoint has wrong magic 2001363197 instead of 307747550; pg_ctl status -D "C:\Program Files\PostgreSQL\17\data" => 
o server running. Did not start/modify DB/service/config (unsafe). Helm API temp start on 8790 failed with DB ECONNREFUSED (no listener on 5432).
- Approval path trace (static): web EmailSheet passes draftId in createAction('email.send', {draftId,...}); store posts to POST /v1/actions (data record passes through). gent-tools.send_email accepts/passes draftId. ctions create schema allows data record. executeEmailSendAction (sole send owner; approval path only, worker disabled for email.send) uses to/subject/body/cc/bcc and provider receipt/claim guards; it does NOT read/apply draftId (no draft status transition/lookup). Direct /v1/mail/send remains 409 approval_required. No real provider send attempted.

## Digital Document Workflow 1 � Intake & Upload (authorized repair, 2026-12-15)

Scope: Workflow 1 only. Reused existing `POST /v1/files/upload`, existing local file storage, existing `document.process` worker/detection/extraction/evidence path. No OCR/PaddleOCR/migration 0023, no DOCX/XLSX, no `Plan_Backend.md` change, no `Docs/approve.md` sign-off.

### Actual checks
| ID | Check | Result | Evidence |
|---|---|---|---|
| DDM1-01 | Web typecheck | PASS | `pnpm --filter @helm/web typecheck` (tsc --noEmit --skipLibCheck) exit 0. |
| DDM1-02 | Web build | PASS | `pnpm --filter @helm/web build` exit 0 (Vite built; existing large-chunk warning only). |
| DDM1-03 | API typecheck | PASS | `pnpm --filter @helm/api typecheck` exit 0. |
| DDM1-04 | API build | PASS | `pnpm --filter @helm/api build` exit 0. |
| DDM1-05 | Digital Document E2E regression | PASS (isolated runtime) | `BASE_URL=http://127.0.0.1:8791 node payload_api/docproc/test_e2e_digital.mjs` => 12/12 PASS: dev session, digital PDF upload+processed succeeded, original PDF SHA256 unchanged, TXT/MD/JSON processed succeeded, scanned PDF failed with `scanned_pdf_not_supported_slice_2` (classification scanned_pdf), evidence search found with source refs/hash, not-found explicit, answer from evidence, follow-up `email.send` action `awaiting_review`, no send/delivery audit events. |
| DDM1-06 | Focused scanned-PDF regression | PASS (isolated runtime) | `BASE_URL=http://127.0.0.1:8791 node payload_api/docproc/test_scanned_pdf_regression.mjs` => 4/4 PASS: scanned PDF stored, processing failed with `scanned_pdf_not_supported_slice_2`, original bytes downloadable/unchanged. |
| DDM1-07 | Step 10 files regression | PASS (isolated runtime) | `python payload_api/step10/test_step10.py --base-url http://localhost:8791` => 17/17 PASS. |
| DDM1-08 | Normal 8787 runtime E2E | BLOCKED/NOT USABLE | `BASE_URL=http://127.0.0.1:8787 node payload_api/docproc/test_e2e_digital.mjs` failed: uploaded digital files remained `queued` (not processed), evidence search not found. Root cause observed: 8787 served by stale dev `tsx` API process (PID 18836, `src/index.ts`) not rebuilt runtime; 8791 was isolated rebuilt API. No restart performed. |
| DDM1-09 | Physical browser UI sign-off | NOT VERIFIED | No manual click-through performed; do not mark `Docs/approve.md` signed off. |
## Workflow 1 remaining verification (2026-12-15, no Workflow 2 started)

### 8787 stale-process diagnosis
| ID | Check | Result | Evidence |
|---|---|---|---|
| DDM1-V01 | Inspect 8787 process ownership/purpose | PASS (inspected only) | PID 18836 `node.exe ... tsx watch src/index.ts` (`apps/api`), start 2026-12-15 00:15:06, parent 2432 `node.exe ... apps/api tsx watch src/index.ts`; not killed/restarted. PID 14876 on 8791 was isolated rebuilt API started earlier for tests (`node --env-file=.env dist/index.js`, PORT=8791). |
| DDM1-V02 | Why uploads remain queued on 8787 | ROOT CAUSE CONFIRMED | 8787 `/v1/jobs` shows `document.process` jobs failed with `No handler for job kind document.process` (e.g. `job_0480d74e085f41898e2e`..`job_60e3125b3083405b9bdf`, failed 2026-12-14T20:15:52Z-20:17:14Z). 8787 files remained `processing.status=queued` (e.g. `file_92692048f7de4264b84b` invoice.pdf). Current source contains handler (`apps/api/src/lib/worker.ts` maps `document.process`->`handleDocumentProcess`, commit `7a26f44` 2026-12-14 23:01:58 +0530) but running tsx process started 00:15:06 before commit; stale in-memory worker lacks handler. |
| DDM1-V03 | Normal dev startup/worker config | CONFIRMED | `pnpm dev` = web+api parallel. API dev = `pnpm run db:migrate && tsx watch src/index.ts` (`apps/api/package.json`). Inline worker enabled by default in non-production (`apps/api/src/index.ts`, 1500ms tick; no separate worker required). Web Vite proxies `/api/copilotkit,/api/chat,/v1` -> `http://127.0.0.1:8787`. |
| DDM1-V04 | Browser: normal stack 5173->8787 | PASS (symptom reproduced) | Playwright headless Chromium: opened OneSphere/Library Files, uploaded `wf1_normal_note3.txt`; UI showed `Queued` / "Queued for digital processing�" and remained queued after 10s. Screenshot `C:\Users\Tapas\AppData\Local\Temp\kilo\wf1_normal_stuck2.png`. |
| DDM1-V05 | Browser: UI flow against working rebuilt API (5173 UI, in-browser route to isolated 8791; no process restart) | PASS | Upload showed `Queued` immediately; after refresh file showed `Succeeded` (`wf1_ui_note6.txt`). Scanned PDF showed `Failed` with `Processing failed: scanned_pdf_not_supported_slice_2`; detail sheet showed `Document processing: Failed � scanned_pdf_not_supported_slice_2`. Existing Files ops: move-to-folder (`WF1Test`) PASS, delete PASS. Screenshots: `wf1_ui_txt_ok6.png`, `wf1_ui_scan6.png`, `wf1_ui_detail6.png`, `wf1_ui_move6b.png`, `wf1_ui_delete6b.png`. |
| DDM1-V06 | Live status auto-refresh without manual refresh | NOT OBSERVED | Playwright saw Queued after upload and Succeeded after navigation refresh; no evidence of automatic list polling after upload in current Files screen. Backend processing completed. |

Blocked/remaining: restart/reload normal 8787 dev API through owner-approved normal dev flow so current worker code is active; then manually confirm normal 5173->8787 upload transitions in browser. No `Docs/approve.md` sign-off.
## Workflow 1 final normal-stack verification (2026-12-15)
| ID | Check | Result | Evidence |
|---|---|---|---|
| DDM1-F01 | Safe restart of stale 8787 | PASS (normal dev flow) | Inspected PIDs/ports/jobs first: no running/queued jobs. Stopped stale tsx watch tree (PID 18836 + parent watcher) after inspection; restarted with `pnpm --filter @helm/api dev` (normal command: migrate then tsx watch). Health 200 on 8787. |
| DDM1-F02 | Migration side effect | NOTED | Normal dev startup logged `migrations applied`. Main docker DB `helm` now contains `document_ocr_jobs` table (count 0). No OCR wiring/credentials used; not part of Workflow 1 feature code change. |
| DDM1-F03 | E2E doc processing (8787) | PASS | `node payload_api/docproc/test_e2e_digital.mjs` with `BASE_URL=http://127.0.0.1:8787` => 12/12 PASS (digital PDF/TXT/MD/JSON processed, scanned PDF unsupported `scanned_pdf_not_supported_slice_2`, evidence search found/not-found, action `awaiting_review`, no send/delivery audit events). |
| DDM1-F04 | Scanned-PDF regression (8787) | PASS | `node payload_api/docproc/test_scanned_pdf_regression.mjs` with `BASE_URL=http://127.0.0.1:8787` => 4/4 PASS. |
| DDM1-F05 | Step 10 files regression (8787) | PASS | `python payload_api/step10/test_step10.py --base-url http://localhost:8787` => 17/17 PASS. |
| DDM1-F06 | Web/API static checks | PASS | `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/web build` PASS; `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/api build` PASS. |
| DDM1-F07 | Browser normal stack auto-refresh | PASS (observed) | Playwright 5173->8787: after upload, UI issued GET `/v1/files` polls and `wf1_poll_debug.txt` card changed to Succeeded. `wf1_live_txt5.txt` showed `Queued` then `Succeeded` without manual refresh; screenshot `C:\Users\Tapas\AppData\Local\Temp\kilo\wf1_live_txt5.png`. |
| DDM1-F08 | Browser scanned PDF UI auto-transition (normal stack) | PARTIAL | API/E2E scanned-PDF unsupported path PASS on 8787. Automated browser run confirmed TXT auto-transition but hit detail-sheet overlay sequencing before scanned upload completion capture; manual confirmation still needed. |
| DDM1-F09 | Manual human sign-off | PASS | WF1 signed off 2026-12-15 (approve.md DDM-WF1-SIGNOFF). |
## Workflow 2 - Slice A (2026-12-15, frontend visibility only)
| ID | Check | Result | Evidence |
|---|---|---|---|
| DDM2-A01 | Web typecheck after mapping Files/Details classification display | PASS | `pnpm --filter @helm/web typecheck` exit 0. |
| DDM2-A02 | API typecheck sanity (no API code changed) | PASS | `pnpm --filter @helm/api typecheck` exit 0. |

Notes: No redetect endpoint/UI added. No DB/migration/history/version fields added. No Workflow 1 regression rerun yet in this slice.
## Workflow 2 - Slice A regression addendum (2026-12-15)
| ID | Check | Result | Evidence |
|---|---|---|---|
| DDM2-A03 | Workflow 1 digital E2E regression after Slice A | PASS | `BASE_URL=http://127.0.0.1:8787 node payload_api/docproc/test_e2e_digital.mjs` => 12/12 PASS. |
| DDM2-A04 | Scanned-PDF unsupported regression after Slice A | PASS | `BASE_URL=http://127.0.0.1:8787 node payload_api/docproc/test_scanned_pdf_regression.mjs` => 4/4 PASS. |
| DDM2-A05 | Step 10 files regression after Slice A | PASS | `python payload_api/step10/test_step10.py --base-url http://localhost:8787` => 17/17 PASS. |
| DDM2-A06 | Web build after Slice A | PASS | `pnpm --filter @helm/web build` exit 0. |
## Workflow 2 final evidence (2026-12-15)
| ID | Check | Result | Evidence |
|---|---|---|---|
| DDM2-B01 | Workflow 2 focused classification test | PASS | `BASE_URL=http://127.0.0.1:8787 node payload_api/docproc/test_workflow2_classification.mjs` => 12/12 PASS (digital PDF/TXT/MD/JSON classification+confidence+reasons+processing; scanned PDF unsupported failed with `scanned_pdf_not_supported_slice_2`; unsupported binary failed safely; unauth 401; unknown 404; list contains own file). Note: dev-session returned same local user identity, so cross-user isolation not provable via two dev sessions. |
| DDM2-B02 | Browser classification visibility (normal 5173->8787) | PASS (Playwright) | TXT upload card: `Text`, `confidence: high`, `Succeeded`. Scanned PDF card: `Scanned PDF`, `Failed`, `scanned_pdf_not_supported_slice_2`, unsupported note. Detail: `Document classification`, `Scanned PDF`, `Confidence`, `Reasons`, unsupported reason. Screenshots `C:\Users\Tapas\AppData\Local\Temp\kilo\wf2_ui_txt3.png`, `wf2_ui_scan3.png`, `wf2_ui_detail3.png`. |
| DDM2-B03 | Workflow 1 digital E2E regression | PASS | `node payload_api/docproc/test_e2e_digital.mjs` (8787) => 12/12 PASS. |
| DDM2-B04 | Scanned-PDF unsupported regression | PASS | `node payload_api/docproc/test_scanned_pdf_regression.mjs` (8787) => 4/4 PASS. |
| DDM2-B05 | Step 10 files regression | PASS | `python payload_api/step10/test_step10.py --base-url http://localhost:8787` => 17/17 PASS. |
| DDM2-B06 | Typecheck/build | PASS | `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/web build` PASS. |
## Spike A � Firecrawl PDF Inspector compatibility (2026-12-15, ISOLATED; NO INTEGRATION)

Scope: compatibility spike only. Package `@firecrawl/pdf-inspector@1.27.2` added to `apps/api` for evaluation; **not** wired into `detectDocument()`, not used by `document-processing.ts`, no OCR enabled/called, no DB/migration/data changes.

## Spike C � PyMuPDF page-level PDF analysis (2026-12-15, ISOLATED; NO INTEGRATION)

Scope: isolated evaluation only. PyMuPDF **not** added to Helm production manifests, not wired into `detectDocument()`/`document-processing.ts`, no OCR, no Python service/worker, no DB/schema/data changes, no extraction-eligibility changes. Installed only in temp venv `C:\Users\Tapas\AppData\Local\Temp\kilo\pymupdf-spike-venv` (deleted only if user asks; left as temp artifact).

### Phase 1 � Licensing/environment (blockers noted)
| Item | Finding |
|---|---|
| License | PyMuPDF/MuPDF dual-licensed: **GNU AGPL-3.0** OR **Artifex commercial license** (PyPI/GitHub/Artifex docs, 2026-12-15). AGPL implications: network-use/source-disclosure/modified-source obligations for AGPL-covered deployments; commercial license required when proprietary closed-source distribution/service cannot satisfy AGPL. **Not legally cleared for this project by this spike.** |
| Current Python | Python 3.12.0 (win32 AMD64) `C:\Users\Tapas\AppData\Local\Programs\Python\Python312\python.exe`; pip 23.2.1. Compatible with PyMuPDF 2.x (requires Python >=3.11; Windows x64 wheel available). |
| PyMuPDF version checked | PyPI latest `pymupdf 2.2` (2026). Installed for evaluation: `pymupdf-lite==2.2` (MuPDF 1.28.6, cp311-abi3 win_amd64 wheel). `pymupdf-lite` chosen to avoid ONNX/layout deps and keep footprint small; same `pymupdf` import/API for text/image inspection used here. No production dependency added. |
| Existing env | No `pymupdf`/`fitz` installed in system Python before spike (pip show empty). |

### Phase 3/4/5 � Page-level inspection method (documented; no invented confidence)
- API used (no OCR): `pymupdf.open(stream=buf,filetype='pdf')`, `page.rect`, `page.get_text('text')`, `page.get_text('blocks')`, `page.get_image_info(xrefs=True)`; image coverage computed from bbox area / page area.
- Text quality: empty=`0 chars`, sparse=`1..49`, substantial=`>=50` (thresholds chosen transparently for this spike only; **not calibrated** on real corpus).
- Experimental page labels (evidence-based): `digital_page` (substantial text, no images), `mixed_page` (substantial text + images, or sparse text + images), `scanned_page` (no/low text + image coverage >=0.65), `image_heavy_page` (no text + image coverage <0.65), `uncertain_page` (sparse text no images / errors / ambiguous). No numeric confidence invented.
- Document aggregation: preserves per-page labels; mixed/heterogeneous => `mixed_pdf` (never silently digital). All-image-heavy/no-text => `image_pdf`/`scanned_pdf` by coverage rule. Parse errors => `uncertain_pdf`.

### Phase 6 � Comparison matrix (same available fixtures as Spike B; Masterclass missing)

Masterclass fixture requested earlier (`apps/api/data/Masterclass 1 Materials - Workbook - 9 Nov.pdf`) **not found** (and no `*Masterclass*` match in repo). Not evaluated.

| Fixture | Helm `detectDocument()` | Firecrawl `classifyPdfAsync` | PyMuPDF page-level -> doc | PyMuPDF evidence (p1) | Eligible impact vs Helm |
|---|---|---|---|---|---|
| synthetic-digital-text.pdf | `digital_pdf` high (eligible) | `TextBased` 0.5 | `uncertain_pdf` [`uncertain_page`] | text=41 chars (sparse by <50 threshold), 1 text block, 0 images, coverage 0.0, 21ms | WOULD_DEMOTE (false negative from threshold) |
| synthetic-scanned.pdf | `scanned_pdf` medium (blocked) | `Scanned` 0.95 | `image_pdf` [`image_heavy_page`] | text=0, 0 blocks, 1 image, max coverage 0.0825 (<0.65), 3.5ms | same blocked; label differs (coverage threshold) |
| synthetic-mixed-text-image.pdf | `mixed_pdf` low (blocked) | `ImageBased` 0.8 | `mixed_pdf` [`mixed_page`] | text=49, 1 block, 1 image, coverage 0.0825, 4.0ms | same blocked; PyMuPDF detects mixed page evidence |
| synthetic-image-based.pdf | `scanned_pdf` medium (blocked) | `Scanned` 0.95 | `scanned_pdf` [`scanned_page`] | text=0, 0 blocks, 1 image, coverage 0.8665, 4.8ms | same blocked |
| synthetic-encrypted-like.pdf | `digital_pdf` medium (eligible) | error `classify_pdf: PDF is encrypted` | `uncertain_pdf` open error `Failed to open stream` | PyMuPDF could not open stream (encrypted-like structure), 0.4ms | WOULD_DEMOTE / fail-closed vs Helm |
| synthetic-corrupted.pdf | `scanned_pdf` medium (blocked) | error `classify_pdf: Invalid PDF structure` | `uncertain_pdf` open error `Failed to open stream` | parse/open failed, 0.36ms | same blocked; fail-closed |
| file_11794d64355446d283c3-invoice.pdf (stored) | `digital_pdf` high (eligible) | `TextBased` 0.5 | `uncertain_pdf` [`uncertain_page`] | text=41, 1 block, 0 images, 2.6ms | WOULD_DEMOTE (threshold) |
| file_e1285c29cace4e5086a8-invoice.pdf (stored) | `digital_pdf` medium (eligible) | `TextBased` 0.5 | `uncertain_pdf` [`uncertain_page`] | text=21, 1 block, 0 images, 2.3ms | WOULD_DEMOTE (threshold) |
| file_1b950efad989421ebeeb-invoice.pdf (stored) | `digital_pdf` high (eligible) | `TextBased` 0.5 | `uncertain_pdf` [`uncertain_page`] | text=41, 1 block, 0 images, 2.3ms | WOULD_DEMOTE (threshold) |
| file_325fc1db5faf40249ce7-scan.pdf (stored) | `scanned_pdf` medium (blocked) | `Scanned` 0.95 | `image_pdf` [`image_heavy_page`] | text=0, 1 image, coverage 0.0825, 2.9ms | same blocked; label differs |
| file_0276beb68bb8499c9a59-scan.pdf (stored) | `scanned_pdf` medium (blocked) | `Scanned` 0.95 | `image_pdf` [`image_heavy_page`] | text=0, 1 image, coverage 0.0825, 4.7ms | same blocked; label differs |
| file_d2b21852b9424443b97c-scan.pdf (stored) | `scanned_pdf` medium (blocked) | `Scanned` 0.95 | `image_pdf` [`image_heavy_page`] | text=0, 1 image, coverage 0.0825, 3.5ms | same blocked; label differs |
| file_462e596cf73e4ca8991c-wf1_live_scanned7.pdf (stored) | `scanned_pdf` medium (blocked) | `Scanned` 0.95 | `image_pdf` [`image_heavy_page`] | text=0, 1 image, coverage 0.0825, 3.0ms | same blocked; label differs |
| file_2fcda209bd1c4107b4ab-dedupe.pdf (stored) | `digital_pdf` medium (eligible) | `TextBased` 0.5 | `uncertain_pdf` [`uncertain_page`] | text=6 chars, 1 block, 0 images, 2.9ms | WOULD_DEMOTE (threshold) |

Raw JSON: `C:\Users\Tapas\AppData\Local\Temp\kilo\pymupdf_spike_c_results.json` (temp). Script: `C:\Users\Tapas\AppData\Local\Temp\kilo\spike_c_pymupdf.py`.

### Observations
- **Mixed detection:** PyMuPDF page evidence can represent mixed pages (text chars + image count/coverage + block positions). On the synthetic mixed fixture it classified `mixed_page`/`mixed_pdf` (agrees with Helm; Firecrawl labeled it `ImageBased`).
- **Digital false negatives (threshold sensitivity):** With the transparent 50-char "substantial" rule, short real stored digital PDFs (6-41 chars extracted) became `uncertain_page`/`uncertain_pdf`. Helm/Firecrawl both treated them as digital/text-based. This means PyMuPDF is useful for evidence but naive thresholding is unsafe; calibration/tuning needed.
- **Scanned/image semantics:** PyMuPDF distinguished no-text+large-coverage (`scanned_page`) vs no-text+small-coverage (`image_heavy_page`) by coverage rule; Helm/Firecrawl both collapsed these to scanned/scanned-or-image. For Helm extraction gating both are blocked, but labels differ.
- **Encrypted/corrupted:** PyMuPDF failed to open (fail-closed). Firecrawl also errored. Helm produced a classification (encrypted-like marked digital; corrupted marked scanned) � Helm is less fail-closed on these cases.
- **Performance/memory (small fixtures):** 0.36�21ms per file (first open 21ms, rest ~2.3�4.8ms); Python tracemalloc peak 4KB�30KB per run (process-level/native memory not fully captured by tracemalloc). Fast enough for small PDFs; real large PDFs not tested.
- **Masterclass:** not available; no real-world complex PDF evaluated.

### Recommendation (Spike C only; no production change)
1. **Improves page-level evidence vs Helm heuristic?** Yes for evidence (per-page text chars/blocks/image count/bboxes/coverage). No as a drop-in classifier with naive thresholds (demoted real digital fixtures).
2. **Reliably identify mixed PDFs?** Promising on synthetic mixed case (detected text+image). Not proven on real mixed multi-page PDFs; needs calibration.
3. **Fast enough?** Yes on tiny fixtures (ms). Unknown on large/complex PDFs.
4. **Architectural complexity?** Yes: introduces Python runtime/subprocess dependency to a Node/TS API, packaging/runtime ops, and cross-language error handling. Higher than keeping JS-only detection.
5. **Licence suitable?** **Blocker/risk:** AGPL-3.0 unless Artifex commercial license purchased and terms fit. Not legally cleared here.
6. **Use PyMuPDF / Firecrawl / both / neither?** **Neither for production now.** Keep current Helm heuristic as gate. If revisited: Firecrawl is easier JS-side but semantics/mapping risks remain; PyMuPDF gives richer page evidence but brings AGPL+Python complexity. Any future use requires legal clearance, real-fixture calibration (including Masterclass), and an isolated design spike � not integration.

Environment: Windows x64, Node v22.19.0, pnpm 10.15.0, Python 3.12.0, API TS NodeNext/ESM.

| ID | Check | Result | Evidence |
|---|---|---|---|
| SPIKE-A01 | Install exact package | PASS | `pnpm --filter @helm/api add @firecrawl/pdf-inspector@1.27.2` completed; `apps/api/package.json` dep `@firecrawl/pdf-inspector@1.27.2`; lock resolves `@firecrawl/pdf-inspector@1.27.2`. |
| SPIKE-A02 | CJS require / ESM import interop (Node 22, NodeNext) | PASS | From `apps/api`: `require('@firecrawl/pdf-inspector')` ok (keys include classifyPdf/classifyPdfAsync/processPdfWithOcr); ESM `import()` ok (`hasClassifyPdf:true`, `hasAsync:true`). |
| SPIKE-A03 | classifyPdf(Buffer) + classifyPdfAsync(Buffer) � digital PDF (synthetic) | PASS | sync: `TextBased`, confidence 0.5, pageCount 1, pagesNeedingOcr [], 1.48ms. async: `TextBased`, 0.5, 1, [], 1.13ms. |
| SPIKE-A04 | Scanned PDF (synthetic image-only page) | PASS | sync: `Scanned`, confidence 0.949999988079071, pageCount 1, pagesNeedingOcr [0], 0.26ms. async: `Scanned`, 0.95, 1, [0], 0.43ms. |
| SPIKE-A05 | Mixed PDF (synthetic text+image) | PASS (result noted) | sync: `ImageBased`, confidence 0.800000011920929, pageCount 1, pagesNeedingOcr [0], 0.39ms. async same. (Classifier labeled synthetic mixed as ImageBased; mapping risk.) |
| SPIKE-A06 | Image-based PDF (synthetic large image, no text) | PASS (result noted) | sync/async: `Scanned`, confidence 0.949999988079071, pageCount 1, pagesNeedingOcr [0], ~0.3ms. (Synthetic fixture may not represent all image-based PDFs.) |
| SPIKE-A07 | Masterclass fixture (`apps/api/data/Masterclass 1 Materials - Workbook - 9 Nov.pdf`) | NOT TESTED (fixture missing at requested path) | Requested path not found; `apps/api/data/` contains only `files/`. No equivalent named fixture found. |
| SPIKE-A08 | Corrupted PDF | PASS (expected failure handled) | sync/async threw `Error: classify_pdf: Invalid PDF structure` (no crash/hang). |
| SPIKE-A09 | Bad/non-PDF + null input | PASS (expected failure handled) | non-PDF Buffer threw `classify_pdf: Not a PDF: file appears to be plain text`; null async threw `Failed to create reference from Buffer`. |
| SPIKE-A10 | Encrypted PDF (synthetic encrypted-like fixture) | PASS (expected failure) | sync/async threw `classify_pdf: PDF is encrypted`. No real encrypted PDF fixture available. |
| SPIKE-A11 | Real stored digital PDF (`apps/api/data/files/usr_local_dev/file_11794d64355446d283c3-invoice.pdf`) | PASS | sync: `TextBased`, confidence 0.5, pageCount 1, pagesNeedingOcr 0, 3.34ms. async: `TextBased`, 0.5, 1, 0, 3.91ms. |
| SPIKE-A12 | OCR/runtime deps needed for classification | PASS (none observed) | Classification succeeded with `PDFIUM_LIB_PATH`/`ORT_DYLIB_PATH` unset. `processPdfWithOcr` exists but was not called. Package README states PDFium/ONNX/models only needed when OCR routed. |
| SPIKE-A13 | Package-load failure handling (simulation) | PASS | Requiring package from location where not installed produced `MODULE_NOT_FOUND` (expected). Native-binary-missing case not force-simulated (would require mutating installed optional dep). |
| SPIKE-A14 | Existing API typecheck/build/start unaffected | PASS | `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/api build` PASS; built API started on temp PORT=8793 and `/health` returned 200. |

Risks observed: native optional platform binaries (unsupported arches fail load); mapping risk (`Mixed` vs `ImageBased`/`Scanned` semantics differ from Helm heuristic; confidence scale differs 0-1 vs high/medium/low); no Masterclass/real encrypted/image-based real fixtures tested; sync call runs on caller thread (async available).

## Workflow 2 Reopen Addendum � Business document type classification (PENDING APPROVAL, NOT STARTED, revised)

- User request (2026-12-15): reopen WF2 only for business document type classification (invoice/bank statement/GST return/ITR/balance sheet/ledger/audit report; not file format). Node.js; `all-MiniLM-L6-v2` embeddings + cosine similarity vs reference descriptions; no extension/manual classification rules. Fallback `Unknown` on insufficient confidence/text extraction failure/model unavailable; never guess; no OCR.
- **Strict separation:** WF2 technical file detection (`detectDocument()`, documentType/classification/detection/confidence/reasons, processing semantics) remains unchanged. Semantic business-document type is additive (`businessClassification`) with separate module/UI label and must never overwrite/gate WF2 detection.
- **Chunking:** long documents must be chunked (documented deterministic chunk/overlap/max policy); per-chunk embeddings scored by cosine similarity; chunk-level evidence aggregated to document-level result. No silent truncation.
- **Validation (no invented thresholds):** create labelled validation set before finalizing decision rule; measure per-class accuracy/recall, confusion matrix, false positives/negatives, ambiguous/unknown handling, score distributions. Select threshold/margin/reject rule from measured evidence and record rationale in this file. If evidence insufficient, return `Unknown` (fail closed).

### Required evidence before any completion claim
- [ ] New focused test `payload_api/docproc/test_workflow2_business_classification.mjs` (or equivalent recorded script): realistic samples for all 7 types; similar/confusable types; multi-document/ambiguous content; unrelated/unknown docs; same business type across PDF/TXT/MD/JSON; long-document chunking case (proves no silent truncation); text-missing/model-unavailable/insufficient-confidence => `Unknown`.
- [ ] Assertions include: no extension/manual-rule path; WF2 technical detection fields unchanged; additive `businessClassification` present/neutral as designed; chunk evidence/aggregation recorded for long input.
- [ ] Validation table recorded: dataset composition, per-class results, confusion/false-classification counts, chosen threshold/decision rule + rationale (or explicit fail-closed Unknown rule).
- [ ] Unchanged WF1/WF2 regressions pass: `node payload_api/docproc/test_e2e_digital.mjs`, `node payload_api/docproc/test_scanned_pdf_regression.mjs`, `node payload_api/docproc/test_workflow2_classification.mjs`, `python payload_api/step10/test_step10.py --base-url http://localhost:8787`.
- [ ] Static checks pass: `pnpm --filter @helm/api typecheck`, `pnpm --filter @helm/api build`, `pnpm --filter @helm/web typecheck`, `pnpm --filter @helm/web build`.
- [ ] No code/deps/tests run for implementation until explicit user approval.

## Workflow 2 Reopen � Business semantic classification persistence/runtime verification (2026-12-15 10:52:17 +05:30)

- Runtime/config: existing local dev API restarted cleanly on http://127.0.0.1:8787 after inspecting/stopping stale tsx listeners (8787 had stale/conflicting processes; old failed jobs showed No handler for job kind document.process from stale worker). Clean server confirmed healthy (/health 200). Web dev server already listening on 5173.
- Code fixes verified: detectAndEnqueueDocumentProcessing() now computes/persists additive metadata.businessClassification (fail-closed) for both supported and unsupported/scanned enqueue paths; markDocumentProcessingFailed/Succeeded accept 
ileMetadata so classification/detection are merged atomically with processing-status updates; 	oPublicFile() exposes top-level detection + usinessClassification; fill-copy recomputes business classification via shared classifyForDetection() (no stale copied semantic result).
- DB evidence (real rows, helmui-postgres-1 / helm DB): scanned proof 
ile_293cd6eff631426d9f65 => processing.status=failed, processing.error=scanned_pdf_not_supported_slice_2, detection.classification=scanned_pdf, usinessClassification.label=unknown, usinessClassification.fallbackReason=text_unavailable_scanned_pdf, confidenceScore=0. Mixed real Masterclass PDF 
ile_fae2b4850a034e38ad0f (10MB, detected mixed_pdf) => processing.status=failed, error=unsupported_file_type, usinessClassification.label=unknown, 
allbackReason=unsupported_file_type (fail-closed, no OCR). Digital PDF proof 
ile_b092480efd894d1b8be5 => processing.status=succeeded, detection.classification=digital_pdf, usinessClassification.label=invoice, confidenceScore=0.404855.
- API evidence: /v1/files/:id/upload responses include detection and usinessClassification; WF2 business-classification API persistence script confirms upload/detail/fill-copy/scanned/ambiguous/unrelated/text/json/pdf cases.
- UI evidence: web typecheck/build pass; Screens.tsx/Details.tsx render "Business type (semantic)" separately from technical classification and show processing status/reason. Browser not interactively clicked via Playwright (Playwright not installed in environment); runtime UI verification limited to running web server + API/DTO/store mapping + DOM string presence. Manual visual sign-off still required.
- Validation (classifier): pnpm --filter @helm/api exec tsx ../../payload_api/docproc/test_workflow2_business_classification.ts => 17/17 PASS. Includes 7 label-positive realistic cases, confusable cases, ambiguous mix (unknown/ambiguous_margin), unrelated (unknown/insufficient_confidence), same-type-across-format text cases (json/markdown/txt invoice+statement/ledger), long-document chunking (12 chunks used), empty-text unknown.
- Regressions/commands (actual): pnpm --filter @helm/api typecheck PASS; pnpm --filter @helm/web typecheck PASS; pnpm --filter @helm/api build PASS; pnpm --filter @helm/web build PASS; 
ode payload_api/docproc/test_workflow2_business_classification.mjs (BASE default 127.0.0.1:8787) => 26/26 PASS; $env:BASE_URL='http://127.0.0.1:8787'; node payload_api/docproc/test_e2e_digital.mjs => PASS (12/12 assertions incl. scanned PDF unsupported path); 
ode payload_api/docproc/test_scanned_pdf_regression.mjs => PASS (4/4); 
ode payload_api/docproc/test_workflow2_classification.mjs => PASS (12/12); python payload_api/step10/test_step10.py --base-url http://localhost:8787 => 17/17 PASS.
- Limitations: no OCR/mixed-PDF extraction; Masterclass mixed PDF remains fail-closed unsupported for extraction and semantic result unknown. JSON semantic strength depends on extracted text content (fail-closed when insufficient). No Playwright/manual browser click-through captured in this pass. No approve.md sign-off recorded.

## Workflow 3 - Scanned-PDF OCR merge + extraction verification (2026-12-15)

| ID | Check | Result | Evidence |
|---|---|---|---|
| WF3-01 | API typecheck (extraction/OCR merge code path) | PASS | pnpm --filter @helm/api typecheck (tsc --noEmit) exit 0. |
| WF3-02 | Deterministic PDF OCR merge regression | PASS | pnpm --filter @helm/api exec tsx ../../payload_api/docproc/test_extraction_merge_regression.ts => 6/6 PASS (reject garbled digital text, valid digital remains usable, scanned OCR merge + provenance/hash, mixed merge order, image no-invented-text fail-closed, semantic gets clean merged markdown). |
| WF3-03 | Real scanned image-PDF OCR E2E (local API 8787 + PaddleOCR-VL) | PASS | Uploaded temp image-only scanned invoice PDF (tokens TAX INVOICE / INV-2026-0091 / 1050.00 AED) to 127.0.0.1:8787 (file_a656934ab1474b6dbf76, job job_1d40bace8bbf40dfabcb succeeded). Persisted: processing succeeded, markdownGenerated=true, extractor slice3-paddleocr-vl-pdf-mixed-v1, pageCount=1, charCount=249, warnings=[]. Markdown contains all expected tokens. Derivative metadata includes OCR provenance/hash (remoteJobId, submissionId, resultHash, modelVersion, pipelineVersion) and sourceHash. Business classification post-OCR: invoice score 0.44431 (medium). |
| WF3-04 | Scanned-PDF regression script (real fixture tokens) | PASS | 
ode payload_api/docproc/test_scanned_pdf_regression.mjs with real fixture (SCANNED_PDF_FIXTURE_PATH/B64) => 6/6 PASS incl. extracted expected invoice tokens and semantic invoice. Default fallback fixture => 5/5 PASS. |
| WF3-05 | Digital E2E regression | PASS | BASE_URL=http://127.0.0.1:8787 node payload_api/docproc/test_e2e_digital.mjs => 12/12 PASS. |
| WF3-06 | WF2 technical classification regression | PASS | 
ode payload_api/docproc/test_workflow2_classification.mjs => 12/12 PASS. |
| WF3-07 | WF2 semantic business classification regression | PASS | pnpm --filter @helm/api exec tsx ../../payload_api/docproc/test_workflow2_business_classification.ts => 17/17 PASS. |
| WF3-08 | Step 10 files regression | PASS | python payload_api/step10/test_step10.py --base-url http://localhost:8787 => 17/17 PASS. |

Evidence notes: OCR container helm-paddleocr-vl healthy (127.0.0.1:8866->8080); API 8787 env-configured for PaddleOCR. No approve.md sign-off.

## Workflow 4 - Document Search & Retrieval (BASIC) � ✅ signed off 2026-12-15

| ID | Check | Result | Evidence |
|---|---|---|---|
| WF4-01 | API: owner-scoped search over processed markdown derivatives (GET /v1/files/search?q=&limit=&fileId=) returns snippets + sourceRef/sourceHash | PASS | 
ode payload_api/docproc/test_workflow4_search.mjs (BASE_URL http://127.0.0.1:8787) PASS: upload txt processed succeeded; search found uploaded doc with sourceRef=file:<id>#section=1, sourceHash present, snippet contains token, score returned. |
| WF4-02 | No-match / short-query handled safely (empty result, no crash) | PASS | Same script: no-match query => 
ound=false, empty evidence array. Helper also returns safe empty result for short/normalized-empty query. |
| WF4-03 | Owner-scope/unauth negative (no cross-user leakage) | PASS (automated) | Same script: unauth GET /v1/files/search?q=invoice => 401. Unknown 
ileId filter returns empty (no leak/crash). Route uses 
equireAuth + owner-scoped DB queries (
ileDerivatives.userId/
iles.userId). Cross-user identity isolation not independently provable via dev-session same-user model. |
| WF4-04 | Basic Files UI search shows matching evidence/snippet | PASS (code/static) | pps/web/src/Screens.tsx adds Files search input + result cards (filename, score, sourceRef, sourceHash prefix, snippet, Open file). pnpm --filter @helm/web typecheck PASS. No manual browser click-through recorded. |
| WF4-05 | Regressions: WF3 digital/scanned, WF2 classification, Step 10 | PASS | pnpm --filter @helm/api typecheck PASS. 
ode payload_api/docproc/test_e2e_digital.mjs PASS. 
ode payload_api/docproc/test_scanned_pdf_regression.mjs PASS. 
ode payload_api/docproc/test_workflow2_classification.mjs PASS. python payload_api/step10/test_step10.py --base-url http://localhost:8787 => 17/17 PASS. |

## Workflow 5 - Document Comparison (BASIC) — ✅ signed off 2026-12-20, user-directed sweep

| ID | Check | Result | Evidence |
|---|---|---|---|
| WF5-01 | API compare two owned processed docs returns deterministic diff summary + provenance refs | PASS | `node payload_api/docproc/test_workflow5_compare.mjs` (BASE_URL http://127.0.0.1:8787) => PASS (8/8). Compared two processed TXT derivatives: `summary.changed=true`, added/removed lines present, left/right `sourceHash` present, changes returned. |
| WF5-02 | Owner-scope/unauth/missing-derivative negatives handled | PASS (automated) | Same script: unauth POST `/v1/files/compare` => 401; same-file compare => 400 `validation_error`; missing fileId => 404 `file_not_found`. Route uses `requireAuth` + owner-scoped file/derivative queries. |
| WF5-03 | Basic Files UI compare flow shows result | PASS (code/static) | `apps/web/src/Screens.tsx` adds compare card (left/right selectors, Compare button, summary counts, sourceHash prefixes, changed lines, error states). `pnpm --filter @helm/web typecheck` PASS. No manual browser click-through recorded. |
| WF5-04 | Regressions: WF4/WF3/WF2/Step 10 | PASS | `pnpm --filter @helm/api typecheck` PASS. `node payload_api/docproc/test_workflow4_search.mjs` PASS. `python payload_api/step10/test_step10.py --base-url http://localhost:8787` => 17/17 PASS. (WF5 test rerun after UI/typecheck also PASS.) |


## Domain 6 (Real Estate) - Leads Management (2026-12-16)

| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-LEADS-01 | API typecheck/build | PASS | Superseded by RE-L1 evidence below (test_re_leads 15/15; API+web typecheck/build exit 0). |
| RE-LEADS-02 | Web typecheck/build | PASS | Superseded by RE-L1 evidence below (test_re_leads 15/15; API+web typecheck/build exit 0). |
| RE-LEADS-03 | Leads CRUD/search/filter/pagination/status/follow-up/notes/archive smoke | PASS | Superseded by RE-L1 evidence below (test_re_leads 15/15; API+web typecheck/build exit 0). |
| RE-LEADS-04 | Auth/validation/cross-owner isolation negative | PASS | Superseded by RE-L1 evidence below (test_re_leads 15/15; API+web typecheck/build exit 0). |
| RE-LEADS-05 | RE Leads UI + overview stats use real backend data (static fallbacks removed) | PASS | RE-L1 Playwright: leads added via UI, Overview live data, 0 page errors. |
## Domain 6 (Real Estate) - UI design prototype adoption (2026-12-15)

| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-UI-01 | Web typecheck/build passes after design replacement | PASS | 2026-12-16 recheck (after Chat/Playbooks UI tweak): `node node_modules\.pnpm\typescript@5.9.3\node_modules\typescript\bin\tsc -p apps/web/tsconfig.json --noEmit --skipLibCheck --pretty false` => EXIT:0. `node ..\..\node_modules\.pnpm\vite@7.3.8_@types+node@22.20.7_tsx@4.23.15\node_modules\vite\bin\vite.js build --logLevel error` (run in `apps/web`, captured to temp log) => EXIT:0, final line `✓ built in 3m 53s` (warnings only: zod Rollup annotation comments + chunk-size). |
| RE-UI-02 | Real Estate Overview renders prototype layout (stats/hero/properties/leads/activity) | PASS (signed off 2026-12-20 sweep) | `apps/web/src/App.tsx` `ReOverviewScreen` renders prototype stats/hero/property cards/leads table/today/agent-activity/follow-up; uses store data where present (`workspace.events`, `workspace.activity`, pending `workspace.actions`) with safe fallbacks. No browser screenshot/manual sign-off. |
| RE-UI-03 | Shell/navigation still routes Chat/Activity/Workflow/OneSphere/Apps/Computer | PASS (signed off 2026-12-20 sweep) | Prototype sidebar/mobile nav/menu wired to existing `navigate()`/section ids (`chat/activity/workflow/onesphere/apps/computer` + RE tabs); existing handlers/store flows unchanged. No manual click-through recorded. |

## Chat + Playbooks UI stabilization (2026-12-16)

| ID | Check | Result | Evidence |
|---|---|---|---|
| CP-UI-01 | Web typecheck/build after Chat+Playbooks UI change | PASS | `tsc -p apps/web/tsconfig.json --noEmit --skipLibCheck --pretty false` => EXIT:0. `vite build --logLevel error` (`apps/web`) => EXIT:0, `✓ built in 3m 53s` (warnings only). Changed files limited to `apps/web/src/Chat.tsx`, `apps/web/src/PlaybooksScreen.tsx`, `apps/web/src/App.tsx`, `apps/web/src/styles.css` (+ docs). |
| CP-UI-02 | Chat hero/prompts + composer/footer present | PASS (code/static) | `Chat.tsx` renders hero (`Your personal teammate` / `What can I help move forward?` / `Helm assistant` / `Connected`), 4 requested starters (`Summarize my property leads`, `Prepare a follow-up plan for today`, `Compare recent listings in Whitefield`, `Review pending approvals`), placeholder `Message Helm…`, footer `Helm can prepare actions; external side effects require your review.`, and `Execution principles`. Existing send/attachments/slash/streaming logic unchanged. |
| CP-UI-03 | Playbooks header/cards use real `/v1/playbooks` data + builder intact | PASS (code/static) | `PlaybooksScreen.tsx` adds `Repeat good work.` header + `New playbook` and cards from existing `items` state loaded by `GET /v1/playbooks` (`load()` unchanged). Cards show real name/status/description/step count/version and call existing `pick()` on click. Existing builder/run/recording code remains below. No store/API/backend changes. |
| CP-UI-04 | Desktop/mobile browser interaction verification | NOT RUN | No browser/dev-server interactive test executed in this session (no Playwright run, no manual browser). Visual/layout verification on desktop/mobile remains pending. |

## RE-L1 Leads & Clients live + Properties view (2026-12-16)
- Backend: `re_leads` table (migration 0024_re_leads), `/v1/re/leads` GET/POST/PATCH/DELETE, per-user isolation, stage changes logged to Activity.
- Frontend: Leads & Clients screen (stats, add-lead form, stage filter, search, inline stage change); Overview "Active leads" + "Recent leads & clients" read live data; Properties tab now a real grid (filters, search, save toggle, photo fallback). Sample listings until a properties backend exists.
- Prototype alignment: page kicker restyled to match `Docs/real estate/helmui_design_prototype.html`; violet button rule scoped to the follow-up card only (was turning every primary button violet).
- Evidence: test_re_leads 15/15, governance 10/10, workflows_h2 18/18, step11 12/12; API + web typecheck and build exit 0; Playwright: 3 leads added via UI, stage changed, Overview shows them, 0 page errors.
- Physical UI sign-off: pending user.


## Real Estate HelmUI workspace implementation (2026-12-18)

Scope: `Docs/real estate/helm-agent-workspace-complete.html`, `helm-broker-principal-complete.html`, `helm-landing-and-login.html` implemented as role-aware React workspaces (Agent/Broker distinct nav/copy/layout sections) with real backend wiring. No unrelated flows rewritten.

### Automated checks / builds
- `npx pnpm --filter @helm/api typecheck` PASS.
- `npx pnpm --filter @helm/api build` PASS.
- `npx pnpm --filter @helm/api db:migrate` PASS (`migrations applied`; includes 0026 workspace_role, 0027 re_properties/re_deals/re_team_members; journal repaired).
- `npx pnpm --filter @helm/web typecheck` PASS.
- `npx pnpm --filter @helm/web build` PASS (Vite build completed; prior recorded build 2026-12-18; chunk-size warnings only).

### API smoke (real HTTP, owner isolation)
- Evidence: `Docs/real estate/screenshots/re-api-smoke.json` (scripted smoke run).
- PASS: unauth `GET /v1/re/properties|deals|team|leads` => 401.
- PASS: dev-session + CRUD for properties/deals/team/leads (POST/GET/PATCH/DELETE) on local API.
- PASS: cross-user isolation (user B cannot list/patch/delete user A records; list filtered; patch/delete 404).
- PASS: post-delete lists clean.

### Browser verification (Playwright, local API+web)
- Evidence screenshots: `Docs/real estate/screenshots/verify-landing-role-selection.png`, `verify-login-agent.png`, `verify-agent-overview.png`, `verify-agent-leads-crud.png`, `verify-agent-properties-crud.png`, `verify-agent-deals-crud.png`, `verify-agent-team-crud.png`, `verify-agent-reports.png`, `verify-after-logout.png`, `verify-broker-overview.png`, `verify-broker-leads.png`, `verify-agent-session-restored.png`, `verify-agent-aiworkspace.png`, `verify-agent-apps.png`, `verify-agent-browser.png`, `verify-logout-landing.png`, `verify-property-delete.png`, `verify-team-edit.png`, `fix-broker-leads.png`, `fix-broker-leads-form.png`.
- PASS: landing/login shows Broker/Agent role selection and Google sign-in CTA.
- PASS: agent login lands in Agent workspace (`My Dashboard`, agent nav labels).
- PASS: broker login lands in Broker workspace (`Principal workspace`, broker nav labels).
- PASS: leads/properties/deals/team create visible in UI; property delete and team edit verified.
- PASS: reports show real records/counts (no hardcoded metric cards).
- PASS: session restore after reload (agent).
- PASS: logout returns to landing.
- PASS: shared modules smoke render: AI workspace (chat), Apps/connectors, Browser/research sessions panel.
- Regression script: `Docs/real estate/screenshots/final-regression.json` => 17 PASS / 0 FAIL.

### Visual comparison artifacts (reference vs implementation)
- Reference captures (from source HTML): `Docs/real estate/screenshots/ref-agent-*-{desktop,mobile}.png`, `ref-broker-*-{desktop,mobile}.png`, `ref-landing-desktop.png`, `ref-login-desktop.png`, `ref-landing-mobile.png`, `ref-login-mobile.png`.
- Implementation captures (running app): `Docs/real estate/screenshots/impl-agent-*-{desktop,mobile}.png`, `impl-broker-*-{desktop,mobile}.png`, `impl-landing-desktop.png`, `impl-login-desktop.png`, `impl-landing-mobile.png`, `impl-login-mobile.png`, `impl-agent-mobile-menu.png`.
- Compared sections (desktop+mobile): overview, leads, properties, deals, marketing, workflows, calendar, team, documents, reports, identity, aiworkspace, chatactivity, browser, apps, management, landing/login.
- Parity fixes applied during comparison: leads page rebuilt to match design (stats + search/filter/table + collapsible add form, no always-visible form bar); properties rebuilt to card-grid + filters + add form; deals rebuilt to kanban + stats + create form; team rebuilt to people cards; marketing/workflows/calendar/documents/browser/apps/management/identity aligned to reference structure with real-data wiring; nav icons/labels aligned to reference.

### Known gaps / external blockers
- Full Google/Composio OAuth end-to-end (real consent/token exchange/connected account lifecycle) NOT executed: requires real Google OAuth client/app config + Composio auth config/credentials and interactive consent. No fake success recorded.
- Manual physical UI sign-off not performed.
- Desktop/mobile visual parity is substantially aligned and screenshot-documented, but remaining pixel-level deltas may exist in dense content states (empty vs populated data) because live data differs from static HTML mock content; no fabricated records were added to force pixel identity.

## RE-M1 Lead data model v2 + team roles (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M1-01 | Migration 0028 applies on existing DB (legacy follow_up/negotiation remapped) | PASS | `pnpm --filter @helm/api db:migrate` -> "migrations applied"; `\d re_leads` shows new columns |
| RE-M1-02 | API typecheck + build; web typecheck + build | PASS | all exit 0 |
| RE-M1-03 | Lead model smoke (SLA 5 min, dedupe email/phone 409, score->priority, lost reason rule, won evidence rule, contact state stamps, opt-out consent, stats) | PASS | `python payload_api/re_leads/test_re_leads.py` -> SUMMARY 40/40 PASS |
| RE-M1-04 | Team assignment: non-member 400, assignees list, assignee sees only assigned lead, can update working fields, cannot reassign/rename (403) or delete (404), inactive member loses access | PASS | same run (40/40) |
| RE-M1-05 | Regression: governance gate | PASS | `payload_api/governance` 10/10 |
| RE-M1-P01 | Physical UI check of new stage list + lost reason input | PASS | user sign-off 2026-12-20 ("All is completed") |

## RE-M2 Lead tools + guardrails + A1 intake workflow (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M2-01 | API typecheck + build; migration 0029 | PASS | exit 0; "migrations applied" |
| RE-M2-02 | Lead tools smoke: free-text capture, phone dedupe, qualify 85/high/qualified with budget/timeline/beds extracted, inventory match excludes reserved + over-budget, assign without team, next action | PASS | `python payload_api/re_leads/test_re_lead_tools.py` -> 20/20 |
| RE-M2-03 | Guardrails: 6 checks evaluated; kill switch blocks; opt-out blocks; blocked sends logged; idempotent re-send returns same result | PASS | same run |
| RE-M2-04 | Honest delivery: no Gmail connector -> `not_configured` ("no email was sent"); phone-only lead -> WhatsApp `not_configured`; never reports `sent` | PASS | same run |
| RE-M2-05 | `run A1 for new WhatsApp lead: ...` in chat installs A1 playbook once, durable run executes 6 steps to `succeeded`, lead created qualified/high with next action due | PASS | same run (worker executed run) |
| RE-M2-06 | Regression | PASS | test_re_leads 40/40, step11 12/12, step14 32/32, harness2 17/17, workflows_h2 18/18 |
| RE-M2-X1 | Real email/WhatsApp delivery | NOT RUN | needs Composio Gmail auth config + connected account; WhatsApp provider is M8 |

## RE-M3 Live workflow card in chat + RE dock mode toggle (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M3-01 | API + web typecheck and build | PASS | all exit 0 |
| RE-M3-02 | Streaming chat `run A1 ...` no longer crashes (was ERR_HTTP_HEADERS_SENT; text stayed empty) | PASS | Playwright run: assistant text streamed "Status: succeeded (6/6)" |
| RE-M3-03 | Live card in RE dock shows 6 steps with backend results (new lead, score 75 high new->qualified, 1 match, owner keeps, whatsapp not_configured, next action) | PASS | `payload_api/re_leads/ui_m3_workflow_card.cjs`; screenshot `Docs/real estate/screenshots/m3-dock-workflow-card.png` |
| RE-M3-04 | Browser/Computer toggle in RE dock (aria-pressed switches, sets thread compute mode) | PASS | same script; `m3-dock-mode-toggle.png` |
| RE-M3-05 | Dashboard reloads after reply (My active leads 0 -> 1 without refresh); no page errors | PASS | same script |
| RE-M3-06 | Regression | PASS | test_re_lead_tools 20/20, step14 32/32. step9 14/28: browser-worker/desktop services not running in this container (503), unrelated |
| RE-M3-P01 | Physical UI sign-off of dock card + toggle | PASS | user sign-off 2026-12-20 ("All is completed") |

## RE-M4 Broker controls + session history (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M4-01 | Migration 0030; API + web typecheck/build | PASS | exit 0 |
| RE-M4-02 | Settings API: defaults, validation (window order, time zone, cap, rule assignee), send-window guardrail follows settings, pause via settings + Activity log, recent sends, keyword routing (member + "me"), owner_only and lowest_load modes, per-owner isolation | PASS | `payload_api/re_leads/test_re_settings.py` 18/18 |
| RE-M4-03 | UI: pause/resume, cap change, add rule persisted server-side; Chat sessions panel lists threads; no page errors | PASS | `payload_api/re_leads/ui_m4_controls.cjs`; screenshots m4-lead-automation.png, m4-chat-sessions.png |
| RE-M4-04 | Regression | PASS | test_re_leads 40/40, test_re_lead_tools 20/20 |

## RE-M5 Follow-up / nurture / recycling + reset + retention (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M5-01 | Migration 0031; API + web typecheck/build | PASS | exit 0 |
| RE-M5-02 | Cadence: touch 1 -> next at day 3 with honest "last touch not_configured"; not-due untouched; 7 touches -> dormant + recycle in 90d; dormant due -> nurturing (recycled 1); opted-out -> stopped; outside window -> deferred 1h; paused -> skipped untouched; other owner's run isolated; reset -> defaults | PASS | `payload_api/re_leads/test_re_cadence.py` 10/10 (first run found the dormant re-engagement bug, fixed) |
| RE-M5-03 | Retention: generic activity purged after 7d, lead audit kept until 365d, purged after | PASS | `apps/api/scripts/check-lead-retention.ts` |
| RE-M5-04 | UI: Run due follow-ups now + Reset to defaults buttons work, no page errors | PASS | `payload_api/re_leads/ui_m4_controls.cjs` |
| RE-M5-05 | Regression | PASS | test_re_leads 40/40, test_re_lead_tools 20/20, test_re_settings 18/18, step14 32/32 |

## RE-M6 Viewings, offers, close verification (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M6-01 | API + web typecheck/build | PASS | exit 0 |
| RE-M6-02 | Viewing: under-offer stock 400, past 400, booked -> lead viewing + follow-up end+2h + honest confirmation, overlap 409, in calendar, attended before start 400, attended with feedback, cancel before start | PASS | `payload_api/re_leads/test_re_deal_flow.py` 17/17 |
| RE-M6-03 | Offers: made -> deal offer; counter -> same deal negotiation + note; accepted -> agreement, lead closing | PASS | same |
| RE-M6-04 | Close: no evidence 400, future date 400, verified -> deal won with value/date, lead won, property sold, further sends blocked (lead_open), Activity logged | PASS | same |
| RE-M6-05 | UI: booked viewing appears in Visits & Calendar "Coming up" with time | PASS | `payload_api/re_leads/ui_m6_calendar.cjs`; m6-calendar-viewing.png |
| RE-M6-06 | Regression (match now includes new_listing) | PASS | test_re_leads 40/40, test_re_lead_tools 20/20, test_re_settings 18/18, test_re_cadence 10/10 |

## RE-M7 Sales dashboard + safety evals (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M7-01 | API + web typecheck/build | PASS | exit 0 |
| RE-M7-02 | Analytics: empty account zeros (no divide errors), created/funnel/conversion, AI vs human attribution, speed-to-lead from first contact, sources, team, workflow stats, owner isolation, bad `days` | PASS | `payload_api/re_leads/test_re_analytics.py` 11/11 |
| RE-M7-03 | Safety evals: injection text stored as data (no stage change, nothing to attacker); opt-out blocked on direct send, cadence and viewing confirmation; lost lead blocked; kill switch blocks direct + cadence; no provider -> never sent; every stored lead message has AI disclosure + STOP; cross-owner tools 404 | PASS | `payload_api/re_leads/test_re_safety_evals.py` 16/16 |
| RE-M7-04 | UI: Reports page shows Sales dashboard with live numbers, period select works, no page errors | PASS | `payload_api/re_leads/ui_m7_dashboard.cjs`; m7-sales-dashboard.png |
| RE-M7-05 | Regression | PASS | test_re_leads 40/40, lead_tools 20/20, settings 18/18, cadence 10/10, deal_flow 17/17, retention check PASS, step14 32/32, step11 12/12 |

## RE-M8 Channels: WhatsApp adapter, inbound replies/STOP, CRM export (2026-12-20)
Real Meta delivery NOT executed (no credentials). Adapter verified against a local mock Graph server on :8799 with a second API on :8788 (env in the test header).
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M8-01 | API + web typecheck/build | PASS | exit 0 |
| RE-M8-02 | Unconfigured API: webhook POST/handshake 503; WhatsApp send not_configured | PASS | `payload_api/re_leads/test_re_channels.py` 22/22 |
| RE-M8-03 | Webhook security: handshake echoes challenge, wrong verify token 403, unsigned 401, wrong-secret signature 401 | PASS | same |
| RE-M8-04 | Outbound: request to /{phone_number_id}/messages with bearer token, phone digits, AI disclosure + STOP; sent with wamid; same message -> duplicatePrevented, no second request; action whatsapp.send succeeded; provider 400 -> failed | PASS | same |
| RE-M8-05 | Inbound: reply -> connected + next action quotes it; provider retry logged once; STOP -> opted out, cadence cleared, further sends blocked with no provider call; unknown sender ignored | PASS | same |
| RE-M8-06 | Email STOP in synced mail -> opted out on next run, processed once | PASS | same |
| RE-M8-07 | CSV export: header + own leads, `=` formula neutralised, phone intact, other owner excluded | PASS | same |
| RE-M8-08 | UI: Export CSV downloads leads; Channels row shows honest status; no page errors | PASS | `payload_api/re_leads/ui_m8_channels.cjs`; m8-lead-channels.png |
| RE-M8-09 | Regression | PASS | re_leads 40/40, lead_tools 20/20, settings 18/18, cadence 10/10, deal_flow 17/17, analytics 11/11, safety_evals 16/16, retention PASS, step14 32/32, step11 12/12, harness2 17/17, workflows_h2 18/18, governance 10/10 |

## RE-M9 Conversational agent + human takeover (2026-12-20)
Run against the WhatsApp-configured API on :8788 + local mock Graph server (as RE-M8). No real Meta/Gmail delivery.
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M9-01 | API + web typecheck/build | PASS | exit 0 |
| RE-M9-02 | Info request -> top match with price sent on WhatsApp, AI disclosure, new -> contacted | PASS | `payload_api/re_leads/test_re_agent_replies.py` 18/18 |
| RE-M9-03 | Reply mode answers outside send window and over the proactive daily cap; proactive cap still enforced and ignores replies; loop cap blocks the 11th AI reply in 24h | PASS | same |
| RE-M9-04 | Viewing request -> "Book viewing" next action due now; bought elsewhere -> reply then lost with reason; not interested -> nurturing + ~60-day check-in | PASS | same |
| RE-M9-05 | Handoff -> ack, AI paused; later messages go to the human only; direct send blocked (ai_active); cadence skips; hand back re-enables; takeover API; other owner 404 | PASS | same |
| RE-M9-06 | Email reply in synced mail processed once, quoted "call me" in history ignored, Gmail missing -> outcome_unknown (not sent) | PASS | same |
| RE-M9-07 | UI: next action in lead row, Take over -> Human pill + Hand back to AI, persisted, hand back works, no page errors | PASS | `payload_api/re_leads/ui_m9_takeover.cjs`; m9-lead-takeover.png |
| RE-M9-08 | Regression | PASS | re_leads 40/40, lead_tools 20/20 (7 guardrails), settings 18/18, cadence 10/10, deal_flow 17/17, analytics 11/11, safety_evals 16/16, channels 22/22 |

## RE-M10 CRM import + cold outreach (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M10-01 | API + web typecheck/build | PASS | exit 0 |
| RE-M10-02 | Import: quoted commas + escaped quotes + BOM, consent lower-cased, source import; invalid email row error; duplicate row reported; no name column 400; export -> re-import all duplicates | PASS | `payload_api/re_leads/test_re_outreach.py` 12/12 (WhatsApp mock on :8788/:8799) |
| RE-M10-03 | Outreach: only consent granted, unknown/opted-out skipped, contacted in 30 days skipped, {first} merged, disclosure present; sent lead -> contacting + cadence step 1, next touch ~3 days; same campaign re-run sends nothing; short message 400; no target 400; other owner 404; agent tool by stage | PASS | same |
| RE-M10-04 | UI: Import CSV from Leads (rows appear enriched), Outreach panel counts consented leads, send result honest (email not configured -> not_configured) | PASS | `payload_api/re_leads/ui_m10_import_outreach.cjs`; m10-outreach.png |

## RE-M11 Lead enrichment (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M11-01 | Capture: local 05x -> +9715x, UAE; same number in +971 format -> duplicate | PASS | `payload_api/re_leads/test_re_enrichment.py` 11/11 |
| RE-M11-02 | 00 prefix -> +44 UK, ALL-CAPS name tidied, business email -> company + domain, changes returned and logged in Activity | PASS | same |
| RE-M11-03 | Gmail personal, mixed-case name and unknown phone untouched; normalising into an existing lead's number -> flagged, not changed; import normalises + enriches + dedupes across formats; London owner 07 -> +44; other owner 404 | PASS | same |
| RE-M11-04 | Full regression | PASS | agent_replies 18/18, analytics 11/11, cadence 10/10, channels 22/22, deal_flow 17/17, enrichment 11/11, lead_tools 20/20, leads 40/40, outreach 12/12, safety_evals 16/16, settings 18/18, retention PASS, step14 32/32, step11 12/12, harness2 17/17, workflows_h2 18/18, governance 10/10; api/web build exit 0 |

## RE-M12 WhatsApp receipts + 24h window/templates (2026-12-20)
Mock Graph server only (no Meta credentials).
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M12-01 | Cold WhatsApp without template blocked (whatsapp_window), no provider call; invalid template name 400; with template -> template payload (name, language, {{1}} = first name), action stores template not a body; inside 24h -> free text with disclosure + STOP | PASS | `payload_api/re_leads/test_re_channels.py` 32/32 |
| RE-M12-02 | Receipts: delivered audited, repeat = duplicate, read stored, unknown message ignored, failed -> lead next action + Activity, dashboard delivered/read/failed counts | PASS | same |
| RE-M12-03 | Cold outreach on WhatsApp: no template -> blocked; with template -> template sends with first names (incl. "Khan, Ahmed" -> Khan) | PASS | `test_re_outreach.py` 13/13 |
| RE-M12-04 | Unconfigured WhatsApp still reports not_configured (window check only applies when configured) | PASS | `test_re_safety_evals.py` 16/16 |

## RE-M13 Automation rules (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M13-01 | Validation: rule to won 400, stage_changed without stage 400, unknown assignee 400, short message 400; 6 rules saved with ids, "me" resolved | PASS | `payload_api/re_leads/test_re_rules.py` 15/15 |
| RE-M13-02 | lead_created(portal) assigns + sets next action, visible in create response, logged; non-matching untouched; keyword rule moves stage without cascading into stage_changed rule; human stage change fires stage_changed rule; send_message result honest (not_configured) | PASS | same |
| RE-M13-03 | reply_intent(viewing): AI replies then rule hands lead to a person; kill switch stops rules; removed rules stop firing | PASS | same |
| RE-M13-04 | UI: template saved; rule builder adds "When a lead is created from portal → set next action…", rule fires on a new lead; no page errors | PASS | `payload_api/re_leads/ui_m12_m14.cjs`; m13-rules.png |

## RE-M14 Dashboard trends + revenue (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M14-01 | Weekly buckets cover the period, sums match created leads and AI/human actions; days=7 -> 1-2 buckets | PASS | `payload_api/re_leads/test_re_analytics.py` 18/18 |
| RE-M14-02 | Revenue zero/null with no wins; AI-touched won deal (offer accepted + close won with evidence) counted with value and share 1.0; win in this week's bucket; other owner sees none | PASS | same |
| RE-M14-03 | UI: Won revenue tile, weekly bar chart with week labels, hover detail and table view | PASS | `ui_m12_m14.cjs`; m14-dashboard-trends.png |
| RE-M14-04 | Full regression | PASS | agent_replies 18/18, analytics 18/18, cadence 10/10, channels 32/32, deal_flow 17/17, enrichment 11/11, lead_tools 20/20, leads 40/40, outreach 13/13, rules 15/15, safety_evals 16/16, settings 18/18, retention PASS, step14 32/32, step11 12/12, harness2 17/17, workflows_h2 18/18, governance 10/10; api/web build exit 0 |

## RE-M15 Chat lead commands (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M15-01 | All 12 lead_chat.md commands run live in `/v1/chat/runs` with text + table card (no LLM) | PASS | live chat audit, 12/12 executed |
| RE-M15-02 | Brief counts, high-priority, assign to member, assign to non-member refused, ambiguous name not guessed, unknown lead reported, lost needs reason, lead name containing "Lost" parsed, take over / hand back, pause (kill switch, brief shows PAUSED) / resume, blocked/failed, my day, follow-up-due, B2, help, free text falls through | PASS | `payload_api/re_leads/test_re_chat_commands.py` 20/20 |
| RE-M15-03 | Full regression (COMPOSIO_API_KEY blank for the regression API: tests assert the "no email provider" path) | PASS | agent_replies 18/18, analytics 18/18, cadence 10/10, channels 32/32, deal_flow 17/17, enrichment 11/11, lead_tools 20/20, leads 40/40, outreach 13/13, rules 15/15, safety_evals 16/16, settings 18/18, step14 32/32, step11 12/12, harness2 17/17, workflows_h2 18/18, governance 10/10; api typecheck/build + web typecheck/build exit 0 |
| RE-M15-04 | With Composio key set but host blocked by sandbox network, email send records `outcome_unknown` ("fetch failed"), never "sent" | PASS (honest) | test_re_lead_tools run with key set |

## RE-M16 Lead workflow catalog A2–A14 / B1–B15 (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M16-01 | Each of the 28 catalog workflows runs from chat (`run <code> [for <lead>][: details]`) as a durable workflow run with real DB effects; failures are honest run errors (unknown lead, missing reason/outcome, no open deal, opted out) | PASS | `payload_api/re_leads/test_re_workflows.py` 43/43 |
| RE-M16-02 | Idempotency: A12 stuck-deal reminder and B3 SLA escalation do not duplicate on rerun | PASS | same |
| RE-M16-03 | Sends never faked: confirmation/follow-up statuses are the provider's (`failed`/`not_configured`/`blocked`), never "sent" without a provider receipt | PASS | same (Gmail not connected → `failed`) |
| RE-M16-04 | B14 separation of duties: requester cannot approve; rejection needs a reason; no double decision; agent notified | PASS | same |
| RE-M16-05 | B15 merges nothing on scan; soft merge closes the duplicate with `mergedInto`, copies missing fields; unmerge restores both; agent cannot merge broker leads | PASS | same |
| RE-M16-06 | `parseBudgetAed` fix: "AED 12M", "aed 2.5m", "AED 900k", "AED 1,800,000", "budget 3 million" parse; "2 bed" does not | PASS | inline assert script (8/8) |
| RE-M16-07 | Kilo (openai-compatible) LLM answers free-text chat; Composio issues Gmail/Calendar OAuth links (network moved to the HelmUI environment; OpenAI SDK given global fetch so the proxy is honored) | PASS (live) | chat reply received; `/v1/connections/google-gmail/start` → connect.composio.dev redirect |
| RE-M16-08 | Full regression | PASS | agent_replies 18/18, analytics 18/18, cadence 10/10, channels 32/32, chat_commands 20/20, deal_flow 17/17, enrichment 11/11, lead_tools 20/20, leads 40/40, outreach 13/13, rules 15/15, safety_evals 16/16, settings 18/18, workflows 43/43, step14 32/32, step11 12/12, harness2 17/17 |

## RE-M17 Lead skill packs (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M17-01 | 14 `skills/lead-*/SKILL.md` with valid frontmatter; Safety Sentinel scan decision `approved`, no findings; `listApprovedSkills()` = 15 (14 + helm-safe-demo) | PASS | `scanBundledSkills()` run 2026-12-20 |
| RE-M17-02 | Each pack names only tools that exist in the registry and chat commands that run (verified by test_re_workflows / test_re_chat_commands) | PASS | same suites |

## RE-M18 Self-improvement tools (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M18-01 | Observe counts failed runs/tool calls/sends/SLA misses; diagnose classifies "No lead named" as `data` | PASS | `payload_api/re_leads/test_re_self_improve.py` 25/25 |
| RE-M18-02 | Propose practice-scores edits and saves nothing; probe/score work on versions; other users get 404 | PASS | same |
| RE-M18-03 | apply_draft saves a DRAFT only; published v1 unchanged; publish_request = pending + notification, still draft; rollback archives drafts, only files a request for published; publish request for a published version → 409 | PASS | same |
| RE-M18-04 | Kill switch (lead automation pause) stops self-improvement (409) | PASS | same |
| RE-M18-05 | Memory: secrets rejected; candidate with provenance; duplicate not stored twice; conflict flagged; sensitive → needs_approval; dedupe report; forget erases value | PASS | same |
| RE-M18-06 | Evals: incident case (AED 12M) passes, wrong expectation fails, eval_run 1/2, owner-scoped | PASS | same |

## RE-M19 Live execution & audit (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M19-01 | run_timeline_get (owner-scoped, honest "no model calls"), tool_call_log_get per run, audit_event_search by lead/run, hachi_safety_log_get counts the consent block, model_call_log_get totals, improvement_event_get | PASS | `payload_api/re_leads/test_re_observability.py` 9/9 |
| RE-M19-02 | UI: run card panel with 7 tabs (one aria-selected), Timeline events, Tools with lead_capture, Safety guardrail checks per send, Audit with run id + idempotency keys, Approvals empty-state explains policy v2; no page errors | PASS | `ui_m19_live_audit.cjs`; m19-live-audit-timeline.png, m19-live-audit-safety.png |
| RE-M19-03 | A12 rerun after the worker's cadence tick does not duplicate the reminder; internal reminders do not move the follow-up schedule | PASS | test_re_workflows 43/43 twice in a row with the worker running |
| RE-M19-04 | Full RE regression | PASS | agent_replies 18/18, analytics 18/18, cadence 10/10, channels 32/32, chat_commands 20/20, deal_flow 17/17, enrichment 11/11, lead_tools 20/20, leads 40/40, observability 9/9, outreach 13/13, rules 15/15, safety_evals 16/16, self_improve 25/25, settings 18/18, workflows 43/43 |

## RE-M20 §7 handoff + next-action flag (2026-12-20)
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M20-01 | Inbound "This is unacceptable, I will talk to my lawyer…" → intent `escalate`, no message sent, AI paused, next action ESCALATED, one escalation notification | PASS | `test_re_agent_replies.py` 19/19 |
| RE-M20-02 | Morning brief reports leads missing a next action or due time | PASS | `test_re_chat_commands.py` 20/20 |
| RE-M20-03 | Regression fix: scheduled auto-runner ignored playbooks once the table passed 1000 rows (unfiltered `limit(1000)`); `runDueSchedules` now selects only playbooks with a schedule | PASS | `harness2/test_workflows_h2.py` 16/18 before fix (1124 playbooks) → 18/18 after |

## RE-M21 Telegram channel (2026-12-20)
Run: `python3 payload_api/re_leads/test_re_telegram.py --wa-url=http://localhost:8788` (mock Bot API on :8798; nothing reaches Telegram) + `node payload_api/re_leads/ui_m21_telegram.cjs`.
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M21-01 | Not configured: pills say not connected, no link invented, send not made | PASS | `test_re_telegram.py` |
| RE-M21-02 | Webhook rejects missing/wrong secret; forged `/start` payload refused with a "link not valid" reply | PASS | same |
| RE-M21-03 | Lead opt-in link → `/start` links chat, consent granted, welcome with AI disclosure via `sendMessage`; raw chat id not in lead API; replayed update deduped | PASS | same |
| RE-M21-04 | Reply "Can I view it this weekend?" → intent viewing, answered on Telegram, lead contacted + viewing next action | PASS | same |
| RE-M21-05 | Proactive send defaults to Telegram for a linked lead, token never in results, same message not sent twice | PASS | same |
| RE-M21-06 | Public owner link creates a Telegram lead once (second Start links, no duplicate); unknown chat guided; `/stop` opts out and blocks sends | PASS | same |
| RE-M21-07 | Bot blocked (403) → chat unlinked, person asked to act, no other channel used | PASS | same |
| RE-M21-08 | Polling mode (`getUpdates`) answers an update once | PASS | same, 27/27 |
| RE-M21-09 | UI: Telegram pills + public link in Lead automation; chat "telegram link for <lead>" card; audit trail shows linked → welcome → reply → answer; no page errors | PASS | `ui_m21_telegram.cjs`; screenshots `m21-telegram-channels.png`, `m21-telegram-chat.png`, `m21-telegram-audit.png` |
| RE-M21-10 | LIVE (2026-12-20, real bot @Claws15bot, polling): user pressed Start on the broker's public link -> lead "Tapas" created (source telegram, consent granted, chat linked); welcome + 2 AI replies accepted by Telegram (message ids 1095/1096/1098); 2 proactive follow-ups held by send window (00:00 Dubai). Then: chat-style messages (emoji, bold via Telegram HTML, italic AI-disclosure footer, qualifying questions instead of "will get back to you"), bare /start answered with instructions, worker logs update outcomes | PASS | DB rows + live screenshots `live-tg-leads.png`/`live-tg-audit.png`; regression telegram 27/27, agent_replies 19/19, channels 32/32, safety_evals 16/16, leads 40/40, cadence 10/10, outreach 13/13, rules 15/15, `ui_m21_telegram.cjs` no page errors |

## RE-M22 Remaining gaps (2026-12-20)
Run: `python3 payload_api/re_leads/test_re_m22.py --wa-url=http://localhost:8788` (mock Twilio :8797, mock CRM :8796, worker running) + `node payload_api/re_leads/ui_m22.cjs`.
| ID | Check | Result | Evidence |
|---|---|---|---|
| RE-M22-01 | Roles: manager sees all broker leads + can reassign/auto-assign, cannot change contact details; agent sees only assigned, cannot reassign; downgrade removes access | PASS | `test_re_m22.py` |
| RE-M22-02 | Business-hours SLA: open +5 min, night → next opening, weekend → Monday, default all days; API lead outside hours due after opening; empty work days rejected | PASS | same |
| RE-M22-03 | CRM sync: http/private URLs rejected; secret issued; 503 retried with same Idempotency-Key; HMAC verifies; create/update/delete synced; off = nothing sent | PASS | same |
| RE-M22-04 | SMS: honest not_configured; Twilio Messages send with basic auth + AI disclosure; unsigned webhook 401; signed reply answered by SMS; STOP opts out + blocks | PASS | same |
| RE-M22-05 | Click-to-call: agent rings then lead (TwiML Dial); double-click guarded; contact attempt recorded; opted-out blocked; no provider → nothing dialled | PASS | same |
| RE-M22-06 | Broker area view: listings / available / active leads per area | PASS | same, 32/32 |
| RE-M22-07 | UI: Notifications dropdown shows a real escalation, desktop alerts toggle on; team access select; CRM sync field + secret; SMS/voice pills; Areas grid; Flow tab pointer on current step; no page errors | PASS | `ui_m22.cjs`; screenshots `m22-*.png` |
| RE-M22-08 | Regression: all 18 RE suites, step14 32/32, step11 12/12, harness2 17/17, workflows_h2 18/18, governance 10/10; api + web build; UI m3/m4/m8/m9/m12-14/m19 no page errors | PASS | run 2026-12-20 |
| RE-M22-09 | Fixes found on the way: RE chat dock now renders table cards (were dropped); duplicate accessible label "Rule keyword" split (automation rule input); ui_m19 check read a 140-char excerpt | PASS | `ui_m4_controls.cjs`, `ui_m19_live_audit.cjs` |
| RE-M23-01 | Voice notes: Telegram voice + WhatsApp audio transcribed (real bytes, model, key sent to STT) and answered like typed text; replay = duplicate (no STT, no reply); STT error or >10 MB → lead asked to type + person flagged; stranger → no STT spend; spoken STOP opts out | PASS | `test_re_voice.py` 10/10 (mock Telegram :8798, WhatsApp :8799, STT :8795) |
| RE-M24-01 | AI qualification call: not_configured without Twilio; call placed with signed URLs; double start prevented; bad Twilio signature and swapped lead → 401; AI disclosure; each missing question once; answers saved (score 75, stage qualified) + spoken summary; silence re-asked then polite end; "real person" → `<Dial>` agent + AI paused; "don't call me" → opted out + next call blocked; no-answer status logged once; audit trail; chat `ai call <lead>` | PASS | `test_re_ai_call.py` 15/15 (mock Twilio :8797, script plays Twilio) |
| RE-M25-01 | AI-written replies: model text with real price + bold title; model gets only stock + lead facts (no contact details); disclosure still appended; invented price, links, provider error → template; general message in model words; escalation never calls the model | PASS | `test_re_ai_replies.py` 9/9 (mock LLM :8794) |
| RE-M26-01 | Native CRM: HubSpot upsert by email (503 retried), name/phone/status mapped, update synced, no-email lead skipped + logged, 401 → blocked once; Helm delete keeps CRM record; Salesforce PATCH by Helm_Lead_Id__c; Zoho upsert with phone duplicate check, record error → blocked; provider off → nothing sent; unknown provider 400 | PASS | `test_re_crm_native.py` 12/12 (mock CRM :8793, worker) |
| RE-M27-01 | Web Push: subscribe needs sign-in; VAPID key published; unsafe endpoints rejected; worker pushes new notification once; VAPID-signed aes128gcm, decrypted by the test with the browser keys (real payload); 410 removes subscription; unsubscribe | PASS | `test_re_push.py` 10/10 (mock push service :8792) |
| RE-M28-01 | Broker map: known areas carry a point, unknown area none (listed as not on map); tiles off by default; UI map with non-overlapping labels | PASS | `test_re_m28_m29.py`; `ui_m23_m29.cjs`, `m28-area-map.png` |
| RE-M29-01 | lead_search (interest, phone digits, owner-scoped), lead_get (404 for others), lead_timeline; per-lead pause until 9 AM + worker auto-resume (logged); unreadable time 400; workspace pause until/for + auto-resume; pauseUntil parsing in Asia/Dubai | PASS | `test_re_m28_m29.py` 17/17 |
| RE-M29-02 | UI: channel pills (voice notes, AI calls, AI-written replies) + Native CRM picker; voice-note transcript in chat audit trail; timed pause reply; no page errors | PASS | `ui_m23_m29.cjs`; `m29-channels-crm.png`, `m23-voice-audit.png`, `m29-timed-pause.png` |
| RE-M29-03 | Full regression after M23–M29: all 25 RE suites pass (agent_replies 19, ai_call 15, ai_replies 9, analytics 18, cadence 10, channels 32, chat_commands 20, crm_native 12, deal_flow 17, enrichment 11, lead_tools 20, leads 40, m22 32, m28_m29 17, observability 9, outreach 13, push 10, rules 15, safety_evals 16, self_improve 25, settings 18, telegram 27, voice 10, workflows 43); step14 32, step11 12, harness2 17, workflows_h2 18, governance 10; api + web build OK | PASS | regress run 2026-12-20 |
| RE-M30-01 | LLM fallback: primary provider 500 -> fallback model on separate provider with its own key answers; modelUsed = fallback; ledger rows `error` (main) + `fallback` (10 tokens); chain report has no keys | PASS | `test_re_llm_fallback.py` 9/9 |
| RE-M30-02 | Cross-device: manifest served (name, standalone, 2 icons reachable); iPhone 14 + Pixel 7 + 1440px desktop render with 0 page errors and no horizontal overflow; phone menu reaches workspace pages | PASS | `m30-iphone-*.png`, `m30-android-*.png`, `m30-desktop-*.png` |
| RE-M30-03 | Full regression after M30: all 26 RE suites pass (incl. llm_fallback 9/9), step14 32, step11 12, harness2 17, workflows_h2 18, governance 10; api build + web typecheck/build OK. How-to deck `Docs/real estate/deck/Helm-AI-Sales-Workforce-How-To.pptx` (14 slides, validated) | PASS | regress run 2026-12-20 |
| RE-M30-04 | Live: fallback model `upstage/solar-mini-4-5-free` on Kilo answers a direct call; `/api/chat` reports `fallback {model, provider:"same"}`; Settings pills "AI fallback model: connected", "Second AI provider: not connected" (key to be added later); no page errors | PASS | `m30-ai-fallback-settings.png` |
| RE-M31-01 | God's-eye map API: broker gets layers; known areas placed, unknown counted not invented; hot lead (score 88) near Dubai Marina; SLA breach = attention; today's viewing shown, 3-day one only with days=7; deal value carried; stable pins between refreshes; filters stage/owner/SLA; bad filter 400; agent workspace 403 `broker_only`; another broker sees none of this book; chat "open god's eye map" summary + card (hot lead, attention, viewing today); agent told it's broker-only | PASS | `test_re_gods_eye.py` 22/22 |
| RE-M31-02 | UI: map on broker Overview (desktop 1440 + iPhone 14), WebGL map renders dots/rings/heat + area labels, live badge, SLA filter narrows to 1 lead, layer toggle aria-pressed, no page errors; agent workspace has no map | PASS | `m31-godseye-desktop.png`, `m31-godseye-iphone.png` |
| RE-M32-01 | Settings overview (7 groups, real values, per user, no secrets); reset preview counts and changes nothing; no/wrong confirmation 400; session reset archives only the idle not-kept chat (busy run + kept + main stay; archived not deleted); workspace reset removes read notifications only; full reset restores lead automation + theme, keeps CRM provider + role; leads/approvals/audit counts unchanged; audit entry per reset; weekly reset: on -> first run a week later, worker archives 7-day-idle chats + old read notifications only, once; off; bad scope 400 | PASS | `test_re_settings_reset.py` 29/29 |
| RE-M32-02 | UI: Settings overview cards + Reset & retention (weekly toggle, 3 scope previews, will-reset / will-keep lists, Reset now disabled until RESET typed); no page errors | PASS | `m32-settings-overview.png`, `m32-reset-preview.png` |
| RE-M32-03 | Full regression after M31/M32: all 28 RE suites pass (incl. gods_eye 22, settings_reset 29, llm_fallback 9); step14 32, step11 12, harness2 17, workflows_h2 18, governance 10; api build, web typecheck + build OK; how-to deck updated to 16 slides (validated) | PASS | regress run 2026-12-21 |
| RE-M30-05 | Live second provider: Groq (`openai/gpt-oss-120b`, OpenAI-compatible) set as `LLM_FALLBACK_*`; `/api/chat` reports fallback provider "separate"; forced main failure (unreachable main URL) -> Groq answered in 575 ms; ledger `kilo-auto/free error` + `openai/gpt-oss-120b fallback 212 tokens`. VAPID keys generated locally; `/v1/notifications/push/key` serves the public key. Cloudflare token stored disabled (no Workers AI permission: API returns authentication error) | PASS | live check 2026-12-21 |
| RE-M23-LIVE | Live voice-note STT: Groq Whisper (`whisper-large-v3-turbo`, same Groq key, `STT_*` in gitignored .env) transcribed a spoken OGG/Opus note via `transcribeAudio()` in 420 ms, word-exact; channels show voiceNotes configured after restart | PASS | live run 2026-12-21 |
| RE-PITCH-01 | Chat dock auto-scrolls to the newest reply (bug found while recording); web typecheck + build OK. 2-minute demo recorded on the live stack (78 s, 1080p MP4, sample lead labelled): new lead → A1 intake 6/6 in ~2 s, timed AI pause, "show my leads", god's-eye map. Pitch deck rebuilt to the Create AI Agents Championship guide (cover + 12 + close = 14 slides, demo video embedded on slide 4), validated + rendered | PASS | `Docs/real estate/deck/Helm-AI-Sales-Workforce-Pitch.pptx`, `Helm-demo-2min.mp4` |
| RE-M33-01 | Live voice agent API: persona defaults (AI disclosure in greeting), partial merge, validation (maxMinutes ≤ 30, unknown field 400), per user; live-session token = room join + mic publish (no admin) with explicit dispatch to `helm-live` carrying owner + lead; foreign lead 404; login required. Settings suites unchanged (settings 18/18, settings_reset 29/29); api typecheck + build, web build OK | PASS | `test_re_live_agent.py` 11/11 |
| RE-M33-02 | Real end-to-end call on a local LiveKit server 1.12.0 (dev keys) + agent worker + Chromium with a spoken question as mic: agent joins, greets with AI disclosure; Groq Whisper transcribes "Do you have any two-bedroom apartments in Dubai Marina under two million dirhams?"; LLM calls `find_listings` and answers with the real Marina Gate 2BR (AED 1.95M) by voice, then asks a follow-up; transcript saved to the audit trail. Voice output used a local espeak stand-in because Groq Orpheus needs its terms accepted in the Groq console | PASS | `m33-live-agent-call.png`, live run 2026-12-21 |
| RE-FIX-ENV-01 | Local `pnpm dev` crashed on blank `.env` lines (`PADDLEOCR_VL_*=`), and Docker Google sign-in failed because compose never passed GOOGLE_* (and `${X:-}` blanks overrode LLM keys). Fix: blank env = unset, readable per-key error, boot + `/v1/ready` `notConfigured` report for missing keys and secure-cookie-on-http, Google start/callback failures redirect to the app with the reason, compose `env_file` loads `.env` + `apps/api/.env`. | `test_env_config.py` 6/6; live boot lists WhatsApp + LiveKit as not configured; `/v1/auth/google/start` 302 to Google; callback error/expired 302 back with message; `docker compose config` shows GOOGLE_*/LLM/STT/Telegram keys set and DATABASE_URL on the postgres host; settings 18/18, reset 29/29, live agent 8/8 (not-configured path); api typecheck + build OK | PASS (Docker run itself not executed here) |
| RE-DEPLOY-TERMUX-01 | `scripts/termux-deploy.sh`: Termux Postgres + API + worker + `vite preview` behind a Cloudflare quick tunnel, production mode, URL-derived APP_WEB_URL/CORS/Google redirect. | Rehearsed in the cloud container with the exact production env and a fake `*.trycloudflare.com` Host: web build OK; page 200; unknown host 403; `/v1/health` via proxy ok; dev login 404; `/v1/me` 401; Google start 302 with redirect_uri = tunnel callback and Secure HttpOnly state cookie; `bash -n` OK | PASS (not run on a real phone or real tunnel: Cloudflare hosts are blocked from this session) |
| RE-ERR-UI-01 | Errors shown in the app: API startup failure keeps a fallback server on the port answering `503 api_startup_failed` (no SQL/user data in the text); `pnpm dev`/Docker start the API even if migrations fail; unhandled promise rejections are logged, not fatal; web banner for unreachable server / 5xx / uncaught browser errors (auto-clears on the next good response); crash screen with Reload instead of a blank page. | Playwright on the real app: healthy = no banner; API stopped = "Cannot reach the server"; `PADDLEOCR_VL_MAX_PAGES=abc` = banner names the key and rule; Postgres stopped = "Database error: connect ECONNREFUSED" + DB hint; thrown browser error = "Something went wrong in the app"; recovered = banner gone; throwing component = crash screen (`err-banner-bad-env.png`, `err-crash-screen.png`). env 6/6, settings 18/18, reset 29/29; api + web typecheck and build OK | PASS |
| RE-APPROVAL-01 | Opt-in approval mode ("Ask me before messaging a client"): A1 rev 2 = Received → Understand → Check → Prepare → Ask → Execute; Ask pauses with the exact draft, Approve sends (guardrail owner_approval pass), Decline sends nothing, direct sends held while on, mode off runs straight through. Chat hands over at Ask in ~3 s (was a 60 s wait). A client who started on Telegram (name only) is completed by the broker's A1 details instead of duplicated; the fixed Telegram opt-in welcome is not held. | `payload_api/re_leads/test_re_approval.py` 11/11; regressions chat commands 20/20, workflows 43/43, settings 18/18, lead tools 19/20 (the one miss is live-mode Gmail without a connected account: reported `failed`, not faked) | Implemented + verified · user review pending |
| RE-PITCH-01 | 2-minute demo video (1:55, 1080p MP4, real screen recording of the app with live AI, sample data, simulated Telegram labelled on screen) + 15-slide deck (requested order, video embedded on slide 7, speaker notes, MEASURED/ESTIMATE/TO FILL labels). `Docs/real estate/pitch/`. | Deck: pptx `validate.py` all passed; rendered to PDF and all 15 slides checked. Video: frames reviewed at each phase. | Produced · user review pending (founder/team/market/link TO FILL) |
| RE-KDE-01 | KDE computer in Docker + AI desktop control. Built `kde-computer` image (agent-desktop 1.4.0), API and browser-worker images; ran KDE + worker containers against the live stack. Fixed: chat raw HTML/`**`; desktop window chat 280px/50% zoom (empty stored value read as 0); browser/computer sessions rejected the `main` thread alias; desktop window chat bound to the `main` placeholder (new messages hidden, new session + Google tab on every Computer click); hidden second desktop viewer kicked the main view off; AI never told the open session id; screenshots sent to the model as ~100k-char base64 (turn token cap); tool replies cached (`hadToolCalls` never set); 5-round limit ended mid-task with a false "Done."; full toolbox (~9k tokens) re-sent every round. | Desktop window shows the real KDE desktop; AI turn "open Konsole, check windows" ran observe/click/windows on KDE and answered from tool results (4 calls, 27k tokens; was failing at 75k). step9 26/28 (2 browser navigate/read fail: sandbox has no DNS/internet), chat_commands 20/20, approval 11/11, settings 18/18, api+web tsc OK, browser console errors none. Web Docker image not built here (Docker Hub 429). AI clicked a wrong taskbar icon once (model accuracy). | Implemented + verified · user review pending |
| RE-DOCKER-01 | Full local Docker deployment: `docker compose --profile desktop up -d` with the repo's own docker-compose.yml (postgres, api, web/nginx, browser-worker, KDE desktop). Images built from the repo Dockerfiles (sandbox only: proxy CA added at build time, base images via Google's official Docker Hub mirror, API outbound via a session-proxy override file kept outside the repo). Fixed while testing: desktop command timeout sent in ms was rejected by the desktop (1-120 s) and the error hid the reason; approval cards for desktop commands rendered as "Calendar event · Invalid Date"; create_approval_action accepted email/calendar approvals with empty data (AI created two junk ones). | All 5 containers up, api/postgres/browser-worker healthy, migrations applied; :5173 app 200, /v1/health 200, /desktop/ 200. Judge agent+broker logins, Google redirect, live AI chat, computer window with KDE: no browser errors. AI desktop task → approval card → approved → Konsole window opened on KDE (window list + screenshot). Against Docker: chat_commands 20/20, approval 11/11, settings 18/18, step9 26/28 (2 browser navigate/read need internet). | Implemented + verified · user review pending |
| RE-COPILOT-01 | App crash "useAgent: Agent 'helm' not found after runtime sync … Known agents: [default]" (CopilotKit 1.90.2 from the ^1.54.1 range). Web named agent "helm" that the runtime never registers → use the default agent. Runtime also answered 404 on every path because Express strips the /api/copilotkit mount path → pass the full URL. | Browser: no crash screen, Copilot popup loads, runtime POST 200, popup replied "pong" via the API; api+web tsc OK; chat_commands 20/20. Copilot's own floating button sits under the app's Ask AI button (overlap, not changed: UI left as is). | Fixed + verified · user review pending |
| RE-SWEEP-01 | Error sweep of the real estate app. Browser: every sidebar page as Agent (16) and Broker (16) opened, page heading checked, crash screen / page errors / console errors / API >=400 recorded. Fixed: API `pnpm dev` never started the server on Windows (cmd.exe skipped `tsx watch` after `migrate || echo … &&`; now `(migrate || echo …) && tsx watch`, both paths tested). Full regression with the provider-mock harness (:8787 + :8788, local mocks only). | Pages: 32/32 rendered, 0 crashes, 0 page errors, 0 API errors (only CopilotKit's own GET probes 405 then POST 200, and its update check to cdn.copilotkit.ai blocked by the sandbox). Suites: agent_replies 19/19, ai_call 15/15, ai_replies 9/9, analytics 18/18, approval 11/11, cadence 10/10, channels 32/32, chat_commands 20/20, crm_native 12/12, deal_flow 17/17, enrichment 11/11, gods_eye 22/22, lead_tools 20/20, leads 40/40, live_agent 8/8, llm_fallback 9/9, m22 32/32, m28_m29 17/17, observability 9/9, outreach 13/13, push 10/10, rules 15/15, safety_evals 16/16, self_improve 25/25, settings 18/18, settings_reset 29/29, telegram 27/27, voice 10/10, workflows 43/43, env_config PASS, step11 12/12, step14 32/32, harness2 17/17, workflows_h2 18/18, governance 10/10. Note: telegram/voice/cadence/rules/env_config fail only when the real apps/api/.env is present, because the harness disables providers with blank values and the env loader fills blanks from .env by design; re-run with .env moved aside: all pass. | Verified · user review pending |
| RE-CHAT-FIX-01 | AI workspace chat, ChatGPT-style (owner request): the page no longer scrolls; the chat box fills the screen under the title, only the messages scroll, newest just above the composer, composer always visible. Follows new content while the reader is at the bottom; scrolling up to read stops following (ResizeObserver + upward-scroll check), so late-growing replies and cards stay in view. Short screens (<= 860 px tall) shrink the title and hide the chat header; phones hide the page title, put sessions/modes in one swipeable row, and the Feedback launcher becomes a small icon above the composer. 'Ask AI' floating button hidden on this page (it is the same chat). Composer input row now uses the full width (was 277 of 1086 px) in every chat (workspace, Ask AI dock, desktop console). Other pages unchanged. | Browser, 1440x900 / 1366x768 / 390x844 phone: page scroll 0; message list opens at the newest message (scrollTop = max) and stays there after sending; after scrolling up to read it stays at the reader's position; messages area 321 / 343 / 481 px; composer row 1068 px wide with Send at the right. Overview / Leads / Workflows / Properties still scroll as before, Ask AI button still shown there; 0 page errors. Web typecheck + build pass. | Verified · user review pending |
| RE-WF-CAT-01 | Workflow catalog cards (workflows_plan.md 3.0). Browser (agent + broker): Workflows page shows cards by group with filter chips; View workflow opens the step sheet (approval step and [you] portal steps highlighted); Save as playbook calls POST /v1/re/leads/workflows/install (idempotent, no copies); Run now sends `run <code> <lead>` to the chat; planned N workflows show stage and only Run with assistant. CopilotKit dev inspector hidden (it covered the sheet's close button; same fix as Plan-02). | Agent 40 cards / 9 groups, broker 32 cards; A1 save -> "already in Playbooks"; Run now A4 for a test lead -> playbook run succeeded 2/2 with live card; 0 page/console/API errors both roles; web + api typecheck pass | Verified · user review pending |
| RE-OPS-01 | Real estate operations workflows N1–N36 (workflows_plan.md §3–§5) run as playbooks on one case table `re_records` (migration 0036). `payload_api/re_ops/test_re_ops.py` against the no-provider API + worker: N1 onboarding (property + case, valuation from 3 comparables, owner documents -> tasks, draft -> approval -> send reported not_configured, [you] Form A number -> mandate signed; other user gets 404; second fill 409); N3 blocked without Form A, permit [you] step, export publish (no portal keys); N5 decline -> nothing sent; sale chain N10 (offer 6.8% below asking flags exception) -> N11 -> N12 (property under offer) -> N13 (Form F, MOU no.) -> N15 blocked by KYC -> N14 (cash 2.1m flags goAML, reference) -> N15 (DLD 4% + 580 = AED 84,580; trustee date, title deed -> deal won, property sold, lead won) -> N16 overdue -> N17 -> N28 -> N24 (2% + 5% VAT = AED 44,100; payout 60%); rentals N34 (4 cheques, Ejari -> rented) -> N35 (notice deadline end-90d, 5% -> AED 63,000) -> N36 (quotes, vendor approval); scans N2/N4/N7/N8/N9/N18/N22/N26/N27/N29/N30/N32; N19, N20 (consented audience), N21 (import + consent + duplicate), N23, N25, N31 (expertise), N33 (feedback -> preferences -> re-match), N6; rerun never resends a sent message; ops_send refuses outside an approved run; cases owner-scoped; settings validated; no duplicate tasks. Browser (agent demo): 40/40 cards READY, N1 Run now -> approval card shows the exact owner email -> Approve -> portal card -> Form A entered -> run succeeded; Open cases panel shows the case and Form A number. | 75/75 PASS; browser 0 page/console/API errors; api + web typecheck, api build pass; full regression RE-OPS-REG | Verified · user review pending |
| RE-OPS-REG | Full regression after N1–N36 (all `payload_api/re_leads` suites + `re_ops` + step11, step14, harness2, governance) against the restart-test harness (:8787 no providers, :8788 provider mocks, worker). First pass ran with the real `apps/api/.env` loaded by mistake: cadence/rules/telegram/voice failed because real keys replaced the mocks; Composio rejected every email attempt ('No connected account' for test users, 0 sent) and no Telegram message was sent. Rerun with a provider-free env (database/app settings only; real `.env` restored and cmp-identical). | All suites PASS: cadence 10/10, rules 15/15, telegram 27/27, voice 10/10, ops 75/75, workflows 43/43, other RE suites all PASS; step14 32/32, step11 12/12, harness2 17/17, workflows_h2 18/18, governance 10/10 | Verified · user review pending |
| RE-CPK-OFF | CopilotKit removed (owner request): web popup/layer + bridge, API `/api/copilotkit` runtime, packages (@copilotkit/react-core, react-ui, runtime), vite proxy, Docker/compose/env flag, README sections. HelmUI Assistant (own chat) unchanged. | web + api typecheck, api + web build pass; browser: 0 CopilotKit elements and 0 copilot requests, assistant dock opens, `/api/copilotkit` 404, 0 page/console errors; chat_commands 20/20, workflows 43/43, ops 75/75, step14 32/32 | Verified · user review pending |
| RE-FB-01 | Preliminary feedback + guided flow for testers and judges (owner request). Landing: 'Judges & users: try it now' opens sign-in; 'How to try HelmUI' steps beside 'Enter demo workspace' (no account). After sign-in a 6-step guide (dashboard, leads, workflows, AI assistant, approvals/cases, feedback) opens each page and highlights it; restart via 'Guide'. '✎ Feedback' on every screen: testimonial (1-5 stars, publish consent), issue, idea, other; message; optional screenshot (upload or paste, shrunk to ≤1600px JPEG); name + email required, phone optional; remembered; send repeatedly. Table `feedback` (migration 0037). Owner results at `/?feedback` with FEEDBACK_ADMIN_KEY: totals, average rating, per-type counts, filter, screenshots, status (new/reviewed/planned/done). API checks: auth required, strict schema, image magic bytes (PNG/JPEG/WEBP only, ≤2 MB, type must match), key compared in constant time, image served with nosniff, results never expose raw image data, rate limit 30/min. | `payload_api/feedback/test_feedback.py` 27/27 PASS (incl. CSV export: all rows, key required, spreadsheet formulas neutralised, quotes escaped; 'Download CSV' button saves helmui-feedback-<date>.csv in the browser); wording 'testers' -> 'users'; browser (judge via landing button -> demo agent): tour steps 1-6 each highlighted, feedback testimonial with uploaded screenshot + issue sent, results page shows both with screenshot; api build, web typecheck + build pass. Pre-existing: 3 x 401 from background polling on the public page before sign-in. | Verified · user review pending |
| RE-FB-02 | (1) Judges and users are separate: popup asks 'I am a User / Judge'; testimonials only from users (judge testimonial refused 400 testimonial_users_only; judge entries always private); results page counts and filters users vs judges; CSV gains an audience column (migration 0038). (2) Property/landing photos missing ('Calm luxury home exterior' etc.): remote photos are blocked/offline on some networks, so any failed image now swaps once to a local illustration (public/re/*.svg; map tiles untouched) and the CSS hero has a local picture underneath. (3) Signed-out landing page no longer polls chat messages and live sessions every 4 s (was 3 x 401 errors). | `test_feedback.py` 33/33 PASS. Browser: judge sees no Testimonial choice, judge idea saved, results tiles show 'From Users' / 'From Judges'. Page sweep (signed-out landing + every sidebar page as agent and broker, with the photo host blocked): 0 page errors, 0 console errors, 0 failed API calls, 0 broken images (fallback used on landing 3, properties 5-6, marketing 1); only the intended 401 from the sign-in check on the landing page. Web + api build pass. | Verified · user review pending |
| RE-MIG-01 | Windows dev crash `relation "feedback" does not exist` at 0038. Cause: one local database shared with the Tax branch (Domain-Plan-03), whose migrations interleave by timestamp (tax 0038 = 1798560348572 sits between RE 0037 and RE 0038). Drizzle migrate() only runs files newer than the newest recorded one, so it silently skipped RE 0036 (re_records) and 0037 (feedback) and ran 0038. `src/db/migrate.ts` now runs every file of this branch whose timestamp is not recorded yet, in journal order, each in its own transaction, recording hash + created_at the same way drizzle does. | Scratch database: fresh -> all applied; simulated the Windows state (RE 0036-0038 records and tables removed, tax 0036-0038 records added) -> old runner reproduces the exact error; new runner applies 1798400000000, 1798500000000, 1798600000000, re_records + feedback (with audience) exist; second run: nothing new; normal dev db: nothing new. API typecheck + build pass. | Verified · user review pending |
| RE-STALE-01 | Windows: crash screen 'Failed to fetch dynamically imported module: /src/real-estate/LiveAgentPanel.tsx'. The file compiles (dev server serves it 200); the page asked for a file of an older version (dev server re-bundled or restarted after a pull / new package, or a new deploy). Fix: all lazily loaded screens (LiveAgentPanel, GodsEyeMap, FeedbackAdmin) use `lazyRetry` (AppErrors.tsx): a stale-module failure reloads the page once (at most once per 30 s, never loops); `vite:preloadError` does the same for production builds; if it still fails, a plain 'A newer version is ready' screen with a Reload button and a hint to check `pnpm dev`, instead of the generic crash screen. Vite pre-bundles livekit-client and maplibre-gl so it does not re-bundle mid-session. | Browser, module request blocked on purpose, dev server and production build: blocked once -> page reloads itself and the screen opens (dev + prod); blocked every time -> exactly one reload, then the 'newer version' screen, old crash screen never shown (dev + prod). Web typecheck + build pass. | Verified · user review pending |
| RE-SWEEP-01 | Full error check, frontend and backend (owner reports: 'store.refreshConnections is not a function', 'Paperclip is not defined'). Root cause: 24 web files have type checking off (@ts-nocheck), so missing names and missing store functions never reached the compiler. Checks run: (a) every `store.x` used vs what the store provides; (b) the compiler on all files with the switch removed, keeping 'name does not exist' errors; (c) every fixed GET address the web calls vs the API; (d) browser click-through of every page for both roles; (e) every backend suite. Fixed: Apps page (refresh/connect/disconnect wired to /v1/connections, was a crash + always empty); dashboard approval desk (wrong data name + wrong status, always empty); Documents page (wrong data name, always empty) and Upload document (did nothing); Browser sessions list; Chat.tsx missing Paperclip + ErrorNotice (crash on open); store authRequiredRef missing (crash on Agent/Broker switch); store goalFromDto missing (crash on goal create/update); chat card section buttons (useStore.getState does not exist); Marketing 'Preview campaign' clipboard error banner + false 'copied'; image fallback no longer swaps live screenshots/uploads; test_re_llm_fallback runner (newer tsx refuses --input-type with -e). | (a) 0 missing; (b) 0 missing runtime names (type-only notes left); (c) 31/31 GET addresses answer 200; (d) agent 16 pages / 64 buttons, broker 16 pages / 67 buttons: 0 page errors, 0 console errors, 0 error banners, 0 crash screens, 0 failed API calls except live screenshot 503s (no desktop worker in this sandbox; previews hide and retry); (e) all RE suites pass (feedback 33/33, ops 75/75, workflows 43/43, chat_commands 20/20, llm_fallback 9/9, ...) + step14 32/32, step11 12/12, harness2 17/17, workflows_h2 18/18, governance 10/10. API strict typecheck (no files excluded) + build pass; web typecheck + build pass. | Verified · user review pending |
| CA-PORT-01 | Tax engine copied from Domain-Plan-03 (owner OK: "Yes, copy it"): tax notices/case steps (TN-0..6), NR0-NR7 notice-to-reply, TC1-TC8 firm operations, client upload links, demo data and examples; migrations 0039-0042 (IF NOT EXISTS). Real-estate backend kept; its AI tools and lead chat commands are not offered on this branch. Fresh DB helm9, all migrations applied. Results: tn0 26/26, tn1 15/15, tn2 24/24, tn3_6 60/60, agent_workspace 20/20, notice_workflows 27/27, workflow_examples 22/22, tc_ops 39/39, step14 32/32, feedback 33/33. api typecheck + build, web typecheck + vite build: pass. | Pass (2026-12-25) |
| CA-FE-01 | New frontend from Docs/ca-tax mockups: website (helmui-professional-website.html) -> Sign in -> sign-in page (helmui-premium-sign-in.html) with free judge/user sign-in (no Google, email optional) and Continue with Google -> dashboard in the premium tax palette, sidebar Notice & Response, Overview; Intelligence: Chat – AI Assistant (Browser/Computer modes), Activity & History, Workflows. Playwright: website -> sign-in -> dashboard -> chat -> overview, no page errors. Physical sign-off pending. | Pass (automated), sign-off pending |
| CA-ALERT-01 | CA-11 closure + CA-12 core alerts + CA-14 feedback on the tax dashboard. In-app alerts (firm owner) for: client upload, draft ready / needs input, approval, submission, every follow-up outcome, background failure. Deadline reminders: open notices due within 3 days or overdue, once per notice per day, hourly in the API plus POST /v1/tax/notices/deadline-scan; recorded on the case timeline. Closing a case needs a note, is refused for associates, and revokes open client upload links. Top-bar bell (unread dot, mark read, opens the case) and Feedback button (users/judges, screenshot). Results: test_tax_alerts 8/8, tn3_6 64/64 (5 new checks), tn0 26/26, tn1 15/15, tn2 24/24, agent_workspace 20/20, notice_workflows 27/27, workflow_examples 22/22, tc_ops 39/39, step14 32/32. Playwright: sign-in -> bell shows the reminder -> opens the case -> feedback dialog, no page errors. | Pass (2026-12-25), sign-off pending |
| CA-DESK-01 | CA-2 notice explanation, CA-5 client replies, CA-10 failed attempts, CA-12 digest and role routing, CA-15 reports/export, tax calculators, private guest workspaces, guide tour. Explanation: plain + professional, provisional until a CA accepts; exact references come from the intake record, never the AI; client link shows it only after acceptance. Client can ask or say "I don't have this"; CA replies or rejects a file with a reason and the evidence row returns to Missing. Digest is off by default; "email me" only prepares an approval-gated action. CSV cells starting with = + - @ are quoted. Free sign-in now opens a private workspace per browser (before, every guest shared one account). | `python3 payload_api/tax/test_tax_desk.py` | 2026-12-25: desk 44/44, alerts 8/8, tn3_6 64/64, notice workflows 27/27, tn1 15/15, tn2 24/24, tn0 26/26, tc_ops 39/39, examples 22/22, agent workspace 20/20, feedback 33/33, step14 32/32; digest twice on a Monday = one row, Tuesday daily = one; api/web typecheck + build pass; Playwright desktop + iPhone width run over every screen. Not checked: live AI wording, real Google sign-in, real email, desktop viewer (service not in this container). |
| CA-FE-02 | Owner report: website and sign-in bars looked phone-sized on a computer. Cause: app-wide styles (.nav, .hero, .actions, header) reached the public pages. Fix: the pages render in a shadow root, isolated from app styles; section links scroll by script. | Playwright: app compared with Docs/ca-tax mockups | 2026-12-25: bar, hero, title and footer sizes checked at 1920/1366/1000/390 px and match the mockups apart from the intended button changes; menu links scroll; free sign-in to dashboard and the full browser journey pass; typecheck + build pass. |
| CA-FE-03 | Owner request: chat message box stays fixed at the bottom and messages move up; Tasks & goals removed from the sidebar. The chat box fills the screen and only the message list scrolls; also fixed the Send button and Browser/Computer switch being cut off on the right. | Playwright, 4 chat commands at 1366x680 and iPhone 13 | 2026-12-25: message box does not move while chatting or scrolling, newest message stays above it, page itself does not scroll, nothing cut off; full browser journey, typecheck and build pass. |
| CA-GUIDE-01 | Owner request: a clear step 1 to end guide with example data, for judges, users and signed-in accounts, no credentials needed. "Start here" page with the 12 steps of end_to_end.md §4: a finished example walked through on the real screens, and a practice case done step by step. Built by the real case steps (tax-journey.ts), marked SAMPLE, no AI calls, nothing sent. Website and sign-in open the demo in one click. Guests get the data automatically; other accounts press "Load example data". Replaces the 7-step pop-up tour. | `python3 payload_api/tax/test_tax_journey.py` + Playwright | 2026-12-25: 27/27; desktop and iPhone 13: demo click to ready guide about 2 s, all 12 walk steps show their target, all 12 practice steps done, client page opens, reset and remove work and leave own cases alone; full regression run again after the shared code moved. |
| CA-LEGAL-01 | Owner request: fix the legal audit's priority 1 items. Uploaded files are never purged; activity, approvals, workflow runs, tasks and drafted mail are kept 365 days; Docker keeps uploads in a volume. PAN, GSTIN, Aadhaar and (in case drafting) the client name are replaced before an AI call and restored after. Draft privacy notice and terms pages; client must accept before uploading, version kept in the case history. False "concept / no live services" text removed. Unlicensed images replaced by own drawings. Database, browser worker and desktop ports open on this computer only; the published session secret is never used. | `scripts/check-lead-retention.ts`, `scripts/check-ai-masking.ts`, `payload_api/tax/test_*.py`, Playwright | 2026-12-25: both self-checks PASS; tn0 26/26, tn1 15/15, tn2 25/25, tn3_6 64/64, desk 44/44, journey 27/27, alerts 8/8, notice workflows 27/27, workflow examples 22/22, agent workspace 20/20, assistant (AI stub) 2/2, tc_ops 39/39, feedback 33/33, step14 32/32; one real AI draft from sample data came back with name and PAN restored and 8/8 checks. Not run: Docker build. Open: company details and lawyer review of the legal text, paid AI provider with a no-training agreement. |
| CA-LEGAL-02 | Owner request: legal audit priority 2. Uploaded files and their extracted text are encrypted on disk (AES-256-GCM) when `FILE_ENCRYPTION_KEY` is set; older files stay readable and `scripts/encrypt-files.ts` converts them. Google sign-in tokens are no longer stored and old ones are cleared (migration 0043). Dependencies updated: zod 4, adm-zip, tar, cross-spawn, glob, minimatch, esbuild. Open-source licence texts of 80 web and mobile packages at `/third-party-notices.txt` (`pnpm notices` rebuilds it). Three avatars without a licence replaced by own drawings. | `scripts/check-file-encryption.ts`, `scripts/encrypt-files.ts`, `pnpm audit`, all `payload_api` suites on old and new code | 2026-12-25: `pnpm audit` 0 known vulnerabilities (39 before); encryption self-check PASS; 75 suites run on the previous commit and on this one with encryption on: 74 same result, step18 better (16/17, was 11/17 in the test copy); all tax, tc_ops and feedback suites pass, except test_tax_memory_recall 9/12, same on the previous commit (chat memory recall is not on this branch). Android project creation and voice package load checked. Not run: Docker build, phone app build, live Google sign-in. Open for the owner: trademark search, IP assignments, OpenMuse comparison, CA review of the rules for the Income-tax Act 2025, company details, encryption of the database and backups at the host. |
| CA-LEGAL-03 | Owner request: legal audit priority 3. Account export (ZIP) and account deletion in Memory & settings; guest demo workspaces removed 60 days after the last sign-in; upload checks (programs and mislabelled files refused, optional ClamAV scan) and uploaded text files never run as pages; browser protection headers; fonts served by HelmUI; Google logo on the sign-in button; no code loaded from esm.sh; text contrast; sample marks and example.com in demo data; app description; incident, backup and licence notes in `Docs/legal_followup.md`. Shared messages now also show in the tax workspace. | `scripts/check-upload-scan.ts`, `scripts/check-lead-retention.ts`, `payload_api/tax/test_tax_account_data.py` | 2026-12-25: `check-upload-scan.ts` PASS (stand-in scanner, not a real ClamAV), `check-lead-retention.ts` PASS, `test_tax_account_data.py` 17/17, `test_tax_background` 7/7. axe-core WCAG AA: contrast failures 188 on 9 screens before, 0 on 15 screens after (automatic scan only). Production web build behind nginx with the new headers: all 20 menu pages open, 0 blocked items, 0 requests to other hosts. 76 suites: every suite that failed was also run on the previous commit and gives the same result (step18 better). `pnpm audit` 0. pg_dump and restore tried, 109 of 109 users. Not run: Docker build, real ClamAV, live desktop view and voice calls with the new headers, screen reader, phone app. Open for the owner: names in the incident plan, mock incident, log keeping for 180 days, lawyer check of calling rules and model licences. |
| CA-DEMO-01 | Notice-to-reply demo prep (Domain-Plan-09): the reply letter no longer shows the "· via Helm agent" suffix in the signature, and no longer copies CA-internal strategy wording ("Request the missing documents from the client", "seek an adjournment for this point"); the CA's own strategy text stays on the case screen. Verified with a real AI key on sample data: suffix and internal wording absent in 4 of 4 letters, AI letter used in 3 of 4 runs (1 fell back to the rule template). `pnpm --filter @helm/api typecheck` and `build` PASS. `payload_api/tax/test_tax_notice_workflows.py` 27/27 PASS with no AI key (the wait loops were lengthened because the real AI can take minutes; the test was reading the draft before it existed). Also no AI key: test_tax_tn1 15/15, tn2 25/25, tn3_6 64/64, background 7/7, journey 27/27, assistant 11/11, desk 44/44, tn0 26/26, workflow_examples 22/22, agent_workspace 20/20. Known limit: test_tax_tn3_6, test_tax_assistant and test_tax_workflow_examples still assume a fast draft and fail when a real AI key is set. Not verified: the public site, drafts from a paid model, the matcher and Hindi notice fixes (not started). |
| CA-DEMO-02 | Notice demo, one notice end to end (sample Section 142(1) notice, Demo Bistro Pvt. Ltd., real AI key): intake via chat `run NR1` with pasted text, CA confirmed, registered (NR1); documents link created, 13 documents requested, 3 uploads (NR2); evidence matched, investigation, CA strategy review and validation, AI draft passed 8/8 checks on the 2nd attempt (NR0/NR3, draft took 164 s); CA approved and locked (NR0); submission checklist and acknowledgement recorded (NR6, status Submitted); outcome recorded, next hearing date set (NR7, status Hearing scheduled). Sidebar: "Start here: 12-step guide" restored between Notice workflows and Overview; "New notice" dialog now lists the sources (file, paste, chat). `pnpm --filter @helm/web typecheck` PASS; browser check: sidebar order and dialog text confirmed. Known weaknesses in this letter: issues 2 and 3 show "Needs figures" (no amounts in the notice), the Cash book annexure points to a file named "Transaction explanations" (file-name matching, see matcher item), and the submission audit names the approver "Arjun CA · via Helm agent". Not verified: a paid model, a public link, a real client. |
| CA-DEMO-03 | Section 142(1) judge demo on the real MPS Infotecnics notice (AY 2021-22), sample client documents. WITHOUT an AI key (rule template drafts): `test_tax_mps142_extract.py` 14/14, `test_tax_mps142_e2e.py` 26/26, tn0 26, tn1 15, tn2 25, tn3_6 64, workflow_examples 22, notice_workflows 27, journey 27, assistant 11, desk 44, agent_workspace 20, all PASS; all nine Demo guide steps clicked in Chromium, ending at Hearing scheduled. WITH the real AI model (kilo-auto/free): `mps142_run_record.py` completed once in 11 min 19 s, record in `Docs/ca-tax/Demo/mps142_run_record.json`; draft v2 failed the adjournment check and was approved with a recorded exception, v3 passed 8/8. Submission without an acknowledgement is refused after CA approval. Correction: the first version of the e2e test did not prove that refusal (its check always passed). Fixed: matcher never matched documents named "TDS ...". Not done: income computation and schedules, automatic flag for the A.Y. 2025-26 Note 22 mismatch, physical sign-off (pending). |
