# Helm Backend Implementation Reference

> **Assistant rule:** On every new session, read `implement.md`, `book-apr.md`, `steps.md`, and `test.md` first. Then report: "I remember everything" and summarize current step/status from these files. Always update `implement.md` and `book-apr.md` when work changes. Mark items âœ… only when completed and verified.
> **Strict pre-work rule:** Before doing anything, read `implement.md` first and follow its rules/doc roles/step flow. Never jump into implementation by yourself. Do not create code, schema, migrations, routes, tests, or tracker updates for a step before the required step documents are prepared and the work is aligned to the current approved step.
> **Session-start command:** When user says "read implement.md", read `implement.md`, `book-apr.md`, `test.md`, and `Plan_Backend.md`; follow session-start rule: report "I remember everything", summarize current backend status, and tell the next step from `Plan_Backend.md` to execute, referencing `steps.md` for step-wise implementation details, `test.md` for verification checks, and `implement.md` for what is finished.
> **Rules lock:** Treat all rules in `implement.md` as read-only by default. Never change/add/remove/reword rules automatically. Only modify rules when I explicitly ask you to change rules; otherwise follow them exactly as written.
> **Plan source:** `Plan_Backend.md` (repo root) is the original backend implementation plan/order of execution. **Never change anything inside `Plan_Backend.md` unless the user explicitly says ok.** `implement.md` tracks progress/status/memory; `book-apr.md` tracks API-level status/verification; `steps.md` contains step-wise implementation details; `test.md` contains test/checklist cases for implemented work.
> **Workflow correction source (follow):** `Docs/workflow_correctoin.md`. Apply its workflow-architecture corrections only within existing workflow Steps 13-16 (no rebuild, no new steps). Keep React Flow as definition/view only; DB+worker deterministic runner executes; approvals pause/resume same run; no duplicate side effects.

## Branch development model (Developement)
- `Developement` is for independent core software development, independent of domain branches.
- Domain branches (independent, can be developed separately):
  - `Domain-Plan-01-Tax-Auditing-Workspace`
  - `Domain-Plan-02-Education-Students-Workspace`
  - `Domain-Plan-03-Job-Seekers-Career-Management-Workspace`
  - `Domain-Plan-04-Person-Family-Workspace`
  - `Domain-Plan-05-Personal-Finance-Administration-Workspace`
  - `Domain-Plan-06-Real-Estate-AI-Operations-Workspace`
  - `Domain-Plan-07-Small-Businesses-Professionals-Workspace`
  - `Domain-Plan-08-Legal-Contract-Operations`
  - `Domain-Plan-09-HR-Workforce-Operations`
  - `Domain-Plan-10-Procurement-Supply-Chain-Operations`
  - `Domain-Plan-11-Insurance-Claims-Administration`
  - `Domain-Plan-12-Construction-Project-Operations`
  - `Domain-Plan-13-Healthcare-Administration`
  - `Domain-Plan-14-Logistics-Fleet-Operations`
  - `Domain-Plan-15-Disability-Assistance-Digital-Accessibility`
- `Developement` may push updates to domain branches fully or individually as needed.
- Updates pushed from `Developement` are incremental additions to improve domain branches; they must not replace or change existing domain-branch work.
- All branches sync regularly to track status; follow `Docs/implement.md` rules to track changes without conflict and keep development easy.


## âœ… Step 4 - Ideas (Plan_Backend.md Â§4) â€” signed off (2026-12-06)
- âœ… Ideas list/refresh/accept/dismiss (`/v1/ideas...`) with persisted, owner-scoped records and task creation on accept. Smoke 11/11 PASS. Signed off by user.

## âœ… Step 5 - Goals (Plan_Backend.md Â§5) â€” signed off (2026-12-06)
- âœ… Goals CRUD + milestone toggle/status transitions (`/v1/goals...`). Smoke 11/11 PASS. Signed off by user.


## âœ… Step 6 - Apps / Connections (Connections-only, Composio) (Plan_Backend.md Â§6)

**Completed:** Connections-only Step 6 slice (user-approved deviation 2026-12-05: skip Step 4/5, Composio connector layer, Connections only, dev-session risk accepted). Helm-owned catalog/connect/disconnect/status/capabilities for Gmail + Google Calendar via Composio; no raw Composio end-user search; no Memory CRUD. Physically signed off by user 2026-12-05 ("successfully connected composio", Step 6/7/8 completed).

**Verified 2026-12-05:**
- `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/api build` PASS.
- `pnpm --filter @helm/api db:migrate` PASS (`0004_step6_connections.sql`; BOM fix applied to migration/journal during implementation).
- `python payload_api/step6/test_step6.py --base-url http://localhost:8791` => 7 PASS, 0 FAIL, 0 SKIP (dev session, catalog 3 items gmail/calendar/computer, list shape, start-connect explicit `composio_not_configured` when env missing, unsupported provider 400, missing delete 404).
- Manual negatives: invalid callback state -> 400 `invalid_state`; two-dev-session owner-scope cross-user delete -> 404 and owner row preserved; owner disconnect -> 200 then repeat -> 200.
- Live Composio: API key + Gmail/Google Calendar auth config IDs verified in same Composio project; link-create API returned 201 redirect for both providers; user confirmed Gmail+Google Calendar connected in Apps. Running API check: `google-gmail status=connected externalAccountId present`, `google-calendar status=connected externalAccountId present`.

**Deferred by plan (not Step 6 blockers):** Step 1 Google Sign-In (connections currently owned by dev-session auth, accepted risk); Step 7/8 full product UX beyond sync/connect smoke; Memory/identity breadth beyond existing Step 1 identity; optional `/v1/connections/:id/refresh`; Composio remote revoke on disconnect.

- âœ… `GET /v1/connections/catalog?query=` (Helm-supported catalog; no raw Composio catalog passthrough)
- âœ… `GET /v1/connections` (owner-scoped)
- âœ… `POST /v1/connections/:provider/start` (Composio link / local computer connect; explicit config errors)
- âœ… `GET /v1/connections/:provider/callback?state=...` (state/expiry/provider/ownership validation; redirect to Apps)
- âœ… `DELETE /v1/connections/:id` (owner-scoped disconnect; idempotent status)
- âœ… Additive schema/migration: `connections`, `connection_auth_states`
- âœ… Apps UI wired (catalog/search/connect/disconnect/status/callback params)

## âœ… Step 7 - Mail (Plan_Backend.md Â§7)

**Completed:** Minimal Composio-backed mail slice on Step 6 connections (user-approved Step 6-8 deviation). Mail sync/read/draft persistence via Helm APIs; direct send blocked and send side effect requires Step 3 approved action path. Physically signed off by user 2026-12-05.

**Verified 2026-12-05:**
- `python payload_api/step7/test_step7.py --base-url http://localhost:8793` => 6 PASS, 0 FAIL, 0 SKIP (dev session, mail list, draft create/patch, direct send blocked 409 `approval_required`, sync explicit not-configured when env missing).
- Live (after Composio connected): `POST /v1/mail/sync` => 200 `{"ok":true,"count":20}` via running API.
- Code fix applied during live verification: Composio execution switched from `/actions/{tool}/execute` to v3 `/tools/execute/{tool}` with `user_id` + `connected_account_id` (fixed 404). `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/api build` PASS.

**Deferred by plan (not Step 7 blockers):** Rich mail UI polish/threading, attachment workflows beyond existing file flows, full Gmail coverage, production token/session hardening (Step 12), broader automated live-provider assertions.

- âœ… `GET /v1/mail` (owner-scoped list/filter)
- âœ… `GET /v1/mail/:id` / `PATCH /v1/mail/:id`
- âœ… `GET/POST/PATCH /v1/mail/drafts...` (Helm-owned draft persistence)
- âœ… `POST /v1/mail/sync` (Composio Gmail fetch; explicit config/connect errors)
- âœ… `POST /v1/mail/send` blocked (`409 approval_required`) â€” send only through approved Step 3 action execution
- âœ… Additive schema/migration: `mail_drafts`, `mail_messages` (`0006_step7_8_mail_calendar.sql`)

## âœ… Step 8 - Calendar (Plan_Backend.md Â§8)

**Completed:** Minimal Composio-backed calendar slice on Step 6 connections (user-approved Step 6-8 deviation). Event sync/read via Helm APIs; direct create/mutation blocked and calendar side effects require Step 3 approved action path. Physically signed off by user 2026-12-05.

**Verified 2026-12-05:**
- `python payload_api/step8/test_step8.py --base-url http://localhost:8793` => 4 PASS, 0 FAIL, 0 SKIP (dev session, events list, direct create blocked 409 `approval_required`, sync explicit not-configured when env missing).
- Live (after Composio connected): `POST /v1/calendar/sync` => 200 `{"ok":true,"count":0}` (sync succeeded; no events returned by provider in tested range).
- Same Composio v3 execute fix as Step 7 (`/tools/execute/{tool}`, `user_id`, `connected_account_id`). `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/api build` PASS.

**Deferred by plan (not Step 8 blockers):** Rich calendar UI/range controls polish, event create/update/delete UX wiring beyond action approval path, recurrence/full Google Calendar coverage, broader live-provider assertions.

- âœ… `GET /v1/calendar/events?from=&to=` (owner-scoped)
- âœ… `GET /v1/calendar/events/:id`
- âœ… `POST /v1/calendar/sync` (Composio Google Calendar fetch; explicit config/connect errors)
- âœ… `POST /v1/calendar/events` blocked (`409 approval_required`) â€” mutations only through approved Step 3 action execution
- âœ… Approved action executor wired for `calendar.create|update|delete` (Composio; explicit outcome when not configured)
- âœ… Additive schema/migration: `calendar_events_cache` (`0006_step7_8_mail_calendar.sql`)

## âœ… Step 9 - Browser / Agent Computer (Plan_Backend.md Â§9) â€” completed and physically signed off (2026-12-03)

**Completed:** Browser/computer session APIs (list/create/detail/control/observe/screenshot/close/delete/stream) and frontend wiring. User approved order deviation (Step 9 before Step 4) and physically signed off 2026-12-03.

**Verified 2026-12-03:**
- `pnpm --filter @helm/api typecheck/build` PASS; `pnpm --filter @helm/web typecheck` PASS.
- `python payload_api/step9/test_step9.py --base-url http://localhost:8788` => 23/23 PASS, 0 WARN, 0 FAIL (temp API on 8788 because 8787 occupied).
- Covered: browser/desktop create/list/detail/owner-scope/control take+return/stream/delete, browser delete idempotent, desktop observe+action(wait), browser hydration, legacy `/v1/computer/session` + `/v1/computer/actions` compatibility.
- User physical sign-off PASS (`approve.md` P9-01..P9-05).

**Notes (resolved 2026-12-06):** desktop screenshot endpoint and POST `/close` coverage confirmed/accepted; DELETE/stream also covered. Legacy Step 2 computer stubs retained deprecated (compatibility only).

- âœ… GET/POST `/v1/browser/sessions`, GET/POST/DELETE/stream/action endpoints
- âœ… GET/POST `/v1/computer/sessions`, GET/POST/DELETE/stream/action endpoints
- âœ… GET `/v1/browsers/:id` hydration
- âœ… Frontend session UI wired

## âœ… Step 10 - Files / Documents (Plan_Backend.md Â§10) â€” signed off (2026-12-06)

- **Started/completed implementation:** 2026-12-06 (user confirmed `ok 10`, deviation accepted). User sign-off: chat "10 sign up and finish it" (2026-12-06).
- **Implemented (local-first):** `files` schema + migration `0007_step10_files.sql` (journal patched, BOM fixed); `apps/api/src/lib/file-storage.ts`; real routes `GET/POST/PATCH/DELETE /v1/files*` (list/detail/content/fields/upload/import/fill/delete/folder-patch) in `apps/api/src/routes/files.ts`; real `/v1/files/:id` hydration in `apps/api/src/routes/hydration.ts`; minimal web wiring in `api.ts/store.tsx/Details.tsx/Screens.tsx` (upload, delete button, folder/group UI, move-to-folder).
- **Verified 2026-12-06:** `pnpm --filter @helm/web typecheck` PASS; `npx tsc --noEmit` (apps/api) PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/api db:migrate` PASS. `python payload_api/step10/test_step10.py --base-url http://localhost:8796` => **15/15 PASS** pre-delete/folder; after delete/folder addition `python payload_api/step10/test_step10.py --base-url http://localhost:8787` => **17/17 PASS** (adds patch-folder + delete-file checks). Live API smoke also confirmed upload/folder move/list/delete/404.
- **Notes:** Local-first only (filesystem bytes, metadata folder). No S3/signed URLs (deferred Step 12). PDF fill creates metadata/byte copy (no rich PDF field rendering engine).

## âœ… Step 11 - Agent Tools -> Backend Capability Mapping (Plan_Backend.md Â§11) â€” signed off (2026-12-06)
- **Completed:** Deterministic backend tool registry (no second orchestration runtime) with manifests, Zod validation, owner scope, idempotent receipts, and Step 3 approval-gated side-effect mapping. Chat wired: `/v1/chat/runs` dispatches Step 11 tools; deterministic `/tool <name> <json>` + shortcuts execute real tools without LLM key.
- **Verified 2026-12-06:** `pnpm --filter @helm/api build` PASS; `npx tsc --noEmit --project apps/api/tsconfig.json` PASS; `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api db:migrate` PASS (`0010_step11_agent_tool_runs`); `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS. Chat wiring typecheck PASS.
- **APIs:** `GET /v1/agent/tools`, `GET /v1/agent/tools/:name`, `POST /v1/agent/tools/:name/execute`, `GET /v1/agent/tools/runs/list`.
- **Mapped tools:** `read_email`, `search_email`, `draft_email` (draft only), `create_goal`, `list_goals`, `list_tasks`, `remember` (local memory/activity record), `open_screen` (client action), `propose_event` (creates approval-gated `calendar.create` Step 3 action).
- **Deferred/follow-up:** `track_website` (501, needs Step 12 worker/monitor). No LangGraph runtime added. User signed off MVP as working; noted improvements to fix later.

## ✅ Step 12 - Cross-Cutting Backend Requirements (Plan_Backend.md §12) — signed off (2026-12-07)
- [x] Auth/session hardening: dev-session gated (prod disabled; non-prod explicit `ALLOW_DEV_SESSION`), session cookie hardened, `/v1/me` contract preserved. Google OIDC sign-in flow verified working by user (2026-12-06) with configured Google env/redirect URI; web login gate added.
- [x] Security controls: CSRF middleware for cookie-auth mutating requests, in-memory rate limits on auth/chat/connections/actions/agent-tools, expanded log redaction.
- [x] Persistence replaces localStorage as source of truth for core shell data (chat/tasks/actions/goals/files/ideas/settings via API/preferences; web localStorage fallback removed).
- [x] Realtime + replay: chat SSE IDs + heartbeat + buffered replay + durable `chat_run_events` DB fallback (`Last-Event-ID`); browser/desktop session SSE IDs + recent event replay.
- [x] Action safety/idempotency/audit: Step 3/11 idempotency + action/tool audit records; job execution writes audit/activity records.
- [x] Object storage + signed URLs: signed `/v1/files/:id/content` token+expiry access (owner or signed token+uid), local FS adapter. S3 provider adapter/production creds are deployment config (not implemented as separate S3 driver in this slice).
- [x] Workers/jobs / durable execution: DB outbox/jobs table + `/v1/jobs` list/get/enqueue/run-once + worker dispatch for action/mail/calendar/ideas refresh + retry/backoff (`worker` loop / `worker:once`).
- [x] Search/indexing: owner-scoped keyword search (`GET /v1/search?q=`) across tasks/messages/files/mail/goals/ideas/activity. (Semantic/vector indexing not added.)
- [x] Permissions/privacy/redaction: owner-scope checks on protected routes, secret redaction, signed URL scope+expiry.
- [x] Observability baseline: request IDs, structured pino logs, rate limits, CSRF/errors. (External metrics/tracing exporter not added.)

**Sign-off / deferred ops:**
- [x] Physical Step 12 sign-off recorded (`Docs/approve.md` P12-01, user "ok 12 is sign off", 2026-12-07). Google sign-in verified working by user (2026-12-06).
- [ ] PENDING (deferred; do later): Production env hardening: `ALLOW_DEV_SESSION=false`, strong secrets, HTTPS/Secure cookies, real Google OAuth env in target environment.
- [ ] PENDING (deferred; do later): Optional production upgrades (future): S3 storage adapter, semantic/vector search, metrics/tracing exporter, deeper global policy engine, DB-backed session rotation/CSRF token binding, Temporal/external scheduler for distributed workers.

## Future steps (planned / remaining)
- **Steps 0–12:** ✅ signed off (Step 12 signed off 2026-12-07).
- **Post-Step 12 improvements (deferred):** richer mail/calendar UI+full provider coverage, S3 adapter, semantic search, metrics/tracing, stronger policy/session rotation, distributed scheduler.
## Known follow-ups / risks
- Step 1 Google Sign-In for Helm app access is implemented and was verified working by user (2026-12-06); production still needs correct env/redirect in target deployment.
- Composio Gmail/Calendar tool/action slugs and v3 execute payloads may vary by tenant/API version; routes include fallbacks but live verification needed when switching accounts/providers.
- Mail sync stores fetched messages and dedupes by provider message id; UI is minimal and does not cover full Gmail thread semantics.
- Calendar sync stores events by provider event id; range/query UX and create/update/delete approval UI flows are not fully built.
- Approved external side effects (email send/calendar mutations) are wired via Step 3 executor but need live end-to-end approval execution tests with connected Composio accounts.
- Do not commit `.env`/`apps/api/.env` (contain secrets).


## Planned (post-Step-12 extension) - Workflow Playbooks (NOT STARTED, do not implement before step docs/gates)

> Scope: one playbook model for BOTH visual and non-visual work. Additive only; Steps 0-12 remain signed off. Do not touch `Plan_Backend.md` rules. No Temporal/LangGraph/Hermes/auto-publish in this phase. Reuse existing auth/owner-scope, DB/jobs/worker, Step 3 approvals/audits, browser/desktop sessions+SSE, KDE workflow capture (screenshots/video), files/signed URLs.

- **Next to follow (workflow correction plan; no new step):** follow `Docs/workflow_correctoin.md` within existing workflow work (Steps 13-16, already present). No new step numbers.
  - [x] **Achieve (Step 14):** contract hardening (2026-12-11): run step states/events persist input/tool/action/output/status/error/startedAt/finishedAt/idempotencyKey; stable `wfr:<run>:<step>` key passed to agent-tool/browser/desktop side-effect calls; runner resumes interrupted running step with same idempotency key; approval action creation deduped per run+step; waiting_approval recovery reconciles already-decided action. Added additive first-class `workflow_step_runs` table/migration `0019_step14_workflow_step_runs.sql` (StepRun model) + API `stepRuns` in run responses + web DTO/UI reads `stepRuns`. API/web/browser-worker typecheck PASS, API build PASS, migration applied. Smokes: Step 14 32/32 PASS, Step 15 17/17 PASS, Step 16 14/14 PASS, Step 11 regression 12/12 PASS (`http://localhost:8799` temp / 8787 where noted).
  - [x] **Achieve (Step 14):** approval pause/resume corrected in code path — approval creates Action and run waits; approve resumes same run/same pending step; deny/cancel recorded; completed steps never rerun; worker recovers waiting_approval run when action already succeeded/denied; side-effect calls carry step idempotency key (browser-worker `/input` now dedupes by `Idempotency-Key`). Smoke proof: Step 14 approval pause/resume PASS. Physical UI sign-off skipped by explicit user instruction (2026-12-11).
  - [x] **Achieve (Step 15):** memory kept separate from execution state (no run/execution state written to memory tables); recording/successful run produces reusable draft playbook version (no auto-publish) — existing Step 15 code path preserved, smoke 17/17 PASS.
  - [x] **Achieve (Step 16):** React Flow shows definition + live run status/step evidence + approve/reject state; execution remains DB+worker runner (`workflow-runs.ts`/jobs) — existing Step 16 code path preserved, smoke 14/14 PASS.
  - **Not required:** new step, rebuild, new agent framework, LangGraph/Temporal now (only if DB+worker proven insufficient), moving execution into React Flow, or `Plan_Backend.md` changes. Physical sign-offs P14-01/P15-01/P16-01 skipped by explicit user instruction (2026-12-11).

### Step 13 - Playbook foundation (signed off 2026-12-07)
- [x] `0013_step13_playbooks.sql` + schema: `playbooks`, `playbook_versions` (owner-scoped, versioned, mixed-step JSON).
- [x] Owner-scoped APIs: `GET/POST /v1/playbooks`, `GET/PATCH/DELETE /v1/playbooks/:id`, `GET/POST /v1/playbooks/:id/versions`, `GET /v1/playbooks/:id/versions/:version`.
- [x] Minimal Workflows UI (`apps/web/src/PlaybooksScreen.tsx`) wired to Workflow nav: create/edit mixed visual+non-visual steps, save version, reload/list.
- [x] Verification: web typecheck PASS; API typecheck/build PASS (`npx --no-install tsc -p apps/api/tsconfig.json --noEmit` exit 0, build exit 0); migration applied; smoke `payload_api/step13/test_step13.py --base-url http://localhost:8787` => 10/10 PASS (2026-12-07).

### Step 14 - Run engine + live history (implemented, pending physical sign-off)
- [x] `0014_step14_workflow_runs.sql` + schema: `workflow_runs`, `workflow_run_events` (owner-scoped, step states, event seq).
- [x] APIs: `POST/GET /v1/playbooks/:id/runs`, `GET /v1/workflow-runs/:id`, `GET /v1/workflow-runs/:id/events` (SSE + `Last-Event-ID` replay), `POST /v1/workflow-runs/:id/cancel`.
- [x] Runner: DB job `workflow.run` handled by existing worker; approval step creates Step 3 `workflow.approval` action and pauses run; approve resumes, deny fails. Mixed step dispatch: api/script/file/condition/approval + limited browser/desktop actions.
- [x] Web: Workflows screen run button, run history, timeline/step states, live event stream.
- [x] Verification: migration applied 2026-12-08; web typecheck PASS; API typecheck/build PASS (fixed `workflow-runs.ts` StepState typing); smoke `python payload_api/step14/test_step14.py --base-url http://localhost:8787` => 21/21 PASS. Regressions: Step 11 12/12, Step 12 12/12, Step 13 10/10 PASS.
- [ ] PENDING (deferred; do later): Physical sign-off P14-01 (run 3-step mixed playbook in UI, live updates, approval pause/resume, reload shows history). Requires manual user UI verification/approval.
- [x] OPEN (2026-12-08): Chat-to-playbook fast path wired. Matched run/playbook command (or exact-ish name) resolves published/latest playbook version via in-memory cache+DB fallback, starts workflow run directly (no LLM planning), pushes run/status card, and polls run status into chat stream (deterministic progress updates). New/unknown tasks still fall back to normal path. Smokes 14/15/16 PASS (2026-12-08).
- [x] OPEN (2026-12-08, closed for code path): Deterministic runner is no-LLM and explicit-fallback. Supported browser/desktop/api/condition/approval steps execute deterministically (0 LLM tokens). Unsupported/under-specified steps now fail with explicit `... (no fake replay)` (unknown kind, missing sessionId/tool input, script/file/unsupported actions). Successful non-chat-fast-path ad-hoc runs (>=2 steps) auto-save as a NEW draft playbook/version (deduped by source playbook+version, no auto-publish) and emit `run.auto_saved_playbook`. Manual/chat "Save as playbook" remains. Evidence: API/web typecheck PASS; API build PASS; `payload_api/step14/test_step14.py` 31/31 PASS (includes auto-save heuristic); Step 15 17/17, Step 16 14/14 PASS (2026-12-08, local API restarted with `--env-file=apps/api/.env`).
- [x] OPEN (2026-12-08, decided): In-memory process cache (Map+TTL) is required/sufficient for current single-instance HelmUI fast lookups; DB remains source of truth. Redis not required now (only if multi-instance/shared cache or restart-persistent cache is needed). Chat fast-path playbook lookup already uses in-memory cache (`cacheGet/cacheSet`, TTL 30s) with invalidation.
- [x] OPEN (2026-12-08, done): Chat same-prompt fast result implemented (in-memory, single-instance). Added `apps/api/src/lib/chat-response-cache.ts` (Map+TTL, 120s, normalized `userId+computeMode+prompt` key) and cache check/return in `POST /v1/chat/runs` (`apps/api/src/routes/chat-v1.ts`) before deterministic/LLM work. Cached only safe completed responses (no-AI scripted fallback; LLM responses with no tool calls and no cards). No side-effect tool/playbook/desktop/browser mutation results cached. DB remains source of truth. Evidence: `npx tsc --noEmit -p apps/api/tsconfig.json` PASS (2026-12-08).

### Step 15 - Record demo -> draft playbook (implemented, pending physical sign-off)
- [x] `0015_step15_workflow_recordings.sql` + schema: `workflow_recordings` (owner/session/status/source/events/evidence/draft link).
- [x] APIs: `POST /v1/workflow-recordings/start`, `POST /v1/workflow-recordings/:id/stop`, `GET /v1/workflow-recordings`, `GET /v1/workflow-recordings/:id`, `POST /v1/workflow-recordings/:id/draft`.
- [x] Capture/converter: desktop records via existing KDE workflow control (`/workflow/start|stop` + `/workflows/:id` artifacts/events) and maps action events to draft desktop steps with evidence refs; browser records from `browser_session_events` window and maps navigate/input/screenshot/read to draft browser steps. Sensitive values redacted. Draft save creates NEW playbook/version (`status=draft`), never auto-publish.
- [x] Verification: migration applied 2026-12-08 (BOM fixed); API typecheck/build PASS; web typecheck PASS; `python payload_api/step15/test_step15.py --base-url http://localhost:8787` => 17/17 PASS. Regressions: Step 11 12/12, Step 12 12/12, Step 13 10/10, Step 14 21/21 PASS.
- [x] Minimal UI: Workflows screen has Record demo -> draft playbook (select desktop/browser session, start/stop recording, recordings list, generate draft -> saves draft version + loads into editor). (2026-12-08)
- [ ] PENDING (deferred; do later): Physical sign-off P15-01 (record simple KDE/browser task, stop, draft appears with evidence, edit/save draft, reload shows saved draft). Requires manual user UI verification/approval.
- [x] OPEN (2026-12-08, lifecycle-complete in-app): Auto-record covers Helm session lifecycle (desktop/browser session create/action/close auto-captures, auto-finalizes draft on close, stale cleanup, skips empty drafts). Successful non-chat-fast-path ad-hoc runs (>=2 steps) auto-save as draft playbooks (no auto-publish).
- [ ] PENDING (deferred; do later/out of app scope): true OS-global/background auto-record outside explicit Helm sessions (needs OS daemon/agent).
- [x] OPEN (2026-12-08, closed with safe fallback): Recording capture maps supported browser/desktop actions to deterministic step inputs where available (desktop control-path, browser navigate/input/read/screenshot, sessionId carried in draft/replay). Remaining unsupported actions are explicit review-required/no-fake-replay failures (safe fallback; no silent fake execution).

### Step 16 - Visual flow + safe manual improvement (implemented, pending physical sign-off)
- [x] Graph API: `GET /v1/playbooks/:id/graph?version=` (owner-scoped nodes by step kind visual/non-visual, edges by dependsOn/order, backendOnly flag). (2026-12-08)
- [x] Safe improvement: `POST /v1/workflow-runs/:id/suggest-fix` (failed run only) creates NEW draft version with `suggestedFix` metadata; does not mutate/publish source version; no permission/approval expansion. `POST /v1/playbooks/:id/versions/:version/publish` explicit publish only. (2026-12-08)
- [x] UI (Workflows screen): version selector/rollback, visual flow strip (visual/backend nodes + dep/order edges + live run status overlay), run timeline outputs/errors, failed-run "Suggest fix (draft)" action, explicit Publish button. (2026-12-08)
- [x] Verification: API/web typecheck PASS; API/web build PASS; `python payload_api/step16/test_step16.py --base-url http://localhost:8787` => 14/14 PASS. Regressions: Step 11 12/12, Step 12 12/12, Step 13 10/10, Step 14 21/21, Step 15 17/17 PASS.
- [ ] PENDING (deferred; do later): Physical sign-off P16-01. Requires manual user UI verification/approval.
- [x] OPEN (2026-12-08): React Flow (@xyflow/react) n8n-style graph added (visual desktop/browser + non-visual api/script/file/condition/approval nodes), ordered edges, drag nodes, connect dependency edges, add/remove node, node detail panel, live run-status overlay colors, "Save graph as new draft" (POST /v1/playbooks/:id/versions, draft only; no auto-publish). Web typecheck PASS (2026-12-08).
- [x] OPEN (2026-12-08): Node details now embed step evidence media/links (recording video/screenshot when present) and show action/input + execution output/error + approval/action IDs + timestamps for run inspection. Web typecheck PASS.

## Workflow next steps (execution engine extension) — PLANNED / NOT STARTED (gate required)

> Source: user-provided plan appended to `Docs/workflow_correctoin.md` (2026-12-11). Do not implement before Step 0 audit/doc gates; preserve existing DB+worker, React Flow, tool registry, approvals, playbook system. No LangGraph/Temporal/new orchestration engine unless justified per locked rules. “Step 0-7” here are workflow-engine extension steps (not Plan_Backend.md Steps 0-12).

### Workflow Step 0 — Establish the current baseline
- [x] Audit (no code changes): chat-to-tool path, tool registry/dispatch, DB+worker, workflow run/step execution, approvals pause/resume, React Flow designer+execution visualization, browser/desktop execution, recording->playbook, memory/conversation persistence. (2026-12-11)
- [x] Deliver: architecture diagram, component inventory, missing capability inventory, dependency map, recommended order. Evidence: `Docs/workflow_step0_baseline_audit.md`. Completion: actual code path understood (code-traced).

### Workflow Step 1 — Make the existing execution engine reliable (COMPLETE, user-approved 2026-12-11)
- [x] Worker heartbeat/job lease, stale-running-job detection/recovery, duplicate-job prevention, concurrent execution protection (code + DB harness). Evidence: `apps/api/src/lib/jobs.ts`, `apps/api/src/lib/worker.ts`, `apps/api/src/lib/workflow-runs.ts`, `payload_api/workflow_step1/reliability_harness.mjs`, `Docs/workflow_step1_reliability_report.md`.
- [x] Per-action idempotency for browser/desktop side effects where supported; safe retry/reconciliation; uncertain-outcome state (never assume external action failed because result not persisted). Evidence: stable workflow step idempotency keys + approval `executing`/`outcome_unknown` guard + workflow-run claim includes `waiting_approval` for missed-resume reconciliation. Browser-worker `/input` and KDE mutating POSTs persist idempotency receipts to disk; containers rebuilt/restarted and health/code-presence verified. User accepted remaining real restart-duplicate external-side-effect chaos gap at gate.
- [x] Tests/evidence: real-DB reliability harness 12/12 PASS (stale reclaim, heartbeat, single claimer, max-attempt fail, stale-running workflow recovery + `step.resumed_after_restart`, duplicate delivery no double-start, enqueue idempotency, approval reconciliation resumes waiting run). Smoke 2/2 PASS. Static/build PASS. Regressions step11/12/14/15/16 PASS. User approved sign-off; real process-kill/uncertain-provider chaos proofs not executed in this session (risk accepted by user). No Temporal/LangGraph.

### Workflow Step 2 — Build the autonomous agent runtime (COMPLETE, user-approved 2026-12-11)
- [x] Gate-prep docs created (no code/schema/routes/migrations): Docs/workflow_step2_runtime_design.md, Docs/steps.md (Workflow Step 2), Docs/test.md (W2-01..W2-06), Docs/approve.md (W2-A01/W2-P01). (2026-12-11)
- [x] Gate cleared by user: Step 1 user-approved; explicit alignment received ("Workflow Step 2 and implement Step 2 only"). (2026-12-11)
- [x] First slice implemented (additive, no LangGraph/Temporal/second tool registry/worker): `agent_runs/agent_run_cycles/agent_run_events` schema + migration `0020_step2_agent_runs.sql` (applied), runtime service `apps/api/src/lib/agent-runtime.ts` (state/budgets/idempotency `ar:<runId>:<cycle>:1`, safe read-only tool allowlist, LLM pick + safe fallback, duplicate/completed-cycle protection), owner-scoped `POST/GET/GET:id/POST:id/cancel /v1/agent/runs` (`apps/api/src/routes/agent.ts`), worker `agent.run` handler (`apps/api/src/lib/worker.ts`). Evidence: tsc/build PASS; temp new-code API smoke 2/2 PASS (`payload_api/workflow_step2/test_workflow_step2.py`); authenticated e2e run completed (`arun_2c52f82aec2e4c0abb98`, 1 cycle, `list_tasks`); real-DB harness 8/8 PASS (`payload_api/workflow_step2/agent_runtime_harness.mjs`). Real process-kill restart chaos not executed; running :8787 must be restarted to load new routes/handler.

### Workflow Step 3 — Build unified approval and security (COMPLETE, user-approved 2026-12-11)
- [x] Gate-prep recorded in Docs/steps.md/Docs/test.md/Docs/approve.md (2026-12-11).
- [x] One approval policy service shared by deterministic workflows and autonomous tasks: `apps/api/src/lib/approval-policy.ts` (kind allowlist, risk/side-effect classification, canonical param-bound hash, expiry, decision evaluation, deny-by-default). Wired into `apps/api/src/routes/actions.ts`, `apps/api/src/routes/agent-tools.ts`, `apps/api/src/lib/workflow-runs.ts`; reuses existing actions/action_audits tables and approval APIs.
- [x] Central permission policy enforced for covered action kinds: exact action+parameter binding/hash, expiry invalidation, approve/reject audit, re-approval on param change (hash mismatch), deny-by-default for unknown kind.
- [x] Integration/evidence: real-DB harness `payload_api/workflow_step3/approval_policy_harness.mjs` 8/8 PASS (hash stability/change/mismatch, expired blocked, side-effect classification, workflow approval resume). API tsc/build PASS.

### Workflow Step 4 — Build the execution router (COMPLETE, user-approved 2026-12-11)
- [x] Gate-prep recorded in Docs/steps.md/Docs/test.md/Docs/approve.md (2026-12-11).
- [x] Explicit mode router implemented (no duplicate deterministic engine): `apps/api/src/lib/execution-router.ts` + `apps/api/src/routes/execution.ts` (`POST /v1/execution/route`, `GET /v1/execution/runs`). Modes: deterministic->existing workflow run, autonomous->existing agent runtime, hybrid->workflow run + autonomous follow-up run. Mode persisted on workflow run input (`executionMode`).
- [x] Evidence: `payload_api/workflow_step4/execution_router_harness.mjs` 6/6 PASS; API tsc/build PASS. Automatic mode selection not added (explicit mode first).

### Workflow Step 5 — Extend React Flow for autonomous execution (COMPLETE, user-approved 2026-12-11)
- [x] Gate-prep recorded in Docs/steps.md/Docs/test.md/Docs/approve.md (2026-12-11).
- [x] Kept deterministic workflow designer; added separate autonomous execution (read-only) panel in `apps/web/src/PlaybooksScreen.tsx` using persisted `/v1/agent/runs` + `/v1/agent/runs/:id` detail.
- [x] Shows agent-chosen cycle/tool actions, status, tool names, redacted inputs/outputs, errors, result, event replay slider; graph rendered from persisted events (no UI action execution).
- [x] Backend redaction added in `apps/api/src/lib/agent-runtime.ts` for sensitive run/cycle/event fields. Evidence: API build PASS; web typecheck PASS.

### Workflow Step 6 — Build the reusable skills system (COMPLETE, user-approved 2026-12-11)
- [x] Gate-prep recorded in Docs/steps.md/Docs/test.md/Docs/approve.md (2026-12-11).
- [x] Extended existing playbooks/recording/skills model (additive): draft procedure skill from successful agent/workflow run with provenance (`draftProcedureSkillFromRun`), validate, controlled dry-run test (no side effects), explicit human approve, publish/version, rollback, disable/deprecate, success/failure tracking.
- [x] Schema/migration: `procedure_skills`, `procedure_skill_versions`, `procedure_skill_runs` (`apps/api/src/db/migrations/0021_step6_procedure_skills.sql` applied). Routes: `/v1/procedure-skills/*`. Agent read-only discovery: `procedure_skills_list` / `procedure_skill_view`.
- [x] No auto-publish/unverified execution. Evidence: API build PASS; `payload_api/workflow_step6/procedure_skills_harness.mjs` 12/12 PASS.

### Workflow Step 7 — Integrate hybrid execution (COMPLETE, user-approved 2026-12-12)
- [x] Gate-prep recorded in Docs/steps.md/Docs/test.md/Docs/approve.md (2026-12-11). Gate cleared/aligned 2026-12-12.
- [x] Hybrid slice complete: agent invokes deterministic workflow (`invoke_playbook`), waits (`waiting_workflow`), receives structured workflow result (`get_workflow_run`), resumes/completes; cancel propagates safely; transitions persisted/auditable. Evidence: `payload_api/workflow_step7/agent_workflow_harness.mjs` 14/14 PASS; `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS.
- [x] Approval pause/resume/cancel/restart-safe guards evidenced by existing workflow/approval/runtime contracts + Step 1/3/7 harnesses. Accepted/unrun gaps: real process-kill restart restore across agent+workflow boundary and real side-effect approval pause/resume chaos proof not executed; no live UI sign-off recorded.
- [x] No new orchestration engine added (reused DB+worker + existing workflow runner + existing agent runtime). Completion: one task safely moves between autonomous and deterministic execution (harness-proven).

### Workflow release gate (COMPLETE, evidence-backed; accepted gaps recorded)
- [x] Deterministic workflow survives worker restart. (Step 1 harness 12/12: stale-running workflow recovery + `step.resumed_after_restart`; Step 14 evidence)
- [x] Autonomous task completes a multi-step objective. (Step 2 harness 8/8; Step 7 harness 14/14)
- [x] Agent inspects tool results and chooses next action. (Step 2/7 runtime cycle/tool selection + persisted events)
- [x] Unauthorized actions blocked. (Step 3 harness 8/8; deny-by-default/param binding)
- [x] Approval pauses/resumes correctly. (Step 1/3/7 harnesses; workflow waiting_approval resume)
- [x] Changed action parameters invalidate previous approval. (Step 3 harness PASS)
- [x] Hybrid task invokes deterministic workflow. (Step 7 harness PASS)
- [x] Workflow failures return to autonomous agent safely. (Step 7 harness: terminal workflow resumes agent)
- [x] Previously approved skills can be reused. (Step 6 harness 12/12)
- [x] Execution history survives refresh/restart. (DB-persisted runs/events/step_runs/agent events; restart-recovery harness evidence; full process-kill chaos gap accepted)
- [x] Duplicate external side effects prevented/reconciled. (idempotency keys + Step 1/7 duplicate-delivery harness evidence; real external side-effect chaos gap accepted)
- [x] Task cancellation stops further actions. (Step 2/7 cancel propagation PASS)

## Workflow next steps (unified builder + execution workspace) — PLANNED / NOT STARTED (gate required)

> Source: user request (2026-12-12, this session). Do not implement before Phase 1 audit + step docs/gates per `implement.md`. Preserve existing DB+worker, React Flow builder, Playbook registry, Workflow Run engine, autonomous agent runtime, approvals, recording APIs. No LangGraph/Temporal/new orchestration engine/new Playbook DB/duplicate registries. Do not execute React Flow nodes inside agent event visualization. No fabricated live events. Auto-record OFF by default; no auto-publish.

- [x] **WU-S1 Shared Playbook provenance (2026-12-12, complete / signed off):** user aligned “implement WU-S1 only”. Added metadata-first provenance helper (`apps/api/src/lib/provenance.ts`) and normalized `provenance` DTO fields for playbooks/versions/workflow runs; manual create/version save stamps `origin=manual`; recording draft stamps `origin=recording` + recording/session refs; run-save/auto-run-save stamps `origin=run_save` + source run/playbook/version refs. Web Saved Playbooks list shows origin label. No engine behavior change, no schema/migration. Evidence: API tsc/build PASS, web typecheck PASS, provenance sanity script PASS. Physical sign-off: WU-S1-P01 PASS (user).
- [x] **WU-S2 Unified execution workspace read model (2026-12-12, complete / user sign-off recorded):** user aligned “implement WU-S2 only” after WU-S1 sign-off. Added additive unified read model in `GET /v1/execution/runs` (`items[]` with distinct agent/workflow kinds, IDs, status, source, linked refs, playbook refs) while keeping existing `agentRuns/workflowRuns/routes` fields; workflow run DTO now exposes `linkedAgentRunId`; agent run DTO exposes `linkedWorkflowRunId`/`source`. Web Playbooks/Autonomous workspace shows unified run list/filter, linked-run navigation, refresh/detail, and start controls (agent run + selected Playbook run) using persisted endpoints; agent/workflow event streams remain separate. No new engine, no migrations, no WU-S3 node-status mapping. Evidence: API tsc PASS, web typecheck PASS, API build PASS; read-only `/v1/execution/runs` shape check PASS; Step 13 10/10 PASS; Step 14 32/32 PASS; Step 16 14/14 PASS. Physical UI sign-off: WU-S2-P01 PASS (user reported completion; specific checks not enumerated).
- [x] **WU-S3 Live Playbook node-status visualization (2026-12-12, complete / user sign-off recorded):** user authorized "start WU-S3". Playbooks UI now overlays persisted workflow run state onto the real saved React Flow graph (node border/color + status/current marker) using `activeRun.stepRuns/stepStates` by step/node ID; timeline shows progress/current step and exposes step output/error/approval action evidence; selecting a run loads that run version graph; active run detail polls while non-terminal and existing SSE refresh remains. Editing graph still only saves playbook definition/version (no run-evidence mutation path added). No backend/schema/migration changes. Evidence: web typecheck PASS, API typecheck/build PASS, web build PASS, Step 13 smoke 10/10 PASS, Step 14 smoke 32/32 PASS, Step 16 smoke 14/14 PASS. Physical UI sign-off: WU-S3-P01 PASS (user reported "verified all good" for graph node-status mapping, live refresh/replay, persisted evidence after refresh, historical run evidence unchanged after edits).
- [x] **WU-S4 Autonomous Chat -> Playbook generation (2026-12-12, complete / user sign-off recorded):** user authorized "sign off and go next WU-S4". Added deterministic chat-v1 fast path (`apps/api/src/routes/chat-v1.ts`) for explicit reusable workflow requests only (e.g. "create/make/build/generate/save ... workflow/playbook for/to/that ..."); it generates validated draft steps, saves Playbook + v1 draft before execution with `origin=autonomous_chat` + source chat refs, returns Playbooks/open/run actions, and blocks duplicates for same normalized request. Ordinary chat does not create playbooks. No auto-publish, no new engine. Evidence: API tsc/build PASS. Temp-API smoke (built dist, port 8799): ordinary chat created 0 playbooks; explicit request created draft playbook v1 (`api,list_tasks`,`api,list_goals`,`approval`) with autonomous_chat provenance; duplicate returned "already exists"; draft runnable via existing run engine (run queued). Step 16 regression 14/14 PASS on main API. Physical sign-off: WU-S4-P01 PASS (user-reported; agent did not observe specific checks).
- [x] **WU-S5 Recording integration (2026-12-12, code complete / sign-off pending):** user authorized "go ahead" after WU-S4 sign-off. Changes: auto-record default OFF (`schema` default false, `isAutoWorkflowRecordingEnabled` reads pref default false, web store respects saved pref/toggle instead of forcing off, `/v1/me` preferences return actual pref). Recording remains explicit start/stop endpoints; manual draft generation stamps recording provenance on playbook+version (`origin=recording`, `sourceRecordingId`, createdBy). Auto-record finalize draft metadata also includes recording provenance fields. Workflow runs copy playbook/version provenance into run input so run DTO/workspace shows recording provenance; `/v1/execution/runs` items include provenance. No auto-publish, no new engine, no WU-S6. Evidence: API tsc PASS, web typecheck PASS, temp API smoke PASS (default pref false; explicit recording start/stop/draft -> draft playbook v1 `origin=recording` + sourceRecordingId; run via existing engine queued with recording provenance visible in workspace item/run DTO). Pending: WU-S5-P01 physical sign-off.

## AEX — Unified Agent and Workflow Execution Visualization (planned, gated)

> **Status (2026-12-13):** AEX-S1 COMPLETE (docs/planning only). No application source code, schema/migration, API behavior, worker/job, or test-file changes made. Existing Agent Execution Graph remains unchanged. **Only AEX-S2 is currently authorized for implementation** (after explicit "implement AEX-S2 only" alignment). AEX-S3..AEX-S7 are planned but NOT authorized.

### 1. Objective
Every Playbook execution must be visible inside the existing `Autonomous execution (read-only)` interface, regardless of whether the Playbook was created through:
1. Manual React Flow Builder.
2. Autonomous Chat.
3. Desktop/Browser Recording.

### 2. Non-negotiable architecture rules
- Agent Runtime and Workflow Run Engine remain separate.
- Agent Run IDs, cycles and events remain separate from Workflow Run IDs, step runs and events.
- The UI selects which persisted execution to display. It must not merge execution identities or event histories.
- The existing event-derived Agent Execution Graph must remain unchanged in appearance, behavior, data source, controls and read-only functionality.
- Preserve its existing `Execution graph (from events)` label and `agentGraph` rendering path.
- Do not replace React Flow, Temporal or either execution engine.
- Do not introduce duplicate event infrastructure.
- Do not fabricate progress, events, evidence or outcomes.
- Workflow execution must load the exact saved Playbook version associated with the selected run using `playbookId` and `playbookVersion`.
- Map persisted workflow step states/events to the correct saved node/step IDs.
- Unmapped steps must appear in a separate `Unmapped execution events` section.
- Historical runs must retain their original graph even after a Playbook is edited.

### 3. Complete implementation roadmap

**AEX-S1 — Architecture investigation and planning**  
Status: COMPLETE.
- Existing architecture inspected.
- Agent and Workflow execution paths identified.
- Safe implementation approach documented.
- No source-code changes.

**AEX-S2 — Execution selection and state foundation**  
Status: COMPLETE (code, 2026-12-13) — AEX-S3 NOT authorized.
- Added Agent Run / Workflow Run selection inside existing Autonomous execution interface (default Agent Run).
- Preserved existing `agentGraph` useMemo + `Execution graph (from events)` rendering path unchanged; agent mode still renders same event-derived graph.
- Added separate selected execution kind/ID state (`execKind`, `selectedWorkflowRunId`) without merging agent/workflow IDs/events.
- Workflow Run selection loads persisted workflow run via existing `/v1/workflow-runs/:id` + existing workspace/run loaders; shows read-only workflow run details/step states placeholder (no workflow graph render yet).
- Preserved history/navigation/linked-run refs (workspace selection, linked agent<->workflow buttons).
- No backend, DB, schema, engine, polling/SSE infrastructure changes.
- Evidence: `cd apps/web && npx tsc --noEmit -p tsconfig.json --pretty false` PASS. No live UI/API physical verification (API 8787 not running).

**AEX-S3 — Workflow Execution Canvas**  
Status: COMPLETE (code, 2026-12-13) — AEX-S4 NOT authorized.
- Workflow Run selection in Autonomous execution card renders saved Playbook version graph (`/v1/playbooks/:id/graph?version=`) for the exact run `playbookId + playbookVersion` (not latest).
- Nodes/edges come from saved graph; step states overlaid by exact `stepId` match from persisted `stepRuns||stepStates`.
- Read-only node selection shows step input/output/error/approval action/timestamps/evidence where present.
- Unmapped persisted step runs/events are listed in separate "Unmapped execution events/steps" section (not attached to wrong node).
- Missing graph/version/errors handled with explicit UI message; no fabricated nodes/status/output.
- Agent graph path (`agentGraph` / Execution graph from events) unchanged. No backend/schema/engine/polling infrastructure changes.
- Evidence: web `tsc --noEmit` PASS. No live UI/API run (API 8787 not running).
- Load the selected Workflow Run.
- Retrieve its exact saved Playbook version.
- Render the original saved React Flow nodes and edges.
- Preserve original dependencies and execution order.
- Map actual persisted step states to the correct nodes.
- Display Pending, Running, Waiting Approval, Succeeded, Failed, Skipped and other actual supported statuses.
- Display actual inputs, outputs, errors, approval information, evidence and timestamps.
- Display unmapped execution events separately.
- Keep the canvas read-only.

**AEX-S4 — Live execution and historical recovery**  
Status: COMPLETE (code/static, 2026-12-13) — AEX-S5 NOT authorized.
- Reused existing workflow SSE (`watchRun` -> `/v1/workflow-runs/:id/events`, server supports Last-Event-ID/reconnect) and existing 2s active-run polling; no new polling/SSE infrastructure.
- Polling now also refreshes workspace list; terminal runs no longer keep an unnecessary SSE open; SSE `done` closes stream.
- Selection recovery: persisted selected execution kind/run IDs/selected workflow step in localStorage (`helm.aex.selected`) and restored on mount via existing `openWorkflowRunById`/`loadAgentRun` (run detail carries exact `playbookVersion`; graph loads by that version).
- Preserved selected workflow node state across refreshes/updates; avoided stale loadRun overwriting a different selected run.
- Agent graph/agent run behavior and Recording Timeline unchanged.
- Evidence: `cd apps/web && npx tsc --noEmit -p tsconfig.json --pretty false` PASS. No live API/browser runtime verification (API 8787 not running).
- Reuse existing SSE and polling.
- Update nodes from persisted execution events.
- Preserve selected node and graph state during refresh.
- Support page refresh and browser restart.
- Support running, completed, failed, cancelled and historical executions.
- Avoid duplicate polling or event infrastructure.

**AEX-S5 — Integrate all creation sources**  
Status: PLANNED / NOT AUTHORIZED.
- Verify Manual Builder, Autonomous Chat and Desktop/Browser Recording all produce Playbook runs visible in the same Workflow Execution Canvas.
- Preserve provenance.
- Preserve Playbook version references.
- Preserve recording timeline separately.
- Do not create separate visualization implementations for each source.

**AEX-S6 — Agent and Workflow relationship**  
Status: PLANNED / NOT AUTHORIZED.
- Verify Agent Run visualization remains unchanged.
- Support navigation between linked Agent Runs and Workflow Runs.
- Preserve separate IDs, events, statuses and histories.
- When an Agent Run invokes a Playbook, show the relationship without merging the two execution records.

**AEX-S7 — Full regression and acceptance**  
Status: PLANNED / NOT AUTHORIZED.
- Verify Manual-created Playbook execution.
- Verify Chat-created Playbook execution.
- Verify Recording-created Playbook execution.
- Verify successful execution.
- Verify failed execution.
- Verify approval pause and resume.
- Verify retry history.
- Verify historical Playbook version.
- Verify live updates.
- Verify refresh and restart recovery.
- Verify Agent graph preservation.
- Verify linked Agent and Workflow Runs.
- Verify no fabricated events or incorrect node mapping.

### 4. Mandatory implementation gates (every AEX slice)
1. Inspect the existing code and relevant callers.
2. Document the intended changes and affected files.
3. Check alignment with the locked implementation rules.
4. Obtain explicit authorization for that slice.
5. Implement only the authorized slice.
6. Run relevant tests, typechecks and builds.
7. Record actual evidence and any failures.
8. Update the relevant documentation.
9. Report completed work, skipped tests, limitations and risks.
10. STOP and wait for explicit authorization before starting the next slice.

Do not interpret approval of the overall roadmap as permission to implement every slice.

### 5. Current authorization
- AEX-S1: complete.
- AEX-S2: authorized as the next coding slice (implementation still requires explicit "implement AEX-S2 only" alignment).
- AEX-S3 through AEX-S7: planned but not yet authorized.

### 6. AEX-S1 audit evidence (code-inspected, no live UI/API execution)
- Agent graph (must remain unchanged): `apps/web/src/PlaybooksScreen.tsx` `agentGraph` useMemo builds nodes/edges only from `agentEvents`/`agentCycles` (~407-461); panel label `Execution graph (from events)` (~734); read-only ReactFlow (~743-747); data from `/v1/agent/runs` + `/v1/agent/runs/:id` (`routes/agent.ts`, `lib/agent-runtime.ts`).
- Workflow/playbook data already exists: `/v1/playbooks/:id/graph?version=` (`routes/playbooks.ts`) returns saved nodes/edges by step order/dependsOn; `/v1/workflow-runs/:id` returns run + `stepRuns`/`stepStates` (`routes/workflow-runs.ts`, `lib/workflow-runs.ts`); `/v1/workflow-runs/:id/events` SSE; `/v1/execution/runs` unified read model (`routes/execution.ts`) returns distinct agent/workflow items + linked refs.
- Current UI gap: unified workspace list can select workflow run, but workflow is rendered in builder/runs timeline overlay (`baseGraph` + `activeRun`) and **not** inside the Autonomous execution card. Autonomous execution card always renders `agentGraph` only.
- No git proof of prior agent-graph data-path removal; recent commits `f5b1bae` (introduced panel), `c7069e5` (visual/layout only), `1f60cbd` (workspace/delete-agent-run additions) keep agent graph event-derived.

### 7. Proposed smallest backward-compatible architecture (for AEX-S2/S3 planning)
- No new backend engine, no DB/schema migration, no merged event model.
- AEX-S2: frontend-only selection/state foundation in `PlaybooksScreen.tsx`; default agent; keep `agentGraph` path unchanged.
- AEX-S3: workflow selected => load saved Playbook graph for `activeRun.playbookId + activeRun.playbookVersion`, overlay persisted `stepRuns/stepStates` by step/node ID in a read-only graph inside same card; unmapped steps shown separately. Reuse existing workflow polling/SSE.
- Exact likely files: `apps/web/src/PlaybooksScreen.tsx` (primary), maybe `apps/web/src/api.ts` type-only; no planned backend/schema changes.

### 8. Definition of completion
AEX is complete only when all three Playbook creation sources can execute through the existing Workflow Run Engine and display their actual saved graph, persisted step states, execution events, approvals and evidence inside the existing Autonomous execution interface, while the original Agent Execution Graph remains unchanged.

## Planned (post-Step-16 extension) - Skills + Helm Safety Sentinel (NOT STARTED, do not implement before step docs/gates)

> Scope: add Helm-owned skills (instruction packages) and Helm Safety Sentinel (scan before install/enable/load). Additive only. Do not touch `Plan_Backend.md` rules. No arbitrary script/binary execution from skills. Skills grant no permissions/tools and cannot bypass owner-scope or Step 3 approvals. Desktop/agent-desktop remains session-scoped.

### Step 17 - Safety Sentinel + read-only skills MVP (implemented, sign-off on hold)
- [x] Gate/docs prepared and implementation completed (2026-12-09). Physical sign-off P17-01 on hold.
- [x] Skill package (read-only MVP): `skills/*/SKILL.md` (frontmatter `name`,`description`; optional `version`,`tags`,`tools`,`source`) + bounded text resources only. Rejects malformed YAML, unknown types, binaries/executables, symlinks, path traversal, oversize. (`apps/api/src/lib/skills.ts`)
- [x] Helm Safety Sentinel (static, no execution): discover -> ingest/hash (SHA-256) -> parse/validate -> scan -> score/report. Detects prompt-injection/override, secret exfil/credential theft, dangerous shell/download/exec, obfuscation, traversal/control chars. Decision `approved|warning|blocked|quarantined`; default deny on parse/scan error/high-risk.
- [x] Loader gate: bundled/local allowlisted source only (MVP). Only Sentinel-approved skills listed/loaded; no ClawHub/git/URL install in MVP.
- [x] Agent tools/API (owner-scoped): `skills_list` / `skill_view` wired through Step 11 registry (`apps/api/src/routes/agent-tools.ts`). Approved-only, bounded, Zod-validated, no side effects, no Step 3 bypass; content marked untrusted.
- [x] Audit/provenance: JSON scan report metadata persisted to `apps/api/.data/skill-scans/` (source/hash/files/findings/score/decision/scanner version/time). No secret content logged.
- [x] Verification: API typecheck/build PASS; web typecheck PASS; `payload_api/step17/test_step17.py` => 17/17 PASS (benign allowed; malicious blocked: injection, exfil, shell/download, base64 obfuscation, traversal, binary; auth/404/validation/no-leak). Evidence in `Docs/test.md`/`Docs/book-apr.md`. Physical sign-off P17-01 pending (on hold).

### Step 18 - Controlled install/enable + hardening (implemented, sign-off on hold)
- [x] Gate: Step 17 implemented + Step 18 docs prepared before code (2026-12-09: `Docs/steps.md` Step 18, `Docs/test.md` S18, `Docs/approve.md` A18/P18).
- [x] Controlled install/enable (MVP): additive migration `0016_step18_skill_management.sql` + schema `skill_scans`/`skill_installations`; owner-scoped APIs `POST /v1/skills/scan`, `POST /v1/skills/install`, `POST /v1/skills/:id/approve|enable|disable`, `GET /v1/skills`, `GET /v1/skills/scans`; allowlisted bundled source only; blocked/quarantined cannot install/enable; warning requires manual approval before enable; installed disabled by default.
- [x] Lifecycle hardening (MVP): rescan recorded per scan/install; changed hash/decision clears enabled/approval; CSRF/rate-limit/auth/owner-scope/Zod/redacted errors; no script execution/remote fetch/Step 3 bypass. (No separate UI added.)
- [x] Verification: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/api db:migrate` PASS; `python payload_api/step18/test_step18.py --base-url http://localhost:8787` => 17/17 PASS (includes Step 17 regression 17/17 PASS).
- [ ] PENDING: Physical sign-off P18-01 on hold (user will sign off after testing).

## Step 17 - Skills + Helm Safety Sentinel (read-only MVP, post-Step-16 extension) - implemented, sign-off on hold (2026-12-09)
- [x] Gate/docs prepared before implementation: Step 17 plan added to `Docs/steps.md` (17.1-17.8), tests S17-01..S17-09 added to `Docs/test.md`, approve slots A17/P17 added to `Docs/approve.md`.
- [x] Implemented (read-only MVP): `apps/api/src/lib/skills.ts` (bundled/local allowlisted loader + static Safety Sentinel scan/score/decision + JSON scan report metadata to `apps/api/.data/skill-scans/`); Step 11 agent tools extended with `skills_list` + `skill_view` (approved-only, bounded, Zod-validated, no side effects, no Step 3 bypass) in `apps/api/src/routes/agent-tools.ts`; safe bundled demo skill `skills/helm-safe-demo/SKILL.md`.
- [x] Verification: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/web typecheck` PASS; `python payload_api/step17/test_step17.py --base-url http://localhost:8787` => 17/17 PASS; regression `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS.
- [ ] PENDING: Physical sign-off P17-01 on hold (user will sign off after testing).

## Step 19 - Agent identity customization (name/avatar/POV/chat commands) - implemented, sign-off on hold (2026-12-09)
- [x] Gate/docs prepared before implementation (2026-12-09): scope = Helm identity parity (pov + custom avatar/data-image URL, settings UI, /name /avatar + natural-language name/avatar change, prompt uses saved identity). P14-P18 sign-offs remain on hold.
- [x] Implemented: additive migration `0017_step19_agent_identity.sql` (`agent_identities.pov`, avatar widened to text); API identity/me return+validate `pov` and safe avatar preset/`http(s)`/`data:image`; chat system prompt uses saved name/tone/POV (`apps/api/src/routes/chat-v1.ts`); web identity settings add POV + image URL/data-image upload + live avatar preview (`apps/web/src/AgentScreens.tsx`, `ui.tsx`, `types.ts`); chat supports `/name`, `/avatar`, natural-language name/avatar changes and shows agent name in `/status`/`/whoami` (`apps/web/src/Chat.tsx`).
- [x] Verification: `pnpm --filter @helm/api db:migrate` PASS; `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/web typecheck` PASS; `python payload_api/step19/test_step19.py --base-url http://localhost:8787` => 8/8 PASS; regression `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS.
- [ ] PENDING: Physical sign-off P19-01 on hold (user will sign off after testing).












## Step 20 - Live interactive browser (Playwright + CDP + SSE stream MVP) - IMPLEMENTED (MVP, smoke PASS; P20 pending 2026-12-10)
- [x] Gate/docs prepared before implementation (2026-12-09).
- [x] Implemented (MVP): Playwright owns `brs_*` lifecycle; `apps/browser-worker` attaches CDP and uses `Page.startScreencast` (JPEG) + SSE `GET /sessions/:id/stream`; API adds owner-scoped auth SSE proxy `GET /v1/browser/sessions/:id/live`; web `BrowserCardInline` renders live frames with screenshot fallback and sends click/scroll/text/key input via `POST /v1/browser/sessions/:id/input` (`actor:'human'`) when take-control is active. No WebRTC; no Chrome DevTools MCP.
- [x] Static checks PASS (2026-12-10): `tsc -p apps/api/tsconfig.json --noEmit` (exit 0), `tsc -p apps/browser-worker/tsconfig.json --noEmit` (exit 0), `pnpm --filter @helm/web typecheck` PASS.
- [x] Smoke PASS (2026-12-10, isolated temp stack): `python payload_api/step20/test_step20.py --base-url http://localhost:18797` => `ok:true`, `live.ready:true`, `live.frame:true`, `input:ok`, `unauth:401` (temp API :18797 + temp browser-worker :18796, strong WORKER_TOKEN). 
- [ ] PENDING: manual UI evidence on restarted normal stack + physical sign-off P20-01. Main `:8787` API process was old code during smoke (returned 404 for `/live`) and was not restarted by agent.




### Workflow Step 7 (2026-12-12)
- [x] `align Workflow Step 7 and implement Step 7 only` gate cleared (2026-12-12).
- [x] Agent runtime hybrid integration (`apps/api/src/lib/agent-runtime.ts`): `waiting_workflow` status, explicit hybrid allowlist (`invoke_playbook`, `get_workflow_run`), workflow start -> waiting, structured workflow result follow-up, resume via `resumeAgentRunAfterWorkflow()`, cancel propagation to linked workflow.
- [x] Workflow integration (`apps/api/src/lib/workflow-runs.ts`, `apps/api/src/routes/workflow-runs.ts`): terminal workflow states resume parent agent run; cancel route resumes parent agent.
- [x] Agent route accepts `mode/source` (`apps/api/src/routes/agent.ts`).
- [x] Verification: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS (exit 0). `payload_api/workflow_step7/agent_workflow_harness.mjs` 14/14 PASS.
- [x] User approved Step 7 closeout/commit+push (2026-12-12). Accepted/unrun gaps: real process-kill restart restore across agent+workflow boundary and real side-effect approval pause/resume chaos proof not executed; no live UI sign-off recorded.


## Workflow build guardrails (upcoming workflows)
- Performance: fast/smooth/low-latency execution for every workflow; no lag in chat/execution/charting windows. Flag latency hotspots during build and report them with mitigation options.
- Rust-oriented hot paths: prefer Rust/WASM/sidecar for CPU-heavy charting/parsing/processing windows where it materially reduces latency; keep interfaces additive and fallback-safe.
- Low token usage: minimize prompt/context/tool payload per task; avoid loading full documents into LLM context; prefer bounded retrieval/structured state.
- Token visibility: display token usage consumed per task/run/step in execution charts/UI when work executes (input/output/total when available; mark unknowns explicitly).
- Live interactive execution: show real backend work in progress (step-by-step status/events/logs/evidence) via existing SSE/job/run streams and CopilotKit or equivalent UI; no fake progress.


## Email Management MVP (chat-controllable) - FINISHED (marked by user request, 2026-12-15)

> Scope: one usable Email Management workflow using existing Helm architecture. Digital Document MVP frozen. No new DB/queues/agent runtimes/orchestration engines. No real email sends. Docs/Plan_Backend.md untouched. Do not claim unverified actions as complete.
> Status note: marked finished by explicit user request on 2026-12-15; recorded runtime E2E/Step 7/DB/browser verification gaps remain in Docs/test.md and Docs/approve.md.

### Existing capabilities to reuse
- [x] Gmail connect/sync/read: pps/api/src/routes/connections.ts, pps/api/src/routes/mail.ts, pps/api/src/lib/sync-jobs.ts, mail_messages/mail_drafts.
- [x] Agent tools: search_email, 
ead_email, draft_email, approval-gated send_email (pps/api/src/routes/agent-tools.ts).
- [x] Approval/send safety: pproval-policy.ts (email.send high-risk), executors.ts (idempotent, no resend on unknown, provider message ID, delivery unconfirmed).
- [x] Tasks infra: pps/api/src/routes/tasks.ts + task events/activity.
- [x] UI/store: Mail screen/detail/compose/review + store wiring.

### Missing functionality (MVP checklist)
- [x] Draft management: list drafts, reopen draft, update existing draft (API + UI). Evidence: `GET /v1/mail/drafts/:id` + draft list/patch routes present; `payload_api/email/test_email_management_e2e.mjs` PASS on `http://127.0.0.1:8787` (create/reopen/update same draft, list contains updated same draft once). UI wired in Mail/EmailSheet/store (browser click-through not re-recorded this pass).
- [x] Email triage: read/unread + label/archive controls in UI and agent tool. Evidence: mail PATCH route + `triage_email` tool present; E2E PASS (read mail, triage mail patch unread/label). UI controls present (browser click-through not re-recorded this pass).
- [x] Email -> task follow-up: create task from email with mailId/threadId/subject evidence (UI + agent tool). Evidence: `create_task` tool present; E2E PASS (`create task from email`, task created with mailId).
- [x] Chat-controllable agent tool parity (existing agent runtime): `list_mail`, `list_drafts`, `get_draft`, `update_draft`, `triage_email`, `create_task` (bounded, owner-scoped). Evidence: registered in `apps/api/src/routes/agent-tools.ts`; E2E exercised tool endpoints (`search_email`, `create_task`) and mail/draft flows PASS.
- [x] End-to-end chat-to-agent-tool test: sync/list/search/read/triage/draft-reopen/create-task/propose email.send awaiting_review; verify no send/delivery events. Evidence: `BASE_URL=http://127.0.0.1:8787 node payload_api/email/test_email_management_e2e.mjs` => 15/15 PASS (2026-12-15).
- [x] Docs evidence updated (steps.md, test.md; approve.md left unchanged/no sign-off).

### Exact implementation sequence
- [x] 1. Update roadmap/docs gate.
- [x] 2. API: add GET /v1/mail/drafts/:id (reopen); keep existing list/create/patch; no schema change.
- [x] 3. Agent tools: add `list_mail`, `list_drafts`, `get_draft`, `update_draft`, `triage_email`, `create_task`; allow safe read-only tools in agent runtime.
- [x] 4. Web: drafts tab real list/reopen/update, triage controls, create-task-from-email; minimal store/api/types.
- [x] 5. Tests: Step 7 regression + new Email E2E (chat-to-agent-tool path), no real send.
- [x] 6. Record evidence in steps.md/test.md/implement.md; approve.md unchanged (no sign-off).

### Files expected to change
- [x] Docs/implement.md, Docs/steps.md, Docs/test.md (approve.md unchanged/no sign-off)
- [x] apps/api/src/routes/mail.ts
- [x] apps/api/src/routes/agent-tools.ts
- [x] apps/api/src/lib/agent-runtime.ts
- [x] apps/web/src/api.ts, apps/web/src/store.tsx, apps/web/src/Screens.tsx, apps/web/src/Details.tsx, apps/web/src/types.ts (as needed)
- [x] payload_api/email/test_email_management_e2e.mjs

### Acceptance criteria
- [x] EWF-1/EWF-2 intact; Step 7 passes. Evidence: `python payload_api/step7/test_step7.py --base-url http://localhost:8787` => 6/6 PASS (2026-12-15).
- [x] Drafts listed/reopened/updated.
- [x] Email triaged read/unread/label/archive.
- [x] Follow-up task created from email with mailId/threadId/subject context.
- [x] Chat/agent tools perform workflow; email.send approval-gated; action awaits review; no provider send/delivery events. Evidence: Email E2E PASS (direct send blocked 409 approval_required; action awaiting_review; no execution; no send/delivery side-effect audit events).
- [x] Digital Document MVP unchanged. Evidence: `python payload_api/step10/test_step10.py --base-url http://localhost:8787` => 17/17 PASS (2026-12-15).

### Testing requirements
- [x] `python payload_api/step7/test_step7.py --base-url http://localhost:8787` => 6/6 PASS (2026-12-15).
- [x] `node payload_api/email/test_email_management_e2e.mjs` (BASE_URL=http://127.0.0.1:8787) => 15/15 PASS (2026-12-15).
- [x] Evidence recorded (this file + test.md/steps.md). No real email send.

### Deferred
- [ ] Bulk ops, advanced threading, sync pagination/delta, UI redesign, draft deletion (unless required), real Gmail send proof, background auto-triage.
## Digital Document Workflow 1 — Intake & Upload (2026-12-15, authorized)
- Status: code-complete for Workflow 1 scope; runtime E2E/regressions PASS on isolated rebuilt API (8791) + isolated Docker PG; normal 8787 runtime not restarted (stale tsx process) so 8787 path not re-verified.
- Implemented (smallest complete): repaired broken `apps/web/src/Screens.tsx` FilesScreen JSX and completed upload UI using existing `POST /v1/files/upload` (no new route). Supports digital PDF/TXT/MD/JSON only (client allowlist + ext/mime guard). Shows upload state and file processing states (`queued/processing/succeeded/failed`) plus meaningful errors (including scanned-PDF unsupported reason). `Details.tsx` FileSheet shows processing status/error. `store.tsx` maps `metadata.processing`; `types.ts` adds `Artifact.processing`.
- Preserved: existing file list/detail/delete/move/fill flows, existing document-processing pipeline/evidence search, owner isolation, no OCR/PaddleOCR, migration 0023 untouched, no DOCX/XLSX, no `Plan_Backend.md`/`approve.md` sign-off.
- Evidence: web typecheck/build PASS; API typecheck/build PASS; `payload_api/docproc/test_e2e_digital.mjs` PASS on 8791; `payload_api/docproc/test_scanned_pdf_regression.mjs` PASS on 8791; Step 10 17/17 PASS on 8791. Manual browser click-through pending.
## Workflow 1 status (final verification pass, 2026-12-15)
- Code: upload UI repaired (`apps/web/src/Screens.tsx`), processing states/errors shown, FileSheet status shown (`apps/web/src/Details.tsx`), upload uses existing `/v1/files/upload` (`apps/web/src/store.tsx`), bounded Files refresh added (poll `/v1/files` every 2s only while queued/processing files exist; max 20 attempts; safe catch; stops on terminal/unmount). No new worker/polling service/orchestration.
- Runtime: stale 8787 API (missing `document.process` handler) safely restarted via normal `pnpm --filter @helm/api dev` after no running/queued jobs observed. Normal 8787 E2E+scanned regression+Step 10 PASS.
- Evidence: see Docs/test.md DDM1-F01..F09 / DDM1-V* and Docs/steps.md 2026-12-15 entries.
- Not signed off: Docs/approve.md unchanged; manual browser sign-off still required.
## Workflow 2 - Document Classification (2026-12-15, SIGNED OFF)
- Status: SIGNED OFF by explicit user request in chat (2026-12-15). See `Docs/approve.md` `DDM-WF2-SIGNOFF`.
- Reused existing `detectDocument()` and existing `metadata.detection`/classification metadata; no redetect API/UI, no classification history, no DB/migration, no detector version/timestamp fields, no OCR/migration 0023 activation.
- Web: Files cards/detail show classification label, confidence, reasons/signal, and unsupported/uncertain notes. DOCX/XLSX wording is "detected only; extraction not supported in this slice" (not marked supported extraction).
- API (minimal independent fix): filled-copy now computes detection from copied bytes and stores neutral processing metadata (`not_processed`, `filled_copy_not_processed`) to avoid stale copied processing state; fill behavior/response unchanged otherwise.
- Tests: Workflow 2 classification script PASS 12/12; Workflow 1 docproc E2E PASS 12/12; scanned regression PASS 4/4; Step 10 17/17 PASS; web/api typecheck+build PASS.
- Caveat: cross-user isolation cannot be proven via dev-session (same local user identity); route-level owner scoping/unauth/unknown-file checks pass. Automated Playwright evidence (not human click-through). No Workflow 3 implementation started.

## Workflow 2 Reopen � Business document type classification (docs aligned, revised; implementation NOT STARTED)
- Requested 2026-12-15 by user: reopen WF2 only. Target=business document type (invoice/bank statement/GST return/ITR/balance sheet/ledger/audit report; not file format). Runtime=Node.js. Method=`all-MiniLM-L6-v2` embeddings + cosine similarity vs reference descriptions; no extension/manual rules. Fallback=`Unknown` on insufficient confidence/text extraction failure/model unavailable; never guess; no OCR.
- Revised plan (per user instruction): (1) chunk long documents (no silent truncation) and aggregate chunk-level semantic evidence; (2) no invented confidence thresholds � validate on labelled examples, measure accuracy/false classifications/confusion, then select/document decision rule (fail closed to `Unknown` if insufficient evidence); (3) tests expanded to realistic/similar/confusable/ambiguous-multi-doc/unrelated/same-type-across-formats cases; (4) strict separation preserved between WF2 technical file detection and additive semantic business-document classification.
- Plan recorded in `Docs/steps.md` and evidence gate in `Docs/test.md`. Existing WF2 signed-off detection/processing behavior must remain untouched.
- Awaiting explicit user approval to start coding. No code/schema/deps/tests changed yet for this addendum.

## Workflow 2 Reopen � semantic business-classification persistence fix (verified, not signed off) (2026-12-15 10:52:17 +05:30)
- Fixed: detectAndEnqueueDocumentProcessing() now persists additive usinessClassification for supported and unsupported/scanned/image paths (fail-closed unknown + reason). markDocumentProcessingFailed/Succeeded() merge additive file metadata atomically (ileMetadata) so classification/detection survive status updates. 	oPublicFile() exposes top-level detection and usinessClassification (matches web store). Fill-copy recomputes semantic classification from copied bytes/text via classifyForDetection(); no stale copy.
- Evidence: DB rows show scanned PDF has unknown 	ext_unavailable_scanned_pdf + failed scanned_pdf_not_supported_slice_2; digital PDF has invoice + succeeded. API persistence test 26/26 PASS. WF2 semantic validation 17/17 PASS. Regressions PASS: digital E2E, scanned regression, WF2 technical classification, Step 10 (17/17). Typecheck/build PASS (API+web).
- Limits/not done: no OCR/WF3; mixed/scanned extraction still blocked by design; no Playwright/manual browser click-through; no approve.md sign-off.

## Workflow 3 (Information Extraction) � scanned-PDF OCR merge fix verified (2026-12-15, signed off)
- Fixed (committed 423de3b): `extractDigitalPdfToMarkdown()` rejects binary/control-garbage �digital� text (`isUsableDigitalPageText`); PDF OCR merge selects OCR text for invalid digital pages and preserves page order/provenance/hash/warnings (`page_*_ocr_preferred_over_invalid_digital`). Mixed/scanned routing uses usability (not char-count-only). Deterministic regression: `payload_api/docproc/test_extraction_merge_regression.ts` 6/6 PASS.
- Verified on running local API 8787 (PaddleOCR-VL healthy, env-configured): real scanned image-PDF fixture (`scanned_invoice_small.pdf`, image-only, expected tokens) uploaded => processing `succeeded`, `markdownGenerated=true`, extractor `slice3-paddleocr-vl-pdf-mixed-v1`, markdown contains `TAX INVOICE`/`INV-2026-0091`/`1050.00 AED`; persisted derivative has OCR `resultHash`+`remoteJobId`+`submissionId`+`modelVersion`+`pipelineVersion` and `sourceHash`; semantic business classification `invoice` (score 0.44431). `payload_api/docproc/test_scanned_pdf_regression.mjs` PASS with real fixture token assertions (6/6) and default fallback PASS (5/5).
- Regressions PASS (2026-12-15): API typecheck PASS; digital E2E `payload_api/docproc/test_e2e_digital.mjs` PASS (12/12, BASE_URL 8787); scanned regression PASS; WF2 technical `test_workflow2_classification.mjs` PASS (12/12); WF2 semantic `test_workflow2_business_classification.ts` PASS (17/17); Step 10 `python payload_api/step10/test_step10.py --base-url http://localhost:8787` PASS (17/17).
- Status: **Signed off** by explicit user request (2026-12-15), recorded in `Docs/approve.md` (DDM-WF3-SIGNOFF). Remaining workflows after WF3: WF4 search/retrieval, WF5�10 per `Docs/workflow_correctoin.md` (not started/verified).

## Workflow 4 - Document Search & Retrieval (BASIC) � signed off (2026-12-15)
- Scope: owner-scoped basic search over processed markdown derivatives (ile_derivatives kind=markdown, succeeded). Added shared helper pps/api/src/lib/document-search.ts; GET /v1/files/search?q=&limit=&fileId= returns evidence snippets + sourceRef + sourceHash + score; agent tool search_document_evidence reuses helper. Basic Files UI search input/cards in pps/web/src/Screens.tsx.
- Evidence: pnpm --filter @helm/api typecheck PASS; pnpm --filter @helm/web typecheck PASS; 
ode payload_api/docproc/test_workflow4_search.mjs PASS (8/8: auth 401, upload+process, search hit with sourceRef/sourceHash/snippet, no-match empty, fileId filter, unknown fileId empty). Regressions PASS: 	est_e2e_digital.mjs, 	est_scanned_pdf_regression.mjs, 	est_workflow2_classification.mjs, Step 10 17/17.
- Status: **Signed off** by explicit user request (2026-12-15), recorded in Docs/approve.md (DDM-WF4-SIGNOFF). Caveat: no manual browser click-through; cross-user isolation limited by dev-session same-user model (route/DB owner-scope enforced). Next: WF5 Document Comparison (not started; requires step-doc alignment/gate before implementation).


## Workflow 5 - Document Comparison (BASIC) — verified (2026-12-15, pending sign-off)
- Scope: owner-scoped deterministic comparison of two processed markdown derivatives. Added `apps/api/src/lib/document-compare.ts`; `POST /v1/files/compare` (`leftFileId`,`rightFileId`,`maxChanges`) returns diff summary + sourceHash provenance + changed lines. Files UI adds basic compare card (left/right selectors + result).
- Evidence: `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/web typecheck` PASS; `node payload_api/docproc/test_workflow5_compare.mjs` PASS (8/8: auth 401, compare result with changed summary+sourceHash+changes, same-file 400, missing file 404). Regressions PASS: WF4 search 8/8, Step 10 17/17.
- Status: implemented/verified (automated). Not signed off. WF6 next per priority list (after sign-off).

## Domain 6 (Real Estate) — UI design prototype adoption (2026-12-15, in progress)
- User asked to replace current design with `Docs/real estate/helmui_design_prototype.html` for Real Estate workspace.
- Gate: steps/test entries added. Implementing visual/structure replacement in web app (no backend/schema/API changes). Not signed off.

## Harness 2 — self-improvement loop for procedure skills (2026-12-16, verified, autonomy rule)
- [x] Method from Harness² (google-research/harness2): Propose -> Probe -> Compose per task, plus lessons carried across tasks. Own TypeScript implementation: `apps/api/src/lib/harness2.ts`.
- [x] Practice mode: read-only tools run; data-changing tools are simulated, never executed. Behavior score: working step +1, failing -1, unguarded change -0.5, repeated read -0.25.
- [x] Editors: fix_unknown_tool, guard_side_effects, dedupe_steps, drop_failing_step, plus llm_rewrite when an LLM key is set (its output is only a proposal and is probed like the rest).
- [x] Adopt only if strictly better than the original: new draft version, validated + controlled-tested; goes live only after human approve + publish. Improvement evidence stored as `procedure_skill_runs` status `harness2` (no new tables/migration).
- [x] Loop: a failed skill run queues `harness2.improve`; skipped while an earlier Harness 2 draft awaits review. Lessons (`GET /v1/procedure-skills/harness2/lessons`) order the next run's edits.
- [x] API: `POST /v1/procedure-skills/:id/improve` {version?, k?}.
- Evidence: `Docs/test.md` H2-01. Not done: no UI panel yet; workflows (playbooks) are not yet improved by Harness 2, only procedure skills.

## Workflows: Harness 2, auto-runner, audit record, KDE shell gate (2026-12-16, verified, autonomy rule)
- [x] Governance: desktop `bash` steps (shell on the KDE machine) pause for approval like `script`.
- [x] Harness 2 for playbooks (`apps/api/src/lib/harness2-playbooks.ts`): practice probe (structural checks; read-only api tools execute; desktop/browser/script/file/email simulated), editors fix_unknown_tool, fix_broken_dependency, guard_side_effects, add_wait_before_ui_step (real desktop failure -> wait step; browser -> retry; marked needsRealRun), dedupe_steps, drop_failing_step, llm_rewrite. Adopts a draft version; human publishes. Auto-queued after a failed step; recorded as run event `harness2.improvement`; lessons shared with skills.
- [x] Auto-runner (`apps/api/src/lib/playbook-schedule.ts`): `PUT /v1/playbooks/:id/schedule {everyMinutes|null}`; worker runs the latest PUBLISHED version (trigger `schedule`), skips unpublished playbooks; no chat, no model calls.
- [x] Audit record: `GET /v1/workflow-runs/:id/audit` (trigger, requester, version, ordered run + approval timeline, step results, approvals, model usage 0 for deterministic runs).
- [x] UI (Workflows): Auto-run button, Improve (Harness 2), Audit panel with download. Version numbers allocated at insert time (fixes race between automatic and manual improvements; also for procedure skills).
- Evidence: `Docs/test.md` WF-H2-01. Not verified here: real KDE desktop and browser-worker execution (not available in this sandbox).

## Hachi H1 — AI resilience, spend caps, untrusted content, network guard, chat shell approval (2026-12-16, verified, autonomy rule)
- [x] Resilient AI calls (`apps/api/src/lib/ai.ts` `aiComplete`): timeout `AI_TIMEOUT_MS`, SDK retries `AI_MAX_RETRIES`, fallback model `LLM_FALLBACK_MODEL` on provider-side errors; used by chat, legacy chat, agent runs, Harness 2 (skills + playbooks).
- [x] Spend caps + ledger: table `ai_usage` (migration 0025); caps per turn / thread / user-day (`AI_*_TOKEN_CAP`, 0 disables); chat stops with a message, HTTP 429 `budget_exceeded`; `GET /v1/me/ai-usage`.
- [x] `/api/chat` legacy proxy requires login (was open).
- [x] Untrusted-content wrapping (`lib/untrusted.ts`): browser, desktop, email, document-evidence, website and skill tool output reaches the model as `untrusted_content` data + system rule.
- [x] Network guard (`lib/net-guard.ts`): http(s) only, no localhost/private/link-local/metadata (DNS-resolved), redirects re-checked; wired into track_website, file URL import, browser-worker `/sessions` + `/navigate`, desktop open_url / desktop session start. `NET_GUARD_ALLOW_PRIVATE=true` for local LAN testing. Desktop xdg-open URL now single-quoted for bash (was JSON-quoted, `$()` could expand).
- [x] Chat desktop `bash`/`launch` create a `desktop.command` approval action (review card) instead of running; executor runs it via KDE control after Approve.
- [x] Docs: README install steps, `.env` key table, features list; `apps/api/.env.example` lists every key; docker-compose passes the AI safety keys; root `.env.example` no longer carries an LLM key.
- Migration rule: a new migration's journal `when` must be the current time (later than every branch's last migration), or Drizzle skips it on databases that already ran a newer entry.
- Evidence: `Docs/test.md` HACHI-H1. Not verified here: a live LLM fallback switch (no second provider in sandbox) and approved desktop commands on a real KDE desktop.

## Core C1 — shared platform for every domain (2026-12-16, user: "Cover all"; autonomy rule)
Built once on `Developement` only. User 2026-12-16: "only we will focus on development branch no pushing to other branch" then "Keep sync for future not for now": the Auto-sync rule stays; it is not run for this step. Domains can later plug in via `apps/api/src/domains/*.ts`.
- [x] C1.1 Live step events: chat emits `tool.started` / `tool.completed` (name, plain summary, ok, ms); saved in `chat_run_events`.
- [x] C1.2 Sources: each run records the files/records/URLs its tools used (`run.sources` event).
- [x] C1.3 Plan -> run -> progress: system rule + `show_plan` (progress card with steps) for multi-step jobs.
- [x] C1.4 Approvals for every side effect: unchanged rule; new core tools write only internal records.
- [x] C1.5 Check engine (`lib/checks.ts`): CSV/table checks `duplicates`, `match`, `missing`, `outliers`; domain packs add checks; `POST /v1/checks/run`, tool `run_check`.
- [x] C1.6 Findings store (table `findings`): severity, evidence, status, history; `/v1/findings`; tool `record_finding`; checks can record findings.
- [x] C1.7 Document builder: sections + findings + sources -> HTML file in Files (print to PDF); `POST /v1/documents`, tool `build_document`.
- [x] C1.8 Job trail: `GET /v1/runs/:id/trace` (steps, sources, approvals, cards, tokens).
- [x] C1.9 Alerts: `GET /v1/alerts`, live and derived from records (approvals waiting, failed/finished runs, open high findings, budget near cap); stored notifications stay at `/v1/notifications`.
- [x] C1.10 Batch playbook runs: `POST /v1/playbooks/:id/run-batch {inputs[]}`.
- [x] C1.11 Usage per job: `ai_usage.run_id`; `GET /v1/me/ai-usage?groupBy=purpose|thread|run`.
- [x] C1.12 Domain packs (`lib/domain-packs.ts`): id, label, AI instructions, checks; `GET /v1/domains`.
- [x] CopilotKit (user: "continue with copilotkit"): `/api/copilotkit` requires login + AI spend caps; CopilotKit actions/readables for checks, findings, notifications and run trace.
- [x] Developement UI: step trail + sources under chat answers; notifications bell count. Domain UIs unchanged.
- Tests: `payload_api/core_c1/test_core_c1.py`; evidence in `Docs/test.md` CORE-C1.
- Also fixed: CopilotKit never answered (Express strips the mount path, runtime 404'd every request) and the web asked for a non-existent agent "helm"; the web now turns Copilot on only when the signed-in info call succeeds. CopilotKit telemetry defaults off.
- Not verified here: the step trail, bell alerts and Copilot bubble in a real browser (the browser run was stopped by the user); Copilot tokens are budget-checked but not written to `ai_usage`.
- Next (proposed, not approved): Copilot only on Findings/Files/Workflow runs/Activity with per-screen actions; remove the hand-off actions.

## P1 — AI pointer: chat controls the Helm app like a mouse (2026-12-16, user request; Developement only)
User: "create a motion-dev mouse pointer and do setting that controls my apps like a mouse through chat in all windows and mobile".
- [x] Chat tool `control_app` (steps: open screen, click, type, scroll, point) -> `pointer` card; the browser carries the steps out.
- [x] Animated pointer (Motion library) glides to each target, shows a click ripple, then acts; works on every screen, sheets and mobile (touch-dot style).
- [x] Safety: the pointer never presses Approve/Deny/Send/Delete/Pay/Sign out or anything inside an approval card; it stops and says so. Only acts inside the Helm tab.
- [x] Setting (Apps -> Settings): AI pointer on/off and speed; when off, steps still run without animation.
- [x] Outside the Helm app (other OS windows) stays with the existing approval-gated desktop control.
- [x] Fix found while testing (old bug, not from P1): chat runs sent with thread id `main` were saved under the literal id `main`, and the web store only matched real ids, so after pressing the Chat nav new messages vanished until reload. Fix: API stores under the resolved main thread id; web treats `main` as the main thread alias; migration 0027 moves rows saved under `main` to each user's main thread (nothing dropped).
- Tests: pointer smoke in browser (Playwright, desktop + iPhone 13) and live chat runs; evidence in `Docs/test.md` P1. No separate API test: `control_app` is only reachable through an LLM run, so the refusal is evidenced from the stored run events.
- Not done: physical sign-off by the user (pending).


## S1 — Computer safety (browser + KDE desktop) (2026-12-16, user: "Ok do it"; Developement only)
Gap items 1, 2, 3, 4, 6 from the computer review.
- [x] Risky clicks need approval: browser clicks whose element label says Submit/Pay/Confirm/Approve/Transfer/File/Send/Delete/Sign out… pause as a `computer.click` approval (browser worker reads the label at the click point and refuses without `confirmed`); desktop clicks must name their target and risky targets pause the same way. Approved clicks run once via the executor.
- [x] No typing into terminals: agent type/key (and agent-desktop type/fill/press) are refused when the active desktop window is a terminal; shell work goes through the approval-gated `bash`. Applies to chat and playbook desktop steps. Human actions are not affected.
- [x] Desktop user has no sudo by default (init script removes it; `KDE_ALLOW_SUDO=true` keeps it).
- [x] Desktop egress guard: the desktop user's processes cannot reach private/link-local/metadata networks (iptables owner rule, needs `NET_ADMIN`; `KDE_EGRESS_GUARD=false` turns it off, `KDE_EGRESS_ALLOW` adds CIDRs).
- [x] Per-run limits for computer tools: at most 40 browser/desktop actions and 10 minutes per chat run, and the same action repeated 3 times in a row is stopped.
- Tests: `payload_api/computer_s1/check_computer_s1.mts` (real browser worker + Playwright page, fake KDE control API, executor, playbook gate, limits) 34/34; sudo and egress scripts run in this sandbox with a throwaway `abc` user. Evidence in `Docs/test.md` S1.
- Not run: the KDE image itself (its download host is blocked in this sandbox) and a live LLM chat on the browser/desktop. Physical sign-off pending (user).
- Shortcut: desktop x/y clicks are judged by the label the AI names (`target`); upgrade: read the accessibility element at x,y.

## Workflow 4 - Document Search & Retrieval (BASIC) � signed off (2026-12-15)
- Scope: owner-scoped basic search over processed markdown derivatives (ile_derivatives kind=markdown, succeeded). Added shared helper pps/api/src/lib/document-search.ts; GET /v1/files/search?q=&limit=&fileId= returns evidence snippets + sourceRef + sourceHash + score; agent tool search_document_evidence reuses helper. Basic Files UI search input/cards in pps/web/src/Screens.tsx.
- Evidence: pnpm --filter @helm/api typecheck PASS; pnpm --filter @helm/web typecheck PASS; 
ode payload_api/docproc/test_workflow4_search.mjs PASS (8/8: auth 401, upload+process, search hit with sourceRef/sourceHash/snippet, no-match empty, fileId filter, unknown fileId empty). Regressions PASS: 	est_e2e_digital.mjs, 	est_scanned_pdf_regression.mjs, 	est_workflow2_classification.mjs, Step 10 17/17.
- Status: **Signed off** by explicit user request (2026-12-15), recorded in Docs/approve.md (DDM-WF4-SIGNOFF). Caveat: no manual browser click-through; cross-user isolation limited by dev-session same-user model (route/DB owner-scope enforced). Next: WF5 Document Comparison (not started; requires step-doc alignment/gate before implementation).


## Workflow 5 - Document Comparison (BASIC) — verified (2026-12-15, pending sign-off)
- Scope: owner-scoped deterministic comparison of two processed markdown derivatives. Added `apps/api/src/lib/document-compare.ts`; `POST /v1/files/compare` (`leftFileId`,`rightFileId`,`maxChanges`) returns diff summary + sourceHash provenance + changed lines. Files UI adds basic compare card (left/right selectors + result).
- Evidence: `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/web typecheck` PASS; `node payload_api/docproc/test_workflow5_compare.mjs` PASS (8/8: auth 401, compare result with changed summary+sourceHash+changes, same-file 400, missing file 404). Regressions PASS: WF4 search 8/8, Step 10 17/17.
- Status: implemented/verified (automated). Not signed off. WF6 next per priority list (after sign-off).

## Domain 2 (Small Business) - Workspace UI and landing page (2026-12-22)
- Real Estate screens replaced by the Small Business workspace and landing page; existing assistant, harness, computer/browser and playbook features kept. No backend/schema/API change.
- Evidence: `Docs/test.md` (same heading). Status: implemented, automated checks pass. Not signed off (pending user).

## Domain 2 (Small Business) - Shared core updates and fixes (2026-12-22)
- `Developement` core updates and the general Real Estate branch fixes added to Small Business; message channels left out. Migration `0028_web_push`.
- Evidence: `Docs/test.md` (same heading). Status: implemented, automated checks pass except those listed there. Not signed off (pending user).

## Domain 2 (Small Business) - Client channels with approval (2026-12-22)
- Client channels added (`lib/channels.ts`, `routes/channels.ts`, migration `0029_client_channels`).
- Evidence: `Docs/test.md` (same heading). Status: implemented, automated checks pass with a fake provider. Not signed off (pending user).

## Domain 2 (Small Business) - Full AI agent backend (2026-12-24)
- Slices A, B and C of `Docs/sb-ai-agent-backend-implementation-plan.md`: lead agent, 12 business workflows (S1-S12), 25 lead workflows (L1-L25), AI phone call, voice notes, live voice agent, Salesforce and Zoho, map, observability, self-improvement, feedback, settings and reset. Migration `0030_sb_agent_backend`. No UI change.
- Every message, call and CRM update still needs approval. The source branch sends some by itself; this one does not.
- Evidence: `Docs/test.md` (same heading). Status: implemented, automated checks pass with fake providers. Not signed off (pending user).
