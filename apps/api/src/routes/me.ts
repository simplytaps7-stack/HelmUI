import { Router } from "express";
import { and, eq, isNull } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { getDb } from "../db/client.js";
import { userPreferences, users } from "../db/schema.js";
import { aiUsageToday } from "../lib/ai.js";
import { aiLimits } from "../config/env.js";
import { z } from "zod";
import { getMePayload, getOrCreatePreferences, preferencesPatchSchema } from "./shell.js";

export const meRouter = Router();

const roleSchema = z.object({ role: z.enum(["teacher", "student"]) }).strict();

meRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const payload = await getMePayload(req.user!.id);
    if (!payload) return next(new AppError({ code: "not_found", message: "User not found", status: 404, retryable: false }));
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

meRouter.patch("/preferences", requireAuth, validateBody(preferencesPatchSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    await getOrCreatePreferences(userId);
    const patch = req.body as { theme?: string; autoWorkflowRecording?: boolean };
    const next: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.theme) next.theme = patch.theme;
    if (typeof patch.autoWorkflowRecording === "boolean") next.autoWorkflowRecording = patch.autoWorkflowRecording;
    if (Object.keys(next).length > 1) {
      await getDb().update(userPreferences).set(next).where(eq(userPreferences.userId, userId));
    }
    const preferences = await getOrCreatePreferences(userId);
    res.json({ preferences: { theme: preferences.theme, autoWorkflowRecording: (preferences as any).autoWorkflowRecording === true } });
  } catch (err) {
    next(err);
  }
});

meRouter.post("/role", requireAuth, validateBody(roleSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const role = (req.body as { role: "teacher" | "student" }).role;
    const db = getDb();
    const [existing] = await db.select({ role: (users as any).role }).from(users).where(eq(users.id, userId)).limit(1);
    const current = ((existing as any)?.role ?? null) as string | null;
    if (current === "teacher" || current === "student") {
      if (current === role) return res.json({ ok: true, role: current, changed: false });
      return next(new AppError({ code: "role_locked", message: "Workspace role is fixed for this account. Contact support if you need help.", status: 409, retryable: false }));
    }
    await db.update(users).set({ role, updatedAt: new Date() } as any).where(and(eq(users.id, userId), isNull((users as any).role)));
    const [after] = await db.select({ role: (users as any).role }).from(users).where(eq(users.id, userId)).limit(1);
    const saved = ((after as any)?.role ?? null) as string | null;
    if (saved !== "teacher" && saved !== "student") return next(new AppError({ code: "role_not_set", message: "Could not set workspace role.", status: 500, retryable: true }));
    if (saved !== role) return next(new AppError({ code: "role_locked", message: "Workspace role is fixed for this account.", status: 409, retryable: false }));
    res.json({ ok: true, role: saved, changed: true });
  } catch (err) {
    next(err);
  }
});

// Today's AI spend against the caps (0 = cap disabled).
meRouter.get("/ai-usage", requireAuth, async (req, res, next) => {
  try {
    const today = await aiUsageToday(req.user!.id);
    res.json({ today, caps: { turn: aiLimits.turnTokenCap, session: aiLimits.sessionTokenCap, daily: aiLimits.dailyTokenCap }, fallbackModel: aiLimits.fallbackModel ?? null, timeoutMs: aiLimits.timeoutMs, maxRetries: aiLimits.maxRetries });
  } catch (e) { next(e); }
});
