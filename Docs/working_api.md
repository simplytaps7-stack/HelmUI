# Helm Working API Reference (`working_api.md`)

> **Purpose:** Single reference for APIs by step: what is implemented, working, verified, and signed off.  
> **Rule:** Update this file whenever API work changes. Mark an API "Working/Verified" only with evidence. Mark "Signed Off" only after your explicit physical sign-off for that step. Keep in sync with `implement.md`, `book-apr.md`, `test.md`, `appprove.md`, and `steps.md`.

## Status legend
- ✅ Working and automated/API verified
- 🧪 Implemented/API verified, awaiting your physical sign-off
- [ ] Planned / not implemented
- ❌ Failed / blocked

## Step 0 - Backend Installation and Setup

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | GET | `/health` | Legacy liveness/health | 2026-11-28 smoke verified |
| ✅ | GET | `/v1/health` | v1 liveness | 2026-11-28 smoke verified |
| ✅ | GET | `/v1/ready` | Readiness/dependency status | 2026-11-29 real DB check; returns `database:ok` with Postgres |
| ✅ | GET | `/api/chat` | Chat provider/config status | 2026-11-28 verified; returns configured/model |
| [ ] | POST | `/api/chat` | Chat proxy/tool-call pass-through | Implemented; needs real `OPENAI_API_KEY` smoke |
| [ ] | ALL | `/api/copilotkit` | CopilotKit runtime endpoint | Implemented; needs real `OPENAI_API_KEY` smoke |
| ✅ | ANY | unknown route | 404 error envelope | Standard envelope + `x-request-id` |

## Step 1 - App Shell / Navigation / Identity (✅ signed off 2026-11-29)

> **Sign-off:** User physically verified and explicitly signed off on 2026-11-29. APIs below are signed off/working.

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | POST | `/v1/auth/dev-session` | Dev-only session bootstrap | 2026-11-29; sets `helm_session` cookie; signed off |
| ✅ | POST | `/v1/auth/logout` | Logout/invalidate session | 2026-11-29; signed off |
| ✅ | GET | `/v1/me` | Current user/profile/preferences/identity/summary | 2026-11-29; DB-backed session; signed off |
| ✅ | PATCH | `/v1/me/preferences` | Persist preferences/theme | 2026-11-29; signed off |
| ✅ | GET | `/v1/agent/identity` | Get agent identity | 2026-11-29; signed off |
| ✅ | PATCH | `/v1/agent/identity` | Update agent identity | 2026-11-29; signed off |
| ✅ | GET | `/v1/workspace/summary` | Workspace counts/badges/active task | 2026-11-29; signed off |
| ✅ | GET | `/v1/threads?includeArchived=true` | List threads | 2026-11-29; signed off |
| ✅ | POST | `/v1/threads` | Create thread | 2026-11-29; signed off |
| ✅ | PATCH | `/v1/threads/:id` | Rename/update thread | 2026-11-29; signed off |
| ✅ | POST | `/v1/threads/:id/archive` | Archive thread | 2026-11-29; signed off |
| ✅ | GET | `/v1/notifications` | List notifications | 2026-11-29; signed off |
| ✅ | PATCH | `/v1/notifications/:id/read` | Mark notification read | 2026-11-29; signed off |
| ✅ | POST | `/v1/notifications/read-all` | Mark all notifications read | 2026-11-29; signed off |

## Step 2 - Chat / AI (✅ signed off 2026-11-29)

> **Status:** Signed off by user on 2026-11-29 after automated smoke/API checks and physical UI verification. Deferred by plan: real card hydration (Steps 3/9/10), binary upload/object storage/thread attach (Step 10), computer runtime (Step 9).

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | GET | `/v1/threads/:id/messages` | Load persisted thread messages/cards | 2026-11-29 `payload_api/step2/test_step2.py` pass; owner-scoped |
| ✅ | POST | `/v1/threads/:id/messages` | Persist message | 2026-11-29 verified; persists role/text/cards/toolTrace |
| ✅ | POST | `/v1/chat/runs` | Create chat run (SSE/JSON fallback) | 2026-11-29 JSON fallback + SSE smoke verified (`run.started,message.delta,message.completed,run.completed`); frontend `streamChatRun` wired |
| ✅ | POST | `/v1/chat/:runId/cancel` | Cancel server-side chat run | 2026-11-29 in-flight SSE cancel verified: `run.cancelled`, run status cancelled, partial assistant message persisted |
| ✅ | GET | `/v1/chat/runs/:runId` | Get chat run status | Implemented/owner-scoped; covered by Step 2 smoke/sign-off |
| ✅ | POST | `/v1/chat/messages/:id/choices` | Choice selection persistence | 2026-11-29 verified; frontend `chooseOption` wired; persists selection + updates card selectedId |
| ✅ | POST | `/v1/files/upload` | Upload attachment metadata stub | 2026-11-29 verified; frontend uploads metadata before chat prompt; binary/object storage deferred to Step 10 |
| ✅ | GET | `/v1/tasks/:id` | Task card hydration | 2026-11-29 501 `not_implemented` contract verified; signed off as stub contract (real hydration Step 3) |
| ✅ | GET | `/v1/browsers/:id` | Browser card hydration | Implemented Step 9 (real hydration from `browser_sessions`); signed off 2026-12-03. |
| ✅ | GET | `/v1/files/:id` | File card hydration | 501 stub contract signed off (real hydration Step 10) |
| ✅ | GET | `/v1/artifacts/:id` | Artifact card hydration | 501 stub contract signed off (deferred) |
| ✅ | GET | `/v1/actions/:id` | Action/review card hydration | 501 stub contract signed off (real hydration Step 3) |
| ✅ | GET | `/v1/computer/session` | Computer session get/create (legacy, deprecated) | 2026-11-29 verified stub. 2026-12-03 correction: retained for compatibility; Step 9 uses `/v1/computer/sessions*`. |
| ✅ | POST | `/v1/computer/session` | Computer session create/get (legacy, deprecated) | 2026-11-29 verified stub. 2026-12-03 correction: retained for compatibility; Step 9 uses `/v1/computer/sessions*`. |
| ✅ | POST | `/v1/computer/actions` | Computer session actions (legacy, deprecated) | 2026-11-29 verified queued stub. 2026-12-03 correction: retained for compatibility; Step 9 uses `/v1/computer/sessions/:id/action`. |

## Step 3 - Activity / Tasks / Approvals (✅ closed by user decision 2026-11-29)

> **Status:** Closed for sequencing by explicit user decision. Automated/API smoke 19/19 PASS. P3-01/02/03 physical PASS earlier; P3-04/05/06/07 physical UI redesign/re-verification deferred by user. External mail/calendar side effects intentionally deferred to Steps 7/8; approvals return explicit deferred `outcome_unknown`.

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | GET | `/v1/activity` | Activity feed | 2026-11-29 payload smoke PASS; P3-01 physical PASS |
| ✅ | GET | `/v1/actions` | List actions, supports `status` filter | 2026-11-29 payload smoke PASS |
| ✅ | POST | `/v1/actions` | Create action proposal | 2026-11-29 payload smoke PASS; hash+expiry+audit |
| ✅ | GET | `/v1/actions/:id` | Action detail/hydration | 2026-11-29 payload smoke PASS; owner-scoped |
| ✅ | POST | `/v1/actions/:id/approve` | Approve action | 2026-11-29 smoke PASS; idempotent; `outcome_unknown` deferred; P3-02 physical PASS |
| ✅ | POST | `/v1/actions/:id/deny` | Deny action | 2026-11-29 smoke PASS; idempotent/audited; P3-03 physical PASS |
| ✅ | GET | `/v1/actions/:id/audit` | Action audit | 2026-11-29 payload smoke PASS |
| ✅ | GET | `/v1/tasks` | Task list | 2026-11-29 payload smoke PASS |
| ✅ | POST | `/v1/tasks` | Create/delegate task | 2026-11-29 payload smoke PASS; P3-04 physical deferred by user decision |
| ✅ | GET | `/v1/tasks/:id` | Task detail/hydration | 2026-11-29 payload smoke PASS; P3-05 physical deferred by user decision |
| ✅ | GET | `/v1/tasks/:id/events` | Task events replay | 2026-11-29 payload smoke PASS; P3-05 physical deferred by user decision |
| ✅ | POST | `/v1/tasks/:id/input` | Task input | 2026-11-29 payload smoke PASS; P3-06 physical deferred by user decision |
| ✅ | POST | `/v1/tasks/:id/cancel` | Cancel task | 2026-11-29 payload smoke PASS; P3-06 physical deferred by user decision |
| ✅ | GET | `/v1/agent/status` | Agent/worker status | 2026-11-29 smoke PASS; derived from persisted task state; no SSE/worker runtime in Step 3 |
| ✅ | GET | `/v1/workspace/summary` | Workspace summary counts | 2026-11-29 smoke PASS; P3-07 physical deferred by user decision |

## Step 4 - Ideas (planned)

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| [ ] | GET | `/v1/ideas` | List ideas | Plan §4 |
| [ ] | POST | `/v1/ideas/refresh` | Refresh ideas | Plan §4 |
| [ ] | POST | `/v1/ideas/:id/accept` | Accept idea/create task | Plan §4 |
| [ ] | POST | `/v1/ideas/:id/dismiss` | Dismiss idea | Plan §4 |

## Step 5 - Goals (planned)

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| [ ] | GET | `/v1/goals` | List goals | Plan §5 |
| [ ] | POST | `/v1/goals` | Create goal | Plan §5 |
| [ ] | PATCH | `/v1/goals/:id/milestones/:milestoneId` | Toggle milestone | Plan §5 |
| [ ] | PATCH | `/v1/goals/:id` | Update goal/status | Plan §5 |

## ✅ Step 6 - Apps / Connections (Connections-only, Composio) — signed off (2026-12-05)

> **Scope:** Composio connector layer. Connections only (Gmail + Google Calendar + local Computer catalog entry). No raw Composio end-user search. No Memory CRUD. Step 1 Google Sign-In deferred (dev-session risk accepted).

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | GET | `/v1/connections/catalog` | Helm-supported connector catalog + per-user status | Smoke 200 (gmail/calendar/computer). |
| ✅ | GET | `/v1/connections` | List owner-scoped connections | Smoke 200; owner-scope negative PASS. |
| ✅ | POST | `/v1/connections/:provider/start` | Start Composio connect flow (redirect/intent) | Missing config returns explicit 503; live link-create 201 redirect for Gmail+Google Calendar. |
| ✅ | GET | `/v1/connections/:provider/callback` | Finalize connection callback | Invalid state 400; live callback completed; connections show connected. |
| ✅ | DELETE | `/v1/connections/:id` | Disconnect connection | Missing/cross-user 404; owner delete 200 then repeat 200. |
| [ ] | POST | `/v1/connections/:id/refresh` | Refresh connection status/capabilities (optional) | Deferred. |

## ✅ Step 7 - Mail (minimal Composio Gmail) — signed off (2026-12-05)

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | GET | `/v1/mail` | List mail | Smoke PASS. |
| ✅ | GET/PATCH | `/v1/mail/:id` | Read/update mail metadata | Implemented; owner-scoped. |
| ✅ | GET/POST/PATCH | `/v1/mail/drafts...` | Draft persistence | Smoke PASS. |
| ✅ | POST | `/v1/mail/sync` | Sync Gmail via Composio | Live 200 `ok=true count=20` (connected Gmail). |
| ✅ | POST | `/v1/mail/send` | Direct send blocked | 409 `approval_required`; approved send uses Step 3 executor. |

## ✅ Step 8 - Calendar (minimal Composio Google Calendar) — signed off (2026-12-05)

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | GET | `/v1/calendar/events` | List events | Smoke PASS. |
| ✅ | GET | `/v1/calendar/events/:id` | Event detail | Implemented; owner-scoped. |
| ✅ | POST | `/v1/calendar/sync` | Sync Google Calendar via Composio | Live 200 `ok=true count=0` (successful call). |
| ✅ | POST | `/v1/calendar/events` | Direct create blocked | 409 `approval_required`; mutations use Step 3 executor. |



## ✅ Step 5 - Goals (local-first) — signed off (2026-12-06)

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | GET | `/v1/goals` | List goals | 2026-12-06: `payload_api/step5/test_step5.py` 11/11 PASS on :8787. |
| ✅ | POST | `/v1/goals` | Create goal + milestones | 2026-12-06: smoke PASS. |
| ✅ | PATCH | `/v1/goals/:id` | Update goal/status | 2026-12-06: smoke PASS. |
| ✅ | PATCH | `/v1/goals/:id/milestones/:milestoneId` | Toggle milestone | 2026-12-06: smoke PASS. |
## ✅ Step 4 - Ideas (local-first) — signed off (2026-12-06)

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | GET | `/v1/ideas` | List ideas | 2026-12-06: `payload_api/step4/test_step4.py` 11/11 PASS on :8787. Signed off. |
| ✅ | POST | `/v1/ideas/refresh` | Refresh/generate ideas from local signals | 2026-12-06: smoke PASS. Signed off. |
| ✅ | POST | `/v1/ideas/:id/accept` | Accept idea, create linked task | 2026-12-06: smoke PASS (task linked). Signed off. |
| ✅ | POST | `/v1/ideas/:id/dismiss` | Dismiss idea with reason | 2026-12-06: smoke PASS. Signed off. |

## ✅ Step 10 - Files / Documents (local-first) — signed off (2026-12-06)

> **Scope:** local-first metadata + filesystem bytes (`FILES_DATA_DIR`) + metadata folder grouping. No S3/signed URLs (Step 12). Signed off by user chat (2026-12-06).

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | GET | `/v1/files` | List owner files | 2026-12-06 smoke 17/17 PASS on :8787 (`payload_api/step10/test_step10.py`) |
| ✅ | GET | `/v1/files/:id` | File detail | 2026-12-06 smoke PASS |
| ✅ | GET | `/v1/files/:id/content` | Authorized file content | 2026-12-06 smoke PASS |
| ✅ | GET | `/v1/files/:id/fields` | File field metadata | 2026-12-06 smoke PASS |
| ✅ | POST | `/v1/files/upload` | Upload/persist file bytes+metadata | 2026-12-06 smoke PASS; replaces Step 2 stub |
| ✅ | POST | `/v1/files/import` | Import file from safe source | 2026-12-06 smoke PASS (local-first base64/text; URL path guarded) |
| ✅ | POST | `/v1/files/:id/fill` | Fill/create copy | 2026-12-06 smoke PASS (new copy, original intact) |
| ✅ | PATCH | `/v1/files/:id` | Update folder/name metadata | 2026-12-06 smoke PASS |
| ✅ | DELETE | `/v1/files/:id` | Delete file + bytes | 2026-12-06 smoke PASS (200 then 404) |
| ✅ | GET | `/v1/files/:id` (hydration) | Real file hydration | 2026-12-06 smoke PASS; replaces Step 2 501 stub |

## ✅ Step 11 - Agent Tools / Capability Mapping (MVP, signed off 2026-12-06)

| Status | Method | Path | Purpose | Notes / Evidence |
|---|---|---|---|---|
| ✅ | GET | /v1/agent/tools | List agent tool manifests (schema/risk/approval) | 2026-12-06 smoke PASS. |
| ✅ | GET | /v1/agent/tools/:name | Get one tool manifest | PASS. |
| ✅ | POST | `/v1/agent/tools/:name/execute` | Validate + execute tool (owner-scoped, idempotent receipt). Side-effecting tools create Step 3 approval action. | PASS; `propose_event` => `approval_required` + `calendar.create` action awaiting review. Chat `/v1/chat/runs` also dispatches Step 11 tools. |
| ✅ | GET | /v1/agent/tools/runs/list | List owner-scoped tool execution receipts | PASS. |

Notes: deterministic registry (no LangGraph/second orchestration). 	rack_website returns 501 deferred to Step 12.

## Step 12 - Cross-Cutting Hardening (Plan §12) — ✅ signed off (2026-12-07)

**Preconditions:** Step 11 signed off (2026-12-06). Step 12 code implemented locally.

| Status | Method | Path | Notes |
|---|---|---|---|
| ✅ | POST | /v1/auth/dev-session | Gated: prod disabled; non-prod requires ALLOW_DEV_SESSION=true (or dev/test). |
| ✅ | GET | /v1/me | Contract preserved. |
| ✅ | POST | /v1/chat/runs | CSRF-protected for cookie auth; SSE emits IDs + heartbeat; durable run events persisted. |
| ✅ | GET | /v1/chat/runs/:runId | SSE replay via Last-Event-ID/lastEventId (buffer + DB fallback). |
| ✅ | GET | /v1/search?q= | Owner-scoped keyword search across tasks/messages/files/mail/goals/ideas/activity. |
| ✅ | GET | /v1/jobs | Owner-scoped job list. |
| ✅ | GET | /v1/jobs/:id | Owner-scoped job detail. |
| ✅ | POST | /v1/jobs/enqueue | Enqueue mail.sync|calendar.sync|ideas.refresh (owner-scoped). |
| ✅ | POST | /v1/jobs/worker/run-once | Claims/runs one queued job (owner-scoped trigger for controlled runs). |
| ✅ | GET | /v1/files/:id/signed-url | Issues signed HMAC token URL (expiry). |
| ✅ | GET | /v1/files/:id/content | Owner session or signed token+uid access; raw bytes. |
| ✅ | GET | /v1/browser/sessions/:id/stream | SSE IDs + recent event replay on reconnect. |
| ✅ | GET | /v1/computer/sessions/:id/stream | SSE IDs + recent event replay on reconnect. |

## Step 20 — Live Interactive Browser (Playwright + CDP + SSE, MVP) — smoke PASS (2026-12-10)

| Status | Method | Path | Notes |
|---|---|---|---|
| ✅ (smoke) | GET | /v1/browser/sessions/:id/live | Owner-scoped auth SSE proxy to browser-worker CDP screencast. 2026-12-10 smoke PASS on temp stack (`:18797`): ready+frame received, unauth 401. No WebRTC/DevTools MCP. |
| ✅ (smoke) | POST | /v1/browser/sessions/:id/input | Playwright real input (click/scroll/text/key). Smoke PASS (scroll+text 200). Web UI sends click/scroll/text/Enter/Backspace/Tab/Esc on human control. |
| ⏳ | - | P20-01 physical sign-off | Pending user UI verification on restarted normal stack (`:8787` was old code during check; not restarted by agent). |

**Notes:** CSRF/rate-limit/redaction active. Worker supports retry/backoff and worker loop/worker:once. Live Google OIDC prod env/credentials and S3 production credentials require environment setup.

