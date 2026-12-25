import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, playbooks, reDeals, reLeads, reProperties, reTeamMembers, userPreferences, users, workflowRuns } from "../db/schema.js";
import { getOrCreatePreferences } from "./shell.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { aiConfig, aiLimits, env } from "../config/env.js";
import { areaPoint } from "../lib/re-areas.js";
import { AppError, validateBody } from "../middleware/errors.js";

// Real Estate leads. The creating user (broker/agent) owns the lead; the owner can assign it to an
// active team member whose email matches a Helm login. Every change is logged to Activity.
export const reLeadsRouter = Router();

// Canonical stage list (Docs/real estate/lead/lead_chat.md §1.1). Legacy follow_up/negotiation were migrated in 0028.
export const LEAD_STAGES = ["new", "contacting", "contacted", "qualified", "nurturing", "viewing", "offer", "closing", "won", "lost", "dormant"] as const;
export const LEAD_PRIORITIES = ["high", "medium", "low", "unscored"] as const;
export const CONTACT_STATES = ["not_attempted", "attempted", "connected", "no_answer", "invalid", "opted_out"] as const;
export const CONSENT_STATES = ["unknown", "granted", "opted_out"] as const;
export const LEAD_SLA_MINUTES = 5;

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
  assignedUserId: z.string().max(64).nullable().optional(),
  contactState: z.enum(CONTACT_STATES).optional(),
  consent: z.enum(CONSENT_STATES).optional(),
  score: z.number().int().min(0).max(100).nullable().optional(),
  scoreReasons: z.array(z.string().max(300)).max(20).optional(),
  qualification: z.record(z.unknown()).optional(),
  nextAction: z.string().trim().max(300).optional(),
  lostReason: z.string().trim().max(300).optional(),
};
export const leadCreateSchema = z.object(fields).strict();
export const leadUpdateSchema = z.object({ ...fields, name: fields.name.optional() }).strict();
export type LeadCreate = z.infer<typeof leadCreateSchema>;
export type LeadUpdate = z.infer<typeof leadUpdateSchema>;
type LeadRow = typeof reLeads.$inferSelect;
type Actor = { id: string; email: string };

// Score rule from lead_chat.md: >=60 qualified (high), 30-59 nurture (medium), <30 junk (low).
export function priorityForScore(score: number | null | undefined): (typeof LEAD_PRIORITIES)[number] {
  if (score === null || score === undefined) return "unscored";
  return score >= 60 ? "high" : score >= 30 ? "medium" : "low";
}
const digits = (s: string) => s.replace(/\D/g, "");

export function leadDto(r: LeadRow, actorId?: string) {
  return { id: r.id, ownerUserId: r.userId, assignedUserId: r.assignedUserId ?? null, access: actorId && r.userId !== actorId ? "assignee" : "owner",
    name: r.name, email: r.email, phone: r.phone, telegramLinked: Boolean(r.telegramChatId), interest: r.interest, budget: r.budget, source: r.source, stage: r.stage, notes: r.notes,
    priority: r.priority, contactState: r.contactState, consent: r.consent, score: r.score ?? null, scoreReasons: r.scoreReasons, qualification: r.qualification,
    nextAction: r.nextAction, lostReason: r.lostReason, cadence: r.cadence,
    slaDueAt: r.slaDueAt?.toISOString() ?? null, firstResponseAt: r.firstResponseAt?.toISOString() ?? null, lastContactAt: r.lastContactAt?.toISOString() ?? null,
    nextFollowUpAt: r.nextFollowUpAt?.toISOString() ?? null, lastActivityAt: r.lastActivityAt.toISOString(), createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() };
}
export type By = "human" | "ai"; // who made the change: a person (UI/API) or Helm (tools, workflows, cadence)
async function logActivity(userId: string, title: string, detail: string, leadId: string, by: By = "human") {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title, detail, status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead", leadId, by } });
}
const notFound = () => new AppError({ code: "not_found", message: "Lead not found", status: 404, retryable: false });
const rule = (code: string, message: string, details?: unknown) => new AppError({ code, message, status: 400, retryable: false, details });

// Owners whose team lists this actor as an active member (team login link = matching email).
// shortcut: membership is by email match set by the owner, no invite-accept step; add an accept flow before multi-tenant production.
async function memberships(actor: Actor) {
  if (!actor.email) return [];
  const rows = await getDb().select({ userId: reTeamMembers.userId, access: reTeamMembers.access }).from(reTeamMembers)
    .where(and(sql`lower(${reTeamMembers.email}) = lower(${actor.email})`, eq(reTeamMembers.status, "active")));
  return rows.filter((r) => r.userId !== actor.id);
}
async function memberOfOwners(actor: Actor): Promise<string[]> { return [...new Set((await memberships(actor)).map((r) => r.userId))]; }
// Brokers whose whole lead book this user manages (team access "manager").
export async function managedOwners(actor: Actor): Promise<string[]> { return [...new Set((await memberships(actor)).filter((r) => r.access === "manager").map((r) => r.userId))]; }
async function visibleWhere(actor: Actor) {
  const owners = await memberOfOwners(actor), managed = await managedOwners(actor);
  if (!owners.length) return eq(reLeads.userId, actor.id);
  return or(eq(reLeads.userId, actor.id), and(eq(reLeads.assignedUserId, actor.id), inArray(reLeads.userId, owners)), managed.length ? inArray(reLeads.userId, managed) : undefined);
}
export async function listLeads(actor: Actor) {
  return getDb().select().from(reLeads).where(await visibleWhere(actor)).orderBy(desc(reLeads.lastActivityAt)).limit(500);
}
export async function getLead(actor: Actor, id: string) {
  const [row] = await getDb().select().from(reLeads).where(and(eq(reLeads.id, id), await visibleWhere(actor))).limit(1);
  if (!row) throw notFound();
  return row;
}
// Users the owner may assign to: themself + active team members with a matching Helm login.
export async function assignableUsers(ownerId: string) {
  const rows = await getDb().select({ userId: users.id, name: reTeamMembers.name, email: users.email }).from(reTeamMembers)
    .innerJoin(users, sql`lower(${users.email}) = lower(${reTeamMembers.email})`)
    .where(and(eq(reTeamMembers.userId, ownerId), eq(reTeamMembers.status, "active"), sql`${reTeamMembers.email} <> ''`));
  return rows.filter((r) => r.userId !== ownerId);
}
async function checkAssignee(ownerId: string, assignedUserId: string | null | undefined) {
  if (!assignedUserId || assignedUserId === ownerId) return;
  if (!(await assignableUsers(ownerId)).some((u) => u.userId === assignedUserId)) throw rule("invalid_assignee", "Assignee must be an active team member with a Helm login");
}
export async function findDuplicate(ownerId: string, email?: string, phone?: string, exceptId?: string) {
  const e = (email ?? "").trim().toLowerCase(); const p = digits(phone ?? "");
  if (!e && p.length < 7) return null;
  const conds = [e ? sql`lower(${reLeads.email}) = ${e}` : undefined, p.length >= 7 ? sql`regexp_replace(${reLeads.phone}, '\\D', '', 'g') = ${p}` : undefined].filter(Boolean);
  const [row] = await getDb().select().from(reLeads).where(and(eq(reLeads.userId, ownerId), or(...conds), exceptId ? sql`${reLeads.id} <> ${exceptId}` : undefined)).limit(1);
  return row ?? null;
}
// Data rules: lost needs a reason; won needs a linked won deal with value and close date.
async function checkStageRules(lead: { id?: string; lostReason?: string }, stage: string | undefined) {
  if (stage === "lost" && !lead.lostReason?.trim()) throw rule("lost_reason_required", "A lost reason is required to mark a lead lost");
  if (stage === "won") {
    const ok = lead.id && (await getDb().select({ id: reDeals.id }).from(reDeals)
      .where(and(eq(reDeals.leadId, lead.id), eq(reDeals.stage, "won"), sql`${reDeals.valueAed} > 0`, sql`${reDeals.closedAt} is not null`)).limit(1)).length;
    if (!ok) throw rule("won_evidence_required", "Won needs a linked deal marked won with value and close date");
  }
}
function contactSideEffects(set: Record<string, unknown>, prev: LeadRow | null, contactState: string | undefined, now: Date) {
  if (!contactState || contactState === prev?.contactState) return;
  if (contactState !== "not_attempted") { set.lastContactAt = now; if (!prev?.firstResponseAt) set.firstResponseAt = now; }
  if (contactState === "opted_out") set.consent = "opted_out";
}

async function fireRules(ownerId: string, leadId: string, event: (typeof RULE_EVENTS)[number], ctx: Record<string, unknown> = {}) {
  const { runAutomationRules } = await import("../lib/re-lead-tools.js"); // lazy: re-lead-tools imports this module
  return runAutomationRules(ownerId, leadId, event, ctx);
}
// CRM sync is best effort from here: queueing never fails the lead write itself (the job retries delivery).
const crmSync = (ownerId: string, leadId: string, event: "lead.created" | "lead.updated" | "lead.deleted", at: Date) =>
  import("../lib/re-crm-sync.js").then((m) => m.queueCrmSync(ownerId, leadId, event, at)).catch(() => null);
const reread = async (id: string) => (await getDb().select().from(reLeads).where(eq(reLeads.id, id)).limit(1))[0];
// First-response SLA counts business time: outside the send window / work days the clock starts at the next opening.
// shortcut: steps in whole UTC hours, so zones with :30 offsets open at :30 and a 5-minute SLA may end just after closing; use minute steps if that matters.
export function slaDueFrom(now: Date, cfg: { timezone: string; sendStartHour: number; sendEndHour: number; workDays?: number[] }) {
  const days = cfg.workDays?.length ? cfg.workDays : [0, 1, 2, 3, 4, 5, 6];
  const fmt = new Intl.DateTimeFormat("en-US", { hour: "2-digit", hourCycle: "h23", weekday: "short", timeZone: cfg.timezone });
  const open = (d: Date) => { const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value])); const h = Number(p.hour);
    return days.includes(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday)) && h >= cfg.sendStartHour && h < cfg.sendEndHour; };
  let t = now;
  for (let i = 0; i < 24 * 8 && !open(t); i++) t = new Date(Math.floor(t.getTime() / 3_600_000) * 3_600_000 + 3_600_000);
  return new Date(t.getTime() + LEAD_SLA_MINUTES * 60_000);
}
export async function createLead(actor: Actor, b: LeadCreate, by: By = "human", opts: { rules?: boolean } = {}) {
  const dup = await findDuplicate(actor.id, b.email, b.phone);
  if (dup) throw new AppError({ code: "duplicate_lead", message: `Lead already exists: ${dup.name}`, status: 409, retryable: false, details: { existingId: dup.id } });
  await checkAssignee(actor.id, b.assignedUserId);
  await checkStageRules({ lostReason: b.lostReason }, b.stage);
  const now = new Date();
  const set: Record<string, unknown> = {};
  contactSideEffects(set, null, b.contactState, now);
  const [row] = await getDb().insert(reLeads).values({ id: newId("lead"), userId: actor.id, name: b.name, email: b.email ?? "", phone: b.phone ?? "", interest: b.interest ?? "", budget: b.budget ?? "",
    source: b.source ?? "manual", stage: b.stage ?? "new", notes: b.notes ?? "", nextFollowUpAt: b.nextFollowUpAt ? new Date(b.nextFollowUpAt) : null,
    assignedUserId: b.assignedUserId ?? null, contactState: b.contactState ?? "not_attempted", consent: b.consent ?? "unknown", score: b.score ?? null, priority: priorityForScore(b.score),
    scoreReasons: b.scoreReasons ?? [], qualification: b.qualification ?? {}, nextAction: b.nextAction ?? "", lostReason: b.lostReason ?? "",
    slaDueAt: slaDueFrom(now, await getLeadSettings(actor.id)), ...set }).returning();
  await logActivity(actor.id, `New lead · ${row.name}`, row.interest || "Lead added", row.id, by);
  await crmSync(row.userId, row.id, "lead.created", row.updatedAt);
  if (opts.rules !== false && (await fireRules(actor.id, row.id, "lead_created"))) return reread(row.id);
  return row;
}

const ASSIGNEE_FIELDS = new Set(["stage", "notes", "nextFollowUpAt", "contactState", "consent", "score", "scoreReasons", "qualification", "nextAction", "lostReason", "interest", "budget"]);
export async function updateLead(actor: Actor, id: string, b: LeadUpdate, by: By = "human", opts: { rules?: boolean } = {}) {
  const prev = await getLead(actor, id);
  if (prev.userId !== actor.id) {
    const manager = (await managedOwners(actor)).includes(prev.userId); // managers may also reassign; contact details and ownership stay with the broker
    const blocked = Object.keys(b).filter((k) => !ASSIGNEE_FIELDS.has(k) && !(manager && k === "assignedUserId"));
    if (blocked.length) throw new AppError({ code: "forbidden", message: `${manager ? "Manager" : "Assignee"} cannot change: ${blocked.join(", ")}`, status: 403, retryable: false });
  }
  if (b.assignedUserId !== undefined) await checkAssignee(prev.userId, b.assignedUserId);
  if (b.email !== undefined || b.phone !== undefined) {
    const dup = await findDuplicate(prev.userId, b.email ?? prev.email, b.phone ?? prev.phone, prev.id);
    if (dup) throw new AppError({ code: "duplicate_lead", message: `Lead already exists: ${dup.name}`, status: 409, retryable: false, details: { existingId: dup.id } });
  }
  if (b.stage && b.stage !== prev.stage) await checkStageRules({ id: prev.id, lostReason: b.lostReason ?? prev.lostReason }, b.stage);
  const now = new Date();
  const { nextFollowUpAt, ...rest } = b;
  const set: Record<string, unknown> = { ...rest, updatedAt: now, lastActivityAt: now };
  if (nextFollowUpAt !== undefined) set.nextFollowUpAt = nextFollowUpAt ? new Date(nextFollowUpAt) : null;
  if (b.score !== undefined) set.priority = priorityForScore(b.score);
  contactSideEffects(set, prev, b.contactState, now);
  const [row] = await getDb().update(reLeads).set(set).where(eq(reLeads.id, prev.id)).returning();
  await crmSync(row.userId, row.id, "lead.updated", row.updatedAt);
  if (b.stage && b.stage !== prev.stage) await logActivity(prev.userId, `Lead stage · ${row.name}`, `${prev.stage} → ${row.stage}${row.stage === "lost" ? ` (${row.lostReason})` : ""}`, row.id, by);
  if (b.assignedUserId !== undefined && b.assignedUserId !== prev.assignedUserId) await logActivity(prev.userId, `Lead assigned · ${row.name}`, b.assignedUserId ? `to ${b.assignedUserId}` : "unassigned", row.id, by);
  if (opts.rules !== false && b.stage && b.stage !== prev.stage && (await fireRules(prev.userId, row.id, "stage_changed", { stage: row.stage }))) return reread(row.id);
  return row;
}

reLeadsRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const leads = (await listLeads(req.user!)).map((r) => leadDto(r, req.user!.id));
    const now = Date.now();
    const stages = Object.fromEntries(LEAD_STAGES.map((s) => [s, leads.filter((l) => l.stage === s).length]));
    const priorities = Object.fromEntries(LEAD_PRIORITIES.map((p) => [p, leads.filter((l) => l.priority === p).length]));
    const slaBreached = leads.filter((l) => !l.firstResponseAt && l.slaDueAt && Date.parse(l.slaDueAt) < now && !["won", "lost", "dormant"].includes(l.stage)).length;
    res.json({ leads, stats: { total: leads.length, active: leads.filter((l) => !["won", "lost", "dormant"].includes(l.stage)).length, stages, priorities, slaBreached } });
  } catch (e) { next(e); }
});

// CRM hand-off: CSV any CRM can import. Cells starting with = + - @ (phone numbers excepted) are prefixed with ' (spreadsheet formula injection).
const CSV_COLS = ["id", "name", "email", "phone", "source", "stage", "priority", "score", "assignedUserId", "interest", "budget", "consent", "contactState", "nextAction", "nextFollowUpAt", "lostReason", "createdAt", "updatedAt"] as const;
export function csvCell(v: unknown) { let t = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(t) && !/^\+[\d\s()-]+$/.test(t)) t = `'${t}`; return /[",\n\r']/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }
reLeadsRouter.get("/export.csv", requireAuth, async (req, res, next) => {
  try {
    const rows = (await listLeads(req.user!)).map((r) => leadDto(r, req.user!.id) as Record<string, unknown>);
    res.setHeader("Content-Type", "text/csv; charset=utf-8"); res.setHeader("Content-Disposition", `attachment; filename="helm-leads-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send([CSV_COLS.join(","), ...rows.map((r) => CSV_COLS.map((c) => csvCell(r[c])).join(","))].join("\r\n"));
  } catch (e) { next(e); }
});

// CRM import: RFC 4180 CSV (quoted fields, "" escapes, CRLF). Returns rows of cells.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"' && cell === "") q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}
const IMPORT_COLS = ["name", "email", "phone", "source", "interest", "budget", "notes", "consent", "stage", "lostReason"] as const;
reLeadsRouter.post("/import", requireAuth, validateBody(z.object({ csv: z.string().min(1).max(2_000_000) }).strict()), async (req, res, next) => {
  try {
    const { leadEnrich, normalizePhone } = await import("../lib/re-lead-tools.js"); const tz = (await getLeadSettings(req.user!.id)).timezone; // normalised before the duplicate check
    const [head, ...rows] = parseCsv((req.body as { csv: string }).csv.replace(/^\uFEFF/, ""));
    const idx = (head ?? []).map((h) => IMPORT_COLS.find((c) => c.toLowerCase() === h.trim().toLowerCase()) ?? null);
    if (!idx.includes("name")) throw rule("invalid_csv", "CSV needs a header row with at least a name column");
    if (rows.length > 1000) throw rule("too_many_rows", "Import at most 1000 rows at a time");
    const out = { created: 0, duplicates: [] as { row: number; existingId: unknown }[], errors: [] as { row: number; message: string }[] };
    for (const [i, r] of rows.entries()) {
      const rec: Record<string, string> = {}; idx.forEach((c, j) => { const v = (r[j] ?? "").trim(); if (c && v) rec[c] = v; });
      const parsed = leadCreateSchema.safeParse({ source: "import", ...rec, ...(rec.consent ? { consent: rec.consent.toLowerCase() } : {}), ...(rec.stage ? { stage: rec.stage.toLowerCase() } : {}) });
      if (!parsed.success) { out.errors.push({ row: i + 2, message: parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ") }); continue; }
      try { const row = await createLead(req.user!, { ...parsed.data, ...(parsed.data.phone ? { phone: normalizePhone(parsed.data.phone, tz) } : {}) }); await leadEnrich(req.user!.id, { leadId: row.id }); out.created++; }
      catch (e: any) { if (e?.code === "duplicate_lead") out.duplicates.push({ row: i + 2, existingId: e.details?.existingId }); else out.errors.push({ row: i + 2, message: e?.message || "Could not create" }); }
    }
    res.json(out);
  } catch (e) { next(e); }
});
reLeadsRouter.post("/outreach", requireAuth, async (req, res, next) => {
  try { const { leadOutreach } = await import("../lib/re-lead-tools.js"); res.json(await leadOutreach(req.user!.id, req.body)); } catch (e) { next(e); }
});

// Workflow catalog "Save as playbook": installs the A/B catalog playbooks once (idempotent, no copies).
reLeadsRouter.post("/workflows/install", requireAuth, validateBody(z.object({ code: z.string().regex(/^[ABN]\d{1,2}$/) }).strict()), async (req, res, next) => {
  try {
    const savedCodes = async () => new Set((await getDb().select({ code: sql<string>`${playbooks.metadata}->>'leadCatalogCode'` }).from(playbooks)
      .where(and(eq(playbooks.userId, req.user!.id), sql`${playbooks.metadata}->>'leadCatalogCode' is not null`))).map((r) => r.code));
    const code = String(req.body.code), before = await savedCodes();
    const { ensureLeadPlaybooks } = await import("../lib/re-lead-tools.js");
    await ensureLeadPlaybooks(req.user!.id);
    if (!(await savedCodes()).has(code)) throw new AppError({ code: "not_found", message: `Workflow ${code} is not in the catalog`, status: 404, retryable: false });
    res.json({ code, alreadySaved: before.has(code) });
  } catch (e) { next(e); }
});

reLeadsRouter.get("/assignees", requireAuth, async (req, res, next) => {
  try { res.json({ assignees: await assignableUsers(req.user!.id) }); } catch (e) { next(e); }
});

reLeadsRouter.post("/", requireAuth, validateBody(leadCreateSchema), async (req, res, next) => {
  try { res.status(201).json({ lead: leadDto(await createLead(req.user!, req.body as LeadCreate), req.user!.id) }); } catch (e) { next(e); }
});

reLeadsRouter.patch("/:id", requireAuth, validateBody(leadUpdateSchema), async (req, res, next) => {
  try { res.json({ lead: leadDto(await updateLead(req.user!, String(req.params.id), req.body as LeadUpdate), req.user!.id) }); } catch (e) { next(e); }
});

// Human takeover: AI stops messaging this lead on every path (replies, cadence, confirmations) until handed back.
reLeadsRouter.post("/:id/takeover", requireAuth, validateBody(z.object({ aiPaused: z.boolean() }).strict()), async (req, res, next) => {
  try {
    const lead = await getLead(req.user!, String(req.params.id)); const aiPaused = (req.body as { aiPaused: boolean }).aiPaused;
    const [row] = await getDb().update(reLeads).set({ cadence: { ...(lead.cadence as any), aiPaused, pausedReason: aiPaused ? "taken over by a person" : undefined }, updatedAt: new Date() }).where(eq(reLeads.id, lead.id)).returning();
    await logActivity(lead.userId, aiPaused ? `Lead taken over · ${lead.name}` : `Lead handed back to AI · ${lead.name}`, aiPaused ? `${req.user!.email} took over; AI messaging stopped for this lead` : `${req.user!.email} handed the lead back to AI`, lead.id);
    res.json({ lead: leadDto(row, req.user!.id) });
  } catch (e) { next(e); }
});

reLeadsRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const [row] = await getDb().delete(reLeads).where(and(eq(reLeads.id, String(req.params.id)), eq(reLeads.userId, userId))).returning();
    if (!row) throw notFound();
    await logActivity(userId, `Lead removed · ${row.name}`, "", row.id);
    await crmSync(userId, row.id, "lead.deleted", new Date());
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// M33 live voice agent persona; the AI disclosure in the greeting is enforced by the agent, not optional.
export const LIVE_VOICES = ["autumn", "diana", "hannah", "austin", "daniel", "troy"] as const;
export const DEFAULT_LIVE_AGENT = { name: "Sara", voice: "hannah" as string, language: "en" as "en" | "ar", style: "warm" as "warm" | "formal" | "brief",
  greeting: "Hi, thanks for calling. I'm your AI property assistant. How can I help with your property search today?", interruptions: true, maxMinutes: 10, handoffMessage: "Of course, I'll get a colleague to call you back shortly." };
// ---------- Lead automation settings (M4 broker controls; read by guardrails + auto-assign) ----------
// UAE telemarketing rules (Cabinet Resolution 56/2024) allow marketing calls 09:00-18:00 only, so the default stays inside that window.
export const DEFAULT_LEAD_SETTINGS = { timezone: "Asia/Dubai", sendStartHour: 9, sendEndHour: 18, workDays: [0, 1, 2, 3, 4, 5, 6] as number[] /* 0=Sun; business hours = send window on these days */, crmWebhookUrl: null as string | null, crmWebhookSecret: null as string | null, crmProvider: null as null | "hubspot" | "salesforce" | "zoho", maxSendsPer24h: 3, assignMode: "lowest_load" as "lowest_load" | "owner_only", assignRules: [] as { keyword: string; assignedUserId: string }[], whatsappTemplate: null as { name: string; language: string } | null, automationRules: [] as AutomationRule[], liveAgent: DEFAULT_LIVE_AGENT, askBeforeSend: false /* oversight: client-facing messages wait for the owner's OK */ };
export type LeadSettings = typeof DEFAULT_LEAD_SETTINGS;
// M13 owner-defined rules: when <event> [matching] then <action>. Run by Helm (by "ai"), in order, after the built-in logic; rule actions never trigger further rules.
export const RULE_EVENTS = ["lead_created", "stage_changed", "reply_intent"] as const;
export const RULE_ACTIONS = ["assign", "set_stage", "set_next_action", "take_over", "send_message"] as const;
const ruleSchema = z.object({
  id: z.string().trim().min(1).max(40).optional(),
  event: z.enum(RULE_EVENTS),
  match: z.object({ source: z.string().trim().min(1).max(80).optional(), keyword: z.string().trim().min(2).max(60).optional(), stage: z.enum(LEAD_STAGES).optional(),
    intent: z.enum(["handoff", "bought_elsewhere", "not_interested", "viewing", "info", "other"]).optional() }).strict().default({}),
  action: z.enum(RULE_ACTIONS),
  value: z.string().trim().max(500).default(""),
}).strict().superRefine((r, ctx) => {
  const bad = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: ["value"] });
  if (r.action === "set_stage" && !(LEAD_STAGES as readonly string[]).filter((x) => x !== "won" && x !== "lost").includes(r.value)) bad("set_stage needs an open stage (won/lost need evidence/reason)");
  if (r.action === "set_next_action" && r.value.length < 3) bad("set_next_action needs text");
  if (r.action === "send_message" && r.value.length < 10) bad("send_message needs a message of 10+ characters");
  if (r.action === "assign" && !r.value) bad("assign needs a user (or me)");
  if (r.event === "stage_changed" && !r.match.stage) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "stage_changed needs match.stage", path: ["match", "stage"] });
  if (r.event === "reply_intent" && !r.match.intent) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "reply_intent needs match.intent", path: ["match", "intent"] });
});
export type AutomationRule = z.infer<typeof ruleSchema> & { id: string };
const validTz = (tz: string) => { try { new Intl.DateTimeFormat("en-GB", { timeZone: tz }); return true; } catch { return false; } };
const settingsSchema = z.object({
  paused: z.boolean().optional(),
  askBeforeSend: z.boolean().optional(),
  timezone: z.string().trim().max(64).refine(validTz, "Unknown time zone").optional(),
  sendStartHour: z.number().int().min(0).max(23).optional(),
  sendEndHour: z.number().int().min(1).max(24).optional(),
  workDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  crmWebhookUrl: z.string().trim().max(500).nullable().optional(),
  crmProvider: z.enum(["hubspot", "salesforce", "zoho"]).nullable().optional(),
  maxSendsPer24h: z.number().int().min(1).max(20).optional(),
  assignMode: z.enum(["lowest_load", "owner_only"]).optional(),
  assignRules: z.array(z.object({ keyword: z.string().trim().min(2).max(60), assignedUserId: z.string().trim().min(1).max(64) }).strict()).max(20).optional(),
  // Meta-approved template for WhatsApp outside the 24h window; {{1}} = lead first name. The template text must carry the AI disclosure + STOP line (Meta review).
  automationRules: z.array(ruleSchema).max(20).optional(),
  liveAgent: z.object({ name: z.string().trim().min(1).max(40).optional(), voice: z.string().trim().min(2).max(40).optional(), language: z.enum(["en", "ar"]).optional(), style: z.enum(["warm", "formal", "brief"]).optional(),
    greeting: z.string().trim().min(5).max(300).optional(), interruptions: z.boolean().optional(), maxMinutes: z.number().int().min(1).max(30).optional(), handoffMessage: z.string().trim().min(5).max(200).optional() }).strict().optional(),
  whatsappTemplate: z.object({ name: z.string().regex(/^[a-z0-9_]{1,512}$/, "lower-case letters, digits, _"), language: z.string().regex(/^[a-z]{2,3}(_[A-Z]{2})?$/, "e.g. en or en_US") }).strict().nullable().optional(),
}).strict();
export async function getLeadSettings(ownerId: string): Promise<LeadSettings & { paused: boolean }> {
  const p = await getOrCreatePreferences(ownerId);
  const stored = p.leadSettings as Partial<LeadSettings>;
  return { ...DEFAULT_LEAD_SETTINGS, ...stored, liveAgent: { ...DEFAULT_LIVE_AGENT, ...stored.liveAgent }, paused: p.leadAutomationPaused === true };
}
export const reLeadSettingsRouter = Router();
async function settingsPayload(userId: string) {
  const sends = await getDb().select().from(activityEntries)
    .where(and(eq(activityEntries.userId, userId), sql`${activityEntries.metadata}->>'kind' = 're_lead'`, sql`${activityEntries.metadata}->>'send' is not null`))
    .orderBy(desc(activityEntries.createdAt)).limit(20);
  // What can really deliver right now (email still needs the user's own Gmail connection; voice has no provider yet).
  const channels = { email: env.COMPOSIO_API_KEY ? "gmail_connector" : "not_configured", whatsapp: env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID ? "configured" : "not_configured", inboundWhatsapp: env.WHATSAPP_APP_SECRET ? "configured" : "not_configured", voice: env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER ? "configured" : "not_configured", sms: env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER ? "configured" : "not_configured",
    telegram: env.TELEGRAM_BOT_TOKEN ? "configured" : "not_configured", inboundTelegram: !env.TELEGRAM_BOT_TOKEN ? "not_configured" : env.TELEGRAM_WEBHOOK_SECRET ? "webhook" : "polling",
    voiceNotes: env.STT_API_KEY ? "configured" : "not_configured", liveAgent: env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET && env.STT_API_KEY ? "configured" : "not_configured", aiCalls: env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER && env.API_PUBLIC_URL ? "configured" : "not_configured", aiReplies: aiConfig.apiKey ? "configured" : "not_configured", aiFallback: aiLimits.fallbackModel ? "configured" : "not_configured", aiFallbackProvider: aiLimits.fallbackApiKey ? "configured" : "not_configured",
    crm: { hubspot: env.HUBSPOT_TOKEN ? "configured" : "not_configured", salesforce: env.SALESFORCE_TOKEN && env.SALESFORCE_INSTANCE_URL ? "configured" : "not_configured", zoho: env.ZOHO_TOKEN ? "configured" : "not_configured" } };
  const { telegramLink } = await import("../lib/re-lead-tools.js"); // lazy: re-lead-tools imports this module
  return { settings: await getLeadSettings(userId), assignees: await assignableUsers(userId), channels, telegramLink: telegramLink("o", userId),
    recentSends: sends.map((a) => ({ id: a.id, title: a.title, detail: a.detail, send: (a.metadata as any).send, channel: (a.metadata as any).channel ?? null, leadId: (a.metadata as any).leadId, createdAt: a.createdAt.toISOString() })) };
}
reLeadSettingsRouter.get("/", requireAuth, async (req, res, next) => {
  try { res.json(await settingsPayload(req.user!.id)); } catch (e) { next(e); }
});
reLeadSettingsRouter.post("/reset", requireAuth, async (req, res, next) => {
  try {
    await getOrCreatePreferences(req.user!.id);
    await getDb().update(userPreferences).set({ leadSettings: {}, leadAutomationPaused: false, updatedAt: new Date() }).where(eq(userPreferences.userId, req.user!.id));
    await getDb().insert(activityEntries).values({ id: newId("act"), userId: req.user!.id, title: "Lead automation reset to defaults", detail: "", status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead_settings" } } as any);
    res.json(await settingsPayload(req.user!.id));
  } catch (e) { next(e); }
});
// M33: token for a live voice call with the Helm agent (browser mic); leadId ties the call to a lead's timeline.
reLeadSettingsRouter.post("/live-session", requireAuth, validateBody(z.object({ leadId: z.string().trim().min(1).max(64).optional() }).strict()), async (req, res, next) => {
  try { const { liveSession } = await import("../lib/re-live.js"); res.json(await liveSession(req.user!.id, req.user!.name || "Caller", req.body.leadId)); } catch (e) { next(e); }
});
// Run due follow-ups now for the caller's own leads (the worker also runs them every minute).
reLeadSettingsRouter.post("/run-follow-ups", requireAuth, async (req, res, next) => {
  try { const { processEmailReplies, runLeadCadence } = await import("../lib/re-lead-tools.js"); const inbound = await processEmailReplies(new Date(), req.user!.id); res.json({ ...(await runLeadCadence(new Date(), req.user!.id)), ...inbound }); } catch (e) { next(e); }
});
reLeadSettingsRouter.patch("/", requireAuth, validateBody(settingsSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id; const { paused, ...b } = req.body as z.infer<typeof settingsSchema>;
    if (b.assignRules) b.assignRules = b.assignRules.map((r) => (r.assignedUserId === "me" ? { ...r, assignedUserId: userId } : r));
    if (b.automationRules) {
      b.automationRules = b.automationRules.map((r) => ({ ...r, id: r.id || newId("rule"), value: r.action === "assign" && r.value === "me" ? userId : r.value }));
      const ok = new Set([userId, ...(await assignableUsers(userId)).map((u) => u.userId)]);
      const bad = b.automationRules.filter((r) => r.action === "assign" && !ok.has(r.value));
      if (bad.length) throw rule("invalid_assignee", "Rule assignee must be you or an active team member with a Helm login", { bad });
    }
    const cur = await getLeadSettings(userId);
    const { paused: _p, ...curStored } = cur;
    const merged = { ...curStored, ...b, ...(b.liveAgent ? { liveAgent: { ...curStored.liveAgent, ...b.liveAgent } } : {}) };
    if (b.crmWebhookUrl) { const { crmUrlProblem, newCrmSecret } = await import("../lib/re-crm-sync.js"); const bad = crmUrlProblem(b.crmWebhookUrl);
      if (bad) throw rule("invalid_crm_url", `CRM webhook URL ${bad}`); if (!merged.crmWebhookSecret) merged.crmWebhookSecret = newCrmSecret(); }
    if (b.crmWebhookUrl === null) merged.crmWebhookSecret = null;
    if (merged.sendStartHour >= merged.sendEndHour) throw rule("invalid_send_window", "Send window start must be before end");
    if (b.assignRules?.length) {
      const ok = new Set([userId, ...(await assignableUsers(userId)).map((u) => u.userId)]);
      const bad = b.assignRules.filter((r) => !ok.has(r.assignedUserId));
      if (bad.length) throw rule("invalid_assignee", "Rule assignee must be you or an active team member with a Helm login", { bad });
    }
    await getDb().update(userPreferences).set({ leadSettings: merged, ...(paused !== undefined ? { leadAutomationPaused: paused } : {}), updatedAt: new Date() }).where(eq(userPreferences.userId, userId));
    if (paused !== undefined && paused !== cur.paused) await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: paused ? "Lead automation paused" : "Lead automation resumed", detail: "Kill switch", status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead_settings" } } as any);
    res.json(await settingsPayload(userId));
  } catch (e) { next(e); }
});

// ---------- Sales dashboard (M7): funnel, speed-to-lead, AI vs human, sources, team, lead workflow runs ----------
export const reAnalyticsRouter = Router();
const median = (xs: number[]) => { if (!xs.length) return null; const v = [...xs].sort((a, b) => a - b); const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
reAnalyticsRouter.get("/", requireAuth, async (req, res, next) => {
  try { res.json(await leadAnalytics(req.user!, Number(req.query.days) || 30)); } catch (e) { next(e); }
});
// M31 god's-eye map: broker workspace only, the caller's own book.
const mapQuery = z.object({ stage: z.enum(["open", "all", ...LEAD_STAGES]).optional(), owner: z.string().max(64).optional(), sla: z.enum(["breached", "all"]).optional(), days: z.coerce.number().int().min(1).max(30).optional() });
reAnalyticsRouter.get("/map", requireAuth, async (req, res, next) => {
  try {
    const q = mapQuery.safeParse(req.query); if (!q.success) throw new AppError({ code: "validation_error", message: "Invalid map filters", status: 400, retryable: false });
    const { assertBroker, godsEyeMap } = await import("../lib/re-map.js"); // lazy: re-map imports this module
    await assertBroker(req.user!.id); res.json(await godsEyeMap(req.user!.id, q.data as any));
  } catch (e) { next(e); }
});
export async function leadAnalytics(me: Actor, daysIn: number) {
    const days = Math.min(365, Math.max(1, daysIn || 30));
    const since = new Date(Date.now() - days * 86_400_000); const now = Date.now();
    const all = await listLeads(me); const recent = all.filter((l) => l.createdAt >= since);
    const funnel = Object.fromEntries(LEAD_STAGES.map((st) => [st, all.filter((l) => l.stage === st).length]));
    const won = recent.filter((l) => l.stage === "won").length;
    const responses = recent.filter((l) => l.firstResponseAt).map((l) => (l.firstResponseAt!.getTime() - l.createdAt.getTime()) / 60_000);
    const acts = await getDb().select({ metadata: activityEntries.metadata, createdAt: activityEntries.createdAt }).from(activityEntries)
      .where(and(eq(activityEntries.userId, me.id), sql`${activityEntries.metadata}->>'kind' = 're_lead'`, sql`${activityEntries.createdAt} >= ${since}`));
    const by = (who: string) => acts.filter((a) => ((a.metadata as any).by ?? "human") === who).length;
    const sends: Record<string, number> = {};
    for (const a of acts) { const st = (a.metadata as any).send; if (st) sends[st] = (sends[st] ?? 0) + 1; }
    const sources = [...new Set(recent.map((l) => l.source || "unknown"))].map((src) => ({ source: src, leads: recent.filter((l) => (l.source || "unknown") === src).length, won: recent.filter((l) => (l.source || "unknown") === src && l.stage === "won").length })).sort((a, b) => b.leads - a.leads);
    const members = [{ userId: me.id, name: "Me" }, ...(await assignableUsers(me.id)).map((u) => ({ userId: u.userId, name: u.name }))];
    const team = members.map((m) => { const mine = all.filter((l) => l.userId === me.id && (l.assignedUserId ?? me.id) === m.userId); return { ...m, assigned: mine.length, active: mine.filter((l) => !["won", "lost", "dormant"].includes(l.stage)).length, won: mine.filter((l) => l.stage === "won").length }; });
    const runs = await getDb().select({ status: workflowRuns.status }).from(workflowRuns).innerJoin(playbooks, eq(playbooks.id, workflowRuns.playbookId))
      .where(and(eq(workflowRuns.userId, me.id), sql`${playbooks.metadata}->>'leadCatalogCode' is not null`, sql`${workflowRuns.createdAt} >= ${since}`));
    // M12 receipts: Meta delivered/read/failed callbacks for messages sent in the period.
    const rcpt = await getDb().execute(sql`select a.event, count(*)::int as n from action_audits a join actions x on x.id = a.action_id where x.user_id = ${me.id} and a.event like 'provider.%' and a.created_at >= ${since} group by a.event`);
    const delivery = Object.fromEntries(((rcpt as any).rows ?? rcpt).map((r: any) => [String(r.event).replace("provider.", ""), r.n]));
    // M14 trends: weekly buckets (Monday UTC) across the period, max 26.
    const weekOf = (d: Date) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
    const weeks: string[] = []; for (let t = new Date(Math.max(since.getTime(), now - 26 * 7 * 86_400_000)); weekOf(t) <= weekOf(new Date(now)); t = new Date(t.getTime() + 7 * 86_400_000)) if (!weeks.includes(weekOf(t))) weeks.push(weekOf(t));
    const wonDeals = await getDb().select().from(reDeals).where(and(eq(reDeals.userId, me.id), eq(reDeals.stage, "won"), sql`${reDeals.closedAt} >= ${since}`));
    const trends = weeks.map((w) => ({ week: w, leads: recent.filter((l) => weekOf(l.createdAt) === w).length, won: wonDeals.filter((d) => d.closedAt && weekOf(d.closedAt) === w).length,
      aiActions: acts.filter((a) => weekOf(a.createdAt) === w && ((a.metadata as any).by ?? "human") === "ai").length, humanActions: acts.filter((a) => weekOf(a.createdAt) === w && ((a.metadata as any).by ?? "human") === "human").length,
      sent: acts.filter((a) => weekOf(a.createdAt) === w && (a.metadata as any).send === "sent").length }));
    // Revenue: won deals closed in the period; "AI-touched" = the deal's lead had any Helm (by ai) action, ever.
    const leadIds = wonDeals.map((d) => d.leadId).filter(Boolean) as string[];
    const touched = new Set(leadIds.length ? (await getDb().select({ leadId: sql<string>`${activityEntries.metadata}->>'leadId'` }).from(activityEntries)
      .where(and(eq(activityEntries.userId, me.id), sql`${activityEntries.metadata}->>'by' = 'ai'`, sql`${activityEntries.metadata}->>'leadId' in (${sql.join(leadIds.map((id) => sql`${id}`), sql`, `)})`))).map((r) => r.leadId) : []);
    const sum = (ds: typeof wonDeals) => ds.reduce((t, d) => t + (d.valueAed ?? 0), 0);
    const aiDeals = wonDeals.filter((d) => d.leadId && touched.has(d.leadId));
    // M22 broker area view: per listing area, stock vs open demand vs deals (areas come from the owner's own listings; no geocoding/map tiles).
    const props = await getDb().select({ id: reProperties.id, area: reProperties.area, status: reProperties.status }).from(reProperties).where(eq(reProperties.userId, me.id)).limit(2000);
    const dealRows = await getDb().select({ propertyId: reDeals.propertyId, stage: reDeals.stage }).from(reDeals).where(eq(reDeals.userId, me.id)).limit(5000);
    const openLeads = all.filter((l) => l.userId === me.id && !["won", "lost", "dormant"].includes(l.stage));
    const areas = [...new Set(props.map((p) => p.area.trim()).filter(Boolean))].map((area) => {
      const ids = new Set(props.filter((p) => p.area.trim() === area).map((p) => p.id)); const key = area.toLowerCase();
      const ds = dealRows.filter((d) => d.propertyId && ids.has(d.propertyId));
      return { area, point: areaPoint(area), listings: ids.size, available: props.filter((p) => ids.has(p.id) && p.status === "available").length,
        activeLeads: openLeads.filter((l) => `${l.interest} ${l.notes}`.toLowerCase().includes(key)).length,
        openDeals: ds.filter((d) => !["won", "lost"].includes(d.stage)).length, wonDeals: ds.filter((d) => d.stage === "won").length };
    }).sort((x, y) => y.activeLeads - x.activeLeads || y.listings - x.listings).slice(0, 12);
    const revenue = { wonDeals: wonDeals.length, wonValueAed: sum(wonDeals), aiTouchedDeals: aiDeals.length, aiTouchedValueAed: sum(aiDeals), aiTouchedShare: wonDeals.length ? aiDeals.length / wonDeals.length : null };
    return { days, leads: { created: recent.length, won, conversionRate: recent.length ? won / recent.length : null, active: all.filter((l) => !["won", "lost", "dormant"].includes(l.stage)).length },
      funnel, areas, map: { tileUrl: env.MAP_TILE_URL || null, attribution: env.MAP_TILE_ATTRIBUTION },
      speedToLead: { responded: responses.length, medianMinutes: median(responses), withinSlaRate: responses.length ? responses.filter((m) => m <= LEAD_SLA_MINUTES).length / responses.length : null,
        openBreaches: all.filter((l) => !l.firstResponseAt && l.slaDueAt && l.slaDueAt.getTime() < now && !["won", "lost", "dormant"].includes(l.stage)).length },
      aiVsHuman: { aiActions: by("ai"), humanActions: by("human"), sends },
      workflows: { runs: runs.length, succeeded: runs.filter((r) => r.status === "succeeded").length, failed: runs.filter((r) => r.status === "failed").length },
      sources, team, delivery, trends, revenue };
}
