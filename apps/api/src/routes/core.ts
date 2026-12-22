import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { actions, aiUsage, chatRunEvents, chatRuns, findings, threadMessages, workflowRuns, playbooks } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { listChecks, runCheck } from "../lib/checks.js";
import { createFindings, FINDING_SEVERITIES, FINDING_STATUSES, listFindings, updateFinding } from "../lib/findings.js";
import { buildDocument } from "../lib/documents.js";
import { domainPacks } from "../lib/domain-packs.js";
import { aiLimits } from "../config/env.js";
import { aiUsageToday } from "../lib/ai.js";
import { startWorkflowRun } from "../lib/workflow-runs.js";

// Core C1: shared platform routes used by every domain.
export const coreRouter = Router();

coreRouter.get("/domains", requireAuth, async (_req, res, next) => {
  try { res.json({ domains: (await domainPacks()).map(({ checks, ...p }) => ({ ...p, checks: (checks || []).map((c) => c.id) })) }); } catch (e) { next(e); }
});

coreRouter.get("/checks", requireAuth, async (_req, res, next) => {
  try { await domainPacks(); res.json({ checks: listChecks() }); } catch (e) { next(e); }
});

const runCheckSchema = z.object({ check: z.string().trim().min(1).max(64), fileIds: z.array(z.string().trim().min(1)).min(1).max(2), params: z.record(z.unknown()).optional().default({}), record: z.boolean().optional().default(false), domain: z.string().trim().max(64).optional() }).strict();
coreRouter.post("/checks/run", requireAuth, validateBody(runCheckSchema), async (req, res, next) => {
  try { await domainPacks(); res.json(await runCheck(req.user!.id, req.body as z.infer<typeof runCheckSchema>)); } catch (e) { next(e); }
});

coreRouter.get("/findings", requireAuth, async (req, res, next) => {
  try {
    const rows = await listFindings(req.user!.id, { status: req.query.status ? String(req.query.status) : undefined, domain: req.query.domain ? String(req.query.domain) : undefined, checkId: req.query.checkId ? String(req.query.checkId) : undefined, limit: Number(req.query.limit) || 100 });
    res.json({ findings: rows });
  } catch (e) { next(e); }
});
const findingSchema = z.object({ title: z.string().trim().min(1).max(500), detail: z.string().max(5000).optional(), severity: z.enum(FINDING_SEVERITIES).optional(), domain: z.string().trim().max(64).optional(), subjectType: z.string().trim().max(64).optional(), subjectId: z.string().trim().max(64).optional(), evidence: z.array(z.record(z.unknown())).max(50).optional() }).strict();
coreRouter.post("/findings", requireAuth, validateBody(findingSchema), async (req, res, next) => {
  try { const [f] = await createFindings(req.user!.id, [{ ...(req.body as z.infer<typeof findingSchema>), source: "user" }]); res.status(201).json({ finding: f }); } catch (e) { next(e); }
});
const patchFindingSchema = z.object({ status: z.enum(FINDING_STATUSES), note: z.string().max(2000).optional() }).strict();
coreRouter.patch("/findings/:id", requireAuth, validateBody(patchFindingSchema), async (req, res, next) => {
  try { const b = req.body as z.infer<typeof patchFindingSchema>; res.json({ finding: await updateFinding(req.user!.id, String(req.params.id), { ...b, by: "user" }) }); } catch (e) { next(e); }
});

const docSchema = z.object({ title: z.string().trim().min(1).max(200), sections: z.array(z.object({ heading: z.string().trim().min(1).max(200), body: z.string().max(20000) }).strict()).max(30).optional(), findingIds: z.array(z.string().trim().min(1)).max(200).optional(), sources: z.array(z.object({ label: z.string().trim().min(1).max(300), ref: z.string().max(300).optional() }).strict()).max(100).optional(), note: z.string().max(1000).optional() }).strict();
coreRouter.post("/documents", requireAuth, validateBody(docSchema), async (req, res, next) => {
  try { res.status(201).json(await buildDocument(req.user!.id, req.body as z.infer<typeof docSchema>)); } catch (e) { next(e); }
});

/** Everything that happened in one chat run: steps, sources, cards, approvals, tokens. */
coreRouter.get("/runs/:id/trace", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id, runId = String(req.params.id);
    const [run] = await getDb().select().from(chatRuns).where(and(eq(chatRuns.id, runId), eq(chatRuns.userId, userId))).limit(1);
    if (!run) throw new AppError({ code: "not_found", message: "Run not found", status: 404, retryable: false });
    const events = await getDb().select().from(chatRunEvents).where(and(eq(chatRunEvents.runId, runId), eq(chatRunEvents.userId, userId))).orderBy(asc(chatRunEvents.seq));
    const steps: any[] = [];
    for (const e of events) {
      const d = (e.data || {}) as any;
      if (e.event === "tool.started") steps.push({ step: d.step, tool: d.tool, summary: d.summary, status: "running", startedAt: e.createdAt });
      if (e.event === "tool.completed") { const s = steps.find((x) => x.step === d.step) || (steps.push({ step: d.step, tool: d.tool }), steps[steps.length - 1]); Object.assign(s, { status: d.ok ? "done" : "failed", ms: d.ms, result: d.result, error: d.error, sources: d.sources || [] }); }
    }
    const sources = ((events.filter((e) => e.event === "run.sources").pop()?.data || {}) as any).sources || [];
    const [msg] = run.assistantMessageId ? await getDb().select().from(threadMessages).where(and(eq(threadMessages.id, run.assistantMessageId), eq(threadMessages.userId, userId))).limit(1) : [];
    const cards = ((msg?.cards || []) as any[]);
    const actionIds = cards.filter((c) => c?.type === "review" && c.actionId).map((c) => String(c.actionId));
    const approvals = actionIds.length ? await getDb().select({ id: actions.id, title: actions.title, kind: actions.kind, status: actions.status }).from(actions).where(and(eq(actions.userId, userId), inArray(actions.id, actionIds))) : [];
    const [tok] = await getDb().select({ tokens: sql<number>`coalesce(sum(${aiUsage.totalTokens}),0)`, calls: sql<number>`count(*)` }).from(aiUsage).where(and(eq(aiUsage.userId, userId), eq(aiUsage.runId, runId)));
    res.json({ run: { id: run.id, threadId: run.threadId, status: run.status, startedAt: run.startedAt, finishedAt: run.finishedAt, error: run.error }, steps, sources, cards: cards.map((c) => c?.card?.kind || c?.type), approvals, usage: { tokens: Number(tok?.tokens || 0), calls: Number(tok?.calls || 0) } });
  } catch (e) { next(e); }
});

/** Derived from existing records: nothing to keep in sync, nothing to mark read. */
coreRouter.get("/alerts", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const [pending, failedChats, wf, openHigh, usage] = await Promise.all([
      getDb().select().from(actions).where(and(eq(actions.userId, userId), eq(actions.status, "awaiting_review"))).orderBy(desc(actions.createdAt)).limit(20),
      getDb().select().from(chatRuns).where(and(eq(chatRuns.userId, userId), eq(chatRuns.status, "failed"), gte(chatRuns.createdAt, since))).orderBy(desc(chatRuns.createdAt)).limit(10),
      getDb().select({ id: workflowRuns.id, status: workflowRuns.status, updatedAt: workflowRuns.updatedAt, name: playbooks.name }).from(workflowRuns).innerJoin(playbooks, eq(playbooks.id, workflowRuns.playbookId)).where(and(eq(workflowRuns.userId, userId), gte(workflowRuns.updatedAt, since), inArray(workflowRuns.status, ["succeeded", "failed", "waiting_approval"]))).orderBy(desc(workflowRuns.updatedAt)).limit(20),
      getDb().select({ n: sql<number>`count(*)` }).from(findings).where(and(eq(findings.userId, userId), eq(findings.status, "open"), inArray(findings.severity, ["high", "critical"]))),
      aiUsageToday(userId),
    ]);
    const items: any[] = [
      ...pending.map((a) => ({ id: `act:${a.id}`, kind: "approval", title: `Approval needed: ${a.title}`, at: a.createdAt, link: { type: "action", id: a.id } })),
      ...failedChats.map((r) => ({ id: `chat:${r.id}`, kind: "failed", title: "A chat run failed", detail: String((r.error as any)?.message || ""), at: r.createdAt, link: { type: "run", id: r.id } })),
      ...wf.map((w) => ({ id: `wf:${w.id}:${w.status}`, kind: w.status === "failed" ? "failed" : w.status === "waiting_approval" ? "approval" : "done", title: `${w.name}: ${w.status === "succeeded" ? "finished" : w.status === "failed" ? "failed" : "waiting for approval"}`, at: w.updatedAt, link: { type: "workflow_run", id: w.id } })),
    ];
    const high = Number(openHigh[0]?.n || 0);
    if (high) items.push({ id: "findings:open-high", kind: "findings", title: `${high} high-severity finding${high === 1 ? "" : "s"} open`, at: new Date(), link: { type: "findings" } });
    if (aiLimits.dailyTokenCap && usage.tokens >= 0.8 * aiLimits.dailyTokenCap) items.push({ id: "usage:daily", kind: "limit", title: `AI usage at ${Math.round((usage.tokens / aiLimits.dailyTokenCap) * 100)}% of today's limit`, at: new Date(), link: { type: "usage" } });
    items.sort((a, b) => +new Date(b.at) - +new Date(a.at));
    res.json({ items, count: items.length });
  } catch (e) { next(e); }
});

const batchSchema = z.object({ inputs: z.array(z.record(z.unknown())).min(1).max(100), version: z.number().int().min(1).optional() }).strict();
coreRouter.post("/playbooks/:id/run-batch", requireAuth, validateBody(batchSchema), async (req, res, next) => {
  try {
    const b = req.body as z.infer<typeof batchSchema>;
    const runs = [];
    // Sequential so the per-run governance gates (approvals) apply to each run exactly as for a single run.
    for (const input of b.inputs) runs.push(await startWorkflowRun({ userId: req.user!.id, playbookId: String(req.params.id), version: b.version, input, trigger: "batch" }));
    res.status(201).json({ runs: runs.map((r) => ({ id: r.run.id, status: r.run.status })), count: runs.length });
  } catch (e) { next(e); }
});
