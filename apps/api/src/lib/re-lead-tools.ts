import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, gt, gte, inArray, lt, lte, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { actionAudits, actions, activityEntries, calendarEventsCache, notifications, playbooks, playbookVersions, reDeals, reLeads, reProperties, users } from "../db/schema.js";
import { cacheDel, playbookCacheKey } from "./playbook-cache.js";
import { AppError } from "../middleware/errors.js";
import { assignableUsers, managedOwners, createLead, findDuplicate, getLead, getLeadSettings, leadDto, priorityForScore, updateLead, LEAD_SLA_MINUTES } from "../routes/re-leads.js";
import { computeActionHash } from "./approval-policy.js";
import { executeApprovedAction } from "./executors.js";
import { newId } from "./ids.js";
import { aiConfig, env } from "../config/env.js";
import { aiComplete } from "./ai.js";

// Lead agent tools (M2). Autonomy policy v2: no approval clicks; every external send passes automatic guardrails first.
// Canonical rules: Docs/real estate/lead/lead_chat.md §1 and §1.1.

const AI_DISCLOSURE = "Sent by Helm, an AI assistant, on behalf of {agent}. Reply STOP to opt out.";
const FINAL = new Set(["won", "lost", "dormant"]);
export const firstName = (name: string) => name.trim().split(/[\s,]+/)[0] || ""; // "Khan, Ahmed" -> "Khan"

export async function actorFor(userId: string) {
  const [u] = await getDb().select({ id: users.id, email: users.email, name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw new AppError({ code: "not_found", message: "User not found", status: 404, retryable: false });
  return u;
}
export async function logLead(userId: string, leadId: string, title: string, detail: string, extra: Record<string, unknown> = {}, status = "info") {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title, detail, status, taskId: null, actionId: (extra.actionId as string) ?? null, metadata: { kind: "re_lead", leadId, by: "ai", ...extra } } as any);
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
  const email = b.email ?? parsed?.email ?? ""; const phone = normalizePhone(b.phone ?? parsed?.phone ?? "", (await getLeadSettings(userId)).timezone); // local 05x and +971 5x dedupe alike
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
  const dup = await findDuplicate(userId, validEmail, phone);
  if (dup) {
    await logLead(userId, dup.id, `Duplicate enquiry · ${dup.name}`, "Matched existing lead by email/phone; no new lead created", { tool: "lead_capture" });
    return { duplicate: true, lead: leadDto(dup, userId) };
  }
  const interest = b.interest ?? parsed?.interest ?? "";
  // A client who started on Telegram has only a name: the broker's details in chat complete that lead instead of duplicating it.
  const name = (b.name || parsed?.name || "").trim();
  const [tg] = name ? await getDb().select().from(reLeads).where(and(eq(reLeads.userId, userId), sql`lower(${reLeads.name}) = lower(${name})`, sql`${reLeads.telegramChatId} is not null`, eq(reLeads.phone, ""), eq(reLeads.email, ""))).limit(1) : [];
  if (tg) {
    const row = await updateLead(actor, tg.id, { ...(phone ? { phone } : {}), ...(validEmail ? { email: validEmail } : {}), ...(interest ? { interest } : {}), ...(b.budget ? { budget: b.budget } : {}) } as any, "ai");
    await logLead(userId, tg.id, `Details added · ${tg.name}`, "Matched the Telegram lead by name; contact details and requirements filled in", { tool: "lead_capture" });
    return { duplicate: true, lead: leadDto(row, userId) };
  }
  const row = await createLead(actor, { name: b.name || parsed?.name || "Unknown lead", email: validEmail, phone, interest, budget: b.budget ?? "", source: b.source ?? parsed?.source ?? "chat",
    notes: (b.message ?? parsed?.message ?? "").slice(0, 5000) }, "ai");
  const enriched = await leadEnrich(userId, { leadId: row.id });
  return { duplicate: false, lead: enriched.lead, enrichment: enriched.enrichment, slaMinutes: LEAD_SLA_MINUTES };
}

// ---------- qualify (rule-based; shortcut: no LLM extraction yet, add aiComplete extraction when an AI key is configured) ----------
// Needs a unit (2.5M, 900k, AED 1200000) so phone numbers are never read as budgets; a bare number is accepted only from the budget field.
export function parseBudgetAed(text: string, budgetField = ""): number | null {
  const t = text.toLowerCase().replace(/,/g, "");
  // "aed 2.5m": the aed-prefixed branch must also read the unit, else it matches "aed 2.5" and drops the value as too small.
  const unit = (u?: string) => (u === "k" ? 1e3 : u && u !== "aed" ? 1e6 : 1);
  const vals = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(m|mn|million|k|aed)\b|aed\s*(\d+(?:\.\d+)?)\s*(m|mn|million|k)?\b/g)]
    .map((m) => (m[3] ? Number(m[3]) * unit(m[4]) : Number(m[1]) * unit(m[2])));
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
  const row = await updateLead(actor, lead.id, { score: q.score, scoreReasons: q.reasons, qualification: q.qualification, nextAction, ...(stage ? { stage } : {}) }, "ai");
  return { lead: leadDto(row, userId), score: q.score, priority: q.priority, reasons: q.reasons, qualification: q.qualification, stageChanged: stage ? `${lead.stage} -> ${stage}` : null };
}

// ---------- property match ----------
export const OPEN_STOCK = ["available", "new_listing", "exclusive"] as const; // statuses from routes/re-properties.ts that can still be sold
const matchSchema = z.object({ leadId: z.string().trim().min(1), limit: z.number().int().min(1).max(10).optional().default(3) }).strict();
export async function leadMatchProperties(userId: string, input: unknown) {
  const b = matchSchema.parse(input);
  const lead = await getLead(await actorFor(userId), b.leadId);
  const q = { ...qualifyText(lead).qualification, ...(lead.qualification as any) };
  const text = `${lead.interest} ${lead.notes}`.toLowerCase();
  // Never recommend stock that is under offer, sold or rented.
  const props = await getDb().select().from(reProperties).where(and(eq(reProperties.userId, lead.userId), inArray(reProperties.status, [...OPEN_STOCK]))).limit(500);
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
// mode "reply" = answering a message the lead just sent: no send window / daily cap (lead-initiated), but a loop cap of REPLY_CAP per 24h.
const REPLY_CAP = 10;
export async function sendGuardrails(lead: typeof reLeads.$inferSelect, channel: string, now = new Date(), mode: "proactive" | "reply" = "proactive"): Promise<Check[]> {
  const cfg = await getLeadSettings(lead.userId);
  const since = new Date(now.getTime() - 24 * 3600_000);
  const [{ n }] = await getDb().select({ n: sql<number>`count(*)::int` }).from(activityEntries)
    .where(and(eq(activityEntries.userId, lead.userId), gte(activityEntries.createdAt, since), sql`${activityEntries.metadata}->>'leadId' = ${lead.id}`, sql`${activityEntries.metadata}->>'send' = 'sent'`,
      mode === "reply" ? sql`${activityEntries.metadata}->>'reply' = 'true'` : sql`coalesce(${activityEntries.metadata}->>'reply', 'false') <> 'true'`));
  const hour = localHour(now, cfg.timezone);
  const reachable = channel === "email" ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email) : channel === "telegram" ? Boolean(lead.telegramChatId) : lead.phone.replace(/\D/g, "").length >= 7;
  const aiPaused = Boolean((lead.cadence as any)?.aiPaused);
  const base = [
    { check: "kill_switch", pass: !cfg.paused, detail: cfg.paused ? "Lead automation paused by owner" : "Automation active" },
    { check: "consent", pass: lead.consent !== "opted_out" && lead.contactState !== "opted_out", detail: lead.consent === "opted_out" || lead.contactState === "opted_out" ? "Lead opted out" : `Consent ${lead.consent}` },
    { check: "reachable", pass: reachable && lead.contactState !== "invalid", detail: reachable ? `${channel} address present` : channel === "telegram" ? "Lead has not opened the Telegram opt-in link" : `No valid ${channel === "email" ? "email" : "phone"}` },
    { check: "lead_open", pass: lead.stage !== "won" && lead.stage !== "lost", detail: `Stage ${lead.stage}` }, // dormant may be re-engaged (recycling); consent is checked separately
    { check: "ai_active", pass: !aiPaused, detail: aiPaused ? "A person has taken over this lead" : "AI handling" },
  ];
  if (mode === "reply") return [...base, { check: "reply_cap", pass: n < REPLY_CAP, detail: `${n}/${REPLY_CAP} AI replies in last 24h` }];
  if (channel === "whatsapp" && whatsappConfigured()) { // without a provider the send reports not_configured instead. Meta only accepts free text inside 24h of the lead's last message; outside it an approved template is required
    const open = await waWindowOpen(lead, now);
    base.push({ check: "whatsapp_window", pass: open || Boolean(cfg.whatsappTemplate), detail: open ? "Lead messaged in last 24h: free text allowed" : cfg.whatsappTemplate ? `Outside 24h window: template ${cfg.whatsappTemplate.name}` : "Outside 24h window and no approved WhatsApp template configured" });
  }
  return [...base,
    { check: "send_window", pass: hour >= cfg.sendStartHour && hour < cfg.sendEndHour, detail: `${String(hour).padStart(2, "0")}:00 ${cfg.timezone} (allowed ${cfg.sendStartHour}:00-${cfg.sendEndHour}:00)` },
    { check: "frequency_cap", pass: n < cfg.maxSendsPer24h, detail: `${n}/${cfg.maxSendsPer24h} sends in last 24h` },
  ];
}
export async function waWindowOpen(lead: typeof reLeads.$inferSelect, now = new Date()) {
  const [row] = await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, lead.userId), gte(activityEntries.createdAt, new Date(now.getTime() - 24 * 3600_000)),
    sql`${activityEntries.metadata}->>'leadId' = ${lead.id}`, sql`${activityEntries.metadata}->>'inbound' = 'message'`, sql`${activityEntries.metadata}->>'channel' = 'whatsapp'`)).limit(1);
  return Boolean(row);
}
function composeFirstResponse(lead: typeof reLeads.$inferSelect, agent: string) {
  const first = firstName(lead.name) || "there";
  return `Hi ${first},\n\nThanks for your enquiry${lead.interest ? ` about ${lead.interest}` : ""}. I'd love to help you find the right property. When is a good time for a quick call today?\n\n${agent}`;
}
const sendSchema = z.object({ leadId: z.string().trim().min(1), channel: z.enum(["email", "whatsapp", "telegram", "sms"]).optional(), subject: z.string().trim().max(300).optional(), body: z.string().max(10000).optional() }).strict();
const pickChannel = (lead: typeof reLeads.$inferSelect) => (lead.telegramChatId && telegramConfigured() ? "telegram" : lead.email ? "email" : !whatsappConfigured() && twilioConfigured() ? "sms" : "whatsapp") as "telegram" | "email" | "sms" | "whatsapp"; // a lead who opted in on Telegram is answered there; phone-only leads use WhatsApp, or SMS when only SMS is set up
// Prepare: the exact message Helm would send, without sending it (shown to the owner before approval).
export async function leadDraftMessage(userId: string, input: unknown) {
  const b = sendSchema.parse(input);
  const actor = await actorFor(userId);
  const lead = await getLead(actor, b.leadId);
  const channel = b.channel ?? pickChannel(lead);
  const body = b.body?.trim() || composeFirstResponse(lead, actor.name);
  const subject = b.subject || `Your property enquiry${lead.interest ? `: ${lead.interest}` : ""}`.slice(0, 300);
  const to = channel === "email" ? lead.email : channel === "telegram" ? "Telegram chat" : lead.phone;
  return { leadId: lead.id, lead: lead.name, channel, to, subject, body, preview: `${body}\n\n-- ${AI_DISCLOSURE.replace("{agent}", actor.name)}` };
}
// Ask: when the owner turned on "ask me before messaging a client", the workflow engine pauses on this step for an Approve/Decline.
export async function leadApprovalGate(userId: string, input: unknown) {
  const { leadId } = z.object({ leadId: z.string().trim().min(1) }).passthrough().parse(input);
  const lead = await getLead(await actorFor(userId), leadId);
  const ask = (await getLeadSettings(lead.userId)).askBeforeSend;
  return { mode: ask ? "approved_by_owner" : "auto", note: ask ? "Owner approved this message." : "Approval mode is off: automatic guardrails only." };
}
// A send runs unattended only when approval mode is off, or when it is the send step of a workflow run whose Ask step a person approved.
export async function runApproved(userId: string, key: string | null) {
  const runId = key?.match(/^wfr:([^:]+):/)?.[1];
  if (!runId) return false;
  const [ok] = await getDb().select({ id: actions.id }).from(actions).where(and(eq(actions.userId, userId), eq(actions.kind, "workflow.approval"), eq(actions.status, "succeeded"), sql`${actions.data}->>'workflowRunId' = ${runId}`)).limit(1);
  return Boolean(ok);
}
export async function leadSendMessage(userId: string, input: unknown, idempotencyKey: string | null, opts: { reply?: boolean } = {}) {
  const b = sendSchema.parse(input);
  const actor = await actorFor(userId);
  const lead = await getLead(actor, b.leadId);
  if (!b.channel) b.channel = pickChannel(lead);
  const body = `${(b.body?.trim() || composeFirstResponse(lead, actor.name)).replace(/\*\*/g, b.channel === "telegram" ? "**" : "")}\n\n-- ${AI_DISCLOSURE.replace("{agent}", actor.name)}`;
  const subject = b.subject || `Your property enquiry${lead.interest ? `: ${lead.interest}` : ""}`.slice(0, 300);
  // Same idempotency key -> same action id -> the executor's receipt/claim logic prevents any resend.
  const key = idempotencyKey || `lead-send:${lead.id}:${createHash("sha256").update(`${b.channel}:${subject}:${body}`).digest("hex").slice(0, 16)}`;
  const actionId = `action_lead_${createHash("sha256").update(`${userId}:${key}`).digest("hex").slice(0, 24)}`;
  const [prior] = await getDb().select().from(actions).where(and(eq(actions.id, actionId), eq(actions.userId, userId))).limit(1);
  if (prior && prior.status !== "executing") return { status: mapActionStatus(prior.status, prior.result), channel: b.channel, actionId, result: prior.result, duplicatePrevented: true, guardrails: [] };
  const guardrails = await sendGuardrails(lead, b.channel, new Date(), opts.reply ? "reply" : "proactive");
  // The fixed Telegram opt-in welcome (no AI content) confirms the client's own Start, so it is not held.
  if (!idempotencyKey?.startsWith("tg-welcome:") && (await getLeadSettings(lead.userId)).askBeforeSend) guardrails.push(await runApproved(userId, idempotencyKey) ? { check: "owner_approval", pass: true, detail: "Approved by the owner in chat" } as any : { check: "owner_approval", pass: false, detail: "Approval mode is on: this message waits for your OK. Run the lead's workflow (e.g. run A1) and press Approve." } as any);
  const failed = guardrails.filter((g) => !g.pass);
  if (failed.length) {
    await logLead(lead.userId, lead.id, `Lead message blocked · ${lead.name}`, failed.map((g) => `${g.check}: ${g.detail}`).join("; "), { send: "blocked", channel: b.channel, guardrails }, "blocked");
    return { status: "blocked", channel: b.channel, blockedBy: failed.map((g) => g.check), guardrails };
  }
  const wa = b.channel === "whatsapp", tg = b.channel === "telegram", sms = b.channel === "sms";
  if (b.channel !== "email" && !(wa && whatsappConfigured()) && !(tg && telegramConfigured()) && !(sms && twilioConfigured())) {
    await logLead(lead.userId, lead.id, `Lead message not sent · ${lead.name}`, `${b.channel} provider not configured. Nothing was sent.`, { send: "not_configured", channel: b.channel });
    return { status: "not_configured", channel: b.channel, guardrails, note: `${b.channel} provider is not configured; nothing was sent.` };
  }
  const kind = wa ? "whatsapp.send" : tg ? "telegram.send" : sms ? "sms.send" : "email.send"; const label = wa ? "WhatsApp" : tg ? "Telegram" : sms ? "SMS" : "email";
  const tpl = wa && !opts.reply && !(await waWindowOpen(lead)) ? (await getLeadSettings(lead.userId)).whatsappTemplate : null; // guardrail already ensured one exists
  const first = firstName(lead.name) || "there";
  const data = sms ? { to: [`+${lead.phone.replace(/\D/g, "")}`], body, source: "re_lead.autonomous_send", leadId: lead.id, policy: "lead.autonomy.v2", guardrails } : tg ? { to: [lead.telegramChatId], body, source: "re_lead.autonomous_send", leadId: lead.id, policy: "lead.autonomy.v2", guardrails } : wa ? { to: [(lead.phone || "").replace(/\D/g, "")], ...(tpl ? { body: `[WhatsApp template ${tpl.name} (${tpl.language}), {{1}}=${first}]`, template: { ...tpl, params: [first] } } : { body }), source: "re_lead.autonomous_send", leadId: lead.id, policy: "lead.autonomy.v2", guardrails }
    : { to: [lead.email], cc: [], bcc: [], subject, body, source: "re_lead.autonomous_send", leadId: lead.id, policy: "lead.autonomy.v2", guardrails };
  const now = new Date();
  if (!prior) {
    await getDb().insert(actions).values({ id: actionId, userId, title: `Lead ${label}: ${lead.name}`, kind, data, status: "executing", hash: wa || tg || sms /* lead-only kind, not in the generic actions API */ ? createHash("sha256").update(JSON.stringify({ userId, kind, data })).digest("hex") : computeActionHash(userId, kind, data as any), account: null, result: null, error: null, expiresAt: new Date(now.getTime() + 24 * 3600_000), decidedAt: now, createdAt: now, updatedAt: now } as any).onConflictDoNothing();
    await getDb().insert(actionAudits).values({ id: newId("aa"), actionId, userId, event: "autonomous.guardrails_passed", idempotencyKey: `${key}:guardrails`, requestHash: null, detail: { policy: "lead.autonomy.v2", guardrails } } as any).onConflictDoNothing();
  }
  let out;
  try { out = sms ? await sendSms(data.to[0], body) : tg ? await sendTelegram(lead.telegramChatId, body) : wa ? await sendWhatsapp(data.to[0], body, tpl ? { ...tpl, params: [first] } : undefined) : await executeApprovedAction({ id: actionId, kind: "email.send", data, title: `Lead email: ${lead.name}` }, userId, { idempotencyKey: `action:${actionId}:execute` }); }
  catch (err: any) { out = { status: "outcome_unknown" as const, result: err?.message || `${label} send outcome unknown`, metadata: { outcome: "outcome_unknown" } }; }
  await getDb().update(actions).set({ status: out.status, result: out.result, error: out.status === "failed" ? out.result : null, updatedAt: new Date() }).where(and(eq(actions.id, actionId), eq(actions.status, "executing")));
  const status = mapActionStatus(out.status, out.result);
  if (tg && status === "failed" && /\b403\b|blocked|deactivated|chat not found/i.test(out.result || "")) { // lead blocked the bot: unlink, never fall back to another channel on our own
    await getDb().update(reLeads).set({ telegramChatId: "" }).where(eq(reLeads.id, lead.id));
    await updateLead(actor, lead.id, { nextAction: "Telegram unreachable (bot blocked); contact by another channel" }, "ai");
  }
  if (status === "sent") await updateLead(actor, lead.id, { contactState: lead.contactState === "not_attempted" ? "attempted" : lead.contactState === "connected" ? "connected" : "attempted", ...(lead.stage === "new" ? { stage: "contacting" as const } : {}) }, "ai");
  await logLead(lead.userId, lead.id, status === "sent" ? `Lead ${label} accepted by provider · ${lead.name}` : `Lead ${label} ${status} · ${lead.name}`, out.result, { send: status, channel: b.channel, actionId, reply: Boolean(opts.reply) }, status === "sent" ? "done" : "info");
  return { status, channel: b.channel, actionId, result: out.result, delivery: "unconfirmed", guardrails };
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
  if (lead.userId !== userId && !(await managedOwners(actor)).includes(lead.userId)) throw new AppError({ code: "forbidden", message: "Only the lead owner or a team manager can assign", status: 403, retryable: false });
  const ownerId = lead.userId; // a manager assigns within the broker's team and rules
  let target = b.assignedUserId ?? null; let reason = "Requested assignee";
  if (!target) {
    const cfg = await getLeadSettings(ownerId);
    const team = await assignableUsers(ownerId);
    const text = `${lead.interest} ${lead.notes}`.toLowerCase();
    const rule = cfg.assignRules.find((r) => text.includes(r.keyword.toLowerCase()) && (r.assignedUserId === ownerId || team.some((t) => t.userId === r.assignedUserId)));
    if (rule) {
      const row = await updateLead(actor, lead.id, { assignedUserId: rule.assignedUserId === ownerId ? null : rule.assignedUserId }, "ai");
      return { lead: leadDto(row, userId), assignedUserId: row.assignedUserId, reason: `Routing rule: "${rule.keyword}"` };
    }
    if (cfg.assignMode === "owner_only") return { lead: leadDto(lead, userId), assignedUserId: null, reason: "Assignment mode owner_only; owner keeps the lead" };
    if (!team.length) return { lead: leadDto(lead, userId), assignedUserId: null, reason: "No active team members with a Helm login; owner keeps the lead" };
    const loads = await getDb().select({ uid: reLeads.assignedUserId, n: sql<number>`count(*)::int` }).from(reLeads)
      .where(and(eq(reLeads.userId, ownerId), inArray(reLeads.assignedUserId, team.map((t) => t.userId)), notInArray(reLeads.stage, [...FINAL]))).groupBy(reLeads.assignedUserId);
    const load = (id: string) => loads.find((l) => l.uid === id)?.n ?? 0;
    const pick = [...team].sort((x, y) => load(x.userId) - load(y.userId) || x.name.localeCompare(y.name))[0];
    target = pick.userId; reason = `Lowest open load (${load(pick.userId)} active leads): ${pick.name}`;
  }
  const row = await updateLead(actor, lead.id, { assignedUserId: target }, "ai");
  return { lead: leadDto(row, userId), assignedUserId: target, reason };
}
const nextSchema = z.object({ leadId: z.string().trim().min(1), nextAction: z.string().trim().min(1).max(300), dueInHours: z.number().min(0).max(24 * 120).optional().default(24) }).strict();
export async function leadSetNextAction(userId: string, input: unknown) {
  const b = nextSchema.parse(input);
  const actor = await actorFor(userId);
  const row = await updateLead(actor, b.leadId, { nextAction: b.nextAction, nextFollowUpAt: new Date(Date.now() + b.dueInHours * 3600_000).toISOString() }, "ai");
  return { lead: leadDto(row, userId), nextAction: row.nextAction, dueAt: row.nextFollowUpAt?.toISOString() ?? null };
}

// ---------- catalog playbooks (installed per user on first use) ----------
const L = "{{steps.capture.output.output.lead.id}}";
export const LEAD_PLAYBOOKS = [{
  code: "A1", name: "A1 New Lead Intake",
  rev: 2, // bump to upgrade installed copies (ensureLeadPlaybooks)
  description: "Received -> Understand -> Check -> Prepare -> Ask -> Execute. Guardrailed; with approval mode on, the first reply waits for the owner's Approve.",
  steps: [
    { id: "capture", kind: "api", title: "Received · capture + dedupe lead", inputs: { tool: "lead_capture", input: { text: "{{input.prompt}}", name: "{{input.name}}", email: "{{input.email}}", phone: "{{input.phone}}", interest: "{{input.interest}}", budget: "{{input.budget}}", source: "{{input.source}}", message: "{{input.message}}" } } },
    { id: "qualify", kind: "api", title: "Understand · qualify + score", inputs: { tool: "lead_qualify", input: { leadId: L } } },
    { id: "match", kind: "api", title: "Check · match available inventory", inputs: { tool: "lead_match_properties", input: { leadId: L, limit: 3 } } },
    { id: "assign", kind: "api", title: "Check · assign owner", inputs: { tool: "lead_assign", input: { leadId: L } } },
    { id: "prepare", kind: "api", title: "Prepare · draft first reply", inputs: { tool: "lead_draft_message", input: { leadId: L } } },
    { id: "ask", kind: "api", title: "Ask · owner approval (when approval mode is on)", inputs: { tool: "lead_approval_gate", input: { leadId: L } } },
    { id: "respond", kind: "api", title: "Execute · send first reply (guardrailed)", inputs: { tool: "lead_send_message", input: { leadId: L, channel: "{{steps.prepare.output.output.channel}}", subject: "{{steps.prepare.output.output.subject}}", body: "{{steps.prepare.output.output.body}}" } } },
    { id: "next", kind: "api", title: "Execute · set next action", inputs: { tool: "lead_set_next_action", input: { leadId: L, nextAction: "{{steps.qualify.output.output.lead.nextAction}}", dueInHours: 24 } } },
  ],
}];
// shortcut: no unique constraint, two concurrent first uses could install twice; add a unique index on (user_id, leadCatalogCode) if that shows up.
export async function ensureLeadPlaybooks(userId: string) {
  const existing = await getDb().select({ id: playbooks.id, code: sql<string>`${playbooks.metadata}->>'leadCatalogCode'`, rev: sql<string>`${playbooks.metadata}->>'rev'`, latestVersion: playbooks.latestVersion, metadata: playbooks.metadata }).from(playbooks)
    .where(and(eq(playbooks.userId, userId), sql`${playbooks.metadata}->>'leadCatalogCode' is not null`));
  const have = new Set(existing.map((e) => e.code));
  const now = new Date();
  const all: { code: string; name: string; description: string; steps: unknown[]; rev?: number }[] = [...LEAD_PLAYBOOKS, ...(await import("./re-lead-workflows.js")).CATALOG_PLAYBOOKS, ...(await import("./re-ops.js")).OPS_PLAYBOOKS]; // dynamic: that module imports this one
  for (const pb of all) { // upgrade installed copies when the catalog definition changed (new version; old runs keep theirs)
    const cur = existing.find((e) => e.code === pb.code);
    if (!cur || !pb.rev || Number(cur.rev || 1) >= pb.rev) continue;
    const version = cur.latestVersion + 1, metadata = { ...(cur.metadata as any), rev: pb.rev };
    await getDb().insert(playbookVersions).values({ id: newId("pbv"), playbookId: cur.id, userId, version, name: pb.name, description: pb.description, status: "published", steps: pb.steps, metadata, createdAt: now } as any);
    await getDb().update(playbooks).set({ latestVersion: version, description: pb.description, metadata, updatedAt: now } as any).where(eq(playbooks.id, cur.id));
    cacheDel(playbookCacheKey(userId));
  }
  for (const pb of all.filter((p) => !have.has(p.code))) {
    const id = newId("pb");
    const metadata = { origin: "re_lead_catalog", leadCatalogCode: pb.code, policy: "lead.autonomy.v2", rev: pb.rev ?? 1 };
    await getDb().insert(playbooks).values({ id, userId, name: pb.name, description: pb.description, status: "active", latestVersion: 1, metadata, createdAt: now, updatedAt: now } as any);
    await getDb().insert(playbookVersions).values({ id: newId("pbv"), playbookId: id, userId, version: 1, name: pb.name, description: pb.description, status: "published", steps: pb.steps, metadata, createdAt: now } as any);
  }
  if (have.size < all.length) cacheDel(playbookCacheKey(userId));
}

// ---------- follow-up / nurture / recycling cadence (M5) ----------
// Touch k is due CADENCE_DAYS[k] days after the cadence started; the first response itself belongs to intake (A1).
export const CADENCE_DAYS = [1, 3, 7, 14, 30, 60, 90];
export const RECYCLE_AFTER_DAYS = 90;
const CADENCE_STAGES = ["new", "contacting", "contacted", "qualified", "nurturing", "viewing", "offer", "closing", "dormant"];
const STOP_CHECKS = new Set(["consent", "reachable", "lead_open", "whatsapp_window"]); // whatsapp_window: no template, waiting would never help
const DAY = 86_400_000;
export function followUpBody(lead: { name: string; interest: string; stage: string }, step: number) {
  const first = firstName(lead.name) || "there"; const what = lead.interest ? ` about ${lead.interest}` : "";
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
    if ((lead.cadence as any)?.aiPaused) { results.push({ leadId: lead.id, outcome: "skipped", detail: "human took over" }); continue; } // schedule kept for hand-back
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
    await updateLead(actor, lead.id, update, "ai");
    await getDb().update(reLeads).set({ cadence }).where(eq(reLeads.id, lead.id));
    results.push({ leadId: lead.id, outcome, detail: blocked.join(", ") || r.status });
  }
  return { processed: results.length, results };
}

// ---------- viewings, offers, close verification (M6) ----------
// Viewings are local Helm calendar events (provider "helm"); they appear in Visits & Calendar. shortcut: no Google Calendar push yet, add via the calendar connector when configured.
const EARLY = ["new", "contacting", "contacted", "qualified", "nurturing", "dormant"];
const fmtWhen = (d: Date, tz: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(d);
const bookSchema = z.object({ leadId: z.string().trim().min(1), propertyId: z.string().trim().min(1), startsAt: z.string().datetime(), durationMinutes: z.number().int().min(15).max(240).optional().default(45), notify: z.boolean().optional().default(true) }).strict();
export async function leadBookViewing(userId: string, input: unknown) {
  const b = bookSchema.parse(input);
  const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const [prop] = await getDb().select().from(reProperties).where(and(eq(reProperties.id, b.propertyId), eq(reProperties.userId, lead.userId))).limit(1);
  if (!prop) throw new AppError({ code: "not_found", message: "Property not found", status: 404, retryable: false });
  if (!OPEN_STOCK.includes(prop.status as any)) throw new AppError({ code: "property_unavailable", message: `Property is ${prop.status}; only available stock can be viewed`, status: 400, retryable: false });
  const start = new Date(b.startsAt); const end = new Date(start.getTime() + b.durationMinutes * 60_000);
  if (start.getTime() < Date.now()) throw new AppError({ code: "viewing_in_past", message: "Viewing time must be in the future", status: 400, retryable: false });
  const [clash] = await getDb().select({ id: calendarEventsCache.id, title: calendarEventsCache.title }).from(calendarEventsCache)
    .where(and(eq(calendarEventsCache.userId, userId), lt(calendarEventsCache.startAt, end), gt(calendarEventsCache.endAt, start), sql`coalesce(${calendarEventsCache.raw}->>'outcome', '') <> 'cancelled'`)).limit(1);
  if (clash) throw new AppError({ code: "viewing_conflict", message: `Overlaps with: ${clash.title}`, status: 409, retryable: false, details: { eventId: clash.id } });
  const cfg = await getLeadSettings(lead.userId);
  const id = newId("evt");
  const [ev] = await getDb().insert(calendarEventsCache).values({ id, userId, provider: "helm", providerEventId: null, calendarId: "helm", title: `Viewing: ${prop.title} · ${lead.name}`, description: lead.interest, location: prop.area, startAt: start, endAt: end, allDay: false, timezone: cfg.timezone, attendees: [lead.email].filter(Boolean), raw: { kind: "re_viewing", leadId: lead.id, propertyId: prop.id, outcome: null } } as any).returning();
  const row = await updateLead(actor, lead.id, { ...(EARLY.includes(lead.stage) ? { stage: "viewing" as const } : {}), nextAction: `Viewing ${fmtWhen(start, cfg.timezone)}: confirm attendance, then record the outcome`, nextFollowUpAt: new Date(end.getTime() + 2 * 3600_000).toISOString() }, "ai");
  await logLead(lead.userId, lead.id, `Viewing booked · ${lead.name}`, `${prop.title} · ${fmtWhen(start, cfg.timezone)}`, { viewingId: id });
  const send = b.notify ? await leadSendMessage(userId, { leadId: lead.id, subject: `Viewing confirmed: ${prop.title}`, body: `Hi ${firstName(lead.name)},\n\nYour viewing of ${prop.title}${prop.area ? ` (${prop.area})` : ""} is booked for ${fmtWhen(start, cfg.timezone)}. Reply here if you need to change the time.` }, `viewing:${id}:confirm`) : null;
  return { viewing: { id: ev.id, title: ev.title, startAt: start.toISOString(), endAt: end.toISOString(), propertyId: prop.id, leadId: lead.id }, lead: leadDto(row, userId), confirmation: send ? { status: send.status, blockedBy: (send as any).blockedBy } : null };
}
const outcomeSchema = z.object({ viewingId: z.string().trim().min(1), outcome: z.enum(["attended", "no_show", "cancelled"]), feedback: z.string().trim().max(2000).optional() }).strict();
export async function leadViewingOutcome(userId: string, input: unknown) {
  const b = outcomeSchema.parse(input);
  const [ev] = await getDb().select().from(calendarEventsCache).where(and(eq(calendarEventsCache.id, b.viewingId), eq(calendarEventsCache.userId, userId), sql`${calendarEventsCache.raw}->>'kind' = 're_viewing'`)).limit(1);
  if (!ev) throw new AppError({ code: "not_found", message: "Viewing not found", status: 404, retryable: false });
  // Rule: completion needs an attendance outcome after the start time; cancelling is allowed any time.
  if (b.outcome !== "cancelled" && ev.startAt && ev.startAt.getTime() > Date.now()) throw new AppError({ code: "viewing_not_started", message: "Attendance can only be recorded after the viewing starts", status: 400, retryable: false });
  const raw = ev.raw as any; const actor = await actorFor(userId); const lead = await getLead(actor, raw.leadId);
  await getDb().update(calendarEventsCache).set({ raw: { ...raw, outcome: b.outcome, feedback: b.feedback ?? null, outcomeAt: new Date().toISOString() }, updatedAt: new Date() }).where(eq(calendarEventsCache.id, ev.id));
  const in24 = new Date(Date.now() + 24 * 3600_000).toISOString();
  const next = b.outcome === "attended" ? { nextAction: `Viewing done${b.feedback ? ` (${b.feedback.slice(0, 120)})` : ""}: follow up on feedback or prepare an offer`, nextFollowUpAt: in24 }
    : b.outcome === "no_show" ? { nextAction: "No-show: reach out and rebook the viewing", nextFollowUpAt: in24 }
    : { nextAction: "Viewing cancelled: rebook when the client is ready", nextFollowUpAt: in24 };
  const row = await updateLead(actor, lead.id, next, "ai");
  await logLead(lead.userId, lead.id, `Viewing ${b.outcome.replace("_", "-")} · ${lead.name}`, b.feedback ?? ev.title, { viewingId: ev.id });
  return { viewingId: ev.id, outcome: b.outcome, lead: leadDto(row, userId) };
}
const DEAL_STAGE_FOR: Record<string, string> = { made: "offer", countered: "negotiation", accepted: "agreement", rejected: "negotiation" };
async function dealForLead(ownerId: string, lead: typeof reLeads.$inferSelect, propertyId?: string) {
  const [d] = await getDb().select().from(reDeals).where(and(eq(reDeals.userId, ownerId), eq(reDeals.leadId, lead.id), notInArray(reDeals.stage, ["lost"]))).orderBy(desc(reDeals.updatedAt)).limit(1);
  if (d) return d;
  const [row] = await getDb().insert(reDeals).values({ id: newId("deal"), userId: ownerId, title: `${lead.name}${lead.interest ? ` · ${lead.interest}` : ""}`.slice(0, 300), clientName: lead.name, propertyId: propertyId ?? null, leadId: lead.id, stage: "offer", currency: "AED", notes: "" } as any).returning();
  return row;
}
const offerSchema = z.object({ leadId: z.string().trim().min(1), propertyId: z.string().trim().min(1).optional(), amountAed: z.number().int().positive().max(10_000_000_000), status: z.enum(["made", "countered", "accepted", "rejected"]), note: z.string().trim().max(1000).optional() }).strict();
// Records offers the client/seller/agent made. Helm never makes, accepts or commits to a price itself.
export async function leadRecordOffer(userId: string, input: unknown) {
  const b = offerSchema.parse(input);
  const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const deal = await dealForLead(lead.userId, lead, b.propertyId);
  const line = `${new Date().toISOString().slice(0, 10)} offer ${b.status}: AED ${b.amountAed.toLocaleString("en-US")}${b.note ? ` (${b.note})` : ""}`;
  const [d] = await getDb().update(reDeals).set({ stage: DEAL_STAGE_FOR[b.status], valueAed: b.amountAed, ...(b.propertyId ? { propertyId: b.propertyId } : {}), notes: `${deal.notes ? `${deal.notes}\n` : ""}${line}`, updatedAt: new Date() }).where(eq(reDeals.id, deal.id)).returning();
  const stage = b.status === "accepted" ? "closing" as const : "offer" as const;
  const row = await updateLead(actor, lead.id, { stage, nextAction: b.status === "accepted" ? "Offer accepted: coordinate closing and collect close evidence" : b.status === "rejected" ? "Offer rejected: discuss next move with the client" : "Offer in play: follow up on the response", nextFollowUpAt: new Date(Date.now() + 24 * 3600_000).toISOString() }, "ai");
  await logLead(lead.userId, lead.id, `Offer ${b.status} · ${lead.name}`, line, { dealId: d.id });
  return { deal: { id: d.id, stage: d.stage, valueAed: d.valueAed, notes: d.notes }, lead: leadDto(row, userId) };
}
const closeSchema = z.object({ leadId: z.string().trim().min(1), valueAed: z.number().int().positive().max(10_000_000_000), closedAt: z.string().datetime().optional(), evidence: z.string().trim().min(3).max(500), propertyId: z.string().trim().min(1).optional() }).strict();
// Close verification: Won needs value, close date and evidence (e.g. SPA/transfer reference); the linked property is marked sold.
export async function leadCloseWon(userId: string, input: unknown) {
  const b = closeSchema.parse(input);
  const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const closedAt = b.closedAt ? new Date(b.closedAt) : new Date();
  if (closedAt.getTime() > Date.now() + 60_000) throw new AppError({ code: "close_in_future", message: "Close date cannot be in the future", status: 400, retryable: false });
  const deal = await dealForLead(lead.userId, lead, b.propertyId);
  const [d] = await getDb().update(reDeals).set({ stage: "won", valueAed: b.valueAed, closedAt, ...(b.propertyId ? { propertyId: b.propertyId } : {}), notes: `${deal.notes ? `${deal.notes}\n` : ""}Closed ${closedAt.toISOString().slice(0, 10)} · AED ${b.valueAed.toLocaleString("en-US")} · evidence: ${b.evidence}`, updatedAt: new Date() }).where(eq(reDeals.id, deal.id)).returning();
  if (d.propertyId) await getDb().update(reProperties).set({ status: "sold", updatedAt: new Date() }).where(and(eq(reProperties.id, d.propertyId), eq(reProperties.userId, lead.userId)));
  const row = await updateLead(actor, lead.id, { stage: "won", nextAction: "Won: post-close care (handover, referral ask)", nextFollowUpAt: null }, "ai");
  await logLead(lead.userId, lead.id, `Deal won · ${lead.name}`, `AED ${b.valueAed.toLocaleString("en-US")} · evidence: ${b.evidence}`, { dealId: d.id });
  return { deal: { id: d.id, stage: d.stage, valueAed: d.valueAed, closedAt: d.closedAt?.toISOString() ?? null, propertyId: d.propertyId }, lead: leadDto(row, userId) };
}

// ---------- M8 channels: WhatsApp Cloud API + inbound replies / STOP opt-out ----------
export const whatsappConfigured = () => Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
export async function sendWhatsapp(to: string, body: string, template?: { name: string; language: string; params: string[] }): Promise<{ status: "succeeded" | "failed" | "outcome_unknown"; result: string }> {
  let r: Response;
  try {
    r = await fetch(`${env.WHATSAPP_API_BASE}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, { method: "POST", signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(template ? { messaging_product: "whatsapp", to, type: "template", template: { name: template.name, language: { code: template.language }, components: [{ type: "body", parameters: template.params.map((text) => ({ type: "text", text })) }] } }
        : { messaging_product: "whatsapp", to, type: "text", text: { body: body.slice(0, 4096) } }) });
  } catch (err: any) { return { status: "outcome_unknown", result: `WhatsApp request outcome unknown: ${err?.message || err}` }; } // may have been sent: never retried
  const j: any = await r.json().catch(() => ({}));
  if (r.ok && j?.messages?.[0]?.id) return { status: "succeeded", result: `WhatsApp accepted: ${j.messages[0].id}` };
  if (r.status >= 500) return { status: "outcome_unknown", result: `WhatsApp ${r.status}: ${j?.error?.message || "server error"}` };
  return { status: "failed", result: `WhatsApp ${r.status}: ${j?.error?.message || "rejected"}` };
}

const STOP_RE = /^\s*(stop|unsubscribe|opt[\s-]?out|cancel)\b/i;
// A reply from a lead (WhatsApp webhook or synced email). STOP -> opted out + cadence stopped; anything else -> connected + next action for a human.
type InChannel = "whatsapp" | "email" | "telegram" | "sms";
async function leadsFrom(channel: InChannel, from: string, ownerId?: string) {
  const digits = from.replace(/\D/g, "");
  const match = channel === "email" ? sql`lower(${reLeads.email}) = ${from.trim().toLowerCase()}` : channel === "telegram" ? eq(reLeads.telegramChatId, from) : sql`regexp_replace(${reLeads.phone}, '[^0-9]', '', 'g') = ${digits}`;
  if ((channel === "whatsapp" || channel === "sms") && digits.length < 6) return [];
  if (channel === "telegram" && !from) return [];
  return getDb().select().from(reLeads).where(and(match, ownerId ? eq(reLeads.userId, ownerId) : undefined)).limit(20);
}
// voice: "transcribed" = text is a voice-note transcript; "untranscribed" = audio we could not turn into text (no STT key, too big, provider error).
export async function recordInbound(channel: InChannel, from: string, text: string, ref: string, ownerId?: string, voice?: "transcribed" | "untranscribed") {
  const leads = await leadsFrom(channel, from, ownerId);
  if (STOP_RE.test(text)) await (await import("./volunteer-agent.js")).volunteerInbound(channel, from, true);
  const out: { leadId: string; outcome: string }[] = [];
  for (const lead of leads) {
    const [seen] = await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, lead.userId), sql`${activityEntries.metadata}->>'inboundRef' = ${ref}`)).limit(1);
    if (seen) { out.push({ leadId: lead.id, outcome: "duplicate" }); continue; } // provider retries the same webhook
    const actor = await actorFor(lead.userId);
    if (voice === "untranscribed") { // never guess what was said: ask the lead to type and put a person on it
      await logLead(lead.userId, lead.id, `Lead sent a voice note on ${channel} · ${lead.name}`, "Voice note not transcribed (speech-to-text not available). A person should listen to it.", { inboundRef: ref, channel, inbound: "voice", transcribed: false }, "attention");
      await updateLead(actor, lead.id, { contactState: "connected", nextAction: `Listen to ${channel} voice note from ${lead.name}`, nextFollowUpAt: new Date().toISOString() }, "ai");
      const r: any = await leadSendMessage(lead.userId, { leadId: lead.id, channel, body: `Thanks for the voice note, ${firstName(lead.name) || "there"}! 🎤 I can't listen to audio here, so could you type your message? **${actor.name}** will listen to it too.` }, `voice-ask:${ref}`, { reply: true });
      out.push({ leadId: lead.id, outcome: "voice_untranscribed", reply: r.status } as any);
    } else if (STOP_RE.test(text)) {
      if (lead.consent !== "opted_out") await updateLead(actor, lead.id, { contactState: "opted_out", nextFollowUpAt: null, nextAction: `Opted out by ${channel} reply; do not contact` }, "ai");
      await logLead(lead.userId, lead.id, `Lead opted out · ${lead.name}`, `${channel} reply: "${text.slice(0, 200)}". All automated messages stopped.`, { inboundRef: ref, channel, inbound: "opt_out" }, "done");
      out.push({ leadId: lead.id, outcome: "opted_out" });
    } else {
      await logLead(lead.userId, lead.id, voice ? `Lead sent a voice note on ${channel} · ${lead.name}` : `Lead replied on ${channel} · ${lead.name}`, (voice ? `🎤 Transcript: ${text}` : text).slice(0, 1000), { inboundRef: ref, channel, inbound: voice ? "voice" : "message", ...(voice ? { transcribed: true } : {}) }, "info");
      out.push({ leadId: lead.id, outcome: "replied", ...(await respondToInbound(actor, lead, channel, text, ref)) });
    }
  }
  return out;
}

// ---------- M23 voice notes: download the lead's audio, transcribe it, then handle it like a typed reply ----------
export const sttConfigured = () => Boolean(env.STT_API_KEY);
const MAX_AUDIO = 10 * 1024 * 1024;
export async function fetchAudio(url: string, headers: Record<string, string> = {}): Promise<ArrayBuffer | null> {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) }).catch(() => null);
  if (!r?.ok || Number(r.headers.get("content-length") || 0) > MAX_AUDIO) return null;
  const b = await r.arrayBuffer(); return b.byteLength && b.byteLength <= MAX_AUDIO ? b : null;
}
export async function transcribeAudio(bytes: ArrayBuffer, name: string, mime: string): Promise<string | null> {
  if (!sttConfigured()) return null;
  const fd = new FormData(); fd.append("file", new Blob([bytes], { type: mime }), name); fd.append("model", env.STT_MODEL);
  try {
    const r = await fetch(`${env.STT_BASE_URL.replace(/\/$/, "")}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${env.STT_API_KEY}` }, body: fd, signal: AbortSignal.timeout(60_000) });
    const j: any = await r.json().catch(() => ({}));
    return r.ok && typeof j?.text === "string" && j.text.trim() ? j.text.trim().slice(0, 4000) : null;
  } catch { return null; }
}
// Only known leads cost a download + transcription; strangers get the usual "open your agent's link" answer from the caller.
export async function recordVoiceNote(channel: "telegram" | "whatsapp", from: string, ref: string, load: () => Promise<{ bytes: ArrayBuffer; name: string; mime: string } | null>) {
  if (!(await leadsFrom(channel, from)).length) return [];
  if ((await getDb().select({ id: activityEntries.id }).from(activityEntries).where(sql`${activityEntries.metadata}->>'inboundRef' = ${ref}`).limit(1))[0]) return recordInbound(channel, from, "", ref); // retry: reports duplicate
  const a = sttConfigured() ? await load().catch(() => null) : null;
  const text = a ? await transcribeAudio(a.bytes, a.name, a.mime) : null;
  return text ? recordInbound(channel, from, text, ref, undefined, "transcribed") : recordInbound(channel, from, "", ref, undefined, "untranscribed");
}

// ---------- M21 Telegram Bot API: opt-in links, sends, inbound updates (webhook or worker polling) ----------
export const telegramConfigured = () => Boolean(env.TELEGRAM_BOT_TOKEN);
const tgSig = (v: string) => createHmac("sha256", `tg-link:${env.TELEGRAM_BOT_TOKEN ?? ""}`).update(v).digest("hex").slice(0, 12);
// Bots can only message people who pressed Start, so every lead conversation begins from a signed deep link (payload <= 64 chars):
// "v<volunteerId>" links a volunteer (lib/volunteer-agent.ts), "l<leadId>" links an existing lead, "o<ownerUserId>" is an owner's public link that creates a new lead.
export function telegramLink(kind: "l" | "o" | "v", id: string) {
  if (!telegramConfigured() || !env.TELEGRAM_BOT_USERNAME) return null;
  return `https://t.me/${env.TELEGRAM_BOT_USERNAME.replace(/^@/, "")}?start=${kind}${id}_${tgSig(kind + id)}`;
}
function readTelegramPayload(p: string) {
  const m = /^([lov])([A-Za-z0-9_]{1,50})_([0-9a-f]{12})$/.exec(p); if (!m) return null;
  const want = Buffer.from(tgSig(m[1] + m[2])), got = Buffer.from(m[3]);
  return want.length === got.length && timingSafeEqual(want, got) ? { kind: m[1] as "l" | "o" | "v", id: m[2] } : null;
}
const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
// Chat look: escaped text, **bold** markers become <b>, the "-- disclosure" tail becomes a small italic footer.
export const telegramHtml = (text: string) => { const [main, foot] = text.split(/\n\n-- (?=Sent by Helm)/); return esc(main).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>") + (foot ? `\n\n<i>🤖 ${esc(foot)}</i>` : ""); };
export async function sendTelegram(chatId: string, text: string): Promise<{ status: "succeeded" | "failed" | "outcome_unknown"; result: string }> {
  let r: Response;
  try { r = await fetch(`${env.TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: "POST", signal: AbortSignal.timeout(15_000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, text: telegramHtml(text).slice(0, 4096), parse_mode: "HTML", link_preview_options: { is_disabled: true } }) }); }
  catch (err: any) { return { status: "outcome_unknown", result: `Telegram request outcome unknown: ${String(err?.message || err).replaceAll(env.TELEGRAM_BOT_TOKEN ?? "\u0000", "***")}` }; } // may have been sent: never retried
  const j: any = await r.json().catch(() => ({}));
  if (r.ok && j?.ok && j.result?.message_id) return { status: "succeeded", result: `Telegram accepted: ${chatId}:${j.result.message_id}` };
  if (r.status >= 500) return { status: "outcome_unknown", result: `Telegram ${r.status}: ${j?.description || "server error"}` };
  return { status: "failed", result: `Telegram ${r.status}: ${j?.description || "rejected"}` };
}
const seenRef = async (ref: string) => Boolean((await getDb().select({ id: activityEntries.id }).from(activityEntries).where(sql`${activityEntries.metadata}->>'inboundRef' = ${ref}`).limit(1))[0]);
// One Bot API update. Private text messages only; /start <payload> links or creates the lead, /stop opts out, anything else is a lead reply.
export async function handleTelegramUpdate(u: any): Promise<{ leadId?: string; outcome: string }[]> {
  const m = u?.message ?? u?.edited_message;
  const audio = m?.voice ?? m?.audio;
  if (m?.chat?.type === "private" && audio?.file_id && typeof u.update_id === "number") {
    const chatId = String(m.chat.id);
    const out = await recordVoiceNote("telegram", chatId, `tg:${u.update_id}`, async () => {
      if (Number(audio.file_size || 0) > MAX_AUDIO) return null;
      const f: any = await (await fetch(`${env.TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/getFile?file_id=${encodeURIComponent(audio.file_id)}`, { signal: AbortSignal.timeout(15_000) })).json();
      const bytes = f?.ok && f.result?.file_path ? await fetchAudio(`${env.TELEGRAM_API_BASE}/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`) : null;
      return bytes ? { bytes, name: String(f.result.file_path).split("/").pop() || "voice.ogg", mime: audio.mime_type || "audio/ogg" } : null;
    });
    if (!out.length) await sendTelegram(chatId, "Hi! To chat with an agent, please open the Telegram link they shared with you.");
    return out.length ? out : [{ outcome: "unknown_chat" }];
  }
  if (!m || m.chat?.type !== "private" || typeof m.text !== "string" || typeof u.update_id !== "number") return [{ outcome: "ignored" }];
  const chatId = String(m.chat.id), ref = `tg:${u.update_id}`, text = m.text.trim();
  const start = /^\/start(?:\s+(\S+))?$/.exec(text);
  if (!start) {
    const out = await recordInbound("telegram", chatId, text.replace(/^\/stop\b/i, "STOP"), ref);
    if (!out.length && await (await import("./volunteer-agent.js")).volunteerInbound("telegram", chatId, false)) {
      await sendTelegram(chatId, /^(\/?stop)\b/i.test(text) ? "You will not get any more messages here." : "Thanks. Please open Volunteer Agent to answer tasks or check in; messages here are not read by the team.");
      return [{ outcome: "volunteer" }];
    }
    if (!out.length) await sendTelegram(chatId, "Hi! To chat with an agent, please open the Telegram link they shared with you.");
    return out.length ? out : [{ outcome: "unknown_chat" }];
  }
  if (await seenRef(ref)) return [{ outcome: "duplicate" }];
  if (!start[1]) { await sendTelegram(chatId, "Hi! To chat with an agent, please open the Telegram link they shared with you."); return [{ outcome: "start_without_link" }]; } // bare Start: no owner to attach the lead to
  const p = readTelegramPayload(start[1]);
  if (p?.kind === "v") {
    const linked = await (await import("./volunteer-agent.js")).linkVolunteerTelegram(p.id, chatId);
    await sendTelegram(chatId, linked ? `Hi ${firstName(linked.name)}, this chat is now linked to ${linked.organization}.${linked.optedOut ? " You opted out earlier, so nothing is sent until you turn messages on in your profile." : " Reply STOP at any time to opt out."}` : "This link is not valid any more. Please ask the organisation for a new one.");
    return [{ outcome: linked ? "volunteer_linked" : "invalid_link" }];
  }
  let lead: typeof reLeads.$inferSelect | undefined; let created = false;
  if (p?.kind === "l") [lead] = await getDb().select().from(reLeads).where(eq(reLeads.id, p.id)).limit(1);
  else if (p?.kind === "o" && (await getDb().select({ id: users.id }).from(users).where(eq(users.id, p.id)).limit(1))[0]) {
    [lead] = await getDb().select().from(reLeads).where(and(eq(reLeads.userId, p.id), eq(reLeads.telegramChatId, chatId))).limit(1); // same person pressing Start again
    if (!lead) {
      const name = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(" ").slice(0, 200) || (m.from?.username ? `@${m.from.username}` : "Telegram lead");
      const c = await leadCapture(p.id, { name, source: "telegram", message: "Started a Telegram chat from the agent's public link" });
      [lead] = await getDb().select().from(reLeads).where(eq(reLeads.id, c.lead.id)).limit(1); created = !c.duplicate;
    }
  }
  if (!lead) { await sendTelegram(chatId, "This link is not valid any more. Please ask your agent for a new one."); return [{ outcome: "invalid_link" }]; }
  // Pressing Start on the bot is an explicit opt-in to messages there; an earlier STOP still wins.
  await getDb().update(reLeads).set({ telegramChatId: chatId, ...(lead.consent === "unknown" ? { consent: "granted" } : {}), updatedAt: new Date() }).where(eq(reLeads.id, lead.id));
  await logLead(lead.userId, lead.id, `Telegram linked · ${lead.name}`, "Lead opened the opt-in link and started the bot", { inboundRef: ref, channel: "telegram", inbound: "opt_in" }, "done");
  const actor = await actorFor(lead.userId);
  const r: any = await leadSendMessage(lead.userId, { leadId: lead.id, channel: "telegram", body: `👋 Hi ${firstName(lead.name) || "there"}, welcome!\nYou're now connected with **${actor.name}** 🏡\n\n${lead.interest ? `I'll share the best options for **${lead.interest}** right here.` : "To find your perfect home, tell me:\n📍 Area or community\n🛏 Bedrooms\n💰 Budget"}\n\nAsk me for prices, photos or a viewing any time.` }, `tg-welcome:${ref}`, { reply: true });
  return [{ leadId: lead.id, outcome: created ? "lead_created" : "linked", reply: r.status } as any];
}
export async function leadTelegramLink(userId: string, input: any) {
  const leadId = typeof input?.leadId === "string" && input.leadId.trim() ? input.leadId.trim() : null;
  const lead = leadId ? await getLead(await actorFor(userId), leadId) : null; // access check
  const url = telegramLink(lead ? "l" : "o", lead ? lead.id : userId);
  if (!url) return { status: "not_configured", url: null, note: "Telegram bot is not connected (TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME)." };
  return { status: "ok", url, kind: lead ? "lead" : "owner", linked: Boolean(lead?.telegramChatId),
    note: lead ? `Send this to ${lead.name}: pressing Start links their Telegram chat to this lead and opts them in.` : "Public link: anyone who presses Start becomes a new lead for you." };
}
let tgOffset = 0, tgLastPoll = 0;
// Worker polling for setups without a public webhook URL (Telegram refuses getUpdates while a webhook is set, so polling runs only without TELEGRAM_WEBHOOK_SECRET).
export async function pollTelegram() {
  if (!telegramConfigured() || env.TELEGRAM_WEBHOOK_SECRET || Date.now() - tgLastPoll < 5_000) return [];
  tgLastPoll = Date.now();
  // Telegram allows one getUpdates consumer per bot (else 409). API inline workers and the worker all tick, so a Postgres lock picks one.
  return getDb().transaction(async (tx) => {
    const got: any = await tx.execute(sql`select pg_try_advisory_xact_lock(7262001) as ok`);
    if (!((got.rows ?? got)[0]?.ok)) return [] as string[];
    return pollTelegramLocked();
  });
}
async function pollTelegramLocked() {
  const r = await fetch(`${env.TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/getUpdates?timeout=0&offset=${tgOffset}&allowed_updates=${encodeURIComponent('["message","edited_message"]')}`, { signal: AbortSignal.timeout(15_000) });
  const j: any = await r.json().catch(() => ({}));
  if (!j?.ok) throw new Error(`Telegram getUpdates ${r.status}: ${j?.description || "failed"}`);
  const outcomes: string[] = [];
  for (const u of j.result ?? []) { outcomes.push(...(await handleTelegramUpdate(u)).map((o) => o.outcome)); tgOffset = Math.max(tgOffset, Number(u.update_id) + 1); } // replays after a restart are deduped by inboundRef
  return outcomes;
}

// ---------- M22 Twilio: SMS send + click-to-call (agent's phone rings first, then Twilio dials the lead) ----------
export const twilioConfigured = () => Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER);
async function twilioPost(path: string, form: Record<string, string>, label: string): Promise<{ status: "succeeded" | "failed" | "outcome_unknown"; result: string; sid?: string }> {
  let r: Response;
  try { r = await fetch(`${env.TWILIO_API_BASE}/Accounts/${env.TWILIO_ACCOUNT_SID}/${path}`, { method: "POST", signal: AbortSignal.timeout(15_000), body: new URLSearchParams(form),
    headers: { Authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" } }); }
  catch (err: any) { return { status: "outcome_unknown", result: `${label} request outcome unknown: ${err?.message || err}` }; } // may have gone out: never retried
  const j: any = await r.json().catch(() => ({}));
  if (r.ok && j?.sid) return { status: "succeeded", result: `${label} accepted: ${j.sid}`, sid: j.sid };
  if (r.status >= 500) return { status: "outcome_unknown", result: `${label} ${r.status}: ${j?.message || "server error"}` };
  return { status: "failed", result: `${label} ${r.status}: ${j?.message || "rejected"}` };
}
export const sendSms = (to: string, body: string) => twilioPost("Messages.json", { To: to, From: env.TWILIO_FROM_NUMBER!, Body: body.slice(0, 1600) }, "SMS");
const xml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const callSchema = z.object({ leadId: z.string().trim().min(1), agentPhone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, "agent phone in international format") }).strict();
export async function leadCallStart(userId: string, input: unknown) {
  const b = callSchema.parse(input);
  const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  // Calls use the same automatic checks as messages (kill switch, consent, valid phone, open lead, hours); a person is always on the line, so no AI disclosure is spoken.
  const guardrails = (await sendGuardrails(lead, "call")).filter((g) => g.check !== "frequency_cap");
  const failed = guardrails.filter((g) => !g.pass);
  if (failed.length) { await logLead(lead.userId, lead.id, `Call blocked · ${lead.name}`, failed.map((g) => `${g.check}: ${g.detail}`).join("; "), { call: "blocked", guardrails }, "blocked"); return { status: "blocked", blockedBy: failed.map((g) => g.check), guardrails }; }
  if (!twilioConfigured()) { await logLead(lead.userId, lead.id, `Call not started · ${lead.name}`, "Voice provider not configured. Nothing was dialled.", { call: "not_configured" }); return { status: "not_configured", note: "Voice provider (Twilio) is not configured; nothing was dialled." }; }
  const [recent] = await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, lead.userId), gte(activityEntries.createdAt, new Date(Date.now() - 120_000)), sql`${activityEntries.metadata}->>'leadId' = ${lead.id}`, sql`${activityEntries.metadata}->>'call' = 'started'`)).limit(1);
  if (recent) return { status: "started", duplicatePrevented: true, note: "A call to this lead was started in the last 2 minutes" }; // double-click / retry guard
  const leadPhone = `+${lead.phone.replace(/\D/g, "")}`, agentPhone = `+${b.agentPhone.replace(/\D/g, "")}`;
  const out = await twilioPost("Calls.json", { To: agentPhone, From: env.TWILIO_FROM_NUMBER!, Twiml: `<Response><Say>Connecting you to ${xml(lead.name)}.</Say><Dial callerId="${xml(env.TWILIO_FROM_NUMBER!)}" timeout="30"><Number>${xml(leadPhone)}</Number></Dial></Response>` }, "Call");
  const status = out.status === "succeeded" ? "started" : out.status;
  if (status === "started") await updateLead(actor, lead.id, { contactState: lead.contactState === "connected" ? "connected" : "attempted", ...(lead.stage === "new" ? { stage: "contacting" as const } : {}) }, "ai");
  await logLead(lead.userId, lead.id, status === "started" ? `Call started · ${lead.name}` : `Call ${status} · ${lead.name}`, out.result, { call: status, callSid: out.sid ?? null }, status === "started" ? "done" : "info");
  return { status, callSid: out.sid ?? null, result: out.result, guardrails };
}

// ---------- M24 AI qualification call: Twilio speech <Gather> loop on signed webhooks; Twilio does speech-to-text and text-to-speech ----------
const pubUrl = () => (env.API_PUBLIC_URL?.trim() || "").replace(/\/$/, "");
const callSig = (v: string) => createHmac("sha256", `ai-call:${env.TWILIO_AUTH_TOKEN ?? ""}`).update(v).digest("hex").slice(0, 16);
export function aiCallLinkOk(leadId: string, agentPhone: string, t: string) {
  const want = Buffer.from(callSig(`${leadId}|${agentPhone}`)), got = Buffer.from(String(t));
  return want.length === got.length && timingSafeEqual(want, got);
}
const aiCallUrl = (path: "ai" | "status", leadId: string, agentPhone: string, extra = "") => `${pubUrl()}/v1/re/webhooks/voice/${path}?lead=${encodeURIComponent(leadId)}&a=${encodeURIComponent(agentPhone)}&t=${callSig(`${leadId}|${agentPhone}`)}${extra}`;
const aiCallSchema = z.object({ leadId: z.string().trim().min(1), agentPhone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, "agent phone in international format").optional() }).strict();
export async function leadAiCallStart(userId: string, input: unknown) {
  const b = aiCallSchema.parse(input);
  const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const guardrails = (await sendGuardrails(lead, "call")).filter((g) => g.check !== "frequency_cap");
  const failed = guardrails.filter((g) => !g.pass);
  if (failed.length) { await logLead(lead.userId, lead.id, `AI call blocked · ${lead.name}`, failed.map((g) => `${g.check}: ${g.detail}`).join("; "), { call: "blocked", ai: true, guardrails }, "blocked"); return { status: "blocked", blockedBy: failed.map((g) => g.check), guardrails }; }
  if (!twilioConfigured() || !pubUrl()) { await logLead(lead.userId, lead.id, `AI call not started · ${lead.name}`, "Voice provider (Twilio) or public API URL not configured. Nothing was dialled.", { call: "not_configured", ai: true }); return { status: "not_configured", note: "AI calls need Twilio and API_PUBLIC_URL (Twilio must reach the webhooks); nothing was dialled." }; }
  const [recent] = await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, lead.userId), gte(activityEntries.createdAt, new Date(Date.now() - 120_000)), sql`${activityEntries.metadata}->>'leadId' = ${lead.id}`, sql`${activityEntries.metadata}->>'call' = 'ai_started'`)).limit(1);
  if (recent) return { status: "started", duplicatePrevented: true, note: "An AI call to this lead was started in the last 2 minutes" };
  const agent = b.agentPhone ? `+${b.agentPhone.replace(/\D/g, "")}` : "";
  const out = await twilioPost("Calls.json", { To: `+${lead.phone.replace(/\D/g, "")}`, From: env.TWILIO_FROM_NUMBER!, Url: aiCallUrl("ai", lead.id, agent, "&turn=0"), StatusCallback: aiCallUrl("status", lead.id, agent) }, "AI call");
  const status = out.status === "succeeded" ? "started" : out.status;
  if (status === "started") await updateLead(actor, lead.id, { contactState: lead.contactState === "connected" ? "connected" : "attempted", ...(lead.stage === "new" ? { stage: "contacting" as const } : {}) }, "ai");
  await logLead(lead.userId, lead.id, status === "started" ? `AI call started · ${lead.name}` : `AI call ${status} · ${lead.name}`, out.result, { call: status === "started" ? "ai_started" : status, ai: true, callSid: out.sid ?? null }, status === "started" ? "done" : "info");
  return { status, callSid: out.sid ?? null, result: out.result, guardrails };
}
const CALL_QUESTIONS: Record<string, string> = { "property type/size": "What type of property are you looking for, and how many bedrooms?", budget: "What budget range are you working with?", timeline: "When are you planning to move or buy?", area: "Which areas or communities do you prefer?" };
const NO_CALLS = /\b(stop|don'?t call|do not call|remove (me|my number)|unsubscribe)\b/i;
const say = (t: string) => `<Say>${xml(t)}</Say>`;
// One webhook hit per turn. Returns TwiML. Answers are kept in the lead's notes, so the normal rule-based qualification reads them.
export async function aiCallTurn(q: { lead: string; a: string; turn?: string; silent?: string; asked?: string }, p: Record<string, string>) {
  const [lead] = await getDb().select().from(reLeads).where(eq(reLeads.id, q.lead)).limit(1);
  if (!lead) return `<Response>${say("Sorry, this call cannot continue. Goodbye.")}<Hangup/></Response>`;
  const actor = await actorFor(lead.userId); const turn = Math.max(0, Number(q.turn) || 0), agent = q.a || "";
  const ref = `call:${p.CallSid || "x"}:${turn}`;
  const asked = String(q.asked ?? "").split(",").filter((x) => CALL_QUESTIONS[x]); // each question at most once, so an unclear answer never loops
  const next = (extra = "", key = "") => xml(aiCallUrl("ai", lead.id, agent, `&turn=${turn + 1}&asked=${encodeURIComponent([...asked, key].filter(Boolean).join(","))}${extra}`));
  const ask = (text: string, key = "") => `<Gather input="speech" action="${next("", key)}" method="POST" speechTimeout="auto" timeout="6">${say(text)}</Gather><Redirect method="POST">${next("&silent=1", key)}</Redirect>`;
  const end = (text: string) => `<Response>${say(text)}<Hangup/></Response>`;
  const missing = (l: typeof lead) => { const qq = qualifyText(l).qualification; return [...qq.missing.filter((m) => CALL_QUESTIONS[m]), ...(!l.interest.trim() ? ["area"] : [])].filter((m) => !asked.includes(m)); };
  if (lead.consent === "opted_out" || lead.stage === "won" || lead.stage === "lost") return end("Sorry to bother you. Goodbye.");
  const speech = String(p.SpeechResult ?? "").trim().slice(0, 500);
  if (turn === 0) {
    await logLead(lead.userId, lead.id, `AI call answered · ${lead.name}`, "Lead picked up; AI disclosed itself and started qualification", { call: "ai_answered", ai: true, callSid: p.CallSid ?? null, inboundRef: ref });
    const m = missing(lead);
    const hi = `Hi ${firstName(lead.name) || "there"}, this is Helm, an AI assistant calling for ${actor.name} about your property enquiry. You can say agent at any time to speak to a person.`;
    return `<Response>${say(hi)}${ask(m.length ? CALL_QUESTIONS[m[0]] : "How can we help with your property search?", m[0])}</Response>`;
  }
  if (!speech) { // silence: ask once more, then end politely
    if (q.silent && turn >= 2) { await logLead(lead.userId, lead.id, `AI call ended (no answer) · ${lead.name}`, "Lead stopped answering; call ended", { call: "ai_silent", ai: true }); return end(`No problem, ${actor.name} will follow up by message. Goodbye.`); }
    const last = asked[asked.length - 1]; return `<Response>${ask(`Sorry, I didn't catch that. ${last ? CALL_QUESTIONS[last] : "Is there anything else?"}`)}</Response>`;
  }
  if ((await getDb().select({ id: activityEntries.id }).from(activityEntries).where(sql`${activityEntries.metadata}->>'inboundRef' = ${ref}`).limit(1))[0]) return `<Response>${ask("Sorry, could you say that again?")}</Response>`; // Twilio retry of the same turn
  await logLead(lead.userId, lead.id, `Lead said on AI call · ${lead.name}`, `🎙 ${speech}`, { call: "ai_speech", ai: true, inboundRef: ref, inbound: "voice" });
  if (NO_CALLS.test(speech)) {
    await updateLead(actor, lead.id, { contactState: "opted_out", nextFollowUpAt: null, nextAction: "Opted out on AI call; do not contact" }, "ai");
    await logLead(lead.userId, lead.id, `Lead opted out · ${lead.name}`, `Said on AI call: "${speech}". All automated contact stopped.`, { call: "ai_opt_out", ai: true }, "done");
    return end("Understood. We won't contact you again. Goodbye.");
  }
  const intent = classifyReply(speech);
  if (intent === "handoff" || intent === "escalate") {
    await updateLead(actor, lead.id, { contactState: "connected", nextAction: `Call ${lead.name} back: asked for a person on the AI call ("${speech.slice(0, 120)}")`, nextFollowUpAt: new Date().toISOString() }, "ai");
    await getDb().update(reLeads).set({ cadence: { ...(lead.cadence as any), aiPaused: true, pausedReason: "asked for a person on AI call" } }).where(eq(reLeads.id, lead.id));
    for (const uid of new Set([lead.userId, lead.assignedUserId].filter(Boolean) as string[])) await getDb().insert(notifications).values({ id: newId("ntf"), userId: uid, title: `Call back: ${lead.name}`.slice(0, 300), body: `Asked for a person on the AI call: "${speech.slice(0, 200)}"`, read: false, taskId: null, actionId: null, metadata: { kind: "re_lead", leadId: lead.id, handoff: true } } as any);
    await logLead(lead.userId, lead.id, `AI call handed to a person · ${lead.name}`, agent ? `Transferring to ${actor.name}` : `${actor.name} will call back`, { call: "ai_handoff", ai: true }, "attention");
    return agent ? `<Response>${say(`Of course, connecting you to ${actor.name} now.`)}<Dial callerId="${xml(env.TWILIO_FROM_NUMBER!)}" timeout="30"><Number>${xml(agent)}</Number></Dial></Response>` : end(`Of course. ${actor.name} will call you back shortly. Goodbye.`);
  }
  if (intent === "not_interested" || intent === "bought_elsewhere") {
    await updateLead(actor, lead.id, intent === "bought_elsewhere" ? { contactState: "connected", stage: "lost", lostReason: "Bought or rented elsewhere (AI call)", nextFollowUpAt: null, nextAction: "Closed: lead bought elsewhere" } : { contactState: "connected", ...(LATE.includes(lead.stage) ? {} : { stage: "nurturing" as const }), nextFollowUpAt: new Date(Date.now() + 60 * DAY).toISOString(), nextAction: "Not interested for now (AI call); check in in 60 days" }, "ai");
    return end("Thanks for letting us know. Have a great day. Goodbye.");
  }
  const [row] = await getDb().update(reLeads).set({ notes: `${lead.notes}\n[AI call] ${speech}`.trim().slice(-8000), contactState: "connected", updatedAt: new Date() }).where(eq(reLeads.id, lead.id)).returning();
  const m = missing(row);
  if (m.length && turn < 6) return `<Response>${ask(`Thanks. ${CALL_QUESTIONS[m[0]]}`, m[0])}</Response>`;
  const r = await leadQualify(lead.userId, { leadId: lead.id });
  const qq = r.qualification as any;
  const summary = [qq.beds && `${qq.beds} bedroom`, qq.propertyType, qq.budgetAed && `budget around AED ${Number(qq.budgetAed).toLocaleString("en-US")}`, qq.timeline && qq.timeline !== "unknown" && `timeline ${qq.timeline}`].filter(Boolean).join(", ");
  await updateLead(actor, lead.id, { nextAction: `Send matching options after AI call (${summary || "see notes"})`.slice(0, 300), nextFollowUpAt: new Date().toISOString(), ...(!r.stageChanged && (lead.stage === "new" || lead.stage === "contacting") ? { stage: "contacted" as const } : {}) }, "ai");
  await logLead(lead.userId, lead.id, `AI call summary · ${lead.name}`, `Captured: ${summary || "no clear answers"}. Score ${r.score}. Still missing: ${qualifyText(row).qualification.missing.join(", ") || "nothing"}.`, { call: "ai_summary", ai: true, score: r.score, qualification: qq }, "done");
  return end(`Thank you! I've noted ${summary || "your details"}. ${actor.name} will send you matching options shortly. Goodbye.`);
}
const CALL_END: Record<string, string> = { completed: "ended", busy: "busy", "no-answer": "not answered", failed: "failed", canceled: "cancelled" };
export async function aiCallStatus(q: { lead: string }, p: Record<string, string>) {
  const label = CALL_END[String(p.CallStatus)]; if (!label) return;
  const [lead] = await getDb().select().from(reLeads).where(eq(reLeads.id, q.lead)).limit(1); if (!lead) return;
  const ref = `callstatus:${p.CallSid}:${p.CallStatus}`;
  if ((await getDb().select({ id: activityEntries.id }).from(activityEntries).where(sql`${activityEntries.metadata}->>'inboundRef' = ${ref}`).limit(1))[0]) return;
  await logLead(lead.userId, lead.id, `AI call ${label} · ${lead.name}`, `Twilio status ${p.CallStatus}${p.CallDuration ? `, ${p.CallDuration}s` : ""}`, { call: `ai_${p.CallStatus}`, ai: true, inboundRef: ref }, label === "ended" ? "done" : "info");
  if (label !== "ended" && lead.consent !== "opted_out") await updateLead(await actorFor(lead.userId), lead.id, { nextAction: `AI call ${label}: send a message or try again later`, nextFollowUpAt: new Date(Date.now() + 3 * 3600_000).toISOString() }, "ai");
}

// ---------- M9 conversational agent: classify the reply, answer it, move the lead ----------
const INTENTS: [string, RegExp][] = [
  // §7 human handoff: legal / complaint / anger -> AI stops and a person answers (checked first so it wins over e.g. "refund on the viewing").
  ["escalate", /\b(lawyers?|legal action|solicitor|court|sue|suing|police|complaint|complain(ed|ing)?|refund|scam|fraud|cheat(ed|ing)?|harass(ment|ing)?|unacceptable|disgusting|terrible service|worst service|furious|angry|ridiculous)\b/i],
  ["handoff", /\b(call me|ring me|phone me|speak (to|with)|talk (to|with)|real person|a human|an agent)\b/i],
  ["bought_elsewhere", /\b(already (bought|purchased|rented|found|signed)|bought (elsewhere|another)|found (a|another|my) (place|property|home|flat|apartment|villa))\b/i],
  ["not_interested", /\b(not interested|no longer (looking|interested)|not looking|no thanks|no thank you)\b/i],
  ["viewing", /\b(view|viewing|visit|see (it|the|this|that)|come (by|and see)|show me)\b/i],
  ["info", /\b(price|how much|cost|details|more info|information|photos?|pictures?|floor ?plans?|payment plan|available|availability|options|what do you have)\b/i],
];
export const classifyReply = (text: string) => INTENTS.find(([, re]) => re.test(text))?.[0] ?? "other";
const LATE = ["viewing", "offer", "closing"];
// M25: the model only words open-ended replies; what happens to the lead stays deterministic. Anything it says must come from the data we give it.
const REPLY_SYS = "You write ONE short chat reply (max 3 sentences, max 2 emoji) from a real-estate assistant to a property lead. Use only facts in the JSON. Never invent prices, properties, availability, discounts, fees or promises. Mention properties only from `properties`, with their exact title in **bold** and exact price. If something needs a person's decision, say the agent will confirm. No links, no sign-off, no mention of being an AI (a disclosure is added automatically). Reply in the lead's language. `fallback` shows the intent of the reply; keep that intent. Return only the reply text.";
export function replyGuard(out: string, allowedNumbers: string[]) {
  if (!out || out.length > 700 || /https?:\/\/|www\.|@\w+\.\w|Sent by Helm/i.test(out)) return false;
  const nums = (t: string) => (t.match(/\d[\d,.]*\d|\d/g) ?? []).map((x) => x.replace(/,/g, "")).filter((x) => x.replace(/\D/g, "").length >= 4);
  const ok = new Set(allowedNumbers.flatMap(nums)); return nums(out).every((x) => ok.has(x)); // every long number (prices, phones) must come from our data
}
async function aiWordReply(lead: typeof reLeads.$inferSelect, actor: { name: string }, channel: string, intent: string, text: string, top: any[], price: (m: any) => string, fallback: string) {
  if (!aiConfig.apiKey) return fallback;
  const properties = top.map((m: any) => ({ title: m.title, area: m.area, beds: m.beds ?? null, price: price(m) }));
  try {
    const r: any = await aiComplete({ temperature: 0.4, max_tokens: 220, messages: [{ role: "system", content: REPLY_SYS }, { role: "user", content: JSON.stringify({ channel, agent: actor.name, lead: { firstName: firstName(lead.name) || "there", interest: lead.interest, budget: lead.budget }, intent, message: text.slice(0, 1000), properties, fallback }) }] }, { userId: lead.userId, purpose: "re_lead_reply", timeoutMs: 20_000 });
    const out = String(r.choices?.[0]?.message?.content ?? "").trim().replace(/^"|"$/g, "");
    return replyGuard(out, [...properties.map((p) => `${p.price} ${p.title}`), lead.budget, lead.interest, text]) ? out : fallback;
  } catch { return fallback; } // budget cap, provider down: the template still answers
}
async function respondToInbound(actor: { id: string; email: string; name: string }, lead: typeof reLeads.$inferSelect, channel: "whatsapp" | "email" | "telegram" | "sms", text: string, ref: string) {
  const q = text.replace(/\s+/g, " ").trim().slice(0, 120);
  const toHuman = { contactState: "connected" as const, nextAction: `Reply to ${channel} message: "${q}"`, nextFollowUpAt: new Date().toISOString() };
  if ((lead.cadence as any)?.aiPaused) { await updateLead(actor, lead.id, toHuman, "ai"); return { intent: "human_owned", reply: null }; } // a person owns the conversation
  const intent = classifyReply(text); const first = firstName(lead.name) || "there"; const soon = new Date().toISOString();
  if (intent === "escalate") { // no AI reply at all: a person must answer
    await updateLead(actor, lead.id, { ...toHuman, nextAction: `ESCALATED (complaint/legal): reply personally to "${q}"`.slice(0, 300) }, "ai");
    await getDb().update(reLeads).set({ cadence: { ...(lead.cadence as any), aiPaused: true, pausedReason: "escalated: complaint/legal" } }).where(eq(reLeads.id, lead.id));
    for (const uid of new Set([lead.userId, lead.assignedUserId].filter(Boolean) as string[])) await getDb().insert(notifications).values({ id: newId("ntf"), userId: uid, title: `Escalation: ${lead.name}`.slice(0, 300), body: `AI stopped. ${channel} message needs a person: "${q}"`, read: false, taskId: null, actionId: null, metadata: { kind: "re_lead", leadId: lead.id, escalation: true } } as any);
    await logLead(lead.userId, lead.id, `Escalated to a person · ${lead.name}`, `AI stopped on a complaint/legal message: "${q}"`, { intent }, "attention");
    return { intent, reply: null };
  }
  const early = ["new", "contacting"].includes(lead.stage) ? { stage: "contacted" as const } : {};
  const top = intent === "viewing" || intent === "info" ? (await leadMatchProperties(lead.userId, { leadId: lead.id, limit: 3 })).matches : [];
  const price = (m: any) => m.priceLabel || (m.priceAed ? `AED ${Number(m.priceAed).toLocaleString("en-US")}` : "price on request");
  let body: string; let update: Parameters<typeof updateLead>[2]; let pause = false;
  if (intent === "handoff") { body = `Of course, ${first}! 📞 **${actor.name}** will call you shortly.`; update = { ...toHuman, ...early, nextAction: `Call ${lead.name}: asked for a person ("${q}")` }; pause = true; }
  else if (intent === "bought_elsewhere") { body = `Thanks for letting us know, ${first}, and congratulations! 🎉 If you ever need anything, just message us.`; update = { contactState: "connected", stage: "lost", lostReason: "Bought or rented elsewhere (lead reply)", nextFollowUpAt: null, nextAction: "Closed: lead bought elsewhere" }; }
  else if (intent === "not_interested") { body = `Understood, ${first} 👍 I'll pause the updates and check in again in a couple of months.`; update = { contactState: "connected", ...(LATE.includes(lead.stage) ? {} : { stage: "nurturing" as const }), nextFollowUpAt: new Date(Date.now() + 60 * DAY).toISOString(), nextAction: "Not interested for now; AI check-in in 60 days" }; }
  else if (intent === "viewing") { body = `Great, ${first}! 📅 I'll arrange a viewing${top[0] ? ` of **${top[0].title}** (${top[0].area})` : ""}.\nWhich day and time suit you best?`; update = { contactState: "connected", ...early, nextAction: `Book viewing: lead asked ("${q}")`, nextFollowUpAt: soon }; }
  else if (intent === "info") {
    body = top.length ? `🏡 Homes that match, ${first}:\n\n${top.map((m: any) => `• **${m.title}** · ${m.area}\n   💰 ${price(m)}`).join("\n\n")}\n\nWould you like to view any of these? 📅` : `Thanks, ${first}! 🔎 I'm checking what's available that fits and will send options shortly.`;
    update = { contactState: "connected", ...early, nextAction: top.length ? `Sent ${top.length} options; follow up on viewing` : "No stock matched; send options manually", nextFollowUpAt: top.length ? new Date(Date.now() + DAY).toISOString() : soon };
  } else { body = lead.interest || lead.budget ? `Thanks, ${first}! 🙌 I've passed this to **${actor.name}**, who'll get back to you shortly.\nMeanwhile, ask me for prices, photos or a viewing.` : `Thanks, ${first}! 🙌 To find your perfect home, tell me:\n📍 Area or community\n🛏 Bedrooms\n💰 Budget`; update = { ...toHuman, ...early }; }
  if (intent === "info" || intent === "viewing" || intent === "other") body = await aiWordReply(lead, actor, channel, intent, text, top, price, body);
  // Reply first (guardrails see the lead as it was, e.g. still open), then apply the stage change.
  const r: any = await leadSendMessage(lead.userId, { leadId: lead.id, channel, body, ...(channel === "email" ? { subject: `Re: ${lead.interest ? `Your property enquiry: ${lead.interest}` : "Your property enquiry"}`.slice(0, 300) } : {}) }, `reply:${ref}`, { reply: true });
  await updateLead(actor, lead.id, update, "ai");
  if (pause) await getDb().update(reLeads).set({ cadence: { ...(lead.cadence as any), aiPaused: true, pausedReason: "lead asked for a person" } }).where(eq(reLeads.id, lead.id));
  const rules = await runAutomationRules(lead.userId, lead.id, "reply_intent", { intent, ref });
  return { intent, reply: r.status as string, rules };
}

// Email replies (incl. STOP): synced Gmail messages from lead addresses, each processed once (inboundRef), only the last 2 days so old mail never triggers replies.
export const stripQuoted = (t: string) => t.split(/\r?\n\s*(?:On .{0,300}wrote:|>|From:|-----Original Message)/i)[0].trim();
export async function processEmailReplies(now = new Date(), ownerId?: string) {
  const rows = await getDb().execute(sql`select distinct on (m.id) m.id, m.user_id, m.from_email, coalesce(nullif(m.body_text, ''), m.snippet) as text from mail_messages m
    join re_leads l on l.user_id = m.user_id and lower(l.email) = lower(m.from_email)
    where m.received_at > l.created_at and m.received_at > ${new Date(now.getTime() - 2 * DAY)}
      and not exists (select 1 from activity_entries a where a.user_id = m.user_id and a.metadata->>'inboundRef' = 'mail:' || m.id)
      ${ownerId ? sql`and m.user_id = ${ownerId}` : sql``} order by m.id limit 100`);
  const res = { optedOut: 0, replied: 0 };
  for (const m of ((rows as any).rows ?? rows) as any[]) for (const x of await recordInbound("email", m.from_email, stripQuoted(String(m.text ?? "")), `mail:${m.id}`, m.user_id)) {
    if (x.outcome === "opted_out") res.optedOut++; else if (x.outcome === "replied") res.replied++;
  }
  return res;
}

// ---------- M10 cold outreach ----------
// Cold = we start the conversation, so explicit consent ("granted") is required on top of the normal guardrails; leads contacted in the last 30 days are skipped.
// shortcut: WhatsApp free text is rejected by Meta outside the 24h window (honestly reported as failed); approved templates are needed for WhatsApp cold outreach.
const outreachSchema = z.object({ leadIds: z.array(z.string().trim().min(1)).min(1).max(200).optional(), stage: z.enum(["new", "contacting", "contacted", "qualified", "nurturing", "dormant"]).optional(),
  message: z.string().trim().min(10).max(2000), subject: z.string().trim().max(300).optional(), channel: z.enum(["email", "whatsapp", "telegram"]).optional() }).strict()
  .refine((b) => b.leadIds || b.stage, { message: "Give leadIds or a stage" });
export async function leadOutreach(userId: string, input: unknown) {
  const b = outreachSchema.parse(input);
  const actor = await actorFor(userId);
  const targets = b.leadIds ? await Promise.all(b.leadIds.map((id) => getLead(actor, id)))
    : (await getDb().select().from(reLeads).where(and(eq(reLeads.userId, userId), eq(reLeads.stage, b.stage!))).limit(200));
  const campaignId = `outreach_${createHash("sha256").update(`${userId}:${b.message}:${b.subject ?? ""}:${targets.map((t) => t.id).sort().join(",")}`).digest("hex").slice(0, 16)}`; // same request -> same sends -> no duplicates
  const now = Date.now(); const results: { leadId: string; name: string; outcome: string; detail?: string }[] = [];
  for (const lead of targets) {
    if (lead.consent !== "granted") { results.push({ leadId: lead.id, name: lead.name, outcome: "skipped", detail: "consent not granted" }); continue; }
    if (lead.lastContactAt && now - lead.lastContactAt.getTime() < 30 * DAY) { results.push({ leadId: lead.id, name: lead.name, outcome: "skipped", detail: "contacted in last 30 days" }); continue; }
    const first = firstName(lead.name) || "there";
    const r: any = await leadSendMessage(userId, { leadId: lead.id, body: b.message.replace(/\{first\}/g, first), ...(b.subject ? { subject: b.subject } : {}), ...(b.channel ? { channel: b.channel } : {}) }, `${campaignId}:${lead.id}`);
    if (r.status === "sent" && !r.duplicatePrevented) await updateLead(actor, lead.id, { ...(lead.stage === "new" ? { stage: "contacting" as const } : {}), nextFollowUpAt: new Date(now + CADENCE_DAYS[1] * DAY).toISOString(), nextAction: "Outreach sent; follow-up 2/7 scheduled" }, "ai").then(() =>
      getDb().update(reLeads).set({ cadence: { ...(lead.cadence as any), step: 1, startedAt: new Date(now).toISOString() } }).where(eq(reLeads.id, lead.id)));
    results.push({ leadId: lead.id, name: lead.name, outcome: r.status, detail: r.status === "blocked" ? (r.blockedBy ?? []).join(", ") : r.duplicatePrevented ? "already sent in this campaign" : undefined });
  }
  const count = (o: string) => results.filter((x) => x.outcome === o).length;
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: `Outreach campaign · ${targets.length} leads`, detail: `${count("sent")} sent, ${count("skipped")} skipped, ${count("blocked")} blocked, ${results.length - count("sent") - count("skipped") - count("blocked")} not delivered`, status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead_campaign", campaignId, by: "ai" } } as any);
  return { campaignId, targeted: targets.length, sent: count("sent"), skipped: count("skipped"), blocked: count("blocked"), results };
}

// ---------- M11 enrichment (derived only: no external data provider) ----------
// Facts go to qualification.enrichment with source "derived"; every changed field is logged (never silent). Phone country is where the number is registered, not nationality.
const TZ_CC: Record<string, string> = { "Asia/Dubai": "971", "Asia/Riyadh": "966", "Asia/Qatar": "974", "Asia/Bahrain": "973", "Asia/Kuwait": "965", "Asia/Muscat": "968", "Africa/Cairo": "20", "Europe/London": "44", "Asia/Kolkata": "91", "Asia/Karachi": "92" };
const CC_COUNTRY = Object.entries({ "971": "United Arab Emirates", "966": "Saudi Arabia", "974": "Qatar", "973": "Bahrain", "965": "Kuwait", "968": "Oman", "962": "Jordan", "961": "Lebanon", "20": "Egypt", "90": "Turkey", "98": "Iran",
  "44": "United Kingdom", "353": "Ireland", "49": "Germany", "33": "France", "39": "Italy", "31": "Netherlands", "41": "Switzerland", "7": "Russia/Kazakhstan", "1": "United States/Canada", "61": "Australia",
  "91": "India", "92": "Pakistan", "880": "Bangladesh", "94": "Sri Lanka", "63": "Philippines", "86": "China", "65": "Singapore", "27": "South Africa", "234": "Nigeria", "254": "Kenya" }).sort((x, y) => y[0].length - x[0].length);
const PERSONAL_DOMAINS = new Set(["gmail.com", "googlemail.com", "yahoo.com", "hotmail.com", "outlook.com", "live.com", "msn.com", "icloud.com", "me.com", "aol.com", "proton.me", "protonmail.com", "gmx.com", "yandex.com", "yandex.ru", "mail.ru", "example.com"]);
export function normalizePhone(raw: string, tz: string) {
  const t = raw.trim(); const d = t.replace(/\D/g, ""); const cc = TZ_CC[tz];
  if (d.length < 7) return t;
  if (t.startsWith("+")) return `+${d}`;
  if (d.startsWith("00")) return `+${d.slice(2)}`;
  if (cc && d.startsWith(cc) && d.length >= cc.length + 7) return `+${d}`;
  if (cc && d.startsWith("0") && d.length >= 9 && d.length <= 11) return `+${cc}${d.slice(1)}`; // local trunk 0 -> owner's country
  return t; // unknown format: keep as typed
}
export const phoneCountry = (e164: string) => e164.startsWith("+") ? CC_COUNTRY.find(([cc]) => e164.slice(1).startsWith(cc))?.[1] ?? null : null;
const tidyName = (n: string) => { const t = n.trim().replace(/\s+/g, " "); return t === t.toLowerCase() || t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase()) : t; };
export async function leadEnrich(userId: string, input: unknown) {
  const b = z.object({ leadId: z.string().trim().min(1) }).strict().parse(input);
  const lead = await getLead(await actorFor(userId), b.leadId); const owner = await actorFor(lead.userId);
  const { timezone } = await getLeadSettings(lead.userId);
  const changes: { field: string; from: string; to: string }[] = []; const update: Parameters<typeof updateLead>[2] = {};
  let possibleDuplicateOf: string | null = null;
  const phone = normalizePhone(lead.phone, timezone);
  if (phone !== lead.phone) {
    const dup = await findDuplicate(lead.userId, "", phone, lead.id);
    if (dup) possibleDuplicateOf = dup.id; else { update.phone = phone; changes.push({ field: "phone", from: lead.phone, to: phone }); }
  }
  const name = tidyName(lead.name); if (name !== lead.name && name) { update.name = name; changes.push({ field: "name", from: lead.name, to: name }); }
  const domain = (lead.email.split("@")[1] ?? "").toLowerCase(); const business = Boolean(domain) && !PERSONAL_DOMAINS.has(domain);
  const enrichment = { phoneCountry: phoneCountry(phone), emailType: domain ? (business ? "business" : "personal") : null, companyDomain: business ? domain : null,
    company: business ? tidyName(domain.split(".")[0].replace(/[-_]/g, " ")) : null, possibleDuplicateOf, source: "derived", enrichedAt: new Date().toISOString() };
  const row = await updateLead(owner, lead.id, { ...update, qualification: { ...(lead.qualification as any), enrichment } }, "ai");
  if (changes.length || possibleDuplicateOf) await logLead(lead.userId, lead.id, `Lead enriched · ${row.name}`,
    [...changes.map((c) => `${c.field}: "${c.from}" -> "${c.to}"`), possibleDuplicateOf ? `possible duplicate of ${possibleDuplicateOf} (phone not changed)` : ""].filter(Boolean).join("; "), { tool: "lead_enrich", changes, possibleDuplicateOf });
  return { lead: leadDto(row, userId), changes, enrichment };
}

// ---------- M12 WhatsApp delivery receipts ----------
// Meta status callbacks (sent/delivered/read/failed) for messages we sent. Audited once per status; a failure is surfaced on the lead.
export async function recordWhatsappStatus(wamid: string, status: string, error?: string) {
  if (!["sent", "delivered", "read", "failed"].includes(status)) return { outcome: "ignored" };
  const [a] = await getDb().select().from(actions).where(and(eq(actions.kind, "whatsapp.send"), eq(actions.result, `WhatsApp accepted: ${wamid}`))).limit(1);
  if (!a) return { outcome: "unknown_message" };
  const [ins] = await getDb().insert(actionAudits).values({ id: newId("aa"), actionId: a.id, userId: a.userId, event: `provider.${status}`, idempotencyKey: `wa-status:${status}`, requestHash: null, detail: { wamid, error: error ?? null } } as any).onConflictDoNothing().returning();
  if (!ins) return { outcome: "duplicate" };
  const leadId = (a.data as any)?.leadId as string | undefined;
  if (status === "failed" && leadId) {
    const [lead] = await getDb().select().from(reLeads).where(eq(reLeads.id, leadId)).limit(1);
    if (lead) {
      await updateLead(await actorFor(lead.userId), lead.id, { nextAction: `WhatsApp not delivered (${(error || "provider failure").slice(0, 120)}); try email or a call`, nextFollowUpAt: new Date().toISOString() }, "ai");
      await logLead(lead.userId, lead.id, `WhatsApp not delivered · ${lead.name}`, error || "Provider reported failure", { actionId: a.id, delivery: "failed", channel: "whatsapp" }, "blocked");
    }
  }
  return { outcome: status, actionId: a.id };
}

// ---------- M13 automation rules ----------
// Returns how many rules fired. Each action is isolated: a failing action is logged and the rest still run.
export async function runAutomationRules(ownerId: string, leadId: string, event: string, ctx: { stage?: string; intent?: string; ref?: string } = {}) {
  const { automationRules = [], paused } = await getLeadSettings(ownerId);
  const rules = (automationRules as any[]).filter((r) => r.event === event);
  if (!rules.length || paused) return 0;
  const owner = await actorFor(ownerId); let fired = 0;
  for (const r of rules) {
    const lead = (await getDb().select().from(reLeads).where(eq(reLeads.id, leadId)).limit(1))[0]; if (!lead) return fired;
    const m = r.match ?? {}; const hay = `${lead.interest} ${lead.notes} ${lead.budget}`.toLowerCase();
    if (m.source && lead.source.toLowerCase() !== String(m.source).toLowerCase()) continue;
    if (m.keyword && !hay.includes(String(m.keyword).toLowerCase())) continue;
    if (m.stage && ctx.stage !== m.stage) continue;
    if (m.intent && ctx.intent !== m.intent) continue;
    let result = "done";
    try {
      const noRules = { rules: false };
      if (r.action === "assign") await updateLead(owner, lead.id, { assignedUserId: r.value }, "ai", noRules);
      else if (r.action === "set_stage") await updateLead(owner, lead.id, { stage: r.value }, "ai", noRules);
      else if (r.action === "set_next_action") await updateLead(owner, lead.id, { nextAction: r.value.slice(0, 300), nextFollowUpAt: new Date().toISOString() }, "ai", noRules);
      else if (r.action === "take_over") await getDb().update(reLeads).set({ cadence: { ...(lead.cadence as any), aiPaused: true, pausedReason: `rule: ${event}` } }).where(eq(reLeads.id, lead.id));
      else if (r.action === "send_message") result = ((await leadSendMessage(ownerId, { leadId: lead.id, body: r.value.replace(/\{first\}/g, firstName(lead.name) || "there") }, `rule:${r.id}:${lead.id}:${event}:${ctx.ref ?? ctx.stage ?? ""}`, { reply: event === "reply_intent" })) as any).status;
    } catch (e: any) { result = `failed: ${e?.message || e}`; }
    fired++;
    await logLead(ownerId, lead.id, `Rule ${result.startsWith("failed") ? "failed" : "applied"} · ${lead.name}`, `When ${event.replace("_", " ")}${m.source ? ` from ${m.source}` : ""}${m.keyword ? ` mentioning "${m.keyword}"` : ""}${m.stage ? ` to ${m.stage}` : ""}${m.intent ? ` (${m.intent})` : ""} -> ${r.action.replace(/_/g, " ")}${r.value ? ` ${r.value.slice(0, 80)}` : ""}: ${result}`, { ruleId: r.id }, result.startsWith("failed") ? "blocked" : "done");
  }
  return fired;
}
