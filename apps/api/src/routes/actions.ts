import { Router } from "express";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { getDb } from "../db/client.js";
import { actionAudits, actions, activityEntries } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { logger } from "../lib/logger.js";
import { onContactDone } from "../lib/sb-lead-tools.js";
import { onRecordSent } from "../lib/sb-ops.js";
import { executeApprovedAction, EMAIL_SEND_EXECUTION_LEASE_MS } from "../lib/executors.js";
import { enqueueJob, completeJob, failJob } from "../lib/jobs.js";
import { resumeWorkflowRunAfterApproval } from "../lib/workflow-runs.js";
import { ACTION_KINDS, CONTACT_KINDS, isSendOnce, actionExpiryDate, actionIsSideEffect, assertActionKindAllowed, computeActionHash, evaluateActionDecision, isActionExpired } from "../lib/approval-policy.js";

export { computeActionHash };

export const actionsRouter = Router();

const actionKindSchema = z.enum(ACTION_KINDS as unknown as [string, ...string[]]);
const actionStatusSchema = z.enum(["awaiting_review", "executing", "succeeded", "failed", "denied", "cancelled", "expired", "outcome_unknown"]);

const createActionSchema = z.object({
  title: z.string().trim().min(1).max(500),
  kind: actionKindSchema,
  data: z.record(z.unknown()).default({}),
  account: z.string().trim().max(320).optional(),
  expiresAt: z.string().datetime().optional(),
}).strict();

function actionDto(row: typeof actions.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    data: row.data ?? {},
    status: row.status,
    hash: row.hash,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    result: row.result ?? undefined,
    error: row.error ?? undefined,
    account: row.account ?? undefined,
  };
}

async function getOwnedAction(userId: string, id: string) {
  const [row] = await getDb().select().from(actions).where(and(eq(actions.id, id), eq(actions.userId, userId))).limit(1);
  if (!row) throw new AppError({ code: "not_found", message: "Action not found", status: 404, retryable: false });
  return row;
}

async function recordAudit(args: { actionId: string; userId: string; event: string; idempotencyKey?: string | null; requestHash?: string | null; detail?: Record<string, unknown> }) {
  const id = newId("aa");
  await getDb().insert(actionAudits).values({
    id,
    actionId: args.actionId,
    userId: args.userId,
    event: args.event,
    idempotencyKey: args.idempotencyKey ?? null,
    requestHash: args.requestHash ?? null,
    detail: args.detail ?? {},
  }).onConflictDoNothing();
  return id;
}

async function recordActivity(userId: string, entry: { title: string; detail?: string; status?: string; actionId?: string | null; taskId?: string | null; metadata?: Record<string, unknown> }) {
  await getDb().insert(activityEntries).values({
    id: newId("act"),
    userId,
    title: entry.title,
    detail: entry.detail ?? "",
    status: entry.status ?? "info",
    actionId: entry.actionId ?? null,
    taskId: entry.taskId ?? null,
    metadata: entry.metadata ?? {},
  });
}

async function maybeExpire(row: typeof actions.$inferSelect) {
  if (row.status === "executing" && CONTACT_KINDS.includes(row.kind) && Date.now() - row.updatedAt.getTime() > EMAIL_SEND_EXECUTION_LEASE_MS) {
    // The server stopped while sending: never resend, tell the owner to check.
    const result = "Interrupted while sending, so it may or may not have gone out. It was not sent again.";
    const [stale] = await getDb().update(actions).set({ status: "outcome_unknown", result, updatedAt: new Date() }).where(and(eq(actions.id, row.id), eq(actions.status, "executing"))).returning();
    if (stale) await recordAudit({ actionId: row.id, userId: row.userId, event: "outcome_unknown", detail: { reason: "stale_executing" } });
    return stale ?? row;
  }
  if (row.status !== "awaiting_review") return row;
  if (row.expiresAt.getTime() > Date.now()) return row;
  const now = new Date();
  await getDb().update(actions).set({ status: "expired", updatedAt: now }).where(and(eq(actions.id, row.id), eq(actions.status, "awaiting_review")));
  await recordAudit({ actionId: row.id, userId: row.userId, event: "expired", detail: { reason: "expires_at_passed" } });
  await recordActivity(row.userId, { title: `Expired: ${row.title}`, detail: "Action expired before review.", status: "expired", actionId: row.id });
  const d = (row.data ?? {}) as any;
  if (d.workflowRunId && d.workflowStepId) {
    try { await resumeWorkflowRunAfterApproval({ userId: row.userId, runId: String(d.workflowRunId), stepId: String(d.workflowStepId), approved: false, actionId: row.id, reason: "Action expired before review." }); } catch {}
  }
  return { ...row, status: "expired", updatedAt: now };
}

actionsRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    if (status && !actionStatusSchema.safeParse(status).success) {
      throw new AppError({ code: "validation_error", message: "Invalid status filter", status: 400, retryable: false });
    }
    const where = status ? and(eq(actions.userId, userId), eq(actions.status, status)) : eq(actions.userId, userId);
    const rows = await getDb().select().from(actions).where(where).orderBy(desc(actions.createdAt)).limit(200);
    const mapped = [];
    for (const row of rows) mapped.push(actionDto(await maybeExpire(row)));
    res.json({ actions: mapped });
  } catch (err) { next(err); }
});

actionsRouter.post("/", requireAuth, validateBody(createActionSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof createActionSchema>;
    const now = new Date();
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : new Date(Date.now() + 24 * 60 * 60 * 1000);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      throw new AppError({ code: "validation_error", message: "expiresAt must be in the future", status: 400, retryable: false });
    }
    assertActionKindAllowed(body.kind);
    const hash = computeActionHash(userId, body.kind, body.data as Record<string, unknown>);
    const row = {
      id: newId("action"),
      userId,
      title: body.title,
      kind: body.kind,
      data: body.data as Record<string, unknown>,
      status: "awaiting_review" as const,
      hash,
      account: body.account ?? req.user!.email ?? null,
      result: null,
      error: null,
      expiresAt: actionExpiryDate(body.kind, expiresAt),
      decidedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await getDb().insert(actions).values(row);
    await recordAudit({ actionId: row.id, userId, event: "created", requestHash: hash, detail: { kind: row.kind } });
    await recordActivity(userId, { title: `Review requested: ${row.title}`, detail: "Action is awaiting your review.", status: "awaiting_review", actionId: row.id, metadata: { kind: row.kind } });
    res.status(201).json({ action: actionDto(row as any) });
  } catch (err) { next(err); }
});

actionsRouter.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const row = await maybeExpire(await getOwnedAction(req.user!.id, String(req.params.id)));
    res.json({ action: actionDto(row) });
  } catch (err) { next(err); }
});

actionsRouter.get("/:id/audit", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const action = await getOwnedAction(userId, String(req.params.id));
    const rows = await getDb().select().from(actionAudits).where(and(eq(actionAudits.actionId, action.id), eq(actionAudits.userId, userId))).orderBy(desc(actionAudits.createdAt));
    res.json({
      audit: rows.map((r) => ({
        id: r.id, actionId: r.actionId, event: r.event, idempotencyKey: r.idempotencyKey ?? undefined,
        requestHash: r.requestHash ?? undefined, detail: r.detail ?? {}, createdAt: r.createdAt.toISOString(),
      })).reverse(),
    });
  } catch (err) { next(err); }
});

async function decide(req: any, res: any, next: any, decision: "approve" | "deny") {
  try {
    const userId = req.user!.id;
    const id = String(req.params.id);
    const idempotencyKey = String(req.header("Idempotency-Key") || req.body?.idempotencyKey || "").trim() || null;
    const action = await maybeExpire(await getOwnedAction(userId, id));

    if (idempotencyKey) {
      const [prior] = await getDb().select().from(actionAudits).where(and(eq(actionAudits.actionId, id), eq(actionAudits.idempotencyKey, idempotencyKey), eq(actionAudits.userId, userId))).limit(1);
      if (prior) {
        const current = await getOwnedAction(userId, id);
        return res.json({ action: actionDto(current), idempotent: true });
      }
    }

    let decisionEval;
    try {
      decisionEval = evaluateActionDecision({ userId, kind: action.kind, data: (action.data ?? {}) as Record<string, unknown>, hash: action.hash, status: action.status, expiresAt: action.expiresAt }, decision);
    } catch (e: any) {
      if (e?.code === "action_expired") {
        await getDb().update(actions).set({ status: "expired", updatedAt: new Date() }).where(and(eq(actions.id, id), eq(actions.status, "awaiting_review")));
        await recordAudit({ actionId: id, userId, event: "expired", idempotencyKey, detail: { reason: "approve_after_expiry", decision } });
        await recordActivity(userId, { title: `Expired: ${action.title}`, detail: "Action expired before review.", status: "expired", actionId: id });
      }
      if (e?.code === "action_hash_mismatch") {
        await recordAudit({ actionId: id, userId, event: "hash_mismatch", idempotencyKey, requestHash: e?.details?.expectedHash ?? null, detail: { storedHash: action.hash, expectedHash: e?.details?.expectedHash } });
      }
      throw e;
    }
    if (!decisionEval.allow) {
      // Reconcile stale executing email.send actions (no resend): if attempt started but no provider receipt persisted.
      if (action.kind === "email.send" && action.status === "executing") {
        const { getEmailSendAttemptStarted, getEmailSendReceipt } = await import("../lib/executors.js");
        const receipt = await getEmailSendReceipt(action.id);
        if (receipt?.providerMessageId) {
          const r = String((receipt as any).providerMessageId);
          const meta = { ...(receipt as any), outcome: "accepted_by_provider", delivery: "unconfirmed", provider: "gmail", providerMessageId: r, duplicatePrevented: true, reconciled: true };
          await getDb().update(actions).set({ status: "succeeded", updatedAt: new Date(), result: `Email accepted by provider (delivery not confirmed). Provider message ID: ${r}.`, error: null } as any).where(and(eq(actions.id, action.id), eq(actions.status, "executing")));
          await recordAudit({ actionId: action.id, userId, event: "execution.accepted_by_provider", idempotencyKey, requestHash: action.hash, detail: meta });
          await recordAudit({ actionId: action.id, userId, event: "succeeded", idempotencyKey: idempotencyKey ? `${idempotencyKey}:reconciled_succeeded` : null, requestHash: action.hash, detail: { result: `Email accepted by provider (delivery not confirmed). Provider message ID: ${r}.`, ...meta } });
          const [upd] = await getDb().select().from(actions).where(eq(actions.id, action.id)).limit(1);
          if (upd) return res.json({ action: actionDto(upd), idempotent: true, reconciled: true });
        }
        const ageMs = Date.now() - new Date((action as any).updatedAt || (action as any).createdAt || Date.now()).getTime();
        const started = await getEmailSendAttemptStarted(action.id);
        if (started && ageMs > EMAIL_SEND_EXECUTION_LEASE_MS) {
          const meta = { outcome: "outcome_unknown", delivery: "unconfirmed", provider: "gmail", tool: "GMAIL_SEND_EMAIL", reason: "stale_executing_attempt_without_receipt", reconciled: true, ageMs };
          const msg = "Previous email send attempt was interrupted or ambiguous before a provider receipt was persisted. No automatic resend was attempted. Delivery not confirmed; reconciliation required.";
          const staleBefore = new Date(Date.now() - EMAIL_SEND_EXECUTION_LEASE_MS);
          const [upd] = await getDb().update(actions).set({ status: "outcome_unknown", updatedAt: new Date(), result: msg, error: null } as any).where(and(eq(actions.id, action.id), eq(actions.status, "executing"), lt((actions as any).updatedAt, staleBefore))).returning();
          if (upd) {
            await recordAudit({ actionId: action.id, userId, event: "outcome_unknown", idempotencyKey, requestHash: action.hash, detail: { result: msg, ...meta } });
            return res.json({ action: actionDto(upd), idempotent: true, reconciled: true });
          }
        }
        if (!started && ageMs > Math.max(EMAIL_SEND_EXECUTION_LEASE_MS, 30_000)) {
          const meta = { outcome: "outcome_unknown", delivery: "unconfirmed", provider: "gmail", tool: "GMAIL_SEND_EMAIL", reason: "stale_executing_without_attempt_marker", reconciled: true, ageMs };
          const msg = "Previous email send execution was interrupted before provider attempt evidence was recorded. No automatic resend was attempted. Delivery not confirmed; reconciliation required.";
          const staleBefore = new Date(Date.now() - Math.max(EMAIL_SEND_EXECUTION_LEASE_MS, 30_000));
          const [upd] = await getDb().update(actions).set({ status: "outcome_unknown", updatedAt: new Date(), result: msg, error: null } as any).where(and(eq(actions.id, action.id), eq(actions.status, "executing"), lt((actions as any).updatedAt, staleBefore))).returning();
          if (upd) {
            await recordAudit({ actionId: action.id, userId, event: "outcome_unknown", idempotencyKey, requestHash: action.hash, detail: { result: msg, ...meta } });
            return res.json({ action: actionDto(upd), idempotent: true, reconciled: true });
          }
        }
      }
      return res.json({ action: actionDto(action), idempotent: true });
    }

    const now = new Date();
    if (decision === "deny") {
      const deniedRows = await getDb().update(actions).set({ status: "denied", decidedAt: now, updatedAt: now, result: "Denied by user." }).where(and(eq(actions.id, id), eq(actions.userId, userId), eq(actions.status, "awaiting_review"))).returning();
      if (!deniedRows.length) return res.json({ action: actionDto(await getOwnedAction(userId, id)), idempotent: true });
      await recordAudit({ actionId: id, userId, event: "denied", idempotencyKey, requestHash: action.hash, detail: {} });
      await recordActivity(userId, { title: `Declined: ${action.title}`, detail: "You declined this action.", status: "denied", actionId: id });
      {
        const d = (action.data ?? {}) as any;
        if (d.workflowRunId && d.workflowStepId) {
          await resumeWorkflowRunAfterApproval({ userId, runId: String(d.workflowRunId), stepId: String(d.workflowStepId), approved: false, actionId: id, reason: "Denied by user." });
        }
      }
      const [updated] = await getDb().select().from(actions).where(eq(actions.id, id)).limit(1);
      return res.json({ action: actionDto(updated!) });
    }

    // Approve: execute mail/calendar via connector when configured; otherwise record explicit safe outcome.
    // Step 12: queue durable job record for side effects (executed inline now; worker can replay later).
    let status: "succeeded" | "outcome_unknown" | "failed" = "succeeded";
    let result = "Approved.";
    let execMeta: Record<string, unknown> = {};
    let jobId: string | null = null;
    const isSideEffect = actionIsSideEffect(action.kind);
    const isWorkflowApproval = action.kind === "workflow.approval";
    if (isWorkflowApproval) {
      status = "succeeded";
      result = "Approved. Workflow will continue.";
      execMeta = { workflowRunId: (action.data as any)?.workflowRunId, workflowStepId: (action.data as any)?.workflowStepId };
      const approvedRows = await getDb().update(actions).set({ status: "succeeded", result, updatedAt: now, decidedAt: now, error: null } as any).where(and(eq(actions.id, action.id), eq(actions.userId, userId), eq(actions.status, "awaiting_review"))).returning();
      if (!approvedRows.length) return res.json({ action: actionDto(await getOwnedAction(userId, id)), idempotent: true });
      await recordAudit({ actionId: id, userId, event: "approved", idempotencyKey, requestHash: action.hash, detail: { ...execMeta } });
      await recordAudit({ actionId: id, userId, event: "succeeded", idempotencyKey: idempotencyKey ? `${idempotencyKey}:succeeded` : null, requestHash: action.hash, detail: { result, ...execMeta } });
      await recordActivity(userId, { title: `Approved: ${action.title}`, detail: result, status: "succeeded", actionId: id, metadata: execMeta });
      if ((action.data as any)?.workflowRunId && (action.data as any)?.workflowStepId) {
        try { await resumeWorkflowRunAfterApproval({ userId, runId: String((action.data as any).workflowRunId), stepId: String((action.data as any).workflowStepId), approved: true, actionId: id, reason: undefined }); } catch {}
      }
    } else if (isSideEffect) {
      // EWF-1: email.send has exactly one execution owner (this inline approval path).
      // Do not enqueue a worker-executable email.send job; worker replay must never send.
      const job = isSendOnce(action.kind)
        ? null
        : await enqueueJob({ userId, kind: `action.execute.${action.kind}`, payload: { actionId: action.id }, idempotencyKey: `action:${action.id}:execute` });
      jobId = (job as any)?.id || null;
      const claimed = await getDb().update(actions)
        .set({ status: "executing", updatedAt: now, error: null } as any)
        .where(and(eq(actions.id, action.id), eq(actions.userId, userId), eq(actions.status, "awaiting_review")))
        .returning();
      if (!claimed.length) {
        const [fresh] = await getDb().select().from(actions).where(and(eq(actions.id, action.id), eq(actions.userId, userId))).limit(1);
        if (fresh) {
          // Concurrency safety: while an owner is actively executing (lease fresh), never mutate to outcome_unknown.
          // We only reconcile stale executing email.send actions when receipt/attempt evidence proves ambiguity.
          // Email send: worker is disabled; executing+attempt_started+no receipt means ambiguous/crashed attempt.
          // Reconcile safely without resend.
          if (fresh.kind === "email.send" && fresh.status === "executing") {
            const { getEmailSendAttemptStarted, getEmailSendReceipt } = await import("../lib/executors.js");
            const receipt = await getEmailSendReceipt(fresh.id);
            if (receipt?.providerMessageId) {
              const r = String((receipt as any).providerMessageId);
              const meta = { ...(receipt as any), outcome: "accepted_by_provider", delivery: "unconfirmed", provider: "gmail", providerMessageId: r, duplicatePrevented: true, reconciled: true };
              await getDb().update(actions).set({ status: "succeeded", updatedAt: new Date(), result: `Email accepted by provider (delivery not confirmed). Provider message ID: ${r}.`, error: null } as any).where(and(eq(actions.id, fresh.id), eq(actions.status, "executing")));
              await recordAudit({ actionId: fresh.id, userId, event: "execution.accepted_by_provider", idempotencyKey: idempotencyKey ? `${idempotencyKey}:reconciled_accepted` : null, requestHash: fresh.hash, detail: meta });
              await recordAudit({ actionId: fresh.id, userId, event: "succeeded", idempotencyKey: idempotencyKey ? `${idempotencyKey}:reconciled_succeeded` : null, requestHash: fresh.hash, detail: { result: `Email accepted by provider (delivery not confirmed). Provider message ID: ${r}.`, ...meta } });
              const [upd] = await getDb().select().from(actions).where(eq(actions.id, fresh.id)).limit(1);
              if (upd) return res.json({ action: actionDto(upd), idempotent: true, reconciled: true });
            }
            const ageMs = Date.now() - new Date((fresh as any).updatedAt || (fresh as any).createdAt || Date.now()).getTime();
            const started = await getEmailSendAttemptStarted(fresh.id);
            if (started && ageMs > EMAIL_SEND_EXECUTION_LEASE_MS) {
              const meta = { outcome: "outcome_unknown", delivery: "unconfirmed", provider: "gmail", tool: "GMAIL_SEND_EMAIL", reason: "stale_executing_attempt_without_receipt", reconciled: true, ageMs };
              const msg = "Previous email send attempt was interrupted or ambiguous before a provider receipt was persisted. No automatic resend was attempted. Delivery not confirmed; reconciliation required.";
              await getDb().update(actions).set({ status: "outcome_unknown", updatedAt: new Date(), result: msg, error: null } as any).where(and(eq(actions.id, fresh.id), eq(actions.status, "executing")));
              await recordAudit({ actionId: fresh.id, userId, event: "outcome_unknown", idempotencyKey: idempotencyKey ? `${idempotencyKey}:reconciled_unknown` : null, requestHash: fresh.hash, detail: { result: msg, ...meta } });
              const [upd] = await getDb().select().from(actions).where(eq(actions.id, fresh.id)).limit(1);
              if (upd) return res.json({ action: actionDto(upd), idempotent: true, reconciled: true });
            }
            if (!started && ageMs > Math.max(EMAIL_SEND_EXECUTION_LEASE_MS, 30_000)) {
              const meta = { outcome: "outcome_unknown", delivery: "unconfirmed", provider: "gmail", tool: "GMAIL_SEND_EMAIL", reason: "stale_executing_without_attempt_marker", reconciled: true, ageMs };
              const msg = "Previous email send execution was interrupted before provider attempt evidence was recorded. No automatic resend was attempted. Delivery not confirmed; reconciliation required.";
              await getDb().update(actions).set({ status: "outcome_unknown", updatedAt: new Date(), result: msg, error: null } as any).where(and(eq(actions.id, fresh.id), eq(actions.status, "executing")));
              await recordAudit({ actionId: fresh.id, userId, event: "outcome_unknown", idempotencyKey: idempotencyKey ? `${idempotencyKey}:reconciled_unknown_no_attempt` : null, requestHash: fresh.hash, detail: { result: msg, ...meta } });
              const [upd] = await getDb().select().from(actions).where(eq(actions.id, fresh.id)).limit(1);
              if (upd) return res.json({ action: actionDto(upd), idempotent: true, reconciled: true });
            }
            // Active owner still holds lease (provider call in flight) or attempt window not stale: do not mutate.
          }
          return res.json({ action: actionDto(fresh), idempotent: true });
        }
      } else {
        await recordAudit({ actionId: id, userId, event: "executing", idempotencyKey, requestHash: action.hash, detail: { jobId } });
        // Lease heartbeat prevents stale recovery from interfering with an active owner.
        let heartbeat: ReturnType<typeof setInterval> | null = null;
        const stopHeartbeat = () => { if (heartbeat) { clearInterval(heartbeat); heartbeat = null; } };
        if (action.kind === "email.send") {
          heartbeat = setInterval(() => {
            void getDb().update(actions).set({ updatedAt: new Date() } as any)
              .where(and(eq(actions.id, action.id), eq(actions.userId, userId), eq(actions.status, "executing")))
              .catch(() => {});
          }, 15_000);
          (heartbeat as any).unref?.();
        }
        let status: "succeeded" | "outcome_unknown" | "failed" = "outcome_unknown";
        let result = "Execution did not return a result.";
        let execMeta: Record<string, unknown> = { outcome: "outcome_unknown", delivery: "unconfirmed" };
        try {
          const out = action.kind === "email.send"
            ? await executeApprovedAction({ id: action.id, kind: action.kind, data: (action.data ?? {}) as Record<string, unknown>, title: action.title }, userId, { idempotencyKey: idempotencyKey || `action:${action.id}:execute` })
            : await executeApprovedAction({ id: action.id, kind: action.kind, data: (action.data ?? {}) as Record<string, unknown>, title: action.title }, userId, { idempotencyKey: `action:${action.id}:execute` });
          status = out.status;
          result = out.result;
          execMeta = { ...(out.metadata || {}), jobId };
          if (action.kind === "email.send" && status === "succeeded" && (execMeta as any).providerMessageId) {
            await recordAudit({ actionId: id, userId, event: "execution.accepted_by_provider", idempotencyKey: idempotencyKey ? `${idempotencyKey}:accepted` : `action:${id}:accepted_by_provider`, requestHash: action.hash, detail: { ...execMeta } });
          }
        } catch (err: any) {
          if (isSendOnce(action.kind)) {
            status = "outcome_unknown";
            result = err?.message || "Send outcome unknown";
            execMeta = { outcome: "outcome_unknown", delivery: "unconfirmed", provider: action.kind === "email.send" ? "gmail" : action.kind, jobId, errorCode: err?.code || "executor_exception", errorMessage: err?.message || String(err) };
          } else {
            status = "failed";
            result = err?.message || "Execution failed";
            execMeta = { outcome: "failed", delivery: "not_applicable", jobId, errorCode: err?.code || "executor_exception", errorMessage: err?.message || String(err) };
          }
        } finally {
          stopHeartbeat();
        }
        const patch: any = { status, result, updatedAt: new Date() };
        if (status === "succeeded") { patch.error = null; patch.decidedAt = new Date(); }
        if (status === "failed" || status === "outcome_unknown") { patch.error = status === "failed" ? result : null; patch.decidedAt = new Date(); }
        // Conditional ownership write: do not overwrite a reconciled terminal/unknown state.
        const updatedRows = await getDb().update(actions).set(patch).where(and(eq(actions.id, id), eq(actions.userId, userId), eq(actions.status, "executing"))).returning();
        if (!updatedRows.length) {
          const [current] = await getDb().select().from(actions).where(and(eq(actions.id, id), eq(actions.userId, userId))).limit(1);
          await recordAudit({ actionId: id, userId, event: "execution_result_ignored", idempotencyKey, requestHash: action.hash, detail: { reason: "lost_ownership_or_reconciled", attemptedStatus: status, attemptedResult: result, currentStatus: (current as any)?.status ?? null, ...execMeta } });
          return res.json({ action: actionDto((current || action) as any), idempotent: true, reconciled: true, ignoredExecutionResult: true });
        }
        if (jobId) {
          if (status === "succeeded") await completeJob(jobId, { actionId: id, status, result });
          else await failJob(jobId, result, { retry: false });
        }
        await recordAudit({ actionId: id, userId, event: status, idempotencyKey, requestHash: action.hash, detail: { result, ...execMeta } });
        await recordActivity(userId, { title: `${status === "succeeded" ? "Executed" : status === "outcome_unknown" ? "Outcome unknown" : "Execution failed"}: ${action.title}`, detail: result, status, actionId: id, metadata: execMeta });
        if (status === "succeeded") { // the send already happened: a failed follow-up note must not turn into an error here
          try { await onContactDone(userId, action as any); await onRecordSent(userId, (action.data ?? {}) as any); } catch (e: any) { logger.error({ err: e, actionId: id }, "business record not updated after send"); }
        }

        if (decision === "approve" && ((action.data as any)?.workflowRunId) && ((action.data as any)?.workflowStepId)) {
          try { await resumeWorkflowRunAfterApproval({ userId, runId: String((action.data as any).workflowRunId), stepId: String((action.data as any).workflowStepId), approved: status === "succeeded", actionId: id, reason: status === "succeeded" ? undefined : result }); } catch {}
        }
      }
    }

    const [freshAfterExec] = await getDb().select().from(actions).where(eq(actions.id, id)).limit(1);
    return res.json({ action: actionDto((freshAfterExec || action) as any) });
  } catch (err) { next(err); }
}

actionsRouter.post("/:id/approve", requireAuth, async (req, res, next) => decide(req, res, next, "approve"));
actionsRouter.post("/:id/deny", requireAuth, async (req, res, next) => decide(req, res, next, "deny"));
