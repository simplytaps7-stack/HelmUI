# Workflow Step 0 — Helm Architecture Baseline Audit (2026-12-11)

> Scope: Workflow execution-engine extension (Docs/workflow_correctoin.md). **No code changed.** Source of truth: existing code + Docs/implement.md/steps.md/test.md. This is not Plan_Backend.md Step 0.

## 1. Actual execution path (user message -> tool/side effect)

### Entry
- `POST /v1/chat/runs` (`apps/api/src/routes/chat-v1.ts`): auth + owned thread, persists user+assistant `thread_messages` + `chat_runs` row, SSE (`text/event-stream`) with buffered replay IDs and durable `chat_run_events` rows.

### Path A — Playbook fast path (deterministic, no LLM)
- `tryPlaybookFastPath()` matches explicit command (`run/execute/playbook ...`) or exact-ish playbook name.
- Loads playbooks from in-memory cache (`apps/api/src/lib/playbook-cache.ts`, 30s TTL, key `pb:index:<userId>`) with DB fallback; resolves published latest version else latest.
- Calls `startWorkflowRun()` (`apps/api/src/lib/workflow-runs.ts`) -> creates `workflow_runs` + `workflow_step_runs`, appends `run.queued` event, enqueues `workflow.run` job (idempotency `workflow-run:<runId>:start`).
- Pushes run/status cards and polls owned run for up to 60s, streaming status deltas. Terminal status can offer “Save as playbook”.

### Path B — Deterministic tool/chat shortcut (no LLM)
- `tryDeterministicTool()` handles `/tool <name> <json>`, `save run <id> as playbook`, and simple shortcuts (create/list goal/task, search email, remember, open screen).
- Executes through `executeAgentTool()` (Step 11 registry) directly. Approval-gated outputs surface review card.

### Path C — LLM tool-calling path
- `chatResponseCache` (`apps/api/src/lib/chat-response-cache.ts`, 120s, normalized `userId+computeMode+prompt`) returns only safe completed non-side-effect responses.
- Builds OpenAI chat messages (agent identity from `agent_identities`), exposes `uiToolDefs` = UI cards + session/action tools (`open_browser_session`, `browser_action`, `desktop_action`, `desktop_workflow`, `create_approval_action`) + Step 11 agent tool manifests.
- LLM selects tool calls; `executeUiTool()` dispatches registry tools to `executeAgentTool()` or handles UI/browser/desktop/approval inline.
- Browser actions: validates owned `brs_*` session, blocks when human-controlled, calls browser-worker (`/navigate`, `/input`, `/screenshot`, `/read`), updates session/events, captures auto-record evidence.
- Desktop actions: validates owned `dks_*` session, maps to KDE control endpoints (`/bash,/click,/type,/key,/scroll,/wait,/observe,/window/focus,/agent-desktop/cmd,/workflow/*` etc.), records session events.
- `create_approval_action` creates Step 3 action (`actions` + audit/activity) and returns review card; no external side effect executed.
- Streamed deltas/cards persisted to `thread_messages`; run finalized in `chat_runs`.

## 2. Component inventory (implemented / partial / missing)

| Component | Status | Evidence |
|---|---|---|
| Chat -> tool execution | Implemented (3 paths) | `chat-v1.ts` fast path + deterministic tool + LLM tool loop |
| Agent tool registry/dispatch | Implemented | `routes/agent-tools.ts` (12 tools), Zod, owner scope, idempotent runs (`agent_tool_runs`) |
| DB + worker job system | Partial | `lib/jobs.ts`, `lib/worker.ts`, `worker.ts`, `routes/jobs.ts`; queue/claim/retry exists; no lease/heartbeat/stale-running recovery |
| Workflow run/step execution | Implemented (deterministic) | `lib/workflow-runs.ts`, `routes/workflow-runs.ts`, `workflow_runs/events/step_runs` tables |
| Approval pause/resume | Implemented for deterministic workflow + Step 3 actions | `actions.ts` approve/deny -> `resumeWorkflowRunAfterApproval()`; workflow step creates `workflow.approval` action |
| React Flow designer + execution visualization | Implemented (workflow definition/run status) | `apps/web/src/PlaybooksScreen.tsx`, graph/version/save APIs |
| Browser execution | Implemented | `browser-worker` Playwright + `browser_action`/sessions routes; live SSE proxy |
| Desktop execution | Implemented | KDE control + `desktop_action`/workflow endpoints |
| Recording -> playbook draft | Implemented | `workflow-recordings.ts`, `auto-record.ts`, `workflow_recordings` |
| Memory/conversation persistence | Implemented | `thread_messages/chat_runs/chat_run_events/agent_identities/user_preferences`, `remember` tool |
| Worker heartbeat/job lease | Missing | no heartbeat fields/updates; `locked_at/locked_by` set but never expired/reclaimed |
| Stale-running-job detection/recovery | Missing | claim selects only `queued`; crashed `running` jobs never requeued |
| Duplicate job delivery/concurrency protection | Partial | atomic queued->running claim; no stale lock reclaim; no workflow-run concurrency lock; job idempotency key exists |
| Per-action idempotency for side effects | Partial | step idempotency key `wfr:<runId>:<stepId>` passed to browser input/KDE; browser-worker in-memory TTL dedupe only; action hash/idempotency in Step 3; no durable external-effect receipt/reconciliation |
| Uncertain-outcome reconciliation | Missing | executors/workflow runner treat non-persisted/unknown as failure/no explicit unknown state |
| Autonomous agent runtime loop | Missing | no objective loop/state machine/budgets beyond chat tool loop |
| Unified approval policy service | Partial | Step 3 approvals + hash/expiry/owner-scope/audit exist; no single policy service across autonomous+deterministic modes |
| Execution router (det/autonomous/hybrid) | Missing | only deterministic playbook fast path + chat tool paths |
| Autonomous execution visualization | Missing | UI shows deterministic workflow run graph/status only |
| Reusable validated skill system | Partial/Misaligned | Step 17-18 = scanned instruction packages; Step 16/recording drafts playbooks; no validated procedure reuse/provenance/success-rate loop as spec |

## 3. APIs / DB tables / workers / event models

### APIs (relevant)
- Chat: `POST /v1/chat/runs` SSE/JSON, chat messages/threads routes.
- Agent tools: `GET /v1/agent/tools`, `GET /v1/agent/tools/:name`, `POST /v1/agent/tools/:name/execute`, `GET /v1/agent/tools/runs/list`.
- Actions/approvals: `GET/POST /v1/actions`, `GET /v1/actions/:id`, `GET /v1/actions/:id/audit`, `POST /v1/actions/:id/approve|deny`.
- Playbooks: CRUD + versions + graph + publish.
- Workflow runs: `POST /v1/playbooks/:id/runs`, `GET /v1/playbooks/:id/runs`, `GET /v1/workflow-runs/:id`, `GET /v1/workflow-runs/:id/events` (SSE replay), `POST /v1/workflow-runs/:id/cancel`, `POST /v1/workflow-runs/:id/suggest-fix`.
- Recordings: start/stop/list/get/delete/draft.
- Jobs: `POST /v1/jobs/enqueue`, `POST /v1/jobs/worker/run-once`, `GET /v1/jobs`, `GET /v1/jobs/:id`.
- Browser/desktop sessions: session CRUD/control/stream/input routes; browser live proxy.

### DB tables (relevant)
- Jobs/work: `jobs`.
- Workflow: `playbooks`, `playbook_versions`, `workflow_runs`, `workflow_run_events`, `workflow_step_runs`, `workflow_recordings`.
- Approvals/audit: `actions`, `action_audits`, `activity_entries`.
- Agent/tool/chat: `agent_tool_runs`, `chat_runs`, `chat_run_events`, `thread_messages`, `threads`.
- Execution surfaces: `browser_sessions`, `browser_session_events`, `computer_sessions`/related, `files/mail/calendar/goals/tasks/...`.

### Worker/event model
- Worker entry: `apps/api/src/worker.ts` polls `runWorkerOnce()`; idle sleep 2s.
- Job claim: oldest queued due job -> atomic update to `running` with `locked_at/locked_by`, attempts+1.
- Completion/failure: `completeJob` -> succeeded; `failJob` -> queued retry with backoff when retryable and attempts < maxAttempts else failed.
- Handlers: `action.execute.*` (loads action, executes approved action via executor, records audit/activity), `mail.sync`, `calendar.sync`, `ideas.refresh`, `workflow.run` (`processWorkflowRun`).
- Workflow events: persisted `workflow_run_events` (`run.queued/started/resumed/waiting_approval/succeeded/failed/cancelled`, `step.started/resumed_after_restart/waiting_approval/approved/denied/succeeded/failed/retry_scheduled`, `run.auto_saved_playbook`).

## 4. Duplicated / overlapping execution responsibilities

- **Approval execution path duplication:** side-effect actions can be executed inline in `routes/actions.ts` approve path and also represented as `action.execute.*` jobs (`enqueueJob` + executor path in worker). This is useful for durability but creates dual execution semantics to reconcile.
- **Browser/desktop action execution surfaces:** chat `executeUiTool()` performs browser/desktop actions directly; workflow runner performs supported browser/desktop/api steps; Step 11 agent tools handle a separate set. Shared capability boundaries are implicit, not centralized.
- **Playbook selection/caching duplicated by concern:** playbook list cache in `playbook-cache.ts`; chat has its own matching/lookup logic and run polling loop.
- **Recording systems overlap:** explicit workflow recordings + auto-record lifecycle + run auto-save-as-draft-playbook produce related but different draft artifacts.
- **“Skills” term collision:** Step 17-18 skills = scanned instruction packages; Workflow Step 6 “skills” (new plan) = reusable validated procedures. Needs naming/ownership separation.

## 5. Existing tests / missing integration tests

### Existing (smoke scripts)
- `payload_api/step0`-`step20` present, including `step11`, `step12` (jobs idempotency/run-once/list), `step13-16` workflow/playbook/recording/graph smokes, `step17-19`.
- Step 12 smoke covers job enqueue idempotency + worker run-once + list (limited).

### Missing for Workflow Step 1 reliability
- Worker crash before action execution (job left running) recovery.
- Worker crash after external side effect but before DB persist/result write.
- Restart during workflow step and duplicate delivery of same `workflow.run` job.
- Same job delivered twice/concurrent workers claiming/running same logical work.
- Approve while worker restarts / approval/resume race.
- Uncertain external outcome reconciliation (provider accepted but local result unknown).
- Real browser/desktop side-effect idempotency across process restart (browser-worker in-memory dedupe is not durable).

## 6. Dependency map (critical path)

- Chat/UI -> `chat-v1.ts` -> (LLM/tool loop | deterministic tool | playbook fast path).
- Playbook fast path/chat save -> `workflow-runs.ts` start/process + `playbooks/playbook_versions`.
- Tool loop -> `executeUiTool()` -> `agent-tools.ts executeAgentTool()` OR browser-worker/KDE control/actions table.
- `executeAgentTool()` -> DB domain tables (`mail/calendar/goals/tasks/activity`) or `actions` (propose_event) or skills loader.
- Actions approve/deny -> `actions.ts` -> executor inline (+ job record) -> action_audits/activity; workflow.approval -> `resumeWorkflowRunAfterApproval()`.
- Jobs -> `jobs.ts` queue/claim -> `worker.ts` handlers -> executors/sync/ideas/workflow-runs.
- Workflow execution -> `workflow-runs.ts` -> `workflow_step_runs` + `workflow_run_events` + `actions` (approval) + browser-worker/KDE/agent-tools.
- UI visualization -> Playbooks screen reads playbook graph/versions/runs/events via web API.

## 7. Recommended implementation order (next)

1. **Workflow Step 1 (first code step, after gate approval):** add durable job lease/heartbeat, stale-running reclaim, duplicate-delivery/concurrent-run protection, explicit uncertain-outcome state, durable side-effect idempotency receipts/reconciliation for browser/desktop/action execution; add crash/restart/duplicate/approval-race tests.
2. **Workflow Step 3 (unification, before autonomous):** extract one approval/policy decision service reused by action approval + workflow approval + future autonomous runtime; keep existing tables/APIs.
3. **Workflow Step 2:** autonomous runtime loop persisted as its own run/cycle records, using existing tool registry + worker + approval service.
4. **Workflow Step 4:** execution router (explicit mode first).
5. **Workflow Step 5:** autonomous execution visualization from persisted events.
6. **Workflow Step 6:** reusable validated procedure layer over playbooks/recordings with clear naming separate from Step 17-18 instruction skills.
7. **Workflow Step 7:** hybrid integration + release gate tests.

## Completion condition (Step 0)
- Actual code path traced and evidenced by file references above.
- Gaps/duplicates/tests identified. No code modified by this audit.
