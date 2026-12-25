import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { getDb } from "../db/client.js";
import { computerSessions, threads } from "../db/schema.js";
import { newId } from "../lib/ids.js";

// DEPRECATED (Step 2 legacy stub): kept for backward compatibility after Step 9 desktop sessions
// moved to /v1/computer/sessions*. Do not remove without explicit user-approved migration.
export const computerRouter = Router();

const createSessionSchema = z.object({
  threadId: z.string().max(64).optional(),
  url: z.string().url().optional(),
  title: z.string().max(300).optional(),
}).strict();

const actionSchema = z.object({
  sessionId: z.string().min(1),
  type: z.string().min(1).max(64),
  payload: z.record(z.string(), z.any()).optional().default({}),
}).strict();

computerRouter.get("/session", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const [session] = await getDb().select().from(computerSessions).where(eq(computerSessions.userId, userId)).orderBy(desc(computerSessions.updatedAt)).limit(1);
    res.json({ session: session ?? null });
  } catch (err) { next(err); }
});

computerRouter.post("/session", requireAuth, validateBody(createSessionSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof createSessionSchema>;
    if (body.threadId) {
      const [thread] = await getDb().select().from(threads).where(and(eq(threads.id, body.threadId), eq(threads.userId, userId))).limit(1);
      if (!thread) return next(new AppError({ code: "not_found", message: "Thread not found", status: 404, retryable: false }));
    }
    const now = new Date();
    const row = {
      id: newId("cmp"), userId, threadId: body.threadId, status: "active", title: body.title || "Computer session",
      url: body.url || "https://example.com", controlState: "agent", metadata: { stub: true, note: "Runtime integration deferred to Step 9" }, createdAt: now, updatedAt: now,
    };
    await getDb().insert(computerSessions).values(row);
    res.status(201).json({ session: row });
  } catch (err) { next(err); }
});

computerRouter.post("/actions", requireAuth, validateBody(actionSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof actionSchema>;
    const [session] = await getDb().select().from(computerSessions).where(and(eq(computerSessions.id, body.sessionId), eq(computerSessions.userId, userId))).limit(1);
    if (!session) return next(new AppError({ code: "not_found", message: "Computer session not found", status: 404, retryable: false }));
    await getDb().update(computerSessions).set({ updatedAt: new Date(), metadata: { ...(session.metadata as Record<string, unknown> || {}), lastAction: { type: body.type, payload: body.payload, at: new Date().toISOString() } } }).where(eq(computerSessions.id, session.id));
    res.json({ ok: true, sessionId: session.id, status: "queued", note: "Computer runtime execution deferred to Step 9" });
  } catch (err) { next(err); }
});
