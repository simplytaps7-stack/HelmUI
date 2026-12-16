import { and, desc, eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, reLeads } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";

// Real Estate leads & clients: per-user CRUD; every change is logged to Activity.
export const reLeadsRouter = Router();

export const LEAD_STAGES = ["new", "qualified", "follow_up", "viewing", "negotiation", "won", "lost"] as const;

const fields = {
  name: z.string().trim().min(1).max(200),
  email: z.union([z.literal(""), z.string().trim().email().max(320)]).optional(),
  phone: z.string().trim().max(40).optional(),
  interest: z.string().trim().max(300).optional(),
  budget: z.string().trim().max(80).optional(),
  source: z.string().trim().max(80).optional(),
  stage: z.enum(LEAD_STAGES).optional(),
  notes: z.string().max(5000).optional(),
  nextFollowUpAt: z.string().datetime().nullable().optional(),
};
const createSchema = z.object(fields).strict();
const updateSchema = z.object({ ...fields, name: fields.name.optional() }).strict();

function dto(r: typeof reLeads.$inferSelect) {
  return { id: r.id, name: r.name, email: r.email, phone: r.phone, interest: r.interest, budget: r.budget, source: r.source, stage: r.stage, notes: r.notes,
    nextFollowUpAt: r.nextFollowUpAt?.toISOString() ?? null, lastActivityAt: r.lastActivityAt.toISOString(), createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() };
}
async function logActivity(userId: string, title: string, detail: string, leadId: string) {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title, detail, status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead", leadId } });
}

reLeadsRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const rows = await getDb().select().from(reLeads).where(eq(reLeads.userId, req.user!.id)).orderBy(desc(reLeads.lastActivityAt)).limit(500);
    const leads = rows.map(dto);
    const stages = Object.fromEntries(LEAD_STAGES.map((s) => [s, leads.filter((l) => l.stage === s).length]));
    res.json({ leads, stats: { total: leads.length, active: leads.filter((l) => l.stage !== "won" && l.stage !== "lost").length, stages } });
  } catch (e) { next(e); }
});

reLeadsRouter.post("/", requireAuth, validateBody(createSchema), async (req, res, next) => {
  try {
    const b = req.body as z.infer<typeof createSchema>; const userId = req.user!.id;
    const [row] = await getDb().insert(reLeads).values({ id: newId("lead"), userId, name: b.name, email: b.email ?? "", phone: b.phone ?? "", interest: b.interest ?? "", budget: b.budget ?? "", source: b.source ?? "manual", stage: b.stage ?? "new", notes: b.notes ?? "", nextFollowUpAt: b.nextFollowUpAt ? new Date(b.nextFollowUpAt) : null }).returning();
    await logActivity(userId, `New lead · ${row.name}`, row.interest || "Lead added", row.id);
    res.status(201).json({ lead: dto(row) });
  } catch (e) { next(e); }
});

reLeadsRouter.patch("/:id", requireAuth, validateBody(updateSchema), async (req, res, next) => {
  try {
    const b = req.body as z.infer<typeof updateSchema>; const userId = req.user!.id;
    const [prev] = await getDb().select().from(reLeads).where(and(eq(reLeads.id, String(req.params.id)), eq(reLeads.userId, userId))).limit(1);
    if (!prev) throw new AppError({ code: "not_found", message: "Lead not found", status: 404, retryable: false });
    const { nextFollowUpAt, ...rest } = b;
    const set: Record<string, unknown> = { ...rest, updatedAt: new Date(), lastActivityAt: new Date() };
    if (nextFollowUpAt !== undefined) set.nextFollowUpAt = nextFollowUpAt ? new Date(nextFollowUpAt) : null;
    const [row] = await getDb().update(reLeads).set(set).where(and(eq(reLeads.id, prev.id), eq(reLeads.userId, userId))).returning();
    if (b.stage && b.stage !== prev.stage) await logActivity(userId, `Lead stage · ${row.name}`, `${prev.stage} → ${row.stage}`, row.id);
    res.json({ lead: dto(row) });
  } catch (e) { next(e); }
});

reLeadsRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const [row] = await getDb().delete(reLeads).where(and(eq(reLeads.id, String(req.params.id)), eq(reLeads.userId, userId))).returning();
    if (!row) throw new AppError({ code: "not_found", message: "Lead not found", status: 404, retryable: false });
    await logActivity(userId, `Lead removed · ${row.name}`, "", row.id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
