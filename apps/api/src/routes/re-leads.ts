import { eq } from "drizzle-orm";
import { Router } from "express";
import { getDb } from "../db/client.js";
import { reLeads } from "../db/schema.js";
import { actorFor, createLead, err, getLead, LEAD_STAGES, leadCreateSchema, leadDto, leadUpdateSchema, listLeads, logLead, updateLead } from "../lib/sb-leads.js";
import { leadTimeline } from "../lib/sb-lead-workflows.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/errors.js";

// Leads and clients. The rules (who sees a lead, history, scoring) live in lib/sb-leads.ts and are shared with the agent tools.
export const reLeadsRouter = Router();

reLeadsRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const leads = (await listLeads(req.user!)).map((l) => leadDto(l, req.user!.id));
    const stages = Object.fromEntries(LEAD_STAGES.map((s) => [s, leads.filter((l) => l.stage === s).length]));
    res.json({ leads, stats: { total: leads.length, active: leads.filter((l) => l.stage !== "won" && l.stage !== "lost").length, stages } });
  } catch (e) { next(e); }
});

reLeadsRouter.post("/", requireAuth, validateBody(leadCreateSchema), async (req, res, next) => {
  try { res.status(201).json({ lead: leadDto(await createLead(await actorFor(req.user!.id), req.body)) }); } catch (e) { next(e); }
});

reLeadsRouter.patch("/:id", requireAuth, validateBody(leadUpdateSchema), async (req, res, next) => {
  try { res.json({ lead: leadDto(await updateLead(req.user!, String(req.params.id), req.body), req.user!.id) }); } catch (e) { next(e); }
});

reLeadsRouter.get("/:id/timeline", requireAuth, async (req, res, next) => {
  try { res.json(await leadTimeline(req.user!.id, { leadId: String(req.params.id), limit: 100 })); } catch (e) { next(e); }
});

reLeadsRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const lead = await getLead(req.user!, String(req.params.id));
    if (lead.userId !== req.user!.id) throw err("forbidden", "Only the lead's owner can remove it", 403);
    await getDb().delete(reLeads).where(eq(reLeads.id, lead.id));
    await logLead(lead.userId, lead.id, `Lead removed · ${lead.name}`, "", { by: "human" });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
