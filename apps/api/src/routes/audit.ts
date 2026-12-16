// Tax & Auditing WS-1: owner-scoped audit clients, engagements and findings (Docs/steps.md).
import { and, desc, eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, auditClients, auditEngagements, auditFindings } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";

export const auditRouter = Router();

const id = z.string().trim().min(1).max(64);
const clientStatus = z.enum(["active", "on_hold"]);
const engagementStatus = z.enum(["in_progress", "in_review", "on_track", "completed"]);
const findingStatus = z.enum(["awaiting", "investigate", "accepted"]);
const severity = z.enum(["high", "med", "low"]);
const nonEmpty = (v: object) => Object.keys(v).length > 0;

const clientFields = {
  name: z.string().trim().min(1).max(300),
  industry: z.string().trim().max(120).optional(),
  taxId: z.string().trim().max(40).optional(),
  status: clientStatus.optional(),
};
const engagementFields = {
  clientId: id,
  name: z.string().trim().min(1).max(300),
  type: z.string().trim().min(1).max(60).optional(),
  period: z.string().trim().max(60).optional(),
  assignedTo: z.string().trim().max(200).optional(),
  progress: z.number().int().min(0).max(100).optional(),
  status: engagementStatus.optional(),
};
const findingMeta = z.object({ vendor: z.string().trim().max(200).optional(), amount: z.string().trim().max(60).optional(), evidence: z.string().trim().max(500).optional() }).strict();
export const findingCreateSchema = z.object({
  title: z.string().trim().min(1).max(500),
  description: z.string().trim().max(5000).optional(),
  severity: severity.optional(),
  clientId: id.optional(),
  engagementId: id.optional(),
  fileId: id.optional(),
  meta: findingMeta.optional(),
}).strict();

const createClient = z.object(clientFields).strict();
const patchClient = z.object({ ...clientFields, name: clientFields.name.optional() }).strict().refine(nonEmpty, { message: "At least one field is required" });
const createEngagement = z.object(engagementFields).strict();
const patchEngagement = z.object({ ...engagementFields, clientId: id.optional(), name: engagementFields.name.optional() }).strict().refine(nonEmpty, { message: "At least one field is required" });
const patchFinding = findingCreateSchema.partial().extend({ status: findingStatus.optional() }).strict().refine(nonEmpty, { message: "At least one field is required" });

const notFound = (what: string) => new AppError({ code: "not_found", message: `${what} not found`, status: 404, retryable: false });

async function ownedClient(userId: string, clientId: string) {
  const [row] = await getDb().select().from(auditClients).where(and(eq(auditClients.id, clientId), eq(auditClients.userId, userId))).limit(1);
  if (!row) throw notFound("Client");
  return row;
}
async function ownedEngagement(userId: string, engagementId: string) {
  const [row] = await getDb().select().from(auditEngagements).where(and(eq(auditEngagements.id, engagementId), eq(auditEngagements.userId, userId))).limit(1);
  if (!row) throw notFound("Engagement");
  return row;
}
async function activity(userId: string, title: string, detail: string) {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title, detail, status: "info", taskId: null, actionId: null, metadata: { area: "audit" } });
}
async function clientNames(userId: string) {
  const rows = await getDb().select({ id: auditClients.id, name: auditClients.name }).from(auditClients).where(eq(auditClients.userId, userId));
  return new Map(rows.map((r) => [r.id, r.name]));
}

const iso = (d: Date) => d.toISOString();
const clientDto = (r: typeof auditClients.$inferSelect, engagements = 0) => ({ id: r.id, name: r.name, industry: r.industry, taxId: r.taxId, status: r.status, engagements, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) });
const engagementDto = (r: typeof auditEngagements.$inferSelect, names: Map<string, string>) => ({ id: r.id, clientId: r.clientId, clientName: names.get(r.clientId) || "", name: r.name, type: r.type, period: r.period, assignedTo: r.assignedTo, progress: r.progress, status: r.status, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) });
const findingDto = (r: typeof auditFindings.$inferSelect, names: Map<string, string>) => ({ id: r.id, clientId: r.clientId, clientName: (r.clientId && names.get(r.clientId)) || "", engagementId: r.engagementId, severity: r.severity, title: r.title, description: r.description, meta: r.meta || {}, fileId: r.fileId, status: r.status, source: r.source, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) });

// Shared by the route and the `record_audit_finding` agent tool.
export async function createFinding(userId: string, input: z.infer<typeof findingCreateSchema>, source: "user" | "ai") {
  let clientId = input.clientId ?? null;
  if (input.engagementId) { const e = await ownedEngagement(userId, input.engagementId); clientId = clientId ?? e.clientId; }
  if (clientId) await ownedClient(userId, clientId);
  const [row] = await getDb().insert(auditFindings).values({
    id: newId("fnd"), userId, clientId, engagementId: input.engagementId ?? null, severity: input.severity ?? "med", title: input.title,
    description: input.description ?? "", meta: input.meta ?? {}, fileId: input.fileId ?? null, status: "awaiting", source,
  }).returning();
  await activity(userId, source === "ai" ? "AI flagged a finding" : "Finding recorded", input.title);
  return findingDto(row, await clientNames(userId));
}

auditRouter.get("/clients", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const rows = await getDb().select().from(auditClients).where(eq(auditClients.userId, userId)).orderBy(desc(auditClients.updatedAt)).limit(500);
    const engs = await getDb().select({ clientId: auditEngagements.clientId, status: auditEngagements.status }).from(auditEngagements).where(eq(auditEngagements.userId, userId));
    const count = new Map<string, number>();
    for (const e of engs) if (e.status !== "completed") count.set(e.clientId, (count.get(e.clientId) || 0) + 1);
    res.json({ clients: rows.map((r) => clientDto(r, count.get(r.id) || 0)) });
  } catch (err) { next(err); }
});
auditRouter.post("/clients", requireAuth, validateBody(createClient), async (req, res, next) => {
  try {
    const userId = req.user!.id; const b = req.body as z.infer<typeof createClient>;
    const [row] = await getDb().insert(auditClients).values({ id: newId("acl"), userId, name: b.name, industry: b.industry ?? "", taxId: (b.taxId ?? "").toUpperCase(), status: b.status ?? "active" }).returning();
    await activity(userId, "Client added", b.name);
    res.status(201).json({ client: clientDto(row) });
  } catch (err) { next(err); }
});
auditRouter.patch("/clients/:id", requireAuth, validateBody(patchClient), async (req, res, next) => {
  try {
    const userId = req.user!.id; const b = req.body as z.infer<typeof patchClient>;
    await ownedClient(userId, String(req.params.id));
    const [row] = await getDb().update(auditClients).set({ ...b, ...(b.taxId !== undefined ? { taxId: b.taxId.toUpperCase() } : {}), updatedAt: new Date() }).where(and(eq(auditClients.id, String(req.params.id)), eq(auditClients.userId, userId))).returning();
    res.json({ client: clientDto(row) });
  } catch (err) { next(err); }
});

auditRouter.get("/engagements", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const rows = await getDb().select().from(auditEngagements).where(eq(auditEngagements.userId, userId)).orderBy(desc(auditEngagements.updatedAt)).limit(500);
    const names = await clientNames(userId);
    res.json({ engagements: rows.map((r) => engagementDto(r, names)) });
  } catch (err) { next(err); }
});
auditRouter.post("/engagements", requireAuth, validateBody(createEngagement), async (req, res, next) => {
  try {
    const userId = req.user!.id; const b = req.body as z.infer<typeof createEngagement>;
    const client = await ownedClient(userId, b.clientId);
    const [row] = await getDb().insert(auditEngagements).values({ id: newId("aen"), userId, clientId: client.id, name: b.name, type: b.type ?? "Statutory", period: b.period ?? "", assignedTo: b.assignedTo ?? "", progress: b.progress ?? 0, status: b.status ?? "in_progress" }).returning();
    await activity(userId, "Engagement created", `${client.name} · ${b.name}`);
    res.status(201).json({ engagement: engagementDto(row, new Map([[client.id, client.name]])) });
  } catch (err) { next(err); }
});
auditRouter.patch("/engagements/:id", requireAuth, validateBody(patchEngagement), async (req, res, next) => {
  try {
    const userId = req.user!.id; const b = req.body as z.infer<typeof patchEngagement>;
    await ownedEngagement(userId, String(req.params.id));
    if (b.clientId) await ownedClient(userId, b.clientId);
    const [row] = await getDb().update(auditEngagements).set({ ...b, updatedAt: new Date() }).where(and(eq(auditEngagements.id, String(req.params.id)), eq(auditEngagements.userId, userId))).returning();
    res.json({ engagement: engagementDto(row, await clientNames(userId)) });
  } catch (err) { next(err); }
});

auditRouter.get("/findings", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const rows = await getDb().select().from(auditFindings).where(eq(auditFindings.userId, userId)).orderBy(desc(auditFindings.updatedAt)).limit(500);
    const names = await clientNames(userId);
    res.json({ findings: rows.map((r) => findingDto(r, names)) });
  } catch (err) { next(err); }
});
auditRouter.post("/findings", requireAuth, validateBody(findingCreateSchema), async (req, res, next) => {
  try { res.status(201).json({ finding: await createFinding(req.user!.id, req.body, "user") }); } catch (err) { next(err); }
});
auditRouter.patch("/findings/:id", requireAuth, validateBody(patchFinding), async (req, res, next) => {
  try {
    const userId = req.user!.id; const b = req.body as z.infer<typeof patchFinding>;
    const fid = String(req.params.id);
    const [existing] = await getDb().select().from(auditFindings).where(and(eq(auditFindings.id, fid), eq(auditFindings.userId, userId))).limit(1);
    if (!existing) throw notFound("Finding");
    if (b.clientId) await ownedClient(userId, b.clientId);
    if (b.engagementId) await ownedEngagement(userId, b.engagementId);
    const [row] = await getDb().update(auditFindings).set({ ...b, updatedAt: new Date() }).where(and(eq(auditFindings.id, fid), eq(auditFindings.userId, userId))).returning();
    if (b.status && b.status !== existing.status) await activity(userId, `Finding marked ${b.status === "accepted" ? "Accepted" : b.status === "investigate" ? "Investigate" : "Awaiting review"}`, row.title);
    res.json({ finding: findingDto(row, await clientNames(userId)) });
  } catch (err) { next(err); }
});
