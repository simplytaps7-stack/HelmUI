import { and, desc, eq } from "drizzle-orm";
import { Router } from "express";
import type { Request } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { sbDeals, sbServices, sbTeamMembers } from "../db/schema.js";
import { parseCsv, toCsv } from "../lib/checks.js";
import { newId } from "../lib/ids.js";
import { actorFor, assignableUsers, createLead, err, findDuplicate, getLead, getLeadSettings, LEAD_STAGES, leadAnalytics, leadCreateSchema, leadDto, listLeads, saveLeadSettings } from "../lib/sb-leads.js";
import { leadOutreach, normalizePhone } from "../lib/sb-lead-tools.js";
import { businessMap } from "../lib/sb-map.js";
import { businessSummary, installSbPlaybooks, invoiceCreate, invoicePaid, listRecords, SB_PLAYBOOKS } from "../lib/sb-ops.js";
import { requireAuth } from "../middleware/auth.js";
import { startWorkflowRun } from "../lib/workflow-runs.js";

// Small Business backend: settings, reports, services, deals, team, operations records and workflows. Input is checked in the lib functions.
export const sbRouter = Router();
sbRouter.use(requireAuth);
const h = (run: (req: Request, userId: string) => Promise<unknown>, status = 200) => async (req: Request, res: any, next: any) => { try { res.status(status).json(await run(req, req.user!.id)); } catch (e) { next(e); } };

sbRouter.get("/settings", h(async (_r, u) => ({ settings: await getLeadSettings(u) })));
sbRouter.patch("/settings", h(async (r, u) => ({ settings: await saveLeadSettings(u, r.body) })));
sbRouter.get("/analytics", h(async (r, u) => leadAnalytics(u, Number(r.query.days) || 30)));
sbRouter.get("/summary", h((_r, u) => businessSummary(u)));
sbRouter.get("/map", h((r, u) => businessMap(u, z.object({ stage: z.enum(LEAD_STAGES).optional(), owner: z.string().max(64).optional(), days: z.coerce.number().int().min(1).max(30).optional() }).parse(r.query))));
sbRouter.get("/assignees", h(async (_r, u) => ({ assignees: await assignableUsers(u) })));
sbRouter.post("/live-session", h(async (r, u) => { const b = z.object({ leadId: z.string().max(64).optional() }).strict().parse(r.body ?? {}); return (await import("../lib/sb-live.js")).liveSession(u, b.leadId); }));

/* ---------- services, deals and team: the same four routes each ---------- */
const amount = z.number().int().min(0).max(1e12).nullable(), date = z.string().datetime().nullable().transform((v) => (v ? new Date(v) : null));
const service = z.object({ name: z.string().trim().min(1).max(200), category: z.string().trim().max(80), description: z.string().max(5000), price: amount, priceLabel: z.string().trim().max(80), area: z.string().trim().max(120), status: z.enum(["active", "inactive"]) }).partial().strict();
const deal = z.object({ title: z.string().trim().min(1).max(300), leadId: z.string().max(64).nullable(), serviceId: z.string().max(64).nullable(), stage: z.enum(["qualified", "negotiation", "won", "lost"]), value: amount, notes: z.string().max(10_000), expectedCloseAt: date, closedAt: date }).partial().strict();
const member = z.object({ name: z.string().trim().min(1).max(200), role: z.string().trim().max(120), email: z.union([z.literal(""), z.string().trim().email().max(320)]), phone: z.string().trim().max(40), status: z.enum(["active", "inactive"]), access: z.enum(["member", "manager"]), notes: z.string().max(5000) }).partial().strict();
function crud(path: string, one: string, table: any, schema: z.ZodTypeAny, required: string, check?: (userId: string, b: any) => Promise<unknown>) {
  const parse = async (r: Request, u: string) => { const b: any = schema.parse(r.body); await check?.(u, b); return b; };
  const mine = (r: Request, u: string) => and(eq(table.id, String(r.params.id)), eq(table.userId, u)), found = (rows: any[]) => { if (!rows.length) throw err("not_found", "Not found", 404); return rows[0]; };
  sbRouter.get(`/${path}`, h(async (_r, u) => ({ [path]: await getDb().select().from(table).where(eq(table.userId, u)).orderBy(desc(table.updatedAt)).limit(1000) })));
  sbRouter.post(`/${path}`, h(async (r, u) => { const b = await parse(r, u); if (!b[required]) throw err("validation_error", `${required} is required`); return { [one]: (await getDb().insert(table).values({ ...b, id: newId(one), userId: u }).returning() as any[])[0] }; }, 201));
  sbRouter.patch(`/${path}/:id`, h(async (r, u) => ({ [one]: found(await getDb().update(table).set({ ...(await parse(r, u)), updatedAt: new Date() }).where(mine(r, u)).returning() as any[]) })));
  sbRouter.delete(`/${path}/:id`, h(async (r, u) => { found(await getDb().delete(table).where(mine(r, u)).returning() as any[]); return { ok: true }; }));
}
crud("services", "service", sbServices, service, "name");
crud("deals", "deal", sbDeals, deal, "title", async (u, b) => {
  if (b.leadId && (await getLead(await actorFor(u), b.leadId)).userId !== u) throw err("not_found", "Lead not found", 404);
  if (b.serviceId && !(await getDb().select({ id: sbServices.id }).from(sbServices).where(and(eq(sbServices.id, b.serviceId), eq(sbServices.userId, u))).limit(1)).length) throw err("not_found", "Service not found", 404);
  if (b.stage === "won" && b.closedAt === undefined) b.closedAt = new Date(); // reports count wins by this date
});
crud("team", "member", sbTeamMembers, member, "name");

/* ---------- operations records ---------- */
sbRouter.get("/records", h(async (r, u) => ({ records: await listRecords(u, r.query.kind ? String(r.query.kind) : undefined) })));
sbRouter.post("/invoices", h((r, u) => invoiceCreate(u, r.body), 201));
sbRouter.post("/invoices/:id/payments", h((r, u) => invoicePaid(u, { ...r.body, recordId: String(r.params.id) })));

/* ---------- workflows ---------- */
sbRouter.get("/workflows", h(async () => ({ workflows: SB_PLAYBOOKS.map((p) => ({ code: p.code, name: p.name, description: p.description, steps: (p.steps as { title: string }[]).map((s) => s.title) })) })));
sbRouter.post("/workflows/install", h(async (r, u) => { const b = z.object({ codes: z.array(z.string().max(4)).max(50).optional() }).strict().parse(r.body ?? {}); return { playbooks: await installSbPlaybooks(u, b.codes?.map((c) => c.toUpperCase())) }; }));
sbRouter.post("/workflows/:code/run", h(async (r, u) => {
  const b = z.object({ prompt: z.string().trim().max(8000).default(""), idempotencyKey: z.string().max(120).optional() }).strict().parse(r.body ?? {}), [pb] = await installSbPlaybooks(u, [String(r.params.code).toUpperCase()]);
  if (!pb) throw err("not_found", "Workflow not found", 404);
  const { run, created } = await startWorkflowRun({ userId: u, playbookId: pb.id, input: { source: "sb", prompt: b.prompt }, ...(b.idempotencyKey ? { idempotencyKey: b.idempotencyKey } : {}) });
  return { runId: run.id, status: run.status, created, playbook: pb };
}, 201));

/* ---------- moving leads in and out, outreach ---------- */
sbRouter.post("/leads/outreach", h((r, u) => leadOutreach(u, r.body)));
const COLUMNS = ["name", "email", "phone", "interest", "budget", "source", "stage", "notes", "nextAction", "nextFollowUpAt", "consent", "score", "createdAt"];
sbRouter.get("/leads/export.csv", async (req, res, next) => {
  try {
    const rows = (await listLeads(req.user!, 10_000)).filter((l) => l.userId === req.user!.id).map((l) => leadDto(l));
    res.setHeader("Content-Type", "text/csv; charset=utf-8"); res.setHeader("Content-Disposition", 'attachment; filename="leads.csv"'); res.setHeader("Cache-Control", "private, no-store");
    res.send(toCsv(COLUMNS, rows));
  } catch (e) { next(e); }
});
const ALIAS: Record<string, string> = { "full name": "name", client: "name", customer: "name", "e-mail": "email", mail: "email", mobile: "phone", tel: "phone", telephone: "phone", service: "interest", request: "interest", note: "notes" };
sbRouter.post("/leads/import", h(async (r, u) => {
  const { csv } = z.object({ csv: z.string().min(1).max(1_900_000) }).strict().parse(r.body), rows = parseCsv(csv), actor = await actorFor(u), { timezone } = await getLeadSettings(u), out = { created: 0, duplicates: 0, errors: [] as { row: number; message: string }[] };
  if (!rows.length) throw err("validation_error", "The file needs a header row and at least one lead.");
  if (rows.length > 2000) throw err("too_many_rows", "Import at most 2,000 leads at a time.");
  for (const [i, raw] of rows.entries()) {
    const v: Record<string, string> = {}; for (const [k, x] of Object.entries(raw)) { const key = k.toLowerCase().trim(), to = ALIAS[key] ?? key; if (["name", "email", "phone", "interest", "budget", "source", "stage", "notes"].includes(to) && x) v[to] = x.replace(/^'(?=[=+\-@])/, ""); }
    if (v.phone) v.phone = normalizePhone(v.phone, timezone);
    const p = leadCreateSchema.safeParse({ source: "import", ...v, stage: v.stage ? v.stage.toLowerCase().replace(/[\s-]+/g, "_") : undefined });
    if (!p.success) { out.errors.push({ row: i + 2, message: `${p.error.issues[0]!.path.join(".") || "row"}: ${p.error.issues[0]!.message}` }); continue; }
    if (await findDuplicate(u, p.data.email, p.data.phone)) { out.duplicates++; continue; }
    await createLead(actor, p.data); out.created++;
  }
  return out;
}));
