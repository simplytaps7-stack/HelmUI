

## Domain: Tax Notice (WU-01..WU-16) — active planning

**Source of truth:** `Docs/Tax_notice/tax_notice_response_reply.md` (master workflow) + `Docs/Tax_notice/tax_notice_planning.md` (workspace/data/phase map) + HTML refs in `Docs/Tax_notice/`.

### TN-0 — Data model + API skeleton (planned)
- DB: notices/cases, issues, evidence items, reconciliations, legal notes/citations, drafts/attempts/checks, approvals, submissions/acknowledgements, timeline events; owner-scope + audit.
- API: `/v1/tax/notices*` CRUD/detail/subresources with Zod + standard error envelope.
- Web: replace localStorage-only source with API-backed load/save; keep prototype UX.
- Platform gaps (see `Docs/Tax_notice/setup.md` §3): G1 feed saved memory into the chat prompt; G2 exempt tax data (cases, case chats, approvals, audit, memory) from the 7-day auto-delete; G3 tax wording in reset + tax cases always kept. Later: G6 client document upload (TN-2), G5 legal-citation verification (TN-3), G4 CA firm roles (TN-5).

### TN-1 — WU-01..WU-03 Notice intake/classification/questions (planned)
- WU-01 intake: upload/read notice, extract DIN/taxpayer/PAN-GSTIN/authority/section/Act/period/dates/questions; human checkpoint verify identity/authenticity/dates.
- WU-02 classify: dept/legislation/section/category/period/issue nature/required response/urgency/template.
- WU-03 decompose: issue rows with original text, page/para ref, amount, info requested, period, expected evidence.

### TN-2 — WU-04..WU-06 Evidence (planned)
- WU-04 required-doc matrix per issue (notice-specific). WU-05 retrieve/match existing client docs/filings/prior notices; missing/duplicate/expired/irrelevant report; request missing docs.
- WU-06 verify extracted info; states: Verified / Extracted, not verified / Incomplete / Conflicting / Missing / Not applicable.

### TN-3 — WU-07..WU-09 Investigation/reconciliation/legal (planned)
- WU-07 issue findings (dept position, records, support/contradiction, difference, missing, preliminary finding, CA questions).
- WU-08 reconciliations when relevant: ITR/AIS/26AS/books/bank/GST with source A/B, amounts, difference, matched/unmatched, explanation, support.
- WU-09 legal research: applicable law/rule/circular/case, period-correct, citation verified against source; unverified never marked verified.

### TN-4 — WU-10..WU-13 Strategy/draft/annexures/validation (planned, first complete slice)
- WU-10 CA-approved response strategy per issue. WU-11 point-wise draft from verified inputs only (no factual-gap assumptions).
- WU-12 annexure index/numbering/source/traceability check. WU-13 validation (coverage/factual/evidence/legal/submission); unresolved material issues return to investigation/drafting.

### TN-5 — WU-14..WU-15 CA approval + submission (planned)
- WU-14 CA approve/revise/request docs/change strategy/reject; material change invalidates prior approval.
- WU-14 decision loop: Approve = version accepted + locked (only it can be submitted). Not approved = CA gives the task to AI in the case chat; AI re-verifies (WU-06..WU-09) or redrafts (WU-11..WU-12), runs WU-13 checks/rebuild, returns a new version with a change summary to CA review. Each round stored (version, CA task, kind, AI result, checks, actor/time). After 3 unapproved rounds -> flagged for manual CA handling. Unresolvable items reported back in chat, never guessed.
- WU-15 final response+annexures+portal checklist; authorised submission; store acknowledgement/ref/date/exact submitted files.

### TN-6 — WU-16 Follow-up/closure + reuse (planned)
- Monitor subsequent communications/hearings/orders; register additional notices; supplementary replies; final status. Reuse lifecycle for GST and other Income Tax notice categories.

### Execution order
TN-0 -> TN-1 -> TN-2 -> TN-3 -> TN-4 (complete 142(1) WU-01..WU-13) -> TN-5 -> TN-6.

---
## 0. Backend installation and setup (do this first)

**Goal:** get a clean backend skeleton running before implementing §1+ APIs. This is the required install/setup baseline.

### 0.1 Prerequisites
- **Node.js** 22.x LTS (min 20.19+)
- **pnpm** 10.x (`corepack enable` or install pnpm)
- **Docker Desktop** (recommended for Postgres/Redis/object store during backend development)
- **Git**
- Optional now, required later: Postgres 16, Redis, S3-compatible object store (MinIO), OAuth credentials for Google connectors

### 0.2 Install dependencies
From repo root:

```powershell
pnpm install
```

If you only need backend deps:

```powershell
pnpm --filter @helm/api install
```

### 0.3 Environment setup
Create API env file:

```powershell
Copy-Item apps\api\.env.example apps\api\.env
```

Minimum `apps/api/.env` values for current backend:

```env
PORT=8787
OPENAI_API_KEY=        # optional now; required for real AI chat
OPENAI_MODEL=gpt-4o-mini
```

Planned backend skeleton env (add as you implement Phase 0/§1+):

```env
NODE_ENV=development
DATABASE_URL=postgres://helm:helm@localhost:5432/helm
REDIS_URL=redis://localhost:6379
SESSION_SECRET=replace-with-long-random-secret
CORS_ORIGIN=http://localhost:5173
OBJECT_STORE_ENDPOINT=http://localhost:9000
OBJECT_STORE_BUCKET=helm
OBJECT_STORE_ACCESS_KEY=minio
OBJECT_STORE_SECRET_KEY=minio123
```

> Never commit `.env` or secrets. Use `.env.example` for safe defaults only.

### 0.4 Backend skeleton dependencies (install when starting implementation)
Current API has Express/CopilotKit/OpenAI. For the backend plan, add as needed:

```powershell
pnpm --filter @helm/api add zod pino pino-pretty dotenv
pnpm --filter @helm/api add -D @types/node
# When adding DB (pick one):
pnpm --filter @helm/api add drizzle-orm pg
pnpm --filter @helm/api add -D drizzle-kit @types/pg
# or Prisma equivalent
```

Add Redis/object-store/auth/queue libs only when their step requires them.

### 0.5 Local infra (when DB-backed APIs start)
Add `docker-compose.yml` (or `infra/docker-compose.yml`) for dev services:

```yaml
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_USER: helm
      POSTGRES_PASSWORD: helm
      POSTGRES_DB: helm
    ports: ["5432:5432"]
    volumes: ["helm_pg:/var/lib/postgresql/data"]
volumes:
  helm_pg:
```

Run:

```powershell
docker compose up -d postgres
```

### 0.6 Run backend
Development:

```powershell
pnpm dev:api
# or full stack
pnpm dev
```

Build/start:

```powershell
pnpm --filter @helm/api build
pnpm --filter @helm/api start
```

### 0.7 Verify installation
- API health: `http://localhost:8787/health` returns `{ "ok": true, "service": "helm-api" }`
- Chat config: `GET http://localhost:8787/api/chat` returns `{ "configured": false|true, "model": "..." }`
- Web app: `http://localhost:5173` loads and can reach API via Vite proxy.

### 0.8 Step 0 exit checklist
- [x] `pnpm install` completes at repo root.
- [x] `apps/api/.env` exists (from `.env.example`).
- [x] `pnpm dev:api` starts without errors.
- [x] `/health` responds OK.
- [x] Before §1 implementation: DB/migrations wired, env validated with Zod, request ID + error envelope + auth/owner-scope middleware scaffolded.

---

## 1. App Shell / Navigation / Identity (Plan §1, completed and signed off 2026-11-29)

**Goal:** Replace Step 0 shell scaffolds with DB-backed, owner-scoped identity/preferences/threads/notifications/workspace summary, and wire frontend shell state to backend. Implementation steps live here; verification lives in `test.md`. Mark complete only when verified and recorded in `implement.md`/`book-apr.md`.

> **Path convention:** Existing backend uses `/v1/*`. Implement Step 1 as `/v1/*` endpoints (map Plan §1 `/api/*` names to `/v1/*`). Do not break legacy `/api/chat` and `/health`.
> **Overlap rule:** Agent identity persistence appears in Plan §1 and §6. Step 1 owns `GET/PATCH /v1/agent/identity`; Step 6 verifies/reuses only.

### 1.1 Prerequisites / gate (satisfy before feature work)
- [x] Confirm Step 0 baseline green: `pnpm --filter @helm/api typecheck`, `build`, smoke.
- [x] Provision local DB (Postgres recommended per Step 0.5). Ensure `DATABASE_URL` is set in `apps/api/.env`.
- [x] Add DB stack to `apps/api` (recommended: `drizzle-orm` + `pg` + `drizzle-kit`; alternatives acceptable if documented). Add migration scripts (`db:generate`, `db:migrate`, `db:push`/dev-only as appropriate).
- [x] Create initial migrations/schema for Step 1 entities. Minimum tables:
  - `users` - id, email, name, avatar/profile fields as needed, timestamps.
  - `sessions` (or equivalent) - session id/token hash, user_id, expires_at, created_at; supports DB-backed auth.
  - `user_preferences` - user_id (PK/FK), theme, updated_at.
  - `agent_identities` - user_id (PK/FK), name, tone, avatar, show_chat_updates, updated_at.
  - `threads` - id, user_id, name, archived, is_main, created_at, updated_at.
  - `notifications` - id, user_id, title, body, read, task_id nullable, action_id nullable, created_at.
- [x] Add deterministic dev seed/bootstrap for local user + default identity/preferences/main thread (replace hardcoded `usr_local_dev` scaffold once DB path works).
- [x] Update `/v1/ready` to perform real DB connectivity check; report `database: ok|error` with safe details. Keep Redis `not_configured` unless wired.

### 1.2 Auth / owner-scope foundation
- [x] Replace Step 0 `optionalAuth` dev-user injection with DB-backed session/auth middleware.
- [x] `requireAuth` returns standard 401 envelope when no valid session/user.
- [x] Add owner-scope helper/pattern: every Step 1 query filtered by `user_id`; no cross-user reads/writes.
- [x] Keep local-dev ergonomics (seeded session or dev login endpoint guarded by `NODE_ENV=development`) but do not expose insecure bypass in production.
- [x] Add request validation with Zod for all new bodies/params/query.

### 1.3 Step 1 API implementation
- [x] `GET /v1/me` - real user/profile from DB/session; include preferences/identity summary as needed by UI.
- [x] `PATCH /v1/me/preferences` - validate and persist theme/preferences; readback reflects persisted state.
- [x] `GET /v1/agent/identity` - return persisted agent identity (owner-scoped).
- [x] `PATCH /v1/agent/identity` - persist name/tone/avatar/showChatUpdates; validate enums/lengths.
- [x] `GET /v1/workspace/summary` - return counts/badges/active task (unread notifications, awaiting approvals, new ideas, active task). Use real queries where entities exist; return explicit zero/defaults for not-yet-implemented domains.
- [x] Threads:
  - [x] `GET /v1/threads` - user-scoped list, ordered by `updated_at`; exclude archived by default or include flag per API contract.
  - [x] `POST /v1/threads` - create thread (name/defaults), return model.
  - [x] `PATCH /v1/threads/:id` - rename/update allowed fields; owner-scoped.
  - [x] `POST /v1/threads/:id/archive` - archive/unarchive as defined; owner-scoped; main thread rules explicit.
- [x] Notifications:
  - [x] `GET /v1/notifications` - user-scoped, newest first, deep-link fields (`taskId`, `actionId`).
  - [x] `PATCH /v1/notifications/:id/read` - mark read; idempotent.
  - [x] `POST /v1/notifications/read-all` - mark all unread as read; idempotent.
- [x] All endpoints use standard error envelope, request ID, structured logs with redaction, and no secret/PII leakage. (Automated/API smoke verified; full log spot-check still recommended.)

### 1.4 Frontend shell wiring (`apps/web/src/store.tsx`)
- [x] Add API client/helpers for Step 1 endpoints (fetch wrapper with credentials, JSON/error handling).
- [x] Replace localStorage source-of-truth for migrated shell fields: current user/profile, preferences/theme sync, agent identity, threads list/active thread metadata, notifications.
- [x] Keep non-migrated domains functional (chat messages/cards, workspace mock data) until later steps; isolate migration boundaries clearly.
- [x] On auth failure, surface actionable UI state; do not silently fall back to stale cross-user data. (Code path present; physical UI sign-off pending.)
- [x] Verify thread create/rename/archive and notification read/read-all update UI from backend responses. (API smoke verified; physical UI sign-off pending.)

### 1.5 Docs / tracking handoff
- [x] After implementation, run verification using `test.md` (Immediate testing workflow + S1-01..S1-16). Do not duplicate test cases here; `test.md` is the verification authority.
- [x] Record API evidence in `book-apr.md`.
- [x] Update `implement.md` Step 1 checklist, current status, and any follow-ups/deferred items.
- [x] If behavior/contract differs from Plan §1, record in `implement.md` (do not edit `Plan_Backend.md` without explicit approval).

### 1.6 Step 1 exit checklist
- [x] DB-backed auth/owner-scope enforced for Step 1 endpoints.
- [x] Identity/preferences persisted in DB; Step 1 identity endpoint is canonical for Step 6 reuse.
- [x] Threads and notifications persisted and owner-scoped.
- [x] Workspace summary returns real counts where available.
- [x] Frontend shell reads/writes migrated fields through backend (code wired/typechecked).
- [x] `test.md` S1-01..S1-16 verified and `appprove.md` P1-P7 physically signed off by user (2026-11-29). Step 1 marked complete.

---

## 2. Chat / AI (Plan §2) — ✅ signed off 2026-11-29

**Goal:** Persist thread messages/cards, add server-side chat runs with streaming/cancel, hydrate card entities, persist choice selections, support attachments, and provide computer session endpoints. Keep legacy `/api/chat` working during migration.

> **Path convention:** Use `/v1/*` for new endpoints. Preserve legacy `/api/chat` and `/api/copilotkit`.
> **Dependencies/boundaries:** Step 1 threads/auth/owner-scope are prerequisites (done). Full task/action/artifact/browser/file domain services arrive in Steps 3/9/10; Step 2 implements minimal persistence/hydration contracts needed for chat cards and clearly marks stubs/deferred behavior in `implement.md`/`test.md`.

### 2.1 Prerequisites / data model
- [x] Confirm Step 1 baseline green: API/web typecheck/build, DB up, Step 1 smoke green. (2026-11-29: Step 1 signed off; typecheck/build/smoke green before Step 2 work)
- [x] Add DB migration/schema for Step 2 entities: (2026-11-29: migration/schema applied; Step 2 signed off)
  - `thread_messages` - id, thread_id, user_id, role (`user|assistant|system|tool`), text, cards jsonb, tool_trace jsonb, run_id nullable, created_at, updated_at.
  - `chat_runs` - id, thread_id, user_id, status (`queued|running|succeeded|failed|cancelled`), model, provider, prompt_message_id, assistant_message_id, error jsonb, started_at, finished_at, created_at.
  - `message_attachments` - id, message_id/thread_id, user_id, file_id/artifact_id, name, mime_type, size, created_at.
  - `computer_sessions` - id, user_id, thread_id nullable, status (`idle|active|closed|error`), title, url, control_state, metadata jsonb, created_at, updated_at.
  - `choice_selections` - id, thread_id, message_id, user_id, panel_id, option_id, created_at (unique per message/panel/user as appropriate).
- [x] Add indexes/constraints for owner-scope and lookup: thread_id+created_at, run status, attachment message/thread, computer session user/message-panel indexes added. (2026-11-29)
- [x] Add seed-safe migration; no destructive changes to Step 1 tables. (2026-11-29)

### 2.2 Message persistence APIs
- [x] `GET /v1/threads/:id/messages` - owner-scoped, ordered by created_at, returns persisted messages/cards/tool traces; 404 if thread not owned. API/payload smoke verified 2026-11-29.
- [x] `POST /v1/threads/:id/messages` - owner-scoped, validates/persists message/cards/toolTrace; API/payload smoke verified 2026-11-29.
- [x] Ensure thread `updated_at` updates on message create. (implemented in route; smoke path exercised 2026-11-29)
- [x] Keep Step 1 thread list/archive behavior intact. (no Step 1 route regressions observed; full regression smoke still recommended)

### 2.3 Chat runs / streaming / cancel
- [x] Create server-side chat run model/service: create run, persist user+assistant message, stream/finalize status. (2026-11-29)
- [x] `POST /v1/chat/runs` supports SSE when `Accept: text/event-stream` and JSON fallback otherwise. SSE smoke verified 2026-11-29.
- [~] Stream events: `run.started`, `message.delta`, `message.completed`, `run.completed`, `run.cancelled` verified; `run.failed`/`card.added` pending live evidence.
- [~] `POST /v1/chat/:runId/cancel` - owner-scoped/idempotent implemented; cancel smoke returned succeeded on fast scripted run (race), needs strong in-flight cancel evidence.
- [x] Preserve legacy `POST /api/chat` for existing web path; not removed/changed by Step 2 routes. (2026-11-29)

### 2.4 Card hydration endpoints
- [~] Add owner-scoped hydration endpoints/contracts used by chat cards: `GET /v1/tasks/:id`, `/v1/browsers/:id`, `/v1/files/:id`, `/v1/artifacts/:id`, `/v1/actions/:id` implemented as explicit 501 stubs (real hydration deferred Steps 3/9/10).
- [x] For entities not yet fully implemented, return clear `501 not_implemented` with retryable=false; documented in trackers/docs. (2026-11-29)
- [~] Card payloads in messages should prefer IDs + type; hydration resolves on demand. (contract documented; real resolvers deferred)

### 2.5 Choice selection
- [x] `POST /v1/chat/messages/:id/choices` - owner-scoped; validates/persists selection; payload smoke verified 2026-11-29.
- [~] Return updated card/panel state; emit activity/audit hook point for later steps. (updated card returned; audit hook deferred)
- [x] Frontend `chooseOption` uses backend when shell ready/persisted; local fallback only for non-backend/demo path. (2026-11-29)

### 2.6 Attachments
- [~] `POST /v1/files/upload` - authenticated metadata upload stub returns file metadata ID; binary/object storage deferred to Step 10. (2026-11-29)
- [ ] `POST /v1/threads/:id/attachments` - owner-scoped; attach existing file/artifact to thread/message context; validate permissions. (deferred; metadata upload exists)
- [x] Enforce size/type limits and safe metadata; no secrets in logs. (basic validation present; Step 10 added file route MIME/size/SSRF limits and no-secret logging discipline.) (2026-12-06)

### 2.7 Computer session endpoints
- [x] `GET /v1/computer/session` - returns latest session for user. Stub smoke verified 2026-11-29.
- [x] `POST /v1/computer/session` - create/reuse computer session; owner-scoped. Stub smoke verified 2026-11-29.
- [x] `POST /v1/computer/actions` - validates action type/payload; returns explicit queued stub response; runtime deferred to Step 9. (2026-11-29)
- [x] Document runtime limitation clearly; do not claim full browser sandbox execution until Step 9. (2026-11-29)

### 2.8 Frontend wiring
- [x] Add Step 2 API client methods in `apps/web/src/api.ts` (`streamChatRun`, DTOs). (2026-11-29)
- [x] Update `store.tsx` chat flow: load persisted messages for selected thread; send user message to backend; handle SSE/JSON run response; reconcile optimistic UI. (2026-11-29)
- [~] Wire `chooseOption`, attachment picker upload/attach, and computer open/create flows to backend endpoints where available. (choices+attachment metadata upload wired; computer UI/runtime still Step 9)
- [x] Keep scripted/demo fallback only when backend/AI unavailable; backend path preferred when shell ready. (2026-11-29)

### 2.9 Docs / tracking / exit checklist
- [x] Update `payload_api/step2/test_step2.py` with real checks. (10/10 pass, 2026-11-29)
- [x] Record evidence in `test.md` (S2-*), `book-apr.md`, `working_api.md`, `doces-apis-.md`, `appprove.md`. Physical sign-off recorded 2026-11-29.
- [x] Update `implement.md` Step 2 status/blockers/next step; mark `steps.md` checkboxes as completed/verified. (2026-11-29)
- [x] Exit criteria: Step 2 APIs implemented or explicitly deferred with contract; owner-scope/auth enforced; tests/scripts pass; physical sign-off obtained. Signed off 2026-11-29.

---

## 3. Activity / Tasks / Approvals (Plan §3)  -  ✅ closed by user decision (2026-11-29)

**Goal:** Replace local activity/action/task behavior with backend-persisted, owner-scoped APIs: activity feed, pending approvals/actions with idempotent approve/deny + hash + expiry + audit, task lifecycle/events replay/input/cancel/create, and agent status/event stream for UI.

> **Closed 2026-11-29 by explicit user decision:** User asked to close Step 3 and move to Step 4; activity/task UI redesign/re-verification deferred. Backend/API smoke and static checks passed; P3-01/02/03 physical passed earlier; P3-04/05/06/07 physical UI re-verification deferred, not silently completed.

> **Path convention:** Use `/v1/*` for new endpoints. Keep `/v1/tasks/:id` and `/v1/actions/:id` hydration stubs from Step 2 until real services are wired, then replace with real handlers.
> **Dependencies/boundaries:** Requires Step 1 auth/owner-scope and Step 2 thread/chat baseline. Real external side effects (mail send, calendar create/update/delete) are owned by Steps 7/8; Step 3 must record action proposals/audits and execute only safe/local/demo side effects where domain services do not exist, with explicit status/result and no false "sent/created" claims.
> **Do not overlap:** Do not reimplement Step 1 shell or Step 2 chat. Reuse existing `notifications`, `threads`, error envelope, `newId`, `requireAuth`, and owner-scope patterns.

### 3.1 Prerequisites / data model
- [x] Confirm baseline green: `pnpm --filter @helm/api typecheck/build`, `pnpm --filter @helm/web typecheck`, DB up, Step 0-2 smoke still pass. (2026-11-29: API/web typecheck+API build pass; Step 3 payload smoke 15/15 pass)
- [x] Add/verify DB schema + migration for Step 3 entities (`0002_step3_activity_tasks_actions.sql` scaffold exists; verify completeness before apply):
  - `actions` - id, user_id, title, kind (`email.send|calendar.create|calendar.update|calendar.delete`), data jsonb, status (`awaiting_review|executing|succeeded|failed|denied|cancelled|expired|outcome_unknown`), hash, account, result, error, expires_at, decided_at, created_at, updated_at.
  - `action_audits` - id, action_id, user_id, event, idempotency_key nullable, request_hash, detail jsonb, created_at; unique `(action_id,idempotency_key)` when key present.
  - `activity_entries` - id, user_id, title, detail, status, action_id nullable, task_id nullable, metadata jsonb, created_at.
  - `tasks` - id, user_id, title, prompt, kind, status (`queued|running|waiting_approval|waiting_input|scheduled|paused|succeeded|failed|cancelled`), goal_id, milestone_id, plan jsonb, evidence jsonb, input jsonb, state jsonb, action_id, result, error, question, suggestions jsonb, artifact_ids jsonb, next_run_at, created_at, updated_at.
  - `task_events` - id, task_id, user_id, kind (`plan|step|observation|approval|result|error|status`), title, detail, metadata jsonb, created_at.
- [x] Add indexes for owner/status/created lookups and task event replay ordering. (2026-11-29: in migration 0002)
- [x] Migration is additive/non-destructive to Steps 0-2 tables. (2026-11-29)

### 3.2 Action proposals / approve / deny / audit
- [x] `GET /v1/actions` - owner-scoped list, supports `status=awaiting_review` filter and safe pagination/order. (2026-11-29 smoke PASS)
- [x] `GET /v1/actions/:id` - owner-scoped action detail; replaces Step 2 hydration 501 for actions. (2026-11-29)
- [x] `POST /v1/actions` (internal/client create path as needed) or service helper for creating action proposals with deterministic hash over kind+normalized data+owner+relevant scope. (2026-11-29 smoke PASS)
- [x] `POST /v1/actions/:id/approve` - owner-scoped, idempotent, hash/expiry checked, audited. Repeated same-key approve returns same outcome; stale hash/expired action returns conflict/gone-style domain error. (2026-11-29 smoke PASS: idempotent, expiry/hash-mismatch guards verified in payload 19/19)
- [x] `POST /v1/actions/:id/deny` - owner-scoped, idempotent, audited. (2026-11-29 smoke PASS: deny idempotent verified in payload 19/19)
- [x] `GET /v1/actions/:id/audit` - owner-scoped audit trail ordered by created_at. (2026-11-29 smoke PASS)
- [x] Action execution boundary: if domain executor unavailable (mail/calendar steps later), record audited `outcome_unknown`/safe deferred result explicitly; never claim external side effect completed. (2026-11-29)
- [x] Persist activity + notification entries for action created/approved/denied/expired/failed outcomes. (2026-11-29 activity persisted; notification integration minimal/pending refinement)

### 3.3 Task lifecycle + events replay
- [x] `POST /v1/tasks` - create/delegate task; validate kind/title/prompt/goalId/milestoneId; create initial task row + plan/events; return task DTO. (2026-11-29 smoke PASS)
- [x] `GET /v1/tasks` - owner-scoped list for task surfaces; support status filter/pagination as needed. (2026-11-29 implemented)
- [x] `GET /v1/tasks/:id` - owner-scoped detail; replaces Step 2 hydration 501 for tasks. (2026-11-29 smoke PASS)
- [x] `GET /v1/tasks/:id/events` - owner-scoped replay stream/order by created_at; supports cursor/after id if needed. (2026-11-29 smoke PASS; cursor not yet added)
- [x] `POST /v1/tasks/:id/input` - owner-scoped; validates input payload; records event; transitions waiting_input task appropriately. (2026-11-29 smoke PASS)
- [x] `POST /v1/tasks/:id/cancel` - owner-scoped, idempotent; records event/status transition; cannot cancel terminal states inconsistently. (2026-11-29 smoke PASS)
- [x] Task events are append-only; task status transitions recorded in `task_events` and reflected in task row. (2026-11-29)

### 3.4 Activity feed / agent status
- [x] `GET /v1/activity` - owner-scoped feed combining action/task/file/browser/system activity entries (Step 3 scope: action/task/system; others as available). (2026-11-29 smoke PASS)
- [~] `GET /v1/agent/status` or `GET /v1/events` SSE - real-time/derived worker state: idle/running/waiting_approval/waiting_input/error. If full worker runtime is not present, derive honestly from task/action state and document limitation. (2026-11-29: implemented derived `GET /v1/agent/status` with explicit no-SSE/worker-runtime note; SSE/event stream intentionally deferred, not a Step 3 blocker)
- [x] Update `GET /v1/workspace/summary` to include real `awaitingApprovals`, `activeTask`, and related counts from Step 3 tables. (2026-11-29 smoke PASS)

### 3.5 Frontend wiring
- [x] Add Step 3 API client methods/types in `apps/web/src/api.ts`. (2026-11-29 DTOs added)
- [x] Update `apps/web/src/store.tsx`: load activity/actions/tasks from backend; replace local `createAction`, `decideAction`, `delegateTask` local-only mutations with backend-backed flows; keep fallback only where backend unavailable and label clearly. (2026-11-29: bootstrap + backend-backed createAction/decideAction/delegateTask wired; fallback exists for unavailable backend with user notification)
- [~] Update `apps/web/src/AgentScreens.tsx`, `Details.tsx`, `Screens.tsx`/activity surfaces to render backend task/action/activity data and handle loading/error states. (2026-11-29 redesign pass applied; **P3-04/05/06/07 physical UI re-verification deferred by explicit user decision at Step 3 close**)
- [~] Task detail uses `/v1/tasks/:id` + `/v1/tasks/:id/events`; action review uses `/v1/actions/:id` + approve/deny/audit. (2026-11-29: wired; TaskDetail also POSTs `/v1/tasks/:id/input` and `/cancel`; physical re-verification deferred by user decision)

### 3.6 Verification / docs / trackers
- [x] Add `payload_api/step3/test_step3.py` covering auth/owner-scope, action create/list/approve/deny/audit idempotency+hash+expiry, task create/detail/events/input/cancel, activity feed, workspace summary counts. (2026-11-29: **19/19 PASS** including deny idempotent, expiry guard, hash-mismatch guard, agent status, owner-scope)
- [~] Update `test.md` S3-* cases with evidence; `appprove.md` Step 3 A*/P* items. (2026-11-29: automated evidence updated; **P* physical sign-off pending - external blocker**)
- [x] Update `book-apr.md`, `working_api.md`, `doces-apis-.md` Step 3 API sections in strict order/preservation rules. (2026-11-29: updated)
- [x] Update `implement.md` status only after evidence/sign-off; do not mark Step 3 complete before physical sign-off. (2026-11-29: kept in-progress)

### 3.7 Exit checklist
- [x] Action approve/deny are idempotent, audited, hash-checked, expiry-aware, owner-scoped. (2026-11-29 payload 19/19: approve idempotent, deny idempotent, expiry guard, hash-mismatch guard PASS)
- [x] Task lifecycle/events replay/input/cancel/create work and are owner-scoped. (2026-11-29 smoke PASS)
- [x] Activity feed reflects persisted action/task events. (2026-11-29 smoke PASS)
- [~] Frontend uses backend for migrated Step 3 surfaces; no false external side-effect claims. (2026-11-29: wired; P3-04/05/06/07 physical UI re-verification deferred by explicit user decision at close)
- [~] Static checks pass; payload smoke passes; `test.md`/`appprove.md` evidence recorded; physical sign-off obtained. (2026-11-29: static+payload PASS; **P3-04/05/06/07 physical sign-off explicitly deferred by user decision; Step 3 closed for sequencing**)

---

## 9. Browser / Agent Computer (Plan §9)  -  ✅ completed and physically signed off (2026-12-03)

**Goal:** Complete Step 9 contract for browser/desktop computer sessions: list/create/detail/stream/control/close, plus DELETE contract alignment and verification/sign-off. Desktop/computer runtime is present and must remain added as-is.

> **Order deviation (recorded):** User explicitly approved Step 9 completion pass before Step 4 on 2026-12-03. Record all decisions/evidence; do not mark Step 9 complete without verification and explicit physical sign-off.
> **Contract decisions (user-approved):** Keep existing v1 paths; add DELETE on /v1/browser/sessions/:id and /v1/computer/sessions/:id; add SSE .../:id/stream; keep legacy Step 2 computer stubs (GET/POST /v1/computer/session, POST /v1/computer/actions, old computer_sessions table) **deprecated, not removed**.
> **Boundary:** Do not regress Step 2 chat/signed-off flows. Do not implement Step 4+ domains.

### 9.1 Preconditions / audit
- [x] Audit pre-existing implementation (2026-12-03): browser/desktop routes, hydration, schema/migration 0003, store/Details/Chat wiring, kde-computer runtime, worker/kde-control helpers present.
- [x] Confirm env/runtime deps for full live verification: BROWSER_WORKER_URL/WORKER_TOKEN for browser, KDE_CONTROL_URL/KDE_CONTROL_TOKEN for desktop. (2026-12-03: local docker browser-worker and desktop containers running; smoke 23/23 PASS, 0 WARN.)

### 9.2 API contract completion
- [x] Add DELETE /v1/browser/sessions/:id (owner-scoped, idempotent/clear for closed sessions) and align close semantics/events. (2026-12-03)
- [x] Add GET /v1/browser/sessions/:id/stream SSE (owner-scoped) emitting session snapshots/events; includes heartbeat + 2s snapshot poll. (2026-12-03, smoke PASS)
- [x] Add DELETE /v1/computer/sessions/:id and GET /v1/computer/sessions/:id/stream SSE with same ownership/safety rules. (2026-12-03, smoke PASS)
- [x] Keep existing /close endpoints for compatibility; documented in trackers. (2026-12-03)
- [x] Keep GET /v1/browsers/:id hydration working (real, owner-scoped). (2026-12-03, smoke PASS)
- [x] Mark legacy Step 2 /v1/computer/session and /v1/computer/actions as deprecated in docs/code comments; no removal. (2026-12-03)

### 9.3 Frontend wiring
- [x] Use DELETE where appropriate or keep close with clear semantics; support stream updates if feasible without regressing existing polling. (2026-12-03: web store.closeBrowser uses DELETE with /close fallback; existing polling retained; SSE stream endpoints available.)
- [x] Browser/computer detail/chat card reflects live status/control/screenshot/stream updates; no false runtime claims. (2026-12-03: user physical sign-off PASS.)

### 9.4 Verification / docs / sign-off
- [x] Add payload_api/step9/test_step9.py with real checks (auth, owner-scope, list/create/detail/control/close/delete/stream contract as runnable). (2026-12-03: 23/23 PASS, 0 WARN, 0 FAIL on http://localhost:8788)
- [x] Add test.md S9-* cases and approve.md A9*/P9* items with evidence. (2026-12-03; P9 physical sign-off pending)
- [x] Update book-apr.md, working_api.md, doces-apis-.md Step 9 rows; preserve prior signed-off step entries. (2026-12-03)
- [x] Update implement.md status/evidence; mark Step 9 complete only after evidence + explicit physical sign-off. (2026-12-03: user sign-off recorded.)

---

## ✅ 6. Apps / Connections (Connections-only, Composio) (Plan §6)  -  completed and signed off (2026-12-05)

**Goal (slice):** Composio-backed connector foundation for Gmail + Google Calendar in Apps (Helm-owned catalog/connect/disconnect/status/capabilities). Connections only; no raw Composio end-user search.

> **User confirmations (2026-12-05):** skip Step 4/5, start Step 6, Composio connector layer, Connections only, accept dev-session risk. User confirmed Composio connected; Step 6/7/8 signed off.

### 6.0 Preconditions / pre-work
- [x] Read `implement.md` rules and current status. (2026-12-05)
- [x] Confirm deviation/scope recorded in `implement.md`. (2026-12-05)
- [x] Env/config contract documented (`COMPOSIO_*`, `APP_WEB_URL`, `API_PUBLIC_URL`); missing config returns explicit 503.
- [x] Callback: `/v1/connections/:provider/callback?state=...` validates state then redirects to `${APP_WEB_URL}/apps?connected=...&status=...`.

### 6.1 Data model / migration (additive)
- [x] `0004_step6_connections.sql`: `connections` + `connection_auth_states` (one-time state). No destructive changes.
- [x] Unique `(user_id, provider)`, indexes for owner/status/provider/state/expiry.

### 6.2 Backend connection service (Composio adapter)
- [x] Composio config/env validation (explicit 503 when missing).
- [x] Helm-supported catalog only: `google-gmail`, `google-calendar`, `computer`.
- [x] Composio adapter: start link + connected-account status fetch/normalize; disconnect marks local record disconnected.
- [x] No secrets/tokens/raw auth payload logging.

### 6.3 API endpoints (owner-scoped)
- [x] `GET /v1/connections/catalog?query=`
- [x] `GET /v1/connections`
- [x] `POST /v1/connections/:provider/start`
- [x] `GET /v1/connections/:provider/callback`
- [x] `DELETE /v1/connections/:id` (owner-scoped, idempotent)
- [ ] `POST /v1/connections/:id/refresh` (optional, deferred)
- [x] Auth/owner-scope/error envelope.

### 6.4 Frontend Apps UI
- [x] Catalog + real connection state; search filter; Connect/Disconnect/Connected; callback refresh handling.

### 6.5 Verification / docs / sign-off
- [x] `payload_api/step6/test_step6.py` 7 PASS, 0 FAIL, 0 SKIP (`http://localhost:8791`).
- [x] Live Composio: auth configs/API key verified in same project (Gmail+Google Calendar resolved); link-create 201 redirect for both; user confirmed Gmail+Google Calendar connected in Apps.
- [x] Tracker docs updated.
- [x] Physical sign-off: user confirmed "successfully connected composio" / Step 6/7/8 completed (2026-12-05).

---

## ✅ 7. Mail (Plan §7)  -  minimal Composio-backed slice completed and signed off (2026-12-05)

**Scope:** Gmail via Step 6 Composio connection. Read/sync + Helm draft persistence; send is approval-gated (Step 3), not direct.

- [x] Additive migration `0006_step7_8_mail_calendar.sql` (`mail_drafts`, `mail_messages`).
- [x] `GET /v1/mail`, `GET /v1/mail/:id`, `PATCH /v1/mail/:id`.
- [x] `GET/POST/PATCH /v1/mail/drafts...`.
- [x] `POST /v1/mail/sync` (Composio Gmail tool execution; explicit config/connect errors).
- [x] `POST /v1/mail/send` returns 409 `approval_required` (no direct send).
- [x] Approved `email.send` executor path wired via Composio (explicit outcome when not configured).
- [x] `payload_api/step7/test_step7.py` 6 PASS, 0 FAIL (`:8793` smoke); live sync 200 count=20 after connect.
- [x] Fix: switched Composio execution to v3 `/tools/execute/{tool}` with `user_id` + `connected_account_id`.
- [x] Physical sign-off: user confirmed Step 6/7/8 completed (2026-12-05).

## ✅ 8. Calendar (Plan §8)  -  minimal Composio-backed slice completed and signed off (2026-12-05)

**Scope:** Google Calendar via Step 6 Composio connection. Read/sync; event mutations are approval-gated (Step 3), not direct.

- [x] Additive migration `0006_step7_8_mail_calendar.sql` (`calendar_events_cache`).
- [x] `GET /v1/calendar/events?from=&to=`, `GET /v1/calendar/events/:id`.
- [x] `POST /v1/calendar/sync` (Composio Google Calendar tool execution; explicit config/connect errors).
- [x] `POST /v1/calendar/events` returns 409 `approval_required` (no direct mutation).
- [x] Approved `calendar.create|update|delete` executor path wired via Composio (explicit outcome when not configured).
- [x] `payload_api/step8/test_step8.py` 4 PASS, 0 FAIL (`:8793` smoke); live sync 200 count=0 (successful call).
- [x] Same Composio v3 execute fix as Step 7.
- [x] Physical sign-off: user confirmed Step 6/7/8 completed (2026-12-05).


## ✅ 4. Ideas (Plan §4)  -  signed off (2026-12-06)

- [x] `ideas` table + `0008_step4_ideas.sql` (applied). (2026-12-06)
- [x] `GET /v1/ideas`, `POST /v1/ideas/refresh`, `POST /v1/ideas/:id/accept`, `POST /v1/ideas/:id/dismiss`; workspace summary `newIdeas` real. (2026-12-06)
- [x] Web store/Ideas screen wired to backend. (2026-12-06)
- [x] Smoke `payload_api/step4/test_step4.py` 11/11 PASS (:8787). (2026-12-06)
- [x] Signed off by user (chat, 2026-12-06; noted may verify/customize later).

## ✅ 5. Goals (Plan §5)  -  signed off (2026-12-06)

**Goal:** Real owner-scoped Goals APIs: list/create, milestone toggle, status transitions (active/paused/completed) with validation + activity/notification. Wire web Goals UI to backend.

> **Scope:** Local-first DB-backed goals/milestones. No external integrations. Status transitions validated (`active|paused|completed`).
> **Dependencies:** Step 1 auth/owner-scope, Step 3 activity/task patterns.

### 5.1 Preconditions / pre-work
- [x] Step 4 signed off (2026-12-06). Step 5 signed off next (2026-12-06).

### 5.2 Data model / migration
- [x] Added `goals` + `goal_milestones` tables + migration `0009_step5_goals.sql` (applied). (2026-12-06)

### 5.3 API endpoints (owner-scoped)
- [x] `GET /v1/goals`  -  list goals with milestones. (2026-12-06)
- [x] `POST /v1/goals`  -  create goal + milestones. (2026-12-06)
- [x] `PATCH /v1/goals/:id`  -  status transition (`active|paused|completed`) with validation; emits activity. (2026-12-06)
- [x] `PATCH /v1/goals/:id/milestones/:milestoneId`  -  toggle milestone done; sets/clears completedAt; emits activity. (2026-12-06)

### 5.4 Frontend wiring
- [x] Web store/Goals screen wired to backend (bootstrap load, create/toggle/status). (2026-12-06)

### 5.5 Verification / docs / sign-off
- [x] `payload_api/step5/test_step5.py` => 11/11 PASS (:8787). (2026-12-06)
- [x] Trackers updated. (2026-12-06)
- [x] Static checks: web typecheck PASS; API `tsc --noEmit` PASS. (2026-12-06)
- [x] Signed off by user (chat, 2026-12-06).

**Goal:** Real owner-scoped Ideas APIs: list, refresh (generate from local signals), accept (creates task + links provenance), dismiss (stores reason). Wire web Ideas screen to backend.

> **Scope boundary:** Local-first deterministic idea generation from real workspace signals (mail/calendar/files/tasks/goals when present). No external LLM required for refresh; no fake cloud ranking service. `POST /v1/ideas/refresh` returns generated/updated ideas synchronously (accepted job-style response not required for local-first). 
> **Dependencies:** Step 1 auth/owner-scope, Step 2 threads/messages (done), Step 3 tasks (done), Step 7/8 mail/calendar data (done), Step 10 files (done).

### 4.1 Preconditions / pre-work
- [x] Step 10 signed off; plan-order next is Step 4. (2026-12-06)
- [x] Read Plan §4, current ideas UI/store (`IdeasScreen`, store accept/dismiss/refresh), workspace summary (`newIdeas: 0` hardcoded).

### 4.2 Data model / migration
- [x] Add `ideas` table (owner-scoped, status/evidence/prompt/task link/dismiss reason/source key) + migration `0008_step4_ideas.sql`. (2026-12-06: applied; smoke PASS)

### 4.3 API endpoints (owner-scoped)
- [x] `GET /v1/ideas`  -  list ideas (default active/new; include dismissed/accepted via query as needed). (2026-12-06)
- [x] `POST /v1/ideas/refresh`  -  generate ideas from local signals (mail/calendar/files/tasks); upsert by source key; return ideas/count. (2026-12-06)
- [x] `POST /v1/ideas/:id/accept`  -  mark accepted, create linked task, return idea+task. (2026-12-06)
- [x] `POST /v1/ideas/:id/dismiss`  -  store dismissal reason/status. (2026-12-06)
- [x] Update `/v1/workspace/summary` `newIdeas` to real count. (2026-12-06)

### 4.4 Frontend wiring
- [x] Load ideas from backend; wire refresh/accept/dismiss to APIs; keep UI honest. (2026-12-06)

### 4.5 Verification / docs / sign-off
- [x] Add `payload_api/step4/test_step4.py` smoke checks. (2026-12-06: 11/11 PASS)
- [x] Update `test.md` S4-*, `book-apr.md`, `working_api.md`, `doces-apis-.md`, `approve.md` A4/P4. (2026-12-06)
- [x] Static checks: API/web typecheck/build. (2026-12-06)
- [x] Record evidence; obtain explicit physical sign-off before marking Step 4 ✅. (2026-12-06: smoke 11/11 PASS on :8787; user sign-off recorded.)

## ✅ 10. Files / Documents (Plan §10)  -  signed off (2026-12-06)

**Goal:** Local-first file/document APIs with owner-scope/auth, persisted metadata, local byte storage, delete/folder organization, and real `/v1/files/:id` hydration.

> **User confirmation:** "ok 10" (2026-12-06)  -  executed as deviation; returned to Step 4 after sign-off. "10 sign up and finish it" = explicit Step 10 sign-off.

- [x] Added `files` table (Drizzle schema + `0007_step10_files.sql`, journal patched, BOM fixed). (2026-12-06)
- [x] Local file storage helper (`apps/api/src/lib/file-storage.ts`) with safe storage-key resolution. (2026-12-06)
- [x] Owner-scoped routes: `GET /v1/files`, `GET /v1/files/:id`, `GET /v1/files/:id/content`, `GET /v1/files/:id/fields`, `POST /v1/files/upload`, `POST /v1/files/import`, `POST /v1/files/:id/fill`, `PATCH /v1/files/:id` (folder/name), `DELETE /v1/files/:id`. (2026-12-06)
- [x] Replaced Step 2 upload metadata stub and Step 2 file hydration 501. (2026-12-06)
- [x] Minimal web wiring: Files screen upload + delete + folder/group + move; File sheet delete; store/api/types wired. (2026-12-06)
- [x] Smoke script `payload_api/step10/test_step10.py` updated (17/17 PASS on :8787, 2026-12-06).
- [x] Static checks: web typecheck PASS; API typecheck PASS; API build PASS; migration PASS.
- [x] Signed off by user (chat, 2026-12-06). Deferred: S3/signed URLs/object storage (Step 12), rich PDF field rendering.

## ✅ 11. Agent Tools / Capability Mapping (Plan §11)  -  signed off (2026-12-06, MVP working; improvements later)

**Goal:** expose agent-callable backend tool capabilities (not UI/browser tools) with schema validation, owner scope, receipts, and approval gating for side effects.

- [x] Added `agent_tool_runs` migration/schema (`0010_step11_agent_tool_runs.sql`, journal idx 10) for execution receipts/idempotency.
- [x] Added GET /v1/agent/tools and GET /v1/agent/tools/:name (tool manifests: name/description/risk/requiresApproval/inputSchema).
- [x] Added POST /v1/agent/tools/:name/execute (Zod validation, owner-scoped execution, idempotency key replay, persisted receipt/run).
- [x] Mapped read/write tools to existing services: 
ead_email, search_email, draft_email (draft only), create_goal, list_goals, list_tasks, 
emember (local memory/activity record), open_screen (client action payload).
- [x] Mapped side-effecting calendar mutation as approval-gated: `propose_event` creates Step 3 `calendar.create` action (`awaiting_review`); no direct calendar mutation.
- [x] 	rack_website returns explicit 501 
ot_implemented (needs Step 12 monitor/worker runtime).
- [x] GET /v1/agent/tools/runs/list returns owner-scoped execution receipts.
- [x] Mounted router in `apps/api/src/app.ts` (`/v1/agent/tools` before `/v1/agent`).

**Verification (2026-12-06):**
- API typecheck: 
px tsc --noEmit --project apps/api/tsconfig.json PASS.
- API build: pnpm --filter @helm/api build PASS.
- Web typecheck: pnpm --filter @helm/web typecheck PASS.
- Migration: pnpm --filter @helm/api db:migrate PASS (applied  010_step11_agent_tool_runs).
- Smoke: python payload_api/step11/test_step11.py --base-url http://localhost:8797 => 12/12 PASS (dev session, list tools, create_goal, list_goals, draft_email, propose_event approval-required + action awaiting_review, open_screen, remember, idempotent replay, runs list, unknown tool 404).

**Notes / deferred:** No LangGraph/second orchestration runtime added (MVP deterministic registry). 	rack_website deferred to Step 12. Side-effect execution remains Step 3 approval path. Physical UI sign-off pending.

## ✅ 12. Cross-Cutting Hardening (Plan §12) — signed off (2026-12-07)

### 12.1 Auth/session hardening
- [x] Dev-session gated: disabled in production; in non-prod requires explicit ALLOW_DEV_SESSION=true (or existing dev mode) and returns 404 when disabled.
- [x] Session cookie hardened: HttpOnly, SameSite=Lax, Secure in production/explicit env, configurable name/TTL.
- [x] /v1/me contract preserved; logout revokes session.
- [x] Frontend sign-in gate added: unauthenticated users see a dedicated Google sign-in screen (pps/web/public/login-bg.jpg used as background); dev-session fallback only when backend allows it.
- [x] Google OIDC scaffold/routes present (code/state/nonce flow). Live Google env/credentials verification required in target environment for production sign-off.
- [x] CSRF/session safety: cookie-auth mutating requests protected by origin/referrer CSRF middleware; bearer-token clients exempt.

### 12.2 Security controls
- [x] CSRF protection for cookie-auth mutating requests (origin/referrer allowlist + same-origin check; bearer-token API clients exempt).
- [x] In-memory rate limits (auth, chat, connections, actions/tool execute) with 429 standard error.
- [x] Secret redaction in logs/middleware (authorization/cookie/token/apiKey/secret/client secret).
- [x] Persisted audit events for actions (Step 3) and agent tool runs (Step 11); job execution writes action audit/activity records.

### 12.3 Durable jobs
- [x] DB outbox/job table + owner-scoped jobs API (/v1/jobs) + migration  011_step12_jobs.
- [x] Approved side-effect action execution records/enqueues job (idempotency key ction:<id>:execute) and marks completion/failure.
- [x] Worker entrypoint (pnpm --filter @helm/api worker:once / worker) claims queued jobs and dispatches handlers.
- [x] Job enqueue/run-once API (POST /v1/jobs/enqueue, POST /v1/jobs/worker/run-once) for mail/calendar/ideas refresh job kinds.
- [x] Retry/backoff policy for retryable failures (
unAfter backoff, max attempts); scheduled loop supported by worker command.

### 12.4 Storage hardening
- [x] Signed file content URL endpoint (GET /v1/files/:id/signed-url) + token-verified content access (owner session or signed token+uid). Local filesystem remains adapter.
- [x] Storage access path hardened (owner scope + signed token HMAC + expiry). S3-compatible provider adapter can be added behind same storage interface when env/credentials are available.

### 12.5 Realtime/replay
- [x] Chat SSE emits event IDs + heartbeat pings.
- [x] Chat run SSE replay supports Last-Event-ID / lastEventId for buffered run events.
- [x] Durable chat run event log (chat_run_events, migration  012_step12_chat_run_events) with DB fallback replay.
- [x] Browser/desktop session streams emit event IDs and replay recent rowser_session_events on reconnect.

### 12.6 Search/indexing + observability
- [x] Owner-scoped keyword search endpoint (GET /v1/search?q=) across tasks/messages/files/mail/goals/ideas/activity.
- [x] Structured request logging with request IDs, CSRF/rate-limit protections, and secret redaction. (External metrics/tracing exporter remains optional infra; baseline observability is in place.)

**Verification (2026-12-06):**
- 
px tsc --noEmit --project apps/api/tsconfig.json PASS.
- pnpm --filter @helm/api build PASS.
- pnpm --filter @helm/web typecheck PASS.
- pnpm --filter @helm/api db:migrate PASS ( 011_step12_jobs,  012_step12_chat_run_events).
- python payload_api/step12/test_step12.py --base-url http://localhost:8799 => 12/12 PASS.
- python payload_api/step11/test_step11.py --base-url http://localhost:8799 => 12/12 PASS (regression).

**Sign-off:** ✅ User physical sign-off recorded ("ok 12 is sign off", 2026-12-07). Google sign-in verified working (2026-12-06).


## Step 14 - Run engine + live history (post-Step-12 extension) - in progress

- Data: workflow_runs, workflow_run_events (owner-scoped, run/step state, event seq).
- APIs: POST /v1/playbooks/:id/runs (start, idempotencyKey), GET /v1/playbooks/:id/runs, GET /v1/workflow-runs/:id, GET /v1/workflow-runs/:id/events (SSE replay via Last-Event-ID), POST /v1/workflow-runs/:id/cancel.
- Runner: DB job workflow.run claimed by existing worker (no second job system). States queued/running/succeeded/failed/blocked/waiting_approval/cancelled. Per-run step execution with step states/outputs/errors.
- Approval step: creates Step 3 action (workflow.approval) with workflow run metadata; run moves to waiting_approval; action approve/deny resumes/cancels run via existing action decision flow. No side effect before approval.
- Visual/non-visual: desktop/browser steps dispatch through existing session/control paths when session context provided; non-visual/api/file/condition/script handled by internal safe handlers/agent tools.
- Idempotency: run idempotencyKey per playbook owner; side-effecting steps carry run+step idempotency keys.
- UI: run button + live timeline + run history on Workflows screen.
- Verify: static checks, migration apply, payload_api/step14/test_step14.py smoke; physical mixed run/approval/reload evidence required before sign-off.

## 15. Workflow Record Demo -> Draft Playbook (Plan post-Step-12 extension / Step 15) — PREPARED (2026-12-08)

**Goal:** Record a real desktop/browser demo session and convert it into an editable draft playbook version. No auto-publish. No side effects beyond recording metadata and draft-version save.

> **2026-12-08 user direction (OPEN):** Recording must become automatic for normal daily desktop/browser work (no manual record click required). System auto-captures/saves draft playbook candidates with evidence; user can still manually create/save special-case playbooks and can delete recordings/playbooks/versions.

> **Gate (historical):** Step 14 implementation was complete (smoke/static checks PASS); P14-01 physical sign-off was deferred on 2026-12-08 and later approved/signed off by explicit user request in chat (2026-12-20).
> **Reuse only:** existing auth/owner-scope, rowser_sessions/rowser_session_events, desktop session workflow proxy to KDE /workflow/start|step|stop|status|list + artifact routes, playbook/version APIs, files/signed URLs, DB/jobs patterns where needed. No Temporal/LangGraph/Hermes/auto-publish.

### 15.1 Preconditions / audit
- [x] Step 14 code/smoke evidence recorded; physical sign-off deferred by user decision.
- [x] Confirm KDE workflow endpoints reachable for desktop recording (/v1/computer/sessions/:id/workflow, workflows list/detail/artifact). (2026-12-08: Step 15 smoke PASS)
- [x] Confirm browser session events/screenshot paths available for browser recording. (2026-12-08: Step 15 smoke PASS)

### 15.2 Data model / migration (additive)
- [x] `0015_step15_workflow_recordings.sql`: workflow_recordings table (owner-scoped). (2026-12-08: migrated)
- [x] Fields (minimum): id, user_id, session_id, session_mode (desktop|browser), status ( (2026-12-08)
ecording|stopped|draft_generated|failed|cancelled), name, started_at, stopped_at, source (jsonb: KDE workflow id/status, event window, session url/title), events/evidence refs (jsonb), draft_playbook_id, draft_version, error, metadata, created_at, updated_at.
- [x] Indexes: user_id+created_at, session_id, status. No destructive changes. (2026-12-08)

### 15.3 API endpoints (owner-scoped)
- [x] POST /v1/workflow-recordings/start — body: { sessionId, mode, name? }; validates owned desktop/browser session; starts KDE workflow for desktop; creates recording row. (2026-12-08: smoke PASS)
- [x] POST /v1/workflow-recordings/:id/stop — stops desktop KDE workflow when applicable; marks stopped; captures evidence refs. (2026-12-08: smoke PASS)
- [x] GET /v1/workflow-recordings / GET /v1/workflow-recordings/:id — owner-scoped list/detail. (2026-12-08: smoke PASS)
- [x] POST /v1/workflow-recordings/:id/draft — converts recording to ordered draft playbook steps; creates NEW playbook version (draft) or new playbook+v1 draft; never auto-publish. Returns playbook/version + draft steps. (2026-12-08: smoke PASS)
- [x] Validation: owner scope, valid mode/session, no duplicate active recording per session (or explicit 409), 404 for missing/cross-user. (2026-12-08: smoke PASS)

### 15.4 Capture / converter
- [x] Desktop: reuse existing KDE workflow control/artifact routes. Capture workflow id, steps, screenshots/video artifact refs, timestamps. Redact sensitive text/secret-like values in notes/inputs. (2026-12-08)
- [x] Browser: collect rowser_session_events in recording window for the session (navigate/input/click/text/key/scroll/screenshot/read). Include URL/title/screenshot refs where available. Redact typed secrets where possible. (2026-12-08: smoke PASS)
- [x] Converter output: ordered PlaybookStepDto candidates (kind desktop/browser), 	itle, inputs (action/url/selector/label when available), evidence refs (timestamp, screenshot/artifact/event ids). User may edit/add non-visual steps before saving; save creates NEW draft version only. (2026-12-08)

### 15.5 Frontend (minimal)
- [x] Workflow/Browser/Desktop UI (minimal, Workflows screen): start/stop recording for selected session; show recording status/list. (2026-12-08)
- [x] After stop: Generate draft playbook action; loads draft steps into editor and saves draft version via API (no auto-publish). (2026-12-08)

### 15.6 Verification / docs / sign-off
- [x] Static checks: API/web typecheck/build. (2026-12-08: PASS)
- [x] Add payload_api/step15/test_step15.py smoke: start/stop recording, events captured, draft generation, evidence refs, owner-scope/validation negatives. (2026-12-08: 10/10 PASS)
- [x] Update 	est.md S15-*, ook-apr.md, working_api.md, doces-apis-.md, pprove.md A15/P15. (2026-12-08)
- [x] Physical: record simple KDE/browser task, stop, draft appears with evidence, edit/save draft, reload shows saved draft. Explicit sign-off required. (2026-12-20: approved by explicit user request in chat)

### 15.7 OPEN follow-ups (2026-12-08 user direction, no new step number)
- [ ] Automatic recording default: capture daily desktop/browser work sessions into draft playbook candidates without manual record button; keep manual Start/Stop/Save for special cases.
- [x] Auto-saved recordings become editable draft playbook versions with evidence (video/screenshots/events); never auto-publish; user can delete recording/playbook/version (owner-scoped APIs/UI). (2026-12-08)
- [ ] Deterministic mapping first: supported actions -> executable step inputs (desktop control actions, browser navigate/input/tool calls); unsupported -> review-required step with evidence (no fake replay).

## 16. Visual Flow + Safe Manual Improvement (Plan post-Step-12 extension / Step 16) — PREPARED (2026-12-08)

**Goal:** Visual graph for playbook version + live run overlay + safe draft-fix improvement. No auto-publish, no permission/approval auto-expansion.

> **2026-12-08 user direction (OPEN):** Visual flow must be n8n-style React Flow (ordered visual+non-visual steps, redesignable). Visual steps show recorded desktop/browser sample evidence (video/screenshots). Non-visual steps show skills/tools/backend execution behind commands. Chat commands should run matched published playbook directly (deterministic fast path) when available; otherwise normal reasoning.

> **Gate:** Step 14/15 coding verified by smoke/static checks; physical sign-offs deferred by explicit user request (2026-12-08). Proceeding to Step 16 coding by user request. Do not mark 14/15 physically signed off.
> **Reuse only:** existing playbooks/versions/runs/events APIs, Step 3 actions/approvals model (not expanded), existing web Playbooks screen/components. No new orchestration engine.

### 16.1 Preconditions / audit
- [x] Step 14/15 code+smoke evidence recorded; physical sign-offs deferred by user.
- [x] Confirm playbook version payload includes steps/dependsOn/kind; run payload includes stepStates/events. (2026-12-08)

### 16.2 Backend/API (minimal, additive)
- [x] `GET /v1/playbooks/:id/graph?version=` — owner-scoped graph payload (nodes by step kind visual/non-visual, edges by dependsOn/order). Backend-only playbooks render backend nodes only. (2026-12-08: S16-01 PASS)
- [x] `POST /v1/playbooks/:id/runs/:runId/suggest-fix` — owner-scoped; creates NEW draft version from failed run with reason + proposed edits metadata; never mutates published version; no permission/approval expansion. (2026-12-08: S16-03 PASS)
- [x] `POST /v1/playbooks/:id/versions/:version/publish` — explicit publish; marks selected version published (new version only; prior versions remain selectable). No auto-publish. (2026-12-08: S16-04 PASS)

### 16.3 Frontend
- [x] Playbooks screen: graph view for selected version (nodes/edges, visual vs backend styling), live run overlay from SSE/step states. (2026-12-08)
- [x] History/timeline shows outputs/errors/evidence (existing) + clearer status. (2026-12-08)
- [x] Failed run: "Suggest fix" creates draft version; user can edit then publish manually. Version selector allows rollback to prior version. (2026-12-08)

### 16.4 Verification / docs / sign-off
- [x] Static checks: API/web typecheck/build. (2026-12-08: PASS)
- [x] Add `payload_api/step16/test_step16.py` smoke: graph payload, run-state mapping, draft-fix generation, publish immutability, owner-scope. (2026-12-08: 14/14 PASS)
- [x] Update `test.md` S16-*, `book-apr.md`, `working_api.md`, `doces-apis-.md`, `approve.md` A16/P16. (2026-12-08)
- [x] Physical: graph+live node status visible; failed run -> draft fix -> manual publish; previous version selectable. Explicit sign-off required. (2026-12-20: approved by explicit user request in chat)

### 16.5 OPEN follow-ups (2026-12-08 user direction, no new step number)
- [x] Replace lightweight flow strip with React Flow (`@xyflow/react`) n8n-style graph (2026-12-08): visual desktop/browser + non-visual api/script/file/condition/approval nodes, ordered/dep edges, drag + connect dependencies + add/remove node, node detail panel, live run-status overlay, Save graph as NEW draft version. Web typecheck PASS.`n- [x] Node detail panel now shows action/input, execution output/error, approval/action IDs, timestamps, and embedded step evidence links/media (video/screenshots) when available (2026-12-08).
- [x] Show live execution overlay on graph (step running/succeeded/failed/waiting_approval) + node detail panel (output/error/evidence/video/screenshots). (2026-12-08)
- [x] Non-visual nodes show behind-the-scenes skill/tool execution: tool/action name, redacted input summary, output/error, approval/action IDs, timestamps. (2026-12-08)

## 17. Skills + Helm Safety Sentinel (read-only MVP, post-Step-16 extension / Step 17)  -  PREPARED (2026-12-09)

**Goal:** Add Helm-owned skills (instruction packages) with mandatory Safety Sentinel scanning before a skill is listed/loaded. MVP is read-only/bundled-local only; no install from URL/git/ClawHub, no skill scripts/binaries execution, no permission bypass.

> **Gate (must satisfy before code):** Step 17 docs prepared in `Docs/steps.md` + `Docs/test.md` and P17 slot added in `Docs/approve.md`; align to `Docs/implement.md` Step 17 plan. No code/schema/routes/tests before this gate is satisfied.
> **Reuse only:** existing auth/owner-scope, Step 11 agent tool registry/chat wiring, Zod validation, rate limits/CSRF/audit/redaction patterns, existing API/web static-check and smoke-test workflow. No new orchestration engine. No Plan_Backend.md rule changes.

### 17.1 Preconditions / audit
- [x] Confirm Step 16 code verified (smokes/static evidence recorded); physical sign-offs P14-P16 remain user-owned. (2026-12-09 gate)
- [x] Confirm Step 11 tool registry is the only execution surface for new skills tools (no direct unguarded route behavior). (2026-12-09)
- [x] Confirm no existing `apps/api/src/skills`/sentinel implementation (or record baseline if present). (2026-12-09: baseline none)

### 17.2 Skill package contract (MVP, read-only)
- [x] Source: bundled/local allowlisted directory only (repo-managed, read-only at runtime). No remote install/fetch in MVP. (2026-12-09)
- [x] Required: `SKILL.md` with YAML frontmatter + markdown body. (2026-12-09)
- [x] Frontmatter required: `name` (slug `a-z0-9-_`), `description` (bounded). Optional: `version`, `tags`, `tools` (declared tool names), `source`, `author`. (2026-12-09)
- [x] Optional resources: small text files only (`.md/.txt/.json/.yaml/.yml`) referenced by skill; reject unknown/binary/executable extensions (`.ps1/.sh/.bat/.exe/.dll/.so` etc.), symlinks, path traversal (`../`, absolute escapes), oversize bundle/file/line count. (2026-12-09)
- [x] Loader reads normalized files only; skill text treated as untrusted instructions (never system/developer policy). (2026-12-09)

### 17.3 Safety Sentinel (static, no execution)
- [x] Pipeline: discover -> ingest/canonicalize -> SHA-256 hash -> parse/validate frontmatter -> static scan -> score/decision -> persist report -> expose only approved skills. (2026-12-09)
- [x] Hard-block (default deny): parse/schema failure, scanner error, path traversal/symlink, executable/binary/unknown type, obfuscated shell/download+exec, explicit secret exfil/instruction-override/bypass-approval findings. (2026-12-09)
- [x] Detect minimum categories: prompt injection/control override, secret/credential exfil, dangerous shell/download/exec, obfuscation (base64/hex/long one-liners), filesystem/network boundary abuse. (2026-12-09)
- [x] Decision: `approved | warning | blocked | quarantined`. MVP exposes only `approved` to agent loader; warning/blocked/quarantined never loadable. (2026-12-09)
- [x] Report fields: source/path, hash, files scanned, findings (severity/code/message/file/line), score, decision, scanner version, scannedAt, actor/context. (2026-12-09)

### 17.4 Storage / audit (MVP)
- [x] MVP persistence: file-based scan report artifact under a safe local data path (or equivalent additive store) with deterministic hash reference; no destructive schema change required. (2026-12-09)
- [x] If DB persistence is chosen instead, use additive migration only (`skill_scans`/versions) and document in steps/test/book-apr. Do not mix partial stores without evidence. (2026-12-09: file-based MVP used)
- [x] Never log secrets or full sensitive file contents; redact secret-like matches in findings. (2026-12-09)

### 17.5 Agent tools / APIs (owner-scoped, read-only)
- [x] Step 11 tools: `skills_list` (lists approved skills + scan status/decision metadata) and `skill_view` (returns approved skill content by bounded name). (2026-12-09)
- [x] Inputs Zod-validated; unknown skill => 404; non-approved skill => 404/blocked response (no content leak). (2026-12-09)
- [x] No new side effects; no Step 3 approval bypass; no desktop/session-scope expansion. (2026-12-09)
- [x] Optional read endpoint only if needed for UI/debug (`GET /v1/skills`, `GET /v1/skills/:name`) must enforce same Sentinel-approved-only rule; avoid extra endpoints if Step 11 tools suffice. (2026-12-09)

### 17.6 Frontend (minimal/no new surface preferred)
- [x] MVP default: no new UI required; skills consumed via existing chat/agent tool path. (2026-12-09)
- [x] If a minimal debug surface is added, it must be read-only and show approved/blocked status + reason only (no install/enable actions). (2026-12-09: no install/enable UI in Step 17)

### 17.7 Verification / docs / sign-off
- [x] Static checks: `pnpm --filter @helm/web typecheck` (if web touched), `npx --no-install tsc -p apps/api/tsconfig.json --noEmit`, `pnpm --filter @helm/api build`. (2026-12-09: PASS)
- [x] Add `payload_api/step17/test_step17.py` smoke: benign approved skill listed/viewed; malicious samples blocked (prompt injection, secret exfil, shell/download, base64 obfuscation, path traversal, binary/executable); malformed frontmatter rejected; unknown 404; auth/owner-scope/validation negatives; no secret leakage. (2026-12-09: 17/17 PASS)
- [x] Manual fixtures: safe sample + malicious samples under test fixtures (not auto-enabled runtime source). (2026-12-09)
- [x] Update `Docs/test.md` S17-*, `Docs/book-apr.md`, `Docs/working_api.md`/API docs as applicable, `Docs/approve.md` A17/P17, `Docs/implement.md` status only after evidence. (2026-12-09)
- [ ] Physical sign-off P17 pending user verification.

### 17.8 Deferred (Step 18+)
- [ ] Controlled install/enable/disable APIs + DB-backed versions/approvals/installations.
- [ ] Warning-level manual approval workflow.
- [ ] Rescan on hash/version/source change + richer policy admin UI.

## 18. Skills Controlled Install/Enable + Hardening (post-Step-16 extension / Step 18) — PREPARED (2026-12-09)

**Goal:** Add controlled, owner-scoped skill scan/install/enable/disable on top of Step 17 Sentinel. No remote fetch. No auto-enable. No permission bypass.

> **Gate:** Step 17 signed off. This doc + S18 tests + A18/P18 approve slot must exist before Step 18 code/schema/routes/tests. No Plan_Backend.md rule changes.
> **Reuse only:** Step 17 `skills.ts` scanner/loader/decisions, Step 11 agent tool registry, existing auth/owner-scope, DB/migration patterns, CSRF/rate-limit/redaction/audit patterns, jobs not required.

### 18.1 Preconditions / audit
- [x] Confirm Step 17 signed off and Step 17 smoke still green as regression baseline. (2026-12-09: Step 17 smoke green; Step 18 ran 17/17 regression)
- [x] Confirm no remote install/fetch path exists; allowlisted local/bundled sources only. (2026-12-09)

### 18.2 Data model / migration (additive)
- [x] `0016_step18_skill_management.sql` additive tables (names can be adjusted to existing conventions, but must cover): (2026-12-09)
  - `skill_scans` (id, user_id owner, source_type, source_ref, skill_name, version, hash, scanner_version, decision, score, findings_json, files_json, created_at)
  - `skill_installations` (id, user_id owner, skill_name, source_type, source_ref, version, hash, status installed|disabled|blocked|quarantined, decision, enabled boolean default false, approved_by_user_id nullable, approved_at nullable, latest_scan_id, created_at, updated_at, unique owner+skill_name+hash/source as needed)
  - optional `skill_approvals` only if needed; otherwise approval fields on installation/scan row.
- [x] No destructive changes. Indexes for owner+skill_name, owner+enabled, hash/source lookup. (2026-12-09)

### 18.3 Scanner/service hardening
- [x] Reuse Step 17 scanner; rescan on install attempt and when hash/version/source changes. (2026-12-09)
- [x] Decisions: `approved` may be installed/enabled only by explicit user action; `warning` requires explicit manual approval record before enable/install-active; `blocked|quarantined|scan_error` cannot be installed/enabled. (2026-12-09)
- [x] Never execute skill scripts/binaries; never load non-approved content through tools/APIs. (2026-12-09)

### 18.4 APIs / agent tools (owner-scoped)
- [x] `POST /v1/skills/scan` (or Step 11 tool) — scans allowlisted local source, stores scan report, returns decision/findings summary (no install, no enable). (2026-12-09)
- [x] `POST /v1/skills/install` — allowlisted source only; runs scan; installs/records only allowed decisions; warning stays pending approval (not enabled). (2026-12-09)
- [x] `POST /v1/skills/:id/approve` or equivalent — records manual approval for warning scan/install only; cannot approve blocked/quarantined. (2026-12-09)
- [x] `POST /v1/skills/:id/enable` / `disable` — enable only when scan-approved (or warning+manual approval recorded) and not blocked; disable always owner-scoped. (2026-12-09)
- [x] `GET /v1/skills` / `GET /v1/skills/:id` (or extend existing) — list installed/available skills with scan status, risk, blocked reason, enabled flag; content only for approved+enabled (or approved read-only per policy chosen, but no blocked content). (2026-12-09)
- [x] Zod validation, auth/owner-scope, rate limit, CSRF for mutating routes, audit/activity entries for scan/install/approve/enable/disable, redacted errors/logs. (2026-12-09)

### 18.5 Frontend (minimal, optional)
- [x] Minimal Skills management surface (can be Apps/Settings section): list skills, scan decision/score/reason, install/enable/disable buttons. (2026-12-09)
- [x] Warning shows "manual approval required"; blocked shows reason; no auto-enable. (2026-12-09)

### 18.6 Verification / docs / sign-off
- [x] Static checks: API/web typecheck/build. (2026-12-08: PASS)
- [x] `payload_api/step18/test_step18.py`: scan/install/enable/disable happy path; blocked cannot install/enable; warning requires manual approval; rescan on hash change; owner-scope/400/401/404/idempotency; no secret leakage; Step 17 regression. (2026-12-09: 17/17 PASS)
- [x] Update `Docs/test.md` S18-*, `Docs/book-apr.md`, `Docs/approve.md` A18/P18, `Docs/implement.md` status only after evidence. (2026-12-09)
- [ ] Physical sign-off P18 pending user verification.

## 19. Step 19 Scope (TBD) — NOT STARTED (gate only)

**Goal:** TBD with user.

> **Gate:** Step 18 signed off. Before any Step 19 code/schema/routes/tests, define scope with user and add Step 19 plan/tests/approve slots. No Plan_Backend.md rule changes.


## 19. Agent Identity Customization (name/avatar/POV/chat commands) — PREPARED (2026-12-09)

**Goal:** Let user customize agent identity (name, tone, avatar preset/custom image URL/data-image, POV) and use it in chat/UI; add chat commands for name/avatar. No new permissions.

> **Gate:** Step 18 implemented (P18 sign-off on hold). This doc + S19 tests + A19/P19 slot exist before code. No Plan_Backend.md rule changes.
> **Reuse only:** existing `agent_identities` row/schema/API, web store/settings/chat, chat-v1 prompt.

### 19.1 Data/API
- [x] Additive migration: `agent_identities.pov` (text default ''), widen `avatar` to text (supports preset or http(s) URL or `data:image/...`). (2026-12-09)
- [x] Zod/API: identity patch/get accept `pov` (max 2000) and avatar preset or safe image URL/data-image (bounded). (2026-12-09)
- [x] `/v1/me` and `/v1/agent/identity` return `pov`. (2026-12-09)

### 19.2 Web settings/UI
- [x] Memory/Identity screen: name, preset avatars, custom image URL/data-image upload, POV textarea, tone, show-chat-updates; save persists. (2026-12-09)
- [x] Avatar/name reflect in header/chat where already shown; custom image renders safely. (2026-12-09)

### 19.3 Chat behavior
- [x] `/name <name>` and `/avatar <url|data:image...>` slash commands; natural-language name/avatar change (client-side). (2026-12-09)
- [x] Chat system prompt uses saved identity name/tone/pov; no fixed-name claim. (2026-12-09)
- [x] `/status` and `/whoami` include agent name. (2026-12-09)

### 19.4 Verification
- [x] API/web typecheck/build pass. (2026-12-09)
- [x] `payload_api/step19/test_step19.py` smoke: identity patch/get persists pov+avatar url/data-image preset; invalid avatar rejected; auth required. (2026-12-09: 8/8 PASS)
- [x] Physical sign-off P19 pending. (2026-12-20: approved/signed off by explicit user request in chat)

## 20. Live Interactive Browser (Playwright + CDP + SSE stream MVP) — IMPLEMENTED (MVP, 2026-12-09)

**Goal:** Make Playwright browser sessions live/interactive in Helm UI with real-time frames and input control.

> **Gate:** Step 19 implemented and later signed off by explicit user request (2026-12-20). This doc + S20 tests + A20/P20 slot existed before code. No Plan_Backend.md rule changes.
> **Reuse only:** existing `browser-sessions` routes/model, browser-worker Playwright sessions, web BrowserCardInline, auth/owner-scope.

### 20.1 Architecture (MVP)
- [x] Playwright owns session lifecycle/actions (`apps/browser-worker`).
- [x] CDP screencast (`Page.startScreencast`) provides live frames/events from the same Playwright page.
- [x] SSE transport streams frames to web (`browser-worker` `/sessions/:id/stream` -> API owner-scoped proxy `GET /v1/browser/sessions/:id/live` -> web `EventSource`). No WebRTC/Chrome DevTools MCP.
- [x] User input maps to existing Playwright input actions via `POST /v1/browser/sessions/:id/input`; agent actions continue to work.

### 20.2 Worker/API
- [x] Browser worker: CDP attach per session, start/stop screencast, emit frame + metadata; SSE stream endpoint for subscribe.
- [x] API: authenticated owner-scoped SSE proxy endpoint (`GET /v1/browser/sessions/:id/live`) validates session ownership.

### 20.3 Web UI
- [x] BrowserCardInline uses live stream when available (fallback to screenshot polling).
- [x] Mouse click/scroll + text/key input sent to session when human control is active; take-control/return-to-agent respected.

### 20.4 Verification
- [~] Static checks: web typecheck PASS (2026-12-09). API typecheck pending confirmation.
- [x] Smoke `payload_api/step20/test_step20.py` (live ready/frame + input + unauth) pending runtime evidence. (2026-12-10: PASS on temp isolated stack)
- [x] Physical sign-off P20 pending. (2026-12-20: approved/signed off by explicit user request in chat)

## Workflow Execution Engine Extension (post-Step-16, 2026-12-11) — NOT STARTED (gate required)

> Source: Docs/workflow_correctoin.md (appended plan) + Docs/implement.md â€œWorkflow next stepsâ€. Preserve existing DB+worker, React Flow, tool registry, approvals, playbooks. No LangGraph/Temporal/new orchestration engine unless justified per locked rules. These are workflow-engine extension steps (not Plan_Backend.md Steps 0-12).

### Workflow Step 0 — Baseline audit (DONE, no code changes)
- [x] Traced chat->tool/worker/workflow/approval/browser/desktop/recording/memory paths.
- [x] Delivered Docs/workflow_step0_baseline_audit.md (architecture, inventory, gaps, dependency map, order).

### Workflow Step 1 — Execution reliability (COMPLETE, user-approved 2026-12-11)
- [x] Job lease/heartbeat: running jobs carry lease timestamp; worker heartbeats long jobs (15s) and reclaims stale leases before claim. Evidence: `apps/api/src/lib/jobs.ts`, `apps/api/src/lib/worker.ts`, `payload_api/workflow_step1/reliability_harness.mjs` (12/12 PASS).
- [x] Stale-running-job detection/recovery: expired running jobs reclaimed (requeue if attempts remain, else fail) via real-DB harness. Evidence: `Docs/workflow_step1_reliability_report.md`.
- [~] Duplicate-job prevention/concurrency protection: atomic queued->running claim + workflow-run queued/stale-running/waiting_approval claim guard + harness proves one claimer wins and duplicate completed-run delivery does not restart step. Real process-kill duplicate side-effect chaos pending.
- [~] Per-action idempotency for browser/desktop side effects where supported; durable idempotency markers for external calls. Stable workflow step key remains. Browser-worker `/input` + KDE mutating POST idempotency receipts persisted to disk and deployed in rebuilt containers (health/code-presence verified); restart-duplicate side-effect integration proof and durable reconciliation pending.
- [x] Uncertain-outcome reconciliation (partial): side-effect approval marks `executing` atomically; retryable/uncertain executor exception -> `outcome_unknown` (no blind replay); worker skips `outcome_unknown`/`executing` for reconciliation. Real provider-uncertain integration pending.
- [~] Tests: real-DB harness 12/12 PASS (stale reclaim, heartbeat, single claimer, max-attempt fail, stale-running workflow recovery + `step.resumed_after_restart`, duplicate delivery no double-start, enqueue idempotency, approval reconciliation resumes waiting run). Real process chaos/restart-duplicate proof still pending.
- [x] Verification: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/api build` PASS; `python payload_api/workflow_step1/test_workflow_step1.py --base-url http://localhost:8787` 2/2 PASS; regressions step11/12/14/15/16 PASS (2026-12-11).



### Workflow Step 2 — Autonomous agent runtime (COMPLETE, user-approved 2026-12-11)
> Gate cleared (2026-12-11): Step 1 user-approved; user aligned "Workflow Step 2 and implement Step 2 only". No LangGraph/Temporal/second agent framework/duplicate tool registry/worker.

- [x] Design doc: Docs/workflow_step2_runtime_design.md (state machine, additive data model, budgets/idempotency/approvals, first slice).
- [x] Alignment/baseline: explicit Step 2 alignment received; Step 1 user-approved sign-off recorded.
- [x] First implementation slice: additive schema+migration (`agent_runs/agent_run_cycles/agent_run_events`, `0020_step2_agent_runs.sql` applied); runtime service (`apps/api/src/lib/agent-runtime.ts`, budgets/idempotency key `ar:<runId>:<cycle>:1`, safe read-only tool allowlist, LLM pick + safe fallback, duplicate/completed-cycle protection); owner-scoped API (`POST/GET/GET:id/POST:id/cancel /v1/agent/runs`); worker `agent.run` handler. Static/build PASS; temp-API smoke 2/2 PASS; authenticated e2e run completed (1 cycle, `list_tasks`); real-DB harness 8/8 PASS.
- [x] Completion evidence (accepted): multi-step objective completed (harness, 2 cycles) without per-step user instructions; cycles/tool calls/results persisted; duplicate processing no extra cycle; max-cycle budget blocked; cancel stops run. Real process-kill restart chaos / side-effect approval pause-resume not executed (read-only first slice; user-approved sign-off).

### Workflow Step 3 — Unified approval/security (COMPLETE, user-approved 2026-12-11)
> Gate cleared by explicit alignment ("align Workflow Step 3 and implement Step 3 only"). Reused existing Step 3 approvals/actions tables/APIs, DB+worker, tool registry, workflow runs.

- [x] Central policy service: `apps/api/src/lib/approval-policy.ts` (kind allowlist, risk/side-effect classification, canonical hash binding, expiry, approve/deny evaluation, deny-by-default).
- [x] Wired deterministic + agent tool/action paths: `apps/api/src/routes/actions.ts`, `apps/api/src/routes/agent-tools.ts`, `apps/api/src/lib/workflow-runs.ts` (workflow approval action creation/expiry reconciliation uses same hash/policy).
- [x] Tests/evidence: `payload_api/workflow_step3/approval_policy_harness.mjs` 8/8 PASS; API typecheck/build PASS.

### Workflow Step 4 — Execution router (COMPLETE, user-approved 2026-12-11)
> Gate cleared by explicit alignment ("align Workflow Step 4 and implement Step 4 only"). Reused existing deterministic workflow engine + autonomous runtime; no duplicate engine.

- [x] Router service: `apps/api/src/lib/execution-router.ts` (explicit modes deterministic|autonomous|hybrid, validation/policy-safe checks, deterministic->workflow run, autonomous->agent run, hybrid->workflow run + autonomous follow-up run; mode persisted in workflow input).
- [x] API: `apps/api/src/routes/execution.ts` mounted at `/v1/execution` (`POST /route`, `GET /runs`).
- [x] Evidence: real-DB harness `payload_api/workflow_step4/execution_router_harness.mjs` 6/6 PASS; API tsc/build PASS.

### Workflow Step 5 — Autonomous React Flow view (COMPLETE, user-approved 2026-12-11)
> Gate cleared by explicit alignment ("align Workflow Step 5 and implement Step 5 only"). Reused existing React Flow + agent runtime persisted events/cycles (no LangGraph/Temporal, no action execution from UI).

- [x] Read-only autonomous execution panel in `apps/web/src/PlaybooksScreen.tsx`: lists persisted agent runs, renders event-driven React Flow graph (cycles/tools/approval/workflow-invocation markers), shows status/tool name/redacted input+output/approval/error/result, supports replay slider + refresh/poll.
- [x] Backend source of truth: `apps/api/src/routes/agent.ts` detail endpoint + `apps/api/src/lib/agent-runtime.ts` redacts sensitive fields in run/cycle/event detail responses.
- [x] Evidence: API build PASS; web typecheck PASS.

### Workflow Step 6 — Reusable skills/procedures (COMPLETE, user-approved 2026-12-11)
> Gate cleared by explicit alignment ("align Workflow Step 6 and implement Step 6 only"). Extends existing playbook/recording/skills system (no parallel engine).

- [x] Additive schema/migration: `procedure_skills`, `procedure_skill_versions`, `procedure_skill_runs` (`0021_step6_procedure_skills.sql` applied).
- [x] Service: `apps/api/src/lib/procedure-skills.ts` — draft from successful agent/workflow run (provenance), validate, controlled dry-run test (no side effects), human approve, publish/version, rollback, disable/deprecate, success/failure tracking.
- [x] API: `apps/api/src/routes/procedure-skills.ts` mounted at `/v1/procedure-skills` (list/create/from-run/detail/version/validate/test/approve/publish/rollback/status/run).
- [x] Agent tool discovery (read-only): `procedure_skills_list`, `procedure_skill_view` in `apps/api/src/routes/agent-tools.ts`.
- [x] Evidence: API build PASS; migration applied; harness `payload_api/workflow_step6/procedure_skills_harness.mjs` 12/12 PASS.

### Workflow Step 7 — Hybrid integration (COMPLETE, user-approved 2026-12-12; accepted gaps)
> Gate cleared by explicit alignment ("align Workflow Step 7 and implement Step 7 only"). Extends existing agent runtime + workflow runner (no parallel engine).

- [x] Agent runtime: hybrid mode (invoke_playbook, get_workflow_run) with explicit allowlist; agent enters waiting_workflow on workflow start and persists workflow linkage in metadata.
- [x] Workflow->agent resume: terminal workflow states (succeeded/failed/cancelled/approval-denied recovery path) resume waiting agent run via durable event/queue path (
esumeAgentRunAfterWorkflow).
- [x] Cancel propagation: agent cancel propagates to linked waiting workflow; workflow cancel route resumes parent agent.
- [x] No-duplicate guard: workflow-run idempotency key reused (gent_run:<id>:wf:<playbook>:<cycle>); duplicate workflow delivery safe (harness asserts no duplicate step-run rows).
- [x] Evidence: 
px --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false PASS (exit 0). payload_api/workflow_step7/agent_workflow_harness.mjs 14/14 PASS (waiting_workflow, workflow completion, agent resume/complete, wait+resume events, step-run persistence, cancel propagation, duplicate workflow delivery safe).
- [x] User approved closeout/commit+push (2026-12-12). Accepted/unrun gaps: real process-kill restart restore across agent+workflow boundary and real side-effect approval pause/resume chaos proof not executed; no live UI sign-off recorded.

## Workflow Unified Builder + Execution Workspace (docs gate only — NOT STARTED, 2026-12-12)

> **Status:** Documentation gate only. No code/schema/migration/route/test/state-changing work started. Phase 1 audit reported; this section defines the approved next implementation slices. Do not implement until the selected slice is explicitly aligned and its gate is recorded in `Docs/approve.md`.
> **Do not disturb:** Approved Workflow Steps 0–7 and Plan_Backend Steps 0–12 remain unchanged. Reuse existing DB+worker, React Flow builder, Playbook registry, Workflow Run engine, autonomous agent runtime, approval policy, recording APIs. No LangGraph/Temporal/new orchestration engine/new Playbook DB/duplicate registries. Do not execute React Flow nodes inside agent event visualization. No fabricated live events. `Docs/Plan_Backend.md` remains read-only.

### Locked product decisions (2026-12-12)
- Auto-record is **OFF by default** (explicit user opt-in required per session/scope; no silent background recording).
- Ordinary Chat messages must **not** automatically create Playbooks.
- Explicit reusable workflow requests generate **draft** Playbooks (saved before execution).
- Ordinary autonomous task requests can execute independently (no Playbook creation required).
- A successful execution does **not** automatically mean the outcome is verified.
- Only **verified and activated** Playbook versions are eligible for automatic reuse.
- Agent execution and Playbook execution remain **separate engines**.
- Both are visible in the **same Autonomous execution workspace**.
- Agent and Workflow Run identities and event histories remain **distinct but linked** when necessary.
- Prior human-approval requirements apply to every execution, including automatic reuse.
- Improvements create a **new version**; never silently modify the active/published version.

### Shared contracts (apply to all slices)
- **Playbook origin/provenance (metadata-first, additive):** `origin` = `manual|autonomous_chat|recording|run_save|api|unknown`; source refs as available (`sourceRecordingId`, `sourceWorkflowRunId`, `sourceAgentRunId`, `sourceChatThreadId`, `sourceMessageId`, `createdBy`). Prefer existing `metadata` JSON; add DB columns/indexes only if Phase 1 implementation proves metadata insufficient.
- **Run linkage:** workflow runs and agent runs keep separate IDs/tables/events. Link via persisted refs (`workflow_runs.input.metadata.agentRunId` / equivalent and `agent_runs.metadata.workflowRunId` or event payload) when agent invokes/awaits playbook. No merged event stream.
- **Lifecycle states (Playbook version):** `draft` -> `validated` -> `executed` (evidence) -> `outcome_verified`/`outcome_failed` -> `activated` (eligible for auto-reuse). `failed`/`blocked` runs do not activate; verification requires explicit outcome evidence, not only step success.
- **Auto-reuse guard:** resolver may auto-select only an `activated` + `outcome_verified` version matching policy/inputs; otherwise fall back to draft/manual review or autonomous execution (no silent reuse of unverified versions).

### Implementation sequence (small, gated)
1. **WU-S1 Shared Playbook provenance** (data contract + API/read model + UI labels; no behavior change to execution engines).
2. **WU-S2 Unified execution workspace read model** (single workspace lists/filters/detail for agent runs + workflow runs + links; no new engine).
3. **WU-S3 Live Playbook node-status visualization** (map persisted workflow run/step events to saved React Flow nodes; live refresh; no fake completion).
4. **WU-S4 Autonomous Chat -> Playbook generation** (reusable-request classifier/guard; plan->shared graph->validate->create draft playbook+v1 before execution; ordinary chat excluded).
5. **WU-S5 Recording integration** (default OFF, draft provenance/source refs, Saved Playbooks visibility, edit/run path unchanged, no auto-publish).
6. **WU-S6 Verification and automatic reuse lifecycle** (outcome verification evidence, activate/rollback/version rules, auto-reuse eligibility enforcement).

Each slice requires: explicit user alignment for that slice, docs gate present (this section + test/approve entries), then implementation + static checks + targeted smoke/harness/manual evidence + sign-off before next slice.

### WU-S1 — Shared Playbook provenance (PLANNED)
- [ ] Add normalized origin/provenance contract to playbook/version/run DTOs (metadata-first): origin + source refs + created timestamp/user.
- [ ] Ensure manual builder, run-save, recording draft, and future autonomous-chat generation write provenance consistently.
- [ ] Playbooks list/detail/versions expose origin/provenance for UI filters and audit (owner-scoped).
- [ ] No execution behavior change; no duplicate Playbook record.

### WU-S2 — Unified execution workspace read model (PLANNED)
- [ ] Unified workspace data model: agent runs, workflow runs, recording-derived runs, autonomous-generated playbook runs, and linked agent<->workflow runs.
- [ ] APIs/read DTOs expose distinct identities (`agentRunId`, `workflowRunId`), status, origin/source, timestamps, linked counterpart IDs, and playbook/version refs.
- [ ] UI workspace supports selection/filtering and detail inspection for current/historical runs; refresh/restart restores from persisted backend state.
- [ ] Start controls: start autonomous agent run; select/run saved Playbook. No merged event history.

### WU-S3 — Live Playbook node-status visualization (PLANNED)
- [ ] Load actual saved React Flow graph for selected playbook/version/run.
- [ ] Map persisted workflow run/step events/states to graph nodes by step/node ID; render pending/running/succeeded/failed/skipped/approval-required.
- [ ] Show current step, progress, actual inputs/outputs/errors/approval state from persisted evidence; polling/subscription refresh only.
- [ ] Editing graph never mutates active run or historical evidence; read-only run overlay.

### WU-S4 — Autonomous Chat -> Playbook generation (PLANNED)
- [ ] Detect explicit reusable workflow requests only; ordinary chat/non-reusable questions do not create Playbooks.
- [ ] Generation path: chat intent -> existing agent/planning path -> structured plan -> shared graph format -> validate -> create Playbook + initial draft version (saved before execution) with `origin=autonomous_chat` + source chat refs.
- [ ] Draft appears in Saved Playbooks, opens/editable in existing React Flow builder; execution uses existing Workflow Run engine.
- [ ] Duplicate-creation guard (same normalized request/playbook fingerprint) prompts reuse/open existing draft instead of creating duplicates.

### WU-S5 — Recording integration (PLANNED)
- [ ] Auto-record OFF by default; explicit opt-in/start only.
- [ ] Recording produces draft Playbook in shared graph format with source recording/session refs preserved; no auto-publish.
- [ ] Draft visible in Saved Playbooks, editable in builder, runnable via existing Workflow Run engine (fresh run).
- [ ] Recording-generated runs carry provenance and appear in unified workspace filters.

### WU-S6 — Verification and automatic reuse lifecycle (PLANNED)
- [ ] Record outcome verification evidence per run (separate from step completion); failed/unverified outcomes cannot activate reuse eligibility.
- [ ] Activation/rollback controls are explicit and versioned; only verified+activated versions eligible for automatic reuse.
- [ ] Chat/run resolver: may auto-reuse eligible version for matching reusable requests; ordinary autonomous tasks may run independently.
- [ ] Every execution (including auto-reused) enforces existing approval/policy checks and creates fresh run records with linked provenance.

## Playbook Workflow Execution inside existing Autonomous execution (read-only) (docs/planning only — NOT STARTED, 2026-12-13)

> Gate: Phase 1 audit/planning recorded. No code/schema/migration/API change before explicit user approval for AEX-S2. Preserve existing Agent Execution Graph (event/cycle-derived, `Execution graph (from events)`) unchanged.

### AEX-S1 — Audit + implementation plan (DONE, docs only)
- [x] Traced agent graph render/data path (`PlaybooksScreen.tsx` agentGraph + `/v1/agent/runs*`), workflow run/graph APIs (`/v1/playbooks/:id/graph`, `/v1/workflow-runs/:id`, `/events`, `/v1/execution/runs`), and builder overlay.
- [x] Confirmed gap: workflow runs are not rendered inside Autonomous execution card; agent card is event/cycle-only.
- [x] Recorded smallest safe plan in `Docs/implement.md`.

### AEX-S2 — Selection/state branch in Autonomous execution card (COMPLETE, code 2026-12-13)
- [x] Added explicit selected execution kind (`agent|workflow`) for Autonomous execution card only; default agent.
- [x] Workflow selection loads persisted workflow run via existing API and shows read-only details/step states placeholder (no graph render yet); workflow data not fed into `agentGraph`.
- [x] Agent list/detail/graph/cancel/delete/start path preserved.

### AEX-S3 — Workflow graph render + live state overlay in Autonomous execution card (COMPLETE, code 2026-12-13)
- [x] Renders saved Playbook ReactFlow graph in same card when workflow selected (read-only), overlays persisted step statuses by exact step/node ID.
- [x] Shows Pending/Running/Waiting Approval/Succeeded/Failed/Skipped/blocked/cancelled via status mapping; shows selected step input/output/error/approval/timestamps/evidence.
- [x] Uses existing run detail/graph APIs and existing polling/SSE-loaded run state; historical run uses run.playbookVersion; unmapped steps shown separately; no fake events.

### AEX-S4 — Verification/regression evidence (COMPLETE code/static, 2026-12-13)
- [x] Static checks: web typecheck PASS. Non-destructive smoke/manual runtime verification not executed (API 8787 not running).
- [x] Code-level recovery/refresh hardening: reused existing SSE/poll, added selection restore (localStorage), terminal SSE close, workspace refresh during active polling. Manual UI evidence still pending.




## Document Intelligence workstream (docs gate only — NOT STARTED, 2026-12-14)

> Gate: C0 design accepted + B1 contract finalized as docs; **no implementation authorized by this docs-prep task**. Read `Docs/implement.md` (locked). No code/schema/migration/route/test/runtime-config changes before explicit B1/B2 implementation authorization. Preserve Slice 1/2 and existing agent/workflow/AEX/job architecture. No pgvector/embeddings/fixed-size chunking/new queue/new vector DB.

### Roadmap (approved direction; staged gates)
1. B1/B2 — PaddleOCR-VL service contract/integration + worker OCR processing (this gate).
2. C1 — Hierarchical document index + PostgreSQL FTS.
3. C2 — Exact identifier + keyword retrieval APIs with evidence refs.
4. C3 — Agent tools + bounded hierarchical document navigation.
5. D — Persisted execution traceability + SSE correlation.
6. E — CopilotKit activity cards + AEX execution visualization.
7. F — Integration/regression/browser/performance verification.

### B1/B2 — PaddleOCR-VL integration (DOCS PREPARED)
- [x] B1/B2-DOC-01 B1/B2 scope/plan doc prepared: `Docs/document_intelligence_b1_b2_plan.md` (contract, auth/HMAC artifact transfer, OCR-vs-markdown idempotency split, async/restart reconciliation, routing, worker integration, acceptance/failure cases, tests/evidence, deploy/env/GPU deps). No code changes.
- [ ] B1/B2-A01 Alignment: explicit user authorization to implement B1/B2 only (after docs review).
- [ ] B1 contract frozen for implementation: `helm-ocr-v1` async-first endpoints/schemas, Bearer service auth + internal artifact HMAC, separate OCR-result/Markdown-render idempotency, restart-safe reconciliation (`ocrSubmissionId`/`remoteJobId`), unknown-submit no-blind-resubmit.
- [ ] B2 scope fixed: existing `document.process` worker path; scanned/image OCR + mixed-PDF per-page routing; digital/TXT/MD/JSON unchanged; durable OCR submission record (additive); no Node OCR inference; no new queue.
- [ ] B2 evidence plan fixed: contract/unit + mock OCR integration + restart/reconcile + artifact-token negative tests + real OCR only when endpoint/GPU available (else NOT VERIFIED) + Step 10/Slice 2 regressions.
- [ ] C1-C3/D/E/F not started.

## Current execution snapshot (2026-12-14)

- Digital Document MVP (backend, reduced scope): COMPLETE for current scope. Evidence: API typecheck/build PASS; Slice 2 smoke PASS; Step 10 regression 17/17 PASS; migrations applied; E2E script `payload_api/docproc/test_e2e_digital.mjs` PASS on clean built API (digital PDF/TXT/MD/JSON processed, scanned PDF clear unsupported status `scanned_pdf_not_supported_slice_2`, agent evidence search found/not-found with source refs/hash, answer composed with source ref, follow-up `email.send` action created `awaiting_review` with no execution/send/delivery audit events, original PDF SHA256 unchanged). OCR/advanced doc intelligence deferred (NOT VERIFIED).
- Email Management MVP: GAP ANALYSIS RECORDED (not started). Reuse existing Gmail connect/sync/read/draft/approval-gated send/task infra. Planned minimal gaps: drafts list/reopen/update UI+API parity, triage UI/agent tool, create-task-from-email (mailId/threadId/subject), bounded agent tools for chat-only workflow (list_mail/triage_email/create_task as needed), chat-driven E2E smoke (no real send). No implementation started before file-target confirmation.
- Unrelated local Docs files cleanup requested by user (local-only). Preserve all unrelated code/worktree changes.
## Email MVP final verification (executed, no real send) - 2026-12-15 21:19:56 +05:30
- Ran Email E2E against healthy local Helm API/PG: BASE_URL=http://127.0.0.1:8787 node payload_api/email/test_email_management_e2e.mjs => 15/15 PASS (sync/list/search/read/triage/create-task/draft create-reopen-update same draft/direct send blocked 409 approval_required/email.send awaiting_review/no execution/no send-delivery audit events). No real email sent.
- Regressions: python payload_api/step7/test_step7.py --base-url http://localhost:8787 => 6/6 PASS. python payload_api/step10/test_step10.py --base-url http://localhost:8787 => 17/17 PASS.
- Marked Email Management MVP finished in Docs/implement.md per explicit user request; browser click-through not re-recorded this pass and Docs/approve.md unchanged (no sign-off).

## Email MVP final verification attempt - 2026-12-14 22:10:59 +05:30
- Phase 2 fix-forward completed: pps/web/src/Details.tsx EmailSheet supports draft reopen/edit (title/kicker Edit draft, Update draft uses existing saveDraft PATCH path, draftId included in email.send review payload). Vite parse error in pps/web/src/Screens.tsx corrected.
- Commands/results: pnpm --filter @helm/web typecheck PASS; pnpm --filter @helm/web build PASS; 
ode --check payload_api/email/test_email_management_e2e.mjs PASS.
- Browser automation/click-through: NOT RUN/NOT VERIFIED (no project Playwright config found; only HTTP 200 from existing Vite dev on 5173). UI blocked for live Helm flow because 8787 is unrelated openmuse-standalone and local Helm DB/API unavailable.
- Created payload_api/email/test_email_management_e2e.mjs (no real send). NOT EXECUTED.
- Step 7 (python payload_api/step7/test_step7.py) NOT EXECUTED. Blocker: postgresql-x64-17 stopped; PG log reports interrupted recovery + PANIC 
eplication checkpoint has wrong magic 2001363197 instead of 307747550; no 5432 listener; Helm API temp start failed DB ECONNREFUSED. No DB/service/config changes made.
- Approval path trace: draftId carried UI->action data/agent tool schema; executor approval path remains sole send owner but does not consume draftId/mutate draft status. Direct send endpoint still 409 approval_required. No real send.

## Digital Document Workflow 1 — Intake & Upload (authorized repair, 2026-12-15)
- Scope: reuse existing `POST /v1/files/upload` and existing document-processing pipeline; no OCR/migration 0023/DOCX/XLSX.
- Web (repaired existing Phase 1 edits): `apps/web/src/Screens.tsx` fixed JSX parse/typecheck failure; Files screen upload now accepts digital PDF/TXT/MD/JSON only (client allowlist + mime/ext guard), shows uploading/queued/processing/succeeded/failed states, surfaces processing/API errors (including scanned-PDF unsupported reason). `apps/web/src/Details.tsx` FileSheet shows processing status/error. `apps/web/src/store.tsx` import/upload uses `/v1/files/upload` and maps `metadata.processing`; `apps/web/src/types.ts` adds `Artifact.processing`.
- Tests (actual): `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/web build` PASS; `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/api build` PASS. `node payload_api/docproc/test_e2e_digital.mjs` PASS on isolated Helm API+Docker PG (`BASE_URL=http://127.0.0.1:8791`) — digital PDF/TXT/MD/JSON processed, scanned PDF failed with `scanned_pdf_not_supported_slice_2` (classification scanned_pdf), original hash unchanged, evidence search found/not-found with source refs/hash, approval-gated follow-up action remained `awaiting_review` with no send/delivery audit events. `node payload_api/docproc/test_scanned_pdf_regression.mjs` PASS (`BASE_URL=http://127.0.0.1:8791`) — scanned PDF stored/downloadable, bytes unchanged, processing failed with `scanned_pdf_not_supported_slice_2`. `python payload_api/step10/test_step10.py --base-url http://localhost:8791` PASS (17/17).
- Runtime blocker for normal 8787 path: E2E against `http://127.0.0.1:8787` failed because running process is stale dev API (tsx, PID 18836) without rebuilt worker/processing behavior; uploaded files remained queued (no processing). Not restarted/changed (no destructive/runtime ownership action). Isolated temp API used for actual verification.
- Manual browser UI click-through/sign-off: NOT VERIFIED (no physical UI sign-off). `Docs/approve.md` unchanged/not signed off.
## Remaining verification (authorized) - 2026-12-15

- Scope: verification only for Workflow 1; no Workflow 2 started; no `Docs/approve.md` sign-off; no process restarts/kills.

### Exact cause of 8787 "uploads remain queued"
- Port 8787 process (inspected, not restarted): PID 18836, `node.exe ... tsx watch src/index.ts` (`apps/api`), started 2026-12-15 00:15:06, parent 2432.
- Current code has `document.process` handler (`apps/api/src/lib/worker.ts` maps `"document.process"` -> `handleDocumentProcess`; commit `7a26f44` 2026-12-14 23:01:58 +0530 contains it), but the running 8787 tsx process predates that commit.
- Evidence from running 8787 API: `/v1/jobs` shows recent `document.process` jobs `failed` with error `No handler for job kind document.process` (e.g. `job_0480d74e085f41898e2e` ... `job_60e3125b3083405b9bdf`, attempts 1/3, finished 2026-12-14T20:15:52Z-20:17:14Z). Uploaded files on 8787 remained `processing.status=queued` (e.g. `file_92692048f7de4264b84b` invoice.pdf queued) while scanned PDF did record failed unsupported status.
- Conclusion: stale long-running dev API worker on 8787 (old code in memory) cannot handle `document.process`; jobs fail before document-processing handler runs, leaving uploads queued/unprocessed from UI perspective.

### Normal dev startup / worker config (verified from repo)
- Root: `pnpm dev` runs web+api in parallel (`pnpm -r --parallel --filter @helm/web --filter @helm/api dev`).
- API: `pnpm --filter @helm/api dev` = `pnpm run db:migrate && tsx watch src/index.ts`.
- Worker: inline worker is enabled by default in non-production (`INLINE_WORKER` defaults true when `NODE_ENV!=production`, interval 1500ms) in `apps/api/src/index.ts`; no separate worker process required for normal dev. Separate scripts exist (`worker`, `worker:once`) but not required by default.
- Normal ports/env: API 8787 (`apps/api/.env`), web 5173; Vite proxies `/api/copilotkit,/api/chat,/v1` to `http://127.0.0.1:8787`.
- 8787 also serves unrelated non-Helm 401 for copilotkit in some states earlier; during this verification `/health` returned Helm API but worker was stale.

### Browser verification (Playwright, headless Chromium; screenshots in `C:\Users\Tapas\AppData\Local\Temp\kilo\`)
- Normal stack (5173 UI -> 8787 stale, no restart): Files/Library screen opened; uploading `wf1_normal_note3.txt` showed card `Queued` / "Queued for digital processing…" and remained queued after 10s. Confirms user-visible symptom on normal stack.
- Working rebuilt stack for UI behavior (same 5173 UI, API requests routed in-browser to isolated rebuilt Helm API 8791 + Docker PG 55434; no process restart): Files screen visible; TXT upload showed `Queued` immediately then `Succeeded` after refresh (processing completed); scanned PDF upload showed `Failed` with `Processing failed: scanned_pdf_not_supported_slice_2`; file detail showed `Document processing: Failed — scanned_pdf_not_supported_slice_2`; existing Files ops worked (move to folder `WF1Test`, delete file). Screenshots: `wf1_ui_txt_ok6.png`, `wf1_ui_scan6.png`, `wf1_ui_detail6.png`, `wf1_ui_move6b.png`, `wf1_ui_delete6b.png`.
- Limitation: full automatic live transition without manual refresh was not observed in this Playwright run (UI does not poll file list after upload); status became correct on refresh and backend processing completed.

### Remaining blocker
- Normal 8787 dev API process is stale and must be restarted/rebuilt through normal dev flow by owner choice to pick up current `document.process` worker code; I did not restart/kill processes. After restart, rerun upload in normal 5173->8787 stack to confirm queued->processing/succeeded in real UI.
## Workflow 1 final normal-stack verification (2026-12-15)
- Restarted stale 8787 API via normal dev flow only after inspection showed no running/queued jobs. Normal startup ran `db:migrate` (reported "migrations applied"); main DB now has `document_ocr_jobs` table (count 0). No OCR code/wiring/credentials were activated by this session; migration application occurred as side effect of normal dev startup command.
- Normal 5173 -> 8787 (restarted): `node payload_api/docproc/test_e2e_digital.mjs` PASS (12/12); `node payload_api/docproc/test_scanned_pdf_regression.mjs` PASS (4/4); `python payload_api/step10/test_step10.py --base-url http://localhost:8787` PASS (17/17).
- Browser (Playwright, 5173 -> 8787, no manual refresh): upload `wf1_poll_debug.txt` showed Queued then polled `/v1/files` and became Succeeded (observed GET /v1/files after upload). Live run: `wf1_live_txt5.txt` transitioned Queued->Succeeded without manual refresh (screenshot `C:\Users\Tapas\AppData\Local\Temp\kilo\wf1_live_txt5.png`). Existing Files operations verified earlier on working stack (move/delete) and not regressed by refresh code (typecheck/build pass).
- Remaining: scanned-PDF UI auto-transition on normal stack not fully captured in one clean Playwright run due test overlay sequencing (API/E2E scanned-PDF unsupported path PASS). Manual human browser sign-off still required. `Docs/approve.md` not signed off.
## Workflow 2 - Slice A (frontend visibility, no API/schema/redetect changes) - 2026-12-15

- Scope: reused existing `detectDocument()`/stored `metadata.detection` + existing `/v1/files` payload (no new redetect API/UI, no DB/migration/history/version fields, no OCR/0023).
- Changed: `apps/web/src/types.ts` (Artifact detection fields), `apps/web/src/store.tsx` (map `documentType/classification/detection` from dto/metadata), `apps/web/src/Screens.tsx` (show classification label/confidence/unsupported notes; DOCX/XLSX labeled "detected only; extraction not supported"), `apps/web/src/Details.tsx` (classification block: type/confidence/reasons/signal + unsupported/uncertain note).
- Tests: `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api typecheck` PASS. Regression/E2E/browser not rerun in this slice.
- Unresolved: no focused classification visibility/owner-isolation E2E yet; Workflow 1 regressions and browser confirmation still pending for later slices.
## Workflow 2 - Slice B (completion: independent fill-copy metadata fix + focused tests + browser verification) - 2026-12-15
- Scope respected: reused existing `detectDocument()`/`detectionSummary()` and existing metadata; no redetect API/UI, no classification history, no DB table/migration, no detector version/timestamp fields, no OCR/migration 0023 activation.
- Changed: `apps/api/src/routes/files.ts` fill-copy now computes detection from copied bytes and sets neutral processing metadata (`status:"not_processed"`, reason `filled_copy_not_processed`) instead of copying stale processing state; keeps existing fill behavior/response shape. (Independent, minimal.)
- Added test: `payload_api/docproc/test_workflow2_classification.mjs` (classification visibility/unsupported/unauth/unknown/list owner scope; notes cross-user isolation not provable via same dev-session identity).
- Browser (Playwright, normal 5173->8787): TXT card showed `Text` + `confidence: high` + `Succeeded`; scanned PDF card showed `Scanned PDF` + `Failed` + `scanned_pdf_not_supported_slice_2` + unsupported note; detail showed `Document classification`, `Scanned PDF`, `Confidence`, `Reasons`, and unsupported reason. Screenshots: `C:\Users\Tapas\AppData\Local\Temp\kilo\wf2_ui_txt3.png`, `wf2_ui_scan3.png`, `wf2_ui_detail3.png`.
- Workflow 1 regressions rerun after changes: docproc E2E PASS 12/12, scanned regression PASS 4/4, Step 10 PASS 17/17.
- Residual: Workflow 2 not signed off (`Docs/approve.md` unchanged); cross-user isolation only code-level/unauth-404-list scoped in dev-session mode (same local user identity).

## Workflow 2 sign-off / Workflow 3 gate (2026-12-15)
- User explicitly requested: "sign off move to workflow 3".
- Workflow 2 signed off in Docs/approve.md (DDM-WF2-SIGNOFF) with automated evidence caveats (Playwright; dev-session identity). No Workflow 3 code/schema/UI/API changes started in this step.
- Next (authorized by sign-off request): Workflow 3 only after alignment to Workflow 3 scope/DoD in Docs/steps.md/Docs/implement.md; keep OCR/0023 runtime inactive, preserve existing supported extraction path, no destructive ops.

## Workflow 2 Reopen (ADDENDUM, docs-aligned; NOT STARTED) — Business document type classification (2026-12-15, revised)

> User request (explicit): "Reopen Workflow 2 only..." Target: business document type classification across supported document formats (what a document represents: invoice, bank statement, GST return, ITR, balance sheet, ledger, audit report). Not file format. Runtime: Node.js. Labels/rules: `all-MiniLM-L6-v2` embeddings; cosine similarity vs reference descriptions of document types; no extension-based or manually written classification rules. Fallback: `Unknown` if confidence insufficient, text extraction fails, or model unavailable. Never guess. No OCR. Keep WF2 signed-off functionality untouched. **No code started before explicit approval.**

### Gate / constraints
- **Strict separation (non-negotiable):** WF2 technical file detection remains authoritative and untouched: `detectDocument()`, `documentType`/`classification`/`detection`/`confidence`/`reasons`, extraction eligibility, processing status/reason semantics, and existing UI labels. Semantic business-document classification is a separate additive concern only (`metadata.businessClassification` / optional mirrored processing field), separate module, separate UI label, never overwrites WF2 detection fields, never gates extraction/processing.
- No OCR/PaddleOCR/migration 0023 activation. No DB schema/migration. No new queue/agent/orchestration.
- No destructive ops; preserve `apps/api/data/`; do not touch `Docs/Plan_Backend.md` or `Docs/approve.md` sign-off lines except required status tracking if explicitly requested later.
- Model/dependency risk: first-time model load may download model weights unless cached; implementation must handle unavailable model/network gracefully and return `Unknown` (no crash).

### Proposed implementation plan (smallest complete, pending approval)
1. **API (Node, additive, isolated module)**
   - Add `apps/api/src/lib/business-document-classifier.ts` (new). Runtime: Node.js using a Node embedding runtime (proposed `@huggingface/transformers`) with `all-MiniLM-L6-v2`.
   - Fixed reference descriptions only (text) for labels: `invoice`, `bank_statement`, `gst_return`, `itr`, `balance_sheet`, `ledger`, `audit_report` (+ `unknown` outcome). No extension/manual label rules.
   - Lazy singleton model load; cache model pipeline and reference-description embeddings in memory. Fail closed to `Unknown` on model-load/inference failure.
   - Result shape (additive, separate from WF2 detection): `{ label, confidenceScore, confidenceBand?, model:"all-MiniLM-L6-v2", method:"embedding_cosine", topMatches:[{label,score}], evidence:{chunksUsed,chunkCount,aggregation}, fallbackReason? }`.
2. **Text extraction boundary (no OCR)**
   - Use existing extracted/available text only. TXT/MD/JSON: UTF-8 text from stored bytes. Digital PDF: existing extracted markdown/text path only when available (no OCR/scanned/image path, no new parser). Scanned/image/unsupported/no-text => `Unknown` (`text_unavailable` or `text_extraction_failed`).
   - Never change WF2 detection or extraction eligibility.
3. **Chunking + aggregation (required; no silent truncation)**
   - `all-MiniLM-L6-v2` has a limited input sequence length; long documents must not be silently truncated to one prefix.
   - Split normalized extracted text into bounded chunks with documented chunk size and overlap (deterministic character/token-budget policy). Keep chunk count bounded for performance (documented max-chunks policy).
   - Embed each chunk and compute cosine similarity per chunk against each reference-description embedding.
   - Aggregate chunk-level semantic evidence into document-level scores (documented method; e.g. per-label aggregation across chunks using mean/top-k mean while retaining per-chunk top evidence). Select label from aggregated evidence, not from one truncated snippet.
   - Persist/return aggregation evidence (chunk count used, per-label aggregated score, top matches) for audit/debug.
4. **Validation/calibration (no invented thresholds)**
   - Do **not** invent confidence thresholds in code/docs ahead of measurement.
   - Before finalizing decision rule, build a labelled validation set (realistic examples per target type + similar/confusable types + ambiguous multi-document + unrelated/unknown + same type across PDF/TXT/MD/JSON formats).
   - Measure and record: per-class accuracy/recall, confusion matrix, false classifications (false positives/negatives), ambiguous/unknown handling, and score distributions.
   - Select confidence/margin/reject rule from measured results (documented in `Docs/test.md` with evidence table): choose the rule that avoids guessing and minimizes false classifications; prefer `Unknown` when evidence is not clearly separable.
   - If validation evidence is insufficient, classifier must return `Unknown` (fail closed) until thresholds/rules are validated and documented.
5. **Pipeline integration (minimal, non-breaking)**
   - Run semantic classification only for supported document-processing candidates (PDF/TXT/MD/JSON) where safe text is available/produced; never block upload; never alter existing WF2 detection/classification/processing status semantics.
   - Persist additive metadata: `metadata.businessClassification` (and optional `processing.businessClassification` mirror). Keep existing `metadata.processing`/`metadata.detection` intact.
   - Fill-copy: compute/carry neutral safe value or recompute from available copied text/bytes without changing existing WF2 detection/neutral processing semantics.
6. **Web (minimal visibility, additive)**
   - Show "Business document type (semantic)" separately from existing "Document classification (technical/file detection)".
   - Display label + evidence summary (e.g. top score/matches) and `Unknown` fallback reason plainly. No change to existing WF2 detection labels/status chips/processing behavior.
7. **Tests/evidence (before sign-off)**
   - New focused script `payload_api/docproc/test_workflow2_business_classification.mjs` covering: realistic docs for all 7 types; similar/confusable types; multi-document/ambiguous content; unrelated/unknown docs; same business type across PDF/TXT/MD/JSON; text-missing/model-unavailable fallback paths as feasible.
   - Assert: no extension/manual rule path; no silent truncation path (chunked evidence recorded for long input); WF2 technical detection fields unchanged; `Unknown` when evidence insufficient/unavailable.
   - Validation report in `Docs/test.md`: labelled-set results, confusion/false-classification counts, chosen threshold/decision rule with rationale.
   - Re-run unchanged WF1/WF2 regressions: `test_e2e_digital.mjs`, `test_scanned_pdf_regression.mjs`, `test_workflow2_classification.mjs`, Step 10. Static: API/web typecheck+build.

### Risks / decisions needing confirmation before coding
- Node model runtime package: proposed `@huggingface/transformers` (Transformers.js) with local cache; confirm dependency + first-download/network behavior acceptable (must fail closed to `Unknown` when unavailable).
- Validation fixtures: need labelled realistic sample documents (or safe synthetic-but-realistic fixtures) for the 7 types plus confusable/ambiguous/unrelated cases; no production data copied unsafely.
- Thresholds/decision rule will be selected only after validation measurements are recorded (no invented numbers now).
- Existing WF2 tests may need additive-field tolerance only if they assert exact full metadata objects; prefer not changing tests.

### Acceptance (DoD for this addendum)
- [ ] Strict separation preserved: WF2 technical file detection/processing behavior and UI remain unchanged; semantic business type is additive and separate.
- [ ] Chunking used for long documents; chunk-level semantic evidence aggregated; no silent truncation.
- [ ] No extension/manual rule classification path used.
- [ ] Validation performed on labelled examples; accuracy/confusion/false classifications measured; threshold/decision rule selected from evidence and documented (or `Unknown` fail-closed when not validated).
- [ ] Tests cover realistic, similar/confusable, ambiguous/multi-document, unrelated, and same-type-across-formats cases; unchanged WF1/WF2 regressions pass.
- [ ] `Docs/test.md`/`Docs/implement.md` updated with evidence; no sign-off claim without explicit user sign-off.

## Workflow 2 Reopen — Semantic classification persistence fix (2026-12-15, evidence pass)

- Fixed enqueue-path persistence gap: unsupported/scanned/image files now persist additive metadata.businessClassification (fail-closed unknown + fallback reason) at detection/enqueue time; failed/succeeded processing updates merge classification/detection atomically (
ileMetadata in mark-failed/succeeded). 	oPublicFile() exposes detection and usinessClassification consistently for API/web store.
- Fill-copy now recomputes semantic classification from copied bytes/text via shared classifier path (no stale copied semantic result); neutral processing state preserved.
- Verified on clean local API (127.0.0.1:8787, restarted after stale-worker inspection): scanned PDF DB row has usinessClassification.label=unknown, 
allbackReason=text_unavailable_scanned_pdf, processing failed scanned_pdf_not_supported_slice_2; digital PDF has invoice classification and succeeded processing. Required regressions/typechecks/builds pass (see Docs/test.md WF2 Reopen section).
- Remaining: no OCR, no WF3 implementation, no Playwright/manual browser sign-off capture, no Docs/approve.md sign-off.

## Workflow 4 — Document Search & Retrieval (BASIC, docs gate) — NOT STARTED (2026-12-15)

> Scope (basic, smallest complete): owner-scoped search over processed document markdown derivatives (WF3 output). No new DB table/migration, no embeddings/vector/FTS infra, no new queue/job/worker. Reuse existing derivative+markdown evidence source (search_document_evidence logic).

### Gate / constraints
- Owner-scoped only; unauth 401; no cross-user leakage.
- Search only 
ile_derivatives where kind=markdown, status=succeeded, owning user matches; return snippets + sourceRef + sourceHash + file metadata.
- No raw content leakage beyond owned processed markdown snippets; bounded limits.
- Preserve existing /v1/files list/detail/content behavior and existing agent tool behavior.
- No destructive ops.

### Implementation plan (minimal)
1. API: add shared search helper (or reuse logic) and GET /v1/files/search?q=&limit= (or query on list) returning matches {fileId,name,sourceRef,sourceHash,snippet,score,pageCount}.
2. Web: add Files search input (basic) calling search endpoint / filtering; show snippet/source ref.
3. Agent parity: keep search_document_evidence working; optionally route through shared helper.
4. Tests: focused script payload_api/docproc/test_workflow4_search.mjs (upload+process doc, search finds token with sourceRef/sourceHash, no-match empty, owner-scope/unauth negative, fileId filter). Rerun WF3/WF2/Step 10 regressions as needed.
5. Evidence in Docs/test.md, status in Docs/implement.md, sign-off in Docs/approve.md only after explicit user sign-off.

### DoD
- [ ] Owner-scoped search endpoint returns evidence snippets/source refs for processed docs.
- [ ] Basic Files UI search works.
- [ ] No regression to WF1-3/Step 10.
- [ ] Evidence recorded; no sign-off claim without explicit user sign-off.

## Workflow 5 — Document Comparison (BASIC, docs gate) — NOT STARTED (2026-12-15)

> Scope candidate (basic, smallest complete): owner-scoped comparison of two processed document markdown derivatives (WF3). No new DB table/migration, no AI diff engine, no external service. Deterministic text/line diff + evidence refs (sourceRef/sourceHash) for compared documents.

### Gate / constraints
- Owner-scoped only; both files must belong to user and have succeeded markdown derivatives.
- No cross-user leakage; 404/401 as appropriate.
- Preserve WF1-4/Step 10 behavior.
- No destructive ops.

### Implementation plan (minimal, pending explicit implementation go-ahead)
1. API: POST /v1/files/compare (or tool) with {leftFileId,rightFileId} returning structured diff summary + snippets/source refs.
2. Web: minimal compare action/UI from Files (select 2) showing diff summary.
3. Test: focused script + regressions.
4. Evidence/sign-off docs.

### DoD
- [ ] Deterministic comparison result for two processed docs with provenance refs.
- [ ] Owner-scope/unauth/no-derivative negatives handled.
- [ ] UI shows comparison result (basic).
- [ ] Regressions + evidence recorded; no sign-off without explicit user sign-off.


## Domain 6 (Real Estate) — UI design prototype adoption (2026-12-15, in progress)
- Scope: replace current Real Estate/OneSphere shell + overview UI with `Docs/real estate/helmui_design_prototype.html` design (visual/structure). Keep existing React/store/API behavior; no backend/schema changes.
- DoD: shell (sidebar/topbar/nav/profile) matches prototype style; Real Estate Overview renders prototype sections (stats, hero, property cards, leads table, today/agent activity) with existing/mock-safe data; other RE tabs keep consistent styled placeholder; web typecheck passes; evidence in Docs/test.md.

## Domain 6 (Real Estate) - Leads Management (2026-12-16, in progress, user aligned: "ok proceed Domain 6 Leads")
- Scope (only Leads): owner-scoped Leads backend + existing RE Leads UI wiring. No Properties/Deals/Visits/Reports/CRM expansion.
- Backend: additive `re_leads` schema+migration; CRUD/list/detail/update/delete(archive) with search/filter/pagination/status/follow-up/notes; Zod validation; owner/tenant scoped by `user_id`.
- Web: wire existing Leads screen + RE overview lead stats to real API/store; create/edit/status/notes/follow-up/archive UI; loading/empty/error states; remove static lead fallbacks from operational Leads surfaces.
- DoD: required APIs work; persisted in DB; Leads UI uses real backend; RE overview lead stats backend-backed; owner isolation verified; API/web typechecks pass; relevant tests pass; production build passes; evidence in Docs/test.md/implement.md.
