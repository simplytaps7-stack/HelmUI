import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { getDb } from "../db/client.js";
import { activityEntries, taskEvents, tasks } from "../db/schema.js";
import { newId } from "../lib/ids.js";

export const tasksRouter = Router();

const taskKindSchema = z.enum(["agent", "document", "monitor", "finance", "plan"]);
const taskStatusSchema = z.enum(["queued", "running", "waiting_approval", "waiting_input", "scheduled", "paused", "succeeded", "failed", "cancelled"]);

const createTaskSchema = z.object({
  title: z.string().trim().max(500).optional(),
  prompt: z.string().trim().min(1).max(20000),
  kind: taskKindSchema.default("agent"),
  goalId: z.string().max(64).optional(),
  milestoneId: z.string().max(64).optional(),
}).strict();

const inputSchema = z.object({
  input: z.record(z.string(), z.unknown()).default({}),
}).strict();

function taskDto(row: typeof tasks.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    prompt: row.prompt,
    kind: row.kind,
    status: row.status,
    goalId: row.goalId ?? undefined,
    milestoneId: row.milestoneId ?? undefined,
    plan: row.plan ?? [],
    evidence: row.evidence ?? [],
    input: row.input ?? {},
    state: row.state ?? {},
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    nextRunAt: row.nextRunAt?.toISOString(),
    actionId: row.actionId ?? null,
    result: row.result ?? undefined,
    error: row.error ?? null,
    question: row.question ?? undefined,
    suggestions: row.suggestions ?? [],
    artifactIds: row.artifactIds ?? [],
  };
}

function eventDto(row: typeof taskEvents.$inferSelect) {
  return {
    id: row.id,
    taskId: row.taskId,
    date: row.createdAt.toISOString(),
    kind: row.kind,
    title: row.title,
    detail: row.detail ?? "",
    metadata: row.metadata ?? {},
  };
}

async function getOwnedTask(userId: string, id: string) {
  const [row] = await getDb().select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId))).limit(1);
  if (!row) throw new AppError({ code: "not_found", message: "Task not found", status: 404, retryable: false });
  return row;
}

async function addTaskEvent(args: { taskId: string; userId: string; kind: string; title: string; detail?: string; metadata?: Record<string, unknown> }) {
  await getDb().insert(taskEvents).values({
    id: newId("te"),
    taskId: args.taskId,
    userId: args.userId,
    kind: args.kind,
    title: args.title,
    detail: args.detail ?? "",
    metadata: args.metadata ?? {},
  });
}

async function addActivity(userId: string, args: { title: string; detail?: string; status?: string; taskId?: string; actionId?: string | null; metadata?: Record<string, unknown> }) {
  await getDb().insert(activityEntries).values({
    id: newId("act"),
    userId,
    title: args.title,
    detail: args.detail ?? "",
    status: args.status ?? "info",
    taskId: args.taskId ?? null,
    actionId: args.actionId ?? null,
    metadata: args.metadata ?? {},
  });
}

tasksRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    if (status && !taskStatusSchema.safeParse(status).success) {
      throw new AppError({ code: "validation_error", message: "Invalid status filter", status: 400, retryable: false });
    }
    const where = status ? and(eq(tasks.userId, userId), eq(tasks.status, status)) : eq(tasks.userId, userId);
    const rows = await getDb().select().from(tasks).where(where).orderBy(desc(tasks.updatedAt)).limit(200);
    res.json({ tasks: rows.map(taskDto) });
  } catch (err) { next(err); }
});

tasksRouter.post("/", requireAuth, validateBody(createTaskSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof createTaskSchema>;
    const now = new Date();
    const id = newId("task");
    const title = body.title?.trim() || body.prompt.slice(0, 52) || "Delegated task";
    const plan = [
      { id: newId("step"), title: "Understand request", status: "succeeded", detail: "Captured the task request." },
      { id: newId("step"), title: "Prepare result", status: "running", detail: "Preparing an initial result." },
      { id: newId("step"), title: "Await review/follow-up", status: "pending", detail: "Will be ready for review or next input." },
    ];
    const row = {
      id, userId, title, prompt: body.prompt, kind: body.kind, status: "running" as const,
      goalId: body.goalId ?? null, milestoneId: body.milestoneId ?? null,
      plan, evidence: [], input: {}, state: {},
      actionId: null,
      result: null,
      error: null, question: null, suggestions: [], artifactIds: [],
      nextRunAt: null, createdAt: now, updatedAt: now,
    };
    await getDb().insert(tasks).values(row as any);
    await addTaskEvent({ taskId: id, userId, kind: "plan", title: "Task created", detail: body.prompt });
    await addTaskEvent({ taskId: id, userId, kind: "status", title: "Task running", detail: "Task is running." });
    await addActivity(userId, { title: `Started: ${title}`, detail: "Task was created and is running.", status: "running", taskId: id });
    const [created] = await getDb().select().from(tasks).where(eq(tasks.id, id)).limit(1);
    res.status(201).json({ task: taskDto(created!) });
  } catch (err) { next(err); }
});

tasksRouter.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const task = await getOwnedTask(req.user!.id, String(req.params.id));
    res.json({ task: taskDto(task) });
  } catch (err) { next(err); }
});

tasksRouter.get("/:id/events", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const task = await getOwnedTask(userId, String(req.params.id));
    const rows = await getDb().select().from(taskEvents).where(and(eq(taskEvents.taskId, task.id), eq(taskEvents.userId, userId))).orderBy(desc(taskEvents.createdAt)).limit(500);
    res.json({ events: rows.reverse().map(eventDto) });
  } catch (err) { next(err); }
});

tasksRouter.post("/:id/input", requireAuth, validateBody(inputSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const task = await getOwnedTask(userId, String(req.params.id));
    const body = req.body as z.infer<typeof inputSchema>;
    if (["succeeded", "failed", "cancelled"].includes(task.status)) {
      throw new AppError({ code: "task_not_accepting_input", message: `Task is ${task.status}`, status: 409, retryable: false });
    }
    const now = new Date();
    const nextInput = { ...(task.input as Record<string, unknown> || {}), ...(body.input || {}), lastInputAt: now.toISOString() };
    const nextStatus = task.status === "waiting_input" ? "running" : task.status;
    await getDb().update(tasks).set({ input: nextInput, status: nextStatus, updatedAt: now }).where(eq(tasks.id, task.id));
    await addTaskEvent({ taskId: task.id, userId, kind: "observation", title: "Input received", detail: "User provided task input.", metadata: { input: body.input } });
    await addActivity(userId, { title: `Input received: ${task.title}`, detail: "Task input was recorded.", status: "updated", taskId: task.id });
    const [updated] = await getDb().select().from(tasks).where(eq(tasks.id, task.id)).limit(1);
    res.json({ task: taskDto(updated!) });
  } catch (err) { next(err); }
});

tasksRouter.post("/:id/cancel", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const task = await getOwnedTask(userId, String(req.params.id));
    if (task.status === "cancelled") return res.json({ task: taskDto(task), idempotent: true });
    if (["succeeded", "failed"].includes(task.status)) {
      throw new AppError({ code: "task_not_cancellable", message: `Task is ${task.status}`, status: 409, retryable: false });
    }
    const now = new Date();
    await getDb().update(tasks).set({ status: "cancelled", updatedAt: now, error: task.error }).where(eq(tasks.id, task.id));
    await addTaskEvent({ taskId: task.id, userId, kind: "status", title: "Task cancelled", detail: "Cancelled by user." });
    await addActivity(userId, { title: `Cancelled: ${task.title}`, detail: "Task was cancelled.", status: "cancelled", taskId: task.id });
    const [updated] = await getDb().select().from(tasks).where(eq(tasks.id, task.id)).limit(1);
    res.json({ task: taskDto(updated!) });
  } catch (err) { next(err); }
});

tasksRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const task = await getOwnedTask(userId, String(req.params.id));
    await getDb().delete(tasks).where(and(eq(tasks.id, task.id), eq(tasks.userId, userId)));
    await addActivity(userId, { title: `Deleted task: ${task.title}`, detail: "Task removed from workspace.", status: "deleted", metadata: { taskId: task.id } });
    res.json({ ok: true, id: task.id });
  } catch (err) { next(err); }
});
