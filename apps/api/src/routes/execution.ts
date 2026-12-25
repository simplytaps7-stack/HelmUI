import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { playbooks, workflowRuns } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/errors.js";
import { routeExecution, listExecutionRoutes } from "../lib/execution-router.js";
import { listOwnedAgentRuns } from "../lib/agent-runtime.js";
import { runDto } from "../lib/workflow-runs.js";

export const executionRouter = Router();

const routeSchema = z.object({
  mode: z.enum(["deterministic", "autonomous", "hybrid"]),
  objective: z.string().trim().max(4000).optional(),
  playbookId: z.string().trim().min(1).optional(),
  playbookVersion: z.number().int().min(1).optional(),
  input: z.record(z.string(), z.unknown()).optional().default({}),
  idempotencyKey: z.string().trim().max(200).optional(),
  threadId: z.string().trim().min(1).optional(),
  maxCycles: z.number().int().min(1).max(20).optional(),
  maxToolCalls: z.number().int().min(1).max(50).optional(),
}).strict();

executionRouter.post("/route", requireAuth, validateBody(routeSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof routeSchema>;
    const out = await routeExecution({ userId: req.user!.id, mode: body.mode, objective: body.objective, playbookId: body.playbookId, playbookVersion: body.playbookVersion, input: body.input ?? {}, idempotencyKey: body.idempotencyKey ?? null, threadId: body.threadId ?? null, maxCycles: body.maxCycles, maxToolCalls: body.maxToolCalls });
    res.status((out as any).created === false ? 200 : 201).json(out);
  } catch (err) { next(err); }
});

function asObj(v: unknown): Record<string, unknown> { return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {}; }
function str(v: unknown): string | null { return typeof v === "string" && v.trim() ? v.trim() : null; }

executionRouter.get("/runs", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const [agentRuns, wfRows, pbRows] = await Promise.all([
      listOwnedAgentRuns(userId, 50),
      getDb().select().from(workflowRuns).where(eq(workflowRuns.userId, userId)).orderBy(desc(workflowRuns.createdAt)).limit(50),
      getDb().select().from(playbooks).where(eq(playbooks.userId, userId)).orderBy(desc(playbooks.updatedAt)).limit(200),
    ]);
    const pbName = new Map(pbRows.map((p) => [p.id, p.name]));
    const workflowRunsDto = wfRows.map((r) => {
      const dto = runDto(r);
      const input = asObj(r.input);
      const meta = asObj(input.metadata);
      const provenanceOrigin = str((dto as any)?.provenance?.origin);
      return {
        ...dto,
        playbookName: pbName.get(r.playbookId) || r.playbookId,
        source: (provenanceOrigin && provenanceOrigin !== "unknown") ? provenanceOrigin : (str(meta.source) || str(input.source) || r.trigger || "manual"),
        trigger: r.trigger || "manual",
        linkedAgentRunId: str(input.parentAgentRunId) || str(meta.parentAgentRunId),
      };
    });
    const agentRunsDto = (agentRuns as any[]).map((r: any) => {
      const meta = asObj(r?.metadata);
      return {
        ...r,
        linkedWorkflowRunId: str(meta.waitingWorkflowRunId) || str(meta.lastWorkflowRunId),
        source: str(meta.source) || str(r?.source) || "manual",
      };
    });
    const items = [
      ...agentRunsDto.map((r: any) => ({ kind: "agent_run" as const, id: r.id, status: r.status, source: r.source, createdAt: r.createdAt, updatedAt: r.updatedAt, linkedWorkflowRunId: r.linkedWorkflowRunId || null, title: r.objective, provenance: r.provenance || null, agentRun: r })),
      ...workflowRunsDto.map((r: any) => ({ kind: "workflow_run" as const, id: r.id, status: r.status, source: r.source, createdAt: r.createdAt, updatedAt: r.updatedAt, linkedAgentRunId: r.linkedAgentRunId || null, playbookId: r.playbookId, playbookVersion: r.playbookVersion, playbookName: r.playbookName, title: r.playbookName, provenance: r.provenance || null, workflowRun: r })),
    ].sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
    res.json({ items, agentRuns: agentRunsDto, workflowRuns: workflowRunsDto, routes: await listExecutionRoutes(userId, 50) });
  } catch (err) { next(err); }
});
