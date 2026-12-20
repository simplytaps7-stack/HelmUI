import { and, desc, eq, gte, inArray, lt, lte, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, calendarEventsCache, notifications, reDeals, reLeads, reProperties } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { getLead, getLeadSettings, leadAnalytics, leadDto, listLeads, updateLead } from "../routes/re-leads.js";
import { newId } from "./ids.js";
import { findLead } from "./re-lead-commands.js";
import { CADENCE_DAYS, actorFor, firstName, followUpBody, leadAssign, leadBookViewing, leadCapture, leadMatchProperties, leadOutreach, leadQualify, leadSendMessage, leadTelegramLink, leadCallStart, leadAiCallStart, leadViewingOutcome, logLead, qualifyText, runLeadCadence } from "./re-lead-tools.js";

// Lead workflow catalog A2-A14 / B1-B15 (Docs/real estate/lead/agent|broker/workflows.md) as registry tools.
// Policy v2: internal steps run autonomously; every client-facing send goes through leadSendMessage guardrails with a stable idempotency key.

type Lead = typeof reLeads.$inferSelect;
const DAY = 86_400_000;
const FINAL = ["won", "lost", "dormant"];
const OPEN = (l: Lead) => !FINAL.includes(l.stage);
const bad = (code: string, message: string, status = 400) => new AppError({ code, message, status, retryable: false });
const leadId = z.object({ leadId: z.string().trim().min(1), text: z.string().max(4000).optional() }).strict();
const none = z.object({}).passthrough();
async function notify(userId: string, title: string, body: string, metadata: Record<string, unknown>) {
  await getDb().insert(notifications).values({ id: newId("ntf"), userId, title: title.slice(0, 300), body, read: false, taskId: null, actionId: null, metadata: { kind: "re_lead", ...metadata } } as any);
}
const ownerOf = (l: Lead) => l.assignedUserId ?? l.userId;

// ---------- resolve the lead named in a chat prompt ("run A2 for Omar Khan: ...") ----------
export async function leadResolve(userId: string, input: unknown) {
  const { text } = z.object({ text: z.string().max(4000) }).parse(input);
  const rest = text.replace(/^\s*(?:\/?workflow|run|execute)\s+[ab]\d{1,2}\b\s*[:\-]?\s*(?:for\s+)?(?:lead\s+)?/i, "").trim();
  const leads = await listLeads(await actorFor(userId)); const low = rest.toLowerCase();
  const hits = leads.filter((l) => l.name && low.includes(l.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length);
  let lead: Lead | undefined = hits[0];
  if (hits.length > 1 && hits[1].name.length === hits[0].name.length && hits[1].name.toLowerCase() === hits[0].name.toLowerCase()) throw bad("ambiguous_lead", `More than one lead is named "${hits[0].name}"; use the lead page instead.`);
  if (!lead) {
    const q = rest.split(/[,:;(]/)[0].trim(); if (!q) throw bad("lead_required", "Name the lead, e.g. \"run A2 for Omar Khan\".");
    const f = findLead(leads, q);
    if (!f) throw bad("lead_not_found", `No lead named "${q}" in your leads.`, 404);
    if ("ambiguous" in f) throw bad("ambiguous_lead", `More than one lead matches "${q}": ${f.ambiguous.slice(0, 6).map((l) => l.name).join(", ")}. Use the full name.`);
    lead = f;
  }
  const after = rest.slice(low.indexOf(lead.name.toLowerCase()) + lead.name.length).replace(/^[\s,:;\-]+/, "");
  return { lead: leadDto(lead, userId), leadId: lead.id, rest: low.includes(lead.name.toLowerCase()) ? after : rest.replace(/^[^,:;(]*[,:;(]?\s*/, "") };
}

// ---------- M29 lead lookup tools + per-lead timed pause ----------
const searchSchema = z.object({ query: z.string().trim().max(200).optional(), stage: z.string().trim().max(32).optional(), limit: z.number().int().min(1).max(50).optional().default(20) }).strict();
export async function leadSearch(userId: string, input: unknown) {
  const b = searchSchema.parse(input ?? {}); const q = (b.query ?? "").toLowerCase(), digits = q.replace(/\D/g, "");
  const rows = (await listLeads(await actorFor(userId))).filter((l) => (!b.stage || l.stage === b.stage) && (!q || `${l.name} ${l.email} ${l.interest} ${l.notes}`.toLowerCase().includes(q) || (digits.length >= 6 && l.phone.replace(/\D/g, "").includes(digits))));
  return { count: rows.length, leads: rows.slice(0, b.limit).map((l) => leadDto(l, userId)) };
}
export async function leadGet(userId: string, input: unknown) {
  const b = z.object({ leadId: z.string().trim().min(1) }).strict().parse(input); return { lead: leadDto(await getLead(await actorFor(userId), b.leadId), userId) };
}
export async function leadTimeline(userId: string, input: unknown) {
  const b = z.object({ leadId: z.string().trim().min(1), limit: z.number().int().min(1).max(100).optional().default(30) }).strict().parse(input);
  const lead = await getLead(await actorFor(userId), b.leadId); // access check
  const ev = await getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, lead.userId), sql`${activityEntries.metadata}->>'leadId' = ${lead.id}`)).orderBy(desc(activityEntries.createdAt)).limit(b.limit);
  return { lead: lead.name, events: ev.map((a) => ({ at: a.createdAt.toISOString(), title: a.title, detail: a.detail, status: a.status, by: (a.metadata as any)?.by ?? null })) };
}
// "until 9 AM", "until 14:30", "until tomorrow 8am", "for 2 hours", "for 30 minutes" in the owner's time zone. null = not understood.
// shortcut: local time from Intl at "now"; a DST change between now and the target shifts it by an hour (Dubai has no DST).
export function pauseUntil(text: string, tz: string, now = new Date()): Date | null {
  const t = text.toLowerCase();
  const f = /\bfor\s+(\d{1,3})\s*(minutes?|mins?|hours?|hrs?|h)\b/.exec(t);
  if (f) return new Date(now.getTime() + Number(f[1]) * (/^h/.test(f[2]) ? 3_600_000 : 60_000));
  const u = /\buntil\s+(tomorrow\b\s*(?:at\s+)?)?(?:(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?/.exec(t);
  if (!u || (!u[1] && !u[2])) return null;
  let h = u[2] ? Number(u[2]) : 9; const m = Number(u[3] ?? 0);
  if (u[4] === "pm" && h < 12) h += 12; if (u[4] === "am" && h === 12) h = 0;
  if (h > 23 || m > 59) return null;
  const [lh, lm] = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now).split(":").map(Number);
  let delta = h * 60 + m - (lh * 60 + lm); if (u[1] || delta <= 0) delta += 1440; if (u[1] && delta > 2880) delta -= 1440;
  return new Date(Math.floor(now.getTime() / 60_000) * 60_000 + delta * 60_000);
}
export async function leadFollowupPause(userId: string, input: unknown) {
  const b = z.object({ leadId: z.string().trim().min(1), until: z.string().trim().max(80).optional() }).strict().parse(input);
  const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const until = b.until ? pauseUntil(b.until.startsWith("for") || b.until.startsWith("until") ? b.until : `until ${b.until}`, (await getLeadSettings(lead.userId)).timezone) : null;
  if (b.until && !until) throw new AppError({ code: "invalid_time", message: `Could not read "${b.until}". Try "until 9 AM" or "for 2 hours".`, status: 400, retryable: false });
  await getDb().update(reLeads).set({ cadence: { ...(lead.cadence as any), aiPaused: true, pausedReason: "paused", pausedUntil: until?.toISOString() }, updatedAt: new Date() } as any).where(eq(reLeads.id, lead.id));
  await logLead(lead.userId, lead.id, `AI paused · ${lead.name}`, until ? `Until ${until.toISOString()} (resumes automatically)` : "Until resumed", { by: "human", pause: true });
  return { status: "paused", lead: lead.name, until: until?.toISOString() ?? null };
}
export async function leadFollowupResume(userId: string, input: unknown) {
  const b = z.object({ leadId: z.string().trim().min(1) }).strict().parse(input);
  const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const { pausedUntil: _u, pausedReason: _r, ...rest } = (lead.cadence as any) ?? {};
  await getDb().update(reLeads).set({ cadence: { ...rest, aiPaused: false }, updatedAt: new Date() }).where(eq(reLeads.id, lead.id));
  await logLead(lead.userId, lead.id, `AI resumed · ${lead.name}`, "AI messages and follow-ups back on", { by: "human", pause: false });
  return { status: "resumed", lead: lead.name };
}
// Worker: end timed pauses (whole workspace and single leads) once their time has come.
export async function resumeDuePauses(now = new Date()) {
  const leads = await getDb().select().from(reLeads).where(sql`${reLeads.cadence}->>'pausedUntil' is not null and (${reLeads.cadence}->>'pausedUntil')::timestamptz <= ${now}`).limit(200);
  for (const l of leads) {
    const { pausedUntil: _u, pausedReason: _r, ...rest } = l.cadence as any;
    await getDb().update(reLeads).set({ cadence: { ...rest, aiPaused: false }, updatedAt: now }).where(eq(reLeads.id, l.id));
    await logLead(l.userId, l.id, `AI resumed · ${l.name}`, "Timed pause ended", { pause: false });
  }
  const owners: any = await getDb().execute(sql`update user_preferences set lead_automation_paused = false, lead_settings = lead_settings - 'pausedUntil', updated_at = now()
    where lead_settings ? 'pausedUntil' and (lead_settings->>'pausedUntil')::timestamptz <= ${now} returning user_id`);
  for (const o of ((owners.rows ?? owners) as { user_id: string }[])) await getDb().insert(activityEntries).values({ id: newId("act"), userId: o.user_id, title: "Lead automation resumed", detail: "Timed pause ended", status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead_settings" } } as any);
  return leads.length + ((owners.rows ?? owners) as any[]).length;
}

// ---------- A2 qualification checklist ----------
export async function leadMissingQuestions(userId: string, input: unknown) {
  const b = leadId.parse(input); const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const q = { ...qualifyText(lead).qualification, ...(lead.qualification as any) };
  const items = [
    { field: "contact", ok: Boolean(lead.email || lead.phone), ask: "What is the best number or email to reach you?" },
    { field: "intent", ok: /\b(buy|rent|invest|sell|lease)\b/i.test(`${lead.interest} ${lead.notes}`), ask: "Are you looking to buy, rent or invest?" },
    { field: "budget", ok: Boolean(q.budgetAed), ask: "What budget range are you working with?" },
    { field: "area", ok: Boolean(lead.interest.trim()), ask: "Which areas or communities do you prefer?" },
    { field: "timeline", ok: q.timeline && q.timeline !== "unknown", ask: "When are you planning to move or buy?" },
    { field: "property type", ok: Boolean(q.beds || q.propertyType), ask: "What type and size of property do you need (e.g. 2-bed apartment)?" },
  ];
  const missing = items.filter((i) => !i.ok);
  const row = missing.length && OPEN(lead)
    ? await updateLead(actor, lead.id, { nextAction: `Ask: ${missing.map((m) => m.field).join(", ")}`.slice(0, 300), ...(lead.nextFollowUpAt ? {} : { nextFollowUpAt: new Date(Date.now() + DAY).toISOString() }), qualification: { ...(lead.qualification as any), checklist: { missing: missing.map((m) => m.field), at: new Date().toISOString() } } }, "ai")
    : lead;
  await logLead(lead.userId, lead.id, `Qualification checklist · ${lead.name}`, missing.length ? `Missing: ${missing.map((m) => m.field).join(", ")}` : "All qualification fields present");
  return { lead: leadDto(row, userId), checklist: items.map((i) => ({ field: i.field, complete: Boolean(i.ok) })), missing: missing.map((m) => m.field), questions: missing.map((m) => m.ask) };
}

// ---------- A4 shortlist ----------
export async function leadShortlistCreate(userId: string, input: unknown) {
  const b = leadId.parse(input); const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const m = await leadMatchProperties(userId, { leadId: lead.id, limit: 5 });
  const shortlist = m.matches.map((p) => ({ propertyId: p.id, title: p.title, matchScore: p.matchScore, reasons: p.reasons }));
  const row = await updateLead(actor, lead.id, { qualification: { ...(lead.qualification as any), shortlist, shortlistAt: new Date().toISOString() }, nextAction: shortlist.length ? `Suggest a viewing: ${shortlist[0].title}`.slice(0, 300) : "No matching stock: widen criteria or add listings" }, "ai");
  await logLead(lead.userId, lead.id, `Shortlist created · ${lead.name}`, shortlist.length ? shortlist.map((s) => s.title).join("; ") : `No match among ${m.considered} available properties`);
  return { lead: leadDto(row, userId), shortlist, considered: m.considered };
}

// ---------- A5 visit booking: top match + first free slot (11:00/14:00/17:00 local, next 3 days) ----------
export async function leadBookNextViewing(userId: string, input: unknown) {
  const b = leadId.parse(input); const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const short = ((lead.qualification as any)?.shortlist ?? []) as { propertyId: string }[];
  const propertyId = short[0]?.propertyId ?? (await leadMatchProperties(userId, { leadId: lead.id, limit: 1 })).matches[0]?.id;
  if (!propertyId) throw bad("no_matching_property", "No available property matches this lead; run A4 or add listings first.");
  const tz = (await getLeadSettings(lead.userId)).timezone;
  const offsetMin = (d: Date) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value])); return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - d.getTime()) / 60_000; };
  for (let day = 1; day <= 3; day++) for (const hour of [11, 14, 17]) {
    const base = new Date(Date.now() + day * DAY); const local = new Date(base.getTime() + offsetMin(base) * 60_000);
    const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hour) - offsetMin(base) * 60_000);
    try { return { ...(await leadBookViewing(userId, { leadId: lead.id, propertyId, startsAt: start.toISOString(), notify: true })), slot: start.toISOString() }; }
    catch (e: any) { if (e?.code !== "viewing_conflict") throw e; }
  }
  throw bad("no_free_slot", "No free viewing slot in the next 3 days; book a time manually.", 409);
}

// ---------- A6 post-visit follow-up ----------
async function latestViewing(userId: string, leadIdV: string) {
  const [ev] = await getDb().select().from(calendarEventsCache).where(and(eq(calendarEventsCache.userId, userId), sql`${calendarEventsCache.raw}->>'kind' = 're_viewing'`, sql`${calendarEventsCache.raw}->>'leadId' = ${leadIdV}`)).orderBy(desc(calendarEventsCache.startAt)).limit(1);
  return ev;
}
export async function leadPostVisitFollowup(userId: string, input: unknown) {
  const b = leadId.parse(input); const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const ev = await latestViewing(userId, lead.id); if (!ev) throw bad("no_viewing", `${lead.name} has no viewing booked.`, 404);
  let outcome = (ev.raw as any)?.outcome as string | null;
  const t = (b.text ?? "").toLowerCase();
  const said = /no[- ]?show|didn'?t (?:come|show)/.test(t) ? "no_show" : /cancel/.test(t) ? "cancelled" : /attend|visited|came|saw|liked|loved|done/.test(t) ? "attended" : null;
  if (!outcome && said) { await leadViewingOutcome(userId, { viewingId: ev.id, outcome: said, ...(b.text ? { feedback: b.text.slice(0, 2000) } : {}) }); outcome = said; }
  if (!outcome) throw bad("outcome_required", `Say how the viewing went, e.g. "run A6 for ${lead.name}: attended, liked the view".`);
  const first = firstName(lead.name) || "there"; const what = ev.title.replace(/^Viewing:\s*/, "").split(" · ")[0];
  const body = outcome === "attended" ? `Hi ${first}, thank you for viewing ${what}. What did you think? I can share similar options or help you prepare an offer.`
    : outcome === "no_show" ? `Hi ${first}, we missed you at the viewing of ${what}. Would you like to pick a new time?` : `Hi ${first}, your viewing of ${what} was cancelled. Shall we find another time that suits you?`;
  const send: any = await leadSendMessage(userId, { leadId: lead.id, subject: `About your viewing: ${what}`.slice(0, 300), body }, `postvisit:${ev.id}`);
  return { viewingId: ev.id, outcome, send: { status: send.status, blockedBy: send.blockedBy ?? [] }, lead: leadDto(await getLead(actor, lead.id), userId) };
}

// ---------- A8 offer / negotiation nudge ----------
export async function leadOfferNudge(userId: string, input: unknown) {
  const b = leadId.parse(input); const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const [deal] = await getDb().select().from(reDeals).where(and(eq(reDeals.userId, lead.userId), eq(reDeals.leadId, lead.id), notInArray(reDeals.stage, ["won", "lost"]))).orderBy(desc(reDeals.updatedAt)).limit(1);
  if (!deal) throw bad("no_open_deal", `${lead.name} has no open deal or offer.`, 404);
  const idle = Math.floor((Date.now() - deal.updatedAt.getTime()) / DAY);
  const summary = `${deal.title} · stage ${deal.stage}${deal.valueAed ? ` · AED ${deal.valueAed.toLocaleString("en-US")}` : ""} · ${idle} day(s) since last update`;
  const first = firstName(lead.name) || "there";
  const send: any = await leadSendMessage(userId, { leadId: lead.id, subject: `Next steps: ${deal.title}`.slice(0, 300), body: `Hi ${first}, checking in on ${deal.title}. Is there anything you need from me to move forward, or any questions on the terms?` }, `offernudge:${deal.id}:${new Date().toISOString().slice(0, 10)}`);
  const row = await updateLead(actor, lead.id, { nextAction: `Offer follow-up: await response on ${deal.title}`.slice(0, 300), nextFollowUpAt: new Date(Date.now() + 2 * DAY).toISOString() }, "ai");
  await logLead(lead.userId, lead.id, `Offer follow-up · ${lead.name}`, summary, { dealId: deal.id });
  return { deal: { id: deal.id, stage: deal.stage, valueAed: deal.valueAed, idleDays: idle }, summary, send: { status: send.status, blockedBy: send.blockedBy ?? [] }, lead: leadDto(row, userId) };
}

// ---------- A9 nurture / A10 recycle ----------
const NO_NURTURE = ["offer", "closing", "won", "lost"];
export async function leadNurtureEnroll(userId: string, input: unknown) {
  const b = leadId.parse(input); const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  if (NO_NURTURE.includes(lead.stage)) throw bad("not_nurturable", `${lead.name} is in ${lead.stage}; nurture is for leads that are not ready yet.`);
  const now = Date.now();
  const send: any = await leadSendMessage(userId, { leadId: lead.id, subject: `A quick check-in${lead.interest ? `: ${lead.interest}` : ""}`.slice(0, 300), body: followUpBody({ ...lead, stage: "nurturing" }, 2) }, `nurture:${lead.id}:${new Date(now).toISOString().slice(0, 10)}`);
  const row = await updateLead(actor, lead.id, { stage: "nurturing", nextAction: "Nurture: periodic check-ins (day 3/7/14/30/60/90); reactivate when ready", nextFollowUpAt: new Date(now + CADENCE_DAYS[1] * DAY).toISOString() }, "ai");
  await getDb().update(reLeads).set({ cadence: { ...(lead.cadence as any), step: 1, startedAt: new Date(now).toISOString(), stoppedReason: undefined } }).where(eq(reLeads.id, lead.id));
  return { lead: leadDto(row, userId), send: { status: send.status, blockedBy: send.blockedBy ?? [] } };
}
export async function leadRecycle(userId: string, input: unknown) {
  const b = leadId.parse(input); const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  if (!["dormant", "lost", "nurturing"].includes(lead.stage)) throw bad("not_recyclable", `${lead.name} is ${lead.stage}; only dormant, lost or nurturing leads are recycled.`);
  if (lead.consent === "opted_out" || /opt|stop|do not contact|dnc/i.test(lead.lostReason)) throw bad("opted_out", `${lead.name} opted out; recycling is not allowed.`);
  const c = (lead.cadence ?? {}) as any; const now = Date.now();
  const send: any = await leadSendMessage(userId, { leadId: lead.id, subject: `Checking back in${lead.interest ? `: ${lead.interest}` : ""}`.slice(0, 300), body: followUpBody({ ...lead, stage: "dormant" }, 0) }, `recycle:${lead.id}:${(c.recycled ?? 0) + 1}`);
  if (send.status === "blocked") return { recycled: false, send: { status: send.status, blockedBy: send.blockedBy ?? [] }, lead: leadDto(lead, userId) };
  const row = await updateLead(actor, lead.id, { stage: "nurturing", nextAction: "Recycled: re-engagement sent; watch for a reply", nextFollowUpAt: new Date(now + CADENCE_DAYS[1] * DAY).toISOString() }, "ai");
  await getDb().update(reLeads).set({ cadence: { step: 1, startedAt: new Date(now).toISOString(), recycled: (c.recycled ?? 0) + 1 } }).where(eq(reLeads.id, lead.id));
  await logLead(lead.userId, lead.id, `Lead recycled · ${lead.name}`, `From ${lead.stage}; re-engagement ${send.status}`);
  return { recycled: true, send: { status: send.status, blockedBy: send.blockedBy ?? [] }, lead: leadDto(row, userId) };
}

// ---------- A11 next-best-action planner ----------
export async function leadNextActions(userId: string, _input: unknown) {
  const actor = await actorFor(userId); const now = Date.now(); const endOfDay = new Date(); endOfDay.setUTCHours(23, 59, 59, 999);
  const mine = (await listLeads(actor)).filter((l) => OPEN(l) && ownerOf(l) === userId);
  const views = await getDb().select().from(calendarEventsCache).where(and(eq(calendarEventsCache.userId, userId), sql`${calendarEventsCache.raw}->>'kind' = 're_viewing'`, gte(calendarEventsCache.startAt, new Date(now)), lte(calendarEventsCache.startAt, endOfDay)));
  const viewingToday = new Set(views.map((v) => (v.raw as any).leadId));
  const ranked = mine.map((l) => {
    const why: string[] = []; let s = 0;
    if (!l.firstResponseAt && l.slaDueAt && l.slaDueAt.getTime() < now) { s += 100; why.push("SLA breached"); }
    if (viewingToday.has(l.id)) { s += 80; why.push("viewing today"); }
    if (l.nextFollowUpAt && l.nextFollowUpAt.getTime() <= now) { s += 60 + Math.min(40, (now - l.nextFollowUpAt.getTime()) / 3600_000); why.push("follow-up overdue"); }
    else if (l.nextFollowUpAt && l.nextFollowUpAt <= endOfDay) { s += 40; why.push("due today"); }
    if (["offer", "closing"].includes(l.stage)) { s += 35; why.push(`deal in ${l.stage}`); }
    if (l.priority === "high") { s += 30; why.push("high priority"); }
    if (!l.nextAction) { s += 20; why.push("no next action"); }
    return { leadId: l.id, name: l.name, stage: l.stage, score: Math.round(s), why, nextBestAction: l.nextAction || "Set a next action and due time" };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 20);
  return { date: new Date(now).toISOString().slice(0, 10), actions: ranked, openLeads: mine.length };
}

// ---------- A12 / B9 stale deals ----------
const staleSchema = z.object({ days: z.number().int().min(1).max(365).optional().default(14) }).passthrough();
async function staleDeals(userId: string, days: number) {
  const actor = await actorFor(userId);
  const visible = new Map((await listLeads(actor)).map((l) => [l.id, l]));
  const ids = [...visible.keys()]; if (!ids.length) return { actor, items: [] };
  const deals = await getDb().select().from(reDeals).where(and(inArray(reDeals.leadId, ids), notInArray(reDeals.stage, ["won", "lost"]), lt(reDeals.updatedAt, new Date(Date.now() - days * DAY)))).limit(500);
  return { actor, items: deals.filter((d) => d.leadId && visible.has(d.leadId)).map((d) => ({ deal: d, lead: visible.get(d.leadId!)!, idle: Math.floor((Date.now() - d.updatedAt.getTime()) / DAY) })) };
}
export async function dealStaleScan(userId: string, input: unknown) {
  const { days } = staleSchema.parse(input); const { actor, items } = await staleDeals(userId, days); const out = [];
  for (const { deal, lead, idle } of items) {
    // Dedupe on our own log (one reminder per deal per threshold window); internal only, so the follow-up schedule is not touched (that would message the client).
    const [prev] = await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, lead.userId), sql`${activityEntries.metadata}->>'dealId' = ${deal.id}`, sql`${activityEntries.title} like 'Stuck deal reminder%'`, gte(activityEntries.createdAt, new Date(Date.now() - days * DAY)))).limit(1);
    const already = Boolean(prev);
    if (!already) {
      await updateLead(actor, lead.id, { nextAction: `Stuck deal (${idle}d idle): ${deal.title}`.slice(0, 300) }, "ai");
      await notify(ownerOf(lead), `Stuck deal: ${deal.title}`, `No update for ${idle} days (stage ${deal.stage}).${idle >= days * 2 ? " Consider escalating to the broker." : ""}`, { leadId: lead.id, dealId: deal.id });
      await logLead(lead.userId, lead.id, `Stuck deal reminder · ${lead.name}`, `${deal.title}: ${idle} days idle in ${deal.stage}`, { dealId: deal.id });
    }
    out.push({ dealId: deal.id, title: deal.title, lead: lead.name, stage: deal.stage, idleDays: idle, reminder: already ? "already set" : "created", escalate: idle >= days * 2 });
  }
  return { thresholdDays: days, stuck: out.length, deals: out };
}
export async function dealStaleRescue(userId: string, input: unknown) {
  const { days } = staleSchema.parse(input); const { items } = await staleDeals(userId, days); const out = [];
  const scan = await dealStaleScan(userId, { days });
  for (const { deal, lead, idle } of items) {
    if (lead.userId !== userId) continue; // broker-owned leads only
    await notify(userId, `Broker review: ${deal.title}`, `Stale ${idle} days in ${deal.stage}. Blockers: ${deal.notes.split("\n").slice(-2).join(" / ") || "none recorded"}`, { leadId: lead.id, dealId: deal.id });
    const send: any = (lead.cadence as any)?.aiPaused ? { status: "skipped", blockedBy: ["human took over"] }
      : await leadSendMessage(userId, { leadId: lead.id, subject: `Checking in: ${deal.title}`.slice(0, 300), body: `Hi ${firstName(lead.name) || "there"}, checking in on ${deal.title}. Where do things stand on your side, and is there anything I can help with?` }, `stalerescue:${deal.id}:${deal.updatedAt.toISOString().slice(0, 10)}`);
    out.push({ dealId: deal.id, title: deal.title, lead: lead.name, idleDays: idle, checkIn: send.status, blockedBy: send.blockedBy ?? [] });
  }
  return { thresholdDays: days, reminders: scan.stuck, rescued: out };
}

// ---------- A13 appointment prep / B7 no-show recovery ----------
export async function viewingPrep(userId: string, input: unknown) {
  const { hours } = z.object({ hours: z.number().int().min(1).max(168).optional().default(24) }).passthrough().parse(input);
  const actor = await actorFor(userId); const now = new Date();
  const evs = await getDb().select().from(calendarEventsCache).where(and(eq(calendarEventsCache.userId, userId), sql`${calendarEventsCache.raw}->>'kind' = 're_viewing'`, sql`coalesce(${calendarEventsCache.raw}->>'outcome', '') = ''`, gte(calendarEventsCache.startAt, now), lte(calendarEventsCache.startAt, new Date(now.getTime() + hours * 3600_000))));
  const out = [];
  for (const ev of evs) {
    const raw = ev.raw as any; const lead = await getLead(actor, raw.leadId).catch(() => null); if (!lead) continue;
    const [prop] = await getDb().select().from(reProperties).where(eq(reProperties.id, raw.propertyId)).limit(1);
    const q = { ...qualifyText(lead).qualification, ...(lead.qualification as any) };
    const prep = [`Client: ${lead.name} (${lead.phone || lead.email || "no contact"})`, `Wants: ${lead.interest || "-"}; budget ${q.budgetAed ? `AED ${Number(q.budgetAed).toLocaleString("en-US")}` : "unknown"}`, prop ? `Property: ${prop.title}, ${prop.area}, ${prop.priceLabel || (prop.priceAed ? `AED ${prop.priceAed.toLocaleString("en-US")}` : "price n/a")}` : "Property: (removed)", `Ask about: ${(q.missing ?? []).join(", ") || "decision timeline and financing"}`, "Bring: keys/access, floor plan, comparable listings"];
    await getDb().update(calendarEventsCache).set({ raw: { ...raw, prep, prepAt: now.toISOString() }, updatedAt: now }).where(eq(calendarEventsCache.id, ev.id));
    const when = ev.startAt!.toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: ev.timezone || "UTC" });
    const send: any = await leadSendMessage(userId, { leadId: lead.id, subject: `Reminder: viewing ${when}`, body: `Hi ${firstName(lead.name) || "there"}, a reminder of your viewing${prop ? ` of ${prop.title}` : ""} on ${when}. Reply here if you need to change the time.` }, `reminder:${ev.id}`);
    out.push({ viewingId: ev.id, lead: lead.name, startAt: ev.startAt!.toISOString(), prep, reminder: send.status, blockedBy: send.blockedBy ?? [] });
  }
  return { windowHours: hours, viewings: out };
}
export async function viewingNoShowRecover(userId: string, _input: unknown) {
  const actor = await actorFor(userId);
  const evs = await getDb().select().from(calendarEventsCache).where(and(eq(calendarEventsCache.userId, userId), sql`${calendarEventsCache.raw}->>'kind' = 're_viewing'`, sql`${calendarEventsCache.raw}->>'outcome' = 'no_show'`, sql`${calendarEventsCache.raw}->>'recoveredAt' is null`)).limit(100);
  const out = [];
  for (const ev of evs) {
    const raw = ev.raw as any; const lead = await getLead(actor, raw.leadId).catch(() => null); if (!lead || !OPEN(lead)) continue;
    const send: any = await leadSendMessage(userId, { leadId: lead.id, subject: "Shall we reschedule your viewing?", body: `Hi ${firstName(lead.name) || "there"}, sorry we missed each other at the viewing. Would you like to pick a new time? Just reply with a day that suits you.` }, `noshow:${ev.id}`);
    if (send.status !== "blocked") await getDb().update(calendarEventsCache).set({ raw: { ...raw, recoveredAt: new Date().toISOString(), recoverySend: send.status }, updatedAt: new Date() }).where(eq(calendarEventsCache.id, ev.id));
    await updateLead(actor, lead.id, { nextAction: "No-show recovery: rebook the viewing", nextFollowUpAt: new Date(Date.now() + DAY).toISOString() }, "ai");
    out.push({ viewingId: ev.id, lead: lead.name, send: send.status, blockedBy: send.blockedBy ?? [] });
  }
  return { recovered: out.filter((o) => o.send !== "blocked").length, viewings: out };
}

// ---------- A14 lost close ----------
export async function leadMarkLost(userId: string, input: unknown) {
  const b = z.object({ leadId: z.string().trim().min(1), reason: z.string().trim().optional(), text: z.string().max(4000).optional(), recycleInDays: z.number().int().min(1).max(730).optional() }).strict().parse(input);
  const reason = (b.reason || (b.text ?? "").replace(/^(?:reason\s*[:\-]?\s*)/i, "").replace(/\brecycle in \d+ days?\b/i, "").replace(/^[\s,;:\-]+|[\s,;:\-]+$/g, "")).trim();
  if (reason.length < 3) throw bad("lost_reason_required", "A lost reason is required, e.g. \"run A14 for Omar Khan: bought elsewhere\".");
  const days = b.recycleInDays ?? (Number((b.text ?? "").match(/recycle in (\d+) days?/i)?.[1]) || undefined);
  const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId);
  const recycleAt = days && !/opt|stop|do not contact|dnc/i.test(reason) ? new Date(Date.now() + days * DAY).toISOString() : undefined;
  const row = await updateLead(actor, lead.id, { stage: "lost", lostReason: reason.slice(0, 300), nextFollowUpAt: null, nextAction: recycleAt ? `Lost; recycle on ${recycleAt.slice(0, 10)}` : "Lost", qualification: { ...(lead.qualification as any), ...(recycleAt ? { recycleAt } : {}) } }, "ai");
  return { lead: leadDto(row, userId), reason, recycleAt: recycleAt ?? null, sequencesStopped: true };
}

// ---------- B2 / B3 / B4 / B5 / B8 batch workflows (owner scope) ----------
async function ownedOpen(userId: string) { return (await getDb().select().from(reLeads).where(and(eq(reLeads.userId, userId), notInArray(reLeads.stage, FINAL))).limit(1000)); }
export async function leadRouteUnassigned(userId: string, _input: unknown) {
  const out = [];
  for (const l of (await ownedOpen(userId)).filter((x) => !x.assignedUserId).slice(0, 100)) {
    const r: any = await leadAssign(userId, { leadId: l.id }); out.push({ lead: l.name, assignedUserId: r.assignedUserId, reason: r.reason });
  }
  return { routed: out.filter((o) => o.assignedUserId).length, considered: out.length, results: out };
}
export async function leadSlaEscalate(userId: string, _input: unknown) {
  const actor = await actorFor(userId); const now = Date.now(); const out = [];
  for (const l of (await ownedOpen(userId)).filter((x) => !x.firstResponseAt && x.slaDueAt && x.slaDueAt.getTime() < now)) {
    const done = Boolean((l.qualification as any)?.slaEscalatedAt);
    if (!done) {
      const mins = Math.round((now - l.createdAt.getTime()) / 60_000);
      await updateLead(actor, l.id, { nextAction: `URGENT: first response overdue (${mins} min)`.slice(0, 300), qualification: { ...(l.qualification as any), slaEscalatedAt: new Date(now).toISOString(), needsAttention: true } }, "ai");
      if (l.assignedUserId) await notify(l.assignedUserId, `SLA breached: ${l.name}`, `No first response after ${mins} minutes. Respond now.`, { leadId: l.id });
      await notify(userId, `SLA escalation: ${l.name}`, `No first response after ${mins} minutes${l.assignedUserId ? " from the assigned agent" : " (unassigned)"}.`, { leadId: l.id });
      await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: `SLA escalated · ${l.name}`, detail: `No first response after ${mins} minutes`, status: "attention", taskId: null, actionId: null, metadata: { kind: "re_lead", leadId: l.id, by: "ai" } } as any);
    }
    out.push({ lead: l.name, minutesSinceCreated: Math.round((now - l.createdAt.getTime()) / 60_000), escalation: done ? "already escalated" : "escalated" });
  }
  return { breached: out.length, leads: out };
}
export async function leadQualifyBatch(userId: string, _input: unknown) {
  const out = [];
  for (const l of (await ownedOpen(userId)).filter((x) => ["new", "contacting", "contacted"].includes(x.stage)).slice(0, 200)) {
    const r: any = await leadQualify(userId, { leadId: l.id });
    out.push({ lead: l.name, score: r.score, status: r.lead.stage, missing: r.qualification.missing, junk: r.score < 30 });
  }
  return { qualified: out.filter((o) => o.status === "qualified").length, nurture: out.filter((o) => o.status === "nurturing").length, junkReview: out.filter((o) => o.junk).length, leads: out };
}
export async function leadHighValueEscalate(userId: string, input: unknown) {
  const { thresholdAed } = z.object({ thresholdAed: z.number().int().positive().optional().default(5_000_000) }).passthrough().parse(input);
  const actor = await actorFor(userId); const out = [];
  for (const l of await ownedOpen(userId)) {
    const q = { ...qualifyText(l).qualification, ...(l.qualification as any) };
    if (!((q.budgetAed ?? 0) >= thresholdAed || (l.score ?? 0) >= 80) || q.highValue) continue;
    const top = (await leadMatchProperties(userId, { leadId: l.id, limit: 1 })).matches[0];
    const brief = `${l.name} · budget ${q.budgetAed ? `AED ${Number(q.budgetAed).toLocaleString("en-US")}` : "n/a"} · score ${l.score ?? "-"} · ${l.interest || "no requirement yet"}${top ? ` · best match: ${top.title}` : ""}`;
    await updateLead(actor, l.id, { qualification: { ...(l.qualification as any), highValue: true, highValueAt: new Date().toISOString() }, nextAction: "High-value lead: senior agent or broker to call personally" }, "ai");
    await notify(userId, `High-value lead: ${l.name}`, `${brief}. Suggested owner: you (broker) or your most senior agent.`, { leadId: l.id });
    const send: any = l.firstResponseAt ? { status: "skipped", blockedBy: ["already contacted"] }
      : await leadSendMessage(userId, { leadId: l.id, subject: `Your enquiry${l.interest ? `: ${l.interest}` : ""}`.slice(0, 300), body: `Hi ${firstName(l.name) || "there"}, thank you for your enquiry. A senior member of our team will personally handle your search${top ? `; one option worth seeing is ${top.title}` : ""}. When is a good time to talk?` }, `highvalue:${l.id}`);
    out.push({ lead: l.name, brief, intro: send.status, blockedBy: send.blockedBy ?? [] });
  }
  return { thresholdAed, escalated: out.length, leads: out };
}
export async function leadRecycleEligible(userId: string, input: unknown) {
  const { days } = z.object({ days: z.number().int().min(1).max(730).optional().default(90) }).passthrough().parse(input);
  const now = Date.now();
  const rows = await getDb().select().from(reLeads).where(and(eq(reLeads.userId, userId), inArray(reLeads.stage, ["dormant", "lost"]))).limit(500);
  const eligible = rows.filter((l) => l.stage === "dormant" ? (l.lastContactAt ?? l.updatedAt).getTime() < now - days * DAY : Boolean((l.qualification as any)?.recycleAt) && new Date((l.qualification as any).recycleAt).getTime() <= now);
  const out = [];
  for (const l of eligible.slice(0, 50)) {
    try { const r: any = await leadRecycle(userId, { leadId: l.id }); out.push({ lead: l.name, from: l.stage, recycled: r.recycled, send: r.send.status, blockedBy: r.send.blockedBy }); }
    catch (e: any) { out.push({ lead: l.name, from: l.stage, recycled: false, send: "skipped", blockedBy: [e?.message ?? "error"] }); }
  }
  return { inactiveDays: days, eligible: eligible.length, recycled: out.filter((o) => o.recycled).length, leads: out };
}

// ---------- B10 digest / B11 / B12 reports ----------
export async function leadDigest(userId: string, _input: unknown) {
  const { runLeadCommand } = await import("./re-lead-commands.js");
  const r = await runLeadCommand(await actorFor(userId), "morning brief");
  await notify(userId, "Daily lead digest", r?.text ?? "", { digest: true });
  return { digest: r?.text, rows: r?.card?.rows ?? [] };
}
export async function reportAiVsHuman(userId: string, input: unknown) {
  const { days } = z.object({ days: z.number().int().min(1).max(365).optional().default(30) }).passthrough().parse(input);
  const a = await leadAnalytics(await actorFor(userId), days);
  return { days, aiVsHuman: a.aiVsHuman, speedToLead: a.speedToLead, revenue: a.revenue, funnel: a.funnel, trends: a.trends };
}
export async function reportSourceRoi(userId: string, input: unknown) {
  const { days } = z.object({ days: z.number().int().min(1).max(365).optional().default(90) }).passthrough().parse(input);
  const since = new Date(Date.now() - days * DAY);
  const leads = (await listLeads(await actorFor(userId))).filter((l) => l.userId === userId && l.createdAt >= since);
  const won = await getDb().select().from(reDeals).where(and(eq(reDeals.userId, userId), eq(reDeals.stage, "won")));
  const bySource = new Map<string, Lead[]>(); for (const l of leads) bySource.set(l.source || "unknown", [...(bySource.get(l.source || "unknown") ?? []), l]);
  const QUAL = ["qualified", "viewing", "offer", "closing", "won"];
  const rows = [...bySource].map(([source, ls]) => {
    const ids = new Set(ls.map((l) => l.id)); const rev = won.filter((d) => d.leadId && ids.has(d.leadId)).reduce((t, d) => t + (d.valueAed ?? 0), 0);
    return { source, leads: ls.length, qualifiedRate: ls.filter((l) => QUAL.includes(l.stage)).length / ls.length, won: ls.filter((l) => l.stage === "won").length, revenueAed: rev };
  }).sort((a, b) => b.revenueAed - a.revenueAed || b.won - a.won || b.leads - a.leads);
  return { days, note: "Cost per source is not tracked yet, so ROI ranks by revenue, wins and volume.", sources: rows };
}

// ---------- B13 bulk re-engagement (consent + 30-day + guardrails inside leadOutreach) ----------
export async function leadReengageCampaign(userId: string, input: unknown) {
  const { text } = z.object({ text: z.string().max(4000).optional() }).passthrough().parse(input);
  const t = (text ?? "").toLowerCase();
  const stage = (["dormant", "nurturing", "lost", "contacted", "contacting", "new"].find((s) => t.includes(s)) ?? "dormant") as any;
  const custom = (text ?? "").match(/message\s*[:\-]\s*(.{10,})$/i)?.[1];
  const message = custom ?? "Hi {first}, it's been a while. The market has moved and there are new options that may suit you. Would you like a short update?";
  return { segment: stage, ...(await leadOutreach(userId, { stage, message, subject: "New options for you" })) };
}

// ---------- B14 deal / commission exception: requested by anyone on the lead, decided only by the lead owner ----------
export async function dealExceptionRequest(userId: string, input: unknown) {
  const b = z.object({ leadId: z.string().trim().min(1), text: z.string().max(4000).optional() }).strict().parse(input);
  const actor = await actorFor(userId); const lead = await getLead(actor, b.leadId); const t = b.text ?? "";
  const kind = /commission|split/i.test(t) ? "commission" : /discount|price/i.test(t) ? "discount" : "other";
  const amount = Number((t.match(/(\d[\d,.]*)\s*(%|k|m|aed)?/i)?.[1] ?? "").replace(/,/g, "")) || null;
  const reason = t.match(/reason\s*[:\-]\s*(.+)$/i)?.[1]?.trim() ?? t.trim();
  if (reason.length < 5) throw bad("exception_detail_required", `Describe the exception, e.g. "run B14 for ${lead.name}: commission split 60/40, reason: co-broke with partner agency".`);
  const [deal] = await getDb().select().from(reDeals).where(and(eq(reDeals.userId, lead.userId), eq(reDeals.leadId, lead.id))).orderBy(desc(reDeals.updatedAt)).limit(1);
  const id = newId("exc");
  await getDb().insert(activityEntries).values({ id, userId: lead.userId, title: `Exception requested · ${lead.name}`, detail: `${kind}: ${reason}`.slice(0, 2000), status: "attention", taskId: null, actionId: null, metadata: { kind: "re_deal_exception", status: "pending", type: kind, amount, reason, leadId: lead.id, dealId: deal?.id ?? null, requestedBy: userId, requestedByName: actor.name } } as any);
  await notify(lead.userId, `Approval needed: ${kind} exception for ${lead.name}`, `${actor.name}: ${reason}. Reply in chat "approve exception ${id}" or "reject exception ${id} reason: ...".`, { exceptionId: id, leadId: lead.id });
  return { exceptionId: id, status: "pending", approver: "lead owner (broker)", type: kind, amount, deal: deal ? { id: deal.id, title: deal.title, stage: deal.stage, valueAed: deal.valueAed, commissionAed: deal.commissionAed } : null };
}
export async function dealExceptionDecide(userId: string, input: unknown) {
  const b = z.object({ exceptionId: z.string().trim().min(1), decision: z.enum(["approved", "rejected"]), note: z.string().max(1000).optional() }).strict().parse(input);
  const [row] = await getDb().select().from(activityEntries).where(and(eq(activityEntries.id, b.exceptionId), sql`${activityEntries.metadata}->>'kind' = 're_deal_exception'`)).limit(1);
  if (!row) throw bad("not_found", "Exception request not found", 404);
  const m = row.metadata as any;
  if (row.userId !== userId) throw bad("forbidden", "Only the lead owner (broker) can decide this exception.", 403);
  if (m.requestedBy === userId && m.requestedBy !== row.userId) throw bad("forbidden", "You cannot approve your own request.", 403);
  if (m.status !== "pending") throw bad("already_decided", `Already ${m.status}.`, 409);
  if (b.decision === "rejected" && (b.note ?? "").trim().length < 3) throw bad("reason_required", "A rejection needs a reason.");
  const decidedAt = new Date().toISOString();
  await getDb().update(activityEntries).set({ status: b.decision === "approved" ? "done" : "info", metadata: { ...m, status: b.decision, decidedBy: userId, decidedAt, note: b.note ?? null } }).where(eq(activityEntries.id, row.id));
  if (m.dealId) { const [d] = await getDb().select().from(reDeals).where(eq(reDeals.id, m.dealId)).limit(1); if (d) await getDb().update(reDeals).set({ notes: `${d.notes ? `${d.notes}\n` : ""}${decidedAt.slice(0, 10)} ${m.type} exception ${b.decision}: ${m.reason}${b.note ? ` (${b.note})` : ""}`, updatedAt: new Date() }).where(eq(reDeals.id, d.id)); }
  await logLead(row.userId, m.leadId, `Exception ${b.decision}`, `${m.type}: ${m.reason}${b.note ? ` · ${b.note}` : ""}`, { exceptionId: row.id, by: "human" });
  if (m.requestedBy !== userId) await notify(m.requestedBy, `Exception ${b.decision}`, `${m.type}: ${m.reason}${b.note ? ` · ${b.note}` : ""}`, { exceptionId: row.id, leadId: m.leadId });
  return { exceptionId: row.id, status: b.decision, decidedAt };
}

// ---------- B15 duplicates + soft (reversible) merge ----------
const digits = (p: string) => p.replace(/\D/g, "").slice(-9);
export async function leadDuplicatesScan(userId: string, _input: unknown) {
  const rows = await getDb().select().from(reLeads).where(and(eq(reLeads.userId, userId), sql`coalesce(${reLeads.qualification}->>'mergedInto', '') = ''`)).limit(2000);
  const groups = new Map<string, Lead[]>();
  for (const l of rows) for (const k of [l.email && `e:${l.email.toLowerCase()}`, digits(l.phone).length >= 7 && `p:${digits(l.phone)}`, `n:${l.name.toLowerCase().replace(/\s+/g, " ").trim()}`].filter(Boolean) as string[]) groups.set(k, [...(groups.get(k) ?? []), l]);
  const seen = new Set<string>(); const plans = [];
  for (const [key, ls] of groups) {
    if (ls.length < 2) continue; const sig = ls.map((l) => l.id).sort().join(","); if (seen.has(sig)) continue; seen.add(sig);
    const filled = (l: Lead) => [l.email, l.phone, l.interest, l.budget, l.notes].filter(Boolean).length;
    const [survivor, ...dupes] = [...ls].sort((a, b) => filled(b) - filled(a) || a.createdAt.getTime() - b.createdAt.getTime());
    plans.push({ match: key.startsWith("e:") ? "same email" : key.startsWith("p:") ? "same phone" : "same name", survivor: { id: survivor.id, name: survivor.name }, duplicates: dupes.map((d) => ({ id: d.id, name: d.name, stage: d.stage })), command: `merge ${dupes[0].id} into ${survivor.id}` });
  }
  return { groups: plans.length, plans, note: "Nothing merged. Merges are soft and reversible: say the command shown, and \"unmerge <id>\" to undo." };
}
export async function leadMerge(userId: string, input: unknown) {
  const b = z.object({ fromLeadId: z.string().trim().min(1), intoLeadId: z.string().trim().min(1) }).strict().parse(input);
  if (b.fromLeadId === b.intoLeadId) throw bad("same_lead", "Cannot merge a lead into itself.");
  const actor = await actorFor(userId); const from = await getLead(actor, b.fromLeadId); const into = await getLead(actor, b.intoLeadId);
  if (from.userId !== userId || into.userId !== userId) throw bad("forbidden", "Only the lead owner (broker) can merge leads.", 403);
  if ((from.qualification as any)?.mergedInto) throw bad("already_merged", `${from.name} is already merged.`, 409);
  const fill: Record<string, string> = {};
  for (const k of ["email", "phone", "interest", "budget"] as const) if (!into[k] && from[k]) fill[k] = from[k];
  const notes = from.notes && !into.notes.includes(from.notes) ? `${into.notes ? `${into.notes}\n` : ""}[merged from ${from.name}] ${from.notes}`.slice(0, 5000) : undefined;
  const snapshot = { from: { stage: from.stage, lostReason: from.lostReason, nextFollowUpAt: from.nextFollowUpAt?.toISOString() ?? null, nextAction: from.nextAction }, into: { ...Object.fromEntries(Object.keys(fill).map((k) => [k, (into as any)[k]])), ...(notes ? { notes: into.notes } : {}) } };
  // Copy contact fields straight to the row (updateLead's dedupe would refuse the email/phone the duplicate still holds).
  if (Object.keys(fill).length || notes) await getDb().update(reLeads).set({ ...fill, ...(notes ? { notes } : {}), updatedAt: new Date() }).where(eq(reLeads.id, into.id));
  await updateLead(actor, from.id, { stage: "lost", lostReason: `Merged into ${into.name} (${into.id})`.slice(0, 300), nextFollowUpAt: null, nextAction: "Merged", qualification: { ...(from.qualification as any), mergedInto: into.id, mergeSnapshot: snapshot, mergedAt: new Date().toISOString() } }, "human", { rules: false });
  await logLead(userId, into.id, `Lead merged · ${from.name} → ${into.name}`, `Copied: ${Object.keys(fill).join(", ") || "nothing"}${notes ? ", notes" : ""}. Undo: "unmerge ${from.id}"`, { mergedFrom: from.id, by: "human" });
  return { survivor: leadDto(await getLead(actor, into.id), userId), merged: from.id, copied: Object.keys(fill), undo: `unmerge ${from.id}` };
}
export async function leadUnmerge(userId: string, input: unknown) {
  const b = z.object({ leadId: z.string().trim().min(1) }).strict().parse(input);
  const actor = await actorFor(userId); const from = await getLead(actor, b.leadId);
  const q = (from.qualification ?? {}) as any; if (from.userId !== userId) throw bad("forbidden", "Only the lead owner can unmerge.", 403);
  if (!q.mergedInto || !q.mergeSnapshot) throw bad("not_merged", `${from.name} is not a merged lead.`, 409);
  const s = q.mergeSnapshot; const into = await getLead(actor, q.mergedInto);
  if (Object.keys(s.into).length) await getDb().update(reLeads).set({ ...s.into, updatedAt: new Date() }).where(eq(reLeads.id, into.id));
  const { mergedInto: _a, mergeSnapshot: _b, mergedAt: _c, ...rest } = q;
  await getDb().update(reLeads).set({ stage: s.from.stage, lostReason: s.from.lostReason, nextFollowUpAt: s.from.nextFollowUpAt ? new Date(s.from.nextFollowUpAt) : null, nextAction: s.from.nextAction, qualification: rest, updatedAt: new Date() }).where(eq(reLeads.id, from.id));
  await logLead(userId, from.id, `Lead unmerged · ${from.name}`, `Restored from ${into.name}`, { by: "human" });
  return { restored: leadDto(await getLead(actor, from.id), userId), survivor: into.id };
}

// ---------- B1 capture (+ enrichment) is lead_capture + lead_enrich; A1 stays in re-lead-tools ----------
export { leadCapture };

// ---------- tool registry entries + catalog playbooks ----------
type Exec = (userId: string, input: unknown) => Promise<unknown>;
export const WORKFLOW_TOOLS: { name: string; description: string; risk: "low" | "medium" | "high"; props: Record<string, unknown>; required?: string[]; run: Exec }[] = [
  { name: "lead_call_start", description: "Click-to-call: rings the agent's phone, then connects the lead (Twilio). Same automatic checks as messages; not_configured without a voice provider.", risk: "medium", props: { leadId: { type: "string" }, agentPhone: { type: "string" } }, required: ["leadId", "agentPhone"], run: leadCallStart },
  { name: "lead_search", description: "Search the user's leads by name, email, phone, interest or notes; optional stage filter.", risk: "low", props: { query: { type: "string" }, stage: { type: "string" }, limit: { type: "number" } }, run: leadSearch },
  { name: "lead_get", description: "One lead with its current fields (stage, priority, consent, next action, qualification).", risk: "low", props: { leadId: { type: "string" } }, required: ["leadId"], run: leadGet },
  { name: "lead_timeline", description: "A lead's audit trail, newest first: messages, replies, calls, guardrail blocks, stage changes.", risk: "low", props: { leadId: { type: "string" }, limit: { type: "number" } }, required: ["leadId"], run: leadTimeline },
  { name: "lead_followup_pause", description: "Pause AI messages and follow-ups for one lead, optionally until a time ('until 9 AM', 'for 2 hours'); resumes automatically.", risk: "low", props: { leadId: { type: "string" }, until: { type: "string" } }, required: ["leadId"], run: leadFollowupPause },
  { name: "lead_followup_resume", description: "Resume AI messages and follow-ups for one lead.", risk: "low", props: { leadId: { type: "string" } }, required: ["leadId"], run: leadFollowupResume },
  { name: "lead_ai_call_start", description: "AI qualification call (Twilio): the AI calls the lead, discloses itself, asks only the missing questions (type/size, budget, timeline, area), saves the answers and a summary; 'agent' transfers to agentPhone or books a call-back; 'stop' opts out. Same automatic checks as messages.", risk: "medium", props: { leadId: { type: "string" }, agentPhone: { type: "string" } }, required: ["leadId"], run: leadAiCallStart },
  { name: "lead_telegram_link", description: "Telegram opt-in link: for a lead (links their chat when they press Start) or, without leadId, the owner's public link that creates new leads.", risk: "low", props: { leadId: { type: "string" } }, run: leadTelegramLink },
  { name: "lead_resolve", description: "Find the lead named in a chat prompt (exact name wins; ambiguity is reported, never guessed).", risk: "low", props: { text: { type: "string" } }, required: ["text"], run: leadResolve },
  { name: "lead_missing_questions", description: "A2: qualification checklist (contact, intent, budget, area, timeline, property type); sets the next action to ask what is missing.", risk: "low", props: { leadId: { type: "string" } }, required: ["leadId"], run: leadMissingQuestions },
  { name: "lead_shortlist_create", description: "A4: match available stock and save a ranked shortlist on the lead; suggests a viewing.", risk: "low", props: { leadId: { type: "string" } }, required: ["leadId"], run: leadShortlistCreate },
  { name: "lead_book_next_viewing", description: "A5: book the top shortlisted property in the first free slot in the next 3 days and send a guardrailed confirmation.", risk: "medium", props: { leadId: { type: "string" } }, required: ["leadId"], run: leadBookNextViewing },
  { name: "lead_post_visit_followup", description: "A6: record the viewing outcome (from text if not recorded) and send a guardrailed follow-up.", risk: "medium", props: { leadId: { type: "string" }, text: { type: "string" } }, required: ["leadId"], run: leadPostVisitFollowup },
  { name: "lead_followups_run", description: "A7/B6: run due follow-ups now (guardrailed, stops on reply/opt-out).", risk: "medium", props: {}, run: async (u) => runLeadCadence(new Date(), u) },
  { name: "lead_offer_nudge", description: "A8: summarize the open deal, send a guardrailed nudge, set the next action.", risk: "medium", props: { leadId: { type: "string" } }, required: ["leadId"], run: leadOfferNudge },
  { name: "lead_nurture_enroll", description: "A9: move a not-ready lead to nurture with periodic guardrailed check-ins.", risk: "medium", props: { leadId: { type: "string" } }, required: ["leadId"], run: leadNurtureEnroll },
  { name: "lead_recycle", description: "A10: re-engage a dormant/lost/nurturing lead (never opted-out) with a guardrailed message.", risk: "medium", props: { leadId: { type: "string" } }, required: ["leadId"], run: leadRecycle },
  { name: "lead_next_actions", description: "A11: rank my open leads by SLA, viewing today, overdue follow-up, deal stage and priority.", risk: "low", props: {}, run: leadNextActions },
  { name: "deal_stale_scan", description: "A12: deals idle more than N days get a reminder task and an in-app notification.", risk: "low", props: { days: { type: "number" } }, run: dealStaleScan },
  { name: "viewing_prep", description: "A13: prep checklist for viewings in the next N hours and a guardrailed reminder to the client.", risk: "medium", props: { hours: { type: "number" } }, run: viewingPrep },
  { name: "lead_mark_lost", description: "A14: close a lead as lost; a reason is required; optional recycle date.", risk: "low", props: { leadId: { type: "string" }, reason: { type: "string" }, text: { type: "string" }, recycleInDays: { type: "number" } }, required: ["leadId"], run: leadMarkLost },
  { name: "lead_route_unassigned", description: "B2: route all unassigned open leads by rules and load.", risk: "low", props: {}, run: leadRouteUnassigned },
  { name: "lead_sla_escalate", description: "B3: escalate leads past the first-response SLA (urgent task, agent + broker notification).", risk: "low", props: {}, run: leadSlaEscalate },
  { name: "lead_qualify_batch", description: "B4: score and gate all early-stage leads (qualified / nurture / junk review).", risk: "low", props: {}, run: leadQualifyBatch },
  { name: "lead_high_value_escalate", description: "B5: tag high-value leads, brief the broker, send a guardrailed intro if not yet contacted.", risk: "medium", props: { thresholdAed: { type: "number" } }, run: leadHighValueEscalate },
  { name: "viewing_no_show_recover", description: "B7: send a guardrailed reschedule message for no-show viewings.", risk: "medium", props: {}, run: viewingNoShowRecover },
  { name: "lead_recycle_eligible", description: "B8: recycle dormant leads inactive N days and lost leads past their recycle date.", risk: "medium", props: { days: { type: "number" } }, run: leadRecycleEligible },
  { name: "deal_stale_rescue", description: "B9: stale deals get a broker review notification and a guardrailed check-in.", risk: "medium", props: { days: { type: "number" } }, run: dealStaleRescue },
  { name: "lead_digest", description: "B10: daily broker digest as an in-app notification.", risk: "low", props: {}, run: leadDigest },
  { name: "report_ai_vs_human", description: "B11: AI vs human actions, speed to lead, revenue, funnel and weekly trends.", risk: "low", props: { days: { type: "number" } }, run: reportAiVsHuman },
  { name: "report_source_roi", description: "B12: leads, qualified rate, wins and revenue by source.", risk: "low", props: { days: { type: "number" } }, run: reportSourceRoi },
  { name: "lead_reengage_campaign", description: "B13: bulk re-engagement of a segment (consented leads only, 30-day rule, guardrails, kill switch).", risk: "high", props: { text: { type: "string" } }, run: leadReengageCampaign },
  { name: "deal_exception_request", description: "B14: request a discount/commission exception; only the lead owner (broker) can decide it.", risk: "low", props: { leadId: { type: "string" }, text: { type: "string" } }, required: ["leadId"], run: dealExceptionRequest },
  { name: "deal_exception_decide", description: "B14: broker approves or rejects a pending exception (owner only, not the requester).", risk: "medium", props: { exceptionId: { type: "string" }, decision: { type: "string", enum: ["approved", "rejected"] }, note: { type: "string" } }, required: ["exceptionId", "decision"], run: dealExceptionDecide },
  { name: "lead_duplicates_scan", description: "B15: find duplicate leads (email, phone, name) and propose merge plans; merges nothing.", risk: "low", props: {}, run: leadDuplicatesScan },
  { name: "lead_merge", description: "B15: soft, reversible merge of a duplicate into the surviving lead (owner only).", risk: "medium", props: { fromLeadId: { type: "string" }, intoLeadId: { type: "string" } }, required: ["fromLeadId", "intoLeadId"], run: leadMerge },
  { name: "lead_unmerge", description: "B15: undo a soft merge.", risk: "medium", props: { leadId: { type: "string" } }, required: ["leadId"], run: leadUnmerge },
];

const R = "{{steps.resolve.output.output.leadId}}";
const resolve = { id: "resolve", kind: "api", title: "Find the lead", inputs: { tool: "lead_resolve", input: { text: "{{input.prompt}}" } } };
const REST = "{{steps.resolve.output.output.rest}}";
const step = (id: string, title: string, tool: string, input: Record<string, unknown> = {}) => ({ id, kind: "api", title, inputs: { tool, input } });
export const CATALOG_PLAYBOOKS: { code: string; name: string; description: string; steps: unknown[] }[] = [
  { code: "A2", name: "A2 Lead Qualification Checklist", description: "Checklist of required fields, missing-info questions, next action.", steps: [resolve, step("checklist", "Qualification checklist", "lead_missing_questions", { leadId: R })] },
  { code: "A3", name: "A3 True-Lead Gate", description: "Score, apply status rule (qualified/nurture/junk review), require next action + due.", steps: [resolve, step("score", "Score + status", "lead_qualify", { leadId: R }), step("next", "Require next action + due", "lead_set_next_action", { leadId: R, nextAction: "{{steps.score.output.output.lead.nextAction}}", dueInHours: 24 })] },
  { code: "A4", name: "A4 Property Match Suggestion", description: "Match available stock, rank, save shortlist, suggest a viewing.", steps: [resolve, step("shortlist", "Match + shortlist", "lead_shortlist_create", { leadId: R })] },
  { code: "A5", name: "A5 Visit Booking", description: "Pick the top match and a free slot, book the viewing, send a guardrailed confirmation, set reminders.", steps: [resolve, step("book", "Book viewing + confirm", "lead_book_next_viewing", { leadId: R })] },
  { code: "A6", name: "A6 Post-Visit Follow-up", description: "Capture the outcome, send a guardrailed follow-up, set the next task.", steps: [resolve, step("followup", "Outcome + follow-up", "lead_post_visit_followup", { leadId: R, text: REST })] },
  { code: "A7", name: "A7 No-Response Follow-up", description: "Run due follow-ups (day 1/3/7/14/30/60/90), guardrailed, stop on reply/opt-out.", steps: [step("run", "Run due follow-ups", "lead_followups_run")] },
  { code: "A8", name: "A8 Offer Follow-up", description: "Summarize the deal, guardrailed nudge, next action.", steps: [resolve, step("nudge", "Deal summary + nudge", "lead_offer_nudge", { leadId: R })] },
  { code: "A9", name: "A9 Lead Nurture", description: "Enroll a not-ready lead in nurture with guardrailed check-ins.", steps: [resolve, step("enroll", "Enroll in nurture", "lead_nurture_enroll", { leadId: R })] },
  { code: "A10", name: "A10 Lead Recycling", description: "Re-engage a dormant/lost lead (never opted-out).", steps: [resolve, step("recycle", "Re-engage", "lead_recycle", { leadId: R })] },
  { code: "A11", name: "A11 My Next Actions", description: "Ranked daily plan with the next best action per lead.", steps: [step("plan", "Rank my leads", "lead_next_actions")] },
  { code: "A12", name: "A12 Stuck Deal Reminder", description: "Deals idle 14+ days get a reminder and notification.", steps: [step("scan", "Find stuck deals", "deal_stale_scan", { days: 14 })] },
  { code: "A13", name: "A13 Appointment Reminder & Prep", description: "Prep checklist + guardrailed reminder for viewings in the next 24h.", steps: [step("prep", "Prep + remind", "viewing_prep", { hours: 24 })] },
  { code: "A14", name: "A14 Lost-Lead Close", description: "Close as lost with a required reason; stop sequences; optional recycle date.", steps: [resolve, step("close", "Close with reason", "lead_mark_lost", { leadId: R, text: REST })] },
  { code: "B1", name: "B1 New Lead Capture & Dedup", description: "Capture, normalize, dedupe, enrich, log.", steps: [step("capture", "Capture + dedupe", "lead_capture", { text: "{{input.prompt}}" }), step("enrich", "Normalize + enrich", "lead_enrich", { leadId: "{{steps.capture.output.output.lead.id}}" })] },
  { code: "B2", name: "B2 Lead Assignment & Routing", description: "Route unassigned leads by rules and load.", steps: [step("route", "Route unassigned", "lead_route_unassigned")] },
  { code: "B3", name: "B3 Speed-to-Lead SLA Escalation", description: "Escalate SLA breaches to agent and broker.", steps: [step("escalate", "Escalate breaches", "lead_sla_escalate")] },
  { code: "B4", name: "B4 Qualification & True-Lead Gate", description: "Score and gate all early-stage leads.", steps: [step("gate", "Score + gate", "lead_qualify_batch")] },
  { code: "B5", name: "B5 High-Value Lead Escalation", description: "Tag high-value leads, brief the broker, guardrailed intro.", steps: [step("escalate", "Escalate high value", "lead_high_value_escalate")] },
  { code: "B6", name: "B6 Follow-up Sequence Engine", description: "Run due follow-ups across the team (guardrailed).", steps: [step("run", "Run due follow-ups", "lead_followups_run")] },
  { code: "B7", name: "B7 Visit No-Show Recovery", description: "Guardrailed reschedule message for no-shows.", steps: [step("recover", "Recover no-shows", "viewing_no_show_recover")] },
  { code: "B8", name: "B8 Lead Recycling (90-day)", description: "Recycle dormant (90d inactive) and lost leads past their recycle date.", steps: [step("recycle", "Recycle eligible leads", "lead_recycle_eligible", { days: 90 })] },
  { code: "B9", name: "B9 Stale Deal Rescue", description: "Broker review + guardrailed check-in for stale deals.", steps: [step("rescue", "Rescue stale deals", "deal_stale_rescue", { days: 14 })] },
  { code: "B10", name: "B10 Daily Broker Lead Digest", description: "Daily digest as an in-app notification.", steps: [step("digest", "Build digest", "lead_digest")] },
  { code: "B11", name: "B11 AI vs Human Report", description: "AI vs human performance report.", steps: [step("report", "Build report", "report_ai_vs_human", { days: 30 })] },
  { code: "B12", name: "B12 Lead Source ROI Report", description: "Source volume, quality, wins and revenue.", steps: [step("report", "Build report", "report_source_roi", { days: 90 })] },
  { code: "B13", name: "B13 Bulk Re-engagement Campaign", description: "Segment campaign with consent, 30-day rule, caps and opt-out guardrails.", steps: [step("campaign", "Run campaign", "lead_reengage_campaign", { text: "{{input.prompt}}" })] },
  { code: "B14", name: "B14 Deal/Commission Exception", description: "Request an exception; the lead owner (broker) approves or rejects in chat.", steps: [resolve, step("request", "Request broker decision", "deal_exception_request", { leadId: R, text: REST })] },
  { code: "B15", name: "B15 Lead Data Cleanup & Merge", description: "Detect duplicates and propose soft, reversible merges.", steps: [step("scan", "Find duplicates", "lead_duplicates_scan")] },
];
