# Workflow Step 2 — Autonomous Runtime Design (gate prep, NOT implemented)

> Status: design/gate-prep only (2026-12-11). No code/schema/routes/tests added for Step 2. Do not implement before explicit alignment/approval.

## Objective
Add a general-purpose autonomous loop on top of existing Step 11 tool registry, DB+worker, Step 3 approvals, and workflow/playbook system. No LangGraph/Temporal/second tool registry/worker.

## State machine (proposed)
`queued -> planning -> running -> waiting_approval|waiting_input|blocked|retrying -> completed|failed|cancelled`

- `planning`: load objective + context + permissions + allowed tools; ask LLM for next action.
- `running`: validate + dispatch one tool/action via existing registry/worker; persist result.
- `waiting_approval`: approval required by policy; resume same runtime cycle after decision.
- `waiting_input`: missing required user input; resume on input.
- `blocked`: no safe next action/budget/policy denial.
- `retrying`: transient failure with budget remaining.
- terminal: `completed|failed|cancelled`.

## Minimal data model (proposed, additive)
- `agent_runs` (or `autonomous_runs`): id, userId, objective, status, mode(`autonomous`), source(chat/manual), playbookContext?, currentCycle, maxCycles, maxToolCalls, maxDurationMs, tokenBudget, lastError, result, startedAt/finishedAt, createdAt/updatedAt.
- `agent_run_cycles`: id, runId, userId, cycleNo, status, llmInputSummary, llmDecision(redacted), selectedTool, toolInput, toolRunId/actionId/workflowRunId refs, observation, error, startedAt/finishedAt.
- `agent_run_events` (SSE/replay): seq, event, data, cycleNo.
Reuse existing: `agent_tool_runs`, `actions/action_audits`, `jobs`, `workflow_runs`, `thread_messages`.

## Execution rules
- LLM selects next action only from registered tools/capabilities + policy-allowed set.
- Every side effect goes through existing approval/policy checks; no LLM bypass.
- Persist cycle before/after tool dispatch; restart resumes from last persisted non-terminal cycle.
- Idempotency key per run+cycle+tool call (`ar:<runId>:<cycle>:<n>`).
- Budgets: max cycles/tool calls/wall time/token/cost; exceed => `blocked` or `failed` with reason.
- Completion requires verifier check (tool/result evidence), not model text alone.
- Cancellation stops future dispatch; in-flight external action marked uncertain when unknown.

## Integration points (existing code)
- Tool schemas/dispatch: `apps/api/src/routes/agent-tools.ts`.
- Approvals: `apps/api/src/routes/actions.ts`, `apps/api/src/lib/executors.ts`.
- Jobs/worker/leases: `apps/api/src/lib/jobs.ts`, `apps/api/src/lib/worker.ts`.
- Workflow invocation/reuse: `apps/api/src/lib/workflow-runs.ts`.
- Chat entry: `apps/api/src/routes/chat-v1.ts` (new explicit mode entrypoint only when approved).

## Smallest first implementation slice (after gate)
1. Additive schema + migration for run/cycle/event tables.
2. Runtime service with deterministic state transitions + budget enforcement + persisted cycles.
3. One internal API to start/get/cancel run (owner-scoped), no UI.
4. Worker/job handler to advance one cycle; LLM selects among 2-3 safe read-only tools only.
5. Tests: complete multi-step read-only objective, restart recovery, budget stop, approval pause/resume, cancel.

## Risks / open decisions
- Where to store model prompts/observations without leaking secrets/PII.
- Whether autonomous run uses chat thread messages or separate run context.
- Completion verifier contract per objective type.
- Cost/token accounting source.
