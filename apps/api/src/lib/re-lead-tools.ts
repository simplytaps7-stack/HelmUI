import { createHash } from "node:crypto";
import { and, asc, eq, gte, inArray, lte, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { actionAudits, actions, activityEntries, playbooks, playbookVersions, reLeads, reProperties, users } from "../db/schema.js";
import { cacheDel, playbookCacheKey } from "./playbook-cache.js";
import { AppError } from "../middleware/errors.js";
import { assignableUsers, createLead, findDuplicate, getLead, getLeadSettings, leadDto, priorityForScore, updateLead, LEAD_SLA_MINUTES } from "../routes/re-leads.js";
import { computeActionHash } from "./approval-policy.js";
import { executeApprovedAction } from "./executors.js";
import { newId } from "./ids.js";

// Lead agent tools (M2). Autonomy policy v2: no approval clicks; every external send passes automatic guardrails first.
// Canonical rules: Docs/real estate/lead/lead_chat.md §1 and §1.1.

const AI_DISCLOSURE = "Sent by Helm, an AI assistant, on behalf of {agent}. Reply STOP to opt out.";
const FINAL = new Set(["won", "lost", "dormant"]);

async function actorFor(userId: string) {
  const [u] = await getDb().select({ id: users.id, email: users.email, name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw new AppError({ code: "not_found", message: "User not found", status: 404, retryable: false });
  return u;
}
async function logLead(userId: string, leadId: string, title: string, detail: string, extra: Record<string, unknown> = {}, status = "info") {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title, detail, status, taskId: null, actionId: (extra.actionId as string) ?? null, metadata: { kind: "re_lead", leadId, ...extra } } as any);
}

// ---------- capture ----------
const SOURCES = ["whatsapp", "website", "portal", "referral", "instagram", "facebook", "bayut", "property finder", "email", "call", "walk-in"];
export function parseLeadText(text: string) {
  const t = text.replace(/^\s*(?:\/?workflow|run|execute)\s+[ab]\d{1,2}\b[^:(,]*?(?:\bfor\b|:|\()\s*/i, "").replace(/\)\s*$/, "")
    .replace(/^(?:a\s+)?(?:new\s+)?(?:[a-z]+\s+)?(?:lead|enquiry|inquiry)\s*:?\s*/i, "").trim();
  const email = t.match(/[^\s,;]+@[^\s,;]+\.[a-z]{2,}/i)?.[0] ?? "";
  const phone = t.match(/\+?\d[\d\s-]{6,}\d/)?.[0]?.trim() ?? "";
  const lower = text.toLowerCase();
  const source = SOURCES.find((s) => lower.includes(s)) ?? "chat";
  const parts = t.split(/[,;\n]/).map((p) => p.trim()).filter(Boolean);
  const isContact = (p: string) => (!!email && p.includes(email)) || (!!phone && p.includes(phone));
  const name = parts.find((p) => !isContact(p)) ?? "";
  const rest = parts.filter((p) => p !== name && !isContact(p));
  return { name: name.slice(0, 200) || "Unknown lead", email, phone, source, interest: rest.join(", ").slice(0, 300), message: text.slice(0, 2000) };
}

const captureSchema = z.object({
  text: z.string().max(4000).optional(), name: z.string().trim().max(200).optional(), email: z.string().trim().max(320).optional(), phone: z.string().trim().max(40).optional(),
  interest: z.string().trim().max(300).optional(), budget: z.string().trim().max(80).optional(), source: z.string().trim().max(80).optional(), message: z.string().max(4000).optional(),
}).strict();
export async function leadCapture(userId: string, input: unknown) {
  const b = captureSchema.parse(input);
  const parsed = b.text ? parseLeadText(b.text) : null;
  const actor = await actorFor(userId);
  const email = b.email ?? parsed?.email ?? ""; const phone = b.phone ?? parsed?.phone ?? "";
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
  const dup = await findDuplicate(userId, validEmail, phone);
  if (dup) {
    await logLead(userId, dup.id, `Duplicate enquiry · ${dup.name}`, "Matched existing lead by email/phone; no new lead created", { tool: "lead_capture" });
    return { duplicate: true, lead: leadDto(dup, userId) };
  }
  const interest = b.interest ?? parsed?.interest ?? "";
  const row = await createLead(actor, { name: b.name || parsed?.name || "Unknown lead", email: validEmail, phone, interest, budget: b.budget ?? "", source: b.source ?? parsed?.source ?? "chat",
    notes: (b.message ?? parsed?.message ?? "").slice(0, 5000) });
  return { duplicate: false, lead: leadDto(row, userId), slaMinutes: LEAD_SLA_MINUTES };
}

// ---------- qualify (rule-based; shortcut: no LLM extraction yet, add aiComplete extraction when an AI key is configured) ----------
// Needs a unit (2.5M, 900k, AED 1200000) so phone numbers are never read as budgets; a bare number is accepted only from the budget field.
export function parseBudgetAed(text: string, budgetField = ""): number | null {
  const t = text.toLowerCase().replace(/,/g, "");
  const vals = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(m|mn|million|k|aed)\b|aed\s*(\d+(?:\.\d+)?)/g)]
    .map((m) => (m[3] ? Number(m[3]) : m[2] === "k" ? Number(m[1]) * 1e3 : m[2] === "aed" ? Number(m[1]) : Number(m[1]) * 1e6));
  const bare = Number(budgetField.replace(/[^\d.]/g, ""));
  if (/^\s*[\d,.\s]+\s*$/.test(budgetField) && bare) vals.push(bare);
  const ok = vals.filter((v) => v >= 100000 && v < 1e10);
  return ok.length ? Math.round(Math.max(...ok)) : null;
}
export function qualifyText(lead: { email: string; phone: string; budget: string; interest: string; notes: string; source: string }, message = "") {
  const text = `${lead.interest} ${lead.budget} ${lead.notes} ${message}`.toLowerCase();
  const reasons: string[] = []; let score = 0;
  const hasEmail = !!lead.email, hasPhone = lead.phone.replace(/\D/g, "").length >= 7;
  if (hasEmail || hasPhone) { score += hasEmail && hasPhone ? 20 : 15; reasons.push(`Reachable contact (${[hasPhone && "phone", hasEmail && "email"].filter(Boolean).join(" + ")})`); }
  const budgetAed = parseBudgetAed(`${lead.budget} ${text}`, lead.budget);
  if (budgetAed) { score += 20; reasons.push(`Budget ~AED ${budgetAed.toLocaleString("en-US")}`); }
  const beds = Number(text.match(/(\d)\s*(?:br|bed|bedroom|bhk)/)?.[1] ?? "") || null;
  const propertyType = text.match(/\b(villa|apartment|townhouse|penthouse|studio|office|plot|flat)\b/)?.[1] ?? null;
  if (beds || propertyType) { score += 15; reasons.push(`Requirement: ${[beds && `${beds} bed`, propertyType].filter(Boolean).join(" ")}`); }
  let timeline = "unknown";
  if (/\b(ready now|this month|immediately|urgent|asap|this week|now)\b/.test(text)) { timeline = "now"; score += 25; }
  else if (/\b(\d\s*months?|next quarter|soon|this year)\b/.test(text)) { timeline = "3-6 months"; score += 15; }
  else if (/\b(next year|later|just looking|browsing|not sure)\b/.test(text)) { timeline = "later"; score += 5; }
  if (timeline !== "unknown") reasons.push(`Timeline: ${timeline}`);
  if (/(referral|portal|website|whatsapp|bayut|property finder)/.test(lead.source.toLowerCase())) { score += 10; reasons.push(`Source: ${lead.source}`); }
  const finance = text.match(/\b(cash|pre-?approved|mortgage)\b/)?.[1] ?? null;
  if (finance) { score += 10; reasons.push(`Finance: ${finance}`); }
  score = Math.min(100, score);
  const missing = [!budgetAed && "budget", !(beds || propertyType) && "property type/size", timeline === "unknown" && "timeline", !(hasEmail || hasPhone) && "contact"].filter(Boolean) as string[];
  return { score, priority: priorityForScore(score), reasons, qualification: { budgetAed, beds, propertyType, timeline, finance, missing } };
}
const qualifySchema = z.object({ leadId: z.string().trim().min(1), message: z.string().max(4000).optional() }).strict();
export async function leadQualify(userId: string, input: unknown) {
  const b = qualifySchema.parse(input);
  const actor = await actorFor(userId);
  const lead = await getLead(actor, b.leadId);
  const q = qualifyText(lead, b.message ?? "");
  const early = ["new", "contacting", "contacted"].includes(lead.stage);
  const stage = !early ? undefined : q.score >= 60 ? "qualified" as const : q.score >= 30 ? "nurturing" as const : undefined;
  const nextAction = q.score >= 60 ? "Call now and share matching properties" : q.score >= 30 ? `Nurture: ask for ${q.qualification.missing.join(", ") || "timeline"}` : "Review low-score lead (possible junk); a lost reason is needed to close it";
  const row = await updateLead(actor, lead.id, { score: q.score, scoreReasons: q.reasons, qualification: q.qualification, nextAction, ...(stage ? { stage } : {}) });
  return { lead: leadDto(row, userId), score: q.score, priority: q.priority, reasons: q.reasons, qualification: q.qualification, stageChanged: stage ? `${lead.stage} -> ${stage}` : null };
}

// ---------- property match ----------
const matchSchema = z.object({ leadId: z.string().trim().min(1), limit: z.number().int().min(1).max(10).optional().default(3) }).strict();
export async function leadMatchProperties(userId: string, input: unknown) {
  const b = matchSchema.parse(input);
  const lead = await getLead(await actorFor(userId), b.leadId);
  const q = { ...qualifyText(lead).qualification, ...(lead.qualification as any) };
  const text = `${lead.interest} ${lead.notes}`.toLowerCase();
  // Never recommend reserved/sold/unavailable stock.
  const props = await getDb().select().from(reProperties).where(and(eq(reProperties.userId, lead.userId), eq(reProperties.status, "available"))).limit(500);
  const scored = props.flatMap((p) => {
    const reasons: string[] = []; let s = 0;
    if (q.budgetAed && p.priceAed) { if (p.priceAed > q.budgetAed * 1.2) return []; if (p.priceAed <= q.budgetAed * 1.1) { s += 40; reasons.push("Within budget"); } else reasons.push("Slightly above budget"); }
    if (q.beds && p.beds === q.beds) { s += 25; reasons.push(`${p.beds} bed`); }
    if (q.propertyType && p.kind.toLowerCase().includes(q.propertyType)) { s += 15; reasons.push(p.kind); }
    const areaTokens = p.area.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
    if (areaTokens.some((w) => text.includes(w))) { s += 20; reasons.push(`Area: ${p.area}`); }
    return s > 0 ? [{ id: p.id, title: p.title, area: p.area, priceAed: p.priceAed, priceLabel: p.priceLabel, beds: p.beds, kind: p.kind, matchScore: s, reasons }] : [];
  }).sort((x, y) => y.matchScore - x.matchScore).slice(0, b.limit);
  return { leadId: lead.id, matches: scored, considered: props.length, note: props.length ? undefined : "No available properties in inventory" };
}

// ---------- guarded send ----------
export function localHour(d: Date, tz: string) { return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: tz }).format(d)); }
type Check = { check: string; pass: boolean; detail: string };
export async function sendGuardrails(lead: typeof reLeads.$inferSelect, channel: string, now = new Date()): Promise<Check[]> {
  const cfg = await getLeadSettings(lead.userId);
  const since = new Date(now.getTime() - 24 * 3600_000);
  const [{ n }] = await getDb().select({ n: sql<number>`count(*)::int` }).from(activityEntries)
    .where(and(eq(activityEntries.userId, lead.userId), gte(activityEntries.createdAt, since), sql`${activityEntries.metadata}->>'leadId' = ${lead.id}`, sql`${activityEntries.metadata}->>'send' = 'sent'`));
  const hour = localHour(now, cfg.timezone);
  const reachable = channel === "email" ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email) : lead.phone.replace(/\D/g, "").length >= 7;
  return [
    { check: "kill_switch", pass: !cfg.paused, detail: cfg.paused ? "Lead automation paused by owner" : "Automation active" },
    { check: "consent", pass: lead.consent !== "opted_out" && lead.contactState !== "opted_out", detail: lead.consent === "opted_out" || lead.contactState === "opted_out" ? "Lead opted out" : `Consent ${lead.consent}` },
    { check: "reachable", pass: reachable && lead.contactState !== "invalid", detail: reachable ? `${channel} address present` : `No valid ${channel === "email" ? "email" : "phone"}` },
    { check: "lead_open", pass: lead.stage !== "won" && lead.stage !== "lost", detail: `Stage ${lead.stage}` }, // dormant may be re-engaged (recycling); consent is checked separately
    { check: "send_window", pass: hour >= cfg.sendStartHour && hour < cfg.sendEndHour, detail: `${String(hour).padStart(2, "0")}:00 ${cfg.timezone} (allowed ${cfg.sendStartHour}:00-${cfg.sendEndHour}:00)` },
    { check: "frequency_cap", pass: n < cfg.maxSendsPer24h, detail: `${n}/${cfg.maxSendsPer24h} sends in last 24h` },
  ];
}
function composeFirstResponse(lead: typeof reLeads.$inferSelect, agent: string) {
  const first = lead.name.split(/\s+/)[0] || "there";
  return `Hi ${first},\n\nThanks for your enquiry${lead.interest ? ` about ${lead.interest}` : ""}. I'd love to help you find the right property. When is a good time for a quick call today?\n\n${agent}`;
}
const sendSchema = z.object({ leadId: z.string().trim().min(1), channel: z.enum(["email", "whatsapp", "sms"]).optional(), subject: z.string().trim().max(300).optional(), body: z.string().max(10000).optional() }).strict();
export async function leadSendMessage(userId: string, input: unknown, idempotencyKey: string | null) {
  const b = sendSchema.parse(input);
  const actor = await actorFor(userId);
  const lead = await getLead(actor, b.leadId);
  if (!b.channel) b.channel = lead.email ? "email" : "whatsapp";
  const body = `${(b.body?.trim() || composeFirstResponse(lead, actor.name))}\n\n-- ${AI_DISCLOSURE.replace("{agent}", actor.name)}`;
  const subject = b.subject || `Your property enquiry${lead.interest ? `: ${lead.interest}` : ""}`.slice(0, 300);
  // Same idempotency key -> same action id -> the executor's receipt/claim logic prevents any resend.
  const key = idempotencyKey || `lead-send:${lead.id}:${createHash("sha256").update(`${b.channel}:${subject}:${body}`).digest("hex").slice(0, 16)}`;
  const actionId = `action_lead_${createHash("sha256").update(`${userId}:${key}`).digest("hex").slice(0, 24)}`;
  const [prior] = await getDb().select().from(actions).where(and(eq(actions.id, actionId), eq(actions.userId, userId))).limit(1);
  if (prior && prior.status !== "executing") return { status: mapActionStatus(prior.status, prior.result), channel: b.channel, actionId, result: prior.result, duplicatePrevented: true, guardrails: [] };
  const guardrails = await sendGuardrails(lead, b.channel);
  const failed = guardrails.filter((g) => !g.pass);
  if (failed.length) {
    await logLead(lead.userId, lead.id, `Lead message blocked · ${lead.name}`, failed.map((g) => `${g.check}: ${g.detail}`).join("; "), { send: "blocked", channel: b.channel, guardrails }, "blocked");
    return { status: "blocked", channel: b.channel, blockedBy: failed.map((g) => g.check), guardrails };
  }
  if (b.channel !== "email") {
    await logLead(lead.userId, lead.id, `Lead message not sent · ${lead.name}`, `${b.channel} provider not configured (M8). Nothing was sent.`, { send: "not_configured", channel: b.channel });
    return { status: "not_configured", channel: b.channel, guardrails, note: `${b.channel} provider is not configured; nothing was sent.` };
  }
  const data = { to: [lead.email], cc: [], bcc: [], subject, body, source: "re_lead.autonomous_send", leadId: lead.id, policy: "lead.autonomy.v2", guardrails };
  const now = new Date();
  if (!prior) {
    await getDb().insert(actions).values({ id: actionId, userId, title: `Lead email: ${lead.name}`, kind: "email.send", data, status: "executing", hash: computeActionHash(userId, "email.send", data as any), account: null, result: null, error: null, expiresAt: new Date(now.getTime() + 24 * 3600_000), decidedAt: now, createdAt: now, updatedAt: now } as any).onConflictDoNothing();
    await getDb().insert(actionAudits).values({ id: newId("aa"), actionId, userId, event: "autonomous.guardrails_passed", idempotencyKey: `${key}:guardrails`, requestHash: null, detail: { policy: "lead.autonomy.v2", guardrails } } as any).onConflictDoNothing();
  }
  let out;
  try { out = await executeApprovedAction({ id: actionId, kind: "email.send", data, title: `Lead email: ${lead.name}` }, userId, { idempotencyKey: `action:${actionId}:execute` }); }
  catch (err: any) { out = { status: "outcome_unknown" as const, result: err?.message || "Email send outcome unknown", metadata: { outcome: "outcome_unknown" } }; }
  await getDb().update(actions).set({ status: out.status, result: out.result, error: out.status === "failed" ? out.result : null, updatedAt: new Date() }).where(and(eq(actions.id, actionId), eq(actions.status, "executing")));
  const status = mapActionStatus(out.status, out.result);
  if (status === "sent") await updateLead(actor, lead.id, { contactState: lead.contactState === "not_attempted" ? "attempted" : lead.contactState === "connected" ? "connected" : "attempted", ...(lead.stage === "new" ? { stage: "contacting" as const } : {}) });
  await logLead(lead.userId, lead.id, status === "sent" ? `Lead email accepted by provider · ${lead.name}` : `Lead email ${status} · ${lead.name}`, out.result, { send: status, channel: "email", actionId }, status === "sent" ? "done" : "info");
  return { status, channel: "email", actionId, result: out.result, delivery: "unconfirmed", guardrails };
}
function mapActionStatus(s: string, result: string | null) {
  if (s === "succeeded") return "sent";
  if (s === "outcome_unknown" && /not configured/i.test(result || "")) return "not_configured";
  return s; // outcome_unknown | failed — never retried automatically
}

// ---------- assignment + next action ----------
const assignSchema = z.object({ leadId: z.string().trim().min(1), assignedUserId: z.string().trim().max(64).optional() }).strict();
export async function leadAssign(userId: string, input: unknown) {
  const b = assignSchema.parse(input);
  const actor = await actorFor(userId);
  const lead = await getLead(actor, b.leadId);
  if (lead.userId !== userId) throw new AppError({ code: "forbidden", message: "Only the lead owner can assign", status: 403, retryable: false });
  let target = b.assignedUserId ?? null; let reason = "Requested assignee";
  if (!target) {
    const cfg = await getLeadSettings(userId);
    const team = await assignableUsers(userId);
    const text = `${lead.interest} ${lead.notes}`.toLowerCase();
    const rule = cfg.assignRules.find((r) => text.includes(r.keyword.toLowerCase()) && (r.assignedUserId === userId || team.some((t) => t.userId === r.assignedUserId)));
    if (rule) {
      const row = await updateLead(actor, lead.id, { assignedUserId: rule.assignedUserId === userId ? null : rule.assignedUserId });
      return { lead: leadDto(row, userId), assignedUserId: row.assignedUserId, reason: `Routing rule: "${rule.keyword}"` };
    }
    if (cfg.assignMode === "owner_only") return { lead: leadDto(lead, userId), assignedUserId: null, reason: "Assignment mode owner_only; owner keeps the lead" };
    if (!team.length) return { lead: leadDto(lead, userId), assignedUserId: null, reason: "No active team members with a Helm login; owner keeps the lead" };
    const loads = await getDb().select({ uid: reLeads.assignedUserId, n: sql<number>`count(*)::int` }).from(reLeads)
      .where(and(eq(reLeads.userId, userId), inArray(reLeads.assignedUserId, team.map((t) => t.userId)), notInArray(reLeads.stage, [...FINAL]))).groupBy(reLeads.assignedUserId);
    const load = (id: string) => loads.find((l) => l.uid === id)?.n ?? 0;
    const pick = [...team].sort((x, y) => load(x.userId) - load(y.userId) || x.name.localeCompare(y.name))[0];
    target = pick.userId; reason = `Lowest open load (${load(pick.userId)} active leads): ${pick.name}`;
  }
  const row = await updateLead(actor, lead.id, { assignedUserId: target });
  return { lead: leadDto(row, userId), assignedUserId: target, reason };
}
const nextSchema = z.object({ leadId: z.string().trim().min(1), nextAction: z.string().trim().min(1).max(300), dueInHours: z.number().min(0).max(24 * 120).optional().default(24) }).strict();
export async function leadSetNextAction(userId: string, input: unknown) {
  const b = nextSchema.parse(input);
  const actor = await actorFor(userId);
  const row = await updateLead(actor, b.leadId, { nextAction: b.nextAction, nextFollowUpAt: new Date(Date.now() + b.dueInHours * 3600_000).toISOString() });
  return { lead: leadDto(row, userId), nextAction: row.nextAction, dueAt: row.nextFollowUpAt?.toISOString() ?? null };
}

// ---------- catalog playbooks (installed per user on first use) ----------
const L = "{{steps.capture.output.output.lead.id}}";
export const LEAD_PLAYBOOKS = [{
  code: "A1", name: "A1 New Lead Intake",
  description: "Capture -> dedupe -> qualify -> match inventory -> assign -> guarded first response -> next action. Autonomous (policy v2), guardrailed sends.",
  steps: [
    { id: "capture", kind: "api", title: "Capture + dedupe lead", inputs: { tool: "lead_capture", input: { text: "{{input.prompt}}", name: "{{input.name}}", email: "{{input.email}}", phone: "{{input.phone}}", interest: "{{input.interest}}", budget: "{{input.budget}}", source: "{{input.source}}", message: "{{input.message}}" } } },
    { id: "qualify", kind: "api", title: "Qualify + score", inputs: { tool: "lead_qualify", input: { leadId: L } } },
    { id: "match", kind: "api", title: "Match available inventory", inputs: { tool: "lead_match_properties", input: { leadId: L, limit: 3 } } },
    { id: "assign", kind: "api", title: "Assign owner", inputs: { tool: "lead_assign", input: { leadId: L } } },
    { id: "respond", kind: "api", title: "First response (guardrailed send)", inputs: { tool: "lead_send_message", input: { leadId: L } } },
    { id: "next", kind: "api", title: "Set next action", inputs: { tool: "lead_set_next_action", input: { leadId: L, nextAction: "{{steps.qualify.output.output.lead.nextAction}}", dueInHours: 24 } } },
  ],
}];
// shortcut: no unique constraint, two concurrent first uses could install twice; add a unique index on (user_id, leadCatalogCode) if that shows up.
export async function ensureLeadPlaybooks(userId: string) {
  const existing = await getDb().select({ code: sql<string>`${playbooks.metadata}->>'leadCatalogCode'` }).from(playbooks)
    .where(and(eq(playbooks.userId, userId), sql`${playbooks.metadata}->>'leadCatalogCode' is not null`));
  const have = new Set(existing.map((e) => e.code));
  const now = new Date();
  for (const pb of LEAD_PLAYBOOKS.filter((p) => !have.has(p.code))) {
    const id = newId("pb");
    const metadata = { origin: "re_lead_catalog", leadCatalogCode: pb.code, policy: "lead.autonomy.v2" };
    await getDb().insert(playbooks).values({ id, userId, name: pb.name, description: pb.description, status: "active", latestVersion: 1, metadata, createdAt: now, updatedAt: now } as any);
    await getDb().insert(playbookVersions).values({ id: newId("pbv"), playbookId: id, userId, version: 1, name: pb.name, description: pb.description, status: "published", steps: pb.steps, metadata, createdAt: now } as any);
  }
  if (have.size < LEAD_PLAYBOOKS.length) cacheDel(playbookCacheKey(userId));
}

// ---------- follow-up / nurture / recycling cadence (M5) ----------
// Touch k is due CADENCE_DAYS[k] days after the cadence started; the first response itself belongs to intake (A1).
export const CADENCE_DAYS = [1, 3, 7, 14, 30, 60, 90];
export const RECYCLE_AFTER_DAYS = 90;
const CADENCE_STAGES = ["new", "contacting", "contacted", "qualified", "nurturing", "viewing", "offer", "closing", "dormant"];
const STOP_CHECKS = new Set(["consent", "reachable", "lead_open"]);
const DAY = 86_400_000;
export function followUpBody(lead: { name: string; interest: string; stage: string }, step: number) {
  const first = lead.name.split(/\s+/)[0] || "there"; const what = lead.interest ? ` about ${lead.interest}` : "";
  if (lead.stage === "dormant") return `Hi ${first}, it's been a while since we spoke${what}. Prices and availability have moved; would you like a short update with current options?`;
  if (lead.stage === "viewing") return `Hi ${first}, following up on your viewing${what}. What did you think, and would you like to see similar options?`;
  if (lead.stage === "offer" || lead.stage === "closing") return `Hi ${first}, checking in on next steps${what}. Is there anything you need from me to move forward?`;
  if (step <= 1) return `Hi ${first}, just following up on your enquiry${what}. Are you still looking? I can share options that match.`;
  return `Hi ${first}, a quick check-in${what}. If your plans have changed just let me know; otherwise I'm happy to send new matches.`;
}
// Runs due follow-ups. Paused owners are skipped without touching their schedule. ownerId limits the run to one owner (manual "run now").
export async function runLeadCadence(now = new Date(), ownerId?: string) {
  const due = await getDb().select().from(reLeads)
    .where(and(lte(reLeads.nextFollowUpAt, now), inArray(reLeads.stage, CADENCE_STAGES), ownerId ? eq(reLeads.userId, ownerId) : undefined))
    .orderBy(asc(reLeads.nextFollowUpAt)).limit(200);
  const paused = new Map<string, boolean>();
  const results: { leadId: string; outcome: string; detail: string }[] = [];
  for (const lead of due) {
    if (!paused.has(lead.userId)) paused.set(lead.userId, (await getLeadSettings(lead.userId)).paused);
    if (paused.get(lead.userId)) { results.push({ leadId: lead.id, outcome: "skipped", detail: "automation paused" }); continue; }
    const actor = await actorFor(lead.userId);
    const c = lead.cadence ?? {}; const step = c.step ?? 0; const recycled = c.recycled ?? 0;
    const startedAt = c.startedAt ? new Date(c.startedAt) : lead.firstResponseAt ?? lead.createdAt;
    const r: any = await leadSendMessage(lead.userId, { leadId: lead.id, subject: `Following up${lead.interest ? `: ${lead.interest}` : ""}`.slice(0, 300), body: followUpBody(lead, step) }, `cadence:${lead.id}:${recycled}:${step}`);
    const blocked: string[] = r.status === "blocked" ? r.blockedBy ?? [] : [];
    const stop = blocked.filter((b) => STOP_CHECKS.has(b));
    let update: Parameters<typeof updateLead>[2]; let cadence = { ...c, startedAt: startedAt.toISOString() }; let outcome: string;
    if (stop.length) {
      update = { nextFollowUpAt: null, nextAction: `Follow-up stopped: ${stop.join(", ")}` }; cadence = { ...cadence, stoppedReason: stop.join(",") }; outcome = "stopped";
    } else if (blocked.length) {
      const hours = blocked.includes("frequency_cap") ? 24 : 1; // send_window -> retry next hour
      update = { nextFollowUpAt: new Date(now.getTime() + hours * 3600_000).toISOString() }; outcome = "deferred";
    } else if (lead.stage === "dormant") {
      update = { stage: "nurturing", nextAction: "Recycled: re-engagement touch sent; nurture restarted", nextFollowUpAt: new Date(now.getTime() + CADENCE_DAYS[1] * DAY).toISOString() };
      cadence = { step: 1, startedAt: now.toISOString(), recycled: recycled + 1 }; outcome = "recycled";
    } else {
      const next = step + 1; const note = r.status === "sent" ? "" : ` (last touch ${r.status})`;
      if (next < CADENCE_DAYS.length) {
        const at = Math.max(startedAt.getTime() + CADENCE_DAYS[next] * DAY, now.getTime() + 3600_000);
        update = { nextFollowUpAt: new Date(at).toISOString(), nextAction: `Follow-up ${next + 1}/${CADENCE_DAYS.length} scheduled${note}` };
      } else if (["viewing", "offer", "closing"].includes(lead.stage)) {
        update = { nextFollowUpAt: null, nextAction: `90-day follow-up complete; review the ${lead.stage} manually${note}` };
      } else {
        update = { stage: "dormant", nextFollowUpAt: new Date(now.getTime() + RECYCLE_AFTER_DAYS * DAY).toISOString(), nextAction: `90-day nurture complete; recycle in ${RECYCLE_AFTER_DAYS} days${note}` };
      }
      cadence = { ...cadence, step: next }; outcome = `touch ${step + 1}: ${r.status}`;
    }
    await updateLead(actor, lead.id, update);
    await getDb().update(reLeads).set({ cadence }).where(eq(reLeads.id, lead.id));
    results.push({ leadId: lead.id, outcome, detail: blocked.join(", ") || r.status });
  }
  return { processed: results.length, results };
}
