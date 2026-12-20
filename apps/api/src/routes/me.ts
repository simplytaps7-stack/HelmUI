import { Router } from "express";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { getDb } from "../db/client.js";
import { userPreferences } from "../db/schema.js";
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
    const patch = req.body as { theme?: string; autoWorkflowRecording?: boolean; workspaceRole?: "agent" | "broker"; leadAutomationPaused?: boolean };
    const next: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.theme) next.theme = patch.theme;
    if (typeof patch.autoWorkflowRecording === "boolean") next.autoWorkflowRecording = patch.autoWorkflowRecording;
    if (patch.workspaceRole === "agent" || patch.workspaceRole === "broker") next.workspaceRole = patch.workspaceRole;
    if (typeof patch.leadAutomationPaused === "boolean") next.leadAutomationPaused = patch.leadAutomationPaused;
    if (Object.keys(next).length > 1) {
      await getDb().update(userPreferences).set(next).where(eq(userPreferences.userId, userId));
    }
    const preferences = await getOrCreatePreferences(userId);
    res.json({ preferences: { theme: preferences.theme, autoWorkflowRecording: (preferences as any).autoWorkflowRecording === true, workspaceRole: ((preferences as any).workspaceRole === "broker" ? "broker" : "agent"), leadAutomationPaused: preferences.leadAutomationPaused === true } });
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
