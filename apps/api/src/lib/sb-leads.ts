import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, actions, playbooks, reLeads, sbDeals, sbTeamMembers, userPreferences, users, workflowRuns } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { getOrCreatePreferences } from "../routes/shell.js";
import { newId } from "./ids.js";

// Small Business lead model: who may see and change a lead, first-response target, settings and analytics.
// The account that created a lead owns it; the owner may assign it to an active team member with a Helm login.
export const LEAD_STAGES = ["new", "qualified", "follow_up", "viewing", "negotiation", "won", "lost"] as const; // the screens show viewing as Meeting and negotiation as Proposal
export const CONTACT_STATES = ["not_attempted", "attempted", "connected", "no_answer", "invalid"] as const;
export const LEAD_SLA_MINUTES = 5;
export const DAY = 86_400_000;
export type Lead = typeof reLeads.$inferSelect;
export type Actor = { id: string; email: string; name: string };
export type By = "human" | "ai"; // a person on a screen or the API, or Helm (tools, workflows, cadence)
export const isOpen = (l: { stage: string }) => l.stage !== "won" && l.stage !== "lost";
export const optedOut = (l: Lead) => Boolean(l.contactOptOutAt);
export const err = (code: string, message: string, status = 400, details?: unknown) => new AppError({ code, message, status, retryable: false, details });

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
  consent: z.enum(["unknown", "granted", "opted_out"]).optional(),
  nextAction: z.string().trim().max(300).optional(),
  lostReason: z.string().trim().max(300).optional(),
};
export const leadCreateSchema = z.object(fields).strict();
export const leadUpdateSchema = z.object({ ...fields, name: fields.name.optional() }).strict();
export type LeadPatch = z.infer<typeof leadUpdateSchema> & { score?: number; scoreReasons?: string[]; qualification?: Record<string, any>; cadence?: Lead["cadence"] };

const iso = (d: Date | null) => d?.toISOString() ?? null;
export function leadDto(r: Lead, viewerId = r.userId) {
  return { id: r.id, name: r.name, email: r.email, phone: r.phone, interest: r.interest, budget: r.budget, source: r.source, stage: r.stage, notes: r.notes,
    nextFollowUpAt: iso(r.nextFollowUpAt), lastActivityAt: r.lastActivityAt.toISOString(), createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
    access: r.userId === viewerId ? "owner" : "assignee", assignedUserId: r.assignedUserId, priority: r.priority, score: r.score, scoreReasons: r.scoreReasons, qualification: r.qualification,
    contactState: r.contactState, consent: optedOut(r) ? "opted_out" : r.consent, nextAction: r.nextAction, lostReason: r.lostReason, cadence: r.cadence, telegramLinked: Boolean(r.telegramChatId),
    slaDueAt: iso(r.slaDueAt), firstResponseAt: iso(r.firstResponseAt), lastContactAt: iso(r.lastContactAt) };
}
export async function logLead(userId: string, leadId: string, title: string, detail = "", extra: Record<string, unknown> = {}, status = "info") {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: title.slice(0, 300), detail: detail.slice(0, 8000), status, taskId: null, actionId: null, metadata: { kind: "re_lead", leadId, by: "ai", ...extra } });
}
export async function actorFor(userId: string): Promise<Actor> {
  const [u] = await getDb().select({ id: users.id, email: users.email, name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw err("not_found", "User not found", 404);
  return u;
}

/* ---------- access ---------- */
// shortcut: membership = the email the owner typed matches a Helm login; add an invite-accept step before opening sign-up to strangers.
async function memberships(actor: Pick<Actor, "id" | "email">) {
  const rows = actor.email ? await getDb().select({ ownerId: sbTeamMembers.userId, access: sbTeamMembers.access }).from(sbTeamMembers).where(and(sql`lower(${sbTeamMembers.email}) = lower(${actor.email})`, eq(sbTeamMembers.status, "active"))) : [];
  return rows.filter((r) => r.ownerId !== actor.id);
}
export async function managesFor(actor: Pick<Actor, "id" | "email">, ownerId: string) { return (await memberships(actor)).some((m) => m.ownerId === ownerId && m.access === "manager"); }
async function visible(actor: Pick<Actor, "id" | "email">) {
  const ms = await memberships(actor), owners = ms.map((m) => m.ownerId), managed = ms.filter((m) => m.access === "manager").map((m) => m.ownerId);
  if (!owners.length) return eq(reLeads.userId, actor.id);
  return or(eq(reLeads.userId, actor.id), and(eq(reLeads.assignedUserId, actor.id), inArray(reLeads.userId, owners)), managed.length ? inArray(reLeads.userId, managed) : undefined);
}
export async function listLeads(actor: Pick<Actor, "id" | "email">, limit = 500) { return getDb().select().from(reLeads).where(await visible(actor)).orderBy(desc(reLeads.lastActivityAt)).limit(limit); }
export async function getLead(actor: Pick<Actor, "id" | "email">, id: string) {
  const [row] = await getDb().select().from(reLeads).where(and(eq(reLeads.id, id), await visible(actor))).limit(1);
  if (!row) throw err("not_found", "Lead not found", 404);
  return row;
}
/** Active team members who have a Helm login. */
export async function assignableUsers(ownerId: string) {
  const rows = await getDb().select({ userId: users.id, name: sbTeamMembers.name, email: users.email }).from(sbTeamMembers).innerJoin(users, sql`lower(${users.email}) = lower(${sbTeamMembers.email})`).where(and(eq(sbTeamMembers.userId, ownerId), eq(sbTeamMembers.status, "active")));
  return rows.filter((r) => r.userId !== ownerId);
}
async function checkAssignee(ownerId: string, id: string | null | undefined) {
  if (id && id !== ownerId && !(await assignableUsers(ownerId)).some((u) => u.userId === id)) throw err("invalid_assignee", "Choose an active team member who has a Helm login");
}
export async function findDuplicate(ownerId: string, email = "", phone = "", exceptId?: string) {
  const e = email.trim().toLowerCase(), p = phone.replace(/\D/g, "").replace(/^00/, "");
  const match = or(e ? sql`lower(${reLeads.email}) = ${e}` : undefined, p.length >= 7 ? sql`regexp_replace(regexp_replace(${reLeads.phone}, '[^0-9]', '', 'g'), '^00', '') = ${p}` : undefined);
  if (!match) return null;
  const [row] = await getDb().select().from(reLeads).where(and(eq(reLeads.userId, ownerId), match, sql`${reLeads.qualification}->>'mergedInto' is null`, exceptId ? sql`${reLeads.id} <> ${exceptId}` : undefined)).orderBy(reLeads.createdAt).limit(1);
  return row ?? null;
}

/* ---------- write ---------- */
export const priorityFor = (score: number | null | undefined) => (score == null ? "unscored" : score >= 60 ? "high" : score >= 30 ? "medium" : "low");
// The first-response clock runs in working hours only. shortcut: whole-hour steps, so half-hour time zones open up to 30 minutes late; use minute steps if that matters.
export function slaDueFrom(now: Date, cfg: Pick<LeadSettings, "timezone" | "sendStartHour" | "sendEndHour" | "workDays">) {
  let t = now;
  for (let i = 0; i < 24 * 8 && !inWindow(t, cfg); i++) t = new Date(Math.floor(t.getTime() / 3_600_000) * 3_600_000 + 3_600_000);
  return new Date(t.getTime() + LEAD_SLA_MINUTES * 60_000);
}
export function inWindow(d: Date, cfg: Pick<LeadSettings, "timezone" | "sendStartHour" | "sendEndHour" | "workDays">) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { hour: "2-digit", hourCycle: "h23", weekday: "short", timeZone: cfg.timezone }).formatToParts(d).map((x) => [x.type, x.value]));
  return cfg.workDays.includes(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday!)) && Number(p.hour) >= cfg.sendStartHour && Number(p.hour) < cfg.sendEndHour;
}
function toColumns(b: LeadPatch, prev: Lead | null, now: Date) {
  const { nextFollowUpAt, consent, ...rest } = b;
  const set: Partial<typeof reLeads.$inferInsert> = { ...rest };
  if (nextFollowUpAt !== undefined) set.nextFollowUpAt = nextFollowUpAt ? new Date(nextFollowUpAt) : null;
  if (consent === "opted_out") Object.assign(set, { contactOptOutAt: prev?.contactOptOutAt ?? now, nextFollowUpAt: null });
  else if (consent) Object.assign(set, { consent, contactOptOutAt: null });
  if (b.score !== undefined) set.priority = priorityFor(b.score);
  if (b.contactState && b.contactState !== "not_attempted" && b.contactState !== prev?.contactState) { set.lastContactAt = now; if (!prev?.firstResponseAt) set.firstResponseAt = now; }
  return set;
}
// Lazy: the tools module imports this one.
const fireRules = async (ownerId: string, leadId: string, event: string, ctx: { stage?: string } = {}) => (await import("./sb-lead-tools.js")).runAutomationRules(ownerId, leadId, event, ctx);
const reread = async (id: string) => (await getDb().select().from(reLeads).where(eq(reLeads.id, id)).limit(1))[0]!;

export async function createLead(actor: Actor, b: z.infer<typeof leadCreateSchema>, by: By = "human") {
  await checkAssignee(actor.id, b.assignedUserId);
  const now = new Date();
  const [row] = await getDb().insert(reLeads).values({ source: "manual", ...toColumns(b, null, now), id: newId("lead"), userId: actor.id, name: b.name, slaDueAt: slaDueFrom(now, await getLeadSettings(actor.id)) }).returning();
  await logLead(actor.id, row!.id, `New lead · ${row!.name}`, row!.interest || "Lead added", { by });
  return (await fireRules(actor.id, row!.id, "lead_created")) ? reread(row!.id) : row!;
}
const ASSIGNEE_FIELDS = new Set(["stage", "notes", "nextFollowUpAt", "contactState", "consent", "score", "scoreReasons", "qualification", "nextAction", "lostReason", "interest", "budget", "cadence"]);
export async function updateLead(actor: Pick<Actor, "id" | "email">, id: string, b: LeadPatch, by: By = "human", opts: { rules?: boolean } = {}) {
  const prev = await getLead(actor, id);
  if (prev.userId !== actor.id) {
    const manager = await managesFor(actor, prev.userId);
    const refused = Object.entries(b).filter(([k, v]) => v !== (prev as any)[k] && !ASSIGNEE_FIELDS.has(k) && !(manager && k === "assignedUserId")).map(([k]) => k); // the edit form resends unchanged fields
    if (refused.length) throw err("forbidden", `Only the lead's owner can change: ${refused.join(", ")}`, 403);
  }
  if (b.assignedUserId !== undefined) await checkAssignee(prev.userId, b.assignedUserId);
  const moved = b.stage !== undefined && b.stage !== prev.stage;
  if (moved && by === "ai") { // a person may close a lead on the screen; Helm needs the reason or the closed deal
    if (b.stage === "lost" && !(b.lostReason ?? prev.lostReason).trim()) throw err("lost_reason_required", "A reason is needed to mark a lead lost");
    if (b.stage === "won" && !(await getDb().select({ id: sbDeals.id }).from(sbDeals).where(and(eq(sbDeals.leadId, prev.id), eq(sbDeals.stage, "won"), sql`${sbDeals.value} > 0`, sql`${sbDeals.closedAt} is not null`)).limit(1)).length) throw err("won_evidence_required", "Record the closed deal with its value first");
  }
  const now = new Date();
  const [row] = await getDb().update(reLeads).set({ ...toColumns(b, prev, now), updatedAt: now, lastActivityAt: now }).where(eq(reLeads.id, prev.id)).returning();
  if (moved) await logLead(prev.userId, prev.id, `Lead stage · ${row!.name}`, `${prev.stage} → ${row!.stage}${row!.stage === "lost" && row!.lostReason ? ` (${row!.lostReason})` : ""}`, { by });
  if (b.assignedUserId !== undefined && b.assignedUserId !== prev.assignedUserId) await logLead(prev.userId, prev.id, `Lead assigned · ${row!.name}`, b.assignedUserId ? `to ${(await actorFor(b.assignedUserId)).name}` : "back to the owner", { by, assignedTo: b.assignedUserId });
  if (moved && opts.rules !== false && (await fireRules(prev.userId, prev.id, "stage_changed", { stage: row!.stage }))) return reread(prev.id);
  return row!;
}
/** Merge keys into the lead's cadence state (AI pause, follow-up step). */
export async function patchCadence(id: string, patch: Lead["cadence"]) {
  await getDb().update(reLeads).set({ cadence: sql`${reLeads.cadence} || ${JSON.stringify(patch)}::jsonb`, updatedAt: new Date() }).where(eq(reLeads.id, id));
}

/* ---------- settings ---------- */
export const RULE_EVENTS = ["lead_created", "stage_changed", "reply_intent"] as const;
export const RULE_ACTIONS = ["assign", "set_stage", "set_next_action", "take_over", "draft_message"] as const;
export const INTENTS = ["escalate", "handoff", "chose_other", "not_interested", "meeting", "info", "other"] as const;
const ruleSchema = z.object({
  id: z.string().trim().min(1).max(40).optional(), event: z.enum(RULE_EVENTS),
  match: z.object({ source: z.string().trim().min(1).max(80).optional(), keyword: z.string().trim().min(2).max(60).optional(), stage: z.enum(LEAD_STAGES).optional(), intent: z.enum(INTENTS).optional() }).strict().default({}),
  action: z.enum(RULE_ACTIONS), value: z.string().trim().max(500).default(""),
}).strict().superRefine((r, ctx) => {
  const bad = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: ["value"] });
  if (r.action === "set_stage" && (!(LEAD_STAGES as readonly string[]).includes(r.value) || !isOpen({ stage: r.value }))) bad("set_stage needs an open stage; won and lost need a person");
  if (r.action === "set_next_action" && r.value.length < 3) bad("set_next_action needs text");
  if (r.action === "draft_message" && r.value.length < 10) bad("draft_message needs a message of 10 or more characters");
  if (r.action === "assign" && !r.value) bad("assign needs a team member's user id");
  if (r.event === "stage_changed" && !r.match.stage) bad("stage_changed needs match.stage");
  if (r.event === "reply_intent" && !r.match.intent) bad("reply_intent needs match.intent");
});
export type AutomationRule = z.infer<typeof ruleSchema>;
const validTz = (tz: string) => { try { new Intl.DateTimeFormat("en-GB", { timeZone: tz }); return true; } catch { return false; } };
const liveAgent = { name: z.string().trim().min(1).max(40), voice: z.string().trim().min(2).max(40), language: z.string().regex(/^[a-z]{2}$/), style: z.enum(["warm", "formal", "brief"]), greeting: z.string().trim().min(5).max(300), interruptions: z.boolean(), maxMinutes: z.number().int().min(1).max(30), handoffMessage: z.string().trim().min(5).max(200) };
const settingsFields = z.object({
  timezone: z.string().trim().max(64).refine(validTz, "Unknown time zone"),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, "Use a 3-letter code such as USD"),
  taxPct: z.number().min(0).max(100),
  sendStartHour: z.number().int().min(0).max(23), sendEndHour: z.number().int().min(1).max(24),
  workDays: z.array(z.number().int().min(0).max(6)).min(1).max(7), // 0 = Sunday
  maxDraftsPer24h: z.number().int().min(1).max(20),
  draftReplies: z.boolean(),
  assignMode: z.enum(["lowest_load", "owner_only"]),
  assignRules: z.array(z.object({ keyword: z.string().trim().min(2).max(60), assignedUserId: z.string().trim().min(1).max(64) }).strict()).max(20),
  automationRules: z.array(ruleSchema).max(20),
  // Meta-approved template for WhatsApp outside the 24-hour window; {{1}} is the client's first name.
  whatsappTemplate: z.object({ name: z.string().regex(/^[a-z0-9_]{1,512}$/, "lower-case letters, digits and _"), language: z.string().regex(/^[a-z]{2,3}(_[A-Z]{2})?$/, "e.g. en or en_US") }).strict().nullable(),
  serviceAreas: z.array(z.object({ name: z.string().trim().min(2).max(80), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict()).max(200),
  liveAgent: z.object(liveAgent).strict(),
}).strict();
export type LeadSettings = z.infer<typeof settingsFields>;
export const DEFAULT_SETTINGS: LeadSettings = { timezone: "UTC", currency: "USD", taxPct: 0, sendStartHour: 8, sendEndHour: 20, workDays: [1, 2, 3, 4, 5], maxDraftsPer24h: 3, draftReplies: true, assignMode: "lowest_load", assignRules: [], automationRules: [], whatsappTemplate: null, serviceAreas: [],
  liveAgent: { name: "Sara", voice: "hannah", language: "en", style: "warm", greeting: "Hi, thanks for calling. I'm an AI assistant. How can I help you today?", interruptions: true, maxMinutes: 10, handoffMessage: "Of course, a colleague will call you back shortly." } };
const settingsPatch = settingsFields.extend({ liveAgent: z.object(liveAgent).partial().strict() }).partial().extend({ paused: z.boolean().optional() }).strict();

export async function getLeadSettings(ownerId: string): Promise<LeadSettings & { paused: boolean; pausedUntil?: string }> {
  const p = await getOrCreatePreferences(ownerId), stored = p.leadSettings as Partial<LeadSettings> & { pausedUntil?: string };
  return { ...DEFAULT_SETTINGS, ...stored, liveAgent: { ...DEFAULT_SETTINGS.liveAgent, ...stored.liveAgent }, paused: p.leadAutomationPaused };
}
export async function saveLeadSettings(userId: string, input: unknown) {
  const { paused, ...b } = settingsPatch.parse(input), cur = await getLeadSettings(userId), next = { ...cur, ...b };
  if (next.sendStartHour >= next.sendEndHour) throw err("invalid_window", "The start hour must be before the end hour");
  for (const id of [...(b.assignRules ?? []).map((r) => r.assignedUserId), ...(b.automationRules ?? []).filter((r) => r.action === "assign").map((r) => r.value)]) await checkAssignee(userId, id);
  const patch = { ...b, ...(b.liveAgent ? { liveAgent: { ...cur.liveAgent, ...b.liveAgent } } : {}), ...(b.automationRules ? { automationRules: b.automationRules.map((r) => ({ ...r, id: r.id ?? newId("rule") })) } : {}) };
  await getDb().update(userPreferences).set({ leadSettings: sql`(${userPreferences.leadSettings} || ${JSON.stringify(patch)}::jsonb) ${paused === undefined ? sql`` : sql`- 'pausedUntil'`}`, ...(paused === undefined ? {} : { leadAutomationPaused: paused }), updatedAt: new Date() }).where(eq(userPreferences.userId, userId));
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: paused === undefined ? "Lead settings changed" : paused ? "Lead automation paused" : "Lead automation resumed", detail: Object.keys(b).join(", "), status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead_settings", by: "human" } });
  return getLeadSettings(userId);
}
export const money = (n: number | null | undefined, currency: string) => (n == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n));

/* ---------- analytics ---------- */
const CLIENT_KINDS = ["email.send", "message.send", "call.start", "call.ai", "crm.sync"];
export async function leadAnalytics(userId: string, daysIn = 30) {
  const actor = await actorFor(userId), db = getDb(), days = Math.min(365, Math.max(1, Math.round(daysIn) || 30)), now = Date.now(), since = new Date(now - days * DAY);
  const all = (await listLeads(actor, 5000)).filter((l) => l.userId === userId), recent = all.filter((l) => l.createdAt >= since), { currency } = await getLeadSettings(userId);
  const acts = await db.select({ metadata: activityEntries.metadata, createdAt: activityEntries.createdAt }).from(activityEntries).where(and(eq(activityEntries.userId, userId), sql`${activityEntries.metadata}->>'kind' = 're_lead'`, sql`${activityEntries.createdAt} >= ${since}`));
  const byAi = (a: { metadata: unknown }) => (a.metadata as any).by === "ai";
  const sent = await db.select({ status: actions.status, createdAt: actions.createdAt }).from(actions).where(and(eq(actions.userId, userId), inArray(actions.kind, CLIENT_KINDS), sql`${actions.data}->>'leadId' is not null`, sql`${actions.createdAt} >= ${since}`));
  const receipts: any = await db.execute(sql`select a.event, count(*)::int n from action_audits a where a.user_id = ${userId} and a.event like 'provider.%' and a.created_at >= ${since} group by a.event`);
  const runs = await db.select({ status: workflowRuns.status }).from(workflowRuns).innerJoin(playbooks, eq(playbooks.id, workflowRuns.playbookId)).where(and(eq(workflowRuns.userId, userId), sql`${playbooks.metadata}->>'sbCode' is not null`, sql`${workflowRuns.createdAt} >= ${since}`));
  const wonDeals = await db.select().from(sbDeals).where(and(eq(sbDeals.userId, userId), eq(sbDeals.stage, "won"), sql`${sbDeals.closedAt} >= ${since}`));
  const ids = wonDeals.map((d) => d.leadId).filter(Boolean) as string[];
  const touched = new Set(ids.length ? (await db.select({ id: sql<string>`${activityEntries.metadata}->>'leadId'` }).from(activityEntries).where(and(eq(activityEntries.userId, userId), sql`${activityEntries.metadata}->>'by' = 'ai'`, inArray(sql`${activityEntries.metadata}->>'leadId'`, ids)))).map((r) => r.id) : []);
  const sum = (ds: typeof wonDeals) => ds.reduce((t, d) => t + (d.value ?? 0), 0), aiDeals = wonDeals.filter((d) => d.leadId && touched.has(d.leadId));
  const mins = recent.filter((l) => l.firstResponseAt).map((l) => (l.firstResponseAt!.getTime() - l.createdAt.getTime()) / 60_000).sort((a, b) => a - b);
  const tally = (xs: string[]) => xs.reduce<Record<string, number>>((o, x) => { o[x] = (o[x] ?? 0) + 1; return o; }, {});
  const week = (d: Date) => new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10); // Monday, UTC
  const weeks = [...new Set(Array.from({ length: Math.min(days, 182) + 1 }, (_, i) => week(new Date(now - i * DAY))))].sort();
  const won = recent.filter((l) => l.stage === "won").length;
  return { days, currency, leads: { created: recent.length, won, active: all.filter(isOpen).length, conversionRate: recent.length ? won / recent.length : null },
    funnel: Object.fromEntries(LEAD_STAGES.map((s) => [s, all.filter((l) => l.stage === s).length])),
    speedToLead: { responded: mins.length, medianMinutes: mins.length ? mins[Math.floor(mins.length / 2)]! : null, withinTargetRate: mins.length ? recent.filter((l) => l.firstResponseAt && l.slaDueAt && l.firstResponseAt <= l.slaDueAt).length / mins.length : null, openBreaches: all.filter((l) => isOpen(l) && !l.firstResponseAt && l.slaDueAt && l.slaDueAt.getTime() < now).length },
    aiVsHuman: { aiActions: acts.filter(byAi).length, humanActions: acts.filter((a) => !byAi(a)).length }, messages: tally(sent.map((s) => s.status)), delivery: Object.fromEntries((receipts.rows ?? receipts).map((r: any) => [r.event.slice(9), r.n])),
    workflows: { runs: runs.length, ...tally(runs.map((r) => r.status)) },
    sources: [...new Set(recent.map((l) => l.source || "unknown"))].map((s) => { const x = recent.filter((l) => (l.source || "unknown") === s); return { source: s, leads: x.length, won: x.filter((l) => l.stage === "won").length }; }).sort((a, b) => b.leads - a.leads),
    team: [{ userId, name: "Me" }, ...(await assignableUsers(userId))].map((m) => { const x = all.filter((l) => (l.assignedUserId ?? userId) === m.userId); return { userId: m.userId, name: m.name, assigned: x.length, active: x.filter(isOpen).length, won: x.filter((l) => l.stage === "won").length }; }),
    trends: weeks.map((w) => ({ week: w, leads: recent.filter((l) => week(l.createdAt) === w).length, won: wonDeals.filter((d) => week(d.closedAt!) === w).length, sent: sent.filter((s) => s.status === "succeeded" && week(s.createdAt) === w).length, aiActions: acts.filter((a) => byAi(a) && week(a.createdAt) === w).length, humanActions: acts.filter((a) => !byAi(a) && week(a.createdAt) === w).length })),
    revenue: { wonDeals: wonDeals.length, wonValue: sum(wonDeals), aiTouchedDeals: aiDeals.length, aiTouchedValue: sum(aiDeals) } };
}
