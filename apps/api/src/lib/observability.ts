import { and, desc, eq, gte, inArray, like, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { actionAudits, activityEntries, agentToolRuns, aiUsage, workflowRunEvents } from "../db/schema.js";

// Read-only observability tools. The live stream itself is the existing SSE (/v1/workflow-runs/:id/events, chat run events).
const DAY = 86_400_000;
const brief = (v: unknown, n = 160) => { const s = typeof v === "string" ? v : JSON.stringify(v ?? ""); return s.length > n ? `${s.slice(0, n)}…` : s; };
const daysIn = z.object({ days: z.number().int().min(1).max(90).optional().default(7) }).passthrough();

export async function runTimelineGet(userId: string, input: unknown) {
  const { runId } = z.object({ runId: z.string().trim().min(1) }).strict().parse(input);
  const { runAudit } = await import("../routes/workflow-runs.js");
  return runAudit(userId, runId);
}
export async function toolCallLogGet(userId: string, input: unknown) {
  const b = z.object({ runId: z.string().trim().optional(), tool: z.string().trim().max(120).optional(), limit: z.number().int().min(1).max(200).optional().default(50) }).strict().parse(input);
  const rows = await getDb().select().from(agentToolRuns).where(and(eq(agentToolRuns.userId, userId), b.runId ? like(agentToolRuns.idempotencyKey, `wfr:${b.runId}:%`) : undefined, b.tool ? eq(agentToolRuns.toolName, b.tool) : undefined)).orderBy(desc(agentToolRuns.createdAt)).limit(b.limit);
  return { calls: rows.map((r) => ({ at: r.createdAt.toISOString(), tool: r.toolName, status: r.status, risk: r.risk, input: brief(r.inputJson), output: brief(r.outputJson), error: r.error, idempotencyKey: r.idempotencyKey })) };
}
export async function modelCallLogGet(userId: string, input: unknown) {
  const b = daysIn.extend({ threadId: z.string().trim().optional() }).parse(input);
  const rows = await getDb().select().from(aiUsage).where(and(eq(aiUsage.userId, userId), gte(aiUsage.createdAt, new Date(Date.now() - b.days * DAY)), b.threadId ? eq(aiUsage.threadId, b.threadId) : undefined)).orderBy(desc(aiUsage.createdAt)).limit(200);
  const tokens = rows.reduce((t, r) => t + r.totalTokens, 0);
  return { days: b.days, calls: rows.length, tokens, failed: rows.filter((r) => r.outcome !== "ok").length, byModel: Object.fromEntries([...new Set(rows.map((r) => r.model))].map((m) => [m, rows.filter((r) => r.model === m).length])), recent: rows.slice(0, 50).map((r) => ({ at: r.createdAt.toISOString(), model: r.model, purpose: r.purpose, tokens: r.totalTokens, outcome: r.outcome })) };
}
export async function auditEventSearch(userId: string, input: unknown) {
  const b = z.object({ leadId: z.string().trim().optional(), actionId: z.string().trim().optional(), runId: z.string().trim().optional(), q: z.string().trim().max(200).optional(), limit: z.number().int().min(1).max(200).optional().default(50) }).strict().parse(input);
  const acts = await getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, userId),
    b.leadId ? sql`${activityEntries.metadata}->>'leadId' = ${b.leadId}` : undefined, b.actionId ? eq(activityEntries.actionId, b.actionId) : undefined,
    b.q ? sql`(${activityEntries.title} ilike ${`%${b.q}%`} or ${activityEntries.detail} ilike ${`%${b.q}%`})` : undefined)).orderBy(desc(activityEntries.createdAt)).limit(b.limit);
  const actionIds = [...new Set([b.actionId, ...acts.map((a) => a.actionId)].filter(Boolean))] as string[];
  const audits = actionIds.length ? await getDb().select().from(actionAudits).where(and(eq(actionAudits.userId, userId), inArray(actionAudits.actionId, actionIds))).orderBy(desc(actionAudits.createdAt)).limit(200) : [];
  const runEvents = b.runId ? await getDb().select().from(workflowRunEvents).where(and(eq(workflowRunEvents.userId, userId), eq(workflowRunEvents.runId, b.runId))).orderBy(workflowRunEvents.seq).limit(500) : [];
  return {
    activity: acts.map((a) => ({ at: a.createdAt.toISOString(), title: a.title, detail: a.detail, status: a.status, by: (a.metadata as any)?.by ?? (a.metadata as any)?.actor ?? "human", actionId: a.actionId })),
    actionAudits: audits.map((a) => ({ at: a.createdAt.toISOString(), actionId: a.actionId, event: a.event, idempotencyKey: a.idempotencyKey })),
    runEvents: runEvents.map((e) => ({ at: e.createdAt.toISOString(), event: e.event, stepId: e.stepId })),
  };
}
// Safety decisions: what the automatic checks stopped, what people approved or refused, AI limits and timeouts.
export async function safetyLogGet(userId: string, input: unknown) {
  const { days } = daysIn.parse(input); const since = new Date(Date.now() - days * DAY);
  const blocked = await getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, userId), eq(activityEntries.status, "blocked"), gte(activityEntries.createdAt, since))).orderBy(desc(activityEntries.createdAt)).limit(100);
  const decisions = await getDb().select({ event: actionAudits.event, n: sql<number>`count(*)::int` }).from(actionAudits).where(and(eq(actionAudits.userId, userId), inArray(actionAudits.event, ["created", "approved", "denied", "succeeded", "failed", "outcome_unknown"]), gte(actionAudits.createdAt, since))).groupBy(actionAudits.event);
  const ai = await getDb().select({ outcome: aiUsage.outcome, n: sql<number>`count(*)::int` }).from(aiUsage).where(and(eq(aiUsage.userId, userId), gte(aiUsage.createdAt, since))).groupBy(aiUsage.outcome);
  const checks: Record<string, number> = {};
  for (const a of blocked) for (const g of ((a.metadata as any)?.checks ?? []) as { check: string }[]) checks[g.check] = (checks[g.check] ?? 0) + 1;
  return { days, decisions: Object.fromEntries(decisions.map((r) => [r.event, r.n])), blocked: blocked.length, blockedByCheck: checks, aiOutcomes: Object.fromEntries(ai.map((r) => [r.outcome, r.n])),
    recentBlocks: blocked.slice(0, 20).map((a) => ({ at: a.createdAt.toISOString(), title: a.title, detail: a.detail })) };
}
export async function improvementEventGet(userId: string, input: unknown) {
  const { days } = daysIn.parse(input); const since = new Date(Date.now() - days * DAY);
  const acts = await getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, userId), sql`${activityEntries.metadata}->>'kind' in ('improvement','improvement_publish_request','eval_case')`, gte(activityEntries.createdAt, since))).orderBy(desc(activityEntries.createdAt)).limit(100);
  const h2 = await getDb().select().from(workflowRunEvents).where(and(eq(workflowRunEvents.userId, userId), eq(workflowRunEvents.event, "harness2.improvement"), gte(workflowRunEvents.createdAt, since))).orderBy(desc(workflowRunEvents.createdAt)).limit(50);
  return { days,
    events: acts.map((a) => ({ at: a.createdAt.toISOString(), step: (a.metadata as any)?.step ?? (a.metadata as any)?.kind, title: a.title, detail: a.detail, status: a.status })),
    harness2: h2.map((e) => { const d = e.data as any; return { at: e.createdAt.toISOString(), runId: e.runId, outcome: d?.outcome, draftVersion: d?.adoptedVersion ?? null, baseline: d?.baseline?.score, best: d?.best?.score ?? null }; }) };
}

type Exec = (userId: string, input: unknown) => Promise<unknown>;
export const OBSERVABILITY_TOOLS: { name: string; description: string; risk: "low"; props: Record<string, unknown>; required?: string[]; run: Exec }[] = [
  { name: "run_timeline_get", description: "Audit replay for a workflow run: events, steps, approvals, model usage.", risk: "low", props: { runId: { type: "string" } }, required: ["runId"], run: runTimelineGet },
  { name: "tool_call_log_get", description: "Tool calls with input/output summaries and errors (optionally for one workflow run or tool).", risk: "low", props: { runId: { type: "string" }, tool: { type: "string" }, limit: { type: "number" } }, run: toolCallLogGet },
  { name: "model_call_log_get", description: "Model calls: model, purpose, tokens, outcome, totals.", risk: "low", props: { days: { type: "number" }, threadId: { type: "string" } }, run: modelCallLogGet },
  { name: "audit_event_search", description: "Search activity, action audits and run events by lead, action, run or text.", risk: "low", props: { leadId: { type: "string" }, actionId: { type: "string" }, runId: { type: "string" }, q: { type: "string" }, limit: { type: "number" } }, run: auditEventSearch },
  { name: "safety_log_get", description: "Safety decisions: what the automatic checks stopped, what was approved or refused, and AI timeouts or limits.", risk: "low", props: { days: { type: "number" } }, run: safetyLogGet },
  { name: "improvement_event_get", description: "Self-improvement events: observe/diagnose/propose/draft/publish requests/evals and Harness 2 results.", risk: "low", props: { days: { type: "number" } }, run: improvementEventGet },
];
