# Helm App Approval / Physical Verification

> **Purpose:** Physical/manual verification record for implemented functionality. This file is for you (the reviewer) to see what I tested, how I tested it, what passed, what still needs visual confirmation in the running app, and where to sign off.
> **Rule:** I mark "Automated/API Verified" only when I executed it. "Physical App Verified" is for your manual confirmation in the UI. Do not treat automated checks as full UX approval.

## Status Legend
- ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Automated/API verified by assistant
- ÃƒÂ°Ã…Â¸Ã‚Â§Ã‚Âª Ready for your physical verification
- ÃƒÂ¢Ã‚ÂÃ‚Â³ Pending / not executed
- ÃƒÂ¢Ã‚ÂÃ…â€™ Failed

## Step 1 - App Shell / Navigation / Identity (Plan_Backend.md Ãƒâ€šÃ‚Â§1, 2026-11-29) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ SIGNED OFF

**Step scope:** DB-backed auth/session, `/v1/me`, preferences, agent identity, workspace summary, threads, notifications, and frontend shell wiring in `apps/web/src/store.tsx`.
**Sign-off:** User confirmed physical verification/sign-off on 2026-11-29. Step 1 marked complete.

### Environment used by assistant
- Docker Postgres 16 (`helmui-postgres-1`)
- API: `apps/api` built and run on `http://localhost:8787`
- DB: `postgres://helm:helm@localhost:5432/helm`
- Migrations: `pnpm --filter @helm/api exec tsx src/db/migrate.ts`

### Automated/API checks executed

| ID | What was tested | How I tested | Result | Evidence |
|---|---|---|---|---|
| A1 | API typecheck/build | `pnpm --filter @helm/api typecheck` and `build` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Both passed |
| A2 | Web typecheck | `pnpm --filter @helm/web typecheck` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Passed |
| A3 | DB migration | `drizzle` migration applied on clean DB | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `migrations applied` |
| A4 | Readiness | `GET /v1/ready` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `{"ok":true,"checks":{"api":"ok","database":"ok","redis":"configured"}}` |
| A5 | Dev session bootstrap | `POST /v1/auth/dev-session` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 200, returned `ok:true` and expiry; session cookie set |
| A6 | Auth required | Unauthenticated `GET /v1/me` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 401 standard envelope `unauthorized` |
| A7 | Current user/profile | Authenticated `GET /v1/me` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Returned `usr_local_dev`, preferences, identity, summary |
| A8 | Preferences persistence | `PATCH /v1/me/preferences` theme=`ocean`, then `GET /v1/me` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Theme persisted/read back as `ocean` |
| A9 | Identity persistence | `PATCH /v1/agent/identity` name/tone/avatar/showChatUpdates | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Persisted `concise/lilac/showChatUpdates:false` |
| A10 | Workspace summary | `GET /v1/workspace/summary` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Returned unread/approvals/ideas/activeTask/threadCount |
| A11 | Threads list/create | `GET /v1/threads`, `POST /v1/threads` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Main thread listed; created new thread ID returned |
| A12 | Thread rename/archive | `PATCH /v1/threads/:id`, `POST /v1/threads/:id/archive` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Renamed and archived; main thread guarded in code |
| A13 | Notifications list/read/read-all | `GET /v1/notifications`, `PATCH /v1/notifications/:id/read`, `POST /v1/notifications/read-all` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Read marked true; read-all idempotent (`updated:0`) |
| A14 | Logout invalidation | `POST /v1/auth/logout`, then `GET /v1/me` with same session | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Logout returned ok; subsequent `/v1/me` returned 401 |
| A15 | Cross-user owner scope | Seeded second user/session; bearer token for user2 listed notifications; attempted read of user1 notification | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | User2 saw only own notification; reading user1 notification returned 404 `not_found` (no leak) |
| A16 | 404 envelope | `GET /v1/nope` | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Standard error envelope returned |

### Physical verification you should do in the running app

> Run: `docker compose up -d postgres` then `pnpm dev` (or `pnpm dev:api` + `pnpm dev:web`). Open web app at `http://localhost:5173`.

| ID | What to verify | Steps | Expected result | Your sign-off |
|---|---|---|---|---|
| P1 | App loads shell from backend | Open app fresh; check top/side identity, theme, threads, notifications bell. | UI loads without shell errors; identity/profile/theme reflect backend data. | [ ] Pass [ ] Fail |
| P2 | Theme persistence | Change Appearance theme; refresh page/reopen app. | Selected theme persists after reload (backend-backed). | [ ] Pass [ ] Fail |
| P3 | Agent identity persistence | In Apps/Identity settings, change name/tone/avatar/showChatUpdates; refresh. | Changes persist after reload and appear in shell. | [ ] Pass [ ] Fail |
| P4 | Threads create/rename/archive | Create side chat, rename it, archive it, restore if available. | Thread operations update UI and persist after refresh. | [ ] Pass [ ] Fail |
| P5 | Notifications read/read-all | Open notifications; mark one read; use read-all if present. | Read state updates and persists after refresh. | [ ] Pass [ ] Fail |
| P6 | Workspace summary/counts | Observe badges/counts for notifications/approvals/ideas/active task. | Counts match backend summary; no obvious stale mock counts for migrated fields. | [ ] Pass [ ] Fail |
| P7 | Auth/session behavior | Clear cookies/session or use logout flow if exposed; reload. | App recovers via dev-session bootstrap in dev, or shows clear auth state; no cross-user stale data. | [ ] Pass [ ] Fail |

### Known gaps / not fully verified
- Full browser UI smoke was not executed by assistant (web build was started but not completed in this run due long build timeout; API smoke covered backend behavior).
- Cross-user test used seeded DB records and bearer token; no second real browser session UX test.
- Production auth hardening (OIDC/CSRF/secure cookie strategy) not complete; current dev-session route is dev-only by design.
- Redis is configured but not a real readiness dependency yet.

### Assistant conclusion
- **Backend Step 1 shell APIs:** automated/API verified.
- **Frontend shell wiring:** code wired and typechecked; needs your physical UI verification before calling Step 1 fully complete.

---

## Step 2 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Chat / AI (ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ signed off 2026-11-29)

**Status:** Backend+frontend baseline implemented, smoke-verified, and physically signed off by user on 2026-11-29.  
**Boundary:** Section A = assistant-executed checks (API/payload/static/SSE smoke). Section B = your physical UI verification/sign-off.

### A. Assistant-executed checks (completed 2026-11-29)

| ID | Check (assistant-executed) | Result | Evidence / Notes |
|---|---|---|---|
| A2-01 | API typecheck | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | pnpm --filter @helm/api typecheck |
| A2-02 | API build | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | pnpm --filter @helm/api build |
| A2-03 | Web typecheck | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | pnpm --filter @helm/web typecheck |
| A2-04 | Step 2 payload smoke script | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS (10/10) | python payload_api/step2/test_step2.py --base-url http://localhost:8787 |
| A2-05 | SSE chat run smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | Observed 
un.started,message.delta,message.completed,run.completed |
| A2-06 | In-flight cancel smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | POST /v1/chat/:runId/cancel on active SSE run: status:cancelled, stream 
un.cancelled, partial assistant text persisted (
un_880f1b5ae01248f98a1f) |
| A2-07 | Hydration 501 contract | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | GET /v1/tasks/:id returned explicit 501 
ot_implemented; other card hydration endpoints same stub contract |
| A2-08 | Choice selection persistence | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | POST /v1/chat/messages/:id/choices payload smoke PASS |
| A2-09 | File upload metadata stub | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | POST /v1/files/upload payload smoke PASS (metadata_only) |
| A2-10 | Computer session/action stubs | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | GET/POST /v1/computer/session, POST /v1/computer/actions payload smoke PASS |

### B. Your physical verification checklist (please sign off)

| ID | What to verify in app | How to verify | Result |
|---|---|---|---|
| P2-01 | Thread message persistence | Send messages in a thread, reload app; messages reload from backend | [x] Pass [ ] Fail |
| P2-02 | Chat streaming | Send prompt; assistant response streams progressively | [x] Pass [ ] Fail |
| P2-03 | Cancel run | Start a long run and press Stop; run cancels cleanly | [x] Pass [ ] Fail |
| P2-04 | Choice selection | Click a choice card option; selection persists after reload | [x] Pass [ ] Fail |
| P2-05 | Attachment upload | Attach file in chat and send; metadata upload recorded/prompt includes attachment | [x] Pass [ ] Fail |
| P2-06 | Computer session stub | Open computer/session flow; endpoint responds (runtime deferred Step 9) | [x] Pass [ ] Fail |

### C. Sign-off

- **User physical verification:** [x] Passed
- **Signed off by:** User (chat confirmation)
- **Date:** 2026-11-29
- **Notes/issues:** User confirmed "All passed checked physically step 2 working complete sign-off". Deferred by plan: real card hydration (Steps 3/9/10), binary object storage/thread attach (Step 10), computer runtime/UI (Step 9).



---

## Step 3 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Activity / Tasks / Approvals (closed by user decision, 2026-11-29)

**Status:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Closed for sequencing by explicit user decision on 2026-11-29. User requested moving to Step 4 and redesigning activity UI flows later.
**Automated/backend:** PASS (migration 0002 applied, API/web typecheck PASS, API build PASS, payload `python payload_api/step3/test_step3.py --base-url http://localhost:8787` 19/19 PASS).
**Physical UI:** P3-01/02/03 previously passed. P3-04/05/06/07 physical redesign/re-verification **explicitly deferred by user decision** (not completed).

### Automated/API checks executed

| ID | Check (assistant-executed) | Result | Evidence / Notes |
|---|---|---|---|
| A3-01 | DB migration apply | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | `pnpm --filter @helm/api exec drizzle-kit migrate` applied `0002_step3_activity_tasks_actions.sql` |
| A3-02 | API typecheck/build | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | `pnpm --filter @helm/api typecheck && pnpm --filter @helm/api build` |
| A3-03 | Web typecheck | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS | `pnpm --filter @helm/web typecheck` |
| A3-04 | Step 3 payload smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS (19/19) | `python payload_api/step3/test_step3.py --base-url http://localhost:8787` |
| A3-05 | Review decision error surfaced | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ PASS (code) | `store.decideAction` rethrows; `Details.tsx` renders inline `decisionError` |

### Physical verification (deferred by user decision)

| ID | What to verify in app | How to verify | Result |
|---|---|---|---|
| P3-01 | Activity feed loads | Open Activity; pending actions and recent activity appear from backend. | [x] Pass [ ] Fail |
| P3-02 | Action review approve | Approve a pending action; status/result updates; no false external side-effect claim for mail/calendar deferred execution. | [x] Pass [ ] Fail |
| P3-03 | Action review deny | Deny a pending action; status updates and persists after reload. | [x] Pass [ ] Fail |
| P3-04 | Delegate/create task | Activity ÃƒÂ¢Ã¢â‚¬Â Ã¢â‚¬â„¢ Delegate task ÃƒÂ¢Ã¢â‚¬Â Ã¢â‚¬â„¢ enter title/prompt/type ÃƒÂ¢Ã¢â‚¬Â Ã¢â‚¬â„¢ Create task. Task should be created via backend, appear in Activity Tasks, open Task detail, and persist after reload. | [ ] Pass [ ] Fail (deferred by user) |
| P3-05 | Task detail/events | Open created task. Verify prompt/status/plan/events/result/error sections load from backend; Refresh reloads detail/events. | [ ] Pass [ ] Fail (deferred by user) |
| P3-06 | Task input/cancel | On a non-terminal task, Send input saves and event/status update is visible after refresh/reload; Cancel task marks cancelled/idempotent and persists after reload. | [ ] Pass [ ] Fail (deferred by user) |
| P3-07 | Summary/badges | Workspace summary/approvals/active task badges reflect backend state after actions/task changes. | [ ] Pass [ ] Fail (deferred by user) |

### C. Sign-off
- **Assistant automated verification:** [x] Pass
- **User physical verification:** [~] Deferred by explicit user decision (P3-01..03 pass; P3-04..07 redesign/reverify later)
- **Signed off by:** User (sequence close decision)
- **Date:** 2026-11-29
- **Notes/issues:** User explicitly requested: "close it i will redesign activity steps later move to next step". Step 3 closed for plan sequencing; deferred UI checks remain recorded and must not be claimed as physically verified.

---

## Step 9 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Browser / Agent Computer (advance verification, 2026-12-03)

**Status:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Signed off (2026-12-03, user-approved order deviation before Step 4). Desktop/computer runtime kept as-is. Legacy Step 2 computer stubs kept deprecated, not removed.

### A. Assistant-executed checks

| ID | Check (assistant-executed) | Result | Evidence / Notes |
|---|---|---|---|
| A9-01 | API typecheck/build | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: `pnpm --filter @helm/api typecheck && pnpm --filter @helm/api build` PASS. |
| A9-02 | Web typecheck | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: `pnpm --filter @helm/web typecheck` PASS. |
| A9-03 | Step 9 payload smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `python payload_api/step9/test_step9.py --base-url http://localhost:8788` => 28/28 PASS (2026-12-03). |
| A9-04 | Browser session contract smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: create/list/detail/owner-scope/control take+return/navigate/read/screenshot/input click+wait/stream/delete/idempotent PASS. |
| A9-05 | Desktop/computer session contract smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: create/list/detail/owner-scope/control take+return/stream/observe/action(wait)/delete PASS; KDE desktop container running. |
| A9-06 | Legacy stub compatibility | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `/v1/computer/session`, `/v1/computer/actions` still respond; deprecated/retained for compatibility (Step 2 smoke 2026-11-29, Step 9 contract uses `/v1/computer/sessions*`). |
| A9-07 | Owner-scope negative checks | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-03: browser/desktop detail cross-user returned 404 in smoke. |

### B. Physical verification (user)

| ID | What to verify in app | How to verify | Result |
|---|---|---|---|
| P9-01 | Browser session create/list | Open Agent computer/browser flow; create browser session; session appears | [x] Pass [ ] Fail |
| P9-02 | Browser control/preview | Take control, navigate/interact as supported; preview/screenshot updates; return control | [x] Pass [ ] Fail |
| P9-03 | Browser close/delete | Close/delete session; UI updates and session no longer active after refresh | [x] Pass [ ] Fail |
| P9-04 | Desktop/Neo session | Create desktop session; BrowserOS Neo/desktop control surface opens; status reflects runtime availability honestly | [x] Pass [ ] Fail |
| P9-05 | Stream/realtime behavior | Session detail reflects updates without broken UI; stream/poll fallback behaves sanely | [x] Pass [ ] Fail |

### C. Sign-off
- **Assistant automated verification:** [x] Pass
- **User physical verification:** [x] Pass
- **Signed off by:** User (chat confirmation)
- **Date:** 2026-12-03
- **Notes/issues:** 
## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 6 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Apps / Connections (Connections-only, Composio) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-05)

**Status:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Completed and physically signed off by user (2026-12-05). User confirmed: "successfully connected composio" / Steps 6-8 completed. Scope: Composio connector layer, Connections only (Gmail + Google Calendar + local Computer catalog entry). No raw Composio end-user search. No Memory CRUD. Step 1 Google Sign-In deferred (dev-session risk accepted).

### A. Assistant-executed checks

| ID | Check (assistant-executed) | Result | Evidence / Notes |
|---|---|---|---|
| A6-01 | API typecheck/build | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-05: `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/api build` PASS. |
| A6-02 | Web typecheck | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-05: `pnpm --filter @helm/web typecheck` PASS. |
| A6-03 | DB migration apply | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | 2026-12-05: `0004_step6_connections.sql` applied. |
| A6-04 | Catalog/list/start/callback-negative smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `python payload_api/step6/test_step6.py --base-url http://localhost:8791` => 7 PASS, 0 FAIL. Invalid callback state => 400 `invalid_state`. |
| A6-05 | Owner-scope negative / disconnect behavior | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Cross-user delete 404; owner row preserved; owner disconnect 200 then repeat 200. |
| A6-06 | Composio live connect | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | Composio API key + Gmail/Google Calendar auth config IDs verified in same project; link-create 201 redirect for both; user confirmed connected in Apps. Running API: `google-gmail status=connected externalAccountId present`, `google-calendar status=connected externalAccountId present`. |

### B. Physical verification (user)

| ID | What to verify in app | Result |
|---|---|---|
| P6-01 | Apps catalog/search | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (user confirmed Step 6 connected/completed) |
| P6-02 | Connect Gmail (Composio) | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (user confirmed) |
| P6-03 | Connect Google Calendar (Composio) | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (user confirmed) |
| P6-04 | Disconnect/status behavior | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (user confirmed Step 6 completed) |
| P6-05 | Error handling (missing config explicit) | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (explicit 503 `composio_not_configured` verified; no crash) |

### C. Sign-off
- **Assistant automated verification:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass
- **User physical verification:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass
- **Signed off by:** User (chat confirmation)
- **Date:** 2026-12-05
- **Notes/issues:** Step 1 Google Sign-In deferred by user decision; connections owned by dev-session auth (accepted risk). Optional refresh endpoint deferred.

## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 7 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Mail (minimal Composio Gmail) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-05)

**Status:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Completed and physically signed off by user (2026-12-05). Scope: Gmail sync/read/drafts via Composio; direct send blocked (`approval_required`); send side effect approval-gated.

### A. Assistant-executed checks
| ID | Check | Result | Evidence |
|---|---|---|---|
| A7-01 | Migration/static checks | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `0006_step7_8_mail_calendar.sql` applied; API/web typecheck + API build PASS. |
| A7-02 | Smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `python payload_api/step7/test_step7.py --base-url http://localhost:8793` => 6 PASS, 0 FAIL. |
| A7-03 | Live sync (connected Gmail) | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `POST /v1/mail/sync` => 200 `ok=true count=20`. |

### B. Physical verification (user)
- **User physical verification:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (user confirmed Steps 6-8 completed; live Gmail connection/sync verified)

### C. Sign-off
- **Signed off by:** User (chat confirmation)
- **Date:** 2026-12-05

## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 8 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Calendar (minimal Composio Google Calendar) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-05)

**Status:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Completed and physically signed off by user (2026-12-05). Scope: Google Calendar sync/read via Composio; direct mutation blocked (`approval_required`); mutations approval-gated.

### A. Assistant-executed checks
| ID | Check | Result | Evidence |
|---|---|---|---|
| A8-01 | Migration/static checks | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `0006_step7_8_mail_calendar.sql` applied; API/web typecheck + API build PASS. |
| A8-02 | Smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `python payload_api/step8/test_step8.py --base-url http://localhost:8793` => 4 PASS, 0 FAIL. |
| A8-03 | Live sync (connected Google Calendar) | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `POST /v1/calendar/sync` => 200 `ok=true count=0` (successful call). |

### B. Physical verification (user)
- **User physical verification:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (user confirmed Steps 6-8 completed; live Google Calendar connection/sync verified)

### C. Sign-off
- **Signed off by:** User (chat confirmation)
- **Date:** 2026-12-05



## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 5 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Goals (local-first) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-06)

### A. Assistant-executed checks
| ID | Check | Result | Evidence |
|---|---|---|---|
| A5-01 | API/web static checks | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `pnpm --filter @helm/web typecheck` PASS; `npx tsc --noEmit` (apps/api) PASS. |
| A5-02 | Migration/DB readiness | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `0009_step5_goals.sql` applied; goals tables created. |
| A5-03 | Step 5 payload smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `python payload_api/step5/test_step5.py --base-url http://localhost:8787` => 11/11 PASS. |

### B. Physical verification (user)
| ID | What to verify in app | Result |
|---|---|---|
| P5-01 | Create goal in UI | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ User sign-off (chat) |
| P5-02 | Toggle milestone | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ User sign-off (chat) |
| P5-03 | Pause/complete goal | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ User sign-off (chat) |

### C. Sign-off
- **Assistant automated verification:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (2026-12-06)
- **User physical verification:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Signed off by user (chat 2026-12-06)
- **Signed off by:** User (chat)
- **Date:** 2026-12-06
## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 4 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Ideas (local-first) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-06)

### A. Assistant-executed checks
| ID | Check | Result | Evidence |
|---|---|---|---|
| A4-01 | API/web static checks | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `pnpm --filter @helm/web typecheck` PASS; `npx tsc --noEmit` (apps/api) PASS. |
| A4-02 | Migration/DB readiness | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `0008_step4_ideas.sql` applied (BOM fixed); `ideas` table exists. |
| A4-03 | Step 4 payload smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `python payload_api/step4/test_step4.py --base-url http://localhost:8787` => 11/11 PASS. |

### B. Physical verification (user)
| ID | What to verify in app | Result |
|---|---|---|
| P4-01 | Ideas screen loads/refreshed ideas | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ User sign-off (chat) |
| P4-02 | Accept idea creates/opens linked task | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ User sign-off (chat) |
| P4-03 | Dismiss idea removes it | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ User sign-off (chat) |

### C. Sign-off
- **Assistant automated verification:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (2026-12-06)
- **User physical verification:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Signed off by user (chat 2026-12-06; user noted may verify/customize later)
- **Signed off by:** User (chat)
- **Date:** 2026-12-06

## ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Step 10 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Files / Documents (local-first) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â signed off (2026-12-06)

**Status:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Signed off (user chat, 2026-12-06).

### A. Assistant-executed checks
| ID | Check | Result | Evidence |
|---|---|---|---|
| A10-01 | API/web static checks | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `pnpm --filter @helm/web typecheck` PASS; `npx tsc --noEmit` (apps/api) PASS; `pnpm --filter @helm/api build` PASS. |
| A10-02 | Migration/DB readiness | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `pnpm --filter @helm/api db:migrate` PASS (`0007_step10_files`; BOM fixed). Postgres `helmui-postgres-1` healthy. |
| A10-03 | Step 10 payload smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `python payload_api/step10/test_step10.py --base-url http://localhost:8787` => 17/17 PASS (upload/list/detail/content/fields/import/fill/owner-scope/404/400/hydration/patch-folder/delete). |

### B. Physical verification (user)
| ID | What to verify in app | Result |
|---|---|---|
| P10-01 | Files list shows uploaded/imported files | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ User sign-off (chat) |
| P10-02 | Upload/import/detail/content works | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ User sign-off (chat) |
| P10-03 | Fill creates new copy; original intact | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ User sign-off (chat) |
| P10-04 | Delete/folder organization works | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ User confirmed "its uploading..." and requested delete+folder; implemented and smoke-verified |

### C. Sign-off
- **Assistant automated verification:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (2026-12-06)
- **User physical verification:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Pass (chat sign-off: "10 sign up and finish it")
- **Signed off by:** User (chat)
- **Date:** 2026-12-06
- **Notes/issues:** Local-first slice only; no S3/signed URL/object-store (Step 12). Old stale :8787 process was replaced during verification.

## Step 11 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Agent Tools / Capability Mapping (MVP, 2026-12-06)

| ID | Check | Result | Evidence |
|---|---|---|---|
| A11-01 | API/web typecheck + API build | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | pnpm --filter @helm/web typecheck PASS; 
px tsc --noEmit --project apps/api/tsconfig.json PASS; pnpm --filter @helm/api build PASS. |
| A11-02 | Migration | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | `0010_step11_agent_tool_runs` applied (`pnpm --filter @helm/api db:migrate`). |
| A11-03 | Smoke | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ | python payload_api/step11/test_step11.py --base-url http://localhost:8797 => 12/12 PASS. |
| P11-01 | Physical sign-off | ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Signed off (MVP) | User: "step 11 is wokking sign it off it needs improement i will fix it later includeit ther now move it next step 12 ok" (2026-12-06). |

**Status:** ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Signed off (2026-12-06, MVP working). Follow-up improvements deferred by user.


## Step 12 Ã¢â‚¬â€ Cross-Cutting Hardening (implementation complete, pending physical sign-off) (2026-12-06)

| ID | Check | Result | Evidence |
|---|---|---|---|
| A12-01 | API/web typecheck/build/migrations | Ã¢Å“â€¦ | 
px tsc --noEmit --project apps/api/tsconfig.json PASS; pnpm --filter @helm/api build PASS; pnpm --filter @helm/web typecheck PASS; migrations applied ( 011_step12_jobs,  012_step12_chat_run_events). |
| A12-02 | Step 12 smoke | Ã¢Å“â€¦ | python payload_api/step12/test_step12.py --base-url http://localhost:8799 => 12/12 PASS (dev-session gate, /v1/me, CSRF cross-site blocked/same-origin allowed, jobs list/enqueue/run-once, search, file signed URL/content, auth required). |
| A12-03 | Regression Step 11 | Ã¢Å“â€¦ | python payload_api/step11/test_step11.py --base-url http://localhost:8799 => 12/12 PASS. |
| A12-04 | Hardening review | Ã¢Å“â€¦ | CSRF cookie-auth protection; rate limits (auth/chat/connections/actions/agent-tools); secret redaction; owner-scoped search/jobs/files; signed file token access; durable chat run event replay (Last-Event-ID + DB fallback); browser/desktop SSE IDs + recent-event replay; worker dispatch for action/mail/calendar/ideas jobs with retry/backoff; web localStorage source-of-truth removed (settings persisted via preferences API). |
| P12-01 | Physical sign-off | Ã¢Å“â€¦ | User: "ok 12 is sign off" (2026-12-07). Google sign-in verified working (2026-12-06). |

**Status:** Ã¢Å“â€¦ Implementation complete (local MVP+hardening). Pending physical sign-off / external production env verification.


## Step 13 Ã¢â‚¬â€ Workflow Playbook Foundation (implemented, pending physical sign-off)

| ID | Check | Result | Evidence |
|---|---|---|---|
| A13-01 | API/web static checks | Ã¢Å“â€¦ | 2026-12-07: `pnpm --filter @helm/web typecheck` PASS; `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `npx --no-install tsc -p apps/api/tsconfig.json` build PASS. |
| A13-02 | Migration applied | Ã¢Å“â€¦ | `0013_step13_playbooks.sql` applied; `playbooks`/`playbook_versions` tables present. |
| A13-03 | Step 13 smoke | Ã¢Å“â€¦ | `python payload_api/step13/test_step13.py --base-url http://localhost:8787` => 10/10 PASS. |
| P13-01 | Physical sign-off | Ã¢Å“â€¦ | 2026-12-07: user confirmed physical pass; Step 13 signed off. |

**Status:** Signed off (2026-12-07).

## Step 14 Ã¢â‚¬â€ Run engine + live history (implemented, pending physical sign-off)

| ID | Check | Result | Evidence |
|---|---|---|---|
| A14-01 | API/web static checks | PASS | 2026-12-08: web typecheck PASS (`npx --no-install tsc -p apps/web/tsconfig.json --noEmit`). API typecheck PASS after fixing `workflow-runs.ts` step-state typing (`npx --no-install tsc -p apps/api/tsconfig.json --noEmit`). API build PASS (`pnpm --filter @helm/api build`). |
| A14-02 | Migration applied | PASS | `0014_step14_workflow_runs.sql` applied (`pnpm --filter @helm/api db:migrate`, 2026-12-08). |
| A14-03 | Step 14 smoke | PASS | `python payload_api/step14/test_step14.py --base-url http://localhost:8787` => 21/21 PASS (start/get/list, owner-scope 404, idempotency, SSE replay/Last-Event-ID, approval block/resume, fail+retry). Regressions: Step 11 12/12 PASS, Step 12 12/12 PASS, Step 13 smoke PASS. |
| P14-01 | Physical sign-off | PENDING | Run 3-step mixed playbook (desktop/api/non-visual mix as available) in Workflows UI; confirm Run button + live timeline updates; confirm approval step pauses and action approval resumes to completion; reload page and confirm persisted run history/timeline. |

**Status:** Implemented (pending physical sign-off).

## Step 15 Ã¢â‚¬â€ Record demo -> draft playbook (implemented, pending physical sign-off)

| ID | Check | Result | Evidence |
|---|---|---|---|
| A15-01 | API/web static checks | PASS | 2026-12-08: 
px --no-install tsc -p apps/api/tsconfig.json --noEmit PASS; pnpm --filter @helm/api build PASS; 
px --no-install tsc -p apps/web/tsconfig.json --noEmit PASS. |
| A15-02 | Migration applied | PASS |  015_step15_workflow_recordings.sql applied (pnpm --filter @helm/api db:migrate, 2026-12-08; BOM fixed). |
| A15-03 | Step 15 smoke | PASS | python payload_api/step15/test_step15.py --base-url http://localhost:8787 => 17/17 PASS (start/stop/list/get, owner-scope, conflict, idempotent stop, draft generation, draft version saved, second draft creates v2, validation). Desktop start handled explicitly when KDE unavailable (502 kde_workflow_start_failed). Regressions: Step 11 12/12, Step 12 12/12, Step 13 10/10, Step 14 21/21 PASS. |
| P15-01 | Physical sign-off | PENDING (deferred) | User requested defer physical sign-off. When ready: record simple KDE/browser task, stop, draft appears with evidence, edit/save draft, reload shows saved draft. |

## Step 16 Ã¢â‚¬â€ Visual flow + safe manual improvement (implemented, pending physical sign-off)

| ID | Check | Result | Evidence |
|---|---|---|---|
| A16-01 | API/web static checks | PASS | 2026-12-08: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `npx --no-install tsc -p apps/web/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/web build` PASS. React Flow editor follow-ups: drag/connect/save-as-draft + expand view + node evidence/execution-detail panel; web typecheck PASS (2026-12-08). |
| A16-02 | Step 16 smoke | PASS | `python payload_api/step16/test_step16.py --base-url http://localhost:8787` => 14/14 PASS (graph payload, order edges, explicit publish, owner-scope, failed-run suggest-fix draft v2, source version unchanged, non-failed reject). Regressions: Step 11 12/12, Step 12 12/12, Step 13 10/10, Step 14 21/21, Step 15 17/17 PASS. |
| P16-01 | Physical sign-off | PENDING (deferred) | User requested skip sign-off for now. When ready: graph+live node status visible; failed run -> draft fix -> manual publish; previous version selectable. |

## Step 17 â€” Skills + Helm Safety Sentinel (read-only MVP, post-Step-16 extension) â€” implemented (sign-off on hold) (2026-12-09)

| ID | Check | Result | Evidence |
|---|---|---|---|
| A17-01 | Step 17 docs/gate prepared | PASS | 2026-12-09: Step 17 gate/plan in `Docs/steps.md`, S17 tests in `Docs/test.md`, P17 slot in `Docs/approve.md`; no code before gate. |
| A17-02 | API/web static checks | PASS | 2026-12-09: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/web typecheck` PASS. |
| A17-03 | Step 17 smoke + regression | PASS | 2026-12-09: `python payload_api/step17/test_step17.py --base-url http://localhost:8787` => 17/17 PASS. Regression `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS. |
| P17-01 | Physical sign-off | PENDING | On hold (user will sign off after testing). |


## Step 18 â€” Skills Controlled Install/Enable + Hardening (post-Step-16 extension) â€” implemented (sign-off on hold) (2026-12-09)

| ID | Check | Result | Evidence |
|---|---|---|---|
| A18-01 | Step 18 docs/gate prepared | PASS | 2026-12-09: Step 18 plan added to `Docs/steps.md`, S18 tests added to `Docs/test.md`, A18/P18 slots added to `Docs/approve.md`. No Step 18 code/schema/routes/tests implemented before gate. |
| A18-02 | API/web static checks | PASS | 2026-12-09: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/api build` PASS. |
| A18-03 | Step 18 smoke + Step 17 regression | PASS | 2026-12-09: `pnpm --filter @helm/api db:migrate` applied `0016_step18_skill_management.sql`. `python payload_api/step18/test_step18.py --base-url http://localhost:8787` => 17/17 PASS (includes Step 17 regression 17/17 PASS). |
| P18-01 | Physical sign-off | PENDING | On hold (user will sign off after testing). |




## Step 19 â€” Agent Identity Customization (name/avatar/POV/chat commands) â€” implemented (sign-off on hold) (2026-12-09)

| ID | Check | Result | Evidence |
|---|---|---|---|
| A19-01 | Step 19 docs/gate prepared | PASS | 2026-12-09: Step 19 scope/plan added to `Docs/steps.md`, S19 tests to `Docs/test.md`, A19/P19 slots to `Docs/approve.md`. No Step 19 code before gate. |
| A19-02 | API/web static checks | PASS | 2026-12-09: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/web typecheck` PASS. |
| A19-03 | Step 19 smoke + regression | PASS | 2026-12-09: `pnpm --filter @helm/api db:migrate` applied `0017_step19_agent_identity.sql`. `python payload_api/step19/test_step19.py --base-url http://localhost:8787` => 8/8 PASS. Regression `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS. |
| P19-01 | Physical sign-off | PENDING | On hold (user will sign off after testing). |


## Step 20 â€” Live Interactive Browser (Playwright + CDP + SSE stream MVP) â€” IMPLEMENTED (MVP, 2026-12-09)

| ID | Check | Result | Evidence |
|---|---|---|---|
| A20-01 | Step 20 docs/gate prepared | PASS | 2026-12-09: Step 20 plan added to docs. No code before gate. |
| A20-02 | Static checks | PASS | 2026-12-10: API/worker/web typecheck PASS (`tsc -p apps/api/tsconfig.json --noEmit`, `tsc -p apps/browser-worker/tsconfig.json --noEmit`, `pnpm --filter @helm/web typecheck`). |
| A20-03 | Smoke/manual evidence | PASS (smoke, temp stack) | 2026-12-10: `python payload_api/step20/test_step20.py --base-url http://localhost:18797` PASS (`ok:true`, live ready+frame, scroll+text input ok, unauth 401). Verified on isolated temp API+worker with current code (Playwright+CDP SSE). Main `:8787` API was old code during check (returned 404 for `/live`) and was not restarted by agent. Manual UI/live-control evidence still needed. |
| P20-01 | Physical sign-off | PENDING | Requires user sign-off after restart of normal stack. |

## Workflow Execution Engine Extension (2026-12-11)

| ID | Check | Result | Evidence |
|---|---|---|---|
| W0-A01 | Workflow Step 0 baseline audit (no code changes) | PASS | 2026-12-11: Docs/workflow_step0_baseline_audit.md created; actual code paths traced (chat/tool/worker/workflow/approvals/browser/desktop/recording/memory). |
| W1-A01 | Workflow Step 1 reliability static checks | PASS | 2026-12-11: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/api build` PASS. |
| W1-A02 | Workflow Step 1 reliability smoke/tests | PASS | 2026-12-11: `python payload_api/workflow_step1/test_workflow_step1.py --base-url http://localhost:8787` => 2/2 PASS. Real-DB harness `npx --no-install tsx --env-file=.env ../../payload_api/workflow_step1/reliability_harness.mjs` (from `apps/api`) => 12/12 PASS (stale reclaim, heartbeat, single claimer, max-attempt fail, stale-running workflow recovery + `step.resumed_after_restart` + idempotency key preserved, duplicate delivery no double-start, enqueue idempotency, approval-reconciliation resume after missed resume). Fix: `processWorkflowRun` now claims `waiting_approval` runs for reconciliation. Regressions step11/12/14/15/16 PASS. Browser-worker + KDE-control idempotency receipt persistence deployed (health/code-presence verified). User accepted remaining chaos/uncertain-provider gaps as reviewed for Step 1 gate. |
| W1-P01 | Physical sign-off (workflow reliability/recovery) | PASS (user-approved) | 2026-12-11: User approved sign-off by chat instruction ("approve signoff and move next"). No live physical restart/chaos UI verification executed by agent in this session; evidence basis is smoke+harness+code review noted in W1-A02. |

## Workflow Step 2 â€” Autonomous agent runtime (PASS, user-approved 2026-12-11)

| ID | Check | Result | Evidence |
|---|---|---|---|
| W2-A01 | Step 2 gate prep docs/design present | PASS | 2026-12-11: Docs/workflow_step2_runtime_design.md, Docs/steps.md Workflow Step 2 section, Docs/test.md W2 section added. |
| W2-A02 | Step 2 first-slice static/smoke/harness | PASS | 2026-12-11: user aligned Step 2 only. Implemented additive first slice (`agent_runs/cycles/events`, migration 0020 applied, runtime `apps/api/src/lib/agent-runtime.ts`, `/v1/agent/runs` start/get/cancel, worker `agent.run`). `tsc --noEmit` EXIT 0; `pnpm --filter @helm/api build` PASS. Smoke `payload_api/workflow_step2/test_workflow_step2.py` temp new-code API :8799 => 2/2 PASS. Authenticated e2e run `arun_2c52f82aec2e4c0abb98` completed (1 cycle, `list_tasks`). Real-DB harness `payload_api/workflow_step2/agent_runtime_harness.mjs` => 8/8 PASS (multi-step complete, persisted cycles/events, duplicate no extra cycle, max-cycle budget blocked, cancel stops). |
| W2-P01 | Physical/runtime sign-off (autonomous runtime) | PASS (user-approved) | 2026-12-11: user requested "Complete step 2 and commit to push". Runtime/API smoke+harness evidence recorded; real process-kill restart chaos and side-effect approval pause/resume not executed in this session (read-only first slice). |

## Workflow Step 3 â€” Unified approval/security (PASS, user-approved 2026-12-11)
| ID | Check | Result | Evidence |
|---|---|---|---|
| W3-A01 | Step 3 gate/alignment | PASS | 2026-12-11: user aligned "Workflow Step 3 and implement Step 3 only". |
| W3-A02 | Policy service + wiring + harness | PASS | 2026-12-11: `apps/api/src/lib/approval-policy.ts` + wired routes/libs. `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` EXIT 0; `pnpm --filter @helm/api build` PASS; `payload_api/workflow_step3/approval_policy_harness.mjs` 8/8 PASS. |
| W3-P01 | Physical sign-off | PASS (user-approved) | 2026-12-11: user requested implementation and commit/push flow continuation; evidence recorded (no separate live UI approval click in this session). |

## Workflow Step 4 â€” Execution router (PASS, user-approved 2026-12-11)
| ID | Check | Result | Evidence |
|---|---|---|---|
| W4-A01 | Step 4 gate/alignment | PASS | 2026-12-11: user aligned "Workflow Step 4 and implement Step 4 only". |
| W4-A02 | Router static+harness | PASS | 2026-12-11: `apps/api/src/lib/execution-router.ts`, `apps/api/src/routes/execution.ts`, mounted in `app.ts`. `tsc --noEmit` EXIT 0; `pnpm --filter @helm/api build` PASS; `payload_api/workflow_step4/execution_router_harness.mjs` 6/6 PASS. |
| W4-P01 | Physical sign-off | PASS (user-approved) | 2026-12-11: user requested continue/commit flow; evidence recorded (no separate live UI click in this session). |

## Workflow Step 5 â€” Autonomous React Flow view (PASS, user-approved 2026-12-11)
| ID | Check | Result | Evidence |
|---|---|---|---|
| W5-A01 | Step 5 gate/alignment | PASS | 2026-12-11: user aligned "Workflow Step 5 and implement Step 5 only". |
| W5-A02 | Read-only view + static checks | PASS | 2026-12-11: `apps/web/src/PlaybooksScreen.tsx` autonomous execution panel (persisted events/cycles, replay, redacted details; no UI execution). `apps/api/src/lib/agent-runtime.ts` redaction. `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api build` PASS. |
| W5-P01 | Physical sign-off | PASS (user-approved) | 2026-12-11: user requested continue/commit flow; live browser visual sign-off not executed in this session. |

## Workflow Step 6 â€” Reusable skills/procedures (PASS, user-approved 2026-12-11)
| ID | Check | Result | Evidence |
|---|---|---|---|
| W6-A01 | Step 6 gate/alignment | PASS | 2026-12-11: user aligned "Workflow Step 6 and implement Step 6 only". |
| W6-A02 | Step 6 code+harness | PASS | 2026-12-11: additive procedure-skills schema/migration 0021 applied, service/routes/tools, draft-from-run provenance, validate/test/approve/publish/version/rollback/stats. `pnpm --filter @helm/api build` PASS; `payload_api/workflow_step6/procedure_skills_harness.mjs` 12/12 PASS. |
| W6-P01 | Physical sign-off | PASS (user-approved) | 2026-12-11: user requested continue/commit/push flow; no separate live UI click in this session. |

## Workflow Step 7 â€” Hybrid integration (harness PASS; physical/user sign-off pending)
| ID | Check | Result | Evidence |
|---|---|---|---|
| W7-A01 | Step 7 gate/alignment | PASS | 2026-12-12: user aligned "align Workflow Step 7 and implement Step 7 only" and requested continue/close. |
| W7-A02 | Step 7 code+harness | PASS | 2026-12-12: agent hybrid invoke_playbook/get_workflow_run + waiting_workflow + workflow terminal resume + cancel propagation; duplicate workflow delivery safe. `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS (exit 0). `payload_api/workflow_step7/agent_workflow_harness.mjs` 14/14 PASS. |
| W7-P01 | Physical sign-off / real chaos proof | PASS (user-approved; accepted gaps) | 2026-12-12: user approved Step 7 closeout and requested commit/push. Accepted/unrun gaps: real process-kill restart restore across agent+workflow boundary and real side-effect approval pause/resume chaos proof not executed; no live UI sign-off recorded. |

## Workflow Unified Builder + Execution Workspace (docs gate only — NOT STARTED, 2026-12-12)

> **Status:** Phase 1 audit approved; documentation gate prepared. No code/schema/migration/implementation started. Existing rules and approved Steps 0–7 remain locked. `Docs/Plan_Backend.md` unchanged/read-only.

### Locked product decisions (user-approved 2026-12-12)
- Auto-record is OFF by default.
- Ordinary Chat messages must not automatically create Playbooks.
- Explicit reusable workflow requests generate draft Playbooks.
- Ordinary autonomous task requests can execute independently.
- A successful execution does not automatically mean the outcome is verified.
- Only verified and activated Playbook versions are eligible for automatic reuse.
- Agent execution and Playbook execution remain separate engines.
- Both are visible in the same Autonomous execution workspace.
- Agent and Workflow Run identities and event histories remain distinct but linked when necessary.

### Slice approval gates (each slice requires all listed checks before next slice)

| ID | Slice / gate | Result | Evidence |
|---|---|---|---|
| WU-A00 | Phase 1 audit + doc gate reviewed | PASS (user-approved 2026-12-12) | User approved architecture + Phase 1 findings and requested docs-only gate. `Docs/steps.md`, `Docs/test.md`, `Docs/approve.md` updated; no code/migrations/tests run. |
| WU-S1-A01 | WU-S1 Shared Playbook provenance — alignment/gate | PASS (user-aligned 2026-12-12) | User: "implement WU-S1 only". Scope limited to metadata-first provenance DTO/read-model/UI labels; no execution-engine behavior changes; no schema/migration. |
| WU-S1-A02 | WU-S1 static checks + smoke evidence | PASS (static) | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api build` PASS. Sanity check `provenanceDto/normalizeOrigin` PASS (manual/recording/run_save/autonomous_chat/unknown cases). No DB/state-mutating runtime smoke executed in this session. |
| WU-S1-P01 | WU-S1 physical/sign-off | PASS (user-approved 2026-12-12) | User: "WU-S1 signed off , implement WU-S2 only". |
| WU-S2-A01 | WU-S2 Unified workspace read model — alignment/gate | PASS (user-aligned 2026-12-12) | User: "WU-S1 signed off , implement WU-S2 only". Scope: unified workspace read model (agent+workflow runs, distinct IDs/events, linked refs, filters/detail/start controls); no new engine, no WU-S3. |
| WU-S2-A02 | WU-S2 static checks + smoke evidence | PASS (static + read-only API + smoke) | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api build` PASS. Read-only API shape check (`/v1/execution/runs`): 200, keys=`agentRuns,items,routes,workflowRuns`, item sample shows distinct `kind/id/status/source/linked*` fields. Non-destructive regression smokes: `payload_api/step13/test_step13.py` 10/10 PASS; `payload_api/step14/test_step14.py` 32/32 PASS; `payload_api/step16/test_step16.py` 14/14 PASS. |
| WU-S2-P01 | WU-S2 physical/sign-off | PASS (user-reported 2026-12-12) | User reported: "I have completed WU-S2 physical UI verification. Record my sign-off only for the checks I actually verified." Recorded as user-verified physical UI sign-off; agent did not observe specific checks. |
| WU-S3-A01 | WU-S3 Live Playbook node-status visualization — alignment/gate | PASS (user-authorized 2026-12-12) | User: "start WU-S3". Scope: real saved graph for selected playbook/version/run; map persisted workflow run/step events/states to node IDs; show pending/running/succeeded/failed/skipped/approval-required + current step/progress/inputs/outputs/errors/approval state; polling/SSE refresh only; editing graph never mutates active/historical run evidence. No new engine, no schema/migration, no WU-S4. |
| WU-S3-P01 | WU-S3 physical/sign-off | PASS (user-reported 2026-12-12) | User reported: "yes verified all good" for the provided WU-S3 controlled scenario/checklist (actual graph node-status mapping, live refresh/replay, persisted evidence after refresh, historical run evidence unchanged after Playbook edits). Agent did not observe browser UI directly; sign-off recorded as user-reported. |
| WU-S4-A01 | WU-S4 Autonomous Chat -> Playbook generation — alignment/gate | PASS (user-authorized 2026-12-12) | User: "sign off and go next WU-S4". Scope (WU-S4 only): explicit reusable workflow request generates structured plan -> validated shared graph -> Playbook + initial draft version with `origin=autonomous_chat` + source chat refs; ordinary chat/non-reusable requests do not create Playbooks; draft appears in Saved Playbooks, opens in existing React Flow builder, and runs via existing Workflow Run engine; duplicate-creation guard. No auto-publish, no new engine, no WU-S5. |
| WU-S3-A02 | WU-S3 static checks + smoke evidence | PASS (static + smoke) | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS (no API code changes for WU-S3). `pnpm --filter @helm/web typecheck` PASS after PlaybooksScreen node-status overlay/polling/run-version selection changes. Non-destructive regressions: `payload_api/step14/test_step14.py --base-url http://localhost:8787` 32/32 PASS; `payload_api/step16/test_step16.py --base-url http://localhost:8787` 14/14 PASS. |
| WU-S3-A01 | WU-S3 Live Playbook node-status visualization — alignment/gate | PENDING | Requires WU-S2 sign-off + explicit “implement WU-S3 only”. |
| WU-S3-A02 | WU-S3 static checks + smoke/manual evidence | PENDING | Real graph render + event-to-node mapping + replay/refresh evidence; no fake completion. |
| WU-S4-A02 | WU-S4 static checks + smoke evidence | PASS (static + temp-API smoke) | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/api build` PASS. Controlled smoke on temp API from built dist (`node dist/index.js`, port 8799, isolated process): ordinary chat (`"hello there..."`) created 0 playbooks; explicit request `"Create a workflow to list my tasks and goals..."` created draft playbook `pb_b514f449eba5484ca8b1` v1 `draft` origin=`autonomous_chat` with source thread/message refs and 3 steps (`api,list_tasks`; `api,list_goals`; `approval`); duplicate same prompt returned "already exists" and no duplicate playbook; draft runnable via existing engine (`POST /v1/playbooks/:id/runs` => run `wfr_1891d908233545fe909b` queued). Regression: `payload_api/step16/test_step16.py` 14/14 PASS on main API. |
| WU-S4-P01 | WU-S4 physical/sign-off | PASS (user-reported 2026-12-12) | User: "WU-S4-P01 sign off continure WU-S5" / "go ahead". Recorded as user-reported sign-off; agent did not observe specific UI checks. |
| WU-S5-A01 | WU-S5 Recording integration — alignment/gate | PASS (user-authorized 2026-12-12) | User: "WU-S4-P01 sign off continure WU-S5" + "go ahead". Scope (WU-S5 only): auto-record OFF by default; explicit opt-in/start only; recording produces draft Playbook in shared graph format with source recording/session refs preserved; no auto-publish; draft visible/editable/runnable via existing engines; recording-generated runs carry provenance and appear in unified workspace filters. No new engine, no WU-S6. |
| WU-S5-A02 | WU-S5 static checks + smoke evidence | PASS (static + temp-API smoke) | 2026-12-12: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/web typecheck` PASS. Temp built API (port 8799) smoke: `GET /v1/me` showed `autoWorkflowRecording=false` default; explicit `POST /v1/workflow-recordings/start` created recording `wfrc_7474658fa0484a3a9d1b` (recording) for browser session; stop -> status `stopped`; `POST /:id/draft` saved draft playbook `pb_0f8a999dc57b4bf296c1` v1 `draft` with `origin=recording` + `sourceRecordingId` on playbook/version; run via existing engine => `wfr_147bd9e544614cbcbbec queued`; workflow run DTO now carries recording provenance (`origin=recording`, `sourceRecordingId`) and `/v1/execution/runs` item includes it. No auto-publish. (Note: first smoke before rebuild exposed missing run-provenance copy; fixed in `workflow-runs.ts` and verified after rebuild.) |
| WU-S5-P01 | WU-S5 physical/sign-off | PENDING | User verifies record demo -> draft -> edit -> run path. |
| WU-S6-A01 | WU-S6 Verification/automatic reuse lifecycle — alignment/gate | PENDING | Requires WU-S5 sign-off + explicit “implement WU-S6 only”. Outcome-verification evidence contract fixed before code. |
| WU-S6-A02 | WU-S6 static checks + smoke/harness evidence | PENDING | Verification/activation/reuse guards, versioning/rollback, approvals-on-reuse, linked restart persistence evidenced. |
| WU-S6-P01 | WU-S6 physical/sign-off | PENDING | User verifies only verified+activated versions auto-reuse; failed/unverified do not. |
| WU-A99 | Final unified acceptance sign-off | PENDING | All WU-S1..S6 passed + end-to-end WU-A-01..05 evidence + no regressions to manual workflow/Steps 0–7. |


## Playbook Workflow Execution inside existing Autonomous execution (read-only) (docs/planning only — NOT STARTED, 2026-12-13)

> Gate: no code/schema/migration/API change before explicit user approval for AEX-S2. Agent Execution Graph must remain unchanged.

| ID | Slice / gate | Result | Evidence |
|---|---|---|---|
| AEX-S1-A01 | Phase 1 audit + implementation plan recorded | PASS (docs-only) | 2026-12-13: Read-only code audit completed; `Docs/implement.md`, `Docs/steps.md`, `Docs/test.md`, `Docs/approve.md` updated with AEX plan/gates. No app code/DB/API behavior changed. |
| AEX-S1-P01 | User approval to start implementation | PENDING | Requires explicit user approval/review of AEX-S1 plan. |
| AEX-S2-A01 | Alignment for AEX-S2 only | PASS (user-authorized 2026-12-13) | User: "Implement AEX-S2 ONLY..." and "go ahead/go next". Scope limited to selection/state foundation; no AEX-S3 graph render. |
| AEX-S2-A02 | AEX-S2 static checks + agent-regression smoke | PASS (typecheck) / PARTIAL | 2026-12-13: `cd apps/web && npx tsc --noEmit -p tsconfig.json --pretty false` PASS. `pnpm --filter @helm/web build` exceeded 120s shell timeout (inconclusive, no compile error observed). No API files changed. No live agent-regression/physical smoke (API 8787 not running). |
| AEX-S2-P01 | AEX-S2 physical sign-off | PENDING | Needs user UI verification: Agent default unchanged, Workflow Run selection loads persisted run, switching updates selection, empty/loading/error states. |
| AEX-S3-A01 | Alignment for AEX-S3 only | PENDING |  |
| AEX-S3-A02 | AEX-S3 static checks + workflow-render smoke | PENDING |  |
| AEX-S3-P01 | AEX-S3 physical sign-off | PENDING |  |
| AEX-S4-A01 | Final regression/manual acceptance evidence | PASS (code/static) / PARTIAL runtime | 2026-12-13: web typecheck PASS. Implemented SSE/poll reuse + selection restore/preserve + terminal SSE close. Live manual/chat/recording runs, approval pause/resume, refresh/restart, and agent-graph UI regression NOT executed (API 8787 not running). |
| AEX-S4-P01 | Final user sign-off | PENDING | Requires live verification when API/UI running. |



## Document Intelligence workstream (B1/B2 docs gate only — 2026-12-14)

> B1/B2 docs prepared only. No implementation authorized. Real OCR runtime verification not claimed.

| ID | Slice / gate | Result | Evidence |
|---|---|---|---|---|
| DI-C0-A01 | C0 hierarchical vectorless design reviewed | PASS (user-reviewed in chat 2026-12-14) | C0 clarifications accepted: multi-doc, table/cell refs, exact-id before LLM, versioned indexes preserved, bounded navigation, source hash/refs on evidence, keyword-vs-hierarchical measurement. No code. |
| DI-B1-DOC-01 | B1 contract finalized (docs) | PASS (docs-only) | Finalized `helm-ocr-v1` contract recorded in `Docs/document_intelligence_b1_b2_plan.md` (async-first, HMAC artifact transfer, OCR-result vs Markdown-render idempotency split, restart-safe reconciliation, no blind resubmit). |
| DI-B1B2-DOC-01 | B1/B2 implementation plan/gates prepared | PASS (docs-only) | `Docs/document_intelligence_b1_b2_plan.md` + steps/test/approve entries added. No code/schema/migration/route/test/runtime-config changes. |
| DI-B1B2-A01 | Explicit authorization to implement B1/B2 only | PENDING | User must review docs and explicitly authorize B1/B2 implementation. |
| DI-B1B2-A02 | B1/B2 implementation evidence | PENDING | Requires authorized implementation + static/contract/mock/restart/security/regression evidence; real OCR marked NOT VERIFIED unless real service/GPU exercised. |
| DI-B1B2-P01 | B1/B2 sign-off | PENDING | After evidence review. |

## Email Management MVP (chat-controllable) - Phase 1 gate (2026-12-14)

- [x] Roadmap/checklist added in `Docs/implement.md` (no rule changes, no `Plan_Backend.md` change).
- [x] Phase 1 scope only: mail/draft/task agent-tool parity + draft GET endpoint + agent runtime safe-tool allowlist. No new DB/queue/engine/agent runtime.
- [x] `send_email` remains approval-gated (awaiting_review action only; no provider send in tests).
- [x] No real email sent. No destructive git commands. Digital Document MVP unchanged.
- [ ] Phase 2 pending: web UI (draft list/reopen/update, triage controls, create-task-from-email), chat-to-agent-tool E2E, Step 7 regression rerun, final sign-off.
## Email MVP Final Verification (2026-12-14) - NOT SIGNED OFF
- Code-level Phase 2 complete: draft reopen/edit in EmailSheet (update same draft via existing PATCH/save path, draftId included in email.send review action, approval review required; no auto-send). Web typecheck/build PASS. Vite parse error fixed.
- Browser verification: NOT VERIFIED by automation/click-through. Only evidence: Vite dev (127.0.0.1:5173) HTTP 200. UI runtime blocked because 8787 is unrelated openmuse-standalone (401/404) and local Helm API/DB unavailable.
- Email E2E: payload_api/email/test_email_management_e2e.mjs created (no real send) but NOT RUN (no safe Helm API+DB). Step 7 NOT RUN.
- DB blocker (diagnosed, no changes): postgresql-x64-17 stopped; PG log shows interrupted recovery then PANIC 
eplication checkpoint has wrong magic 2001363197 instead of 307747550; pg_ctl status no server running; no 5432 listener. Do not start/modify DB config speculatively.
- Approval/draftId trace: draftId carried in action data/review + agent tool; executor does not consume draftId or mutate draft state; approval remains mandatory and direct send remains blocked.
## Workflow 1 — FINAL SIGN-OFF (2026-12-15)

User explicitly requested: "go and finisht it worflow 1 signed off".

- [x] DDM-WF1-SIGNOFF Digital Document Workflow 1 (Intake & Upload) — SIGNED OFF by explicit user request in chat (2026-12-15).
  - Scope: digital PDF/TXT/MD/JSON upload via existing `/v1/files/upload`; queued/processing/succeeded/failed states; scanned-PDF unsupported error visible (`scanned_pdf_not_supported_slice_2`); existing Files ops preserved; bounded UI auto-refresh (2s poll, max 20 attempts, stops on terminal/unmount/errors).
  - Evidence: `payload_api/docproc/test_e2e_digital.mjs` PASS 12/12 on 8787; `payload_api/docproc/test_scanned_pdf_regression.mjs` PASS 4/4 on 8787; `python payload_api/step10/test_step10.py --base-url http://localhost:8787` PASS 17/17; web/api typecheck+build PASS; normal 5173->8787 browser automation showed TXT queued->succeeded without manual refresh and scanned PDF processing->failed with `scanned_pdf_not_supported_slice_2` + detail reason.
  - Caveats: automated Playwright used (not human mouse/keyboard); no OCR/0023 OCR runtime wiring activated; normal dev migration applied `document_ocr_jobs` table side effect (count 0). No Workflow 2+ started.

## Workflow 2 — FINAL SIGN-OFF (2026-12-15)

User explicitly requested: "sign off move to workflow 3".

- [x] DDM-WF2-SIGNOFF Digital Document Workflow 2 (Type & Classification) — SIGNED OFF by explicit user request in chat (2026-12-15).
  - Scope: existing `detectDocument()`/stored `metadata.detection` surfaced in Files list/detail (classification label, confidence, reasons/signal, unsupported/uncertain notes); DOCX/XLSX shown as detected only (extraction not supported in this slice); fill-copy sets detection + neutral `not_processed` / `filled_copy_not_processed` metadata (no stale copied processing state). No redetect API/UI, no classification history, no DB/migration, no detector version/timestamp fields, no OCR/migration 0023 activation.
  - Evidence: `payload_api/docproc/test_workflow2_classification.mjs` PASS 12/12 on 8787; `payload_api/docproc/test_e2e_digital.mjs` PASS 12/12; `payload_api/docproc/test_scanned_pdf_regression.mjs` PASS 4/4; `python payload_api/step10/test_step10.py --base-url http://localhost:8787` PASS 17/17; web/api typecheck+build PASS. Playwright (normal 5173->8787) showed TXT `Text/high/Succeeded`; scanned PDF `Scanned PDF/Failed/scanned_pdf_not_supported_slice_2` + detail reasons; screenshots `C:\Users\Tapas\AppData\Local\Temp\kilo\wf2_ui_txt3.png`, `wf2_ui_scan3.png`, `wf2_ui_detail3.png`.
  - Caveats: automated Playwright used (not human mouse/keyboard); cross-user isolation not provable via dev-session (same local user identity) though route-level owner scoping/unauth/unknown-file checks pass. No Workflow 3 implementation started.

## Workflow 3 — FINAL SIGN-OFF (2026-12-15)

User explicitly requested: "sign off continue next".

- [x] DDM-WF3-SIGNOFF Digital Document Workflow 3 (Information Extraction) — SIGNED OFF by explicit user request in chat (2026-12-15).
  - Scope: digital PDF/TXT/MD/JSON extraction to markdown; scanned/mixed/image PDF extraction via PaddleOCR-VL when configured; garbled digital-PDF text rejected (isUsableDigitalPageText) with OCR-preferred merge and page-order/provenance/hash preserved; fail-closed unsupported/error handling; semantic business classification runs on extracted/available text (additive, separate from WF2 detection).
  - Evidence: API typecheck PASS; payload_api/docproc/test_extraction_merge_regression.ts 6/6 PASS; real scanned image-PDF OCR E2E on local 127.0.0.1:8787 (PaddleOCR healthy) succeeded (ile_a656934ab1474b6dbf76, job job_1d40bace8bbf40dfabcb) with expected tokens (TAX INVOICE, INV-2026-0091, 1050.00 AED), markdown+sourceHash+OCR resultHash/submissionId/remoteJobId/modelVersion/pipelineVersion persisted, post-OCR classification invoice; payload_api/docproc/test_scanned_pdf_regression.mjs 6/6 PASS (real fixture tokens) + 5/5 PASS default; payload_api/docproc/test_e2e_digital.mjs 12/12 PASS; WF2 technical 12/12 PASS; WF2 semantic 17/17 PASS; Step 10 17/17 PASS. Recorded in Docs/test.md / Docs/implement.md.
  - Caveats: automated/API verification (no human browser click-through recorded for this sign-off); OCR depends on configured PaddleOCR-VL service/env; scanned fallback fixture in regression proves fail-closed/config-missing path separately. No WF4+ implementation started.

## Workflow 4 — FINAL SIGN-OFF (2026-12-15)

User explicitly requested: "Sign off and continue next".

- [x] DDM-WF4-SIGNOFF Digital Document Workflow 4 (Document Search & Retrieval, basic) — SIGNED OFF by explicit user request in chat (2026-12-15).
  - Scope: owner-scoped basic search over processed markdown derivatives (WF3 output). Shared helper pps/api/src/lib/document-search.ts; GET /v1/files/search?q=&limit=&fileId= returns evidence snippets + sourceRef + sourceHash + score/pageCount; agent tool search_document_evidence reused same helper. Basic Files UI search input/results in pps/web/src/Screens.tsx. No new DB table/migration, no embeddings/vector/FTS/queue.
  - Evidence: API/web typecheck PASS. payload_api/docproc/test_workflow4_search.mjs PASS (8/8: unauth 401, processed-doc search hit with sourceRef/sourceHash/snippet/token, no-match empty, fileId filter, unknown fileId empty). Regressions PASS: 	est_e2e_digital.mjs, 	est_scanned_pdf_regression.mjs, 	est_workflow2_classification.mjs, Step 10 17/17.
  - Caveats: automated/API verification (no human browser click-through recorded for this sign-off); dev-session model cannot prove cross-user identity isolation end-to-end, but route uses auth + owner-scoped DB queries. No WF5+ implementation started.

## Education UI Replacement (EUI) — browser verification evidence (2026-12-17)

Assistant-executed automated + browser checks (Playwright, local Vite 5173 + local API 8787 + real Postgres). Evidence: `payload_api/eui/EUI_VERIFICATION_EVIDENCE.md` and screenshots in `payload_api/eui/`.

| ID | What to verify | Expected | Sign-off |
|---|---|---|---|
| EUI-P1 | Landing page `/` | Education landing renders; CTA opens role/login flow; no RE branding | [x] Pass [ ] Fail — Evidence: `payload_api/eui/P1_01_landing_desktop.png`, `P1_02_cta_to_login.png`, `01_landing_desktop.png`. No visible real-estate text and no `/v1/re/leads` in rendered HTML. |
| EUI-P2 | Teacher/Student login | `/login`, `/login/teacher`, `/login/student` show correct designs; Google sign-in starts OAuth; no fake password login | [x] Pass [ ] Fail (automated) — Evidence: `P2_01_login_generic.png`, `P2_02_login_teacher.png`, `P2_03_login_student.png`, `05_google_oauth_redirect.png` (real `accounts.google.com` OAuth URL with configured client_id/redirect). Password field disabled; Google OAuth/dev-session only. **External action for real callback completion:** sign in with a Google account authorized for client `773936325688-...apps.googleusercontent.com` and confirm redirect back to HelmUI. Invalid callback safely redirects to `/login?auth_error=invalid_oauth_state` (`P2_05_oauth_callback_invalid_state.png`). |
| EUI-P3 | Role selection + fixed role | New/null-role user selects role once; role persists; cannot switch to other workspace | [x] Pass [ ] Fail — Evidence: `P3_01_role_select.png`, `FINAL_P3_role_select.png` (role null), `P3_02_teacher_selected.png`, `FINAL_P3_teacher_confirmed.png` (`/teacher`, `/v1/me` role=teacher), role lock 409 `role_locked`, wrong workspace redirect `P3_03_wrong_workspace_redirect.png`, `FINAL_P3_wrong_workspace_redirect.png`. |
| EUI-P4 | Teacher workspace | Teacher dashboard/nav sections work; shared chat/activity/workflows/apps/computer/browser/memory/overview work | [x] Pass [ ] Fail — Evidence: `P4_01_teacher_overview.png`..`P4_18_teacher_memory.png` and `10_teacher_planning.png`..`19_teacher_chat_shared.png` (routes rendered; shared modules loaded). |
| EUI-P5 | Student workspace | Student dashboard/sections work; shared Helm modules work | [x] Pass [ ] Fail — Evidence: `20_student_overview.png`, `21_student_chat_shared.png`, `22_student_wrong_workspace_redirect.png`, `FINAL_P5_student_overview.png`, `FINAL_P5_assignments.png`, `FINAL_P5_files.png`, `FINAL_P5_chat.png`, `FINAL_P5_activity.png`, `FINAL_P5_wrong_ws_redirect.png`. |
| EUI-P6 | Auth/session/logout | Google sign-in completes, refresh keeps session, logout returns to landing/login, no redirect loop | [~] Pass (automated session/logout/restore/guard) / External for real Google callback completion — Evidence: restore `P6_01_session_restore.png`, `P6_02_restore_files.png`, `09_session_restore.png`; logout cleared session (`/v1/me` 401) and guarded routes redirect to login with no auto-dev-session loop `FINAL2_P6_after_logout_guard.png`. Real Google account callback completion remains external (see EUI-P2). |
| EUI-P7 | Responsive | Desktop + narrow mobile layouts acceptable | [x] Pass [ ] Fail — Evidence: desktop screenshots above; mobile 390x844 `P7_01_mobile_landing.png`, `P7_02_mobile_login_teacher.png`, `P7_03_mobile_login_student.png`, `P7_04_mobile_teacher_overview.png`, `P7_05_mobile_teacher_chat.png`, `P7_06_mobile_student_overview.png`, `25-29_mobile_*.png` (overflow <= 30px checks). |
