import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { agentRunCycles, agentRunEvents, agentRuns, workflowRuns, playbooks, playbookVersions } from "../db/schema.js";
import { newId } from "./ids.js";
import { enqueueJob } from "./jobs.js";
import { executeAgentTool, listAgentToolManifests } from "../routes/agent-tools.js";
import { aiConfig } from "../config/env.js";
import { startWorkflowRun } from "./workflow-runs.js";

type RunStatus = "queued"|"planning"|"running"|"waiting_approval"|"waiting_input"|"waiting_workflow"|"blocked"|"retrying"|"completed"|"failed"|"cancelled";

const SAFE_TOOLS = new Set(["list_tasks","list_goals","search_email","read_email","list_mail","list_drafts","get_draft","search_document_evidence","open_screen","remember","skills_list","skill_view"]);
const HYBRID_TOOLS = new Set(["invoke_playbook","get_workflow_run"]);

function now() { return new Date(); }
function terminal(status: string) { return ["completed","failed","cancelled","blocked"].includes(status); }
function asObj(v: unknown): Record<string, unknown> { return (v && typeof v === "object" && !Array.isArray(v)) ? v as Record<string, unknown> : {}; }

async function nextSeq(runId: string) {
  const [row] = await getDb().select({ max: sql<number>`coalesce(max(${agentRunEvents.seq}), 0)` }).from(agentRunEvents).where(eq(agentRunEvents.runId, runId));
  return Number(row?.max || 0) + 1;
}

export async function addAgentRunEvent(runId: string, userId: string, event: string, data: Record<string, unknown>, cycleNo?: number | null) {
  const seq = await nextSeq(runId);
  await getDb().insert(agentRunEvents).values({ id: newId("are"), runId, userId, seq, cycleNo: cycleNo ?? null, event, data, createdAt: now() } as any);
  return seq;
}

export async function getOwnedAgentRun(userId: string, runId: string) {
  const [row] = await getDb().select().from(agentRuns).where(and(eq(agentRuns.id, runId), eq(agentRuns.userId, userId))).limit(1);
  return row ?? null;
}

export async function listOwnedAgentRuns(userId: string, limit = 50) {
  const rows = await getDb().select().from(agentRuns).where(eq(agentRuns.userId, userId)).orderBy(desc(agentRuns.createdAt)).limit(limit);
  return rows.map(redactRunRow);
}

const SENSITIVE_KEYS = /(^|_)(password|token|secret|api[-_]?key|authorization|cookie|session|credential|private[-_]?key)$/i;
function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[truncated]";
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redactSensitive(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 100)) {
      if (SENSITIVE_KEYS.test(k)) out[k] = "[redacted]";
      else if (typeof v === "string" && v.length > 2000) out[k] = v.slice(0, 2000) + `…[truncated ${v.length}]`;
      else out[k] = redactSensitive(v, depth + 1);
    }
    return out;
  }
  if (typeof value === "string" && value.length > 4000) return value.slice(0, 4000) + `…[truncated ${value.length}]`;
  return value;
}

function redactRunRow(run: any) {
  if (!run) return run;
  const meta = asObj(run.metadata ?? {});
  return {
    ...run,
    result: redactSensitive(run.result),
    metadata: redactSensitive(meta),
    lastError: typeof run.lastError === 'string' && run.lastError.length > 2000 ? run.lastError.slice(0,2000)+'…' : run.lastError,
    linkedWorkflowRunId: typeof meta.waitingWorkflowRunId === 'string' ? meta.waitingWorkflowRunId : (typeof meta.lastWorkflowRunId === 'string' ? meta.lastWorkflowRunId : null),
    source: typeof meta.source === 'string' ? meta.source : (run.source || 'manual'),
  };
}
function redactCycleRow(c: any) {
  return { ...c, toolInput: redactSensitive(c.toolInput), observation: redactSensitive(c.observation), error: typeof c.error === 'string' && c.error.length > 2000 ? c.error.slice(0,2000)+'…' : c.error };
}
function redactEventRow(e: any) {
  return { ...e, data: redactSensitive(e.data ?? {}) };
}

export async function getOwnedAgentRunDetail(userId: string, runId: string) {
  const run = await getOwnedAgentRun(userId, runId);
  if (!run) return null;
  const cycles = await getDb().select().from(agentRunCycles).where(and(eq(agentRunCycles.runId, runId), eq(agentRunCycles.userId, userId))).orderBy(asc(agentRunCycles.cycleNo));
  const events = await getDb().select().from(agentRunEvents).where(and(eq(agentRunEvents.runId, runId), eq(agentRunEvents.userId, userId))).orderBy(asc(agentRunEvents.seq)).limit(500);
  return { run: redactRunRow(run), cycles: cycles.map(redactCycleRow), events: events.map(redactEventRow) };
}

export async function startAgentRun(args: { userId: string; objective: string; threadId?: string | null; maxCycles?: number; maxToolCalls?: number; mode?: "autonomous"|"hybrid"; source?: string; metadata?: Record<string, unknown> }) {
  const id = newId("arun");
  const createdAt = now();
  const row = {
    id, userId: args.userId, threadId: args.threadId ?? null, objective: args.objective.trim(), status: "queued" as RunStatus,
    mode: args.mode === "hybrid" ? "hybrid" : "autonomous", source: String(args.source || "manual").slice(0,32), currentCycle: 0,
    maxCycles: Math.max(1, Math.min(20, args.maxCycles ?? 8)),
    maxToolCalls: Math.max(1, Math.min(50, args.maxToolCalls ?? 16)),
    maxDurationMs: 120000, toolCalls: 0, lastError: null, result: null, metadata: args.metadata ?? {}, startedAt: null, finishedAt: null, createdAt, updatedAt: createdAt,
  };
  await getDb().insert(agentRuns).values(row as any);
  await addAgentRunEvent(id, args.userId, "run.queued", { objective: row.objective, maxCycles: row.maxCycles, maxToolCalls: row.maxToolCalls, mode: row.mode }, 0);
  await enqueueJob({ userId: args.userId, kind: "agent.run", payload: { runId: id }, idempotencyKey: `agent_run:${id}:start`, maxAttempts: 3 });
  return row;
}

export async function cancelAgentRun(userId: string, runId: string) {
  const existing = await getOwnedAgentRun(userId, runId);
  const [row] = await getDb().update(agentRuns)
    .set({ status: "cancelled", finishedAt: now(), updatedAt: now(), lastError: "cancelled_by_user" } as any)
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.userId, userId), sql`${agentRuns.status} not in ('completed','failed','cancelled')`))
    .returning();
  if (row) {
    await addAgentRunEvent(runId, userId, "run.cancelled", { by: "user" }, row.currentCycle);
    const wfRunId = String((row.metadata as any)?.waitingWorkflowRunId || (existing?.metadata as any)?.waitingWorkflowRunId || "");
    if (wfRunId) {
      try {
        const [wf] = await getDb().update(workflowRuns).set({ status: "cancelled", error: "Cancelled by parent agent run", finishedAt: now(), updatedAt: now() } as any)
          .where(and(eq(workflowRuns.id, wfRunId), eq(workflowRuns.userId, userId), sql`${workflowRuns.status} not in ('succeeded','failed','cancelled')`)).returning();
        if (wf) {
          const { appendRunEvent } = await import("./workflow-runs.js");
          await appendRunEvent(wfRunId, userId, "run.cancelled", { by: "agent_run_cancel", agentRunId: runId });
          await addAgentRunEvent(runId, userId, "workflow.cancelled", { workflowRunId: wfRunId }, row.currentCycle);
        }
      } catch { /* best-effort child propagation */ }
    }
  }
  return row ?? await getOwnedAgentRun(userId, runId);
}

function pickSafeTool(objective: string, mode: string, meta?: Record<string, unknown>) {
  const q = objective.toLowerCase();
  const lastWf = String(meta?.lastWorkflowRunId || '');
  const waitingWf = String(meta?.waitingWorkflowRunId || '');
  if (mode === 'hybrid' && lastWf && !waitingWf) return { name: 'get_workflow_run', input: { workflowRunId: lastWf } };
  if (mode === "hybrid" && /\b(playbook|workflow|deterministic|run playbook)\b/i.test(objective)) {
    const m = objective.match(/\b(pb_[a-z0-9]+)\b/i);
    if (m) return { name: "invoke_playbook", input: { playbookId: m[1] } };
  }
  if (q.includes("goal")) return { name: "list_goals", input: {} };
  if (q.includes("task")) return { name: "list_tasks", input: {} };
  if (q.includes("skill")) return { name: "skills_list", input: {} };
  if (q.includes("email") || q.includes("mail") || q.includes("inbox")) return { name: "search_email", input: { q: objective.split(/\s+/).slice(0, 4).join(" ") || "inbox", limit: 5 } };
  return { name: "list_tasks", input: { limit: 10 } };
}

function allowedToolNamesForMode(mode: string) {
  const allowed = new Set(SAFE_TOOLS);
  if (mode === "hybrid") for (const t of HYBRID_TOOLS) allowed.add(t);
  return allowed;
}

async function llmPickTool(objective: string, cycle: number, mode: string, meta?: Record<string, unknown>) {
  const allowedNames = allowedToolNamesForMode(mode);
  const allowed: Array<{name:string;description:string;inputSchema:any}> = listAgentToolManifests().filter((t) => allowedNames.has(t.name)).map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
  // Add hybrid-only virtual tools not in manifest list.
  if (mode === "hybrid") {
    if (!allowed.some(t=>t.name==="invoke_playbook")) allowed.push({ name:"invoke_playbook", description:"Invoke an existing deterministic playbook by playbookId (hybrid mode only). Returns workflow run state; agent resumes when run reaches terminal/waiting state.", inputSchema:{ type:"object", properties:{ playbookId:{type:"string"}, version:{type:"number"}, input:{type:"object"} }, required:["playbookId"] } } as any);
    if (!allowed.some(t=>t.name==="get_workflow_run")) allowed.push({ name:"get_workflow_run", description:"Fetch workflow run status/result by workflowRunId (hybrid mode only).", inputSchema:{ type:"object", properties:{ workflowRunId:{type:"string"} }, required:["workflowRunId"] } } as any);
  }
  const lastWorkflowRunId = String(meta?.lastWorkflowRunId || '');
  const lastWorkflowStatus = String(meta?.lastWorkflowStatus || '');
  if (mode === 'hybrid' && lastWorkflowRunId && !meta?.waitingWorkflowRunId) {
    // After workflow terminal state, fetch result once then complete.
    if (cycle > 1 || lastWorkflowStatus) return { name: 'get_workflow_run', input: { workflowRunId: lastWorkflowRunId }, reason: 'workflow_followup' };
  }
  if (!aiConfig.apiKey) return { ...pickSafeTool(objective, mode, meta), reason: "no_llm_fallback" };
  try {
    const OpenAI = (await import("openai")).default;
    const client = new OpenAI({ apiKey: aiConfig.apiKey, ...(aiConfig.baseURL ? { baseURL: aiConfig.baseURL } : {}) });
    const resp = await client.chat.completions.create({
      model: aiConfig.model,
      temperature: 0,
      messages: [
        { role: "system", content: "Select the next safe tool for an autonomous agent. Return strict JSON: {\"tool\":string,\"input\":object,\"done\":boolean,\"summary\":string}. Choose only from allowed tools. In hybrid mode you may invoke an approved deterministic playbook via invoke_playbook. Never choose side-effectful tools outside policy. Prefer done=true when objective is satisfied." },
        { role: "user", content: JSON.stringify({ objective, cycle, mode, allowed }) },
      ] as any,
      response_format: { type: "json_object" } as any,
    } as any);
    const raw = resp.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(raw);
    const name = String(parsed.tool || "");
    if (parsed.done === true) return { done: true, summary: String(parsed.summary || "completed"), name: "", input: {} };
    if (!allowedNames.has(name)) return { ...pickSafeTool(objective, mode), reason: "invalid_tool_fallback" };
    return { name, input: (parsed.input && typeof parsed.input === "object") ? parsed.input : {}, reason: "llm" };
  } catch {
    return { ...pickSafeTool(objective, mode, meta), reason: "llm_error_fallback" };
  }
}

export async function resumeAgentRunAfterWorkflow(args: { userId: string; agentRunId: string; workflowRunId: string }) {
  const [run] = await getDb().select().from(agentRuns).where(and(eq(agentRuns.id, args.agentRunId), eq(agentRuns.userId, args.userId))).limit(1);
  if (!run) return null;
  if (terminal(run.status)) return run;
  const meta = (run.metadata && typeof run.metadata === 'object') ? { ...(run.metadata as any) } : {};
  if (String(meta.waitingWorkflowRunId || '') !== args.workflowRunId) return run;
  const [wf] = await getDb().select().from(workflowRuns).where(and(eq(workflowRuns.id, args.workflowRunId), eq(workflowRuns.userId, args.userId))).limit(1);
  if (!wf) return run;
  const nextMeta = { ...meta, waitingWorkflowRunId: null, lastWorkflowRunId: wf.id, lastWorkflowStatus: wf.status, lastWorkflowResult: wf.result ?? null, lastWorkflowError: wf.error ?? null };
  const [updated] = await getDb().update(agentRuns).set({ status: 'queued', updatedAt: now(), metadata: nextMeta as any, lastError: null } as any)
    .where(and(eq(agentRuns.id, run.id), eq(agentRuns.userId, args.userId), eq(agentRuns.status, 'waiting_workflow'))).returning();
  if (updated) {
    await addAgentRunEvent(run.id, args.userId, 'run.resumed_from_workflow', { workflowRunId: wf.id, workflowStatus: wf.status, workflowError: wf.error ?? null }, run.currentCycle);
    await enqueueJob({ userId: args.userId, kind: 'agent.run', payload: { runId: run.id }, idempotencyKey: `agent_run:${run.id}:resume:wf:${wf.id}:${wf.status}:${wf.updatedAt?.toISOString?.() || Date.now()}`, maxAttempts: 3 });
  }
  return updated || run;
}


export async function deleteAgentRun(userId: string, runId: string) {
  const existing = await getOwnedAgentRun(userId, runId);
  if (!existing) return null;
  if (!["completed","failed","cancelled","blocked"].includes(String((existing as any).status))) {
    await cancelAgentRun(userId, runId).catch(() => null);
  }
  await getDb().delete(agentRuns).where(and(eq(agentRuns.id, runId), eq(agentRuns.userId, userId)));
  return existing;
}
export async function processAgentRun(runId: string, workerId: string) {
  const db = getDb();
  const staleBefore = new Date(Date.now() - 60_000);
  const [claimed] = await db.update(agentRuns)
    .set({ status: "running", startedAt: sql`coalesce(${agentRuns.startedAt}, now())`, updatedAt: now(), lastError: null } as any)
    .where(and(
      eq(agentRuns.id, runId),
      sql`${agentRuns.status} not in ('completed','failed','cancelled','blocked','waiting_approval','waiting_input','waiting_workflow')`,
      sql`(${agentRuns.status} in ('queued','planning','retrying') or (${agentRuns.status} = 'running' and ${agentRuns.updatedAt} < ${staleBefore}))`
    ))
    .returning();
  if (!claimed) return await db.select().from(agentRuns).where(eq(agentRuns.id, runId)).limit(1).then(r=>r[0]||null);
  const run = claimed;
  const [latest] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId)).limit(1);
  if (latest && terminal(latest.status)) return latest;
  if (latest?.status === 'waiting_workflow') return latest;
  const cycleNo = (run.currentCycle ?? 0) + 1;
  if (cycleNo > (run.maxCycles ?? 8)) {
    await db.update(agentRuns).set({ status: "blocked", lastError: "max_cycles_exceeded", finishedAt: now(), updatedAt: now() } as any).where(eq(agentRuns.id, runId));
    await addAgentRunEvent(runId, run.userId, "run.blocked", { reason: "max_cycles_exceeded" }, cycleNo - 1);
    return await getOwnedAgentRun(run.userId, runId);
  }
  if ((run.toolCalls ?? 0) >= (run.maxToolCalls ?? 16)) {
    await db.update(agentRuns).set({ status: "blocked", lastError: "max_tool_calls_exceeded", finishedAt: now(), updatedAt: now() } as any).where(eq(agentRuns.id, runId));
    await addAgentRunEvent(runId, run.userId, "run.blocked", { reason: "max_tool_calls_exceeded" }, cycleNo - 1);
    return await getOwnedAgentRun(run.userId, runId);
  }

  const startedMs = run.startedAt ? new Date(run.startedAt).getTime() : Date.now();
  if (Date.now() - startedMs > (run.maxDurationMs ?? 120000)) {
    await db.update(agentRuns).set({ status: "blocked", lastError: "max_duration_exceeded", finishedAt: now(), updatedAt: now() } as any).where(eq(agentRuns.id, runId));
    await addAgentRunEvent(runId, run.userId, "run.blocked", { reason: "max_duration_exceeded" }, cycleNo - 1);
    return await getOwnedAgentRun(run.userId, runId);
  }

  await addAgentRunEvent(runId, run.userId, "cycle.started", { cycleNo, workerId }, cycleNo);
  const decision: any = await llmPickTool(run.objective, cycleNo, String(run.mode || 'autonomous'), asObj((run as any).metadata));
  if (decision.done) {
    await db.update(agentRuns).set({ status: "completed", currentCycle: cycleNo, result: { summary: decision.summary || "completed" }, finishedAt: now(), updatedAt: now() } as any).where(eq(agentRuns.id, runId));
    await addAgentRunEvent(runId, run.userId, "run.completed", { summary: decision.summary || "completed" }, cycleNo);
    return await getOwnedAgentRun(run.userId, runId);
  }

  const tool: string = String(decision.name);
  const input = (decision.input && typeof decision.input === "object") ? decision.input : {};
  const idempotencyKey = `ar:${runId}:${cycleNo}:1`;
  const [cycle] = await db.insert(agentRunCycles).values({
    id: newId("arc"), runId, userId: run.userId, cycleNo, status: "running", selectedTool: tool, toolInput: input, toolRunId: null,
    observation: null, error: null, idempotencyKey, startedAt: now(), finishedAt: null, createdAt: now(), updatedAt: now(),
  } as any).onConflictDoNothing().returning();
  const existingCycle = cycle || (await db.select().from(agentRunCycles).where(and(eq(agentRunCycles.runId, runId), eq(agentRunCycles.cycleNo, cycleNo))).limit(1))[0];
  let advancedThisCall = false;
  if (existingCycle?.status === "completed") {
    // already completed cycle (duplicate delivery/restart) - do not re-execute or re-enqueue
    const [fresh0] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId)).limit(1);
    if (!fresh0 || terminal(fresh0.status)) return fresh0 || null;
    if ((fresh0.currentCycle ?? 0) > cycleNo) return fresh0;
    // fall through to completion/next-step decision using persisted state
  } else {
    try {
      let result: any;
      if (tool === 'invoke_playbook') {
        if (String(run.mode) !== 'hybrid') throw new Error('invoke_playbook is only allowed for hybrid runs');
        const playbookId = String((input as any).playbookId || '').trim();
        if (!playbookId) throw new Error('invoke_playbook requires playbookId');
        { // Governance: the agent may only start a human-published playbook version.
          const [pb] = await db.select().from(playbooks).where(and(eq(playbooks.id, playbookId), eq(playbooks.userId, run.userId))).limit(1);
          const ver = typeof (input as any).version === 'number' ? (input as any).version : pb?.latestVersion;
          const [pv] = pb && ver ? await db.select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, run.userId), eq(playbookVersions.version, ver))).limit(1) : [];
          if (!pv || pv.status !== 'published') throw new Error('invoke_playbook requires a published playbook version (drafts need human publish first)');
        }
        const out = await startWorkflowRun({ userId: run.userId, playbookId, version: typeof (input as any).version === 'number' ? (input as any).version : undefined, input: { ...(asObj((input as any).input)), executionMode: 'hybrid', parentAgentRunId: runId, objective: run.objective }, idempotencyKey: `agent_run:${runId}:wf:${playbookId}:${cycleNo}` });
        result = { ok: true, tool, status: 'workflow_started', workflowRunId: out.run.id, workflowStatus: out.run.status, playbookId, version: out.run.playbookVersion, created: out.created, waiting: !['succeeded','failed','cancelled'].includes(String(out.run.status)) };
      } else if (tool === 'get_workflow_run') {
        const workflowRunId = String((input as any).workflowRunId || (run.metadata as any)?.lastWorkflowRunId || '').trim();
        if (!workflowRunId) throw new Error('get_workflow_run requires workflowRunId');
        const [wf] = await db.select().from(workflowRuns).where(and(eq(workflowRuns.id, workflowRunId), eq(workflowRuns.userId, run.userId))).limit(1);
        if (!wf) throw new Error('workflow run not found');
        result = { ok: true, tool, status: wf.status, workflowRunId: wf.id, workflowStatus: wf.status, playbookId: wf.playbookId, playbookVersion: wf.playbookVersion, result: wf.result ?? null, error: wf.error ?? null, currentStepId: wf.currentStepId ?? null };
      } else {
        result = await executeAgentTool({ userId: run.userId, name: tool, input, idempotencyKey });
      }
      await db.update(agentRunCycles).set({ status: "completed", toolRunId: (result as any).runId || null, observation: result as any, finishedAt: now(), updatedAt: now() } as any).where(eq(agentRunCycles.id, existingCycle.id));
      const metaPatch: any = { ...(run.metadata as any || {}) };
      if ((result as any)?.workflowRunId) {
        metaPatch.lastWorkflowRunId = (result as any).workflowRunId;
        metaPatch.lastWorkflowStatus = (result as any).workflowStatus || (result as any).status || null;
      }
      if (tool === 'invoke_playbook' && (result as any)?.workflowRunId && (result as any)?.waiting) {
        metaPatch.waitingWorkflowRunId = (result as any).workflowRunId;
        await db.update(agentRuns).set({ currentCycle: cycleNo, toolCalls: (run.toolCalls ?? 0) + 1, updatedAt: now(), lastError: null, status: 'waiting_workflow', metadata: metaPatch } as any).where(eq(agentRuns.id, runId));
        await addAgentRunEvent(runId, run.userId, "cycle.completed", { cycleNo, tool, workflowRunId: (result as any).workflowRunId, workflowStatus: (result as any).workflowStatus }, cycleNo);
        await addAgentRunEvent(runId, run.userId, "run.waiting_workflow", { workflowRunId: (result as any).workflowRunId, workflowStatus: (result as any).workflowStatus }, cycleNo);
        return await getOwnedAgentRun(run.userId, runId);
      }
      await db.update(agentRuns).set({ currentCycle: cycleNo, toolCalls: (run.toolCalls ?? 0) + 1, updatedAt: now(), lastError: null, metadata: metaPatch } as any).where(eq(agentRuns.id, runId));
      await addAgentRunEvent(runId, run.userId, "cycle.completed", { cycleNo, tool, runId: (result as any).runId || null, status: (result as any).status || "completed", workflowRunId: (result as any).workflowRunId || null }, cycleNo);
      advancedThisCall = true;
    } catch (err: any) {
      const msg = err?.message || String(err);
      await db.update(agentRunCycles).set({ status: "failed", error: msg, finishedAt: now(), updatedAt: now() } as any).where(eq(agentRunCycles.id, existingCycle.id));
      const wfId = String((run.metadata as any)?.lastWorkflowRunId || (input as any)?.workflowRunId || '');
      const toolName = String(tool);
      const canRecover = String(run.mode) === 'hybrid' && (toolName === 'invoke_playbook' || toolName === 'get_workflow_run' || !!wfId);
      if (canRecover) {
        await db.update(agentRuns).set({ currentCycle: cycleNo, toolCalls: (run.toolCalls ?? 0) + 1, updatedAt: now(), lastError: msg, status: 'queued', metadata: { ...(run.metadata as any || {}), lastWorkflowError: msg } as any } as any).where(eq(agentRuns.id, runId));
        await addAgentRunEvent(runId, run.userId, "workflow.failed_returned", { cycleNo, tool, error: msg, workflowRunId: wfId || null }, cycleNo);
        await enqueueJob({ userId: run.userId, kind: "agent.run", payload: { runId }, idempotencyKey: `agent_run:${runId}:recover:${cycleNo}:${wfId||'none'}`, maxAttempts: 3 });
        return await getOwnedAgentRun(run.userId, runId);
      }
      await db.update(agentRuns).set({ status: "failed", currentCycle: cycleNo, lastError: msg, finishedAt: now(), updatedAt: now() } as any).where(eq(agentRuns.id, runId));
      await addAgentRunEvent(runId, run.userId, "run.failed", { cycleNo, tool, error: msg }, cycleNo);
      return await getOwnedAgentRun(run.userId, runId);
    }
  }

  const [fresh] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId)).limit(1);
  if (!fresh) return null;
  if (terminal(fresh.status) || fresh.status === 'waiting_workflow') return fresh;
  // First slice/hybrid: complete after first successful cycle unless objective clearly asks for multiple steps, or hybrid follow-up is pending.
  const multi = /\b(and then|then|after that|multi|two|three|steps|summarize|summary|handle outcome)\b/i.test(fresh.objective);
  const waitingWorkflowDone = !!(fresh.metadata as any)?.lastWorkflowRunId && !(fresh.metadata as any)?.waitingWorkflowRunId;
  if ((!multi && !waitingWorkflowDone) || (fresh.currentCycle ?? 0) >= (fresh.maxCycles ?? 8)) {
    await db.update(agentRuns).set({ status: "completed", result: { summary: `Completed after ${fresh.currentCycle} cycle(s)`, lastTool: tool, workflowRunId: (fresh.metadata as any)?.lastWorkflowRunId ?? null, workflowStatus: (fresh.metadata as any)?.lastWorkflowStatus ?? null }, finishedAt: now(), updatedAt: now() } as any).where(eq(agentRuns.id, runId));
    await addAgentRunEvent(runId, fresh.userId, "run.completed", { summary: `Completed after ${fresh.currentCycle} cycle(s)`, lastTool: tool, workflowRunId: (fresh.metadata as any)?.lastWorkflowRunId ?? null }, fresh.currentCycle);
    return await getOwnedAgentRun(fresh.userId, runId);
  }
  if (!advancedThisCall && (fresh.currentCycle ?? 0) !== cycleNo) return fresh;
  // Move back to queued so next worker job can claim the run (claim guard blocks fresh running state).
  await db.update(agentRuns).set({ status: "queued", updatedAt: now(), lastError: null } as any)
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.status, "running"), eq(agentRuns.currentCycle, cycleNo)));
  await enqueueJob({ userId: fresh.userId, kind: "agent.run", payload: { runId }, idempotencyKey: `agent_run:${runId}:cycle:${cycleNo + 1}`, maxAttempts: 3 });
  return await getOwnedAgentRun(fresh.userId, runId);
}
