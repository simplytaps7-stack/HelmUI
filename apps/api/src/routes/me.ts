import { Router } from "express";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { getDb } from "../db/client.js";
import { aiUsage, userPreferences } from "../db/schema.js";
import { aiUsageToday } from "../lib/ai.js";
import { aiLimits } from "../config/env.js";
import { getMePayload, getOrCreatePreferences, preferencesPatchSchema } from "./shell.js";

export const meRouter = Router();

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

// Today's AI spend against the caps (0 = cap disabled).
meRouter.get("/ai-usage", requireAuth, async (req, res, next) => {
  try {
    const today = await aiUsageToday(req.user!.id);
    const groupBy = String(req.query.groupBy || "");
    const col = groupBy === "purpose" ? aiUsage.purpose : groupBy === "thread" ? aiUsage.threadId : groupBy === "run" ? aiUsage.runId : null;
    const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 90);
    const groups = col ? (await getDb().select({ key: col, tokens: sql<number>`coalesce(sum(${aiUsage.totalTokens}),0)`, calls: sql<number>`count(*)` }).from(aiUsage)
      .where(and(eq(aiUsage.userId, req.user!.id), gte(aiUsage.createdAt, new Date(Date.now() - days * 86400000)))).groupBy(col).orderBy(desc(sql`sum(${aiUsage.totalTokens})`)).limit(50))
      .map((g) => ({ key: g.key, tokens: Number(g.tokens), calls: Number(g.calls) })) : undefined;
    res.json({ today, ...(groups ? { groupBy, days, groups } : {}), caps: { turn: aiLimits.turnTokenCap, session: aiLimits.sessionTokenCap, daily: aiLimits.dailyTokenCap }, fallbackModel: aiLimits.fallbackModel ?? null, timeoutMs: aiLimits.timeoutMs, maxRetries: aiLimits.maxRetries });
  } catch (e) { next(e); }
});
