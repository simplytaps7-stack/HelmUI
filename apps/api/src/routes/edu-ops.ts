import { Router } from "express";
import { z } from "zod";
import { getEduSettings, saveEduSettings, settingsSchema, teacherOnly } from "../lib/edu-core.js";
import { attention, dailyBrief, studentProgress, teacherAnalytics } from "../lib/edu-ops.js";
import { ensureEduPlaybooks } from "../lib/edu-workflows.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/errors.js";

// /v1/edu: brief, attention, progress, analytics, workflow catalog, automation settings.
export const eduOpsRouter = Router();
eduOpsRouter.use(requireAuth);
eduOpsRouter.get("/brief", async (req, res, next) => { try { res.json(await dailyBrief(req.user!)); } catch (e) { next(e); } });
eduOpsRouter.get("/attention", async (req, res, next) => { try { res.json({ items: await attention(req.user!) }); } catch (e) { next(e); } });
eduOpsRouter.get("/analytics", teacherOnly, async (req, res, next) => { try { res.json(await teacherAnalytics(req.user!, req.query.classId ? String(req.query.classId) : undefined)); } catch (e) { next(e); } });
eduOpsRouter.get("/progress", async (req, res, next) => { try { res.json(await studentProgress(req.user!)); } catch (e) { next(e); } });
eduOpsRouter.get("/workflows", async (req, res, next) => { try { res.json({ workflows: (await ensureEduPlaybooks(req.user!.id)).map(({ code, name, description, steps }) => ({ code, name, description, steps: steps.map((s) => ({ id: s.id, title: s.title, needsApproval: !!s.requiresApproval || s.inputs.tool === "edu_message" })) })) }); } catch (e) { next(e); } });
eduOpsRouter.get("/settings", async (req, res, next) => { try { res.json({ settings: await getEduSettings(req.user!.id) }); } catch (e) { next(e); } });
eduOpsRouter.patch("/settings", validateBody(z.object({ ...Object.fromEntries(Object.entries(settingsSchema.shape).map(([k, v]) => [k, (v as any).removeDefault().optional()])), paused: z.boolean().optional() }).strict()), async (req, res, next) => {
  try { res.json({ settings: await saveEduSettings(req.user!.id, req.body) }); } catch (e) { next(e); }
});
