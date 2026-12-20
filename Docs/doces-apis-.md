# Helm API Documentation (`doces-apis-.md`)

> **Purpose:** Human-readable API documentation by step. For each API: purpose, where used, payload test result/status, request/response sample, and sign-off state.  
> **Update rule:** After payload/API testing for a step, update this file with tested payloads, pass/fail status, what the API is for, and where it is used (frontend/backend) or `Not used yet`. Keep in sync with `working_api.md`, `payload_api/`, `test.md`, `book-apr.md`, `appprove.md`.

## Status legend
- ✅ Pass (automated/API verified)
- 🧪 Pass (awaiting physical sign-off)
- [ ] Not implemented / not tested
- ❌ Fail / blocked

---

## Step 0 - Backend Installation and Setup

### GET `/health`
- **Purpose:** Legacy liveness/health check.
- **Used in:** Backend route `apps/api/src/routes/health.ts`; smoke checks; ops/load balancer probes.
- **Payload test:** `payload_api/step0/test_step0.py`
- **Status:** ✅ Pass (2026-11-28 smoke)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/health","body":null}
```
- **Success response sample:**
```json
{"status":200,"body":{"ok":true,"service":"helm-api"}}
```

### GET `/v1/health`
- **Purpose:** v1 liveness/versioned health check.
- **Used in:** Backend route `apps/api/src/routes/health.ts`; smoke checks.
- **Payload test:** `payload_api/step0/test_step0.py`
- **Status:** ✅ Pass (2026-11-28 smoke)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/v1/health","body":null}
```
- **Success response sample:**
```json
{"status":200,"body":{"ok":true,"service":"helm-api","version":"0.1.0"}}
```

### GET `/v1/ready`
- **Purpose:** Readiness/dependency status (API, DB, Redis config).
- **Used in:** Backend route `apps/api/src/routes/health.ts`; deployment readiness checks.
- **Payload test:** `payload_api/step0/test_step0.py`
- **Status:** ✅ Pass (2026-11-29; real DB check)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/v1/ready","body":null}
```
- **Success response sample:**
```json
{"status":200,"body":{"ok":true,"checks":{"api":"ok","database":"ok","redis":"configured"}}}
```

### GET `/api/chat`
- **Purpose:** Chat provider/config status (legacy chat endpoint).
- **Used in:** Backend `apps/api/src/routes/chat.ts`; web chat provider detection/fallback paths.
- **Payload test:** `payload_api/step0/test_step0.py`
- **Status:** ✅ Pass (2026-11-28 smoke, no key)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/api/chat","body":null}
```
- **Success response sample:**
```json
{"status":200,"body":{"configured":false,"model":"gpt-4o-mini"}}
```

### POST `/api/chat`
- **Purpose:** Legacy chat proxy/tool-call pass-through to model provider.
- **Used in:** Backend `apps/api/src/routes/chat.ts`; web chat when provider configured.
- **Payload test:** Not run with real key in this pass.
- **Status:** [ ] Implemented, not payload-tested with real `OPENAI_API_KEY`
- **Request sample:**
```json
{"method":"POST","url":"http://localhost:8787/api/chat","body":{"messages":[{"role":"user","content":"Hello"}]}}
```
- **Expected success shape:** `200` with model message payload; `503` structured error when key missing.

### ALL `/api/copilotkit`
- **Purpose:** CopilotKit runtime endpoint.
- **Used in:** Backend `apps/api/src/app.ts`; CopilotKit web integration when enabled.
- **Payload test:** Not run with real key.
- **Status:** [ ] Implemented, not payload-tested with real `OPENAI_API_KEY`

### ANY unknown route (e.g. GET `/v1/does-not-exist`)
- **Purpose:** Standard 404 error envelope for unknown routes.
- **Used in:** Backend error middleware `apps/api/src/middleware/errors.ts`.
- **Payload test:** `payload_api/step0/test_step0.py`
- **Status:** ✅ Pass (2026-11-29)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/v1/does-not-exist","body":null}
```
- **Success/failure-envelope response sample:**
```json
{"status":404,"body":{"error":{"code":"not_found","message":"Route not found","retryable":false}}}
```

---

## Step 1 - App Shell / Navigation / Identity (✅ signed off 2026-11-29)

> Automated/API payload checks passed 2026-11-29. User physically verified and explicitly signed off on 2026-11-29.

### POST `/v1/auth/dev-session`
- **Purpose:** Dev-only session bootstrap; sets `helm_session` cookie.
- **Used in:** Backend `apps/api/src/routes/auth.ts`; frontend shell bootstrap `apps/web/src/store.tsx`; payload script.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"POST","url":"http://localhost:8787/v1/auth/dev-session","body":{}}
```
- **Success response sample:**
```json
{"status":200,"body":{"ok":true,"expiresAt":"2026-12-29T06:41:48.732Z"}}
```

### POST `/v1/auth/logout`
- **Purpose:** Invalidate current session.
- **Used in:** Backend `apps/api/src/routes/auth.ts`; intended for UI logout flow (not fully wired in UI yet).
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"POST","url":"http://localhost:8787/v1/auth/logout","body":{}}
```
- **Success response sample:**
```json
{"status":200,"body":{"ok":true}}
```

### GET `/v1/me`
- **Purpose:** Return DB-backed current user, preferences, identity, workspace summary.
- **Used in:** Backend `apps/api/src/routes/me.ts`; frontend shell bootstrap `apps/web/src/store.tsx`.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/v1/me","body":null}
```
- **Success response sample:**
```json
{"status":200,"body":{"user":{"id":"usr_local_dev","email":"tapas@example.com","name":"Tapas","avatarUrl":null},"preferences":{"theme":"sand"},"identity":{"name":"Helm","tone":"warm","avatar":"sky","showChatUpdates":true},"summary":{"unreadNotifications":1,"awaitingApprovals":0,"newIdeas":0,"activeTask":null,"threadCount":1}}}
```
- **Unauthorized sample:**
```json
{"status":401,"body":{"error":{"code":"unauthorized","message":"Authentication required","retryable":false}}}
```

### PATCH `/v1/me/preferences`
- **Purpose:** Persist user preferences (theme).
- **Used in:** Backend `apps/api/src/routes/me.ts`; frontend `store.tsx` `setTheme`.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"PATCH","url":"http://localhost:8787/v1/me/preferences","body":{"theme":"ocean"}}
```
- **Success response sample:**
```json
{"status":200,"body":{"preferences":{"theme":"ocean"}}}
```

### GET `/v1/agent/identity`
- **Purpose:** Get persisted agent identity.
- **Used in:** Backend `apps/api/src/routes/agent.ts`; frontend shell bootstrap can use via `/v1/me`/identity flow.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/v1/agent/identity","body":null}
```
- **Success response sample:**
```json
{"status":200,"body":{"identity":{"name":"Helm","tone":"warm","avatar":"sky","showChatUpdates":true}}}
```

### PATCH `/v1/agent/identity`
- **Purpose:** Persist agent identity fields (name/tone/avatar/showChatUpdates).
- **Used in:** Backend `apps/api/src/routes/agent.ts`; frontend `store.tsx` `saveIdentity`.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"PATCH","url":"http://localhost:8787/v1/agent/identity","body":{"tone":"concise","avatar":"lilac","showChatUpdates":false}}
```
- **Success response sample:**
```json
{"status":200,"body":{"identity":{"name":"Helm","tone":"concise","avatar":"lilac","showChatUpdates":false}}}
```

### GET `/v1/workspace/summary`
- **Purpose:** Workspace counts/badges/active task for shell.
- **Used in:** Backend `apps/api/src/routes/workspace.ts`; available for shell summary/refresh.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/v1/workspace/summary","body":null}
```
- **Success response sample:**
```json
{"status":200,"body":{"summary":{"unreadNotifications":0,"awaitingApprovals":0,"newIdeas":0,"activeTask":null,"threadCount":2}}}
```

### GET `/v1/threads?includeArchived=true`
- **Purpose:** List owner-scoped threads.
- **Used in:** Backend `apps/api/src/routes/threads.ts`; frontend shell bootstrap `store.tsx`.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/v1/threads?includeArchived=true","body":null}
```
- **Success response sample:**
```json
{"status":200,"body":{"threads":[{"id":"main","name":"Helm","archived":false,"isMain":true,"createdAt":"2026-11-29T06:33:44.116Z","updatedAt":"2026-11-29T06:33:44.116Z"}]}}
```

### POST `/v1/threads`
- **Purpose:** Create a new thread.
- **Used in:** Backend `apps/api/src/routes/threads.ts`; frontend `store.tsx` `newThread`.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"POST","url":"http://localhost:8787/v1/threads","body":{"name":"Payload Test Thread"}}
```
- **Success response sample:**
```json
{"status":201,"body":{"thread":{"id":"thread_88f62d2d02c7432b8985","name":"Payload Test Thread","archived":false,"isMain":false,"createdAt":"2026-11-29T06:41:56.705Z","updatedAt":"2026-11-29T06:41:56.705Z"}}}
```

### PATCH `/v1/threads/:id`
- **Purpose:** Rename/update thread (owner-scoped).
- **Used in:** Backend `apps/api/src/routes/threads.ts`; frontend `store.tsx` `renameThread`.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"PATCH","url":"http://localhost:8787/v1/threads/:id","body":{"name":"Payload Renamed"}}
```
- **Success response sample:**
```json
{"status":200,"body":{"thread":{"id":"thread_d2c09604e11b42d7a245","name":"Payload Renamed","archived":false,"isMain":false,"createdAt":"2026-11-29T06:42:03.605Z","updatedAt":"2026-11-29T06:42:03.642Z"}}}
```

### POST `/v1/threads/:id/archive`
- **Purpose:** Archive thread (main thread guarded).
- **Used in:** Backend `apps/api/src/routes/threads.ts`; frontend `store.tsx` `archiveThread`.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"POST","url":"http://localhost:8787/v1/threads/:id/archive","body":{}}
```
- **Success response sample:**
```json
{"status":200,"body":{"thread":{"id":"thread_d2c09604e11b42d7a245","name":"Payload Renamed","archived":true,"isMain":false,"createdAt":"2026-11-29T06:42:03.605Z","updatedAt":"2026-11-29T06:42:03.671Z"}}}
```

### GET `/v1/notifications`
- **Purpose:** List owner-scoped notifications.
- **Used in:** Backend `apps/api/src/routes/notifications.ts`; frontend shell bootstrap `store.tsx`.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/v1/notifications","body":null}
```
- **Success response sample:**
```json
{"status":200,"body":{"notifications":[{"id":"notif_seed_1","title":"Workspace ready","body":"Step 1 shell data is now backed by the database.","read":false,"taskId":null,"actionId":null,"createdAt":"2026-11-29T06:33:44.137Z"}]}}
```

### PATCH `/v1/notifications/:id/read`
- **Purpose:** Mark one notification read (idempotent).
- **Used in:** Backend `apps/api/src/routes/notifications.ts`; frontend `store.tsx` `markNotificationRead`.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"PATCH","url":"http://localhost:8787/v1/notifications/:id/read","body":{}}
```
- **Success response sample:**
```json
{"status":200,"body":{"notification":{"id":"notif_seed_1","title":"Workspace ready","body":"Step 1 shell data is now backed by the database.","read":true,"taskId":null,"actionId":null,"createdAt":"2026-11-29T06:33:44.137Z"}}}
```

### POST `/v1/notifications/read-all`
- **Purpose:** Mark all unread notifications read (idempotent).
- **Used in:** Backend `apps/api/src/routes/notifications.ts`; frontend can wire to notifications UI action.
- **Payload test:** `payload_api/step1/test_step1.py`
- **Status:** ✅ Pass (signed off 2026-11-29)
- **Request:**
```json
{"method":"POST","url":"http://localhost:8787/v1/notifications/read-all","body":{}}
```
- **Success response sample:**
```json
{"status":200,"body":{"ok":true,"updated":0}}
```

---

## Step 2 - Chat / AI (✅ signed off 2026-11-29)

> **Sign-off:** User physically verified and explicitly signed off on 2026-11-29. Automated checks: API/web typecheck/build, payload smoke 10/10, SSE/cancel smoke. Deferred by plan: real card hydration (Steps 3/9/10), binary object storage/thread attach (Step 10). Computer runtime/UI completed and signed off in Step 9 (2026-12-03, user-approved order deviation); legacy Step 2 computer stubs kept deprecated.

| Status | Method | Path | Purpose | Used in | Payload test |
|---|---|---|---|---|---|
| ✅ | GET | `/v1/threads/:id/messages` | Load persisted messages/cards | `apps/api/src/routes/thread-messages.ts`; frontend wiring pending | `payload_api/step2/test_step2.py` pass |
| ✅ | POST | `/v1/threads/:id/messages` | Persist message | `apps/api/src/routes/thread-messages.ts` | `payload_api/step2/test_step2.py` pass |
| ✅ | POST | `/v1/chat/runs` | Create chat run (SSE/JSON fallback) | `apps/api/src/routes/chat-v1.ts`; `apps/web/src/api.ts` `streamChatRun`; `store.tsx` | `payload_api/step2/test_step2.py` pass; SSE smoke pass |
| ✅ | POST | `/v1/chat/:runId/cancel` | Cancel server-side run | `apps/api/src/routes/chat-v1.ts`; `store.tsx` stopReply | In-flight SSE cancel smoke pass 2026-11-29 |
| ✅ | GET | `/v1/chat/runs/:runId` | Get chat run status | `apps/api/src/routes/chat-v1.ts` | Step 2 smoke/sign-off 2026-11-29 |
| ✅ | POST | `/v1/chat/messages/:id/choices` | Persist choice selection | `apps/api/src/routes/chat-messages.ts`; `store.tsx` chooseOption | `payload_api/step2/test_step2.py` pass |
| ✅ | POST | `/v1/files/upload` | Upload attachment metadata stub | `apps/api/src/routes/files.ts`; `store.tsx`/`Chat.tsx` attachment metadata upload | `payload_api/step2/test_step2.py` pass (metadata-only) |
| ✅ | GET/POST | `/v1/computer/session` | Computer session get/create stub | `apps/api/src/routes/computer.ts`; frontend pending | `payload_api/step2/test_step2.py` pass |
| ✅ | POST | `/v1/computer/actions` | Computer action stub | `apps/api/src/routes/computer.ts` | `payload_api/step2/test_step2.py` pass |
| 🧪 | GET | `/v1/tasks/:id` | Task card hydration stub | `apps/api/src/routes/hydration.ts` | `payload_api/step2/test_step2.py` 501 contract pass |
| ✅ | GET | `/v1/browsers/:id` | Browser card hydration | `apps/api/src/routes/hydration.ts` | Real hydration implemented/signed off Step 9 (2026-12-03). |
| ✅ | GET | `/v1/files/:id` | File card hydration stub | `apps/api/src/routes/hydration.ts` | 501 contract signed off; real hydration Step 10 |
| ✅ | GET | `/v1/artifacts/:id` | Artifact card hydration stub | `apps/api/src/routes/hydration.ts` | 501 contract signed off; deferred |
| ✅ | GET | `/v1/actions/:id` | Action card hydration stub | `apps/api/src/routes/hydration.ts` | 501 contract signed off; real hydration Step 3 |

### GET `/v1/threads/:id/messages`
- **Purpose:** Load persisted thread messages/cards/tool traces (owner-scoped).
- **Used in:** Backend `apps/api/src/routes/thread-messages.ts`; frontend pending Step 2 wiring.
- **Payload test:** `payload_api/step2/test_step2.py`
- **Status:** ✅ Pass (API smoke, 2026-11-29)
- **Request:**
```json
{"method":"GET","url":"http://localhost:8787/v1/threads/main/messages","body":null}
```
- **Success response sample:**
```json
{"status":200,"body":{"messages":[{"id":"msg_e615196e5d564289a8a2","threadId":"main","role":"user","text":"hello from step 2","cards":[],"toolTrace":[],"runId":null,"createdAt":"2026-11-29T08:32:07.911Z","updatedAt":"2026-11-29T08:32:07.911Z"}]}}
```

### POST `/v1/threads/:id/messages`
- **Purpose:** Persist a thread message.
- **Used in:** Backend `apps/api/src/routes/thread-messages.ts`.
- **Payload test:** `payload_api/step2/test_step2.py`
- **Status:** ✅ Pass (API smoke, 2026-11-29)
- **Request:**
```json
{"method":"POST","url":"http://localhost:8787/v1/threads/main/messages","body":{"role":"user","text":"hello from step 2"}}
```
- **Success response sample:**
```json
{"status":201,"body":{"message":{"id":"msg_e615196e5d564289a8a2","threadId":"main","role":"user","text":"hello from step 2","cards":[],"toolTrace":[],"createdAt":"2026-11-29T08:32:07.911Z","updatedAt":"2026-11-29T08:32:07.911Z"}}}
```

### POST `/v1/chat/runs`
- **Purpose:** Create a persisted chat run; streams SSE events when `Accept: text/event-stream`, otherwise returns JSON fallback.
- **Used in:** Backend `apps/api/src/routes/chat-v1.ts`; legacy `/api/chat` preserved.
- **Payload test:** `payload_api/step2/test_step2.py` (JSON fallback)
- **Status:** ✅ Pass (API smoke JSON fallback, 2026-11-29); live SSE client smoke pending.
- **Request:**
```json
{"method":"POST","url":"http://localhost:8787/v1/chat/runs","body":{"threadId":"main","prompt":"Say hi"}}
```
- **Success response sample:**
```json
{"status":201,"body":{"run":{"id":"run_f26c90fa5c4945c0ab3c","status":"succeeded","threadId":"main","assistantMessageId":"msg_be04c37a87504185b09d"},"message":{"id":"msg_be04c37a87504185b09d","role":"assistant","text":"I received your request: Say hi\n\nAI provider is not configured on the backend, so this is a persisted scripted response."}}}
```

### POST `/v1/chat/messages/:id/choices`
- **Purpose:** Persist chat card choice selection.
- **Used in:** Backend `apps/api/src/routes/chat-messages.ts`.
- **Payload test:** `payload_api/step2/test_step2.py`
- **Status:** ✅ Pass (API smoke, 2026-11-29)
- **Request:**
```json
{"method":"POST","url":"http://localhost:8787/v1/chat/messages/:id/choices","body":{"panelId":"p1","optionId":"opt1"}}
```
- **Success response sample:**
```json
{"status":200,"body":{"selection":{"id":"choice_1d514cea088c450da4bd","messageId":"msg_be04c37a87504185b09d","panelId":"p1","optionId":"opt1"},"message":{"id":"msg_be04c37a87504185b09d","cards":[]}}}
```

### POST `/v1/files/upload`
- **Purpose:** Metadata-only attachment upload stub (binary/object storage deferred to Step 10).
- **Used in:** Backend `apps/api/src/routes/files.ts`.
- **Payload test:** `payload_api/step2/test_step2.py`
- **Status:** ✅ Pass (API smoke metadata-only, 2026-11-29)
- **Request:**
```json
{"method":"POST","url":"http://localhost:8787/v1/files/upload","body":{"name":"test.pdf","mimeType":"application/pdf","size":123}}
```
- **Success response sample:**
```json
{"status":201,"body":{"file":{"id":"file_d4c7553e2a2a440298bc","name":"test.pdf","mimeType":"application/pdf","size":123,"url":null,"status":"metadata_only","note":"Binary upload/object storage deferred to Step 10"}}}
```

### GET/POST `/v1/computer/session`, POST `/v1/computer/actions`
- **Purpose:** Legacy Step 2 computer session stub endpoints (retained/deprecated). Step 9 desktop sessions implemented and signed off (2026-12-03) via `/v1/computer/sessions*`.
- **Used in:** Backend `apps/api/src/routes/computer.ts`.
- **Payload test:** `payload_api/step2/test_step2.py`
- **Status:** ✅ Pass (API smoke stub, 2026-11-29)
- **Request/response sample:**
```json
{"request":{"method":"POST","url":"http://localhost:8787/v1/computer/session","body":{"url":"https://example.com","title":"Test"}},"response":{"status":201,"body":{"session":{"id":"cmp_e360ce3c8f864d76b783","status":"active","controlState":"agent","metadata":{"stub":true,"note":"Runtime integration deferred to Step 9"}}}}}
```

### GET `/v1/tasks/:id` hydration stub
- **Purpose:** Explicit 501 contract for card hydration until Step 3 provides task service.
- **Used in:** Backend `apps/api/src/routes/hydration.ts`.
- **Payload test:** `payload_api/step2/test_step2.py`
- **Status:** ✅ Pass (501 contract, 2026-11-29)
- **Request/response sample:**
```json
{"request":{"method":"GET","url":"http://localhost:8787/v1/tasks/abc","body":null},"response":{"status":501,"body":{"error":{"code":"not_implemented","message":"Task hydration not implemented yet","retryable":false}}}}
```
### GET `/v1/browsers/:id` hydration stub
- **Purpose:** Explicit 501 contract for browser card hydration until Step 9 browser service exists.
- **Used in:** Backend `apps/api/src/routes/hydration.ts`.
- **Payload test:** `payload_api/step2/test_step2.py` (contract pattern; individual smoke pending)
- **Status:** ✅ Signed off as 501 contract (2026-11-29, real hydration deferred Step 9)
- **Request/response sample:**
```json
{"request":{"method":"GET","url":"http://localhost:8787/v1/browsers/abc","body":null},"response":{"status":501,"body":{"error":{"code":"not_implemented","message":"Browser hydration not implemented yet","retryable":false}}}}
```

### GET `/v1/files/:id` hydration stub
- **Purpose:** Explicit 501 contract for file card hydration until Step 10 file service exists.
- **Used in:** Backend `apps/api/src/routes/hydration.ts`.
- **Payload test:** `payload_api/step2/test_step2.py` (contract pattern; individual smoke pending)
- **Status:** ✅ Signed off as 501 contract (2026-11-29, real hydration deferred Step 10)
- **Request/response sample:**
```json
{"request":{"method":"GET","url":"http://localhost:8787/v1/files/abc","body":null},"response":{"status":501,"body":{"error":{"code":"not_implemented","message":"File hydration not implemented yet","retryable":false}}}}
```

### GET `/v1/artifacts/:id` hydration stub
- **Purpose:** Explicit 501 contract for artifact card hydration until artifact service exists.
- **Used in:** Backend `apps/api/src/routes/hydration.ts`.
- **Payload test:** `payload_api/step2/test_step2.py` (contract pattern; individual smoke pending)
- **Status:** ✅ Signed off as 501 contract (2026-11-29, deferred)
- **Request/response sample:**
```json
{"request":{"method":"GET","url":"http://localhost:8787/v1/artifacts/abc","body":null},"response":{"status":501,"body":{"error":{"code":"not_implemented","message":"Artifact hydration not implemented yet","retryable":false}}}}
```

### GET `/v1/actions/:id` hydration stub
- **Purpose:** Explicit 501 contract for action/review card hydration until Step 3 action service exists.
- **Used in:** Backend `apps/api/src/routes/hydration.ts`.
- **Payload test:** `payload_api/step2/test_step2.py` (contract pattern; individual smoke pending)
- **Status:** ✅ Signed off as 501 contract (2026-11-29, real hydration deferred Step 3)
- **Request/response sample:**
```json
{"request":{"method":"GET","url":"http://localhost:8787/v1/actions/abc","body":null},"response":{"status":501,"body":{"error":{"code":"not_implemented","message":"Action hydration not implemented yet","retryable":false}}}}
```

## Steps 3-12 (planned)

> For Steps 3-12, create detailed per-API sections when implementation starts, following the same format: purpose, used in frontend/backend or not used yet, payload script, request JSON, success/fail response sample, status. Planned endpoints are tracked in `working_api.md`.

## Step 3 - Activity / Tasks / Approvals (✅ closed by user decision 2026-11-29)

> **Status:** Closed for sequencing by explicit user decision. Automated/API smoke 19/19 PASS. P3-01/02/03 physical PASS earlier; P3-04/05/06/07 physical UI redesign/re-verification deferred by user. Mail/calendar external execution remains deferred to Steps 7/8 (`outcome_unknown`).

### GET `/v1/activity`
- **Purpose:** Owner-scoped activity feed for action/task/system entries.
- **Used in:** Backend `apps/api/src/routes/activity.ts`; frontend store bootstrap/surfaces.
- **Payload test:** `payload_api/step3/test_step3.py`
- **Status:** ✅ Automated verified; P3-01 physical PASS
- **Request/response sample:**
```json
{"request":{"method":"GET","url":"http://localhost:8787/v1/activity"},"response":{"status":200,"body":{"activity":[{"id":"act_...","title":"Approved: Send test email","status":"outcome_unknown","actionId":"action_...","date":"2026-11-29T12:33:08.000Z"}]}}}
```

### POST `/v1/actions`
- **Purpose:** Create owner-scoped action proposal with deterministic hash, expiry, awaiting_review status, and audit/activity records.
- **Used in:** Backend `apps/api/src/routes/actions.ts`; frontend `store.tsx`.
- **Payload test:** `payload_api/step3/test_step3.py`
- **Status:** ✅ Automated verified (2026-11-29)
- **Request/response sample:**
```json
{"request":{"method":"POST","url":"http://localhost:8787/v1/actions","body":{"title":"Send test email","kind":"email.send","data":{"to":["a@example.com"],"subject":"Hi","body":"Hello"}}},"response":{"status":201,"body":{"action":{"id":"action_...","status":"awaiting_review","hash":"..."}}}}
```

### POST `/v1/actions/:id/approve`
- **Purpose:** Idempotent, owner-scoped action approval with hash/expiry checks and audit. Mail/calendar execution deferred to Steps 7/8 and recorded as explicit `outcome_unknown`.
- **Used in:** Backend `apps/api/src/routes/actions.ts`; frontend `store.tsx`/`Details.tsx`.
- **Payload test:** `payload_api/step3/test_step3.py`
- **Status:** ✅ Automated verified; P3-02 physical PASS
- **Request/response sample:**
```json
{"request":{"method":"POST","url":"http://localhost:8787/v1/actions/:id/approve","headers":{"Idempotency-Key":"step3-approve-1"}},"response":{"status":200,"body":{"action":{"status":"outcome_unknown","result":"Approved and recorded. External execution is deferred until the owning domain step (Mail/Calendar) is connected; no external side effect was claimed."},"idempotent":true}}}
```

### POST `/v1/actions/:id/deny`
- **Purpose:** Idempotent, owner-scoped action deny with audit/activity.
- **Used in:** Backend `apps/api/src/routes/actions.ts`; frontend `store.tsx`/`Details.tsx`.
- **Payload test:** `payload_api/step3/test_step3.py`
- **Status:** ✅ Automated verified; P3-03 physical PASS

### POST `/v1/tasks`
- **Purpose:** Create/delegate task; persists task, initial plan, task events, and activity entry.
- **Used in:** Backend `apps/api/src/routes/tasks.ts`; frontend `store.tsx`/task surfaces.
- **Payload test:** `payload_api/step3/test_step3.py`
- **Status:** ✅ Automated verified; P3-04 physical deferred by user decision
- **Request/response sample:**
```json
{"request":{"method":"POST","url":"http://localhost:8787/v1/tasks","body":{"title":"Step 3 smoke task","prompt":"Check task lifecycle","kind":"agent"}},"response":{"status":201,"body":{"task":{"id":"task_...","status":"running","plan":[{"title":"Understand request","status":"succeeded"}]}}}}
```

### GET `/v1/tasks/:id` + `/events`
- **Purpose:** Owner-scoped task detail and ordered event replay.
- **Used in:** Backend `apps/api/src/routes/tasks.ts`; frontend `AgentScreens.tsx` TaskDetail.
- **Payload test:** `payload_api/step3/test_step3.py`
- **Status:** ✅ Automated verified; P3-05 physical deferred by user decision
- **Request/response sample:**
```json
{"request":{"method":"GET","url":"http://localhost:8787/v1/tasks/:id/events"},"response":{"status":200,"body":{"events":[{"kind":"plan","title":"Task created"},{"kind":"status","title":"Task running"}]}}}
```

### POST `/v1/tasks/:id/input` and `/cancel`
- **Purpose:** Owner-scoped task input and idempotent cancel with status/event/activity updates.
- **Used in:** Backend `apps/api/src/routes/tasks.ts`; frontend task controls.
- **Payload test:** `payload_api/step3/test_step3.py`
- **Status:** ✅ Automated verified; P3-06 physical deferred by user decision
- **Request/response sample:**
```json
{"request":{"method":"POST","url":"http://localhost:8787/v1/tasks/:id/cancel"},"response":{"status":200,"body":{"task":{"status":"cancelled"},"idempotent":true}}}
```

### GET `/v1/agent/status`
- **Purpose:** Derived agent/worker status from persisted task state (no SSE/worker runtime in Step 3).
- **Used in:** Backend `apps/api/src/routes/agent.ts`.
- **Payload test:** `payload_api/step3/test_step3.py`
- **Status:** ✅ Automated verified (2026-11-29)

### GET `/v1/workspace/summary`
- **Purpose:** Workspace counts/badges including Step 3 approvals/active task.
- **Used in:** Backend `apps/api/src/routes/shell.ts`; frontend shell.
- **Payload test:** `payload_api/step3/test_step3.py`
- **Status:** ✅ Automated verified; P3-07 physical deferred by user decision

## Step 9 - Browser / Agent Computer (✅ completed and physically signed off 2026-12-03)

> **Sign-off:** User approved Step 9 before Step 4 and physically signed off 2026-12-03. Contract: keep v1 session paths; add DELETE + SSE stream. Legacy Step 2 computer stubs kept deprecated. Desktop/computer runtime kept as-is.

| Status | Method | Path | Purpose | Used in | Payload test |
|---|---|---|---|---|---|
| ✅ | GET/POST | `/v1/browser/sessions`, `/v1/computer/sessions` | List/create browser+desktop sessions | `routes/browser-sessions.ts`, `routes/computer-sessions.ts`, web store/Details/Chat | `payload_api/step9/test_step9.py` 23/23 PASS (2026-12-03, base http://localhost:8788) |
| ✅ | GET | `/v1/browser/sessions/:id`, `/v1/computer/sessions/:id` | Session detail | same | PASS 2026-12-03 |
| ✅ | POST | browser navigate/input/control/close; desktop action/control/close | Control/actions | same | PASS 2026-12-03: browser navigate/input click/wait/control take+return PASS; desktop control/action(wait) PASS; `/close` retained/DELETE covered |
| [~] | GET | browser read/screenshot; desktop observe/screenshot | Observation/preview | same | Partial PASS 2026-12-03: browser read+screenshot PASS; desktop observe PASS; desktop screenshot not smoke-asserted |
| ✅ | DELETE | `/v1/browser/sessions/:id`, `/v1/computer/sessions/:id` | Delete/close contract | same | PASS 2026-12-03; browser idempotent PASS |
| ✅ | GET | `/v1/browser/sessions/:id/stream`, `/v1/computer/sessions/:id/stream` | SSE session stream | same | PASS 2026-12-03 (200 text/event-stream snapshot) |
| ✅ | GET | `/v1/browsers/:id` | Browser card hydration | `routes/hydration.ts` | PASS 2026-12-03 |
| ✅ | GET/POST/POST | `/v1/computer/session`, `/v1/computer/actions` | Legacy Step 2 stub (deprecated, retained) | `routes/computer.ts` | Step 2 smoke 2026-11-29; retained for compatibility after Step 9 sign-off (2026-12-03). |

---

## ✅ Step 6 - Apps / Connections (Connections-only, Composio) — signed off (2026-12-05)

**Scope:** Composio connector layer for Gmail + Google Calendar (Helm-supported catalog). No raw Composio end-user search. No Memory CRUD.

- `GET /v1/connections/catalog?query=` — catalog + per-user status (`configured/connected/connection`).
- `GET /v1/connections` — owner-scoped connection rows.
- `POST /v1/connections/:provider/start` — Composio link redirect (or local computer connect); explicit 503 when not configured.
- `GET /v1/connections/:provider/callback?state=...` — validates state/expiry/provider/ownership; finalizes status; redirects to Apps.
- `DELETE /v1/connections/:id` — owner-scoped disconnect; idempotent.

Evidence: smoke 7 PASS (`payload_api/step6/test_step6.py`, 2026-12-05). Live Composio connect confirmed by user; running API showed Gmail/Calendar connected with external account IDs.

## ✅ Step 7 - Mail (minimal Composio Gmail) — signed off (2026-12-05)

- `GET /v1/mail`, `GET /v1/mail/:id`, `PATCH /v1/mail/:id`
- `GET/POST/PATCH /v1/mail/drafts...`
- `POST /v1/mail/sync` — Composio Gmail sync (v3 `/tools/execute`, `user_id` + `connected_account_id`)
- `POST /v1/mail/send` — **409 `approval_required`** (direct send blocked)

Evidence: smoke 6 PASS (`payload_api/step7/test_step7.py`). Live sync 200 `count=20`.

## ✅ Step 8 - Calendar (minimal Composio Google Calendar) — signed off (2026-12-05)

- `GET /v1/calendar/events?from=&to=`, `GET /v1/calendar/events/:id`
- `POST /v1/calendar/sync` — Composio Google Calendar sync (v3 `/tools/execute`, `user_id` + `connected_account_id`)
- `POST /v1/calendar/events` — **409 `approval_required`** (direct mutation blocked)
- Approved Step 3 executor handles `calendar.create|update|delete` (and `email.send`) via Composio.

Evidence: smoke 4 PASS (`payload_api/step8/test_step8.py`). Live sync 200 `count=0` (successful call).



## Step 20 — Live Interactive Browser (Playwright + CDP + SSE, MVP) — implemented, smoke PASS, physical sign-off pending (2026-12-10)

| Status | Method | Path | Purpose | Used in | Evidence |
|---|---|---|---|---|---|
| ✅ (smoke) | GET | `/v1/browser/sessions/:id/live` | Owner-scoped live browser stream (SSE proxy to worker CDP screencast) | `apps/api/src/routes/browser-sessions.ts`; `apps/web/src/Chat.tsx` (`EventSource`) | 2026-12-10: `python payload_api/step20/test_step20.py --base-url http://localhost:18797` PASS (`live.ready:true`,`live.frame:true`,`unauth:401`) |
| ✅ (smoke) | POST | `/v1/browser/sessions/:id/input` | Real Playwright input (click/scroll/text/key) | `apps/api/src/routes/browser-sessions.ts` -> browser-worker; web `BrowserCardInline` click/scroll/text/Enter/Backspace/Tab/Esc | 2026-12-10: smoke PASS (scroll+text 200). Manual UI evidence pending. |
| ✅ (smoke) | GET | browser-worker `/sessions/:id/stream` | CDP screencast frame SSE (`ready`/`frame`/keepalive) | `apps/browser-worker/src/index.ts` (Playwright CDP `Page.startScreencast`) | 2026-12-10: smoke PASS via API proxy. |

**Notes:** No WebRTC. No Chrome DevTools MCP. Playwright owns session; CDP used for live frames. Static checks PASS (api/worker/web typecheck). Normal `:8787` was old code during smoke and not restarted by agent; P20-01 physical sign-off pending.

## ✅ Step 5 - Goals (local-first) — signed off (2026-12-06)

| Status | Method | Path | Purpose | Used in | Payload test |
|---|---|---|---|---|---|
| ✅ | GET | `/v1/goals` | List goals | `apps/api/src/routes/goals.ts`, web store/Goals screen | `payload_api/step5/test_step5.py` (11/11 PASS, 2026-12-06, :8787) |
| ✅ | POST | `/v1/goals` | Create goal | same | same |
| ✅ | PATCH | `/v1/goals/:id` | Status transition | same | same |
| ✅ | PATCH | `/v1/goals/:id/milestones/:milestoneId` | Toggle milestone | same | same |
## ✅ Step 4 - Ideas (local-first) — signed off (2026-12-06)

> Scope: local deterministic idea generation from workspace signals (files/tasks/mail/calendar cache/starter fallback). No LLM required for refresh.

| Status | Method | Path | Purpose | Used in | Payload test |
|---|---|---|---|---|---|
| ✅ | GET | `/v1/ideas` | List ideas | `apps/api/src/routes/ideas.ts`, web store/Ideas screen | `payload_api/step4/test_step4.py` (11/11 PASS, 2026-12-06, :8787) |
| ✅ | POST | `/v1/ideas/refresh` | Refresh/generate ideas | same | same |
| ✅ | POST | `/v1/ideas/:id/accept` | Accept + create linked task | same | same |
| ✅ | POST | `/v1/ideas/:id/dismiss` | Dismiss with reason | same | same |

## ✅ Step 10 - Files / Documents (local-first) — signed off (2026-12-06)

> Scope: local-first persisted metadata + filesystem bytes (`FILES_DATA_DIR`) + metadata folder grouping. No S3/signed URLs. User confirmed deviation "ok 10" and signed off "10 sign up and finish it" (2026-12-06).

| Status | Method | Path | Purpose | Used in | Payload test |
|---|---|---|---|---|---|
| ✅ | GET | `/v1/files` | List user files | `apps/api/src/routes/files.ts`, web store/Files screen | `payload_api/step10/test_step10.py` (17/17 PASS, 2026-12-06, :8787) |
| ✅ | GET | `/v1/files/:id` | File detail | same | same |
| ✅ | GET | `/v1/files/:id/content` | Serve authorized bytes | same + Details/Files UI | same |
| ✅ | GET | `/v1/files/:id/fields` | Field metadata | same | same |
| ✅ | POST | `/v1/files/upload` | Real upload (bytes+metadata) | replaces Step 2 stub; web chat upload path | same |
| ✅ | POST | `/v1/files/import` | Import file | Files screen + mail attachment import | same |
| ✅ | POST | `/v1/files/:id/fill` | Create filled copy | Details file sheet | same |
| ✅ | PATCH | `/v1/files/:id` | Update folder/name metadata | Files screen move/folder UI | same |
| ✅ | DELETE | `/v1/files/:id` | Delete file + bytes | Files screen / File sheet delete button | same |
| ✅ | GET | `/v1/files/:id` (hydration) | Real hydration | `apps/api/src/routes/hydration.ts` | same |

Evidence: `pnpm --filter @helm/web typecheck` PASS; `npx tsc --noEmit` (apps/api) PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/api db:migrate` PASS (`0007_step10_files`); `python payload_api/step10/test_step10.py --base-url http://localhost:8787` => 17/17 PASS. User physical sign-off recorded (chat, 2026-12-06).

## Step 11 — Agent Tools / Capability Mapping (MVP, 2026-12-06)

| Status | Method | Path | Purpose | Payload test / evidence |
|---|---|---|---|---|
| ✅ | GET | `/v1/agent/tools` | List tool manifests (`name,description,risk,requiresApproval,inputSchema`) | `payload_api/step11/test_step11.py` 12/12 PASS |
| ✅ | GET | `/v1/agent/tools/:name` | Tool manifest detail | smoke PASS |
| ✅ | POST | `/v1/agent/tools/:name/execute` | Validate/execute tool; owner-scoped; idempotency key replay; persists receipt | smoke PASS (12/12) |
| ✅ | GET | `/v1/agent/tools/runs/list` | List execution receipts | smoke PASS |

Notes: `propose_event` creates approval-gated Step 3 `calendar.create` action (no direct mutation). `track_website` returns 501 deferred to Step 12. Deterministic registry MVP; no LangGraph/second orchestration.
Chat wiring (2026-12-06): `/v1/chat/runs` dispatches Step 11 tool manifests to the same executor; deterministic chat commands `/tool <name> <json>` and shortcuts (`create goal: ...`, `list goals/tasks`, `search email: ...`, `remember: ...`, `open <screen>`) execute real tools without LLM key. Physical sign-off: ✅ user signed off MVP 2026-12-06 (improvements later).


## Step 12 — Cross-Cutting Hardening — ✅ signed off (2026-12-07)

- Auth/session: dev-session gated (ALLOW_DEV_SESSION), /v1/me preserved, cookie hardening, CSRF for cookie-auth mutations, Google OIDC scaffold present.
- Jobs: GET/POST /v1/jobs* + POST /v1/jobs/enqueue + POST /v1/jobs/worker/run-once; worker handles action execution + mail/calendar/ideas refresh with retry/backoff.
- Storage: GET /v1/files/:id/signed-url + tokenized /v1/files/:id/content access (owner or signed token+uid).
- Realtime/replay: chat SSE IDs/heartbeat + durable chat_run_events replay (Last-Event-ID/DB fallback); browser/desktop SSE IDs + recent event replay.
- Search: GET /v1/search?q= owner-scoped keyword search (tasks/messages/files/mail/goals/ideas/activity).
- Evidence: Step 12 smoke 12/12 PASS on :8799; Step 11 regression 12/12 PASS.

