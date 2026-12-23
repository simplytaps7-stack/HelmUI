import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { actions, actionAudits, activityEntries } from "../db/schema.js";
import { claimNextJob, completeJob, failJob, heartbeatJob, JOB_HEARTBEAT_MS, reclaimStaleRunningJobs } from "./jobs.js";
import { executeApprovedAction } from "./executors.js";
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
  if (action.kind === "email.send") return { skipped: true, status: action.status, reason: "email_send_worker_execution_disabled" };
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

const handlers: Record<string, Handler> = {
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
  "re.crm_sync": async (job: any) => (await import("./re-crm-sync.js")).handleCrmSync(job),
  "re.crm_native": async (job: any) => (await import("./re-crm-sync.js")).handleCrmNative(job),
};

let lastCadenceCheck = 0;
let lastScheduleCheck = 0;
export async function runWorkerOnce(workerId = `worker_${process.pid}`) {
  if (Date.now() - lastCadenceCheck > 60_000) { // lead follow-up/nurture/recycling cadence, at most once a minute
    lastCadenceCheck = Date.now();
    const { processEmailReplies, runLeadCadence } = await import("./re-lead-tools.js");
    await processEmailReplies().catch((err) => logger.error({ err }, "lead email reply scan failed")); // replies + STOP first, so cadence never messages an opted-out lead
    await (await import("./re-lead-workflows.js")).resumeDuePauses().catch((err) => logger.error({ err }, "timed pause resume failed")); // before cadence, so due follow-ups go out in the same minute
    await runLeadCadence().catch((err) => logger.error({ err }, "lead cadence run failed"));
    await (await import("../routes/workspace-settings.js")).runDuePerformanceResets().then((o) => o.length && logger.info({ resets: o }, "weekly performance reset")).catch((err) => logger.error({ err: String(err?.message || err).slice(0, 200) }, "performance reset failed"));
  }
  if (Date.now() - lastScheduleCheck > 15_000) { // scheduled playbooks: cheap check, at most every 15s
    lastScheduleCheck = Date.now();
    const { runDueSchedules } = await import("./playbook-schedule.js");
    await (await import("./companion.js")).runCompanionReminders().catch((err) => logger.error({ err }, "companion reminders failed"));
    const { runCompanionAlerts, runFamilyUpdates } = await import("./companion-alerts.js");
    await runCompanionAlerts().catch((err) => logger.error({ err }, "companion alerts failed"));
    await runFamilyUpdates().catch((err) => logger.error({ err }, "family updates failed"));
    await runDueSchedules().catch((err) => logger.error({ err }, "playbook schedule check failed"));
  }
  { const { pollTelegram } = await import("./re-lead-tools.js"); await pollTelegram().then((o) => o.length && logger.info({ outcomes: o }, "telegram updates handled")).catch((err) => logger.error({ err: String(err?.message || err).slice(0, 200) }, "telegram poll failed")); } // throttled to every 5s inside
  { const { pushPending } = await import("./push.js"); await pushPending().catch((err) => logger.error({ err: String(err?.message || err).slice(0, 200) }, "web push run failed")); } // throttled to every 5s inside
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


