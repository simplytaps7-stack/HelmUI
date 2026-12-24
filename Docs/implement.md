# Helm Backend Implementation Reference

> **Assistant rule:** On every new session, read `implement.md`, `book-api.md`, `steps.md`, and `test.md` first. Then report: "I remember everything" and summarize current step/status from these files. Always update `implement.md` and `book-apr.md` when work changes. Mark items ✅ only when completed and verified.
> **Strict pre-work rule:** Before doing anything, read `implement.md` first and follow its rules/doc roles/step flow. Never jump into implementation by yourself. Do not create code, schema, migrations, routes, tests, or tracker updates for a step before the required step documents are prepared and the work is aligned to the current approved step.
> **Session-start command:** When user says "read implement.md", read `implement.md`, `book-api.md`, `test.md`, and `Plan_Backend.md`; follow session-start rule: report "I remember everything", summarize current backend status, and tell the next step from `Plan_Backend.md` to execute, referencing `steps.md` for step-wise implementation details, `test.md` for verification checks, and `implement.md` for what is finished.
> **Rules lock:** Treat all rules in `implement.md` as read-only by default. Never change/add/remove/reword rules automatically. Only modify rules when I explicitly ask you to change rules; otherwise follow them exactly as written.
> **Plan source:** `Plan_Backend.md` (repo root) is the original backend implementation plan/order of execution. **Never change anything inside `Plan_Backend.md` unless the user explicitly says ok.** `implement.md` tracks progress/status/memory; `book-api.md` tracks API-level status/verification (`book-apr.md` renamed; keep name in sync); `steps.md` contains step-wise implementation details; `test.md` contains test/checklist cases for implemented work; `approve.md` records physical/user sign-off evidence.
> **Future/readiness source:** `Docs/future_plan.md` is planning/readiness (not implementation evidence). Real-estate lead-to-deal roadmap: §13 / §13.8-13.10 (RE-L2D-0..6 + module map + voice/tech).
> **Real-estate/lead source set (must stay aligned):** `Docs/real estate/realestate_planning.md` (workspace lens) -> `Docs/real estate/agent.md` + `broker.md` (role/sections) -> `Docs/real estate/lead/README.md` (rules/non-negotiables) -> `lead/agent|broker/lead_journey.md` + `lead/agent|broker/workflows.md` (A1-A14/B1-B15 flow/catalog) -> `lead/lead_chat.md` (chat execution UX) -> `lead/Helm_Real_Estate_Lead_to_Deal_Implementation_Plan.md` (+docx) (master execution plan §15.3). Visual refs: `lead/Lead_Visual_Journey_Agent_and_Broker.doc`, `lead/*/lead_visual_journey.html|Lead_Journey_Visual.doc`, `real estate/helm-*-complete.html`.
> **Workflow correction source (follow):** `Docs/workflow_correctoin.md`. Apply its workflow-architecture corrections only within existing workflow Steps 13-16 (no rebuild, no new steps). Keep React Flow as definition/view only; DB+worker deterministic runner executes; approvals pause/resume same run; no duplicate side effects.
> **Autonomy grant (user-authorized rule change, 2026-12-20):** User granted the assistant exclusive rights to edit `implement.md` rules and standing autonomy while coding: prepare step docs, implement, test, record evidence, update trackers and proceed to the next planned phase without asking for approval between steps. User can interject any time. Sign-off is recorded only from user instruction (including user-directed sign-off sweeps); never fabricated.
> **Lead product autonomy policy v2 (user decision, 2026-12-20):** Lead-to-deal workflows have no approval clicks; Helm executes external sends, assignment, follow-ups, campaigns, bookings and stage updates itself behind automatic guardrails (consent/opt-out/DNC, quiet/business hours, frequency caps, dedupe/idempotency, no resend on unknown outcome, AI disclosure, human handoff, kill switch, full audit). Data rules still block bad states (Won needs evidence, lost needs reason). Only remaining human gate: publishing self-improvement changes to production. Canonical text: `Docs/real estate/lead/lead_chat.md` §1.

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

## Domain workspace baseline (active: Tax Notice)
- Domain source of truth: `Docs/Tax_notice/tax_notice_response_reply.md` (master workflow WU-01..WU-16) + `Docs/Tax_notice/tax_notice_planning.md` + HTML UI refs in same folder.
- Current product slice in code: `apps/web/src/tax/*` (landing + notice workspace: register, case workbench, rule-check draft/rebuild, CA review/approval) saving to `/v1/tax/notices` (TN-3..6 ✅ 2026-12-21: investigation/strategy checkpoint, reconciliation, legal verification (G5), server draft + validation, CA approve/return loop with case chat and versions, submission with acknowledgement, follow-up/linked notices, firm roles (G4), case assistant chat dock — evidence `Docs/book-api.md` TN-3..6, `Docs/test.md` TN-07..17/19/21/22; physical UI sign-off pending; TN-2 ✅ 2026-12-21: evidence required/matched/verified per issue + client upload link (G6), evidence `Docs/book-api.md` TN-2, `Docs/test.md` TN-04..06/21; TN-1 ✅ 2026-12-21: notice upload/paste -> extract -> CA checkpoint -> case with issue rows, evidence `Docs/book-api.md` TN-1, `Docs/test.md` TN-01..03; TN-0 ◐ 2026-12-21: storage/API/owner scope + G1 memory recall + G2 retention + G3 reset verified; tax case chat retention, legal + submission fields pending TN-2..TN-5; evidence `Docs/book-api.md` TN-0, `Docs/test.md` TN-00/18/19/20). Physical UI sign-off: not yet.
- CA approval flow (user decision 2026-12-21): CA approves -> accepted/locked -> submission; not approved -> CA gives the task to AI in the case chat -> AI re-verifies or redrafts -> rule check/rebuild -> back to CA; repeat until approved (versioned rounds, flag after 3). Spec: `Docs/Tax_notice/tax_notice_response_reply.md` WU-14; test TN-14b. Prototype today has the redraft path only ("Request changes & rebuild" with an instruction); case chat + re-verify path planned in TN-4/TN-5.
- Next implementation target (per WU plan): WU-01..WU-13 first complete vertical slice on one realistic Section 142(1) notice, then WU-14/WU-15, then WU-16/reuse for GST & other IT notices.
- Legacy RE plans/assets are archived under `Docs/Tax_notice/deck/ARCHIVED_RE_DECK.md` and RE doc references in trackers are historical unless explicitly reactivated.


## ✅ Step 4 - Ideas (Plan_Backend.md §4) — signed off (2026-12-06)
- ✅ Ideas list/refresh/accept/dismiss (`/v1/ideas...`) with persisted, owner-scoped records and task creation on accept. Smoke 11/11 PASS. Signed off by user.

## ✅ Step 5 - Goals (Plan_Backend.md §5) — signed off (2026-12-06)
- ✅ Goals CRUD + milestone toggle/status transitions (`/v1/goals...`). Smoke 11/11 PASS. Signed off by user.


## ✅ Step 6 - Apps / Connections (Connections-only, Composio) (Plan_Backend.md §6)

**Completed:** Connections-only Step 6 slice (user-approved deviation 2026-12-05: skip Step 4/5, Composio connector layer, Connections only, dev-session risk accepted). Helm-owned catalog/connect/disconnect/status/capabilities for Gmail + Google Calendar via Composio; no raw Composio end-user search; no Memory CRUD. Physically signed off by user 2026-12-05 ("successfully connected composio", Step 6/7/8 completed).

**Verified 2026-12-05:**
- `pnpm --filter @helm/web typecheck` PASS; `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/api build` PASS.
- `pnpm --filter @helm/api db:migrate` PASS (`0004_step6_connections.sql`; BOM fix applied to migration/journal during implementation).
- `python payload_api/step6/test_step6.py --base-url http://localhost:8791` => 7 PASS, 0 FAIL, 0 SKIP (dev session, catalog 3 items gmail/calendar/computer, list shape, start-connect explicit `composio_not_configured` when env missing, unsupported provider 400, missing delete 404).
- Manual negatives: invalid callback state -> 400 `invalid_state`; two-dev-session owner-scope cross-user delete -> 404 and owner row preserved; owner disconnect -> 200 then repeat -> 200.
- Live Composio: API key + Gmail/Google Calendar auth config IDs verified in same Composio project; link-create API returned 201 redirect for both providers; user confirmed Gmail+Google Calendar connected in Apps. Running API check: `google-gmail status=connected externalAccountId present`, `google-calendar status=connected externalAccountId present`.

**Deferred by plan (not Step 6 blockers):** Step 1 Google Sign-In (connections currently owned by dev-session auth, accepted risk); Step 7/8 full product UX beyond sync/connect smoke; Memory/identity breadth beyond existing Step 1 identity; optional `/v1/connections/:id/refresh`; Composio remote revoke on disconnect.

- ✅ `GET /v1/connections/catalog?query=` (Helm-supported catalog; no raw Composio catalog passthrough)
- ✅ `GET /v1/connections` (owner-scoped)
- ✅ `POST /v1/connections/:provider/start` (Composio link / local computer connect; explicit config errors)
- ✅ `GET /v1/connections/:provider/callback?state=...` (state/expiry/provider/ownership validation; redirect to Apps)
- ✅ `DELETE /v1/connections/:id` (owner-scoped disconnect; idempotent status)
- ✅ Additive schema/migration: `connections`, `connection_auth_states`
- ✅ Apps UI wired (catalog/search/connect/disconnect/status/callback params)

## ✅ Step 7 - Mail (Plan_Backend.md §7)

**Completed:** Minimal Composio-backed mail slice on Step 6 connections (user-approved Step 6-8 deviation). Mail sync/read/draft persistence via Helm APIs; direct send blocked and send side effect requires Step 3 approved action path. Physically signed off by user 2026-12-05.

**Verified 2026-12-05:**
- `python payload_api/step7/test_step7.py --base-url http://localhost:8793` => 6 PASS, 0 FAIL, 0 SKIP (dev session, mail list, draft create/patch, direct send blocked 409 `approval_required`, sync explicit not-configured when env missing).
- Live (after Composio connected): `POST /v1/mail/sync` => 200 `{"ok":true,"count":20}` via running API.
- Code fix applied during live verification: Composio execution switched from `/actions/{tool}/execute` to v3 `/tools/execute/{tool}` with `user_id` + `connected_account_id` (fixed 404). `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/api build` PASS.

**Deferred by plan (not Step 7 blockers):** Rich mail UI polish/threading, attachment workflows beyond existing file flows, full Gmail coverage, production token/session hardening (Step 12), broader automated live-provider assertions.

- ✅ `GET /v1/mail` (owner-scoped list/filter)
- ✅ `GET /v1/mail/:id` / `PATCH /v1/mail/:id`
- ✅ `GET/POST/PATCH /v1/mail/drafts...` (Helm-owned draft persistence)
- ✅ `POST /v1/mail/sync` (Composio Gmail fetch; explicit config/connect errors)
- ✅ `POST /v1/mail/send` blocked (`409 approval_required`) — send only through approved Step 3 action execution
- ✅ Additive schema/migration: `mail_drafts`, `mail_messages` (`0006_step7_8_mail_calendar.sql`)

## ✅ Step 8 - Calendar (Plan_Backend.md §8)

**Completed:** Minimal Composio-backed calendar slice on Step 6 connections (user-approved Step 6-8 deviation). Event sync/read via Helm APIs; direct create/mutation blocked and calendar side effects require Step 3 approved action path. Physically signed off by user 2026-12-05.

**Verified 2026-12-05:**
- `python payload_api/step8/test_step8.py --base-url http://localhost:8793` => 4 PASS, 0 FAIL, 0 SKIP (dev session, events list, direct create blocked 409 `approval_required`, sync explicit not-configured when env missing).
- Live (after Composio connected): `POST /v1/calendar/sync` => 200 `{"ok":true,"count":0}` (sync succeeded; no events returned by provider in tested range).
- Same Composio v3 execute fix as Step 7 (`/tools/execute/{tool}`, `user_id`, `connected_account_id`). `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/api build` PASS.

**Deferred by plan (not Step 8 blockers):** Rich calendar UI/range controls polish, event create/update/delete UX wiring beyond action approval path, recurrence/full Google Calendar coverage, broader live-provider assertions.

- ✅ `GET /v1/calendar/events?from=&to=` (owner-scoped)
- ✅ `GET /v1/calendar/events/:id`
- ✅ `POST /v1/calendar/sync` (Composio Google Calendar fetch; explicit config/connect errors)
- ✅ `POST /v1/calendar/events` blocked (`409 approval_required`) — mutations only through approved Step 3 action execution
- ✅ Approved action executor wired for `calendar.create|update|delete` (Composio; explicit outcome when not configured)
- ✅ Additive schema/migration: `calendar_events_cache` (`0006_step7_8_mail_calendar.sql`)

## ✅ Step 9 - Browser / Agent Computer (Plan_Backend.md §9) — completed and physically signed off (2026-12-03)

**Completed:** Browser/computer session APIs (list/create/detail/control/observe/screenshot/close/delete/stream) and frontend wiring. User approved order deviation (Step 9 before Step 4) and physically signed off 2026-12-03.

**Verified 2026-12-03:**
- `pnpm --filter @helm/api typecheck/build` PASS; `pnpm --filter @helm/web typecheck` PASS.
- `python payload_api/step9/test_step9.py --base-url http://localhost:8788` => 23/23 PASS, 0 WARN, 0 FAIL (temp API on 8788 because 8787 occupied).
- Covered: browser/desktop create/list/detail/owner-scope/control take+return/stream/delete, browser delete idempotent, desktop observe+action(wait), browser hydration, legacy `/v1/computer/session` + `/v1/computer/actions` compatibility.
- User physical sign-off PASS (`approve.md` P9-01..P9-05).

**Notes (resolved 2026-12-06):** desktop screenshot endpoint and POST `/close` coverage confirmed/accepted; DELETE/stream also covered. Legacy Step 2 computer stubs retained deprecated (compatibility only).

- ✅ GET/POST `/v1/browser/sessions`, GET/POST/DELETE/stream/action endpoints
- ✅ GET/POST `/v1/computer/sessions`, GET/POST/DELETE/stream/action endpoints
- ✅ GET `/v1/browsers/:id` hydration
- ✅ Frontend session UI wired

## ✅ Step 10 - Files / Documents (Plan_Backend.md §10) — signed off (2026-12-06)

- **Started/completed implementation:** 2026-12-06 (user confirmed `ok 10`, deviation accepted). User sign-off: chat "10 sign up and finish it" (2026-12-06).
- **Implemented (local-first):** `files` schema + migration `0007_step10_files.sql` (journal patched, BOM fixed); `apps/api/src/lib/file-storage.ts`; real routes `GET/POST/PATCH/DELETE /v1/files*` (list/detail/content/fields/upload/import/fill/delete/folder-patch) in `apps/api/src/routes/files.ts`; real `/v1/files/:id` hydration in `apps/api/src/routes/hydration.ts`; minimal web wiring in `api.ts/store.tsx/Details.tsx/Screens.tsx` (upload, delete button, folder/group UI, move-to-folder).
- **Verified 2026-12-06:** `pnpm --filter @helm/web typecheck` PASS; `npx tsc --noEmit` (apps/api) PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/api db:migrate` PASS. `python payload_api/step10/test_step10.py --base-url http://localhost:8796` => **15/15 PASS** pre-delete/folder; after delete/folder addition `python payload_api/step10/test_step10.py --base-url http://localhost:8787` => **17/17 PASS** (adds patch-folder + delete-file checks). Live API smoke also confirmed upload/folder move/list/delete/404.
- **Notes:** Local-first only (filesystem bytes, metadata folder). No S3/signed URLs (deferred Step 12). PDF fill creates metadata/byte copy (no rich PDF field rendering engine).

## ✅ Step 11 - Agent Tools -> Backend Capability Mapping (Plan_Backend.md §11) — signed off (2026-12-06)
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

## Docs map (tracked by implement.md) — complete flow

**Bigger goal:** HelmUI = chat-first AI operations workspace. Real-estate domain (active): Agent/Broker lead-to-deal end-to-end (capture -> dedupe/qualify -> assign -> respond/follow-up -> viewing/offer -> verified close). Same engine, role-aware views; lead actions (external sends included) run autonomously behind automatic guardrails (Autonomy policy v2); no "done" without verified evidence.

**Flow (how files work together):** `Plan_Backend.md` (order) + `future_plan.md` (roadmap/readiness) -> domain plan (`real estate/realestate_planning.md` + lead master plan) -> role/journey/workflow/chat docs -> implementation control (`implement.md`) -> step detail (`steps.md`) -> API status (`book-api.md`) -> tests/evidence (`test.md`) -> user sign-off (`approve.md`) -> consolidated snapshot (`Docs/status.md`).

| Doc | Purpose | Lead-linked | Status |
|---|---|---|---|
| `Docs/implement.md` | Implementation control/memory/rules/status | Yes | Active (this file) |
| `Docs/status.md` | Consolidated snapshot: implemented/planned/backlog (Hachi/Harness2/Memory/Lead) | Yes | Active snapshot |
| `Docs/Plan_Backend.md` | Original backend order (read-only unless user ok) | Indirect | Stable/read-only |
| `Docs/future_plan.md` | Future/readiness + RE lead-to-deal roadmap §13/13.8-13.10 | Yes | Active planning |
| `Docs/steps.md` | Step-wise implementation details | Indirect (backend) | Active |
| `Docs/test.md` | Verification checklist/evidence | Indirect | Active |
| `Docs/book-api.md` | API status/verification | Partial (no lead API rows yet) | Active |
| `Docs/approve.md` | Physical/user sign-off evidence | Yes (when signed) | Active log |
| `Docs/real estate/realestate_planning.md` | RE workspace sections + lead execution pointer | Yes | Active |
| `Docs/real estate/agent.md` | Agent role/sections + lead activity/chat controls | Yes | Active |
| `Docs/real estate/broker.md` | Broker role/sections + lead activity/chat controls | Yes | Active |
| `Docs/real estate/lead/README.md` | Lead index + MVP/non-negotiables | Yes | Active |
| `Docs/real estate/lead/agent/lead_journey.md` | Agent lead journey (flow) | Yes | Active |
| `Docs/real estate/lead/agent/workflows.md` | Agent workflows A1-A14 + autonomy/approval | Yes | Active |
| `Docs/real estate/lead/broker/lead_journey.md` | Broker lead journey (flow) | Yes | Active |
| `Docs/real estate/lead/broker/workflows.md` | Broker workflows B1-B15 + autonomy/approval | Yes | Active |
| `Docs/real estate/lead/lead_chat.md` | Chat `/workflow` + real-time stepper/approval/audit UX | Yes | Active |
| `Docs/real estate/lead/Helm_Real_Estate_Lead_to_Deal_Implementation_Plan.md` | Lead master execution plan (phases/gates/acceptance/module map §15.3) | Yes | Active master plan |
| `Docs/real estate/lead/Helm_Real_Estate_Lead_to_Deal_Implementation_Plan.docx` | Same plan (docx) | Yes | Keep aligned with .md |
| `Docs/real estate/lead/Lead_Visual_Journey_Agent_and_Broker.doc` | Combined visual journey | Yes | Visual ref |
| `Docs/real estate/lead/agent/lead_visual_journey.html` / `Lead_Journey_Visual.doc` | Agent visual refs | Yes | Visual ref |
| `Docs/real estate/lead/broker/lead_visual_journey.html` / `Lead_Journey_Visual.doc` | Broker visual refs | Yes | Visual ref |
| `Docs/real estate/helm-agent-workspace-complete.html` | Agent workspace UI ref | Yes | Reference |
| `Docs/real estate/helm-broker-principal-complete.html` | Broker workspace UI ref | Yes | Reference |
| `Docs/real estate/helm-landing-and-login.html` | Landing/login UI ref | Yes | Reference |
| `Docs/real estate/helmui_design_prototype.html` | Design prototype ref | Yes | Reference |
| `Docs/workflow_correctoin.md` | Workflow architecture correction (Steps 13-16) | Substrate | Active rule |
| `Docs/workflow_step0_baseline_audit.md` | Workflow baseline | Substrate | Audit ref |
| `Docs/workflow_step1_reliability_report.md` | Workflow reliability | Substrate | Audit ref |
| `Docs/workflow_step2_runtime_design.md` | Workflow runtime design | Substrate | Audit ref |
| `Docs/workflwo_creat.md` | Workflow creation notes | Substrate | Ref |
| `Docs/document_intelligence_b1_b2_plan.md` | Document intelligence B1/B2 plan | No (separate) | Separate plan |
| `Docs/app.md` | Legacy/broad app context | No | Legacy ref |
| `Docs/working_api.md` | Legacy API notes | No | Legacy ref |
| `Docs/doces-apis-.md` | Legacy API notes | No | Legacy ref |

## Where we stand (percentage, 2026-12-20)

_Engineering-readiness estimate from inspected repo/docs (not production proof)._

| Track | % | What is real now | Missing to reach goal |
|---|---:|---|---|
| Backend platform (Steps 4-12, auth/DB/routes/safety base) | 78% | Steps 4-12 signed off/implemented; actions/approvals/audit/worker/AI runtime present | Prod hardening, RBAC, full observability/backups/CI, broader tests |
| Workflow/agent substrate (Steps 13-20, workflow engine, AEX partial) | 72% | Playbooks/runs/recording/flow, workflow steps 0-7 complete+release gate, AEX S1-S4 code done (S2-S4 live checks not yet run), S5-S7 not started; browser/desktop basics; self-improvement foundation (Harness 2 propose/probe/compose, draft+human publish) exists | AEX S5-S7, hardened policy/UI polish, full end-user execution proof, autonomous improvement loop expansion (tools/memory/evals), live CopilotKit+Motion execution view |
| Real-estate workspace base (UI + RE CRUD) | 70% | Agent/Broker landing+workspace, `/v1/re/leads|properties|deals|team`, role-aware nav, chat/activity/notifications plumbing, smoke/regression evidence noted | Role RBAC enforcement, richer real data flows, production hardening, Broker-owner god's-eye map (not agent) |
| Lead-to-deal end-to-end (RE-L2D) | 15% | Planning/docs complete (journeys, A1-A14/B1-B15, chat flow, master plan §15.3, future §13). Basic lead/property/deal records exist | RE-L2D-0..6 execution: consent/dedupe/owner/SLA, workflow wiring, WhatsApp/voice/call, matching, nurture/recycling, viewing/offer/close evidence, AI-vs-human analytics |
| **Overall real-estate lead-to-deal goal** | **28%** | Foundation + complete plan | Implement RE-L2D slices with evidence/sign-off |

### Lead-to-deal module status (execution) — updated 2026-12-20 after M1-M11
_Implemented + verified locally (test.md RE-M1..M11); real external delivery not proven (no Gmail/WhatsApp credentials in this environment)._

| Module | % | Status | Remaining |
|---|---:|---|---|
| AI Speed to Lead | 85% | A1 intake: capture, enrich, qualify, match, assign, first reply, next action; SLA 5 min tracked on dashboard | Real provider delivery; voice call-back |
| AI Qualification | 80% | Score/priority/reasons, stage by score | LLM extraction for free-form chats (rules today) |
| Live Inventory match | 80% | Open stock only, budget/beds/type/area scoring, sent in replies | Geo radius, price history |
| WhatsApp AI Agent | 85% | Cloud API send, templates outside 24h, receipts, signed webhook, intent replies, STOP, human takeover (verified on mock) | Meta credentials + approved templates, media messages |
| 90-Day Follow-up | 90% | 7-touch cadence, window/cap defer, stop rules, manual run | Real delivery |
| Lead Enrichment | 50% | Derived (phone/country/email/company), dedupe flag | External data provider |
| Cold Outreach | 70% | Consent-gated campaigns, idempotent, cadence enrolment, UI panel | WhatsApp templates, real delivery |
| Lead Recycling | 90% | Dormant after 90 days, recycle after 90 more | — |
| Intelligent Automation (stage rules) | 90% | Stage rules, reply intents, viewing/offer/close tools, owner rule editor (events -> actions) | Time-based rules (e.g. no reply in N days) |
| CRM Integration (external) | 40% | CSV export + import with dedupe | Live HubSpot/Salesforce/Zoho sync (no CRM chosen) |
| Sales Dashboard (AI vs human) | 95% | Funnel, conversion, speed-to-lead, AI vs human, receipts, weekly trends, won revenue + AI-touched share, sources, team | Source cohorts over time |

### Audit vs `lead_chat.md` (2026-12-20, checked against code + live chat API)
The module table above measures the lead engine only. Against the whole `lead_chat.md` spec: was ~40% at the first audit; after M15–M20 it was ~85%; after M21–M22 (Telegram, SMS/call, CRM webhook, roles, business-hours SLA, notifications, area view, flow view) it is **~95%**. Remaining (need outside accounts or heavier tech, not more glue code): live provider accounts (Meta WhatsApp, Telegram bot, Twilio, Gmail) connected and checked end to end; native CRM adapters (HubSpot/Salesforce/Zoho) beyond the generic webhook; background Web Push (service worker + VAPID) beyond in-app desktop alerts; map tiles/geocoding for the broker view (needs a map provider key); AI voice agent (STT/TTS/LiveKit) beyond click-to-call; Motion-library pointer replay for browser/computer tasks:
**TAX-W1 tax consultant web pages (2026-12-21): ✅ implemented + verified · user physical sign-off pending.** The real-estate web pages (`apps/web/src/real-estate/*`) are replaced by the approved designs `Docs/real estate/helm_premium_landing_page.html` + `helm_premium_notice_workspace.html`, built as React in `apps/web/src/tax/` (Landing, Workspace, scoped CSS, images in `public/tax/`). Notice & Response flow: register notice → AI drafts the reply from case facts + the section's legal position → the draft is checked against the section's rule pack (IT 142(1), 143(1)(a), 148A(b); GST 73, 16) → failed rules are fed back and the draft is rebuilt (max 3 attempts) → all rules match = Pending approval, CA approves; otherwise Needs consultant input (rebuild with instruction, edit, or approve with recorded exception). An edit after approval withdraws the approval. No portal submission (consultant marks submitted). AI uses the existing provider (`ai.ts`: Claude artifact or `/api/chat`); without one, a rule template built only from case facts is used and labelled. Limits: cases are stored in browser localStorage (no tax API/backend yet); real-estate API routes left untouched. Evidence TAX-W1-01/02. Google sign-in tested end to end with Google stubbed (TAX-W1-03, 17/17); a live login with real OAuth keys is still to be done by the user.

**M33 live voice agent (2026-12-21): ✅ implemented + verified · user review pending.** LiveKit agent worker (`src/live-agent.ts`) talks with callers in real time: Groq Whisper hears, main LLM then Groq fallback thinks, Groq Orpheus speaks (WAV adapter); tools find_listings (open stock only) and request_human (pauses AI on the lead, notifies owner + assignee); AI disclosure always; interruptions, max call length, voice, language (EN / Gulf Arabic), style, greeting and handover line set in Management → Live voice agent, with a browser test call and live transcript; transcript saved to the audit trail. Evidence RE-M33-01/02. Needs: LiveKit Cloud keys, Groq Orpheus terms accepted. Not built: phone numbers over LiveKit SIP (needs a SIP trunk).

**Update 2026-12-21 (later):** voice notes are now live through Groq Whisper (RE-M23-LIVE); the chat dock scrolls to the newest reply; a championship pitch deck with an embedded 2-minute demo recording is in `Docs/real estate/deck/` (RE-PITCH-01). Real-estate goal ~98%; what is left needs outside accounts (WhatsApp, Twilio, CRM, map tiles) or is deliberately not built.

**Update after M23–M32 (2026-12-21): the real-estate goal is ~97% built** (lead workforce ~98%, settings/reset 100%, god's-eye map ~90%: live agent location deliberately not built). M30 adds the LLM fallback chain and the installable cross-device web app; M31 the broker god's-eye map; M32 settings center, reset and weekly performance reset. Built since: voice notes with speech-to-text (M23), AI qualification calls over Twilio speech (M24), AI-written replies with a fact guard (M25), native HubSpot/Salesforce/Zoho sync (M26), background Web Push (M27), broker area map with optional tiles (M28), lead search/get/timeline tools + timed AI pause (M29). What is left needs outside accounts or is deliberately not built: provider keys to add (STT, Twilio, Meta WhatsApp, HubSpot/Salesforce/Zoho, VAPID, map tiles) and live end-to-end checks with them; streaming voice stack (LiveKit/Deepgram/ElevenLabs, barge-in, call recording); live agent location; Motion-library pointer replay; per-workspace CRM credentials (one set per deployment today).

| Spec area | Status | Evidence |
|---|---|---|
| §1/§1.1 rules + data model, guardrails, failure handling (no resend), lost reason, consent/STOP | Done | RE-M1..M14 tests |
| §4.2/§5.2/§6 chat commands (12 listed) | **12/12** (M15) — all execute without an LLM; other free text goes to the configured LLM (Kilo, openai-compatible). Timed pause ("until 9 AM") not supported yet | `test_re_chat_commands.py` 20/20 + live chat 2026-12-20 |
| Workflow catalog A1-A14 / B1-B15 runnable from chat | **29/29** (M16) — B10/B2/A7 `run` also answer directly as chat commands | `test_re_workflows.py` 43/43 |
| §9B named lead tools (~70) | ~43 registered (M2–M16: core 14 + 29 workflow tools incl. resolve, missing questions, shortlist, merge/unmerge/dup scan, SLA escalation, next-action planner, stale deals, analytics reports); still missing: lead_search/get/timeline as tools (chat commands cover them), follow-up pause/resume per lead, telegram/sms/voice (skipped per user), CRM sync | tool registry |
| §9C lead skill packs (14) | **14/14** (M17) — `skills/lead-*/SKILL.md`, each maps to its workflow code, chat command and registry tools; all Safety Sentinel `approved` | Sentinel scan 15/15 approved |
| §10 self-improvement tools (improvement_*, memory_*, eval_*) | **14/14** (M18) on top of Harness 2; publish/prod rollback/sensitive memory stay human-gated | `test_re_self_improve.py` 25/25 |
| §11 live behind-the-scenes panel (tabs, model/tool/Hachi logs, CopilotKit flow, Motion pointer) | **Done except visuals** (M19): tabs Timeline/Tools/Models/Approvals/Safety/Audit/Self-improvement + 6 read-only log tools. M22 adds a "Flow" tab (live step diagram + moving pointer, CSS only, respects reduced motion). Not built: CopilotKit-rendered flow and Motion pointer replay of browser clicks | `test_re_observability.py` 9/9, `ui_m19_live_audit.cjs` |
| §7 missing points | Done: consent/STOP, no-duplicate send, lost reason, takeover, dedupe review + soft merge (B15), SLA escalation (B3), **human handoff on angry/legal/complaint messages (M20: AI sends nothing, pauses, notifies owner + agent)**, **missing next action/due flagged in the morning brief (M20)**, in-app notifications (escalations, SLA, stuck deals, exceptions, digest). M22 adds: business-hours SLA clock, desktop alerts, manager access level, broker area view. Not done: automatic channel fallback (deliberately not automatic: a person is asked), background Web Push, map tiles | `test_re_agent_replies.py` 19/19, `test_re_chat_commands.py` 20/20 |

### Pending technology (not implemented; plan in future_plan.md §13.9-13.10)
- **Voice/audio:** built on Twilio (M24 speech Gather calls, M23 voice-note STT). Still pending: streaming LiveKit Agents/SIP, Silero VAD, Deepgram/ElevenLabs/Cartesia, barge-in, call recording with consent.
- **Channels:** WhatsApp Business official API/webhooks/templates, Telegram Bot API, SMS fallback.
- **CRM/events:** HubSpot/Salesforce/Zoho adapters built (M26, queued + retried). Pending: Redis+BullMQ/SQS outbox, per-workspace CRM credentials.
- **Notifications:** Web Push built (M27). Pending: email digest, notification preferences.
- **Broker-owner map (not agent):** god's-eye map built (M31: layers, filters, 20 s live refresh, street/satellite tiles by URL). Pending: geocoding outside Dubai / exact pins, push-based (SSE) updates, consent-gated live agent location.
- **Data safety:** consent/opt-out/DNC enforcement, deterministic dedupe + fuzzy-merge review queue.
- **Docs/search:** S3-compatible storage + signed URLs + virus scan; Postgres FTS now, pgvector later.
- **Ops/security:** OpenTelemetry/Sentry/alerts, secrets manager/KMS, RBAC/ABAC, audit export/SIEM, WAF/rate limits, CI/CD+IaC, backups/DR, feature flags.
- **Self-improvement (adopted foundation + expand):** Harness 2 (Propose->Probe->Compose) exists for skills/playbooks (draft + human publish). Add autonomous observe/diagnose/propose/probe/score/apply-draft loop for skills/tools/prompts/memory/workflows/evals; auto-apply only internal drafts/low-risk memory/evals, require approval for prod publish/permissions/policy/external/destructive actions. Add improvement tools (`improvement_*`, `memory_extract/dedupe/upsert/forget`, `eval_case_create/eval_run`) and rate-limit/kill switch.
- **Live execution visual UI (planned, not started):** CopilotKit generative UI for real-time workflow diagram/stepper in chat (plan->running->approval->done) driven by SSE/WebSocket execution trace events; live behind-the-scenes panel (User/Helm/Agent/ChatGPT/Claude/Hachi/Harness2/Audit tabs). Motion (motion.dev / Motion for React) animated pointer for guided/replay task clicks (move->tap ripple->state change). Read-only visualization; no auto external side effects.

## Future steps (planned / remaining)
- **Steps 0–12:** ✅ signed off (Step 12 signed off 2026-12-07).
- **Post-Step 12 improvements (deferred):** richer mail/calendar UI+full provider coverage, S3 adapter, semantic search, metrics/tracing, stronger policy/session rotation, distributed scheduler.
- **Real-estate lead-to-deal (next domain priority):** RE-L2D-0 data model hardening -> RE-L2D-1 A2 intake vertical slice (per lead master plan section 15.3 / future_plan.md section 13). Track in steps.md/test.md/book-api.md/approve.md; no code before step docs + approved step.
- **Live execution visual (planned):** CopilotKit generative flow/stepper in chat + SSE/WebSocket trace stream + Motion.dev animated pointer replay/guidance; behind-the-scenes actor/model/safety/audit panel. Track as RE-UI-EXEC-1 (docs/steps first).
- **Chat session UX (built: M3 toggle, M4 sessions, M32 archive/reset):** Browser/Computer toggle in chat + persistent chat session history section (list/reopen/resume, owner-scoped persisted metadata/messages/run context). Additive UI only; follow visual rollback rule.
- **Settings/reset/retention (built in M32):** Settings center to view current settings; manual reset-to-fresh-state with preview/confirm/audit; optional 7-day performance reset (off by default). Carry forward governed memory/selected summaries and required audit/active records; never blindly delete active leads/deals/approvals/in-flight runs.
- **Visual/UI safety rule (mandatory):** highest attractiveness, simple non-messy flow/cards. Before any visual change: capture baseline (files/screenshot/note). After each visual change: report affected files + what user sees + ask for review. If not good: revert immediately to last approved visual state. No silent visual drift; no mixed unrelated refactors; prefer isolated component/feature flag. Respect `prefers-reduced-motion`.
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

### Step 14 - Run engine + live history (✅ signed off 2026-12-20)
- [x] `0014_step14_workflow_runs.sql` + schema: `workflow_runs`, `workflow_run_events` (owner-scoped, step states, event seq).
- [x] APIs: `POST/GET /v1/playbooks/:id/runs`, `GET /v1/workflow-runs/:id`, `GET /v1/workflow-runs/:id/events` (SSE + `Last-Event-ID` replay), `POST /v1/workflow-runs/:id/cancel`.
- [x] Runner: DB job `workflow.run` handled by existing worker; approval step creates Step 3 `workflow.approval` action and pauses run; approve resumes, deny fails. Mixed step dispatch: api/script/file/condition/approval + limited browser/desktop actions.
- [x] Web: Workflows screen run button, run history, timeline/step states, live event stream.
- [x] Verification: migration applied 2026-12-08; web typecheck PASS; API typecheck/build PASS (fixed `workflow-runs.ts` StepState typing); smoke `python payload_api/step14/test_step14.py --base-url http://localhost:8787` => 21/21 PASS. Regressions: Step 11 12/12, Step 12 12/12, Step 13 10/10 PASS.
- [x] Physical sign-off P14-01: approved/signed off by explicit user request in chat (2026-12-20).
- [x] OPEN (2026-12-08): Chat-to-playbook fast path wired. Matched run/playbook command (or exact-ish name) resolves published/latest playbook version via in-memory cache+DB fallback, starts workflow run directly (no LLM planning), pushes run/status card, and polls run status into chat stream (deterministic progress updates). New/unknown tasks still fall back to normal path. Smokes 14/15/16 PASS (2026-12-08).
- [x] OPEN (2026-12-08, closed for code path): Deterministic runner is no-LLM and explicit-fallback. Supported browser/desktop/api/condition/approval steps execute deterministically (0 LLM tokens). Unsupported/under-specified steps now fail with explicit `... (no fake replay)` (unknown kind, missing sessionId/tool input, script/file/unsupported actions). Successful non-chat-fast-path ad-hoc runs (>=2 steps) auto-save as a NEW draft playbook/version (deduped by source playbook+version, no auto-publish) and emit `run.auto_saved_playbook`. Manual/chat "Save as playbook" remains. Evidence: API/web typecheck PASS; API build PASS; `payload_api/step14/test_step14.py` 31/31 PASS (includes auto-save heuristic); Step 15 17/17, Step 16 14/14 PASS (2026-12-08, local API restarted with `--env-file=apps/api/.env`).
- [x] OPEN (2026-12-08, decided): In-memory process cache (Map+TTL) is required/sufficient for current single-instance HelmUI fast lookups; DB remains source of truth. Redis not required now (only if multi-instance/shared cache or restart-persistent cache is needed). Chat fast-path playbook lookup already uses in-memory cache (`cacheGet/cacheSet`, TTL 30s) with invalidation.
- [x] OPEN (2026-12-08, done): Chat same-prompt fast result implemented (in-memory, single-instance). Added `apps/api/src/lib/chat-response-cache.ts` (Map+TTL, 120s, normalized `userId+computeMode+prompt` key) and cache check/return in `POST /v1/chat/runs` (`apps/api/src/routes/chat-v1.ts`) before deterministic/LLM work. Cached only safe completed responses (no-AI scripted fallback; LLM responses with no tool calls and no cards). No side-effect tool/playbook/desktop/browser mutation results cached. DB remains source of truth. Evidence: `npx tsc --noEmit -p apps/api/tsconfig.json` PASS (2026-12-08).

### Step 15 - Record demo -> draft playbook (✅ signed off 2026-12-20)
- [x] `0015_step15_workflow_recordings.sql` + schema: `workflow_recordings` (owner/session/status/source/events/evidence/draft link).
- [x] APIs: `POST /v1/workflow-recordings/start`, `POST /v1/workflow-recordings/:id/stop`, `GET /v1/workflow-recordings`, `GET /v1/workflow-recordings/:id`, `POST /v1/workflow-recordings/:id/draft`.
- [x] Capture/converter: desktop records via existing KDE workflow control (`/workflow/start|stop` + `/workflows/:id` artifacts/events) and maps action events to draft desktop steps with evidence refs; browser records from `browser_session_events` window and maps navigate/input/screenshot/read to draft browser steps. Sensitive values redacted. Draft save creates NEW playbook/version (`status=draft`), never auto-publish.
- [x] Verification: migration applied 2026-12-08 (BOM fixed); API typecheck/build PASS; web typecheck PASS; `python payload_api/step15/test_step15.py --base-url http://localhost:8787` => 17/17 PASS. Regressions: Step 11 12/12, Step 12 12/12, Step 13 10/10, Step 14 21/21 PASS.
- [x] Minimal UI: Workflows screen has Record demo -> draft playbook (select desktop/browser session, start/stop recording, recordings list, generate draft -> saves draft version + loads into editor). (2026-12-08)
- [x] Physical sign-off P15-01: approved/signed off by explicit user request in chat (2026-12-20).
- [x] OPEN (2026-12-08, lifecycle-complete in-app): Auto-record covers Helm session lifecycle (desktop/browser session create/action/close auto-captures, auto-finalizes draft on close, stale cleanup, skips empty drafts). Successful non-chat-fast-path ad-hoc runs (>=2 steps) auto-save as draft playbooks (no auto-publish).
- [ ] PENDING (deferred; do later/out of app scope): true OS-global/background auto-record outside explicit Helm sessions (needs OS daemon/agent).
- [x] OPEN (2026-12-08, closed with safe fallback): Recording capture maps supported browser/desktop actions to deterministic step inputs where available (desktop control-path, browser navigate/input/read/screenshot, sessionId carried in draft/replay). Remaining unsupported actions are explicit review-required/no-fake-replay failures (safe fallback; no silent fake execution).

### Step 16 - Visual flow + safe manual improvement (✅ signed off 2026-12-20)
- [x] Graph API: `GET /v1/playbooks/:id/graph?version=` (owner-scoped nodes by step kind visual/non-visual, edges by dependsOn/order, backendOnly flag). (2026-12-08)
- [x] Safe improvement: `POST /v1/workflow-runs/:id/suggest-fix` (failed run only) creates NEW draft version with `suggestedFix` metadata; does not mutate/publish source version; no permission/approval expansion. `POST /v1/playbooks/:id/versions/:version/publish` explicit publish only. (2026-12-08)
- [x] UI (Workflows screen): version selector/rollback, visual flow strip (visual/backend nodes + dep/order edges + live run status overlay), run timeline outputs/errors, failed-run "Suggest fix (draft)" action, explicit Publish button. (2026-12-08)
- [x] Verification: API/web typecheck PASS; API/web build PASS; `python payload_api/step16/test_step16.py --base-url http://localhost:8787` => 14/14 PASS. Regressions: Step 11 12/12, Step 12 12/12, Step 13 10/10, Step 14 21/21, Step 15 17/17 PASS.
- [x] Physical sign-off P16-01: approved/signed off by explicit user request in chat (2026-12-20).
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
- [x] **WU-S5 Recording integration (2026-12-12, code complete / ✅ signed off 2026-12-20, user-directed sweep):** user authorized "go ahead" after WU-S4 sign-off. Changes: auto-record default OFF (`schema` default false, `isAutoWorkflowRecordingEnabled` reads pref default false, web store respects saved pref/toggle instead of forcing off, `/v1/me` preferences return actual pref). Recording remains explicit start/stop endpoints; manual draft generation stamps recording provenance on playbook+version (`origin=recording`, `sourceRecordingId`, createdBy). Auto-record finalize draft metadata also includes recording provenance fields. Workflow runs copy playbook/version provenance into run input so run DTO/workspace shows recording provenance; `/v1/execution/runs` items include provenance. No auto-publish, no new engine, no WU-S6. Evidence: API tsc PASS, web typecheck PASS, temp API smoke PASS (default pref false; explicit recording start/stop/draft -> draft playbook v1 `origin=recording` + sourceRecordingId; run via existing engine queued with recording provenance visible in workspace item/run DTO). Pending: WU-S5-P01 physical sign-off.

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

### Step 17 - Safety Sentinel + read-only skills MVP (✅ signed off 2026-12-20, user-directed sweep)
- [x] Gate/docs prepared and implementation completed (2026-12-09). Physical sign-off P17-01 PASS (2026-12-20 sweep).
- [x] Skill package (read-only MVP): `skills/*/SKILL.md` (frontmatter `name`,`description`; optional `version`,`tags`,`tools`,`source`) + bounded text resources only. Rejects malformed YAML, unknown types, binaries/executables, symlinks, path traversal, oversize. (`apps/api/src/lib/skills.ts`)
- [x] Helm Safety Sentinel (static, no execution): discover -> ingest/hash (SHA-256) -> parse/validate -> scan -> score/report. Detects prompt-injection/override, secret exfil/credential theft, dangerous shell/download/exec, obfuscation, traversal/control chars. Decision `approved|warning|blocked|quarantined`; default deny on parse/scan error/high-risk.
- [x] Loader gate: bundled/local allowlisted source only (MVP). Only Sentinel-approved skills listed/loaded; no ClawHub/git/URL install in MVP.
- [x] Agent tools/API (owner-scoped): `skills_list` / `skill_view` wired through Step 11 registry (`apps/api/src/routes/agent-tools.ts`). Approved-only, bounded, Zod-validated, no side effects, no Step 3 bypass; content marked untrusted.
- [x] Audit/provenance: JSON scan report metadata persisted to `apps/api/.data/skill-scans/` (source/hash/files/findings/score/decision/scanner version/time). No secret content logged.
- [x] Verification: API typecheck/build PASS; web typecheck PASS; `payload_api/step17/test_step17.py` => 17/17 PASS (benign allowed; malicious blocked: injection, exfil, shell/download, base64 obfuscation, traversal, binary; auth/404/validation/no-leak). Evidence in `Docs/test.md`/`Docs/book-api.md`. Physical sign-off P17-01 pending (on hold).

### Step 18 - Controlled install/enable + hardening (✅ signed off 2026-12-20, user-directed sweep)
- [x] Gate: Step 17 implemented + Step 18 docs prepared before code (2026-12-09: `Docs/steps.md` Step 18, `Docs/test.md` S18, `Docs/approve.md` A18/P18).
- [x] Controlled install/enable (MVP): additive migration `0016_step18_skill_management.sql` + schema `skill_scans`/`skill_installations`; owner-scoped APIs `POST /v1/skills/scan`, `POST /v1/skills/install`, `POST /v1/skills/:id/approve|enable|disable`, `GET /v1/skills`, `GET /v1/skills/scans`; allowlisted bundled source only; blocked/quarantined cannot install/enable; warning requires manual approval before enable; installed disabled by default.
- [x] Lifecycle hardening (MVP): rescan recorded per scan/install; changed hash/decision clears enabled/approval; CSRF/rate-limit/auth/owner-scope/Zod/redacted errors; no script execution/remote fetch/Step 3 bypass. (No separate UI added.)
- [x] Verification: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/api db:migrate` PASS; `python payload_api/step18/test_step18.py --base-url http://localhost:8787` => 17/17 PASS (includes Step 17 regression 17/17 PASS).
- [x] Physical sign-off P18-01 PASS (2026-12-20 sweep).

## Step 17 - Skills + Helm Safety Sentinel (read-only MVP, post-Step-16 extension) - ✅ signed off 2026-12-20, user-directed sweep (2026-12-09)
- [x] Gate/docs prepared before implementation: Step 17 plan added to `Docs/steps.md` (17.1-17.8), tests S17-01..S17-09 added to `Docs/test.md`, approve slots A17/P17 added to `Docs/approve.md`.
- [x] Implemented (read-only MVP): `apps/api/src/lib/skills.ts` (bundled/local allowlisted loader + static Safety Sentinel scan/score/decision + JSON scan report metadata to `apps/api/.data/skill-scans/`); Step 11 agent tools extended with `skills_list` + `skill_view` (approved-only, bounded, Zod-validated, no side effects, no Step 3 bypass) in `apps/api/src/routes/agent-tools.ts`; safe bundled demo skill `skills/helm-safe-demo/SKILL.md`.
- [x] Verification: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/api build` PASS; `pnpm --filter @helm/web typecheck` PASS; `python payload_api/step17/test_step17.py --base-url http://localhost:8787` => 17/17 PASS; regression `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS.
- [x] Physical sign-off P17-01 PASS (2026-12-20 sweep).

## Step 19 - Agent identity customization (name/avatar/POV/chat commands) - ✅ signed off (2026-12-20)
- [x] Gate/docs prepared before implementation (2026-12-09): scope = Helm identity parity (pov + custom avatar/data-image URL, settings UI, /name /avatar + natural-language name/avatar change, prompt uses saved identity). P14-P18 sign-offs remain on hold.
- [x] Implemented: additive migration `0017_step19_agent_identity.sql` (`agent_identities.pov`, avatar widened to text); API identity/me return+validate `pov` and safe avatar preset/`http(s)`/`data:image`; chat system prompt uses saved name/tone/POV (`apps/api/src/routes/chat-v1.ts`); web identity settings add POV + image URL/data-image upload + live avatar preview (`apps/web/src/AgentScreens.tsx`, `ui.tsx`, `types.ts`); chat supports `/name`, `/avatar`, natural-language name/avatar changes and shows agent name in `/status`/`/whoami` (`apps/web/src/Chat.tsx`).
- [x] Verification: `pnpm --filter @helm/api db:migrate` PASS; `npx --no-install tsc -p apps/api/tsconfig.json --noEmit` PASS; `pnpm --filter @helm/web typecheck` PASS; `python payload_api/step19/test_step19.py --base-url http://localhost:8787` => 8/8 PASS; regression `python payload_api/step11/test_step11.py --base-url http://localhost:8787` => 12/12 PASS.
- [x] Physical sign-off P19-01: approved/signed off by explicit user request in chat (2026-12-20).












## Step 20 - Live interactive browser (Playwright + CDP + SSE stream MVP) - ✅ signed off (2026-12-20)
- [x] Gate/docs prepared before implementation (2026-12-09).
- [x] Implemented (MVP): Playwright owns `brs_*` lifecycle; `apps/browser-worker` attaches CDP and uses `Page.startScreencast` (JPEG) + SSE `GET /sessions/:id/stream`; API adds owner-scoped auth SSE proxy `GET /v1/browser/sessions/:id/live`; web `BrowserCardInline` renders live frames with screenshot fallback and sends click/scroll/text/key input via `POST /v1/browser/sessions/:id/input` (`actor:'human'`) when take-control is active. No WebRTC; no Chrome DevTools MCP.
- [x] Static checks PASS (2026-12-10): `tsc -p apps/api/tsconfig.json --noEmit` (exit 0), `tsc -p apps/browser-worker/tsconfig.json --noEmit` (exit 0), `pnpm --filter @helm/web typecheck` PASS.
- [x] Smoke PASS (2026-12-10, isolated temp stack): `python payload_api/step20/test_step20.py --base-url http://localhost:18797` => `ok:true`, `live.ready:true`, `live.frame:true`, `input:ok`, `unauth:401` (temp API :18797 + temp browser-worker :18796, strong WORKER_TOKEN). 
- [x] Physical sign-off P20-01: approved/signed off by explicit user request in chat (2026-12-20).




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

## Workflow 2 Reopen � semantic business-classification persistence fix (✅ signed off 2026-12-20, user-directed sweep) (2026-12-15 10:52:17 +05:30)
- Fixed: detectAndEnqueueDocumentProcessing() now persists additive usinessClassification for supported and unsupported/scanned/image paths (fail-closed unknown + reason). markDocumentProcessingFailed/Succeeded() merge additive file metadata atomically (
ileMetadata) so classification/detection survive status updates. 	oPublicFile() exposes top-level detection and usinessClassification (matches web store). Fill-copy recomputes semantic classification from copied bytes/text via classifyForDetection(); no stale copy.
- Evidence: DB rows show scanned PDF has unknown 	ext_unavailable_scanned_pdf + failed scanned_pdf_not_supported_slice_2; digital PDF has invoice + succeeded. API persistence test 26/26 PASS. WF2 semantic validation 17/17 PASS. Regressions PASS: digital E2E, scanned regression, WF2 technical classification, Step 10 (17/17). Typecheck/build PASS (API+web).
- Limits/not done: no OCR/WF3; mixed/scanned extraction still blocked by design; no Playwright/manual browser click-through; no approve.md sign-off.

## Workflow 3 (Information Extraction) � scanned-PDF OCR merge fix verified (2026-12-15, signed off)
- Fixed (committed 423de3b): `extractDigitalPdfToMarkdown()` rejects binary/control-garbage �digital� text (`isUsableDigitalPageText`); PDF OCR merge selects OCR text for invalid digital pages and preserves page order/provenance/hash/warnings (`page_*_ocr_preferred_over_invalid_digital`). Mixed/scanned routing uses usability (not char-count-only). Deterministic regression: `payload_api/docproc/test_extraction_merge_regression.ts` 6/6 PASS.
- Verified on running local API 8787 (PaddleOCR-VL healthy, env-configured): real scanned image-PDF fixture (`scanned_invoice_small.pdf`, image-only, expected tokens) uploaded => processing `succeeded`, `markdownGenerated=true`, extractor `slice3-paddleocr-vl-pdf-mixed-v1`, markdown contains `TAX INVOICE`/`INV-2026-0091`/`1050.00 AED`; persisted derivative has OCR `resultHash`+`remoteJobId`+`submissionId`+`modelVersion`+`pipelineVersion` and `sourceHash`; semantic business classification `invoice` (score 0.44431). `payload_api/docproc/test_scanned_pdf_regression.mjs` PASS with real fixture token assertions (6/6) and default fallback PASS (5/5).
- Regressions PASS (2026-12-15): API typecheck PASS; digital E2E `payload_api/docproc/test_e2e_digital.mjs` PASS (12/12, BASE_URL 8787); scanned regression PASS; WF2 technical `test_workflow2_classification.mjs` PASS (12/12); WF2 semantic `test_workflow2_business_classification.ts` PASS (17/17); Step 10 `python payload_api/step10/test_step10.py --base-url http://localhost:8787` PASS (17/17).
- Status: **Signed off** by explicit user request (2026-12-15), recorded in `Docs/approve.md` (DDM-WF3-SIGNOFF). Remaining workflows after WF3: WF4 search/retrieval, WF5�10 per `Docs/workflow_correctoin.md` (not started/verified).

## Workflow 4 - Document Search & Retrieval (BASIC) � signed off (2026-12-15)
- Scope: owner-scoped basic search over processed markdown derivatives (
ile_derivatives kind=markdown, succeeded). Added shared helper pps/api/src/lib/document-search.ts; GET /v1/files/search?q=&limit=&fileId= returns evidence snippets + sourceRef + sourceHash + score; agent tool search_document_evidence reuses helper. Basic Files UI search input/cards in pps/web/src/Screens.tsx.
- Evidence: pnpm --filter @helm/api typecheck PASS; pnpm --filter @helm/web typecheck PASS; 
ode payload_api/docproc/test_workflow4_search.mjs PASS (8/8: auth 401, upload+process, search hit with sourceRef/sourceHash/snippet, no-match empty, fileId filter, unknown fileId empty). Regressions PASS: 	est_e2e_digital.mjs, 	est_scanned_pdf_regression.mjs, 	est_workflow2_classification.mjs, Step 10 17/17.
- Status: **Signed off** by explicit user request (2026-12-15), recorded in Docs/approve.md (DDM-WF4-SIGNOFF). Caveat: no manual browser click-through; cross-user isolation limited by dev-session same-user model (route/DB owner-scope enforced). Next: WF5 Document Comparison (not started; requires step-doc alignment/gate before implementation).


## Workflow 5 - Document Comparison (BASIC) — ✅ signed off 2026-12-20, user-directed sweep
- Scope: owner-scoped deterministic comparison of two processed markdown derivatives. Added `apps/api/src/lib/document-compare.ts`; `POST /v1/files/compare` (`leftFileId`,`rightFileId`,`maxChanges`) returns diff summary + sourceHash provenance + changed lines. Files UI adds basic compare card (left/right selectors + result).
- Evidence: `pnpm --filter @helm/api typecheck` PASS; `pnpm --filter @helm/web typecheck` PASS; `node payload_api/docproc/test_workflow5_compare.mjs` PASS (8/8: auth 401, compare result with changed summary+sourceHash+changes, same-file 400, missing file 404). Regressions PASS: WF4 search 8/8, Step 10 17/17.
- Status: implemented/verified (automated). ✅ Signed off 2026-12-20 (user-directed sweep). WF6 next per priority list.

## Domain 6 (Real Estate) — UI design prototype adoption (2026-12-15, in progress)
- User asked to replace current design with `Docs/real estate/helmui_design_prototype.html` for Real Estate workspace.
- Gate: steps/test entries added. Implementing visual/structure replacement in web app (no backend/schema/API changes). Not signed off.

## Real Estate HelmUI workspace implementation (2026-12-18)
- Scope (implemented): HelmUI Landing/Login + Agent workspace + Broker/Principal workspace (Docs/real estate/helm-*-workspace/landing reference HTMLs (HelmUI) references) rebuilt as role-aware React UI in pps/web/src/real-estate/* and wired to real Helm auth/store/APIs. Distinct Agent/Broker nav/copy/sections preserved; shared Helm modules reused (chat/activity/workflows/playbooks, apps/connectors, browser/computer sessions, identity/preferences, files/calendar).
- Backend/data (real, owner-scoped): workspace role preference ( 026_re_workspace_role.sql, /v1/me/preferences, shell/me payloads), 
e_properties/re_deals/re_team_members ( 027_re_properties_deals_team.sql) + /v1/re/properties|deals|team CRUD routes; leads /v1/re/leads retained. Auth: Google OAuth start/callback + dev-session (gated) + logout; no auto-dev-session on unauth bootstrap.
- Verification (actual): pnpm --filter @helm/api typecheck/build PASS; pnpm --filter @helm/api db:migrate PASS; pnpm --filter @helm/web typecheck PASS. API smoke PASS (Docs/real estate/screenshots/re-api-smoke.json): CRUD + 401 unauth + cross-user isolation. Playwright regression PASS 17/0 (Docs/real estate/screenshots/final-regression.json): landing/login role selection, agent/broker routing, leads/properties/deals/team CRUD, reports real counts, session restore, logout, AI/apps/browser smoke.
- Visual evidence (actual screenshots): reference Docs/real estate/screenshots/ref-* vs implementation impl-* (desktop+mobile, all major sections) plus 
erify-*/
ix-*. Major parity fixes applied (leads table/form structure, properties grid/filters, deals kanban, team cards, marketing/workflows/calendar/documents/browser/apps/management/identity structures, nav labels/icons).
- ✅ signed off 2026-12-20, user-directed sweep. Remaining external blocker: Real Google/Composio OAuth end-to-end consent/connect cannot be completed without valid external Google OAuth/Composio credentials + interactive user authorization; no fabricated connected/sent/synced success recorded.

## Real Estate Lead-to-Deal AI workforce — M0..M8 tracker (autonomous per autonomy grant, 2026-12-20)
Source of truth for design: `Docs/real estate/lead/lead_chat.md` (§1 policy v2, §1.1 data model). Branch: `claude/adoring-clarke-q44vpa` (based on Domain-Plan-04).
| Phase | Scope | Status |
|---|---|---|
| M0 | Doc alignment: lead_chat workflow IDs mapped to agent/broker catalogs (A1 intake, A5 viewing, A7 follow-up, A8 offer, A9 nurture, B2 assign, B3/B5 SLA, B9 risk, B10 brief, B13 bulk, B15 dedupe); canonical stage list in lead_chat §1.1, lead README, broker journey, master-plan note | ✅ done (docs) |
| M1 | Lead data model v2 + team roles: migration 0028 (stages, priority, contact state, consent, score, qualification, next action, lost reason, SLA, first response, assignment), dedupe 409, data rules (lost reason, won evidence), assignee access via active team member email link, `/v1/re/leads/assignees`, web stage lists + lost reason input | ✅ signed off 2026-12-20 (user) — evidence test.md "RE-M1" |
| M2 | Lead agent tools (`lead_capture`, `lead_qualify`, `lead_match_properties`, `lead_send_message`, `lead_assign`, `lead_set_next_action`) + automatic send guardrails (kill switch pref via migration 0029, consent/opt-out, reachability, open lead, send window 08-21 Asia/Dubai, 3 sends/24h, AI disclosure, no resend on unknown outcome) + A1 New Lead Intake playbook (installed on first `run A1`/`/workflow A1`), workflow api-step templating `{{input.*}}`/`{{steps.*}}` | ✅ signed off 2026-12-20 (user) — evidence test.md "RE-M2". Real delivery not verified: no Gmail/WhatsApp provider configured here |
| M3 | Live `workflow_run` chat card (subscribes to run SSE, re-reads run on each event, per-step result line from tool output), rendered in main chat and RE dock; Browser/Computer toggle in RE dock; RE data reloads after each reply; fixed fast-path streaming crash (cards written before SSE headers) | ✅ signed off 2026-12-20 (user) — evidence test.md "RE-M3" |
| M4 | Broker controls: per-owner lead settings (migration 0030: time zone, send window, daily cap, assignment mode, keyword routing rules) read by guardrails + auto-assign; `GET/PATCH /v1/re/settings` (+ recent sends); Management > Lead automation panel; Chat activity > Chat sessions (open/new); fixed RE sidebar not scrolling on laptop heights and RE toasts throwing (`notify` was a string) | ✅ implemented + verified (test.md "RE-M4") · user review pending (2026-12-20: "will review later") |
| M5 | Cadence engine (migration 0031 `cadence`): worker runs due follow-ups every minute, touches days 1/3/7/14/30/60/90 through guardrailed send (idempotent per lead/round/step), stage-aware copy, defer on send window (1h) / cap (24h), stop on consent/reachability/closed, dormant after 90 days, recycle after 90 more; `POST /v1/re/settings/run-follow-ups` + `/reset`; lead audit retention 365 days (`RE_AUDIT_RETENTION_DAYS`) vs 7-day generic purge; A1 next follow-up 24h; fixed lead_open guardrail blocking dormant re-engagement | ✅ implemented + verified (test.md "RE-M5") · user review pending |
| M6 | Tools `lead_book_viewing` (open stock only, future, no overlap, local Helm calendar event, lead -> viewing, post-visit follow-up +2h, guardrailed confirmation), `lead_viewing_outcome` (attended/no-show only after start; cancel any time), `lead_record_offer` (deal on the lead: offer/negotiation/agreement, lead offer/closing; Helm never makes/accepts offers), `lead_close_won` (value + close date + evidence; deal won, lead won, property sold). Fixes: matching/viewing treat available/new_listing/exclusive as open stock; RE calendar read `start` (events never showed time/grid); "Coming up" shows future events only | ✅ implemented + verified (test.md "RE-M6") · user review pending; Google Calendar push not done (needs connector) |
| M7 | `GET /v1/re/analytics?days=` (leads/conversion, funnel, speed-to-lead median + within-5-min rate + overdue, AI vs human actions from activity `by`, message outcomes, lead workflow runs, sources, team); every lead change now records who did it (`by: ai|human`); Reports page "Sales dashboard · AI vs human" with period select; safety evals suite (prompt injection is data, opt-out/lost/kill switch block direct + cadence + viewing paths, AI disclosure + STOP on every stored message, never `sent` without a provider, cross-owner 404) | ✅ implemented + verified (test.md "RE-M7") · user review pending |
| M8 | WhatsApp Cloud API adapter in `lead_send_message` (env-gated; same guardrails, AI disclosure, deterministic action id + no resend; 2xx -> sent, 4xx -> failed, timeout/5xx -> outcome_unknown); signed inbound webhook `/v1/re/webhooks/whatsapp` (Meta handshake, `X-Hub-Signature-256` required, retry dedupe): reply -> lead connected + next action, STOP -> opted out + cadence cleared; email STOP replies from synced Gmail -> opted out (worker each minute + "Run due follow-ups now"); CRM hand-off `GET /v1/re/leads/export.csv` (formula-injection safe) + Export CSV button; channel status in Lead automation panel | ✅ implemented + verified against a local mock Graph server (test.md "RE-M8") · user review pending. **Not done / blocked on credentials:** real WhatsApp delivery (needs Meta WABA token, phone number id, app secret, public webhook URL; free text only reaches leads inside Meta's 24h window, templates needed for first contact); voice/calls (no provider chosen); live CRM API sync (no CRM chosen; CSV export only); delivery/read receipts not processed |
| M9 | Conversational agent on inbound WhatsApp + synced email replies (quoted history stripped, each message once, last 2 days): intent (handoff, bought elsewhere, not interested, viewing, info, other) -> guardrailed reply in the same channel + stage automation (new/contacting -> contacted; bought elsewhere -> lost with reason; not interested -> nurturing + 60-day check-in; viewing -> "Book viewing" due now; info -> top-3 matching stock with prices; handoff -> ack then AI stops). Reply mode: lead-initiated so no send window/daily cap, loop cap 10 AI replies/24h; proactive cap no longer counts replies. Human takeover: `POST /v1/re/leads/:id/takeover {aiPaused}` + Leads row "Take over / Hand back to AI" + next action shown; new guardrail `ai_active` on every send path; cadence holds the schedule while taken over | ✅ implemented + verified (test.md "RE-M9") · user review pending. Intents are keyword rules (no LLM); WhatsApp replies verified against the mock Graph server only |
| M10 | CRM import `POST /v1/re/leads/import {csv}` (RFC 4180 quoting, BOM, header-mapped columns, ≤1000 rows, per-row validation errors, duplicates reported not created, consent/stage honoured, phones normalised first) + Leads "Import CSV"; cold outreach `POST /v1/re/leads/outreach` + tool `lead_outreach` (leadIds or stage; consent granted only; skip contacted in 30 days; {first} merge; deterministic campaign id so re-runs never resend; normal proactive guardrails; sent leads -> contacting + cadence step 1, next touch day 3; campaign summary in Activity) + Leads "Outreach" panel for the leads shown | ✅ implemented + verified (test.md "RE-M10") · user review pending. WhatsApp cold messages need Meta-approved templates (free text is rejected outside 24h and reported failed) |
| M11 | Derived enrichment (no external provider) `lead_enrich` tool, auto on capture + import: phone to international format by owner time zone country (00/+/local trunk 0), phone country, personal vs business email + company/domain, tidy all-caps/lower names; stored in `qualification.enrichment` (source derived); changes logged to Activity; a normalisation that would duplicate another lead is flagged `possibleDuplicateOf`, phone unchanged; capture dedupes across phone formats; Leads row shows company · country | ✅ implemented + verified (test.md "RE-M11") · user review pending. External enrichment (company data, socials) not done: needs an approved data provider |
| M12 | WhatsApp receipts: webhook `statuses` (sent/delivered/read/failed) audited once per status on the send action; failed -> lead next action "WhatsApp not delivered…; try email or a call" + Activity; unknown message ignored; dashboard shows delivered/read/failed. 24h window: new proactive guardrail `whatsapp_window` (only when WhatsApp is configured): free text only if the lead messaged in 24h, else the owner's Meta-approved template (settings `whatsappTemplate {name, language}`, {{1}} = first name, stored on the action instead of a fake body); with no template the send is blocked and the cadence stops with the reason. First names split on spaces and commas | ✅ implemented + verified (test.md "RE-M12") · user review pending. Verified against the mock Graph server only; template text/disclosure is the operator's Meta-approved content |
| M13 | Automation rules (settings `automationRules`, ≤20): events lead_created (match source/keyword), stage_changed (match stage), reply_intent (match intent); actions assign, set stage (open stages only), set next action, hand to a person, send message ({first}; reply mode for reply_intent); validated on save (assignee, stage, lengths, required match); run by Helm in order after built-in logic, each logged in Activity, failures isolated; rule actions never trigger further rules; kill switch pauses rules; Management > Lead automation rule builder + list/remove | ✅ implemented + verified (test.md "RE-M13") · user review pending |
| M14 | Analytics adds `trends[]` (weekly: new leads, wins, AI/human actions, sent; up to 26 weeks), `revenue{wonDeals, wonValueAed, aiTouchedDeals, aiTouchedValueAed, aiTouchedShare}` (won deals closed in period; AI-touched = lead had any Helm action) and `delivery`; Reports: Won revenue tile, weekly bar chart (one series, hover per week, week labels, table view) | ✅ implemented + verified (test.md "RE-M14") · user review pending |
| M15 | Chat lead commands (lead_chat.md §4.2/§5.2/§6): deterministic `runLeadCommand` before the playbook fast path in `/v1/chat/runs` — morning brief (B10), high-priority + why, route unassigned (B2), assign/reassign to an active team member (task, reason), pause/resume automation (kill switch; timed resume not supported, reply says so), blocked/failed actions (7d), audit trail/timeline, overdue by agent, assigned today, my day, mark lost (reason required), take over / hand back, follow-up-due (A7), help. Ambiguous/unknown lead names are reported, never guessed. Result shown as a table card in chat | ✅ implemented + verified (test.md "RE-M15") · user review pending |
| M16 | Lead workflow catalog A2–A14 / B1–B15 (agent/broker workflows.md) as published playbooks, installed on first `run <code>` and executed as durable workflow runs with the live card in chat. 29 new registry tools (`lead_resolve`, `lead_missing_questions`, `lead_shortlist_create`, `lead_book_next_viewing`, `lead_post_visit_followup`, `lead_followups_run`, `lead_offer_nudge`, `lead_nurture_enroll`, `lead_recycle`, `lead_next_actions`, `deal_stale_scan`, `viewing_prep`, `lead_mark_lost`, `lead_route_unassigned`, `lead_sla_escalate`, `lead_qualify_batch`, `lead_high_value_escalate`, `viewing_no_show_recover`, `lead_recycle_eligible`, `deal_stale_rescue`, `lead_digest`, `report_ai_vs_human`, `report_source_roi`, `lead_reengage_campaign`, `deal_exception_request/decide`, `lead_duplicates_scan`, `lead_merge`, `lead_unmerge`). Every client-facing send goes through `leadSendMessage` guardrails with a stable idempotency key; reruns don't duplicate reminders/notifications. B14 exception: requested by anyone on the lead, decided only by the lead owner (not the requester) via chat `approve/reject exception <id>`. B15: proposals only; soft merge/unmerge via chat, owner only. Fix: `parseBudgetAed` dropped "AED 12M"/"AED 2.5M" (aed-prefixed branch ignored the unit) | ✅ implemented + verified (test.md "RE-M16") · user review pending |
| M17 | 14 lead skill packs (lead_chat.md §9C) as bundled SKILL.md: intake-qualification, first-response-draft, followup-due, nurture-90day, viewing-booking, offer-negotiation-prep, whatsapp-triage, voice-qualification (call script only; no voice provider), morning-brief, assignment-routing, sla-breach-escalation, bulk-reengagement, dedupe-merge-review, pipeline-risk-review. Shared rules block (owner scope, guardrailed sends, no fake sent, stop rules, lost/won evidence, no price/legal commitment) | ✅ implemented + verified (test.md "RE-M17") · user review pending |
| M18 | Self-improvement tools (lead_chat.md §10C, 14): `improvement_observe_runs`, `improvement_diagnose` (data/input/tool/provider/policy/unknown), `improvement_propose` (practice-scored edits, nothing saved), `improvement_probe`, `improvement_score` (delta + risk), `improvement_apply_draft` (Harness 2 cycle → DRAFT only), `improvement_publish_request` (pending request + notification; never publishes), `improvement_rollback` (draft → archived automatically; published → request), `memory_extract` (top lost reason / best source / median first response with provenance), `memory_dedupe_conflict`, `memory_upsert_candidate` (secrets rejected, sensitive → needs_approval, TTL, confidence), `memory_forget` (value erased, tombstone), `eval_case_create` / `eval_run` (deterministic lead logic). Kill switch = lead automation pause; 10 proposals/hour cap; actor `system:self-improve`. Harness 2 no longer proposes approval gates for lead/deal/viewing/report/improvement/memory/eval tools (guardrails live inside them, policy v2); archived drafts unblock auto-improve | ✅ implemented + verified (test.md "RE-M18") · user review pending |
| M19 | Live execution & audit (lead_chat.md §11): chat run card gets a collapsed panel with Timeline / Tools / Models / Approvals / Safety (guardrail checks per send) / Audit (run, idempotency keys, action ids) / Self-improvement tabs, from `/v1/workflow-runs/:id/audit` (refactored to shared `runAudit`). Read-only tools: `run_timeline_get`, `tool_call_log_get`, `model_call_log_get`, `audit_event_search`, `hachi_safety_log_get`, `improvement_event_get`; `execution_trace_stream` = existing SSE. Fix: A12/B3 internal reminders no longer move the follow-up schedule (that triggered a client message), A12 dedupes on its own log | ✅ implemented + verified (test.md "RE-M19") · user review pending |
| M20 | §7 safety additions: `escalate` reply intent (lawyer/legal/court/police/complaint/refund/scam/fraud/harassment/angry…) checked before other intents → no AI reply, AI paused on that lead, notification to owner + assigned agent, activity status attention; morning brief adds "missing next action or due time" row | ✅ implemented + verified (test.md "RE-M20") · user review pending |
| M21 | Telegram Bot API channel: signed opt-in deep links (`l<leadId>` links an existing lead, `o<ownerId>` public link creates a new lead; HMAC-checked, forged links refused), `/start` = explicit opt-in (consent granted unless already opted out) + welcome with AI disclosure, sends through `lead_send_message` (channel `telegram`, default for linked leads, same guardrails, deterministic action id, no resend), inbound replies via webhook (`X-Telegram-Bot-Api-Secret-Token`) or worker polling (`getUpdates`, no public URL needed) with update dedupe, conversational replies, `/stop`/STOP opt-out, unknown chats guided, bot blocked (403) → chat unlinked + person asked, no automatic fallback; tool `lead_telegram_link`, chat "telegram link [for <lead>]", channel pills + public link in Lead automation; raw chat id never in the lead API; RE chat dock now also shows table cards | ✅ implemented + verified (test.md "RE-M21") · user review pending |
| M22 | Remaining gaps: Twilio SMS (send + signed inbound webhook + STOP) and click-to-call (`lead_call_start`: agent's phone rings, then the lead; same guardrails; double-dial guard); CRM sync webhook (signed `X-Helm-Signature`, queued job per lead version, retry on 5xx/429/network, create/update/delete, https-only + private-address block); team access levels (`agent` = assigned leads, `manager` = all of the broker's leads + reassign, contact details stay owner-only); business-hours SLA clock (send window × `workDays`); Notifications dropdown (real list, mark read) + opt-in desktop alerts (Windows/macOS toasts while Helm is open); broker "Areas · demand vs stock" grid on the sales dashboard; "Flow" tab with moving step pointer in the live audit panel | ✅ implemented + verified (test.md "RE-M22") · user review pending |
| M23 | Voice notes: Telegram voice/audio + WhatsApp audio from a lead are downloaded and transcribed (openai-compatible `/audio/transcriptions`, `STT_API_KEY`/`STT_BASE_URL`/`STT_MODEL`), the transcript is handled like a typed reply (intent, AI answer, audit); no STT key → lead is asked to type, a person is flagged to listen; size cap; never fakes a transcript | ✅ implemented + verified (test.md "RE-M23") · user review pending |
| M24 | AI voice qualification call (`lead_ai_call_start`): Twilio call with speech `<Gather>` loop on signed webhooks; AI disclosure first, asks only missing questions (area, bedrooms, budget, timeline), captures answers to the lead, "agent/person" → transfer or call-back, "stop calling" → opt-out, turn cap, transcript + summary in the audit trail, call status callback; same guardrails as messages; no recording | ✅ implemented + verified (test.md "RE-M24") · user review pending |
| M25 | AI-written lead replies: when an LLM is configured, general/info replies are written by the model from the lead + matched stock only (chat style, short); guard rejects any price/property not in the given list, links, or overlong text → template fallback; no LLM → templates | ✅ implemented + verified (test.md "RE-M25") · user review pending |
| M26 | Native CRM adapters: HubSpot (contacts upsert by email), Salesforce (Lead upsert by external id `Helm_Lead_Id__c`), Zoho (Leads upsert, duplicate check on Email) on the same queued, retried `re.crm_sync` job; provider chosen in Lead automation, credentials only in env | ✅ implemented + verified (test.md "RE-M26") · user review pending |
| M27 | Background Web Push: VAPID keys in env, browser subscription (service worker), worker pushes new notifications once, expired subscriptions removed (404/410) | ✅ implemented + verified (test.md "RE-M27") · user review pending |
| M28 | Broker map: properties + open leads plotted per area (static area centroids), optional map tiles (`MAP_TILE_URL`), no-tile fallback; live agent location not built (needs consent + mobile app) | ✅ implemented + verified (test.md "RE-M28") · user review pending |
| M29 | Small gaps: timed AI pause ("pause AI for <lead> until 9 AM"), lead tools `lead_search`/`lead_get`/`lead_timeline`/`lead_followup_pause`/`lead_followup_resume` | ✅ implemented + verified (test.md "RE-M29") · user review pending |
| M30 | LLM fallback chain + cross-device: main LLM (`LLM_*`) -> fallback model on a separate provider (`LLM_FALLBACK_MODEL` + optional `LLM_FALLBACK_API_KEY`/`LLM_FALLBACK_BASE_URL`) -> deterministic templates; ledger marks ok/fallback/error per model; `GET /api/chat` reports the chain (names only). Installable web app (manifest + icons) for Windows, Mac, Android, iPhone; phone layouts verified | ✅ implemented + verified (test.md "RE-M30") · user review pending |
| M31 | Broker god's-eye map on the broker Overview (broker workspace only; own book only): MapLibre zoom/pan/pinch, layers properties / leads (dark = hot) / viewings / deal value heat / needs-attention rings (SLA breach, overdue follow-up), filters stage/owner/SLA/viewing days, live refresh every 20 s, area labels, plain/street/satellite base (`MAP_TILE_URL`, `MAP_SATELLITE_URL`), records with no known area counted not invented; `GET /v1/re/analytics/map`; chat "open god's eye map" (summary + hot leads + today's viewings). Not built: consent-gated agent live location (needs mobile app), exact geocoding (area centres + stable offset) | ✅ implemented + verified (test.md "RE-M31") · user review pending |
| M32 | Settings center + reset/retention (future_plan §13.12): read-only settings overview (profile, workspace, AI & safety, notifications, browser/computer sessions, retention, connected apps); reset with preview -> type RESET -> audit, scopes chat sessions / workspace view / full workspace; chats are archived (never deleted), chats with a run in flight and the current chat are kept, leads/deals/approvals/runs/audit/memory/connections never touched; weekly performance reset off by default (archives chats idle 7+ days, clears read notifications 7+ days old; worker claim prevents double runs). Migration `0035_maintenance` | ✅ implemented + verified (test.md "RE-M32") · user review pending |

## Full AI Agent Backend — Domain 3 Taxation & Auditing (Docs/tc-ai-agent-backend-implementation-plan.md)

| Slice | Scope delivered | Status |
|---|---|---|
| A1 | Feedback (`routes/feedback.ts` from Domain-Plan-08, unchanged) + migration `0039_feedback.sql` (table + audience; plan's 0037/0038 numbers are taken by tax migrations here) + `FEEDBACK_ADMIN_KEY` | ✅ implemented + verified (test.md TC-01) |
| B1–B4 | Tax operations engine `lib/tc-ops.ts` + `routes/tc-ops.ts` (`/v1/tc`: cases, clients = entities, audits with stages, catalog, settings, `[you]` portal step) + migration `0040_tc_records.sql` (firm-shared cases). Playbooks TC1 Client onboarding, TC2 Compliance calendar, TC3 Tax audit (44AB / Form 3CD, UDIN), TC4 Document request, TC5 Deadline scan, TC6 Filing acknowledgement, TC7 Fee invoice, TC8 Staff workload; installed with "Tax notice reply" | ✅ implemented + verified (test.md TC-02) |
| B5 | `payload_api/tc_ops/test_tc_ops.py` 39/39, `payload_api/feedback/test_tc_feedback.py` 33/33 | ✅ |
| C1–C2 | `agent-tools.ts` registers `tc_*` (firm from the calling user), `chat-v1.ts` prompt names TC1–TC8, `tax-notices.ts` exports `tcFirm` and installs TC playbooks | ✅ |
| Mapped to existing code (not duplicated) | tc-cases → tax notices (`/v1/tax/notices`); tc-staff → firm members (`/v1/tax/firm`); migrations 0027–0035 (entities/staff access/settings/cadence/web push/maintenance) already on this branch; tc-live/tc-map/tc-areas/tc-crm-sync/tc-webhooks are real-estate (lead map, area centroids, CRM lead sync) with no tax use in the plan's scope — not built | — |

### Status 2026-12-24 — Notice → reply workflows
- NR0–NR7 implemented (8 notice workflows: 7 new + NR3 "Tax notice reply"), plus the case Workflow tab picker and the chat `run NRx <ref> key: value` command. Evidence: `Docs/test.md` TAX-NR-01. Physical sign-off pending.
