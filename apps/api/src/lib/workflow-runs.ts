import { and, asc, desc, eq, lt, or, sql } from "drizzle-orm";
import { exec as _exec } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
const exec = promisify(_exec);
import { getDb } from "../db/client.js";
import { actionAudits, actions, activityEntries, playbookVersions, playbooks, workflowRunEvents, workflowRuns, workflowStepRuns , mailDrafts} from "../db/schema.js";
import { newId } from "./ids.js";
import { enqueueJob } from "./jobs.js";
import { AppError } from "../middleware/errors.js";
import { cacheDel, playbookCacheKey } from "./playbook-cache.js";
// @ts-ignore - used for desktop mode steps
import { workerFetch } from "./browser-worker.js";
import { kdeControl } from "./kde-control.js";
import { createHash } from "node:crypto";
import { computeActionHash, isActionExpired } from "./approval-policy.js";
import { RISKY_LABEL, terminalWindow, TERMINAL_BLOCKED } from "./computer-guard.js";
import { withProvenance, provenanceDto } from "./provenance.js";

export type WorkflowRunStatus = "queued"|"running"|"succeeded"|"failed"|"blocked"|"waiting_approval"|"cancelled";
type StepState = { id:string; kind:string; title:string; status:"pending"|"running"|"succeeded"|"failed"|"blocked"|"waiting_approval"|"cancelled"|"skipped"; attempt:number; input?:any; tool?:string|null; action?:string|null; idempotencyKey?:string|null; startedAt?:string; finishedAt?:string; output?:any; error?:string; actionId?:string; evidence?:any[] };
type RunRow = typeof workflowRuns.$inferSelect;

function nowIso(){ return new Date().toISOString(); }
function asObj(v:any): Record<string,unknown> { return v && typeof v==="object" && !Array.isArray(v) ? v as any : {}; }
function asString(v:any): string { return typeof v === "string" ? v : v == null ? "" : String(v); }
function asArr(v:any): any[] { return Array.isArray(v) ? v : []; }
function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = normalize((value as Record<string, unknown>)[key]);
      return acc;
    }, {});
  }
  return value;
}
/* action hash delegated to approval-policy */

type StepRunRow = typeof workflowStepRuns.$inferSelect;

function stepRunDto(row: StepRunRow) {
  return {
    id: row.id,
    runId: row.runId,
    stepId: row.stepId,
    stepIndex: row.stepIndex,
    kind: row.kind,
    title: row.title,
    status: row.status,
    attempt: row.attempt,
    input: row.input ?? {},
    tool: row.tool ?? null,
    action: row.action ?? null,
    output: row.output ?? null,
    error: row.error ?? null,
    idempotencyKey: row.idempotencyKey ?? null,
    actionId: row.actionId ?? null,
    evidence: asArr(row.evidence),
    metadata: row.metadata ?? {},
    startedAt: row.startedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listStepRuns(runId: string, userId: string) {
  const rows = await getDb().select().from(workflowStepRuns).where(and(eq(workflowStepRuns.runId, runId), eq(workflowStepRuns.userId, userId))).orderBy(asc(workflowStepRuns.stepIndex));
  return rows.map(stepRunDto);
}

function parseTs(v: unknown) {
  if (!v) return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

function stepStateToRow(run: { id: string; userId: string }, s: StepState, stepIndex: number, now: Date) {
  return {
    id: `wfsr_${createHash("sha256").update(`${run.id}:${s.id}`).digest("hex").slice(0, 24)}`,
    runId: run.id,
    userId: run.userId,
    stepId: s.id,
    stepIndex,
    kind: s.kind,
    title: s.title || "",
    status: s.status,
    attempt: s.attempt || 0,
    input: asObj(s.input),
    tool: (s as any).tool ?? null,
    action: (s as any).action ?? null,
    output: (s.output && typeof s.output === "object") ? s.output as any : (s.output ?? null),
    error: s.error ?? null,
    idempotencyKey: (s as any).idempotencyKey ?? null,
    actionId: s.actionId ?? null,
    evidence: asArr((s as any).evidence),
    metadata: {},
    startedAt: parseTs((s as any).startedAt),
    finishedAt: parseTs((s as any).finishedAt),
    createdAt: now,
    updatedAt: now,
  };
}

async function syncStepRunRows(run: { id: string; userId: string }, states: StepState[]) {
  const now = new Date();
  for (let i = 0; i < states.length; i++) {
    const row = stepStateToRow(run, states[i]!, i, now);
    await getDb().insert(workflowStepRuns).values(row as any).onConflictDoUpdate({
      target: [workflowStepRuns.runId, workflowStepRuns.stepId],
      set: {
        stepIndex: row.stepIndex,
        kind: row.kind,
        title: row.title,
        status: row.status,
        attempt: row.attempt,
        input: row.input,
        tool: row.tool,
        action: row.action,
        output: row.output,
        error: row.error,
        idempotencyKey: row.idempotencyKey,
        actionId: row.actionId,
        evidence: row.evidence,
        startedAt: row.startedAt,
        finishedAt: row.finishedAt,
        updatedAt: now,
      } as any,
    });
  }
}

function str(v: unknown): string | null { return typeof v === "string" && v.trim() ? v.trim() : null; }

export function runDto(row: RunRow, stepRuns?: ReturnType<typeof stepRunDto>[]) {
  const input = row.input ?? {};
  const meta = asObj((input as any).metadata);
  const prov = provenanceDto({ ...meta, ...asObj((input as any).provenance) });
  const linkedAgentRunId = str((input as any).parentAgentRunId) || str(meta.parentAgentRunId);
  const source = (prov.origin && prov.origin !== "unknown") ? prov.origin : (str(meta.source) || str((input as any).source) || row.trigger || "manual");
  return { id: row.id, playbookId: row.playbookId, playbookVersion: row.playbookVersion, status: row.status, trigger: row.trigger, source, input, provenance: prov, linkedAgentRunId, stepStates: asArr(row.stepStates), stepRuns: stepRuns ?? undefined, currentStepId: row.currentStepId ?? null, result: row.result ?? null, error: row.error ?? null, idempotencyKey: row.idempotencyKey ?? null, startedAt: row.startedAt?.toISOString() ?? null, finishedAt: row.finishedAt?.toISOString() ?? null, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}
export function eventDto(row: typeof workflowRunEvents.$inferSelect) {
  return { id: row.id, runId: row.runId, seq: row.seq, event: row.event, stepId: row.stepId ?? null, data: row.data ?? {}, createdAt: row.createdAt.toISOString() };
}

async function nextSeq(runId: string) {
  const [r] = await getDb().select({ max: sql<number>`coalesce(max(${workflowRunEvents.seq}),0)` }).from(workflowRunEvents).where(eq(workflowRunEvents.runId, runId));
  return Number(r?.max || 0) + 1;
}

export async function appendRunEvent(runId: string, userId: string, event: string, data: Record<string, unknown> = {}, stepId?: string | null) {
  const row = { id: newId("wre"), runId, userId, seq: await nextSeq(runId), event, stepId: stepId ?? null, data, createdAt: new Date() };
  await getDb().insert(workflowRunEvents).values(row as any);
  return row;
}

export async function getOwnedRun(userId: string, id: string) {
  const [row] = await getDb().select().from(workflowRuns).where(and(eq(workflowRuns.id, id), eq(workflowRuns.userId, userId))).limit(1);
  if (!row) throw new AppError({ code: "not_found", message: "Workflow run not found", status: 404, retryable: false });
  return row;
}
export async function getOwnedPlaybook(userId: string, id: string) {
  const [row] = await getDb().select().from(playbooks).where(and(eq(playbooks.id, id), eq(playbooks.userId, userId))).limit(1);
  if (!row) throw new AppError({ code: "not_found", message: "Playbook not found", status: 404, retryable: false });
  return row;
}

export async function startWorkflowRun(args: { userId: string; playbookId: string; version?: number; input?: Record<string, unknown>; idempotencyKey?: string | null; trigger?: string }) {
  const db = getDb();
  const pb = await getOwnedPlaybook(args.userId, args.playbookId);
  const versionNum = args.version ?? pb.latestVersion;
  if (!versionNum || versionNum < 1) throw new AppError({ code: "validation_error", message: "Playbook has no version to run", status: 400, retryable: false });
  const [ver] = await db.select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, args.userId), eq(playbookVersions.version, versionNum))).limit(1);
  if (!ver) throw new AppError({ code: "not_found", message: "Playbook version not found", status: 404, retryable: false });
  const idem = (args.idempotencyKey || "").trim() || null;
  if (idem) {
    const [existing] = await db.select().from(workflowRuns).where(and(eq(workflowRuns.userId, args.userId), eq(workflowRuns.playbookId, pb.id), eq(workflowRuns.idempotencyKey, idem))).limit(1);
    if (existing) return { run: existing, created: false };
  }
  const steps = asArr(ver.steps).map((s:any, i:number) => ({ id: String(s?.id || `step_${i+1}`), kind: String(s?.kind || "api"), title: String(s?.title || `Step ${i+1}`), inputs: asObj(s?.inputs), dependsOn: asArr(s?.dependsOn), successCriteria: String(s?.successCriteria || ""), errorPolicy: String(s?.errorPolicy || "fail"), requiresApproval: !!s?.requiresApproval, evidence: asArr(s?.evidence) }));
  if (!steps.length) throw new AppError({ code: "validation_error", message: "Playbook version has no steps", status: 400, retryable: false });
  const now = new Date();
  const runId = newId("wfr");
  const stepStates: StepState[] = steps.map((s:any) => ({ id:s.id, kind:s.kind, title:s.title, status:"pending", attempt:0, input:s.inputs ?? {}, tool:s.inputs?.tool ?? s.inputs?.name ?? null, action:s.inputs?.action ?? null, idempotencyKey:`wfr:${runId}:${s.id}`, output:null, evidence:[] }));
  const verMeta = asObj((ver as any).metadata);
  const pbMeta = asObj((pb as any).metadata);
  const runProv = withProvenance(asObj(args.input), {
    origin: String(verMeta.origin || pbMeta.origin || "manual"),
    sourceRecordingId: (verMeta.sourceRecordingId ?? pbMeta.sourceRecordingId ?? null) as any,
    sourceWorkflowRunId: (verMeta.sourceWorkflowRunId ?? pbMeta.sourceWorkflowRunId ?? null) as any,
    sourceAgentRunId: (verMeta.sourceAgentRunId ?? pbMeta.sourceAgentRunId ?? (asObj(args.input).parentAgentRunId as any) ?? null) as any,
    sourceChatThreadId: (verMeta.sourceChatThreadId ?? pbMeta.sourceChatThreadId ?? null) as any,
    sourceMessageId: (verMeta.sourceMessageId ?? pbMeta.sourceMessageId ?? null) as any,
    sourcePlaybookId: pb.id,
    sourceVersion: versionNum,
    createdBy: args.userId,
  });
  const row = { id: runId, userId: args.userId, playbookId: pb.id, playbookVersion: versionNum, status: "queued" as const, trigger: args.trigger || "manual", input: { ...(args.input ?? {}), provenance: runProv }, stepStates, currentStepId: null, result: null, error: null, requestedBy: args.userId, idempotencyKey: idem, startedAt: null, finishedAt: null, createdAt: now, updatedAt: now };
  await db.insert(workflowRuns).values(row as any);
  await syncStepRunRows({ id: runId, userId: args.userId }, stepStates);
  await appendRunEvent(runId, args.userId, "run.queued", { playbookId: pb.id, version: versionNum, stepCount: steps.length });
  await enqueueJob({ userId: args.userId, kind: "workflow.run", payload: { runId }, idempotencyKey: `workflow-run:${runId}:start`, maxAttempts: 8 });
  const [saved] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId)).limit(1);
  return { run: saved!, created: true };
}

function mergeStepStates(states: StepState[], stepId: string, patch: Partial<StepState>) {
  return states.map((s) => s.id === stepId ? { ...s, ...patch } : s);
}
async function patchRun(runId: string, patch: Partial<typeof workflowRuns.$inferInsert>) {
  await getDb().update(workflowRuns).set({ ...patch, updatedAt: new Date() } as any).where(eq(workflowRuns.id, runId));
}
async function persistRun(runId: string, userId: string, states: StepState[], patch: Partial<typeof workflowRuns.$inferInsert>) {
  await patchRun(runId, { ...patch, stepStates: states } as any);
  await syncStepRunRows({ id: runId, userId }, states);
}
async function loadVersionSteps(userId: string, playbookId: string, version: number) {
  const [ver] = await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, playbookId), eq(playbookVersions.userId, userId), eq(playbookVersions.version, version))).limit(1);
  if (!ver) throw new Error("Playbook version not found");
  return asArr(ver.steps).map((s:any,i:number)=>({ id:String(s?.id||`step_${i+1}`), kind:String(s?.kind||"api"), title:String(s?.title||`Step ${i+1}`), inputs:asObj(s?.inputs), errorPolicy:String(s?.errorPolicy||"fail"), requiresApproval:!!s?.requiresApproval, successCriteria:String(s?.successCriteria||"") }));
}

async function maybeAutoSaveRunAsDraftPlaybook(run: RunRow) {
  const input = asObj((run as any).input);
  if (input.source === "chat-fast-path") return null;
  const db = getDb();
  const pb = await getOwnedPlaybook(run.userId, run.playbookId);
  const pbMeta = asObj((pb as any).metadata);
  if (pbMeta.savedFromRun || pbMeta.autoSavedFromRun) return null;
  const [existing] = await db.select({ id: playbooks.id }).from(playbooks).where(and(eq(playbooks.userId, run.userId), sql`${playbooks.metadata} ->> 'sourcePlaybookId' = ${run.playbookId}`, sql`${playbooks.metadata} ->> 'sourceVersion' = ${String(run.playbookVersion)}`, sql`${playbooks.metadata} ->> 'autoSavedFromRun' = 'true'`)).limit(1);
  if (existing) return existing.id;
  const [ver] = await db.select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, run.userId), eq(playbookVersions.version, run.playbookVersion))).limit(1);
  if (!ver) return null;
  const steps = asArr(ver.steps).map((s:any, i:number) => ({ ...(s && typeof s === "object" ? s : {}), id: String(s?.id || `step_${i+1}`) }));
  if (!steps.length) return null;
  // Heuristic: auto-convert only non-trivial successful runs (2+ steps) to avoid draft spam.
  if (steps.length < 2) return null;
  const now = new Date();
  const playbookId = newId("pb");
  const name = `${ver.name || pb.name} (auto draft)`.slice(0, 240);
  const description = ver.description || pb.description || `Auto-saved from successful run ${run.id}`;
  await db.insert(playbooks).values({ id: playbookId, userId: run.userId, name, description, status: "active", latestVersion: 1, metadata: withProvenance({ sourceRunId: run.id, sourcePlaybookId: pb.id, sourceVersion: ver.version, savedFromRun: true, autoSavedFromRun: true }, { origin: "run_save", createdBy: run.userId, sourceWorkflowRunId: run.id, sourcePlaybookId: pb.id, sourceVersion: ver.version }), createdAt: now, updatedAt: now } as any);
  await db.insert(playbookVersions).values({ id: newId("pbv"), playbookId, userId: run.userId, version: 1, name, description, status: "draft" as const, steps, metadata: withProvenance({ sourceRunId: run.id, sourcePlaybookId: pb.id, sourceVersion: ver.version, savedFromRun: true, autoSavedFromRun: true }, { origin: "run_save", createdBy: run.userId, sourceWorkflowRunId: run.id, sourcePlaybookId: pb.id, sourceVersion: ver.version }), createdAt: now } as any);
  cacheDel(playbookCacheKey(run.userId));
  await appendRunEvent(run.id, run.userId, "run.auto_saved_playbook", { playbookId, sourcePlaybookId: pb.id, sourceVersion: ver.version });
  return playbookId;
}

async function createWorkflowApprovalAction(userId: string, run: RunRow, step: any) {
  const existingActionId = String(asObj(asArr(run.stepStates).find((s:any)=>s?.id===step.id)?.output).approvalActionId || "");
  if (existingActionId) {
    const [existing] = await getDb().select().from(actions).where(and(eq(actions.id, existingActionId), eq(actions.userId, userId))).limit(1);
    if (existing && existing.status === 'awaiting_review' && isActionExpired(existing.expiresAt as any)) {
      await getDb().update(actions).set({ status: 'expired', updatedAt: new Date() } as any).where(and(eq(actions.id, existing.id), eq(actions.status, 'awaiting_review')));
      // fall through to create a fresh approval action
    } else if (existing) {
      return existing;
    }
  }
  const now = new Date();
  const expiresAt = new Date(Date.now() + 24*60*60*1000);
  const data = { workflowRunId: run.id, workflowStepId: step.id, playbookId: run.playbookId, playbookVersion: run.playbookVersion, stepTitle: step.title, stepKind: step.kind, stepInputs: asObj(step.inputs), note: "Approve to continue workflow run." };
  const kind = "workflow.approval";
  const hash = computeActionHash(userId, kind, data as any);
  const id = `action_wfr_${createHash("sha256").update(`${userId}:${run.id}:${step.id}:approval`).digest("hex").slice(0, 24)}`;
  const [existingById] = await getDb().select().from(actions).where(and(eq(actions.id, id), eq(actions.userId, userId))).limit(1);
  if (existingById) return existingById;
  const row = { id, userId, title: `Workflow approval: ${step.title}`, kind, data, status: "awaiting_review" as const, hash, account: null, result: null, error: null, expiresAt, decidedAt: null, createdAt: now, updatedAt: now };
  await getDb().insert(actions).values(row as any).onConflictDoNothing();
  await getDb().insert(actionAudits).values({ id: newId("aa"), actionId: row.id, userId, event: "created", idempotencyKey: `workflow-run:${run.id}:${step.id}:approval-action`, requestHash: hash, detail: { source: "workflow_run", runId: run.id, stepId: step.id } } as any).onConflictDoNothing();
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: `Review requested: ${row.title}`, detail: `Workflow run ${run.id} is waiting for approval.`, status: "awaiting_review", actionId: row.id, taskId: null, metadata: { source: "workflow_run", runId: run.id, stepId: step.id } } as any);
  const [saved] = await getDb().select().from(actions).where(eq(actions.id, id)).limit(1);
  return saved || row;
}

type WorkflowStepResult = { ok: boolean; output?: any; error?: string; waitingApprovalActionId?: string };

function actionExecutionEvidence(action: any, auditDetail?: any) {
  const detail = asObj(auditDetail);
  return {
    actionId: action?.id || null,
    status: action?.status || null,
    outcome: asString(detail.outcome) || (action?.status === "succeeded" ? "accepted_by_provider" : action?.status === "outcome_unknown" ? "outcome_unknown" : action?.status === "failed" ? "failed" : action?.status === "denied" ? "denied" : null),
    delivery: asString(detail.delivery) || (action?.status ? "unconfirmed" : null),
    provider: asString(detail.provider) || (action?.kind === "email.send" ? "gmail" : null),
    providerMessageId: asString(detail.providerMessageId) || null,
    providerThreadId: asString(detail.providerThreadId) || null,
    errorCode: asString(detail.errorCode) || null,
    errorMessage: asString(detail.errorMessage) || action?.error || null,
    idempotencyKey: asString(detail.idempotencyKey) || null,
    duplicatePrevented: !!detail.duplicatePrevented,
    tool: asString(detail.tool) || null,
  };
}

async function latestEmailSendAuditDetail(actionId: string) {
  const rows = await getDb().select().from(actionAudits)
    .where(and(eq(actionAudits.actionId, actionId)))
    .orderBy(desc(actionAudits.createdAt)).limit(20);
  const preferred = rows.find((r) => r.event === "execution.accepted_by_provider")
    || rows.find((r) => ["succeeded", "outcome_unknown", "failed", "denied", "expired", "cancelled"].includes(String(r.event)));
  return asObj(preferred?.detail);
}

async function ensureWorkflowEmailSendAction(run: RunRow, step: any, states: StepState[]) {
  const st = states.find((x) => x.id === step.id);
  const existingActionId = String(asObj(st?.output).approvalActionId || "");
  if (existingActionId) {
    const [existing] = await getDb().select().from(actions).where(and(eq(actions.id, existingActionId), eq(actions.userId, run.userId))).limit(1);
    if (existing) return existing;
  }
  const email = await resolveWorkflowEmailSendPayload(run, step, states);
  const data = {
    to: email.to,
    cc: email.cc,
    bcc: email.bcc,
    subject: email.subject,
    body: email.body,
    workflowRunId: run.id,
    workflowStepId: step.id,
    playbookId: run.playbookId,
    playbookVersion: run.playbookVersion,
    stepTitle: step.title,
    source: 'workflow.email_send',
  };
  const kind = "email.send";
  const hash = computeActionHash(run.userId, kind, data as any);
  const id = `action_wfr_${createHash("sha256").update(`${run.userId}:${run.id}:${step.id}:email_send`).digest("hex").slice(0, 24)}`;
  const [existingById] = await getDb().select().from(actions).where(and(eq(actions.id, id), eq(actions.userId, run.userId))).limit(1);
  if (existingById) return existingById;
  const now = new Date();
  const row = {
    id,
    userId: run.userId,
    title: `Send email: ${email.subject || step.title}`,
    kind,
    data,
    status: "awaiting_review" as const,
    hash,
    account: null,
    result: null,
    error: null,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    decidedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await getDb().insert(actions).values(row as any).onConflictDoNothing();
  await getDb().insert(actionAudits).values({ id: newId("aa"), actionId: row.id, userId: run.userId, event: "created", idempotencyKey: `workflow-run:${run.id}:${step.id}:email-send-action`, requestHash: hash, detail: { source: "workflow_run", runId: run.id, stepId: step.id, kind } } as any).onConflictDoNothing();
  await getDb().insert(activityEntries).values({ id: newId("act"), userId: run.userId, title: `Review requested: ${row.title}`, detail: `Workflow run ${run.id} is waiting for email approval.`, status: "awaiting_review", actionId: row.id, taskId: null, metadata: { source: "workflow_run", runId: run.id, stepId: step.id, kind } } as any);
  const [saved] = await getDb().select().from(actions).where(eq(actions.id, id)).limit(1);
  return saved || row;
}

function normalizeEmailList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x || "").trim()).filter(Boolean);
  if (typeof v === "string") return v.split(",").map((x) => x.trim()).filter(Boolean);
  return [];
}

async function resolveWorkflowEmailSendPayload(run: RunRow, step: any, states: StepState[]) {
  const input = asObj(step.inputs);
  const to = normalizeEmailList(input.to ?? input.recipient ?? input.recipients);
  const cc = normalizeEmailList(input.cc);
  const bcc = normalizeEmailList(input.bcc);
  const subject = String(input.subject || "").trim();
  const body = String(input.body || input.text || "").trim();
  const draftId = String(input.draftId || input.mailDraftId || "").trim();
  if (draftId) {
    const [draft] = await getDb().select().from(mailDrafts).where(and(eq(mailDrafts.id, draftId), eq(mailDrafts.userId, run.userId))).limit(1);
    if (draft) {
      return {
        to: to.length ? to : normalizeEmailList((draft as any).to ?? (draft as any).toJson ?? (draft as any).recipientsJson),
        cc: cc.length ? cc : normalizeEmailList((draft as any).cc ?? (draft as any).ccJson),
        bcc: bcc.length ? bcc : normalizeEmailList((draft as any).bcc ?? (draft as any).bccJson),
        subject: subject || String((draft as any).subject || "").trim(),
        body: body || String((draft as any).body || "").trim(),
      };
    }
  }
  if (!to.length || !subject || !body) {
    throw new AppError({ code: "validation_error", message: "email_send requires draftId or to+subject+body", status: 400, retryable: false });
  }
  return { to, cc, bcc, subject, body };
}

// Governance: steps that run commands or mutate files need a human approval bound to their exact inputs.
const MUTATING_FILE_OPS = new Set(["write", "append", "mkdir", "delete", "remove", "move", "rename"]);
export function isDestructiveStep(kind: string, input: Record<string, unknown>) {
  if (kind === "script") return true;
  if (kind === "file") return MUTATING_FILE_OPS.has(String(input.operation || input.op || input.action || "read").trim().toLowerCase());
  if (kind === "desktop" && String(input.action || "").trim().toLowerCase() === "bash") return true; // shell on the KDE machine
  // A click/Enter on a final button (Submit, Pay, Send...) on the browser or desktop.
  if ((kind === "browser" || kind === "desktop") && /^(click|key)$/i.test(String(input.action || "")) && RISKY_LABEL.test(String(input.label || input.target || ""))) return true;
  return false;
}
function insideRoot(target: string, root: string) { return target === root || target.startsWith(root + path.sep); }

// Step inputs may reference run input / earlier step outputs: "{{input.prompt}}", "{{steps.step_1.output.output.task.id}}".
// A string that is exactly one placeholder keeps the raw value type; missing paths resolve to undefined/"".
export function resolveTemplates(v: unknown, ctx: Record<string, unknown>): unknown {
  const get = (path: string) => path.trim().split(".").reduce<any>((o, k) => (o == null ? undefined : o[k]), ctx);
  if (typeof v === "string") {
    const whole = v.match(/^\{\{([^{}]+)\}\}$/);
    if (whole) return get(whole[1]);
    return v.replace(/\{\{([^{}]+)\}\}/g, (_m, p) => { const r = get(p); return r == null ? "" : typeof r === "object" ? JSON.stringify(r) : String(r); });
  }
  if (Array.isArray(v)) return v.map((x) => resolveTemplates(x, ctx));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolveTemplates(x, ctx)]).filter(([, x]) => x !== undefined));
  return v;
}

async function executeStep(run: RunRow, step: any, states: StepState[]): Promise<WorkflowStepResult>{
  const input = asObj(step.inputs);
  const kind = String(step.kind);
  const st = states.find((x) => x.id === step.id);
  const approved = !!asObj(st?.output).approved;
  const sideEffectIdempotencyKey = String((st as any)?.idempotencyKey || `wfr:${run.id}:${step.id}`);
  if (kind === "email_send") {
    const action = await ensureWorkflowEmailSendAction(run, step, states);
    const fresh = (await getDb().select().from(actions).where(and(eq(actions.id, action.id), eq(actions.userId, run.userId))).limit(1))[0] || action;
    const auditDetail = await latestEmailSendAuditDetail(fresh.id);
    const evidence = actionExecutionEvidence(fresh, auditDetail);
    if (fresh.status === "succeeded") {
      return { ok: true, output: { approvalActionId: fresh.id, actionId: fresh.id, emailSend: evidence, result: fresh.result || null } };
    }
    if (fresh.status === "awaiting_review" || fresh.status === "executing") {
      return { ok: true, waitingApprovalActionId: fresh.id, output: { approvalActionId: fresh.id, actionId: fresh.id, status: fresh.status, emailSend: evidence } };
    }
    if (fresh.status === "outcome_unknown") {
      return { ok: false, output: { approvalActionId: fresh.id, actionId: fresh.id, emailSend: evidence, result: fresh.result || null }, error: fresh.result || "Email send outcome unknown. No automatic resend was attempted." };
    }
    if (["failed", "denied", "cancelled", "expired"].includes(String(fresh.status))) {
      return { ok: false, output: { approvalActionId: fresh.id, actionId: fresh.id, emailSend: evidence, result: fresh.result || null }, error: fresh.result || fresh.error || `Email action ${fresh.status}` };
    }
    return { ok: false, output: { approvalActionId: fresh.id, actionId: fresh.id, emailSend: evidence }, error: `Unsupported email action status: ${fresh.status}` };
  }
  if ((kind === "approval" || step.requiresApproval || isDestructiveStep(kind, input)) && !approved) {
    const action = await createWorkflowApprovalAction(run.userId, run, step);
    return { ok: true, waitingApprovalActionId: action.id, output: { approvalActionId: action.id, status: "awaiting_review" } };
  }
  if (kind === "approval") {
    return { ok: true, output: { ...(asObj(st?.output)), approved: true } };
  }
  if (kind === "condition") {
    const expr = String(input.expression || input.value || "").trim();
    const pass = expr ? expr !== "false" && expr !== "0" : true;
    if (!pass) return { ok: false, error: `Condition failed: ${expr || "(empty expression evaluated false)"}` };
    return { ok: true, output: { passed: true, expression: expr || true } };
  }
  if (kind === "api") {
    const tool = String(input.tool || input.name || "").trim();
    if (tool) {
      const { executeAgentTool } = await import("../routes/agent-tools.js");
      const ctx = { input: asObj((run as any).input), steps: Object.fromEntries(states.map((x) => [x.id, { output: (x as any).output ?? null }])) };
      const out: any = await executeAgentTool({ userId: run.userId, name: tool, input: asObj(resolveTemplates(asObj(input.input), ctx)), idempotencyKey: sideEffectIdempotencyKey });
      if (out?.requiresApproval && out?.actionId) {
        const [act] = await getDb().select().from(actions).where(and(eq(actions.id, String(out.actionId)), eq(actions.userId, run.userId))).limit(1);
        if (!act || act.status === "awaiting_review" || act.status === "executing") return { ok: true, waitingApprovalActionId: String(out.actionId), output: { ...out, approvalActionId: String(out.actionId) } };
        if (act.status !== "succeeded") return { ok: false, output: out, error: act.result || `Action ${act.status}` };
      }
      return { ok: true, output: out };
    }
    return { ok: false, error: "API step missing inputs.tool/name (no fake replay)." };
  }
  if (kind === "script") {
    const command = String(input.command || input.cmd || "").trim();
    if (!command) return { ok: false, error: "Script step missing inputs.command." };
    const timeout = Math.max(1000, Math.min(120000, Number(input.timeoutMs ?? 30000) || 30000));
    const cwdRaw = String(input.cwd || "").trim();
    const cwd = cwdRaw ? path.resolve(process.cwd(), cwdRaw) : process.cwd();
    const root = path.resolve(process.cwd());
    if (!insideRoot(cwd, root)) return { ok: false, error: "Script cwd must be inside workspace." };
    try {
      const { stdout, stderr } = await exec(command, { cwd, timeout, windowsHide: true, maxBuffer: 1024 * 1024 });
      return { ok: true, output: { command, cwd, exitCode: 0, stdout: String(stdout || "").slice(0, 20000), stderr: String(stderr || "").slice(0, 20000) } };
    } catch (err: any) {
      return { ok: false, error: err?.stderr?.toString?.().slice(0, 2000) || err?.message || String(err), output: { command, cwd, exitCode: typeof err?.code === "number" ? err.code : 1, stdout: String(err?.stdout || "").slice(0, 20000), stderr: String(err?.stderr || "").slice(0, 20000) } };
    }
  }
  if (kind === "file") {
    const op = String(input.operation || input.op || input.action || "read").trim().toLowerCase();
    const rawPath = String(input.path || input.filePath || "").trim();
    if (!rawPath) return { ok: false, error: "File step missing inputs.path." };
    const full = path.resolve(process.cwd(), rawPath);
    const root = path.resolve(process.cwd());
    if (!insideRoot(full, root)) return { ok: false, error: "File path must be inside workspace." };
    try {
      if (op === "read") {
        const content = await fs.readFile(full, "utf8");
        return { ok: true, output: { operation: "read", path: rawPath, content: content.slice(0, 50000), bytes: Buffer.byteLength(content, "utf8") } };
      }
      if (op === "write") {
        const content = String(input.content ?? "");
        await fs.mkdir(path.dirname(full), { recursive: true });
        await fs.writeFile(full, content, "utf8");
        return { ok: true, output: { operation: "write", path: rawPath, bytes: Buffer.byteLength(content, "utf8") } };
      }
      if (op === "append") {
        const content = String(input.content ?? "");
        await fs.mkdir(path.dirname(full), { recursive: true });
        await fs.appendFile(full, content, "utf8");
        return { ok: true, output: { operation: "append", path: rawPath, bytesAppended: Buffer.byteLength(content, "utf8") } };
      }
      if (op === "exists") {
        try { await fs.access(full); return { ok: true, output: { operation: "exists", path: rawPath, exists: true } }; }
        catch { return { ok: true, output: { operation: "exists", path: rawPath, exists: false } }; }
      }
      if (op === "mkdir") {
        await fs.mkdir(full, { recursive: true });
        return { ok: true, output: { operation: "mkdir", path: rawPath, created: true } };
      }
      return { ok: false, error: `File operation '${op}' not supported.` };
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) };
    }
  }
  if (kind === "browser") {
    const runInput = asObj((run as any).input);
    const sessionId = String(input.sessionId || input.browserSessionId || runInput.browserSessionId || runInput.sessionId || "").trim();
    const action = String(input.action || "navigate").trim();
    if (!sessionId) return { ok: false, error: "Browser step missing sessionId. Select a browser session or set step input.sessionId (no fake replay)." };
    if (action === "navigate" || action === "open_url") {
      const url = String(input.url || "").trim();
      if (!url) return { ok: false, error: "browser navigate requires inputs.url" };
      const wf = await workerFetch(`/sessions/${encodeURIComponent(sessionId)}/navigate`, { method: "POST", body: JSON.stringify({ url }) });
      if (!wf.ok) return { ok: false, error: (wf.body as any)?.error?.message || `Browser navigate failed (${wf.status})` };
      return { ok: true, output: { action: "navigate", sessionId, result: wf.body } };
    }
    if (action === "screenshot") {
      const wf = await workerFetch(`/sessions/${encodeURIComponent(sessionId)}/screenshot`);
      if (!wf.ok) return { ok: false, error: (wf.body as any)?.error?.message || `Browser screenshot failed (${wf.status})` };
      return { ok: true, output: { action, sessionId, result: { ok: true, note: "Screenshot captured (binary response not stored in run output)." } } };
    }
    if (action === "read") {
      const wf = await workerFetch(`/sessions/${encodeURIComponent(sessionId)}/read`);
      if (!wf.ok) return { ok: false, error: (wf.body as any)?.error?.message || `Browser read failed (${wf.status})` };
      return { ok: true, output: { action, sessionId, result: wf.body } };
    }
    if (["click","type","key","scroll","wait","select","navigate_back","navigate_forward"].includes(action)) {
      const body: any = { type: action };
      for (const k of ["x","y","text","key","deltaY","ms","selector","value","url"]) if ((input as any)[k] !== undefined) body[k] = (input as any)[k];
      if (approved) body.confirmed = true; // this step already passed its approval
      const wf = await workerFetch(`/sessions/${encodeURIComponent(sessionId)}/input`, { method: "POST", body: JSON.stringify(body), headers: { "Idempotency-Key": sideEffectIdempotencyKey } });
      if ((wf.body as any)?.error?.code === "needs_approval") return { ok: false, error: `"${(wf.body as any).error.label}" is a final action: set this step's label to it (or require approval on the step) so the run asks you first.` };
      if (!wf.ok) return { ok: false, error: (wf.body as any)?.error?.message || `Browser ${action} failed (${wf.status})` };
      return { ok: true, output: { action, sessionId, result: wf.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    return { ok: false, error: `Browser action '${action}' not supported in deterministic runner (no fake replay).` };
  }
  if (kind === "desktop") {
    const action = String(input.action || "observe").trim();
    if (action === "observe") {
      const r = await kdeControl("/observe");
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop observe failed (${r.status})` };
      return { ok: true, output: { action, result: r.body } };
    }
    if (action === "open_url") {
      const url = String(input.url || "").trim();
      const cmd = `export DISPLAY=:1; nohup xdg-open ${JSON.stringify(url)} >/tmp/desktop-open.log 2>&1 &`;
      const r = await kdeControl("/bash", { method: "POST", body: JSON.stringify({ command: cmd, timeout: 15, idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop open_url failed (${r.status})` };
      return { ok: true, output: { action, url, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    if (action === "wait") {
      const seconds = Number(input.seconds ?? ((Number(input.ms || 500))/1000));
      const r = await kdeControl("/wait", { method: "POST", body: JSON.stringify({ seconds }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop wait failed (${r.status})` };
      return { ok: true, output: { action, seconds, result: r.body } };
    }
    if (action === "wait_for") {
      const r = await kdeControl("/wait_for", { method: "POST", body: JSON.stringify({ window_name: input.window_name || input.name, window_name_contains: input.window_name_contains || input.contains, process: input.process, timeout: input.timeout ?? 20, interval: input.interval ?? 0.5 }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop wait_for failed (${r.status})` };
      return { ok: true, output: { action, result: r.body } };
    }
    if (action === "click") {
      const r = await kdeControl("/click", { method: "POST", body: JSON.stringify({ x: input.x, y: input.y, button: input.button || "left", idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop click failed (${r.status})` };
      return { ok: true, output: { action, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    if (action === "type" || action === "key") {
      const win = await terminalWindow();
      if (win) return { ok: false, error: TERMINAL_BLOCKED(win).message };
    }
    if (action === "type") {
      const r = await kdeControl("/type", { method: "POST", body: JSON.stringify({ text: input.text || "", idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop type failed (${r.status})` };
      return { ok: true, output: { action, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    if (action === "key") {
      const r = await kdeControl("/key", { method: "POST", body: JSON.stringify({ key: input.key || "", idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop key failed (${r.status})` };
      return { ok: true, output: { action, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    if (action === "scroll") {
      const r = await kdeControl("/scroll", { method: "POST", body: JSON.stringify({ deltaY: input.deltaY || 0, x: input.x, y: input.y, idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop scroll failed (${r.status})` };
      return { ok: true, output: { action, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    if (action === "move") {
      const r = await kdeControl("/move", { method: "POST", body: JSON.stringify({ x: input.x, y: input.y, idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop move failed (${r.status})` };
      return { ok: true, output: { action, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    if (action === "drag") {
      const r = await kdeControl("/drag", { method: "POST", body: JSON.stringify({ from_x: input.from_x, from_y: input.from_y, to_x: input.to_x, to_y: input.to_y, button: input.button || "left", idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop drag failed (${r.status})` };
      return { ok: true, output: { action, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    if (action === "screenshot" || action === "observe_screen") {
      const r = await kdeControl("/screenshot?pointer=1");
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop screenshot failed (${r.status})` };
      return { ok: true, output: { action, result: { ok: true, note: "Screenshot captured (binary response not stored in run output)." } } };
    }
    if (action === "launch") {
      const r = await kdeControl("/launch", { method: "POST", body: JSON.stringify({ command: input.command || "", idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop launch failed (${r.status})` };
      return { ok: true, output: { action, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    if (action === "bash") {
      const r = await kdeControl("/bash", { method: "POST", body: JSON.stringify({ command: input.command || "", timeout: input.timeout ?? 30, idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop bash failed (${r.status})` };
      return { ok: true, output: { action, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    if (action === "window_focus") {
      const r = await kdeControl("/window/focus", { method: "POST", body: JSON.stringify({ id: input.window_id || input.id, name: input.window_name || input.name, idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop window_focus failed (${r.status})` };
      return { ok: true, output: { action, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    if (action === "windows") {
      const r = await kdeControl("/windows");
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop windows failed (${r.status})` };
      return { ok: true, output: { action, result: r.body } };
    }
    if (action === "clipboard_get") {
      const r = await kdeControl("/clipboard");
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop clipboard_get failed (${r.status})` };
      return { ok: true, output: { action, result: r.body } };
    }
    if (action === "clipboard_set") {
      const r = await kdeControl("/clipboard", { method: "POST", body: JSON.stringify({ text: input.text || "", idempotencyKey: sideEffectIdempotencyKey }) });
      if (!r.ok) return { ok: false, error: (r.body as any)?.error?.message || `Desktop clipboard_set failed (${r.status})` };
      return { ok: true, output: { action, result: r.body, idempotencyKey: sideEffectIdempotencyKey } };
    }
    return { ok: false, error: `Desktop action '${action}' not supported in deterministic runner (no fake replay).` };
  }
  return { ok: false, error: `Unknown step kind '${kind}' is not supported by deterministic runner (no fake replay).` };
}

export async function processWorkflowRun(runId: string, workerId: string) {
  const db = getDb();
  let [runRow] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId)).limit(1);
  if (!runRow) return { ok: false, error: "run_not_found" };
  if (["succeeded","failed","cancelled"].includes(runRow.status)) return { ok: true, skipped: true, status: runRow.status };
  const activeLeaseCutoff = new Date(Date.now() - 60_000);
  const prevStatus = runRow.status;
  const [claimedRun] = await db.update(workflowRuns)
    .set({ status: "running", updatedAt: new Date(), error: null } as any)
    .where(and(
      eq(workflowRuns.id, runId),
      or(
        eq(workflowRuns.status, "queued"),
        eq(workflowRuns.status, "waiting_approval"),
        and(eq(workflowRuns.status, "running"), lt(workflowRuns.updatedAt, activeLeaseCutoff))!,
      )!,
    ))
    .returning();
  if (!claimedRun) {
    const [fresh] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId)).limit(1);
    if (!fresh) return { ok: false, error: "run_not_found" };
    return { ok: true, skipped: true, status: fresh.status, reason: "active_or_unclaimable" };
  }
  runRow = { ...claimedRun, status: prevStatus } as any;
  let states = asArr(runRow.stepStates) as StepState[];
  if (runRow.status === "waiting_approval") {
    const waiting = states.find(s => s.status === "waiting_approval" && s.actionId);
    if (waiting?.actionId) {
      const [act] = await db.select().from(actions).where(and(eq(actions.id, waiting.actionId), eq(actions.userId, runRow.userId))).limit(1);
      if (act?.status === "succeeded") {
        const gateOnly = String((waiting as any).kind || "") === "approval";
        const nextStates = mergeStepStates(states, waiting.id, gateOnly
          ? { status: "succeeded", finishedAt: waiting.finishedAt || nowIso(), output: { ...(asObj(waiting.output)), approved: true, approvalActionId: act.id }, actionId: act.id }
          : { status: "pending", error: undefined, output: { ...(asObj(waiting.output)), approved: String(act.kind || "") === "workflow.approval", approvalActionId: act.id, actionId: act.id, actionStatus: act.status }, actionId: act.id });
        await persistRun(runRow.id, runRow.userId, nextStates, { status: "queued", error: null, finishedAt: null, currentStepId: null });
        await appendRunEvent(runRow.id, runRow.userId, "step.approved", { actionId: act.id, recovered: true, gateOnly }, waiting.id);
        await appendRunEvent(runRow.id, runRow.userId, "run.resumed", { actionId: act.id, stepId: waiting.id, recovered: true, gateOnly });
        [runRow] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId)).limit(1);
        states = asArr(runRow?.stepStates) as StepState[];
      } else if (act && ["denied", "cancelled", "expired", "failed"].includes(act.status)) {
        const nextStates = mergeStepStates(states, waiting.id, { status: "failed", finishedAt: waiting.finishedAt || nowIso(), error: `Approval ${act.status}`, actionId: act.id });
        await persistRun(runRow.id, runRow.userId, nextStates, { status: "failed", error: `Approval ${act.status}`, finishedAt: new Date(), currentStepId: waiting.id });
        await appendRunEvent(runRow.id, runRow.userId, "step.denied", { actionId: act.id, reason: `Approval ${act.status}`, recovered: true }, waiting.id);
        await appendRunEvent(runRow.id, runRow.userId, "run.failed", { error: `Approval ${act.status}`, stepId: waiting.id, recovered: true });
        try {
          const parentAgentRunId = String((asObj((runRow as any).input) as any).parentAgentRunId || "");
          if (parentAgentRunId) {
            const { resumeAgentRunAfterWorkflow } = await import("./agent-runtime.js");
            await resumeAgentRunAfterWorkflow({ userId: runRow.userId, agentRunId: parentAgentRunId, workflowRunId: runRow.id });
          }
        } catch {}
        return { ok: false, status: "failed", error: `Approval ${act.status}` };
      } else if (act && act.status === "outcome_unknown") {
        const nextStates = mergeStepStates(states, waiting.id, { status: "failed", finishedAt: waiting.finishedAt || nowIso(), error: act.result || "Action outcome unknown", output: { ...(asObj(waiting.output)), approvalActionId: act.id, actionId: act.id, actionStatus: act.status }, actionId: act.id });
        await persistRun(runRow.id, runRow.userId, nextStates, { status: "failed", error: act.result || "Action outcome unknown", finishedAt: new Date(), currentStepId: waiting.id });
        await appendRunEvent(runRow.id, runRow.userId, "step.failed", { actionId: act.id, reason: "outcome_unknown", recovered: true }, waiting.id);
        await appendRunEvent(runRow.id, runRow.userId, "run.failed", { error: act.result || "Action outcome unknown", stepId: waiting.id, recovered: true });
        try {
          const parentAgentRunId = String((asObj((runRow as any).input) as any).parentAgentRunId || "");
          if (parentAgentRunId) {
            const { resumeAgentRunAfterWorkflow } = await import("./agent-runtime.js");
            await resumeAgentRunAfterWorkflow({ userId: runRow.userId, agentRunId: parentAgentRunId, workflowRunId: runRow.id });
          }
        } catch {}
        return { ok: false, status: "failed", error: act.result || "Action outcome unknown" };
      } else if (act && act.status === "executing" && act.kind === "email.send") {
        // Crash recovery: stale executing email.send with no receipt and an attempt marker => outcome_unknown (no resend).
        const ageMs = Date.now() - new Date((act as any).updatedAt || (act as any).createdAt || Date.now()).getTime();
        const { getEmailSendAttemptStarted, getEmailSendReceipt, EMAIL_SEND_EXECUTION_LEASE_MS } = await import("../lib/executors.js");
        const receipt = await getEmailSendReceipt(act.id);
        if (receipt?.providerMessageId) {
          await getDb().update(actions).set({ status: "succeeded", updatedAt: new Date(), result: `Email accepted by provider (delivery not confirmed). Provider message ID: ${String((receipt as any).providerMessageId)}.`, error: null } as any).where(and(eq(actions.id, act.id), eq(actions.status, "executing")));
          const [freshAct] = await db.select().from(actions).where(eq(actions.id, act.id)).limit(1);
          if (freshAct?.status === "succeeded") {
            const nextStates = mergeStepStates(states, waiting.id, { status: "pending", error: undefined, output: { ...(asObj(waiting.output)), approvalActionId: act.id, actionId: act.id, actionStatus: "succeeded" }, actionId: act.id });
            await persistRun(runRow.id, runRow.userId, nextStates, { status: "queued", error: null, finishedAt: null, currentStepId: null });
            await appendRunEvent(runRow.id, runRow.userId, "run.resumed", { actionId: act.id, stepId: waiting.id, recovered: true, reason: "receipt_found_for_stale_executing_email_send" });
            [runRow] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId)).limit(1);
            states = asArr(runRow?.stepStates) as StepState[];
            // continue loop by falling through to main loop
          } else {
            return { ok: true, skipped: true, status: "waiting_approval" };
          }
        } else {
          const started = await getEmailSendAttemptStarted(act.id);
          const leaseExpired = ageMs > (EMAIL_SEND_EXECUTION_LEASE_MS || 120_000);
          if (leaseExpired) {
            const msg = started
              ? "Previous email send attempt was interrupted or ambiguous before a provider receipt was persisted. No automatic resend was attempted. Delivery not confirmed; reconciliation required."
              : "Previous email send execution was interrupted before provider attempt evidence was recorded. No automatic resend was attempted. Delivery not confirmed; reconciliation required.";
            // Atomic: only reconcile if still executing and lease is still expired in DB.
            const staleBefore = new Date(Date.now() - (EMAIL_SEND_EXECUTION_LEASE_MS || 120_000));
            const [reconciled] = await getDb().update(actions).set({ status: "outcome_unknown", updatedAt: new Date(), result: msg, error: null } as any)
              .where(and(eq(actions.id, act.id), eq(actions.status, "executing"), lt((actions as any).updatedAt, staleBefore)))
              .returning();
            if (reconciled) {
              const nextStates = mergeStepStates(states, waiting.id, { status: "failed", finishedAt: waiting.finishedAt || nowIso(), error: msg, output: { ...(asObj(waiting.output)), approvalActionId: act.id, actionId: act.id, actionStatus: "outcome_unknown" }, actionId: act.id });
              await persistRun(runRow.id, runRow.userId, nextStates, { status: "failed", error: msg, finishedAt: new Date(), currentStepId: waiting.id });
              await appendRunEvent(runRow.id, runRow.userId, "step.failed", { actionId: act.id, reason: started ? "stale_executing_attempt_without_receipt" : "stale_executing_without_attempt_marker", recovered: true }, waiting.id);
              await appendRunEvent(runRow.id, runRow.userId, "run.failed", { error: msg, stepId: waiting.id, recovered: true });
              return { ok: false, status: "failed", error: msg };
            }
          }
          // Active owner lease fresh or CAS lost: do not interfere.
          await patchRun(runRow.id, { status: "waiting_approval", currentStepId: waiting.id, error: null } as any);
          return { ok: true, skipped: true, status: "waiting_approval" };
        }
      }
    } else {
      return { ok: true, skipped: true, status: "waiting_approval" };
    }
  }
  const run = runRow!;
  const steps = await loadVersionSteps(run.userId, run.playbookId, run.playbookVersion);
  if (!states.length) states = steps.map((s:any)=>({id:s.id,kind:s.kind,title:s.title,status:"pending" as const,attempt:0, input:s.inputs ?? {}, tool:s.inputs?.tool ?? s.inputs?.name ?? null, action:s.inputs?.action ?? null, idempotencyKey:`wfr:${run.id}:${s.id}`}));
  const now = new Date();
  if ((run.status === "queued" || (run.status as string) === "running") && !run.startedAt) {
    await persistRun(run.id, run.userId, states, { status: "running", startedAt: run.startedAt ?? now, error: null });
    await appendRunEvent(run.id, run.userId, "run.started", { workerId });
  } else if (run.status === "queued") {
    await persistRun(run.id, run.userId, states, { status: "running", startedAt: run.startedAt ?? now, error: null });
    await appendRunEvent(run.id, run.userId, "run.resumed", { workerId, reason: "queued_resume" });
  }
  for (const step of steps) {
    const st = states.find((s)=>s.id===step.id);
    if (!st || ["succeeded","skipped"].includes(st.status)) continue;
    if (st.status === "waiting_approval") return { ok: true, status: "waiting_approval" };
    // Crash/restart safety: a "running" step means a previous attempt was interrupted.
    // Reuse the same step idempotency key so side effects are deduped by downstream handlers.
    const resumedAfterCrash = st.status === "running";
    const attempt = (st.attempt || 0) + (resumedAfterCrash ? 0 : 1);
    const inputSnapshot = Object.keys(asObj(st.input)).length ? asObj(st.input) : asObj((step as any).inputs);
    const stepIdempotencyKey = String((st as any).idempotencyKey || `wfr:${run.id}:${step.id}`);
    states = mergeStepStates(states, step.id, { status: "running", attempt: attempt || 1, startedAt: st.startedAt || nowIso(), error: undefined, input: inputSnapshot, tool: inputSnapshot.tool ? String(inputSnapshot.tool) : inputSnapshot.name ? String(inputSnapshot.name) : null, action: inputSnapshot.action ? String(inputSnapshot.action) : null, idempotencyKey: stepIdempotencyKey });
    await persistRun(run.id, run.userId, states, { status: "running", currentStepId: step.id });
    await appendRunEvent(run.id, run.userId, resumedAfterCrash ? "step.resumed_after_restart" : "step.started", { attempt: attempt || 1, kind: step.kind, title: step.title, input: inputSnapshot, tool: inputSnapshot.tool ?? inputSnapshot.name ?? null, action: inputSnapshot.action ?? null, idempotencyKey: stepIdempotencyKey }, step.id);
    try {
      const out = await executeStep({ ...run, stepStates: states } as any, step, states);
      if (out.waitingApprovalActionId) {
        states = mergeStepStates(states, step.id, { status: "waiting_approval", actionId: out.waitingApprovalActionId, output: out.output, input: inputSnapshot, tool: inputSnapshot.tool ? String(inputSnapshot.tool) : inputSnapshot.name ? String(inputSnapshot.name) : null, action: inputSnapshot.action ? String(inputSnapshot.action) : null, idempotencyKey: stepIdempotencyKey });
        await persistRun(run.id, run.userId, states, { status: "waiting_approval", currentStepId: step.id });
        await appendRunEvent(run.id, run.userId, "step.waiting_approval", { actionId: out.waitingApprovalActionId, output: out.output ?? null, idempotencyKey: stepIdempotencyKey }, step.id);
        await appendRunEvent(run.id, run.userId, "run.waiting_approval", { actionId: out.waitingApprovalActionId, stepId: step.id });
        return { ok: true, status: "waiting_approval", actionId: out.waitingApprovalActionId };
      }
      if (!out.ok) throw Object.assign(new Error(out.error || "Step failed"), { retryable: step.errorPolicy === "retry" });
      states = mergeStepStates(states, step.id, { status: "succeeded", finishedAt: nowIso(), output: out.output ?? null, error: undefined, input: inputSnapshot, tool: inputSnapshot.tool ? String(inputSnapshot.tool) : inputSnapshot.name ? String(inputSnapshot.name) : null, action: inputSnapshot.action ? String(inputSnapshot.action) : null, idempotencyKey: stepIdempotencyKey });
      await persistRun(run.id, run.userId, states, { status: "running", currentStepId: step.id });
      await appendRunEvent(run.id, run.userId, "step.succeeded", { output: out.output ?? null, idempotencyKey: stepIdempotencyKey }, step.id);
    } catch (err:any) {
      const msg = err?.message || String(err);
      const canRetry = step.errorPolicy === "retry" && attempt < 3;
      const failedAt = nowIso();
      states = mergeStepStates(states, step.id, { status: canRetry ? "pending" : "failed", finishedAt: canRetry ? undefined : failedAt, error: msg, input: inputSnapshot, tool: inputSnapshot.tool ? String(inputSnapshot.tool) : inputSnapshot.name ? String(inputSnapshot.name) : null, action: inputSnapshot.action ? String(inputSnapshot.action) : null, idempotencyKey: stepIdempotencyKey });
      if (canRetry) {
        await persistRun(run.id, run.userId, states, { status: "queued", currentStepId: step.id, error: msg });
        await appendRunEvent(run.id, run.userId, "step.retry_scheduled", { attempt, error: msg, idempotencyKey: stepIdempotencyKey }, step.id);
        await enqueueJob({ userId: run.userId, kind: "workflow.run", payload: { runId: run.id }, idempotencyKey: `workflow-run:${run.id}:retry:${step.id}:${attempt+1}`, maxAttempts: 8, runAfter: new Date(Date.now() + attempt * 1000) });
        return { ok: false, retry: true, error: msg, stepId: step.id };
      }
      await persistRun(run.id, run.userId, states, { status: "failed", currentStepId: step.id, error: msg, finishedAt: new Date() });
      await appendRunEvent(run.id, run.userId, "step.failed", { error: msg, idempotencyKey: stepIdempotencyKey }, step.id);
      await appendRunEvent(run.id, run.userId, "run.failed", { error: msg, stepId: step.id });
      // Harness 2 loop: a failed step queues a practice-mode improvement (draft version awaiting human publish).
      await enqueueJob({ userId: run.userId, kind: "harness2.playbook", payload: { runId: run.id }, idempotencyKey: `harness2:wfr:${run.id}`, maxAttempts: 2 }).catch(() => null);
      try {
        const parentAgentRunId = String((asObj((run as any).input) as any).parentAgentRunId || "");
        if (parentAgentRunId) {
          const { resumeAgentRunAfterWorkflow } = await import("./agent-runtime.js");
          await resumeAgentRunAfterWorkflow({ userId: run.userId, agentRunId: parentAgentRunId, workflowRunId: run.id });
        }
      } catch {}
      return { ok: false, status: "failed", error: msg };
    }
  }
  await persistRun(run.id, run.userId, states, { status: "succeeded", currentStepId: null, result: { ok: true, completedSteps: states.filter(s=>s.status==="succeeded").length }, finishedAt: new Date(), error: null });
  await appendRunEvent(run.id, run.userId, "run.succeeded", { completedSteps: states.filter(s=>s.status==="succeeded").length });
  try { await maybeAutoSaveRunAsDraftPlaybook({ ...run, status: "succeeded", stepStates: states } as any); } catch {}
  try {
    const parentAgentRunId = String((asObj((run as any).input) as any).parentAgentRunId || "");
    if (parentAgentRunId) {
      const { resumeAgentRunAfterWorkflow } = await import("./agent-runtime.js");
      await resumeAgentRunAfterWorkflow({ userId: run.userId, agentRunId: parentAgentRunId, workflowRunId: run.id });
    }
  } catch {}
  return { ok: true, status: "succeeded" };
}

export async function resumeWorkflowRunAfterApproval(args: { userId: string; runId: string; stepId: string; approved: boolean; actionId: string; reason?: string }) {
  const [run] = await getDb().select().from(workflowRuns).where(and(eq(workflowRuns.id, args.runId), eq(workflowRuns.userId, args.userId))).limit(1);
  if (!run) return null;
  if (["succeeded","failed","cancelled"].includes(run.status)) return run;
  const states = asArr(run.stepStates) as StepState[];
  const st = states.find((s) => s.id === args.stepId);
  if (!st) return run;
  if (st.status === "succeeded" || st.status === "failed") return run;
  const [actionRow] = await getDb().select().from(actions).where(and(eq(actions.id, args.actionId), eq(actions.userId, args.userId))).limit(1);
  const actionKind = String((actionRow as any)?.kind || "");
  if (args.approved) {
    // Approval-gate steps complete on approval. Gated steps (script/file/side effects) must be re-evaluated by the runner
    // so the step records real execution evidence/outcome and never assumes delivery.
    const isGateOnly = String((st as any).kind || "") === "approval";
    const nextStates = mergeStepStates(states, args.stepId, isGateOnly
      ? { status: "succeeded", finishedAt: nowIso(), actionId: args.actionId, output: { ...(asObj(st.output)), approved: true, approvalActionId: args.actionId } }
      : { status: "pending", actionId: args.actionId, error: undefined, output: { ...(asObj(st.output)), approved: actionKind === "workflow.approval", approvalActionId: args.actionId, actionStatus: actionRow?.status || "succeeded" } });
    await persistRun(run.id, run.userId, nextStates, { status: "queued", error: null, finishedAt: null, currentStepId: null });
    await appendRunEvent(run.id, run.userId, "step.approved", { actionId: args.actionId, actionKind: actionKind || null, gateOnly: isGateOnly }, args.stepId);
    await appendRunEvent(run.id, run.userId, "run.resumed", { actionId: args.actionId, stepId: args.stepId, gateOnly: isGateOnly });
    await enqueueJob({ userId: run.userId, kind: "workflow.run", payload: { runId: run.id }, idempotencyKey: `workflow-run:${run.id}:resume:${args.stepId}:${args.actionId}`, maxAttempts: 8 });
  } else {
    const nextStates = mergeStepStates(states, args.stepId, { status: "failed", finishedAt: nowIso(), actionId: args.actionId, error: args.reason || "Approval denied" });
    await persistRun(run.id, run.userId, nextStates, { status: "failed", error: args.reason || "Approval denied", finishedAt: new Date(), currentStepId: args.stepId });
    await appendRunEvent(run.id, run.userId, "step.denied", { actionId: args.actionId, reason: args.reason || "Approval denied", actionKind: actionKind || null }, args.stepId);
    await appendRunEvent(run.id, run.userId, "run.failed", { error: args.reason || "Approval denied", stepId: args.stepId });
  }
  const [updated] = await getDb().select().from(workflowRuns).where(eq(workflowRuns.id, run.id)).limit(1);
  return updated || run;
}




