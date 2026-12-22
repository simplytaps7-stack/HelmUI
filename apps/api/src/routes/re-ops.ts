import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/errors.js";
import { listCases, opsPortalSubmit, opsSettings, saveOpsSettings, OPS_PLAYBOOKS } from "../lib/re-ops.js";

// Real estate operations workflows (N1-N36): open cases, settings, and the [you] portal-number step.
export const reOpsRouter = Router();
reOpsRouter.get("/cases", requireAuth, async (req, res, next) => { try { res.json({ cases: await listCases(req.user!.id) }); } catch (e) { next(e); } });
reOpsRouter.get("/catalog", requireAuth, (_req, res) => { res.json({ workflows: OPS_PLAYBOOKS.map((p) => ({ code: p.code, name: p.name, description: p.description, steps: (p.steps as any[]).filter((s) => !String(s.id).endsWith("_ok")).map((s) => s.title) })) }); });
reOpsRouter.get("/settings", requireAuth, async (req, res, next) => { try { res.json({ settings: await opsSettings(req.user!.id) }); } catch (e) { next(e); } });
reOpsRouter.put("/settings", requireAuth, async (req, res, next) => { try { res.json({ settings: await saveOpsSettings(req.user!.id, req.body ?? {}) }); } catch (e) { next(e); } });
reOpsRouter.post("/portal/:actionId", requireAuth, validateBody(z.object({ value: z.string().trim().min(1).max(120) }).strict()), async (req, res, next) => {
  try { res.json(await opsPortalSubmit(req.user!.id, String(req.params.actionId), req.body.value)); } catch (e) { next(e); }
});
