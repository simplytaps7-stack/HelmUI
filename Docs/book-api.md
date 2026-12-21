# Helm Backend API Evidence Log (book-apr.md)

> **Role:** API-level verification/evidence log only. `implement.md` is the single source of truth for rules, memory, progress, and current status. Read `implement.md` first; update this file only with endpoint evidence (status, verification date, notes/issues).

## API Status Log

| Step | Method | Path | Purpose | Status | Verified | Notes |
|---|---|---|---|---|---|---|
| 0 | GET | `/health` | Legacy liveness/health | Working | Yes (2026-11-28) | Returns `{"ok":true,"service":"helm-api"}`. |
| 0 | GET | `/v1/health` | v1 liveness | Working | Yes (2026-11-28) | Returns `{"ok":true,"service":"helm-api","version":"0.1.0"}`. |
| 0 | GET | `/v1/ready` | Readiness/dependency status | Working (scaffold) | Yes (2026-11-28) | Returns `api:ok`, `database:not_configured`, `redis:not_configured` until wired. |
| 0 | GET | `/api/chat` | Chat provider/config status | Working | Yes (2026-11-28) | Returns `{"configured":false,"model":"gpt-4o-mini"}` without key. |
| 0 | POST | `/api/chat` | Chat proxy/tool-call pass-through | Implemented, not smoke-tested with key | Partial | Requires `OPENAI_API_KEY` for real model call; returns structured 503 when missing. |
| 0 | ALL | `/api/copilotkit` | CopilotKit runtime endpoint | Implemented, not smoke-tested with key | Partial | Returns 503 when `OPENAI_API_KEY` missing. |
| 0 | GET | `/v1/me` | Current user/preferences scaffold | Working (scaffold) | Yes (2026-11-28) | Returns local dev user `usr_local_dev` and default theme. |
| 0 | PATCH | `/v1/me/preferences` | Preferences update scaffold | Implemented, not smoke-tested | Partial | Accepts `theme`; not persisted to DB yet. |
| 0 | ANY | unknown route | 404 error envelope | Working | Yes (2026-11-28) | `404 {"error":{"code":"not_found","message":"Route not found","retryable":false}}` with `x-request-id`. |
| 1 | POST | `/v1/auth/dev-session` | Dev-only session bootstrap | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | POST | `/v1/auth/logout` | Logout/invalidate session | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | GET | `/v1/me` | Current user/profile/preferences/identity/summary | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | PATCH | `/v1/me/preferences` | Persist preferences/theme | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | GET | `/v1/agent/identity` | Get agent identity | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | PATCH | `/v1/agent/identity` | Update agent identity | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | GET | `/v1/workspace/summary` | Workspace counts/badges/active task | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | GET | `/v1/threads` | List threads | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | POST | `/v1/threads` | Create thread | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | PATCH | `/v1/threads/:id` | Rename/update thread | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | POST | `/v1/threads/:id/archive` | Archive thread | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | GET | `/v1/notifications` | List notifications | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | PATCH | `/v1/notifications/:id/read` | Mark notification read | Working | Yes (2026-11-29) | Signed off Step 1. |
| 1 | POST | `/v1/notifications/read-all` | Mark all notifications read | Working | Yes (2026-11-29) | Signed off Step 1. |
| 2 | GET | `/v1/threads/:id/messages` | Load persisted thread messages | Working | Yes (2026-11-29) | Payload smoke + user physical sign-off. |
| 2 | POST | `/v1/threads/:id/messages` | Persist thread message | Working | Yes (2026-11-29) | Persists message/cards/toolTrace; signed off. |
| 2 | POST | `/v1/chat/runs` | Create chat run (SSE/JSON) | Working | Yes (2026-11-29) | SSE/JSON smoke + user physical sign-off. |
| 2 | POST | `/v1/chat/:runId/cancel` | Cancel chat run | Working | Yes (2026-11-29) | In-flight cancel smoke + user physical sign-off. |
| 2 | GET | `/v1/chat/runs/:runId` | Read chat run | Working | Yes (2026-11-29) | Owner-scoped; Step 2 sign-off. |
| 2 | POST | `/v1/chat/messages/:id/choices` | Persist choice selection | Working | Yes (2026-11-29) | Payload smoke + user physical sign-off. |
| 2 | POST | `/v1/files/upload` | Upload attachment metadata stub | Working (metadata stub) | Yes (2026-11-29) | Payload smoke + user physical sign-off; binary/object storage deferred to Step 10. |
| 2 | GET | `/v1/computer/session` | Get latest computer session | Working (stub, deprecated) | Yes (2026-11-29) | Smoke + user physical sign-off. 2026-12-03 correction: legacy Step 2 stub retained for compatibility; Step 9 desktop sessions use `/v1/computer/sessions*`. |
| 2 | POST | `/v1/computer/session` | Create computer session | Working (stub, deprecated) | Yes (2026-11-29) | Smoke + user physical sign-off. 2026-12-03 correction: legacy Step 2 stub retained for compatibility; Step 9 desktop sessions use `/v1/computer/sessions*`. |
| 2 | POST | `/v1/computer/actions` | Queue computer action | Working (stub, deprecated) | Yes (2026-11-29) | Smoke + user physical sign-off. 2026-12-03 correction: legacy Step 2 stub retained for compatibility; Step 9 desktop sessions use `/v1/computer/sessions/:id/action`. |
| 2 | GET | `/v1/tasks/:id` | Task hydration stub | Working (501 contract) | Yes (2026-11-29) | Contract smoke + user physical sign-off; real hydration deferred to Step 3. |
| 2 | GET | `/v1/browsers/:id` | Browser hydration (stub then real) | Working | Yes (2026-11-29 stub; 2026-12-03 real) | Stub contract signed off 2026-11-29. Step 9 real hydration from `browser_sessions`; Step 9 signed off 2026-12-03. |
| 2 | GET | `/v1/files/:id` | File hydration stub | Working (501 contract) | Yes (2026-11-29) | Stub contract signed off; real hydration deferred to Step 10. |
| 2 | GET | `/v1/artifacts/:id` | Artifact hydration stub | Working (501 contract) | Yes (2026-11-29) | Stub contract signed off; deferred. |
| 2 | GET | `/v1/actions/:id` | Action hydration stub | Working (501 contract) | Yes (2026-11-29) | Stub contract signed off; real hydration implemented in Step 3. |

## Step 3 - Activity / Tasks / Approvals (✅ closed by user decision 2026-11-29)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| GET | `/v1/activity` | ✅ Automated verified | `payload_api/step3/test_step3.py` 19/19 PASS | P3-01 physical PASS. |
| GET/POST | `/v1/actions`, `/v1/actions?status=awaiting_review` | ✅ Automated verified | Step 3 payload smoke PASS | Create/list/awaiting filter; hash+expiry+audit. |
| GET | `/v1/actions/:id` | ✅ Automated verified | Step 3 payload smoke PASS | Owner-scoped detail. |
| POST | `/v1/actions/:id/approve` | ✅ Automated verified | Step 3 payload smoke PASS | P3-02 physical PASS; deferred `outcome_unknown` for Steps 7/8. |
| POST | `/v1/actions/:id/deny` | ✅ Automated verified | Step 3 payload smoke PASS | P3-03 physical PASS; idempotent/audited. |
| GET | `/v1/actions/:id/audit` | ✅ Automated verified | Step 3 payload smoke PASS | Ordered audit trail. |
| GET/POST | `/v1/tasks` | ✅ Automated verified | Step 3 payload smoke 19/19 PASS | P3-04 physical UI re-verification deferred by explicit user decision. |
| GET | `/v1/tasks/:id` | ✅ Automated verified | Step 3 payload smoke PASS | P3-05 physical deferred by user decision. |
| GET | `/v1/tasks/:id/events` | ✅ Automated verified | Step 3 payload smoke PASS | P3-05 physical deferred by user decision. |
| POST | `/v1/tasks/:id/input` | ✅ Automated verified | Step 3 payload smoke PASS | P3-06 physical deferred by user decision. |
| POST | `/v1/tasks/:id/cancel` | ✅ Automated verified | Step 3 payload smoke PASS | P3-06 physical deferred by user decision. |
| GET | `/v1/workspace/summary` | ✅ Automated verified | Step 3 payload smoke PASS | P3-07 physical deferred by user decision. |
| GET | `/v1/agent/status` | ✅ Automated verified | Step 3 payload smoke 19/19 PASS | Derived from persisted task state; no SSE/worker runtime in Step 3. |

**Step 3 close note:** Closed for sequencing by explicit user decision on 2026-11-29; P3-04/05/06/07 UI redesign/re-verification deferred.


## Domain: Tax Notice (TN-0 endpoints live; WU-01..16 planned)

Source: `Docs/Tax_notice/tax_notice_response_reply.md` (WU-01..WU-16), `Docs/Tax_notice/tax_notice_planning.md`.

| Step | Method | Path | Purpose | Status | Verified | Notes |
|---|---|---|---|---|---|---|
| TN-0 | GET | `/v1/tax/notices` | List own notices (by deadline) with timeline (newest first) | Done | Yes | `{notices: Notice[]}`; 401 logged out |
| TN-0 | GET | `/v1/tax/notices/:id` | One notice | Done | Yes | other user -> 404 |
| TN-0 | POST | `/v1/tax/notices` | Register notice; optional imported timeline | Done | Yes | strict zod; ref unique per user (409); deadline YYYY-MM-DD; dept Income Tax/GST; 201 `{notice}` id `txn_*` |
| TN-0 | PATCH | `/v1/tax/notices/:id` | Partial update + optional `event` timeline text; data keys issues/evidence/reconcile/draft/approval (null deletes) | Done | Yes | unknown status 400; ref clash 409; other user 404 |
| TN-1 | POST | `/v1/tax/notices/extract` | Read a notice: `{fileId}` (uploaded via `/v1/files/upload`) or `{text}` -> `{extraction}` fields (page+line+text), dept, classification, issues, flags, summary, source | Done | Yes | nothing saved; 409 `processing` while the file is read (retry); 422 `unreadable`; other user's file 404; both/neither 400 |
| TN-1 | POST/PATCH | `/v1/tax/notices` `intake` | Store the intake with the WU-01 checkpoint | Done | Yes | `checkpoint.identity/authenticity/dates` must be `true` (else 400); `intake.fileId` must be the user's file (404); issues accept ref/amount/period/expectedEvidence |
| TN-2 | POST | `/v1/tax/notices/:id/evidence/match` | WU-04..06: required docs per issue, match the user's newest 200 files, verify, save evidence | Done | Yes | `{notice, report:{missing, duplicates, irrelevant, priorNotices, searched}}`; other user 404 |
| TN-2 | POST | `/v1/tax/notices/:id/requests` | Create client upload link `{docs?, days?}` (default: missing/incomplete/conflicting rows) | Done | Yes | 201 `{request:{id, token, path:/r/<token>, message, docs, expiresAt}}`; token shown once, SHA-256 stored; nothing missing 400 |
| TN-2 | GET / POST | `/v1/tax/notices/:id/requests`, `/:id/requests/:rid/revoke` | List links (no token) / revoke | Done | Yes | other user 404 |
| TN-2 | GET | `/v1/tax/requests/:token` (public) | Client sees ref, client, period, docs | Done | Yes | no login; 404 bad token; 410 expired/revoked; rate limit 30/min |
| TN-2 | POST | `/v1/tax/requests/:token/upload` (public) | `{index, name, mimeType, contentBase64}` → file in the CA's account (folder `Tax notices/<ref>`), case row + timeline | Done | Yes | type/size checks (shared `storeUpload`); 15mb JSON limit; max 50 files per link |
| TN-3 | POST | `/v1/tax/notices/:id/investigate` | — → findings per issue (support class, CA questions), proposed strategy, reconciliation rows, legal list | Done | Yes | frozen after submission (409) |
| TN-3 | POST | `/v1/tax/notices/:id/legal/:lid/verify` | `{url, note?}` → citation Verified with by/at/url | Done | Yes | CA only (403 associate); https .gov.in/.nic.in only (400); PATCH can never self-verify |
| TN-4 | POST | `/v1/tax/notices/:id/strategy/validate` | — → strategy validatedBy/at | Done | Yes | CA only; any strategy edit clears it |
| TN-4 | POST | `/v1/tax/notices/:id/draft` | `{instruction?}` → new version: AI (≤3 tries) else rule template; checks + validation report + annexures | Done | Yes | 409 strategy_not_validated / approved_locked / submitted |
| TN-5 | POST | `/v1/tax/notices/:id/approve` | `{exception?}` → approval {by, at, version, textHash}; status Approved | Done | Yes | CA only; failing checks need an exception (≥10 chars); PATCH cannot set approval |
| TN-5 | POST | `/v1/tax/notices/:id/return` | `{kind: re-verify\|redraft, task}` → CA task + AI reply in case chat, new version | Done | Yes | CA only; round 3 flags; 4th = 409 manual_takeover |
| TN-5 | GET/POST | `/v1/tax/notices/:id/submission/checklist`, `/submission` | `{ackNumber, submittedOn, portal, ackFileId?}` → status Submitted; text + annexure sha256 kept | Done | Yes | CA only; approved unchanged version only; Helm never files |
| TN-6 | POST | `/v1/tax/notices/:id/followups` | `{outcome, note?, deadline?, demand?}` → status/deadline/timeline | Done | Yes | only after submission; hearing/info request need a date |
| TN-6 | POST | `/v1/tax/notices` | `linkedTo` → follow-up notice linked both ways | Done | Yes | parent must be in the firm |
| G4 | GET/POST/DELETE | `/v1/tax/firm`, `/members`, `/members/:email` | `{email, role: ca\|associate}` | Done | Yes | owner only; one firm per email; migration `0038_tax_firm_members` |
| Assistant | POST | `/v1/tax/notices/:id/assistant` | `{message}` → Helm runs evidence/investigate/draft on request, replies in case chat | Done | Yes | never approves/verifies/validates/sends/submits; keyword fallback without AI |

## Step Evidence

### Real AI hardening (2026-12-21)
- **Verified:** 2026-12-21 against the Kilo gateway (`kilo-auto/free`, a reasoning model) from this cloud session, key passed as process environment only (never committed); plus fake model for repeatable tests.
- **Findings and fixes:** Node needs `NODE_USE_ENV_PROXY=1` behind an HTTPS proxy; reasoning model needs a large `max_tokens` (12000) and up to ~4 min per letter -> drafts/returns run in the background (`working`, case locked, page polls); validation false failures fixed (AY written out, curly quotes, words ending in "rs" read as Rs); missing docs cited as "Annexure X (doc)" now blocked; assistant prompt lists the real tabs/buttons.
- **Evidence:** `test_tax_background.py` 7/7; `tax-case-check.ts` 22/22; all earlier suites re-run green.
- **Known limits:** free model is slow (minutes per draft) and its letters may still fail checks -> Helm falls back to the rule template and says so; in-memory job tracking (one API process).

### TN-3..6 - Investigation, drafting, CA loop, submission, follow-up, firm roles, case assistant (2026-12-21)
- **Verified:** 2026-12-21, local dev (Postgres, dev session, Chromium desktop + phone width); AI path with `payload_api/tax/fake_llm.py` (no real model here).
- **Evidence:** `apps/api/scripts/tax-case-check.ts` 18/18; `payload_api/tax/test_tax_tn3_6.py` 56/56; `test_tax_assistant.py` 11/11 (+2/2 with AI=1); `ui_tn3_6.cjs` 16/16; `ui_assistant.cjs` 6/6; earlier suites re-run green (TN-0 26/26, TN-1 15/15, TN-2 24/24, memory 12/12, ui_tn0 15/15, ui_tn1 15/15, ui_tn2 12/12, retention 6/6); api + web typecheck/build pass; migration `0038_tax_firm_members` applied.
- **Key files:** `apps/api/src/lib/tax-case.ts`, `routes/tax-notices.ts`, `apps/web/src/tax/CaseWork.tsx`, `Workspace.tsx`, `tax-workspace.css`.
- **Known limits:** legal library covers the 5 rule-pack sections only (statute pointers, no case law); without an AI model the template cannot apply a free-text CA task (Helm says so in the chat); portal submission is manual; physical UI sign-off pending.

### TN-2 - Evidence: required docs, matching, verification, client upload (2026-12-21)
- **Verified:** 2026-12-21, local dev (Postgres, dev session, Chromium desktop + phone viewport).
- **Evidence:** `apps/api/scripts/tax-evidence-check.ts` 14/14; `tax-intake-check.ts` 11/11; `payload_api/tax/test_tax_tn2.py` 24/24; `payload_api/tax/ui_tn2_evidence.cjs` 12/12; TN-0/TN-1 suites unchanged (25/25, 15/15, 15/15, 15/15); api + web typecheck/build pass; migration `0037_tax_doc_requests` applied.
- **Key files:** `apps/api/src/lib/tax-evidence.ts`, `routes/tax-notices.ts`, `routes/files.ts` (`storeUpload`), `app.ts` (15mb on upload routes), `docker/nginx.conf` (`client_max_body_size 15m`, not run here), `apps/web/src/tax/ClientUpload.tsx`, `Workspace.tsx`.
- **Known limits:** matching uses names, first 400 chars and PAN/GSTIN/period found in extracted text (scans need OCR); newest 200 files searched; Helm never emails the link; client uploads are re-verified only when the CA runs Find & verify.

### TN-1 - Notice intake, classification, issue rows (2026-12-21)
- **Verified:** 2026-12-21, local dev (Postgres, dev session, Chromium).
- **Evidence:** `apps/api/scripts/tax-intake-check.ts` 10/10; `payload_api/tax/test_tax_tn1.py` 15/15; `payload_api/tax/ui_tn1_intake.cjs` 15/15 (upload -> form filled -> blocked until 3 confirmations -> saved with intake; pasted 143(2) kept with no-rule-pack warning); TN-0 suites still 25/25 and 15/15; api + web typecheck/build pass.
- **Key files:** `apps/api/src/lib/tax-intake.ts`, `apps/api/src/routes/tax-notices.ts`, `apps/web/src/tax/Workspace.tsx`, fixture `payload_api/tax/sample_142_notice.txt`.
- **Known limits:** pattern-based reader (no AI enrichment yet); scanned notices need the OCR service; paragraph numbers not captured.

### TN-0 - Tax notice storage + API + G1/G2/G3 (2026-12-21)
- **Verified:** 2026-12-21, local dev (Postgres, dev session, fake OpenAI-compatible stub for chat).
- **Evidence:**
  - `payload_api/tax/test_tax_tn0.py` 25/25 (CRUD, validation, 409s, owner scope 404, reset preview keeps tax cases, full reset leaves cases + timelines)
  - `payload_api/tax/ui_tn0_persistence.cjs` 15/15 (workspace saves to server, browser cases moved once, failed save shows 'Not saved', other user isolated)
  - `apps/api/scripts/tax-retention-check.ts` 5/5 (old tax notice + live memory kept; expired memory + old generic rows purged); `check-lead-retention.ts` PASS
  - `payload_api/tax/test_tax_memory_recall.py` 12/12 (saved + candidate memory in chat system prompt; sensitive/forgotten excluded; framed as data)
  - `pnpm --filter @helm/api typecheck/build`, `pnpm --filter @helm/web typecheck/build` pass
- **Key files:** `apps/api/src/db/migrations/0036_tax_notices.sql`, `db/schema.ts`, `routes/tax-notices.ts`, `lib/data-retention.ts`, `routes/workspace-settings.ts`, `lib/self-improve.ts` (`memoryRecall`), `routes/chat-v1.ts`, `apps/web/src/tax/Workspace.tsx`.
- **Known gaps:** generic chats/actions still purge after 7 days; the tax case chat (TN-4/TN-5) must be exempted when built. Legal/submission fields arrive with TN-3/TN-5.


### Step 0 - Backend Installation and Setup
- **Verified:** 2026-11-28 (dev server smoke test).
- **Evidence:**
  - `pnpm --filter @helm/api typecheck` pass
  - `pnpm --filter @helm/api build` pass
  - Smoke: `/health`, `/v1/health`, `/v1/ready`, `/api/chat`, `/v1/me`, unknown 404
- **Key files:** `apps/api/src/app.ts`, `index.ts`, `config/env.ts`, `lib/logger.ts`, `middleware/request-id.ts`, `middleware/errors.ts`, `middleware/auth.ts`, `routes/health.ts`, `routes/chat.ts`, `routes/me.ts`, `types/express.d.ts`, `apps/api/.env.example`.
- **Known issues / pending verification:**
  - DB/Redis connections and real readiness checks
  - Real session/OIDC auth and owner scoping from DB
  - Persistent preferences/identity
  - Idempotency storage, audit/event DB persistence
  - Real OpenAI/CopilotKit runtime verification with API key

## Step 9 - Browser / Agent Computer (completed and physically signed off 2026-12-03)

> **Sign-off:** User approved Step 9 before Step 4 and physically signed off 2026-12-03. Desktop/computer runtime kept as-is. Legacy Step 2 computer stubs kept deprecated, not removed. Contract: keep v1 session paths; add DELETE + SSE stream.

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| GET/POST | /v1/browser/sessions | Working | 2026-12-03 Step 9 smoke PASS (23/23) + user sign-off | Owner-scoped browser sessions. |
| GET | /v1/browser/sessions/:id | Working | 2026-12-03 smoke PASS | Owner-scoped detail. |
| POST | /v1/browser/sessions/:id/navigate|input|control|close | Working | 2026-12-03 smoke PASS | Existing contract kept. |
| GET | /v1/browser/sessions/:id/read|screenshot | Working | 2026-12-03 smoke PASS | Worker-dependent. |
| DELETE | /v1/browser/sessions/:id | Working | 2026-12-03 smoke PASS (idempotent) | Contract closed. |
| GET | /v1/browser/sessions/:id/stream | Working | 2026-12-03 smoke PASS | SSE session events. |
| GET | /v1/browser/sessions/:id/live | Working (smoke) | 2026-12-10 Step 20 smoke PASS (`:18797` temp stack) | Owner-scoped live CDP screencast SSE proxy; unauth 401. No WebRTC/DevTools MCP. |
| GET/POST | /v1/computer/sessions | Working | 2026-12-03 smoke PASS | Desktop/BrowserOS Neo mode; runtime kept as-is. |
| GET | /v1/computer/sessions/:id | Working | 2026-12-03 smoke PASS | Owner-scoped detail. |
| POST | /v1/computer/sessions/:id/action|control|close | Working | 2026-12-03 smoke PASS | Existing contract kept. |
| GET | /v1/computer/sessions/:id/observe|screenshot | Working (partial evidence) | 2026-12-03 smoke PASS observe; screenshot not separately smoke-asserted | KDE/control dependent. |
| DELETE | /v1/computer/sessions/:id | Working | 2026-12-03 smoke PASS | Contract closed. |
| GET | /v1/computer/sessions/:id/stream | Working | 2026-12-03 smoke PASS | SSE contract closed. |
| GET | /v1/browsers/:id | Working | 2026-12-03 smoke PASS | Real hydration from `browser_sessions`; replaces Step 2 501 stub behavior. |
| GET/POST | /v1/computer/session + POST /v1/computer/actions | Legacy stub retained (deprecated) | Step 2 smoke 2026-11-29 | Kept for compatibility; not Step 9 target contract. |
## ✅ Step 6 — Connections (Composio connector layer, Connections only) (2026-12-05)

**Status:** Completed and physically signed off by user (2026-12-05).

| ID | Check | Result | Evidence |
|---|---|---|---|
| C6-SCHEMA | connections schema/migration | PASS | `0004_step6_connections.sql` applied. |
| C6-CATALOG | catalog list/search | PASS | Smoke: 3 items incl. `google-gmail`, `google-calendar`, `computer`. |
| C6-LIST | connections list owner-scoped | PASS | List shape PASS; cross-user delete 404. |
| C6-START | connect start (Composio) | PASS | Explicit 503 when missing config; live link-create 201 redirect for Gmail+Google Calendar. |
| C6-CALLBACK | callback finalize/state validation | PASS | Invalid state 400; live connect completed; Gmail/Calendar connected with external account IDs. |
| C6-DISCONNECT | disconnect/delete | PASS | Missing 404; owner disconnect 200 then repeat 200. |
| C6-UI | Apps UI wired to backend | PASS | User confirmed Composio connected in Apps. |
| C6-BUILD | Static checks | PASS | API/web typecheck + API build PASS. |
| C6-SMOKE | Step 6 payload smoke | PASS | `python payload_api/step6/test_step6.py --base-url http://localhost:8791` => 7 PASS, 0 FAIL. |

## ✅ Step 7 — Mail (minimal Composio Gmail) (2026-12-05)

| ID | Check | Result | Evidence |
|---|---|---|---|
| C7-SCHEMA | mail schema/migration | PASS | `0006_step7_8_mail_calendar.sql` applied. |
| C7-API | list/drafts/sync/blocked send | PASS | Smoke 6 PASS (`payload_api/step7/test_step7.py`). |
| C7-LIVE | live Gmail sync | PASS | `POST /v1/mail/sync` => 200 `ok=true count=20`. |
| C7-SIGNOFF | physical sign-off | PASS | User confirmed Steps 6-8 completed (2026-12-05). |

## ✅ Step 8 — Calendar (minimal Composio Google Calendar) (2026-12-05)

| ID | Check | Result | Evidence |
|---|---|---|---|
| C8-SCHEMA | calendar schema/migration | PASS | `0006_step7_8_mail_calendar.sql` applied. |
| C8-API | list/sync/blocked direct mutation | PASS | Smoke 4 PASS (`payload_api/step8/test_step8.py`). |
| C8-LIVE | live Google Calendar sync | PASS | `POST /v1/calendar/sync` => 200 `ok=true count=0` (successful call). |
| C8-SIGNOFF | physical sign-off | PASS | User confirmed Steps 6-8 completed (2026-12-05). |



## ✅ Step 5 - Goals (local-first) — signed off (2026-12-06)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| GET | `/v1/goals` | ✅ Signed off | 2026-12-06: `payload_api/step5/test_step5.py` 11/11 PASS (:8787) | Owner-scoped list. |
| POST | `/v1/goals` | ✅ Signed off | 2026-12-06: smoke PASS | Creates goal + milestones. |
| PATCH | `/v1/goals/:id` | ✅ Signed off | 2026-12-06: smoke PASS | Status transition validated. |
| PATCH | `/v1/goals/:id/milestones/:milestoneId` | ✅ Signed off | 2026-12-06: smoke PASS | Toggle done. |
## ✅ Step 4 - Ideas (local-first) — signed off (2026-12-06)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| GET | `/v1/ideas` | ✅ Signed off | 2026-12-06: `payload_api/step4/test_step4.py` 11/11 PASS (:8787) | Owner-scoped list. |
| POST | `/v1/ideas/refresh` | ✅ Signed off | 2026-12-06: smoke PASS | Local deterministic signals (mail/calendar/files/tasks/starter). |
| POST | `/v1/ideas/:id/accept` | ✅ Signed off | 2026-12-06: smoke PASS | Creates linked task. |
| POST | `/v1/ideas/:id/dismiss` | ✅ Signed off | 2026-12-06: smoke PASS | Stores reason. |

## ✅ Step 10 - Files / Documents (local-first) — signed off (2026-12-06)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| GET | `/v1/files` | ✅ Signed off | 2026-12-06: `payload_api/step10/test_step10.py` 17/17 PASS (:8787) | Owner-scoped list. |
| GET | `/v1/files/:id` | ✅ Signed off | 2026-12-06: smoke PASS | Owner-scoped detail. |
| GET | `/v1/files/:id/content` | ✅ Signed off | 2026-12-06: smoke PASS | Local authorized bytes. |
| GET | `/v1/files/:id/fields` | ✅ Signed off | 2026-12-06: smoke PASS | Field metadata. |
| POST | `/v1/files/upload` | ✅ Signed off | 2026-12-06: smoke PASS | Replaces Step 2 metadata-only stub. |
| POST | `/v1/files/import` | ✅ Signed off | 2026-12-06: smoke PASS | Local-first import (base64/text/url with SSRF guard). |
| POST | `/v1/files/:id/fill` | ✅ Signed off | 2026-12-06: smoke PASS | New filled copy; original intact. |
| PATCH | `/v1/files/:id` | ✅ Signed off | 2026-12-06: smoke PASS | Folder/name metadata update. |
| DELETE | `/v1/files/:id` | ✅ Signed off | 2026-12-06: smoke PASS | Deletes DB row + stored bytes. |
| GET | `/v1/files/:id` (hydration) | ✅ Signed off | 2026-12-06: smoke PASS | Replaces Step 2 501 stub. |

## Step 11 — Agent Tools / Capability Mapping (MVP, 2026-12-06)

- Implemented deterministic agent tool registry (not UI/browser tools): manifests + Zod-validated execute + owner scope + idempotent receipts (`agent_tool_runs`).
- Tools mapped to existing services: 
ead_email, search_email, draft_email (draft only), create_goal, list_goals, list_tasks, 
emember (local memory/activity record), open_screen (client action payload).
- Side-effect safety: `propose_event` creates Step 3 `calendar.create` action (`awaiting_review`) via approval gate; no direct calendar mutation. `track_website` explicit 501 (Step 12).
- Evidence: API/web typecheck PASS, API build PASS, migration  010_step11_agent_tool_runs PASS, smoke payload_api/step11/test_step11.py --base-url http://localhost:8797 => 12/12 PASS.
- Sign-off: ✅ user signed off Step 11 MVP 2026-12-06 (working; improvements to fix later).

## Step 12 — Cross-Cutting Hardening (Plan §12) — ✅ signed off (2026-12-07)

- Implemented: dev-session gate (ALLOW_DEV_SESSION/prod blocked), CSRF middleware for cookie-auth mutating requests, in-memory rate limits (auth/chat/connections/actions/agent-tools), expanded secret redaction, jobs/outbox ( 011_step12_jobs) with enqueue/run-once API and worker dispatch (action/mail/calendar/ideas) + retry/backoff, signed file access URL/token (/v1/files/:id/signed-url + tokenized content access), durable chat run event log ( 012_step12_chat_run_events) with Last-Event-ID replay + DB fallback, browser/desktop SSE IDs + recent event replay, owner-scoped /v1/search, web localStorage source-of-truth removed (settings persisted via preferences API).
- Evidence: 
px tsc --noEmit --project apps/api/tsconfig.json PASS; pnpm --filter @helm/api build PASS; pnpm --filter @helm/web typecheck PASS; migrations applied ( 011,  012); python payload_api/step12/test_step12.py --base-url http://localhost:8799 => 12/12 PASS; python payload_api/step11/test_step11.py --base-url http://localhost:8799 => 12/12 PASS.
- Physical sign-off: ✅ user confirmed "ok 12 is sign off" (2026-12-07). Google sign-in verified working (2026-12-06). Remaining production ops (deferred): S3 production credentials/adapter selection if needed; prod env hardening (`ALLOW_DEV_SESSION=false`, HTTPS/secrets).


## Step 13 - Workflow Playbook Foundation (✅ signed off 2026-12-07)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| GET/POST | `/v1/playbooks` | ✅ | 2026-12-07: `payload_api/step13/test_step13.py` 10/10 PASS | Owner-scoped list/create; create accepts mixed visual+non-visual steps. |
| GET/PATCH/DELETE | `/v1/playbooks/:id` | ✅ | 2026-12-07: smoke PASS | Owner-scoped detail/update/delete; cross-user 404. |
| GET/POST | `/v1/playbooks/:id/versions` | ✅ | 2026-12-07: smoke PASS | Draft versions, immutable per version number. |
| GET | `/v1/playbooks/:id/versions/:version` | ✅ | 2026-12-07: smoke PASS | Version detail; missing 404. |

## Step 14 - Run engine + live history (✅ signed off 2026-12-20)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| POST/GET | `/v1/playbooks/:id/runs` | Implemented | 2026-12-08: `payload_api/step14/test_step14.py` 21/21 PASS | Start/list runs for playbook (owner-scoped, idempotencyKey supported). |
| GET | `/v1/workflow-runs/:id` | Implemented | 2026-12-08: smoke PASS | Run detail with step states/history. |
| GET | `/v1/workflow-runs/:id/events` | Implemented | 2026-12-08: smoke PASS | SSE + `Last-Event-ID` replay. |
| POST | `/v1/workflow-runs/:id/cancel` | Implemented | 2026-12-08: smoke PASS (terminal idempotent) | Owner-scoped cancel. |

Evidence (2026-12-08): migration `0014_step14_workflow_runs.sql` applied; web typecheck PASS; API typecheck PASS (after `workflow-runs.ts` typing fix); API build PASS; smoke `python payload_api/step14/test_step14.py --base-url http://localhost:8787` => 21/21 PASS. Regressions: Step 11 12/12 PASS, Step 12 12/12 PASS, Step 13 smoke PASS. Physical sign-off pending.

Follow-up (2026-12-08): chat playbook fast-path now uses in-memory cache read/set for playbook lookup + selected version (TTL 30s) with DB fallback; invalidation remains wired on playbook/version/recording changes. API typecheck/build PASS. Redis still not added.
Follow-up (2026-12-08): fast-path now also polls workflow run status and emits chat progress/final-status deltas (deterministic; no LLM planning). API typecheck PASS; Step 14/15/16 smokes PASS (21/21, 17/17, 14/14).
Follow-up (2026-12-08): deterministic runner expanded for common browser/desktop recorded actions (browser navigate/read/screenshot/input; desktop observe/open_url/wait/wait_for/click/type/key/scroll/move/drag/screenshot); unsupported actions return explicit no-fake-replay note. Playbooks list endpoint now uses in-memory cache read/set (TTL 30s) with existing invalidation. API typecheck/build PASS; Step 13/14/15/16 smokes PASS (10/10,21/21,17/17,14/14).
Follow-up (2026-12-08): added manual "Save as playbook" from succeeded workflow run (POST /v1/workflow-runs/:id/save-playbook, owner-scoped, draft only) + Workflows UI button. Manual API smoke PASS (201 success, 404 owner-scope, 409 failed run).

## Step 15 - Record demo -> draft playbook (✅ signed off 2026-12-20)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| POST | /v1/workflow-recordings/start | Implemented | 2026-12-08: Step 15 smoke PASS | Starts owner-scoped desktop/browser recording; desktop starts KDE workflow; duplicate active => 409. |
| POST | /v1/workflow-recordings/:id/stop | Implemented | 2026-12-08: Step 15 smoke PASS | Stops recording, captures events/evidence refs; idempotent when already stopped. |
| GET | /v1/workflow-recordings | Implemented | 2026-12-08: Step 15 smoke PASS | Owner-scoped list. |
| GET | /v1/workflow-recordings/:id | Implemented | 2026-12-08: Step 15 smoke PASS | Owner-scoped detail. |
| POST | /v1/workflow-recordings/:id/draft | Implemented | 2026-12-08: Step 15 smoke PASS | Converts recording to draft playbook version (new version/playbook), never auto-publish. |

Evidence (2026-12-08): migration  015_step15_workflow_recordings.sql applied; API/web typecheck PASS; API build PASS; python payload_api/step15/test_step15.py --base-url http://localhost:8787 => 17/17 PASS. Regressions: Step 11 12/12, Step 12 12/12, Step 13 10/10, Step 14 21/21 PASS. Physical sign-off pending (user deferred).

## Step 16 - Visual flow + safe manual improvement (✅ signed off 2026-12-20)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| GET | `/v1/playbooks/:id/graph` | Implemented | 2026-12-08: Step 16 smoke PASS | Owner-scoped graph payload for version (nodes/edges/backendOnly). |
| POST | `/v1/workflow-runs/:id/suggest-fix` | Implemented | 2026-12-08: Step 16 smoke PASS | Failed-run-only; creates NEW draft version with suggestedFix metadata; no publish/permission expansion. |
| POST | `/v1/playbooks/:id/versions/:version/publish` | Implemented | 2026-12-08: Step 16 smoke PASS | Explicit publish; prior versions remain selectable. |

Evidence (2026-12-08): API/web typecheck PASS; API/web build PASS; `python payload_api/step16/test_step16.py --base-url http://localhost:8787` => 14/14 PASS. Regressions: Step 11 12/12, Step 12 12/12, Step 13 10/10, Step 14 21/21, Step 15 17/17 PASS. Physical sign-off pending (user deferred).

UI follow-up (2026-12-08): React Flow (@xyflow/react) n8n-style editor added in Workflows UI (drag/connect/add/remove nodes, node detail/status panel, save graph as NEW draft version via existing POST /v1/playbooks/:id/versions). Web typecheck PASS. Physical sign-off still pending.
UI follow-up (2026-12-08): Node detail panel now includes action/input, execution output/error, approval/action IDs, timestamps, and embedded step evidence media/links (video/screenshot) when available. Web typecheck PASS.

## Step 17 — Skills + Helm Safety Sentinel (read-only MVP, post-Step-16 extension) — signed off (2026-12-09)

| Method | Path / Tool | Status | Evidence | Notes |
|---|---|---|---|---|
| POST | Step 11 tool `skills_list` (`/v1/agent/tools/skills_list/execute`) | Working (read-only) | 2026-12-09: Step 17 smoke PASS (`payload_api/step17/test_step17.py --base-url http://localhost:8787` 17/17) | Returns only Safety-Sentinel-approved bundled/local skills + scan metadata; no side effects. |
| POST | Step 11 tool `skill_view` (`/v1/agent/tools/skill_view/execute`) | Working (read-only) | 2026-12-09: smoke PASS | Approved skill content returned with untrusted-instructions note; unknown/non-approved => 404 (no content leak); invalid name => 400. |
| GET | `/v1/agent/tools` (manifest) | Working | 2026-12-09: smoke PASS | Includes `skills_list` and `skill_view` manifests. |

## Step 18 — Skills Controlled Install/Enable + Hardening (post-Step-16 extension) — ✅ signed off 2026-12-20, user-directed sweep (2026-12-09)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| POST | `/v1/skills/scan` | Working | 2026-12-09: Step 18 smoke PASS (17/17) | Scans allowlisted bundled source via Step 17 Safety Sentinel; persists scan report row; returns decision/score/hash/findings. |
| POST | `/v1/skills/install` | Working | 2026-12-09: smoke PASS | Installs approved skill as disabled-by-default; warning => pending approval; blocked/quarantined => 409 `skill_blocked`. |
| POST | `/v1/skills/:id/approve` | Working | 2026-12-09: smoke PASS | Manual approval for warning only; blocked/quarantined not approvable. |
| POST | `/v1/skills/:id/enable` | Working | 2026-12-09: smoke PASS | Enable allowed only for approved or warning+manual approval; stale approval cleared when hash/decision changed. |
| POST | `/v1/skills/:id/disable` | Working | 2026-12-09: smoke PASS | Owner-scoped disable. |
| GET | `/v1/skills` | Working | 2026-12-09: smoke PASS | Owner-scoped installation list with scan status/decision/enabled flags. |
| GET | `/v1/skills/scans` | Working | 2026-12-09: smoke PASS | Owner-scoped scan history (filterable by `skillName`). |



## Step 19 — Agent Identity Customization (name/avatar/POV/chat commands) — ✅ signed off 2026-12-20 (2026-12-09)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| GET/PATCH | `/v1/agent/identity` | Working | 2026-12-09: Step 19 smoke 8/8 PASS | Persists `name,tone,avatar,pov,showChatUpdates`; avatar accepts preset or safe `http(s)`/`data:image` URL; invalid avatar rejected. |
| GET | `/v1/me` | Working | 2026-12-09: smoke PASS | Returns identity including `pov`. |

## Step 20 — Live Interactive Browser (Playwright + CDP + SSE, MVP) — ✅ signed off 2026-12-20 (2026-12-10)

| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| GET | `/v1/browser/sessions/:id/live` | Working (smoke) | 2026-12-10: `python payload_api/step20/test_step20.py --base-url http://localhost:18797` PASS (`ok:true`, `live.ready:true`, `live.frame:true`, `unauth:401`) | Authenticated owner-scoped SSE proxy to browser-worker CDP screencast stream. No WebRTC; no Chrome DevTools MCP. |
| POST | `/v1/browser/sessions/:id/input` | Working (smoke) | 2026-12-10: same smoke PASS (`scroll` + `text` input 200, `actor:'human'`) | Playwright real input path (click/scroll/text/key). Web UI wired for click/scroll/text/Enter/Backspace/Tab/Esc when human control active. |
| GET | browser-worker `/sessions/:id/stream` | Working (smoke via proxy) | 2026-12-10: smoke PASS | Worker attaches CDP to Playwright page, emits `ready`/`frame` SSE events; keepalive + cleanup. |

**Notes:** Static checks PASS (api/worker/web typecheck). Smoke run used isolated temp API `:18797` + worker `:18796` (current code). Normal `:8787` API was old code during check (returned 404 for `/live`) and was not restarted by agent. P20-01 physical UI sign-off still pending.

### Step 14 - Workflow correction pass (2026-12-11, in progress, no new step)
| Method | Path | Status | Evidence | Notes |
|---|---|---|---|---|
| POST/GET | /v1/playbooks/:id/runs, /v1/workflow-runs/:id, /v1/workflow-runs/:id/events | PASS (smoke regression) | `python payload_api/step14/test_step14.py --base-url http://localhost:8787` => 31/31 PASS (2026-12-11) | Existing Step 14 contract preserved after runner hardening. |
| POST | /v1/actions/:id/approve (workflow.approval resume path) | PASS (smoke regression) | Step 14 smoke 31/31 PASS (approval pause/resume case) | No duplicate side-effect restart proof still pending physical/manual P14-01. |
| n/a | workflow step contract (internal) | PASS (code+smoke baseline) | `apps/api/src/lib/workflow-runs.ts` + API/web typecheck PASS; Step 14/15/16 smokes PASS | Step states/events now carry input/tool/action/output/status/error/startedAt/finishedAt/idempotencyKey; side-effect calls include step idempotency key. |

### Step 14 - Workflow correction pass (2026-12-11, execution complete in code/smoke; physical sign-off skipped by user)
| Area | Status | Evidence | Notes |
|---|---|---|---|
| Step 14 runner contract/idempotency | PASS | `apps/api/src/lib/workflow-runs.ts`, `apps/web/src/api.ts`, `apps/browser-worker/src/index.ts`; API/web/browser-worker typecheck PASS; API build PASS; `python payload_api/step14/test_step14.py --base-url http://localhost:8799` => 32/32 PASS | Step state/event persists input/tool/action/output/status/error/startedAt/finishedAt/idempotencyKey; resumed interrupted running step keeps same key; approval action deduped per run+step; waiting_approval recovery reconciles decided action. |
| Step 15/16 regression | PASS | Step 15 17/17 PASS (8787), Step 16 14/14 PASS (8799), Step 11 12/12 PASS (8799) | No new step/migration. Physical sign-offs P14-01/P15-01/P16-01 intentionally skipped per user instruction. |

### Step 14 - StepRun model completion (2026-12-11, additive)
| Area | Status | Evidence | Notes |
|---|---|---|---|
| workflow_step_runs (first-class StepRun) | PASS | `apps/api/src/db/migrations/0019_step14_workflow_step_runs.sql`, `apps/api/src/db/schema.ts`, `apps/api/src/lib/workflow-runs.ts`, `apps/api/src/routes/workflow-runs.ts`, `apps/web/src/api.ts` | Additive table stores per-step run rows (input/tool/action/output/status/error/timestamps/idempotency/actionId). Run start/detail/cancel responses include `stepRuns`; UI prefers `stepRuns`. |
| Verification | PASS | API/web/browser-worker typecheck PASS, API build PASS, migration applied, Step 14 32/32 + stepRuns proof 5/5, Step 15 17/17, Step 16 14/14, Step 11 12/12 | No new step/migration-destructive change. Physical sign-off still user action. |

### RE-M1 - Lead model v2 (2026-12-20)
| Endpoint | Change | Evidence |
|---|---|---|
| `GET /v1/re/leads` | Returns leads owned by caller plus leads assigned to caller by an owner whose active team lists caller's email; each lead has `access` (owner/assignee), `priority`, `contactState`, `consent`, `score`, `scoreReasons`, `qualification`, `nextAction`, `lostReason`, `slaDueAt`, `firstResponseAt`, `lastContactAt`, `assignedUserId`; stats add `priorities`, `slaBreached` | test_re_leads 40/40 |
| `GET /v1/re/leads/assignees` | Active team members with a Helm login the caller can assign to | test_re_leads 40/40 |
| `POST /v1/re/leads` | Stages: new, contacting, contacted, qualified, nurturing, viewing, offer, closing, won, lost, dormant; `409 duplicate_lead` {existingId} on same email/phone; SLA due = +5 min | test_re_leads 40/40 |
| `PATCH /v1/re/leads/:id` | `400 lost_reason_required`, `400 won_evidence_required` (needs linked won deal with value + close date), `400 invalid_assignee`, `403 forbidden` for assignee on owner-only fields | test_re_leads 40/40 |

### RE-M2 - Lead agent tools + A1 workflow (2026-12-20)
| Endpoint / tool | Behaviour | Evidence |
|---|---|---|
| `POST /v1/agent/tools/lead_capture/execute` | `{text}` or fields; returns `{duplicate, lead}`; duplicate = same email/phone | test_re_lead_tools 20/20 |
| `lead_qualify` | `{leadId, message?}` -> `{score, priority, reasons, qualification{budgetAed,beds,propertyType,timeline,finance,missing}, stageChanged}` | same |
| `lead_match_properties` | `{leadId, limit?}` -> available inventory only, `matchScore` + reasons | same |
| `lead_send_message` | `{leadId, channel?, subject?, body?}` -> `status` sent / blocked / not_configured / outcome_unknown / failed + `guardrails[]`; email via existing Gmail executor (receipt + no-resend) | same |
| `lead_assign` / `lead_set_next_action` | lowest-load active member or owner keeps; next action + due | same |
| `PATCH /v1/me/preferences` | `leadAutomationPaused` boolean (kill switch) | same |
| Chat `run A1 ...` / `/workflow A1 ...` | installs + runs "A1 New Lead Intake" (6 api steps) | same |

### RE-M4 - Lead automation settings (2026-12-20)
| Endpoint | Behaviour | Evidence |
|---|---|---|
| `GET /v1/re/settings` | `{settings{timezone,sendStartHour,sendEndHour,maxSendsPer24h,assignMode,assignRules[],paused}, assignees[], recentSends[]}` | test_re_settings 18/18 |
| `PATCH /v1/re/settings` | partial update; `400 invalid_send_window`, `400 invalid_assignee`, zod 400 for bad tz/cap; `assignedUserId:"me"` resolves to caller; pause changes logged to Activity | same |

### RE-M5 - Cadence (2026-12-20)
| Endpoint | Behaviour | Evidence |
|---|---|---|
| `POST /v1/re/settings/run-follow-ups` | Runs caller's due follow-ups now -> `{processed, results[{leadId,outcome,detail}]}` (outcome: touch N: status / deferred / stopped / recycled / skipped). Worker runs all owners every minute | test_re_cadence 10/10 |
| `POST /v1/re/settings/reset` | Settings back to defaults, automation resumed, logged | same |
| Lead DTO | adds `cadence {step, startedAt, recycled, stoppedReason}` | same |

### RE-M6 - Viewing / offer / close tools (2026-12-20)
| Tool | Input -> output | Errors |
|---|---|---|
| `lead_book_viewing` | `{leadId, propertyId, startsAt, durationMinutes?=45, notify?=true}` -> `{viewing, lead, confirmation}` | 400 property_unavailable / viewing_in_past, 409 viewing_conflict |
| `lead_viewing_outcome` | `{viewingId, outcome: attended|no_show|cancelled, feedback?}` -> `{viewingId, outcome, lead}` | 400 viewing_not_started, 404 |
| `lead_record_offer` | `{leadId, propertyId?, amountAed, status: made|countered|accepted|rejected, note?}` -> `{deal, lead}` | zod 400 |
| `lead_close_won` | `{leadId, valueAed, evidence, closedAt?, propertyId?}` -> `{deal, lead}` | 400 close_in_future, zod 400 without evidence |

### RE-M7 - Sales analytics (2026-12-20)
| Endpoint | Shape | Notes |
|---|---|---|
| `GET /v1/re/analytics?days=30` | `{days, leads{created,won,conversionRate,active}, funnel{stage:n}, speedToLead{responded,medianMinutes,withinSlaRate,openBreaches}, aiVsHuman{aiActions,humanActions,sends{status:n}}, workflows{runs,succeeded,failed}, sources[{source,leads,won}], team[{userId,name,assigned,active,won}]}` | Owner-scoped; rates are `null` when there is no data; attribution from activity metadata `by` (`ai` = lead tools/cadence, `human` = UI/API edits) |

### RE-M8 - Channels + CRM export (2026-12-20)
| Endpoint | Shape | Notes |
|---|---|---|
| `lead_send_message` `channel:"whatsapp"` | `{status: sent|failed|outcome_unknown|not_configured|blocked, channel, actionId, result}` | Needs `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`; `sent` = Meta accepted (wamid), delivery unconfirmed |
| `GET /v1/re/webhooks/whatsapp` | Meta handshake: echoes `hub.challenge` | 503 without `WHATSAPP_VERIFY_TOKEN`; 403 wrong token |
| `POST /v1/re/webhooks/whatsapp` | `{ok, results[{leadId, outcome: replied|opted_out|duplicate}]}` | Requires `X-Hub-Signature-256` (HMAC-SHA256 of raw body with `WHATSAPP_APP_SECRET`), else 401; 503 when unset |
| `POST /v1/re/settings/run-follow-ups` | adds `optedOut` | Email STOP replies (synced mail) are applied before the cadence |
| `GET /v1/re/settings` | adds `channels{email, whatsapp, inboundWhatsapp, voice}` | Honest connection status |
| `GET /v1/re/leads/export.csv` | CSV of visible leads | Formula cells prefixed with `'`; phone numbers kept |

### RE-M9 - Conversational agent + takeover (2026-12-20)
| Endpoint | Shape | Notes |
|---|---|---|
| `POST /v1/re/webhooks/whatsapp` | results add `intent` (handoff, bought_elsewhere, not_interested, viewing, info, other, human_owned) and `reply` (send status) | Reply sent in reply mode; stage/next action updated after the reply |
| `POST /v1/re/leads/:id/takeover` | `{aiPaused: boolean}` -> `{lead}` | Owner or assignee; 404 otherwise; `lead.cadence.aiPaused` |
| `POST /v1/re/settings/run-follow-ups` | `{processed, results, optedOut, replied}` | Synced email replies handled before the cadence |
| Guardrails | adds `ai_active`; reply mode = kill_switch, consent, reachable, lead_open, ai_active, reply_cap(10/24h) | Proactive mode keeps send_window + frequency_cap (replies excluded from the count) |

### RE-M10/M11 - Import, outreach, enrichment (2026-12-20)
| Endpoint | Shape | Notes |
|---|---|---|
| `POST /v1/re/leads/import` | `{csv}` -> `{created, duplicates[{row, existingId}], errors[{row, message}]}` | Header names: name (required), email, phone, source, interest, budget, notes, consent, stage, lostReason; ≤1000 rows; 400 invalid_csv / too_many_rows |
| `POST /v1/re/leads/outreach`, tool `lead_outreach` | `{leadIds[]? , stage?, message (≥10, {first}), subject?, channel?}` -> `{campaignId, targeted, sent, skipped, blocked, results[]}` | Consent granted only; 30-day skip; idempotent per campaign |
| tool `lead_enrich` | `{leadId}` -> `{lead, changes[{field, from, to}], enrichment{phoneCountry, emailType, companyDomain, company, possibleDuplicateOf, source, enrichedAt}}` | Also runs on `lead_capture` and import |

### RE-M12..M14 (2026-12-20)
| Endpoint | Shape | Notes |
|---|---|---|
| `PATCH /v1/re/settings` | adds `whatsappTemplate: {name, language} | null`, `automationRules: [{id?, event, match{source?, keyword?, stage?, intent?}, action, value}]` | 400 on invalid template/rule; 400 invalid_assignee |
| `POST /v1/re/webhooks/whatsapp` | `statuses[]` -> results `{outcome: sent|delivered|read|failed|duplicate|unknown_message|ignored}` | Same signature rules as messages |
| WhatsApp guardrail | `whatsapp_window` (proactive only, when configured) | Template used outside 24h; blocked without one |
| `GET /v1/re/analytics` | adds `delivery{delivered, read, failed}`, `trends[{week, leads, won, aiActions, humanActions, sent}]`, `revenue{...}` | Weeks start Monday UTC |
| Webhook reply results | add `rules` (count fired) | |
| `POST /v1/chat/runs` (lead commands) | Prompts like "/workflow morning-brief", "run B2", "assign lead X to agent Y for Z (reason: R)", "mark lead X as lost reason: R", "take over X", "pause/resume follow-ups", "show audit trail for lead X", "/workflow my-day", "/workflow follow-up-due", "lead commands help" | `message.text` + `cards[{type:'ui', card:{kind:'table', title, columns, rows}}]`; not-matched prompts go to the LLM path |
| Chat `run A2..A14 / B1..B15` | `run A2 for <lead>`, `run A6 for <lead>: attended, <feedback>`, `run A14 for <lead>: <reason>[, recycle in N days]`, `run B13 <segment>`, `run B14 for <lead>: <exception>, reason: <why>` | Durable workflow run + live card; step outputs in the run; tool errors fail the run with the message |
| `POST /v1/agent/tools/<name>/execute` (M16) | 29 tools listed in implement.md M16 | Same registry/audit model; sends guardrailed inside each tool |
| Chat B14/B15 | `approve exception <id> [note]`, `reject exception <id> reason: <why>`, `show pending exceptions`, `merge <id|name> into <id|name>`, `unmerge <id|name>` | Owner only; errors returned as "Could not do that: …" |
| Self-improvement tools (M18) | `improvement_observe_runs`, `improvement_diagnose`, `improvement_propose`, `improvement_probe`, `improvement_score`, `improvement_apply_draft`, `improvement_publish_request`, `improvement_rollback`, `memory_extract`, `memory_dedupe_conflict`, `memory_upsert_candidate`, `memory_forget`, `eval_case_create`, `eval_run` via `POST /v1/agent/tools/<name>/execute` | 429 rate_limited (10/h), 409 paused (kill switch), 400 secret_rejected |
| Observability tools (M19) | `run_timeline_get`, `tool_call_log_get`, `model_call_log_get`, `audit_event_search`, `hachi_safety_log_get`, `improvement_event_get` | Read-only, owner-scoped |

### RE-M21 - Telegram (2026-12-20)
| Endpoint | Shape | Notes |
|---|---|---|
| env | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` (set = webhook mode, unset = worker polling), `TELEGRAM_API_BASE` | Unset token = `not_configured`, no links |
| `POST /v1/re/webhooks/telegram` | Bot API Update -> `{ok, results[{leadId?, outcome: linked|lead_created|invalid_link|replied|opted_out|duplicate|unknown_chat|ignored, intent?, reply?}]}` | 401 without/with wrong `X-Telegram-Bot-Api-Secret-Token`; 503 when not configured |
| tool `lead_telegram_link` | `{leadId?}` -> `{status, url, kind: lead|owner, linked, note}` | `https://t.me/<bot>?start=l<leadId>_<sig>` / `o<ownerId>_<sig>` |
| `lead_send_message` | `channel: "telegram"` | Reachable only after the lead pressed Start; default channel for linked leads |
| `GET /v1/re/settings` | `channels.telegram`, `channels.inboundTelegram` (webhook|polling|not_configured), `telegramLink` | |
| Lead DTO | `telegramLinked: boolean` | Raw chat id is never returned |
| Chat | `telegram link`, `telegram link for <lead>` | Text + table card |

### RE-M22 - SMS/call, CRM sync, roles, SLA hours, notifications, areas (2026-12-20)
| Endpoint | Shape | Notes |
|---|---|---|
| env | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `TWILIO_API_BASE` | Unset = SMS/voice `not_configured` |
| `lead_send_message` | `channel: "sms"` | Twilio Messages API; same guardrails; 4xx failed, 5xx/timeout outcome_unknown (never resent) |
| `POST /v1/re/webhooks/sms` | Twilio form post -> `<Response/>` | `X-Twilio-Signature` over `API_PUBLIC_URL/v1/re/webhooks/sms` + sorted params; STOP opts out |
| tool `lead_call_start` | `{leadId, agentPhone}` -> `{status: started|blocked|not_configured|failed, callSid}` | Agent rings first, then the lead; duplicate within 2 min prevented |
| `PATCH /v1/re/settings` | adds `crmWebhookUrl: string|null`, `workDays: number[]` (0=Sun) | CRM: https only (http://localhost in dev), private hosts rejected; secret `crmWebhookSecret` issued on first save |
| CRM delivery | `POST <crmWebhookUrl>` `{event: lead.created|lead.updated|lead.deleted, sentAt, lead|leadId}` + `X-Helm-Signature: sha256=<hmac>`, `X-Helm-Event`, `Idempotency-Key` | Job `re.crm_sync`; retry on 5xx/429/network; 4xx logged, not retried |
| `/v1/re/team` | adds `access: "agent"|"manager"` | Manager: sees + reassigns all of the broker's leads; cannot change contact details |
| `GET /v1/re/analytics` | adds `areas[{area, listings, available, activeLeads, openDeals, wonDeals}]` | Owner's listings only (max 12) |
| Lead `slaDueAt` | business-hours clock | Outside send window/work days the 5 min start at the next opening |

### RE-M23..M29 - voice notes, AI calls, AI replies, native CRM, Web Push, map, lead tools (2026-12-20)
| Endpoint / tool | Shape | Notes |
|---|---|---|
| env (M23) | `STT_API_KEY`, `STT_BASE_URL` (default OpenAI), `STT_MODEL` (default `whisper-1`) | openai-compatible `POST /audio/transcriptions`; unset = lead asked to type |
| Telegram `voice`/`audio`, WhatsApp `type:"audio"` | webhook/polling update -> `{outcome: replied|voice_untranscribed|duplicate|unknown_chat|opted_out}` | Known leads only are downloaded (<=10 MB); transcript handled as a typed reply; audit `Lead sent a voice note` + `🎤 Transcript:` |
| tool `lead_ai_call_start` (M24) | `{leadId, agentPhone?}` -> `{status: started|blocked|not_configured|failed, callSid}` | Needs Twilio + `API_PUBLIC_URL`; same guardrails as messages; duplicate within 2 min prevented; chat `ai call <lead> [transfer to <phone>]` |
| `POST /v1/re/webhooks/voice/ai?lead&a&t&turn&asked` | Twilio form (`CallSid`, `SpeechResult`) -> TwiML | Twilio signature (full URL + params) **and** per-lead HMAC `t`; disclosure, missing questions once each, answers -> lead notes/qualification, summary; agent -> `<Dial>` or call-back; "don't call" -> opted out |
| `POST /v1/re/webhooks/voice/status?lead&a&t` | Twilio status callback | busy/no-answer/failed/canceled -> activity + next action; completed -> logged; deduped |
| AI replies (M25) | info / viewing / general intents | Model writes the words from lead + matched stock only; guard: every 4+ digit number must come from our data, no links, <=700 chars; else template. Ledger purpose `re_lead_reply` |
| env (M26) | `HUBSPOT_TOKEN`/`HUBSPOT_API_BASE`, `SALESFORCE_INSTANCE_URL`/`SALESFORCE_TOKEN`, `ZOHO_TOKEN`/`ZOHO_API_BASE` | One set per deployment (shortcut) |
| `PATCH /v1/re/settings` | adds `crmProvider: "hubspot"|"salesforce"|"zoho"|null` | Job `re.crm_native`: HubSpot `contacts/batch/upsert` by email; Salesforce `PATCH Lead/Helm_Lead_Id__c/<id>` (external id field required); Zoho `Leads/upsert` duplicate check Email/Phone. 5xx/429 retried, 4xx/record error logged blocked; deletes never delete CRM records |
| `GET /v1/re/settings` | `channels` adds `voiceNotes`, `aiCalls`, `aiReplies`, `crm{hubspot,salesforce,zoho}` | configured / not_configured |
| env (M27) | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `npx web-push generate-vapid-keys` |
| `GET /v1/notifications/push/key` | `{publicKey|null}` | |
| `POST /v1/notifications/push/subscribe` | browser `PushSubscription.toJSON()` -> 201 | Endpoint must be https and not private (same rules as CRM URL) |
| `POST /v1/notifications/push/unsubscribe` | `{endpoint}` | |
| Push delivery | worker, every 5 s | Each notification claimed once (`notifications.pushed_at`), last 30 min only; 404/410 removes the subscription. Migration `0034_web_push` |
| `GET /v1/re/analytics` (M28) | `areas[].point {lat,lng}|null`, `map {tileUrl, attribution}` | Static Dubai area centres; env `MAP_TILE_URL`, `MAP_TILE_ATTRIBUTION` |
| tools (M29) | `lead_search {query?, stage?, limit?}`, `lead_get {leadId}`, `lead_timeline {leadId, limit?}`, `lead_followup_pause {leadId, until?}`, `lead_followup_resume {leadId}` | Access-checked like the lead API. `until`: "9 AM", "14:30", "tomorrow 8am", "for 2 hours"; unreadable -> 400 |
| chat | `pause AI for <lead> [until …]`, `resume AI for <lead>`, `pause follow-ups until 9 AM` / `for 2 hours` | Worker resumes timed pauses (`cadence.pausedUntil`, `lead_settings.pausedUntil`) |
| Telegram polling | worker/API inline workers | One poller at a time (Postgres advisory lock) - fixes `409 Conflict` when several processes run |

### RE-M31/M32 - god's-eye map, settings center, reset/retention (2026-12-21)
| Endpoint / env | Shape | Notes |
|---|---|---|
| `GET /v1/re/analytics/map?stage=open|all|<stage>&owner=all|unassigned|<userId>&sla=all|breached&days=1..30` | `{generatedAt, timezone, filters, owners[], counts{properties,leads,hotLeads,attention,viewings,openDeals,dealValueAed}, unplaced{...}, areas[{area,lat,lng}], layers{properties[],leads[],viewings[],deals[]}, map{tileUrl,satelliteUrl,attribution}}` | Broker workspace only (403 `broker_only`); caller's own records only; pins = area centre + stable per-id offset |
| env | `MAP_SATELLITE_URL` | Optional satellite raster template |
| chat | `open god's eye map` / `show portfolio map` | Summary + table of hot/attention leads and today's viewings |
| `GET /v1/workspace/overview` | `{groups[{id,title,items[[label,value]]}], maintenance{performanceReset,lastPerformanceResetAt,nextPerformanceResetAt,lastResetAt,lastResetScope}}` | Read-only; no secrets |
| `POST /v1/workspace/reset/preview` | `{scope: session|workspace|full|performance, keepThreadIds?}` -> `{reset[{what,count?}], kept[{what,count?}]}` | Changes nothing |
| `POST /v1/workspace/reset` | same + `confirm: "RESET"` -> `{archived, removedNotifications, detail}` | Archives chats (no run in flight, not main, not kept); workspace+ removes read notifications; full restores lead automation (keeps CRM/WhatsApp connection fields), theme, auto-record. Audit entry `workspace_reset` |
| `PATCH /v1/workspace/maintenance` | `{performanceReset: boolean}` | Off by default; first run a week after switching on; worker (once a minute check) claims due users atomically |

### RE-M30 - LLM fallback chain + installable app (2026-12-20)
| Endpoint / env | Shape | Notes |
|---|---|---|
| env | `LLM_FALLBACK_MODEL`, `LLM_FALLBACK_API_KEY`, `LLM_FALLBACK_BASE_URL` | Blank key = fallback model on the main provider. Fallback only on timeouts, 408/409/429/5xx; auth/bad-request errors are not retried elsewhere |
| `GET /v1/re/settings` | `channels` adds `aiFallback`, `aiFallbackProvider` (configured / not_configured) | Shown as Settings pills "AI fallback model", "Second AI provider" |
| `GET /api/chat` | adds `fallback {model, provider: same|separate}|null` | Never returns keys |
| `GET /v1/me/ai-usage` | today's tokens/calls + caps | Ledger `ai_usage.outcome` = ok / fallback / error |
| `/manifest.webmanifest` | name, standalone, icons 192/512 | Install: Chrome/Edge (Windows, Mac, Android) "Install app"; iPhone Safari Share -> Add to Home Screen (needed for push on iOS 16.4+) |

