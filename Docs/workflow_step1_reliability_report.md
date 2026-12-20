# Workflow Step 1 — Reliability Report (2026-12-11)

Scope: deterministic DB+worker execution reliability hardening (no LangGraph/Temporal/new engine). Existing workflow APIs/approval behavior preserved.

## Implemented
- `apps/api/src/lib/jobs.ts`
  - Added lease constants (`JOB_LEASE_MS=60_000`, `JOB_HEARTBEAT_MS=15_000`).
  - Added `reclaimStaleRunningJobs()` (expired running lease -> requeue if attempts remain, else fail as `stale_running_lease_expired`; clears lock).
  - Added `heartbeatJob()` (updates `locked_at/updated_at` for owned running job).
  - `claimNextJob()` remains atomic (queued -> running where id still queued) and clears stale error on claim.
- `apps/api/src/lib/worker.ts`
  - Reclaims stale running jobs before claiming.
  - Heartbeats active job every 15s while handler runs.
  - Skips `action.execute.*` jobs for actions already `outcome_unknown`/`executing` (reconciliation/inflight guard).
- `apps/api/src/lib/workflow-runs.ts`
  - `processWorkflowRun()` atomically claims runnable runs only when queued or stale `running` (lease cutoff on `updatedAt`), preventing duplicate active processing.
  - Existing step idempotency key (`wfr:<runId>:<stepId>`), `step.resumed_after_restart`, and approval wait/resume reconciliation retained.
- `apps/api/src/routes/actions.ts`
  - Side-effect approvals transition `waiting_review -> executing` atomically before execution; duplicate approve returns idempotent current action.
  - Executor exceptions marked retryable/uncertain become `outcome_unknown` (not blind failure replay); non-retryable become `failed`.
  - Audit records `executing` and terminal outcome.
- `apps/browser-worker/src/index.ts` (2026-12-11 follow-up)
  - Persists `/input` idempotency receipts to `DATA_DIR/idempotency.json` (atomic temp-write+rename, TTL prune, awaited before response). Duplicate key returns cached response with `idempotent:true`.
- `kde-computer/debian/control-api.py` (2026-12-11 follow-up)
  - Mutating POST endpoints accept `idempotencyKey`/`idempotency_key`, persist/replay cached responses from `WORKFLOWS_DIR/idempotency.json`, return cached response with `idempotent:true`.

## Evidence (automated/local)
- Static/build: `npx --no-install tsc -p apps/api/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/api build` PASS; `npx --no-install tsc -p apps/browser-worker/tsconfig.json --noEmit --incremental false` PASS; `pnpm --filter @helm/browser-worker build` PASS; `python -m py_compile kde-computer/debian/control-api.py` PASS (2026-12-11).
- Smoke/regression (running local API `http://localhost:8787`, 2026-12-11 rerun): `python payload_api/workflow_step1/test_workflow_step1.py` 2/2 PASS; `payload_api/step11/test_step11.py` 12/12 PASS; `payload_api/step14/test_step14.py` 32/32 PASS; `payload_api/step15/test_step15.py` 17/17 PASS; `payload_api/step16/test_step16.py` 14/14 PASS.
- DB reliability simulation (local Postgres, SQL-equivalent, rolled-back tx, 2026-12-11 rerun): PASS (stale running job reclaimed to queued; stale max-attempt running job failed; fresh heartbeat updated).
- Browser-worker deployment (2026-12-11): rebuilt/restarted `helmui-browser-worker-1` via `docker compose up -d --build browser-worker`; container healthy, `/health` 200, dist contains `idempotency.json`.
- Local idempotency persistence self-check (Node, temp dir): PASS (receipt JSON round-trip).

## Not fully proven / remaining (honest)
- No end-to-end process-kill crash test harness was executed against a running worker during a real external side effect.
- Browser-worker idempotency persistence is deployed, but no restart-duplicate side-effect integration proof was executed.
- Desktop `kde-computer/debian/control-api.py` idempotency persistence deployed to rebuilt `helmui-desktop-1` (2026-12-11, /health 200, control-api.py contains `idempotencyKey`) but no restart-duplicate side-effect integration proof.
- “Approve while worker restarts” and “same job delivered twice” are partially covered by atomic claim/lease guards + DB simulation/rolled-back tx, not by full process chaos tests.

## Completion judgment
- Workflow Step 1: **partially complete (~80%)**. Reliability primitives + safer approval outcome handling landed; browser-worker/desktop durable idempotency storage deployed; crash/chaos + restart-duplicate side-effect integration evidence still required before calling Step 1 done.

