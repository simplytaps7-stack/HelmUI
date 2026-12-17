# Helm Backend Test Plan

> **Purpose:** Manual and automated verification checklist for backend implementation steps.  
> **Rule:** Mark items ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ only when executed and verified with evidence (command, response, log, or screenshot reference). Record failures with issue notes.

## How to use

- Run tests after each implementation slice; do not mark complete based on code intent alone.
- Capture evidence in `book-apr.md` for API-level checks and summarize status in `implement.md`.
- Physical/manual UI sign-off is tracked in `appprove.md`.
- Use local dev environment unless a test explicitly requires cloud/staging.
- For destructive or external side-effect tests, use mocks/sandbox accounts first.

## Immediate testing workflow (after implementation)

> **Boundary:** `steps.md` = implementation steps. `test.md` = verification/test execution only. `appprove.md` = physical/manual app verification for the user.

Follow immediately after each implementation slice, before marking anything ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦:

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
| S0-01 | API liveness | `GET /health` | `200`, `{ok:true,service:"helm-api"}` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Verified 2026-11-28 |
| S0-02 | v1 liveness | `GET /v1/health` | `200`, versioned ok response | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Verified 2026-11-28 |
| S0-03 | Readiness scaffold | `GET /v1/ready` | `200`, dependency statuses reported | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: real DB check, `database:ok` |
| S0-04 | Chat config | `GET /api/chat` | `200`, `{configured, model}` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Verified without key |
| S0-05 | Chat proxy | `POST /api/chat` with valid key | Stream/response from model; structured errors on failure | [ ] | Needs real `OPENAI_API_KEY` smoke |
| S0-06 | CopilotKit runtime | `ALL /api/copilotkit` | Endpoint responds; 503 when key missing, works with key | [ ] | Needs real key smoke |
| S0-07 | Me scaffold | `GET /v1/me` | `200`, dev user/preferences shape | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: DB-backed session payload |
| S0-08 | Preferences scaffold | `PATCH /v1/me/preferences` | `200`, validated theme update | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: persisted to DB |
| S0-09 | 404 envelope | `GET /v1/does-not-exist` | `404`, standard error envelope, `x-request-id` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Rechecked 2026-11-29 |
| S0-10 | Request ID | Any request | Response includes `x-request-id`; logs correlate | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: error responses include `x-request-id` |
| S0-11 | Typecheck/build | `pnpm --filter @helm/api typecheck && pnpm --filter @helm/api build` | Both pass | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Reverified 2026-11-29 |

## Step 1 - App Shell / Navigation / Identity

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S1-01 | DB-backed auth/session | Authenticated request to `/v1/me` | Real user from DB/session; unauthorized returns 401 envelope | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 dev session + 401 unauthenticated |
| S1-02 | Get me/profile | `GET /v1/me` | User profile, preferences, identity summary as designed | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 payload verified |
| S1-03 | Patch preferences | `PATCH /v1/me/preferences` | Persists theme/preferences; cross-session readback | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 theme `ocean` persisted |
| S1-04 | Agent identity get | `GET /v1/agent/identity` | Persisted identity fields returned | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 verified |
| S1-05 | Agent identity patch | `PATCH /v1/agent/identity` | Persists name/tone/avatar/showChatUpdates | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 persisted |
| S1-06 | Workspace summary | `GET /v1/workspace/summary` | Counts/badges/active task derived correctly | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 verified |
| S1-07 | List threads | `GET /v1/threads` | User-scoped threads, pagination/order | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 verified |
| S1-08 | Create thread | `POST /v1/threads` | Creates thread, returns ID/model | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 verified |
| S1-09 | Rename thread | `PATCH /v1/threads/:id` | Updates title/name; owner-scoped | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 verified |
| S1-10 | Archive thread | `POST /v1/threads/:id/archive` | Archived state persisted/excluded appropriately | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 verified; main guarded |
| S1-11 | List notifications | `GET /v1/notifications` | User-scoped notifications, deep link fields | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 verified |
| S1-12 | Read notification | `PATCH /v1/notifications/:id/read` | Marks read; idempotent | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 verified |
| S1-13 | Read all notifications | `POST /v1/notifications/read-all` | Marks all unread as read | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 verified |
| S1-14 | Frontend shell wiring | UI smoke | `store.tsx` loads shell data from backend; no localStorage source-of-truth for migrated fields | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: user physically verified/sign-off in `appprove.md` P1-P7 |
| S1-15 | Logout/session invalidation | `POST /v1/auth/logout` | Session removed; subsequent auth request 401 | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 verified |
| S1-16 | Cross-user owner scope | Second user cannot read other user's notification/thread data | 404/not found, no data leak | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29 seeded second user; read other notification returned 404 |


## Step 2 - Chat / AI

> **Advance test plan (filled 2026-11-29):** Tests below are the Step 2 verification targets to execute before Step 2 sign-off. Status/evidence updated as executed.

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S2-01 | Persist thread messages | POST/GET /v1/threads/:id/messages via payload_api/step2/test_step2.py | Owner-scoped messages/cards/tool traces persisted and reloadable | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS; frontend loads persisted messages; user physical sign-off PASS. |
| S2-02 | Chat streaming | POST /v1/chat/runs with Accept: text/event-stream smoke script | SSE emits ordered run/message events | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: SSE smoke PASS; observed 
un.started,message.delta,message.completed,run.completed; cancel path observed 
un.cancelled. Frontend streamChatRun wired. Browser/manual sign-off pending. |
| S2-03 | Cancel run | Start in-flight SSE run then POST /v1/chat/:runId/cancel | Server-side run cancelled; terminal event/status persisted | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: in-flight smoke PASS. Run 
un_880f1b5ae01248f98a1f returned status:cancelled, stream ended 
un.cancelled, assistant partial text persisted. |
| S2-04 | Card hydration contracts | GET /v1/tasks/:id (and same contract for browsers/files/artifacts/actions) | Explicit 501 
ot_implemented until domain services exist | [~] | 2026-11-29: /v1/tasks/:id payload smoke returned 501 contract. Other endpoints same stub pattern; real hydration deferred Steps 3/9/10. |
| S2-05 | Choice selection | POST /v1/chat/messages/:id/choices | Selection persisted; message card selectedId updated; owner-scoped | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS; frontend chooseOption wired; user physical sign-off PASS. |
| S2-06 | Attachments upload stub | POST /v1/files/upload + frontend attach flow | Metadata upload recorded; permission/size/type policy enforced as implemented | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: metadata stub payload PASS; frontend wired; user physical sign-off PASS. Binary/object storage + thread attach deferred Step 10. |
| S2-07 | Computer session endpoints | GET/POST /v1/computer/session, POST /v1/computer/actions | Owner-scoped session create/get/action stub with explicit deferred runtime | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS; user physical sign-off PASS. Real computer runtime/UI deferred Step 9. |
| S2-08 | API/web static checks | pnpm --filter @helm/api typecheck/build, pnpm --filter @helm/web typecheck | All pass | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: API typecheck/build PASS; web typecheck PASS. |
| S2-09 | Step 2 payload smoke script | python payload_api/step2/test_step2.py --base-url http://localhost:8787 | All implemented checks pass | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: 10/10 PASS. |

## Step 3 - Activity / Tasks / Approvals

> **Advance test plan (filled 2026-11-29):** Step 3 verification targets. Execute and record evidence before Step 3 sign-off.

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S3-01 | DB migration/schema | `pnpm --filter @helm/api exec drizzle-kit migrate` / migration apply; inspect tables | `actions`, `action_audits`, `activity_entries`, `tasks`, `task_events` created with indexes/FKs; additive only | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: `drizzle-kit migrate` applied `0002_step3_activity_tasks_actions.sql` successfully; additive tables/indexes/FKs per migration. |
| S3-02 | Action create/list | `POST /v1/actions` (or create helper path) + `GET /v1/actions?status=awaiting_review` | Owner-scoped action proposal persisted with hash/expiry/status | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: `payload_api/step3/test_step3.py` PASS create action 201, list awaiting 200 count>=1. |
| S3-03 | Action approve idempotent | `POST /v1/actions/:id/approve` twice (same idempotency key) | Same outcome; no duplicate side effect/audit corruption; hash/expiry enforced | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS; second approve returned 200 `idempotent:true`, same `outcome_unknown` deferred result. |
| S3-04 | Action deny idempotent | `POST /v1/actions/:id/deny` twice | Idempotent denied state; audited | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke `deny action idempotent` PASS (d1=200 d2=200 idempotent). |
| S3-05 | Action audit trail | `GET /v1/actions/:id/audit` | Ordered audit events include create/approve-or-deny with idempotency/hash details | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS GET audit 200. |
| S3-06 | Action expiry/hash guard | Approve expired or hash-mismatched action | 409/410-style domain error; no execution; audited rejection | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: expiry guard PASS (past expiresAt rejected 400). Hash mismatch PASS via controlled DB tamper fixture (`docker exec helmui-postgres-1 psql ... UPDATE actions SET hash='tampered...'`) -> approve 409 `action_hash_mismatch`. |
| S3-07 | Task create | `POST /v1/tasks` | Task row + initial plan/events created; owner-scoped DTO returned | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS create task 201 running status with plan/events. |
| S3-08 | Task detail/events replay | `GET /v1/tasks/:id`, `GET /v1/tasks/:id/events` | Detail and ordered event replay match persisted state | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS get task 200, events 200. |
| S3-09 | Task input | `POST /v1/tasks/:id/input` | Input persisted, event appended, status transition valid | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS 200 after task lifecycle adjusted to running on create. |
| S3-10 | Task cancel idempotent | `POST /v1/tasks/:id/cancel` twice | Cancelled/terminal-safe response; idempotent; event recorded appropriately | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS cancel 200, second 200 `idempotent:true`. |
| S3-11 | Activity feed | `GET /v1/activity` | Owner-scoped action/task/system entries ordered by date; includes deep-link IDs | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS GET /v1/activity 200. |
| S3-12 | Agent status/summary | `GET /v1/agent/status` or `/v1/events` + `GET /v1/workspace/summary` | Status/counts reflect real task/action state; no fabricated worker claims | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: Added `GET /v1/agent/status` (derived from persisted task state, explicit note that SSE/worker runtime not implemented). Payload smoke PASS; `/v1/workspace/summary` PASS. |
| S3-13 | Owner-scope negative | User B reads/approves User A action/task | 404/not found; no data leak | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: payload smoke PASS owner scope action GET returned 404 for second dev-session user. |
| S3-14 | Frontend wiring | UI smoke: Activity/Task/Review screens | Backend-backed list/detail/approve/deny/delegate; loading/error states sane | [~] | 2026-11-29: redesign pass implemented; web/api typecheck+build and payload 19/19 PASS. **P3-04/05/06/07 physical UI re-verification deferred by explicit user decision at Step 3 close (2026-11-29); redesign later.** |
| S3-15 | Static checks | `pnpm --filter @helm/api typecheck/build`, `pnpm --filter @helm/web typecheck` | Pass | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: API typecheck/build PASS; web typecheck PASS. |
| S3-16 | Step 3 payload smoke | `python payload_api/step3/test_step3.py --base-url http://localhost:8787` | All implemented checks pass | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-11-29: **19/19 PASS** (includes agent status, deny idempotent, expiry guard, hash-mismatch guard, owner-scope). |

## Step 9 - Browser / Agent Computer (advance targets, 2026-12-03)

> **Completed:** 2026-12-03. User approved Step 9 completion pass before Step 4 and provided physical sign-off. Desktop/computer runtime kept as-is. Legacy Step 2 computer stubs kept deprecated, not removed.

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S9-01 | Browser sessions list/create/detail | `GET/POST /v1/browser/sessions`, `GET /v1/browser/sessions/:id` | Owner-scoped session CRUD baseline works; 404 on other user | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: `payload_api/step9/test_step9.py --base-url http://localhost:8788` PASS (create/list/detail/owner-scope). |
| S9-02 | Browser control/navigate/read/screenshot/input | POST navigate/input/control, GET read/screenshot | Actions execute or return explicit worker-unavailable error; no 500 on expected missing worker | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: targeted smoke against temp API `:8788` PASS ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â control take/return, navigate `https://example.org` (200, url reflected), read (200, title "Example Domain", text length 917), screenshot (200, `image/png`, 75786 bytes), input click (200), input wait (200). `payload_api/step9/test_step9.py` extended with these assertions. |
| S9-03 | Browser close/delete contract | `POST /v1/browser/sessions/:id/close`, `DELETE /v1/browser/sessions/:id` | Owner-scoped; close/delete idempotent or clear; session marked closed | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: DELETE PASS and second DELETE idempotent/closed PASS. `/close` retained for compatibility (code path present, not individually smoke-asserted). |
| S9-04 | Browser SSE stream | `GET /v1/browser/sessions/:id/stream` Accept:text/event-stream | SSE snapshot/event/heartbeat frames; owner-scope enforced | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: smoke received 200 `text/event-stream` with `event:` snapshot frame. |
| S9-05 | Desktop/computer sessions contract | `/v1/computer/sessions*` create/list/get/action/observe/screenshot/control/close/delete/stream | Same contract/owner-scope; KDE-unavailable returns explicit error, not crash | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: smoke PASS create/list/detail/owner-scope/take_control/return/stream/observe/action(wait, actor=human)/delete. KDE desktop container running locally. |
| S9-06 | Hydration contract | `GET /v1/browsers/:id` | Real owner-scoped hydration for browser_sessions row | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: smoke PASS. |
| S9-07 | Legacy stubs deprecated but intact | `GET/POST /v1/computer/session`, `POST /v1/computer/actions` | Still respond as Step 2-compatible stubs; docs/code marked deprecated | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: smoke PASS; `routes/computer.ts` marked deprecated comment. |
| S9-08 | Static checks | `pnpm --filter @helm/api typecheck/build`, `pnpm --filter @helm/web typecheck` | Pass | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: API typecheck/build PASS; web typecheck PASS. |
| S9-09 | Step 9 payload smoke | `python payload_api/step9/test_step9.py --base-url http://localhost:8787` | All runnable checks pass; env-dependent checks explicitly reported | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: 28/28 PASS, 0 WARN, 0 FAIL against temp API `http://localhost:8788` (8787 already occupied). Extended smoke covers S9-02 navigate/read/screenshot/input. |
| S9-10 | Physical UI sign-off | `approve.md` P9-* | User verifies browser/desktop session UI, control, stream/preview, close/delete behavior | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | User physical sign-off 2026-12-03 (see approve.md Step 9). |
## Regression smoke (run after major slices)

- [x] `/health`, `/v1/health`, `/v1/ready` respond with expected shape
- [x] Auth required endpoints reject unauthorized requests
- [x] Owner scoping prevents cross-user access (Step 1 notification case)
- [x] Error envelope includes `code`, `message`, `retryable`, optional `details`
- [x] `x-request-id` present and logged
- [ ] No secrets/tokens/PII in logs (spot-check only)
- [x] `pnpm --filter @helm/api typecheck` passes
- [x] `pnpm --filter @helm/api build` passes






## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 6 - Apps / Connections (Connections-only, Composio) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-05)

> **Scope:** Connections only (Gmail + Google Calendar) via Composio connector layer. No raw Composio end-user search. No Memory CRUD. Step 1 Google Sign-In deferred (dev-session risk accepted).

| ID | Test | Result | Evidence / Notes |
|---|---|---|---|
| S6-01 | Connections schema migration | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `0004_step6_connections.sql` applied (`pnpm --filter @helm/api db:migrate`). |
| S6-02 | Catalog list | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `payload_api/step6/test_step6.py --base-url http://localhost:8791` PASS (3 items: gmail/calendar/computer). |
| S6-03 | Connections list owner-scoped | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Smoke list shape PASS; owner-scope negative covered (cross-user delete 404, owner row preserved). |
| S6-04 | Start connect (Composio) | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Missing-env path returns explicit 503 `composio_not_configured`. Live: Composio auth config IDs/API key verified in same project; link-create returned 201 redirect for Gmail+Google Calendar. |
| S6-05 | Callback finalize | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Invalid state -> 400 `invalid_state`. Live connect completed by user; running API showed `google-gmail status=connected externalAccountId present`, `google-calendar status=connected externalAccountId present`. |
| S6-06 | Disconnect | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Missing id 404; owner disconnect 200 then repeat 200 (idempotent). |
| S6-07 | Owner-scope negative | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Two dev sessions: user B delete user A connection -> 404; user A still sees own row. |
| S6-08 | Frontend Apps UI | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Apps catalog/search/connect/disconnect wired; user confirmed Composio connected in Apps. |
| S6-09 | Static checks | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `pnpm --filter @helm/api typecheck/build` PASS; `pnpm --filter @helm/web typecheck` PASS. |
| S6-10 | Step 6 payload smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `python payload_api/step6/test_step6.py --base-url http://localhost:8791` => 7 PASS, 0 FAIL, 0 SKIP. |

## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 7 - Mail (minimal Composio Gmail) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-05)

| ID | Test | Result | Evidence / Notes |
|---|---|---|---|
| S7-01 | Mail schema migration | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `0006_step7_8_mail_calendar.sql` applied (`mail_drafts`, `mail_messages`). |
| S7-02 | Mail list/detail/patch | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Smoke PASS: `GET /v1/mail` list shape 200. |
| S7-03 | Draft create/patch | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Smoke PASS: create draft 200/201 + patch 200. |
| S7-04 | Direct send blocked | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `POST /v1/mail/send` => 409 `approval_required`. |
| S7-05 | Sync (Composio) | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Smoke: explicit not-configured path handled. Live (connected Gmail): `POST /v1/mail/sync` => 200 `ok=true count=20`. |
| S7-06 | Step 7 smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `python payload_api/step7/test_step7.py --base-url http://localhost:8793` => 6 PASS, 0 FAIL, 0 SKIP. |
| S7-07 | Approval boundary | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Executor wired for approved `email.send` via Composio; direct send blocked. |

## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 8 - Calendar (minimal Composio Google Calendar) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-05)

| ID | Test | Result | Evidence / Notes |
|---|---|---|---|
| S8-01 | Calendar schema migration | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `0006_step7_8_mail_calendar.sql` applied (`calendar_events_cache`). |
| S8-02 | Events list | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Smoke PASS: `GET /v1/calendar/events` 200 list shape. |
| S8-03 | Direct create blocked | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `POST /v1/calendar/events` => 409 `approval_required`. |
| S8-04 | Sync (Composio) | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Smoke: explicit not-configured path handled. Live (connected Google Calendar): `POST /v1/calendar/sync` => 200 `ok=true count=0` (successful call; no events returned). |
| S8-05 | Step 8 smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `python payload_api/step8/test_step8.py --base-url http://localhost:8793` => 4 PASS, 0 FAIL, 0 SKIP. |
| S8-06 | Approval boundary | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Executor wired for approved `calendar.create|update|delete` via Composio; direct mutation blocked. |

**Implementation note (2026-12-05):** fixed Step 7/8 Composio execution to v3 `/tools/execute/{tool}` with `user_id` + `connected_account_id` (old `/actions/.../execute` path returned 404). API typecheck/build PASS.


## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 5 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Goals (local-first) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-06)

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S5-01 | Create/list goals | `POST/GET /v1/goals` | Owner-scoped goal persisted with milestones | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: `payload_api/step5/test_step5.py --base-url http://localhost:8787` 11/11 PASS. |
| S5-02 | Toggle milestone | `PATCH /v1/goals/:id/milestones/:milestoneId` | Done toggles; completedAt set/cleared | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: smoke PASS. |
| S5-03 | Status transitions | `PATCH /v1/goals/:id` | active/paused/completed validated | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: smoke PASS (pause/complete; bad status 400). |
| S5-04 | Owner-scope/validation | negatives | cross-user 404; missing 404; invalid status 400 | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: smoke PASS. |
| S5-05 | Static checks | typecheck | Pass | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: web typecheck PASS; API `tsc --noEmit` PASS. |
| S5-06 | Physical UI sign-off | `approve.md` P5-* | User verifies Goals create/toggle/status in UI | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: user sign-off (chat). |

## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 4 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Ideas (local-first) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-06)

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S4-01 | Ideas refresh/list | `POST /v1/ideas/refresh`, `GET /v1/ideas` | Owner-scoped ideas generated/listed | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: `python payload_api/step4/test_step4.py --base-url http://localhost:8787` 11/11 PASS. |
| S4-02 | Accept idea | `POST /v1/ideas/:id/accept` | Idea accepted; task created/linked | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: smoke PASS (201, status=accepted, taskId linked). |
| S4-03 | Dismiss idea | `POST /v1/ideas/:id/dismiss` | Dismissed with reason | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: smoke PASS. |
| S4-04 | Summary/owner-scope/validation | summary + negatives | `newIdeas` real; cross-user 404; missing 404; bad filter 400 | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: smoke PASS. |
| S4-05 | Static checks | typecheck | Pass | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: web typecheck PASS; API `tsc --noEmit` PASS. |
| S4-06 | Physical UI sign-off | `approve.md` P4-* | User verifies Ideas refresh/accept/dismiss in UI | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: user sign-off (chat: "ok sign off move to next i will verify and customize it later if passed the smoke test"). |

## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 10 - Files / Documents ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-06)

> **Signed off:** User confirmed "10 sign up and finish it" (2026-12-06). Local-first slice (filesystem + metadata folders); no S3/signed URLs.

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|---|---|---|---|---|---|
| S10-01 | Files schema/storage migration | apply migration / DB check | `files` table exists with owner/indexes; local storage path safe | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: `pnpm --filter @helm/api db:migrate` PASS (applied `0007_step10_files` after BOM fix). |
| S10-02 | Upload/list/detail/content/fields | `payload_api/step10/test_step10.py` | Authenticated upload persists bytes+metadata; list/detail/content/fields return owner-scoped data | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: PASS (15/15 on :8796, then 17/17 on :8787 after delete/folder extension). |
| S10-03 | Import + fill copy | `payload_api/step10/test_step10.py` | Import creates file record; fill creates new copy, original intact | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: PASS (import/fill/fill-copy downloadable). |
| S10-04 | Owner-scope/404/validation negatives | payload smoke | Cross-user file access denied/404; bad payload 400; missing 404 | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: PASS (owner-scope 404/404, missing 404, bad payload 400). |
| S10-05 | Hydration/delete/folder contract | `payload_api/step10/test_step10.py` | Real hydration; patch folder; delete then 404 | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: PASS (hydration 200, patch folder 200, delete 200 then GET 404). |
| S10-06 | Static checks | `pnpm --filter @helm/api typecheck/build`, `pnpm --filter @helm/web typecheck` | Pass | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: `pnpm --filter @helm/web typecheck` PASS; `npx tsc --noEmit` (apps/api) PASS; `pnpm --filter @helm/api build` PASS. |
| S10-07 | Physical UI sign-off | `approve.md` P10-* | User verifies Files list/detail/upload/fill flows | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-06: user chat sign-off "10 sign up and finish it". Live smoke also confirmed on restarted/running :8787 API. |

## Step 11 - Agent Tools / Capability Mapping (MVP, 2026-12-06)

| ID | Test | Result | Evidence |
|---|---|---|---|
| S11-01 | Tool manifests listed | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | GET /v1/agent/tools returns 10 manifests with schema/risk/approval. |
| S11-02 | Read/write tool execution | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | create_goal, list_goals, draft_email, 
emember, open_screen executed; owner-scoped. |
| S11-03 | Side effect gated | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `propose_event` returned `approval_required` and created Step 3 `calendar.create` action (`awaiting_review`); no direct calendar mutation. |
| S11-04 | Idempotency + receipts | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | same Idempotency-Key replayed same `runId`; `GET /v1/agent/tools/runs/list` returned receipts. |
| S11-05 | Validation/unknown tool | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | unknown tool => 404. |
| S11-06 | Build/migrate | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | API typecheck/build PASS; web typecheck PASS; migration `0010_step11_agent_tool_runs` applied. |

Smoke: `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS.
Chat wiring: Step 11 tool manifests dispatched by `/v1/chat/runs`; deterministic `/tool <name> <json>` and shortcut commands added for real execution without LLM key (API typecheck PASS).
Physical sign-off: ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ user signed off MVP 2026-12-06 (improvements later).

## Step 12 - Cross-Cutting Hardening (Plan Ãƒâ€šÃ‚Â§12) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â implementation complete (MVP+hardening, pending physical sign-off) (2026-12-06)

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S12-01 | Session hardening/dev-session gate | `/v1/me` preserved; dev-session works in controlled dev/test mode; prod gate in code | Ã¢Å“â€¦ | `payload_api/step12/test_step12.py --base-url http://localhost:8799` 12/12 PASS (dev session + /v1/me). Prod block is code-gated (`ALLOW_DEV_SESSION`/NODE_ENV). Google sign-in verified working by user (2026-12-06). |
| S12-02 | CSRF/rate limits/redaction | Mutating cookie routes CSRF-protected; limits configured; secrets redacted | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Smoke: cross-site Origin => 403 `csrf_blocked`; same-origin => 200. Rate-limit middleware wired for auth/chat/connections/actions/agent-tools. Logger redaction expanded. |
| S12-03 | Durable jobs/outbox | Jobs table/API + approved action execution records job + worker dispatch/retry | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Migration `0011_step12_jobs` applied; `/v1/jobs` list/get/enqueue/run-once owner-scoped; approved side-effect actions enqueue `action.execute.*` jobs; worker dispatches action/mail/calendar/ideas handlers with retry/backoff. Smoke: enqueue ideas.refresh + worker run-once PASS. |
| S12-04 | Object storage signed URLs/ACL | Upload/download uses storage interface + signed URL/ACL checks | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ (local adapter) | `GET /v1/files/:id/signed-url` issues HMAC token URL (5 min); `/v1/files/:id/content` allows owner session or signed token+uid; raw bytes verified. Local FS adapter active; S3 provider adapter/env wiring remains for production credentials. |
| S12-05 | Realtime replay | SSE event IDs/cursor replay/heartbeat verified | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Chat SSE emits IDs+heartbeat; chat run events persisted (`chat_run_events`, migration `0012_step12_chat_run_events`) and replayed via `Last-Event-ID`/`lastEventId` with DB fallback. Browser/desktop session streams emit IDs and replay recent `browser_session_events` on reconnect. |
| S12-06 | Search/indexing/observability | Search endpoints + structured logs/request IDs/metrics smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ (MVP) | `GET /v1/search?q=` owner-scoped keyword search across tasks/messages/files/mail/goals/ideas/activity. Request IDs (`x-request-id`), structured pino logs, secret redaction, rate limits, CSRF, action/tool audit receipts in place. Metrics/tracing external exporter not added (logs/request IDs provide baseline). |

Smoke: `python payload_api/step12/test_step12.py --base-url http://localhost:8799` => 6/6 PASS. Regression: Step 11 smoke 12/12 PASS on same build.


## Step 13 - Workflow Playbook Foundation (post-Step-12 extension) Ã¢â‚¬â€ implemented (pending physical sign-off)

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S13-01 | Migration/schema | `playbooks` + `playbook_versions` tables exist; owner FKs/indexes | Ã¢Å“â€¦ | `0013_step13_playbooks.sql` applied (`pnpm --filter @helm/api db:migrate` PASS, 2026-12-07); tables present in Postgres (`playbooks`, `playbook_versions`). |
| S13-02 | Playbook CRUD/version APIs | Create/list/get/patch/delete + create/list/get version owner-scoped | Ã¢Å“â€¦ | `python payload_api/step13/test_step13.py --base-url http://localhost:8787` => 10/10 PASS (create/list/get/patch/version/delete). |
| S13-03 | Mixed step kinds validation | Accepts desktop/browser/api/script/file/condition/approval; rejects invalid kind/payload | Ã¢Å“â€¦ | Smoke PASS: mixed `desktop+api` accepted; bad kind rejected 400. |
| S13-04 | Owner-scope/404/400 | Cross-user 404; missing 404; invalid body 400 | Ã¢Å“â€¦ | Smoke PASS: cross-user get/patch/delete 404; missing version/pb 404; bad create/kind 400. |
| S13-05 | Static checks | API/web typecheck/build pass | Ã¢Å“â€¦ | 2026-12-07: `pnpm --filter @helm/web typecheck` PASS; `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS (exit 0); `npx --no-install tsc -p apps/api/tsconfig.json` build PASS (exit 0); smoke rerun `python payload_api/step13/test_step13.py --base-url http://localhost:8787` => 10/10 PASS. |
| S13-06 | Physical UI sign-off | Create mixed playbook (1 desktop + 1 api), save, reload, same data shown | Ã¢Å“â€¦ | 2026-12-07: user confirmed Step 13 physical pass (Ã¢â‚¬Å“step 13 is done sign it upÃ¢â‚¬Â). |

## Step 14 - Run engine + live history (post-Step-12 extension) - implemented (pending physical sign-off)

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
| S14-09 | Physical sign-off | Run 3-step mixed playbook, live updates, approval pause then complete, reload shows history | PENDING | Needs user physical sign-off in running web UI. |

## Step 15 - Record demo -> draft playbook (implemented, pending physical sign-off)

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S15-01 | Migration/schema | `workflow_recordings` exists; owner/session/status indexes | PASS | `0015_step15_workflow_recordings.sql` applied (`pnpm --filter @helm/api db:migrate` PASS, 2026-12-08, after BOM fix). |
| S15-02 | Start/stop recording APIs | Owner-scoped start/stop; desktop starts/stops KDE workflow; invalid/missing/cross-user rejected | PASS (API) | `payload_api/step15/test_step15.py --base-url http://localhost:8787` => 17/17 PASS: start missing session 404, start browser recording 201, stop 200, stop idempotent. Desktop start/stop path returned explicit `502 kde_workflow_start_failed` when KDE not configured/running (handled explicitly). |
| S15-03 | Events/evidence capture | Recording captures session/KDE workflow events with timestamps + evidence refs | PASS (MVP) | Smoke: browser recording captured session/source metadata; draft/evidence arrays persisted (empty event window in smoke). Desktop path uses KDE workflow artifact/event collector when KDE workflow is available (code path present; not live-KDE-verified in this run). |
| S15-04 | Draft generation | Stop -> draft produces ordered playbook steps with evidence; saves NEW draft version/playbook; never auto-publish | PASS | Smoke: draft generated+saved 201 (`v1`, steps>=1), recording linked to draft, draft playbook/version exists, version status `draft`, ordered steps present. Second draft created new version `v2` (no mutation). |
| S15-05 | Owner-scope/validation negatives | cross-user 404; missing 404; invalid mode/body 400; duplicate active recording 409/explicit | PASS | Smoke: owner-scope get/stop 404, missing session 404, bad body 400, duplicate active recording 409 `conflict`. |
| S15-08 | Auto-record junk guard | empty auto-record finalize should not create junk draft playbook | PASS (code+typecheck) | 2026-12-08: uto-record.ts skips draft playbook/version creation when no meaningful events/evidence captured; marks recording stopped with metadata skippedEmptyDraft. API typecheck PASS; Step 15 smoke 17/17 PASS. |
| S15-06 | Static checks | API/web typecheck/build pass | PASS | 2026-12-08: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/api build` PASS; `npx --no-install tsc -p apps/web/tsconfig.json --noEmit` PASS. |
| S15-07 | Physical sign-off | Record simple KDE/browser task, stop, draft appears with evidence, edit/save draft, reload shows saved draft | PENDING | Deferred by user (physical signoff later). |
## Step 16 - Visual flow + safe manual improvement (implemented, pending physical sign-off)

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S16-01 | Graph payload API | Owner-scoped graph for playbook version: nodes by step kind (visual/non-visual), edges by dependsOn/order; backend-only => backend nodes only | PASS | 2026-12-08: `payload_api/step16/test_step16.py --base-url http://localhost:8787` 14/14 PASS (`GET /v1/playbooks/:id/graph?version=` returns nodes/edges/backendOnly; mixed visual+backend). |
| S16-02 | Run-state mapping | Run step states map onto graph nodes by step id/status | PASS (UI/code) | Playbooks UI maps `activeRun.stepStates` onto graph nodes by step id and colors status (queued/running/succeeded/failed/waiting_approval). React Flow editor supports drag/connect/add/remove nodes and "Save graph as new draft" (new draft version, no auto-publish). Node details show action/input, output/error, approval/action IDs, timestamps, and embedded step evidence links/media when available. Web typecheck PASS (2026-12-08). |
| S16-03 | Suggest fix draft version | Failed run creates NEW draft version with reason+proposed edits metadata; does not mutate published version; no permission/approval auto-expansion | PASS | Smoke: failed run -> `POST /v1/workflow-runs/:id/suggest-fix` created draft v2 (no publish), source v1 unchanged, suggestedFix metadata present. |
| S16-04 | Publish immutability/rollback | Publish is explicit; selected version publish only; prior versions remain selectable | PASS (API/UI) | Smoke: `POST /v1/playbooks/:id/versions/:version/publish` explicit publish PASS. UI has version selector + Publish button; versions remain listable/selectable. |
| S16-05 | Owner-scope/validation negatives | cross-user 404; missing 404; invalid 400 | PASS | Smoke: graph owner-scope 404, suggest-fix owner-scope 404, suggest-fix non-failed 409. |
| S16-06 | Static checks | API/web typecheck/build pass | PASS | 2026-12-08: API/web typecheck PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/web build` PASS. |
| S16-07 | Physical sign-off | graph+live node status visible; failed run -> draft fix -> manual publish; previous version selectable | PENDING (deferred) | User asked to skip sign-off for now. |

- 2026-12-08: Step 14 deterministic/no-fake-replay hardening + auto ad-hoc->draft conversion. workflow-runs: unsupported/under-specified steps now fail explicitly (no fake replay) for unknown kind, missing browser sessionId, missing api tool, script/file/unsupported browser-desktop actions; successful non-chat-fast-path runs with >=2 steps auto-save as NEW draft playbook/version (deduped by source playbook+version, metadata autoSavedFromRun) and emit run.auto_saved_playbook. playbooks list DTO now includes metadata. Step 14 smoke extended (31/31 PASS, includes auto-save heuristic). Regressions: Step 15 17/17, Step 16 14/14 PASS. API/web TS PASS; API build PASS.

## Step 17 - Skills + Helm Safety Sentinel (read-only MVP, post-Step-16 extension) â€” implemented (pending physical sign-off) (2026-12-09)

> **Gate satisfied:** Step 17 docs were prepared before implementation. P17 physical sign-off pending (deferred by user).

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S17-01 | Static checks | API/web typecheck/build pass (web only if touched) | PASS | 2026-12-09: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS (exit 0); `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/web typecheck` PASS (exit 0). |
| S17-02 | Skill package validation | Valid `SKILL.md` frontmatter+body accepted; malformed YAML/frontmatter rejected | PASS | 2026-12-09: scanner probe + smoke: `safe-ok` approved; `bad-frontmatter` blocked/quarantined (`invalid_frontmatter`). Real bundled `helm-safe-demo/SKILL.md` approved after BOM-safe parse fix. |
| S17-03 | Sentinel blocks dangerous skills | Prompt injection, secret exfil, shell/download/exec, base64/obfuscation, traversal, binary/executable samples blocked/quarantined | PASS | 2026-12-09: scanner probe PASS â€” injection blocked (`prompt_override`,`reveal_secrets`), exfil/shell blocked (`dangerous_exec`,`sensitive_paths`), obfuscation blocked (`obfuscation`), traversal blocked (`path_traversal`), binary/executable blocked (`disallowed_file_type`). |
| S17-04 | Approved skill exposure only | Only approved bundled/local skills listed/viewable; blocked/warning/quarantined not loadable | PASS | 2026-12-09: smoke PASS â€” `skills_list` returned only approved `helm-safe-demo`; blocked fixture names not exposed; `skill_view` for blocked name => 404 no content leak. |
| S17-05 | Agent tools | `skills_list` / `skill_view` work owner-scoped + bounded; unknown => 404; non-approved => no content leak | PASS | 2026-12-09: smoke PASS (12 tools incl. `skills_list`,`skill_view`); `skill_view` unknown => 404; invalid name => 400; blocked name => 404 with no leaked malicious content. Auth required (401). |
| S17-06 | No-permission-bypass guard | Skill content cannot bypass owner-scope/Step 3 approvals; no side-effect execution path added | PASS (code) | 2026-12-09: read-only tools only (`skills_list`,`skill_view`), no side effects, no Step 3 bypass, no remote install; skill content returned with untrusted-instruction note. No new mutation routes. |
| S17-07 | Audit/report evidence | Scan report records source/hash/files/findings/score/decision/scanner version; secrets redacted | PASS (MVP) | 2026-12-09: `apps/api/src/lib/skills.ts` writes JSON scan report metadata (source/hash/files/findings/score/decision/scannerVersion/scannedAt) to `apps/api/.data/skill-scans/` (content not duplicated); secret-like findings reported by code/message only. |
| S17-08 | Smoke script | `python payload_api/step17/test_step17.py --base-url http://localhost:8787` passes | PASS | 2026-12-09: `python payload_api/step17/test_step17.py --base-url http://localhost:8787` => 17/17 PASS. Regression: `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS. |
| S17-09 | Physical sign-off | User verifies approved skill visible/loadable and blocked skill rejected with clear reason | PENDING | On hold (user will sign off after testing). |


## Step 18 - Skills Controlled Install/Enable + Hardening (post-Step-16 extension) â€” implemented (sign-off on hold) (2026-12-09)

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
| S18-09 | Physical sign-off | User verifies blocked cannot install/enable; approved/warning flows behave as designed | PENDING | On hold (user will sign off after testing). |




## Step 19 - Agent Identity Customization (name/avatar/POV/chat commands) â€” implemented (sign-off on hold) (2026-12-09)

> **Gate satisfied:** Step 19 docs prepared before code. P19 physical sign-off pending.

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S19-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-09: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS (EXIT:0); `pnpm --filter @helm/web typecheck` PASS (EXIT:0). |
| S19-02 | Identity API | GET/PATCH identity persists name/tone/avatar/pov/showChatUpdates; accepts preset or safe image URL/data-image avatar; rejects invalid avatar | PASS | 2026-12-09: `python payload_api/step19/test_step19.py --base-url http://localhost:8787` => 8/8 PASS (defaults include `pov`; PATCH persists name/tone/avatar URL/pov/showChatUpdates; data:image avatar accepted; `javascript:` avatar rejected 400; `/v1/me` includes `pov`; auth 401). |
| S19-03 | Chat prompt uses identity | Chat system prompt includes saved agent name/tone/pov (no fixed-name claim) | PASS (code) | 2026-12-09: `apps/api/src/routes/chat-v1.ts` builds system prompt from saved `agent_identities` name/tone/pov. |
| S19-04 | Chat commands | `/name` and `/avatar` update identity; `/whoami`/`/status` show agent name | PASS (code) | 2026-12-09: `apps/web/src/Chat.tsx` handles `/name`, `/avatar`, natural-language name/avatar changes and updates identity via store/API; `/status` and `/whoami` include agent name/POV. |
| S19-05 | Smoke script | `python payload_api/step19/test_step19.py --base-url http://localhost:8787` passes | PASS | 2026-12-09: 8/8 PASS. Regression: `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS. |
| S19-06 | Physical sign-off | User verifies settings save + chat reflects identity | PENDING | On hold. |


## Step 20 - Live Interactive Browser (Playwright + CDP + SSE stream MVP) â€” implemented (MVP, 2026-12-09)

> **Gate:** Step 20 docs/gate prepared before code.

| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| S20-01 | Static checks | worker/api/web typecheck/build pass | PASS | 2026-12-10: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS (exit 0); `npx --no-install tsc -p apps/browser-worker/tsconfig.json --noEmit --incremental false` PASS (exit 0); `pnpm --filter @helm/web typecheck` PASS. |
| S20-02 | Live stream auth/owner-scope | unauth/other-user cannot subscribe to session live stream | PASS (API smoke, partial) | 2026-12-10: temp stack smoke (`:18797` API + `:18796` browser-worker, Playwright+CDP) `python payload_api/step20/test_step20.py --base-url http://localhost:18797` => `{"ok":true,...,"unauth":401}`. Cross-user owner-scope not separately re-run; route uses existing owner-scoped session lookup. |
| S20-03 | Live frames | browser session emits CDP screencast frames over SSE live stream | PASS (smoke) | 2026-12-10: same smoke PASS, `live.ready=true live.frame=true` (SSE `ready` + `frame` events from CDP screencast). |
| S20-04 | Interactive input | click/text/scroll/key reaches Playwright session | PASS (API smoke, partial) | 2026-12-10: smoke PASS posted `scroll` and `text` to `/v1/browser/sessions/:id/input` with `actor:'human'` (200). Web UI also wired for click/scroll/text/Enter/Backspace/Tab/Esc (code path); manual browser control evidence pending. |
| S20-05 | Smoke script | `payload_api/step20/test_step20.py` passes (where feasible) | PASS | 2026-12-10: PASS on temp isolated stack (`http://localhost:18797` API, `http://localhost:18796` worker). Command: `python payload_api/step20/test_step20.py --base-url http://localhost:18797` |
| S20-06 | Physical sign-off | user sees live browser and can control it | PENDING | Requires user physical UI sign-off on restarted normal stack (`:8787`). |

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

## Workflow Unified Builder + Execution Workspace (docs gate only — NOT STARTED, 2026-12-12)

> Gate: documentation only. No implementation/tests/migrations before explicit slice alignment. Reuse existing DB+worker, React Flow, Playbook registry, Workflow Run engine, autonomous agent runtime, approvals, recording APIs. No LangGraph/Temporal/new orchestration engine/new Playbook DB/duplicate registries. Auto-record OFF by default. Ordinary chat must not auto-create Playbooks. Only verified+activated versions auto-reusable.

### WU-S1 — Shared Playbook provenance
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S1-01 | Static checks | API/web typecheck/build pass for touched scope | PASS | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS (exit 0); `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api build` PASS. |
| WU-S1-02 | Provenance contract | Playbook/version/run DTOs expose normalized `origin` + source refs (`manual|autonomous_chat|recording|run_save|api|unknown`) owner-scoped | PASS (code + sanity) | 2026-12-12: added `apps/api/src/lib/provenance.ts` (`normalizeOrigin`, `provenanceDto`, `withProvenance`). Canonical origin=`recording` (not `workflow_recording`); aliases normalized (`workflow_recording`/`record_demo`->`recording`, `chat`/`autonomous-chat`->`autonomous_chat`, `saved_from_run`/`run-save`->`run_save`) without breaking existing records. Playbook/version DTOs include `provenance`; workflow run DTO includes top-level `playbookId`+`playbookVersion` (DB columns, reliable for historical runs) and metadata-inferred `provenance`. Sanity script PASS (manual/recording/run_save/autonomous_chat/unknown + alias cases). |
| WU-S1-03 | Manual/builder provenance | Manual create/save-version records `origin=manual` (or equivalent) without changing run behavior | PASS (code path) | 2026-12-12: `POST /v1/playbooks` and `POST /v1/playbooks/:id/versions` stamp metadata `origin=manual, createdBy` (metadata-first). No run-engine logic changed. |
| WU-S1-04 | Recording provenance | Recording-generated draft carries `origin=recording` + recording/session refs; appears in Saved Playbooks | PASS (code path) | 2026-12-12: `workflow-recordings` draft generation stamps playbook/version metadata with `origin=recording`, `sourceRecordingId`, `sessionId`, `sessionMode`, `createdBy`; draft response includes provenance. Existing save/list flow unchanged. |
| WU-S1-05 | Run/save provenance | Run-saved draft/autonomous-generated draft carry correct origin + source run/chat refs; no duplicate playbook row for same source action | PASS (code path, partial) | 2026-12-12: manual save-run-as-playbook and auto-saved-from-run playbooks/versions stamp `origin=run_save` + source run/playbook/version refs. Existing auto-save dedupe (`sourcePlaybookId+sourceVersion+autoSavedFromRun`) preserved. **Autonomous-chat Playbook creation path is NOT implemented in WU-S1** (only normalization contract recognizes `autonomous_chat` source refs/aliases for future compatibility). No state-mutating runtime smoke executed. |

### WU-S2 — Unified execution workspace read model
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S2-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api build` PASS. |
| WU-S2-02 | Unified list/read model | Workspace lists agent runs and workflow runs with distinct IDs/status/source/origin/timestamps/playbook refs; linked counterpart refs visible when present | PASS | 2026-12-12: `GET /v1/execution/runs` returns 200 with keys `agentRuns,items,routes,workflowRuns`; normalized items include distinct `kind/id/status/source` + `linkedAgentRunId`/`linkedWorkflowRunId` + playbook refs. Web workspace renders filter/list/detail. |
| WU-S2-03 | History/detail | Current and historical runs inspectable; agent events and workflow events remain separate streams | PASS | 2026-12-12: workspace detail panel shows selected run metadata; agent events (`/v1/agent/runs/:id/events`) and workflow events (`/v1/workflow-runs/:id/events`) remain separate endpoints/IDs (no merged stream). User reported physical UI verification completed (specific checks not enumerated). |
| WU-S2-04 | Restart/refresh persistence | Refresh/restart restores run lists/detail from persisted backend state | PASS (user-reported) | 2026-12-12: workspace list loads from persisted `/v1/execution/runs` on mount/refresh; manual Refresh action present. User reported physical UI verification completed; agent did not observe specific restart/refresh checks. |
| WU-S2-05 | Start controls | Workspace can start autonomous agent run and start/run selected saved Playbook (fresh workflow run) | PASS (user-reported) | 2026-12-12: workspace includes start controls for autonomous agent run (`/v1/agent/runs`) and selected Playbook run (`/v1/playbooks/:id/run`). User reported physical UI verification completed; agent did not observe specific click-through checks. |
| WU-S2-06 | Regression smokes (non-destructive) | Existing Step 13/14/16 flows remain green | PASS | 2026-12-12: `python payload_api/step13/test_step13.py --base-url http://localhost:8787` 10/10 PASS; `python payload_api/step14/test_step14.py --base-url http://localhost:8787` 32/32 PASS; `python payload_api/step16/test_step16.py --base-url http://localhost:8787` 14/14 PASS. |

### WU-S3 — Live Playbook node-status visualization
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S3-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS. `pnpm --filter @helm/web typecheck` PASS. |
| WU-S3-02 | Real graph render | Running Playbook loads actual saved React Flow graph for selected version (no fake graph) | PASS (user-reported) | 2026-12-12: PlaybooksScreen renders saved graph (`/v1/playbooks/:id/graph?version=`) via ReactFlow; selecting a run loads that run's playbook/version graph (`openWorkflowRunById` / run-history click sets version + `loadGraph`). Fallback to step list only when no saved graph nodes exist. User reported "verified all good" for provided checklist. |
| WU-S3-03 | Event-to-node mapping | Persisted workflow run/step events map to correct node IDs; states show pending/running/succeeded/failed/skipped/approval-required | PASS (code + user-reported) | 2026-12-12: node overlay uses `activeRun.stepRuns||activeRun.stepStates` matched by `(stepId||id)===node.id`; status color/label covers pending/running/succeeded/failed/skipped/cancelled/blocked/approval-required; current step highlighted. User reported verified. |
| WU-S3-04 | Live refresh/replay | Progress/current step updates via existing polling/subscription; historical replay renders from persisted events | PASS (user-reported) | 2026-12-12: active non-terminal run polled every 2s (`loadRun` + `loadRuns`); existing SSE `watchRun` (`/v1/workflow-runs/:id/events`) still appends events and refreshes on done; selecting historical run loads persisted run detail/step states. User reported verified. |
| WU-S3-05 | Evidence inspection | Node/run panel shows actual inputs/outputs/errors/approval state; editing graph does not mutate active/historical run evidence | PASS (user-reported) | 2026-12-12: run timeline shows progress/current step, per-step status/error/output JSON and approval action id; node detail shows status/timestamps/approval action/error/output. Graph editor Save/Save draft only calls playbook version save endpoints; no run/step-run mutation path added. User reported verified (including historical evidence unchanged after edits). |

### WU-S4 — Autonomous Chat -> Playbook generation
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S4-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/api build` PASS. |
| WU-S4-02 | Explicit reusable request creates draft | Reusable workflow request generates structured plan -> validated shared graph -> Playbook + initial draft version before execution | PASS (temp-API smoke) | 2026-12-12 temp built API (port 8799, isolated process): prompt "Create a workflow to list my tasks and goals..." returned draft-created response/cards; created playbook `pb_b514f449eba5484ca8b1` v1 `draft`, 3 steps (`api list_tasks`, `api list_goals`, `approval`). No run started during generation. |
| WU-S4-03 | Ordinary chat excluded | Ordinary question/non-reusable chat does not create Playbook or draft version | PASS (temp-API smoke) | 2026-12-12 same temp API: prompt "hello there, what can you do?" returned normal chat response; `ORD_NEW_PLAYBOOKS=0`. |
| WU-S4-04 | Editable/runnable draft | Generated draft appears in Saved Playbooks, opens in existing React Flow builder, and runs via existing Workflow Run engine | PASS (API/run-engine) / PENDING UI | 2026-12-12: draft persisted/listed via playbooks API and runnable via existing engine (`POST /v1/playbooks/pb_b514f449eba5484ca8b1/runs` version 1 => run `wfr_1891d908233545fe909b` queued). UI open/edit visual confirmation pending WU-S4-P01. |
| WU-S4-05 | Provenance/duplicate guard | Draft carries `origin=autonomous_chat` + source chat refs; duplicate explicit request does not create duplicate playbook | PASS (temp-API smoke) | 2026-12-12: playbook/version provenance `origin=autonomous_chat` with `sourceChatThreadId` + `sourceMessageId` + `createdBy`; same prompt repeated => "already exists", `DUP_CREATED_COUNT=1`. |

### WU-S5 — Recording integration
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| WU-S5-01 | Static checks | API/web typecheck/build pass | PASS | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/web typecheck` PASS. |
| WU-S5-02 | Auto-record default OFF | No implicit recording on normal sessions/actions unless explicitly enabled/started | PASS (code + API smoke) | 2026-12-12: schema default `autoWorkflowRecording=false`; `isAutoWorkflowRecordingEnabled` returns stored pref default false; `/v1/me` returns `autoWorkflowRecording:false` on temp API. Manual explicit start endpoint still used (`POST /v1/workflow-recordings/start`). |
| WU-S5-03 | Recording -> draft Playbook | Explicit recording produces draft Playbook/version in shared graph format with source recording/session refs; no auto-publish | PASS (temp-API smoke) | 2026-12-12 temp built API: start browser recording `wfrc_7474658fa0484a3a9d1b` -> stop -> draft saved as playbook `pb_0f8a999dc57b4bf296c1` v1 status `draft`, provenance `origin=recording`, `sourceRecordingId=wfrc_...`; version also `draft` + recording provenance. No publish call. |
| WU-S5-04 | Editable/runnable draft from recording | Draft appears in Saved Playbooks, opens in builder, runnable via existing Workflow Run engine (fresh run) | PASS (API/run-engine) / PENDING UI | 2026-12-12: draft playbook/version persisted and runnable via existing engine (`POST /v1/playbooks/:id/runs` => run `wfr_147bd9e544614cbcbbec` queued). UI open/edit visual confirmation pending WU-S5-P01. |
| WU-S5-05 | Provenance/run visibility | Recording-generated runs carry provenance and appear in unified workspace filters | PASS (temp-API smoke) | 2026-12-12: workflow run DTO carried `origin=recording`, `sourceRecordingId`; `/v1/execution/runs` item included same provenance for the workflow run (after run-provenance copy fix + rebuild). |

### WU-S6 — Verification and automatic reuse lifecycle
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
| WU-A-05 | Regression/restart | Refresh/reconnect/restart preserves history; existing manual workflow + Steps 0–7 behaviors show no regression | PLANNED |  |

| WU-A-05 | Regression/restart | Refresh/reconnect/restart preserves history; existing manual workflow + Steps 0–7 behaviors show no regression | PLANNED |  |

## Playbook Workflow Execution inside existing Autonomous execution (read-only) (docs/planning only — NOT STARTED, 2026-12-13)

> Gate: no code changes before explicit user approval for AEX-S2. Agent Execution Graph (`agentGraph`, event/cycle-derived) must remain unchanged.

### AEX-S1 — Audit + implementation plan (docs only)
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| AEX-S1-01 | Read-only audit | Confirm agent graph data path, workflow graph/run APIs, and gap documented; no code/DB changes | PASS (code-inspected) | 2026-12-13: inspected `PlaybooksScreen.tsx` (agentGraph/event-derived; workflow builder overlay separate), `routes/agent.ts`, `lib/agent-runtime.ts`, `routes/playbooks.ts`, `routes/workflow-runs.ts`, `lib/workflow-runs.ts`, `routes/execution.ts`; git history `f5b1bae/c7069e5/1f60cbd`. No live API/UI run (8787 not listening). |

### AEX-S2 — Autonomous card selection/state branch (COMPLETE code, pending physical UI)
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| AEX-S2-01 | Static checks | `pnpm --filter @helm/web typecheck` PASS | PASS | 2026-12-13: `cd apps/web && npx tsc --noEmit -p tsconfig.json --pretty false` exit 0. `pnpm --filter @helm/web build` started but exceeded 120s shell timeout in this environment (no compile error observed before timeout); not marked PASS. |
| AEX-S2-02 | Agent default unchanged | Opening Autonomous execution card shows existing agent runs/graph/details with no behavior change | PASS (code) / PENDING physical | Code: `execKind` defaults to `agent`; agent branch still renders existing `agentGraph`/ReactFlow unchanged and agent controls unchanged. No live UI verification (API 8787 not running). |
| AEX-S2-03 | Workflow selection loads real data | Selecting workflow run loads run detail via existing API; no agentGraph mutation | PASS (code) / PENDING physical | Code: Workflow Run button / workspace workflow item sets `execKind='workflow'` and calls existing `openWorkflowRunById()` (`/v1/workflow-runs/:id` + existing graph/run loaders). Agent graph memo untouched. No live UI/API verification. |

### AEX-S3 — Workflow graph render + live overlay in Autonomous card (PLANNED)
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| AEX-S3-01 | Static checks/build | web typecheck/build PASS; API typecheck/build PASS if touched | PLANNED |  |
| AEX-S3-02 | Real saved graph | Workflow run renders actual saved Playbook version nodes/edges/order/dependsOn in Autonomous execution card | PLANNED |  |
| AEX-S3-03 | Status overlay | Node states map from persisted stepRuns/stepStates: pending/running/waiting_approval/succeeded/failed/skipped (+blocked/cancelled if present) | PLANNED |  |
| AEX-S3-04 | Evidence/progress | Current step, progress, outputs/errors/approval action/evidence visible; no fabricated values | PLANNED |  |
| AEX-S3-05 | Live updates | Existing SSE/poll updates workflow node states without page reload | PLANNED |  |
| AEX-S3-06 | History/refresh/restart | Historical run shows original playbook version; refresh/restart preserves history | PLANNED |  |

### AEX-S4 — Regression/manual acceptance (code/static COMPLETE, runtime pending)
| ID | Test | Expected | Status | Evidence |
|---|---|---|---|---|
| AEX-S4-01 | Agent graph regression | Existing agent run graph/cycles/events/cancel/delete/start unchanged | PASS (code) / PENDING runtime | 2026-12-13: no changes to `agentGraph` memo or agent load/cancel/delete handlers; web typecheck PASS. No live UI regression run. |
| AEX-S4-02 | Manual playbook run | Manual-created playbook run visible in Autonomous execution card with real graph+states | PENDING runtime | API 8787 not running; no manual run executed. |
| AEX-S4-03 | Chat-created playbook run | Autonomous-chat-created playbook run visible in Autonomous execution card with real graph+states | PENDING runtime | Not executed. |
| AEX-S4-04 | Recording-created playbook run | Recording-created playbook run visible in Autonomous execution card with real graph+states | PENDING runtime | Not executed. |
| AEX-S4-05 | Approval pause/resume | Approval node/state pauses then resumes visibly; same workflow run continues | PENDING runtime | Not executed. |
| AEX-S4-06 | Non-destructive smoke | Existing step13/14/16 smokes pass (or equivalent non-destructive checks) | PENDING | No API server running for smoke scripts. |



## Document Intelligence workstream (docs gate only — NOT STARTED, 2026-12-14)

> No implementation/tests executed for B1/B2 in this docs-prep task. Real OCR runtime verification must not be claimed without real service/GPU evidence.

### B1/B2 — PaddleOCR-VL integration (DOCS PREPARED)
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
- Browser verification: NOT VERIFIED by browser automation/click-through. Evidence limited to existing Vite dev server on 127.0.0.1:5173 returning HTTP 200 for / and pnpm --filter @helm/web typecheck/build PASS. Vite proxies /v1 and /api/copilotkit to 127.0.0.1:8787; port 8787 is occupied by unrelated openmuse-standalone process (PID 18584, not Helm API) returning 401/404, causing /api/copilotkit runtime_info 403/401 error in UI. Helm API could not be started for browser flow because Postgres is unavailable.
- Email E2E: Created focused script payload_api/email/test_email_management_e2e.mjs (Node/fetch, follows payload_api/docproc/test_e2e_digital.mjs convention; no real send; checks sync/list/search/read/triage/create-task/draft create-reopen-update-same-direct-send-block/action-awaiting-review/no-side-effect-audits). Syntax check PASS (
ode --check). Execution NOT RUN (blocked: no Helm API + DB).
- Step 7 regression: NOT RUN. Blocker: postgresql-x64-17 service Stopped (Automatic). Latest PG log C:\Program Files\PostgreSQL\17\data\log\postgresql-2026-12-10_204449.log shows database system was interrupted; last known up at 2025-12-19 20:04:45 IST, utomatic recovery in progress, then PANIC: replication checkpoint has wrong magic 2001363197 instead of 307747550; pg_ctl status -D "C:\Program Files\PostgreSQL\17\data" => 
o server running. Did not start/modify DB/service/config (unsafe). Helm API temp start on 8790 failed with DB ECONNREFUSED (no listener on 5432).
- Approval path trace (static): web EmailSheet passes draftId in createAction('email.send', {draftId,...}); store posts to POST /v1/actions (data record passes through). gent-tools.send_email accepts/passes draftId. ctions create schema allows data record. executeEmailSendAction (sole send owner; approval path only, worker disabled for email.send) uses to/subject/body/cc/bcc and provider receipt/claim guards; it does NOT read/apply draftId (no draft status transition/lookup). Direct /v1/mail/send remains 409 approval_required. No real provider send attempted.

## GOV-G1 — Governance before destructive execution (2026-12-16)
- API typecheck PASS; API build PASS.
- `payload_api/governance/test_governance.py` 10/10 PASS (script waits, approval bound to command, deny blocks, approve runs, no approve/deny flip either way, file read free, file write gated, sibling-prefix path blocked).
- `payload_api/workflow_step7/agent_workflow_harness.mjs` 15/15 PASS (adds: agent cannot start draft playbook). Harnesses step1 12/12, step2 8/8, step3 8/8, step4 6/6, step6 12/12 PASS.
- Smokes: step4 11/11, step5 11/11, step6 7/7, step7 6/6, step8 4/4, step10 17/17, step11 12/12, step12 12/12, step13 10, step14 32/32, step16 14/14, step19 8/8; ewf1 9/10 (track_website: sandbox blocks example.com).
- Pre-existing, unchanged: step2 1 fail (test still expects 501 stub on /v1/tasks/:id); step3 18/19 (needs Docker); step9/15/17/18/20 need KDE desktop, browser worker or Windows `cmd`.

## H2-01 — Harness 2 self-improvement loop (2026-12-16)
- API typecheck PASS; API build PASS.
- `payload_api/harness2/test_harness2.py` 17/17 PASS with LLM editor (model rewrite probed alongside deterministic edits) and 17/17 PASS with no LLM key (composed edits score 3 > best single 2.25 > baseline 0.25).
- Shows: faults found in practice, data-changing step simulated (task count unchanged), every edit probed, composition, v2 adopted as `tested` draft (not live), human approve+publish, no change for a good skill, lessons recorded and reused, failed run auto-triggers improvement, no pile-up while a draft awaits review.
- Regressions: procedure skills harness 12/12, step7 harness 15/15, step1 harness 12/12, governance 10/10, step11 12/12, step12 12/12, step14 32/32, step16 14/14; ewf1 9/10 (sandbox blocks example.com, unrelated).

## WF-H2-01 — Workflows: Harness 2, auto-runner, audit, KDE shell gate (2026-12-16)
- API typecheck/build PASS; web typecheck/build PASS.
- `payload_api/harness2/test_workflows_h2.py` 18/18 PASS: KDE shell step pauses; failed playbook auto-improved (tool fix, broken link fix, approval on change) as draft; human publish; direct run pauses before change, completes after approval; audit has trigger/requester/version, ordered run+approval events, 0 model tokens; failed KDE click -> wait step + needsRealRun; healthy run -> no change; scheduled published playbook auto-runs; unpublished skipped; workflow lessons shared.
- Playwright UI click-through (Workflows screen): Run -> Improve (Harness 2) -> "score 0 -> 2, Draft v3 ready" -> Audit panel; 0 page errors. Found and fixed version-number race (auto + manual improvement).
- Regressions: skills Harness 2 17/17, governance 10/10, step11 12/12, step12 12/12, step14 32/32, step16 14/14, harness step1 12/12, step3 8/8, step6 12/12, step7 15/15; ewf1 9/10 (sandbox blocks example.com).

## H2-02 Greedy compose (2026-12-16)
- Change: Harness 2 compose keeps a further edit only if it raises the score (skills + playbooks); fixes LLM rewrite undoing earlier fixes.
- Evidence (fresh DB helm_sync0, API 8787): test_harness2 17/17 PASS twice; test_workflows_h2 18/18 PASS; test_governance 10/10 PASS; API typecheck + build exit 0.
- Before fix the same suite showed 15/17 and 14/17 on the Tax-Auditing merge.

## HACHI-H1 — AI resilience, caps, untrusted content, network guard, chat shell approval (2026-12-16)
- API typecheck + build exit 0; web typecheck + build exit 0 (fresh DB helm_sync0, API 8787, migration 0025 applied).
- `payload_api/hachi_h1/test_hachi_h1.py` 12/12 PASS: `/api/chat` 401 without login; `/v1/me/ai-usage` shape and zero for new user; track_website blocks 127.0.0.1, 169.254.169.254, localhost, 10.0.0.5 (400 `url_not_allowed`); file URL import blocks loopback and ftp; `desktop.command` action awaits review; approved without a desktop ends `failed` (never fake success).
- Budget cap (manual): seeded 1,100,000 tokens in `ai_usage` for a user, `POST /v1/chat/runs` -> HTTP 429 `budget_exceeded` (`scope: daily, used 1100000, cap 1000000`).
- Regressions: governance 10/10, harness2 17/17, workflows_h2 18/18, step11 12/12, step14 32/32 PASS.

## CORE-C1 — shared platform: steps, sources, checks, findings, documents, alerts, CopilotKit (2026-12-16)
- API typecheck exit 0; web typecheck exit 0 (fresh DB helm_sync0, API 8787, migration 0026 applied).
- `payload_api/core_c1/test_core_c1.py` 26/26 PASS: domain pack loads; 4 built-in checks; duplicates (rows 3,4), match (amount diff INV-3, INV-5 / INV-9 unmatched, "2,000.00" = 2000), missing (row 6), outliers (threshold, round, weekend); bad column 400; other user 404 on files and findings; findings saved with history, invalid status 400; document built in Files with findings + sources, HTML escaped; alerts show open high findings; usage groupBy; trace 404 for unknown run; batch starts 2 runs; `/api/copilotkit` 401 without login, 200 with agent `default` and telemetry off.
- Live LLM chat run (kilo model): stream events `tool.started`/`tool.completed` x4, `run.sources`; `/v1/runs/:id/trace` gave 4 steps with ms timings, sources (file + finding), cards table+chart, usage 29,834 tokens / 5 calls.
- Regressions: hachi_h1 12/12, governance 10/10, harness2 17/17, workflows_h2 18/18, step11 12/12, step14 32/32 PASS.

## P1 — AI pointer (2026-12-16, Developement)
- Static: `pnpm --filter @helm/api typecheck` 0, `pnpm --filter @helm/web typecheck` 0, api/web build exit 0.
- Browser (Playwright, scratch script, live LLM kilo-auto/free):
  - Desktop 1440x900: "Using the app pointer: open my Files screen, then open the Activity screen." -> pointer card, arrow + "Helm" label glided to Files then Activity; screen ended on Activity; chat kept both messages + "Using the app for you" card after returning to Chat.
  - Approve refusal: "Use the app pointer to click the Approve button..." -> run events: `control_app` step 1 `ok:false` `user_decision` ("\"Approve\" is a decision the user makes"), then step 2 "open activity" ok; reply tells the user to press Approve themselves.
  - Settings (Apps -> Settings -> AI pointer): on/off + Slow/Normal/Fast; "Try it" moved the pointer to the button.
  - Mobile iPhone 13: touch-dot pointer opened Files; toast "AI pointer: done 1 step".
  - Page errors: 0.
- Main-thread alias fix: migration 0027 moved 6 messages, 3 chat runs, 5 usage rows from `main` to the users' main threads; new runs store under `main_usr_...`; messages stay visible after Chat nav and after reload.
- Smokes after change: core_c1 26/26, hachi_h1 12/12, step11 12/12, step12 12/12. step2 1 failure is old and unrelated (expects 501 stub for `GET /v1/tasks/:id`, now implemented -> 404).
- Physical sign-off: pending (user).

## S1 — Computer safety (2026-12-17, Developement)
- Static: api/web/browser-worker typecheck 0; api/web build exit 0; `docker compose --profile desktop config` OK; init scripts `bash -n` OK.
- `cd apps/api && npx tsx ../../payload_api/computer_s1/check_computer_s1.mts` -> 34/34 PASS:
  - Real browser worker + Chromium: click "Next" 200; click "Submit return" 409 `needs_approval`; same click with `confirmed` 200; Enter in a form whose button is "Pay now" 409; hostile page that breaks `elementFromPoint` 409 (fails closed).
  - Terminal guard (fake KDE): typing allowed in Firefox, refused in Konsole, refused when the window can't be read.
  - Run limits: 41st computer action stopped; same action 3x stopped; repeated scroll allowed; other tools not counted; time limit stops.
  - Playbook gate: click on Submit/Pay needs approval, Next does not, bash still does.
  - Executor `computer.click`: approved desktop click calls /click once; approved browser click succeeds.
- Found while testing: the label script failed under tsx (`__name` helper) and the click went through; fixed by a plain-text page script and failing closed.
- Container scripts in this sandbox (throwaway user `abc`, removed after): `96-drop-sudo` -> before "may run", after "not allowed to run sudo", sudo group removed. `97-egress-guard` -> abc refused to 169.254.169.254, 10.0.0.1, 172.17.0.1, 192.168.1.1; root unaffected. Rules and user removed afterwards.
- Smokes after change: governance 10/10, harness2 17/17 + 18/18, core_c1 26/26, hachi_h1 12/12, step11 12/12, step12 12/12, step14 32/32, workflow_step1 2/2, workflow_step2 2/2, approval_policy_harness 8/8, execution_router_harness 6/6. step3 18/19: old environment failure (needs docker container `helmui-postgres-1`).
- Not run: KDE image build (image host blocked here); live LLM browser/desktop chat. Physical sign-off: pending (user).
