import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { actions, actionAudits, activityEntries } from "../db/schema.js";
import { claimNextJob, completeJob, failJob, heartbeatJob, JOB_HEARTBEAT_MS, reclaimStaleRunningJobs } from "./jobs.js";
import { executeApprovedAction } from "./executors.js";
import { isSendOnce } from "./approval-policy.js";
import { newId } from "./ids.js";
import { refreshIdeasForUser } from "./ideas.js";
import { syncCalendarForUser, syncMailForUser } from "./sync-jobs.js";
import { processWorkflowRun } from "./workflow-runs.js";
import { processAgentRun } from "./agent-runtime.js";
import { processDocumentJob } from "./document-processing.js";
import { logger } from "./logger.js";

type Handler = (job: any) => Promise<Record<string, unknown> | void>;

async function handleActionExecute(job: any): Promise<Record<string, unknown>> {
  const actionId = String(job.payload?.actionId || "");
  const userId = String(job.userId || "");
  if (!actionId || !userId) throw new Error("job missing actionId/userId");
  const [action] = await getDb().select().from(actions).where(and(eq(actions.id, actionId), eq(actions.userId, userId))).limit(1);
  if (!action) throw new Error("action not found for job");
  if (["succeeded", "denied", "cancelled", "expired"].includes(action.status)) return { skipped: true, status: action.status };
  if (action.status === "outcome_unknown" || action.status === "executing") return { skipped: true, status: action.status, reason: "outcome_unknown_or_inflight_requires_reconciliation" };
  // EWF-1 safety: email.send has exactly one execution owner (approve path). Never resend from worker.
  if (isSendOnce(action.kind)) return { skipped: true, status: action.status, reason: "email_send_worker_execution_disabled" };
  const out = await executeApprovedAction({ id: action.id, kind: action.kind, data: (action.data ?? {}) as Record<string, unknown>, title: action.title }, userId, { idempotencyKey: `action:${action.id}:execute` });
  const now = new Date();
  await getDb().update(actions).set({ status: out.status, result: out.result, error: out.status === "failed" ? out.result : null, updatedAt: now, decidedAt: action.decidedAt ?? now }).where(eq(actions.id, action.id));
  await getDb().insert(actionAudits).values({ id: newId("aa"), actionId: action.id, userId, event: `job.${out.status}`, idempotencyKey: `job:${job.id}`, requestHash: action.hash, detail: { jobId: job.id, ...(out.metadata || {}) } } as any).onConflictDoNothing();
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: `Action job ${out.status}: ${action.title}`, detail: out.result, status: out.status, actionId: action.id, taskId: null, metadata: { jobId: job.id, ...(out.metadata || {}) } } as any);
  return { status: out.status, result: out.result, ...(out.metadata || {}) };
}

async function handleMailSync(job: any): Promise<Record<string, unknown>> {
  const userId = String(job.userId || ""); if (!userId) throw new Error("job missing userId");
  return await syncMailForUser(userId);
}
async function handleCalendarSync(job: any): Promise<Record<string, unknown>> {
  const userId = String(job.userId || ""); if (!userId) throw new Error("job missing userId");
  return await syncCalendarForUser(userId);
}
async function handleIdeasRefresh(job: any): Promise<Record<string, unknown>> {
  const userId = String(job.userId || ""); if (!userId) throw new Error("job missing userId");
  const out = await refreshIdeasForUser(userId);
  return { ok: true, created: out.created, updated: out.updated, count: out.ideas.length };
}

async function handleWorkflowRun(job: any): Promise<Record<string, unknown>> {
  const runId = String(job.payload?.runId || "");
  if (!runId) throw new Error("job missing runId");
  const out = await processWorkflowRun(runId, String(job.lockedBy || `worker_${process.pid}`));
  return (out || { ok: true }) as any;
}

async function handleAgentRun(job: any): Promise<Record<string, unknown>> {
  const runId = String(job.payload?.runId || "");
  if (!runId) throw new Error("job missing runId");
  const out = await processAgentRun(runId, String(job.lockedBy || `worker_${process.pid}`));
  return (out || { ok: true }) as any;
}

async function handleDocumentProcess(job: any): Promise<Record<string, unknown>> {
  const userId = String(job.userId || "");
  const fileId = String(job.payload?.fileId || "");
  const derivativeId = job.payload?.derivativeId ? String(job.payload.derivativeId) : undefined;
  if (!userId || !fileId) throw new Error("job missing userId/fileId");
  const out = await processDocumentJob({ userId, fileId, derivativeId, jobId: String(job.id) });
  return (out || { ok: true }) as any;
}

async function handleHarness2Improve(job: any): Promise<Record<string, unknown>> {
  const { improveProcedureSkill, shouldAutoImprove } = await import("./harness2.js");
  const userId = String(job.userId || ""); const skillId = String(job.payload?.skillId || "");
  if (!userId || !skillId) throw new Error("job missing userId/skillId");
  if (!(await shouldAutoImprove(userId, skillId))) return { skipped: true, reason: "previous_improvement_awaiting_review" };
  const version = job.payload?.version ? Number(job.payload.version) : undefined;
  return await improveProcedureSkill(userId, skillId, { version, trigger: "failed_run" }) as any;
}

async function handleHarness2Playbook(job: any): Promise<Record<string, unknown>> {
  const { improvePlaybookFromRun, shouldAutoImprovePlaybook } = await import("./harness2-playbooks.js");
  const { getOwnedRun } = await import("./workflow-runs.js");
  const userId = String(job.userId || ""); const runId = String(job.payload?.runId || "");
  if (!userId || !runId) throw new Error("job missing userId/runId");
  const run = await getOwnedRun(userId, runId);
  if (!(await shouldAutoImprovePlaybook(userId, run.playbookId))) return { skipped: true, reason: "previous_improvement_awaiting_review" };
  return await improvePlaybookFromRun(userId, runId, { trigger: "failed_run" }) as any;
}

async function handleLeadReply(job: any): Promise<Record<string, unknown>> {
  const { respondToInbound } = await import("./sb-lead-tools.js"), p = job.payload ?? {};
  return await respondToInbound(String(p.leadId), p.channel, String(p.body ?? ""), String(p.ref)) as any;
}
async function handleVoiceNote(job: any): Promise<Record<string, unknown>> {
  const { processVoiceNote } = await import("./channels.js");
  return (await processVoiceNote(job.payload) ?? { ok: true }) as any;
}

let lastLeadCheck = 0, leadCheckRunning = false;
/** Once a minute, not awaited: email replies, ended pauses, due follow-ups, weekly resets. One failing part never stops the others. */
async function leadUpkeep() {
  if (leadCheckRunning || Date.now() - lastLeadCheck < 60_000) return;
  leadCheckRunning = true; lastLeadCheck = Date.now();
  const safe = (what: string, run: () => Promise<unknown>) => run().catch((err) => logger.error({ err }, `${what} failed`));
  const tools = await import("./sb-lead-tools.js"), flows = await import("./sb-lead-workflows.js"), settings = await import("../routes/workspace-settings.js");
  try {
    await safe("email replies", () => tools.processEmailReplies());
    await safe("pause check", () => flows.resumeDuePauses());
    await safe("lead follow-ups", () => tools.runLeadCadence());
    await safe("weekly reset", () => settings.runDuePerformanceResets());
  } finally { leadCheckRunning = false; }
}

const handlers: Record<string, Handler> = {
  "sb.lead_reply": handleLeadReply,
  "sb.voice_note": handleVoiceNote,
  "action.execute.email.send": handleActionExecute,
  "action.execute.calendar.create": handleActionExecute,
  "action.execute.calendar.update": handleActionExecute,
  "action.execute.calendar.delete": handleActionExecute,
  "action.execute.desktop.command": handleActionExecute,
  "mail.sync": handleMailSync,
  "calendar.sync": handleCalendarSync,
  "ideas.refresh": handleIdeasRefresh,
  "workflow.run": handleWorkflowRun,
  "agent.run": handleAgentRun,
  "document.process": handleDocumentProcess,
  "harness2.improve": handleHarness2Improve,
  "harness2.playbook": handleHarness2Playbook,
};

let lastScheduleCheck = 0;
export async function runWorkerOnce(workerId = `worker_${process.pid}`) {
  if (Date.now() - lastScheduleCheck > 15_000) { // scheduled playbooks: cheap check, at most every 15s
    lastScheduleCheck = Date.now();
    const { runDueSchedules } = await import("./playbook-schedule.js");
    await runDueSchedules().catch((err) => logger.error({ err }, "playbook schedule check failed"));
  }
  { const { pushPending } = await import("./push.js"); await pushPending().catch((err) => logger.error({ err: String(err?.message || err).slice(0, 200) }, "web push run failed")); } // throttled to every 5s inside
  void (await import("./channels.js")).pollTelegram(); // not awaited: a slow Telegram must not hold up jobs. Throttled and error-safe inside
  void leadUpkeep().catch((err) => logger.error({ err }, "lead upkeep failed"));
  await reclaimStaleRunningJobs().catch(() => null);
  const job = await claimNextJob(workerId);
  if (!job) return null;
  const handler = handlers[job.kind];
  const hb = setInterval(() => { void heartbeatJob(job.id, workerId).catch(() => {}); }, JOB_HEARTBEAT_MS);
  try {
    if (!handler) {
      await failJob(job.id, `No handler for job kind ${job.kind}`, { retry: false });
      return { id: job.id, status: "failed", error: "no_handler" };
    }
    const result = await handler(job);
    await completeJob(job.id, (result as any) || {});
    return { id: job.id, status: "succeeded", result };
  } catch (err: any) {
    const msg = err?.message || String(err);
    const attempts = (job.attempts ?? 1);
    const maxAttempts = job.maxAttempts ?? 5;
    const retry = !!err?.retryable && attempts < maxAttempts;
    await failJob(job.id, msg, { retry, attempts, maxAttempts, runAfter: new Date(Date.now() + Math.min(300000, attempts * 15000)) });
    return { id: job.id, status: "failed", error: msg, retry };
  } finally {
    clearInterval(hb);
  }
}


