import { and, desc, eq, gte, lt, lte, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, calendarEventsCache, reLeads, sbDeals, sbRecords, userPreferences } from "../db/schema.js";
import { isChannelOwner, telegramLink } from "./channels.js";
import { newId } from "./ids.js";
import { leadAiCall } from "./sb-ai-call.js";
import { firstName, fmtWhen, followUpBody, leadAssign, leadBookMeeting, leadCapture, leadCloseWon, leadDraftMessage, leadEnrich, leadMatchServices, leadMeetingOutcome, leadOutreach, leadQualify, leadRecordProposal, leadSetNextAction, notify, openDeal, parseBudget, qualifyText, runLeadCadence, startCadence } from "./sb-lead-tools.js";
import { actorFor, DAY, err, getLead, getLeadSettings, isOpen, type Lead, leadAnalytics, leadDto, listLeads, logLead, money, optedOut, patchCadence, updateLead } from "./sb-leads.js";

// Lead workflows as registry tools, plus the lead playbooks (L1-L25) built from them.

const id = z.string().trim().min(1).max(64);
const one = z.object({ leadId: id, text: z.string().max(4000).optional() }).strict();
const load = async (userId: string, leadId: string) => { const actor = await actorFor(userId); return { actor, lead: await getLead(actor, leadId) }; };
const workerOf = (l: Lead) => l.assignedUserId ?? l.userId;
const soon = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const sent = (r: any) => ({ message: { status: r.status, blockedBy: r.blockedBy ?? [] }, ...(r.action ? { action: r.action } : {}) }); // `action` lets a workflow wait for the card

/* ---------- find ---------- */
export function findLead(leads: Lead[], q: string): Lead | { ambiguous: Lead[] } | null {
  const n = q.trim().toLowerCase().replace(/^(lead|client)\s+/, "");
  if (!n) return null;
  const exact = leads.filter((l) => l.id === q.trim() || l.name.toLowerCase() === n), part = exact.length ? exact : leads.filter((l) => l.name.toLowerCase().includes(n));
  return part.length === 1 ? part[0]! : part.length ? { ambiguous: part } : null;
}
export function pickLead(leads: Lead[], q: string): Lead {
  const f = findLead(leads, q);
  if (!f) throw err("lead_not_found", `No lead named "${q.trim()}" in your leads.`, 404);
  if ("ambiguous" in f) throw err("ambiguous_lead", `More than one lead matches "${q.trim()}": ${f.ambiguous.slice(0, 6).map((l) => `${l.name} (${l.email || l.phone || l.id})`).join(", ")}. Use the full name or id.`, 409);
  return f;
}
/** The lead named in a chat prompt ("run L2 for Omar Khan: ..."). Unclear names are reported, never guessed. */
export async function leadResolve(userId: string, input: unknown) {
  const { text } = z.object({ text: z.string().max(4000) }).parse(input), rest = text.replace(/^\s*(?:run|execute|\/?workflow)\s+[ls]\d{1,2}\b\s*[:-]?\s*(?:for\s+)?/i, "").trim(), low = rest.toLowerCase(), leads = await listLeads(await actorFor(userId));
  if (!rest) throw err("lead_required", 'Name the lead, for example "run L2 for Omar Khan".');
  const named = leads.filter((l) => low.includes(l.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0]?.name;
  const lead = pickLead(leads, named ?? rest.split(/[,:;(]/)[0]!), at = low.indexOf(lead.name.toLowerCase());
  return { leadId: lead.id, lead: leadDto(lead, userId), rest: (at >= 0 ? rest.slice(at + lead.name.length) : rest.replace(/^[^,:;(]*/, "")).replace(/^[\s,:;(-]+/, "") };
}
async function leadSearch(userId: string, input: unknown) {
  const b = z.object({ query: z.string().trim().max(200).default(""), stage: z.string().max(32).optional(), limit: z.number().int().min(1).max(50).default(20) }).strict().parse(input ?? {}), q = b.query.toLowerCase(), d = q.replace(/\D/g, "");
  const rows = (await listLeads(await actorFor(userId))).filter((l) => (!b.stage || l.stage === b.stage) && (!q || `${l.name} ${l.email} ${l.interest} ${l.notes}`.toLowerCase().includes(q) || (d.length >= 6 && l.phone.replace(/\D/g, "").includes(d))));
  return { count: rows.length, leads: rows.slice(0, b.limit).map((l) => leadDto(l, userId)) };
}
export async function leadTimeline(userId: string, input: unknown) {
  const b = z.object({ leadId: id, limit: z.number().int().min(1).max(100).default(30) }).strict().parse(input), { lead } = await load(userId, b.leadId);
  const ev = await getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, lead.userId), sql`${activityEntries.metadata}->>'leadId' = ${lead.id}`)).orderBy(desc(activityEntries.createdAt)).limit(b.limit);
  return { lead: lead.name, events: ev.map((a) => ({ at: a.createdAt.toISOString(), title: a.title, detail: a.detail, status: a.status, by: (a.metadata as any).direction === "in" ? "client" : (a.metadata as any).by === "ai" ? "helm" : "person" })) };
}

/* ---------- pause ---------- */
/** "until 9 AM", "until 14:30", "until tomorrow 8am", "for 2 hours", "for 3 days" in the owner's time zone; null = not understood. */
// shortcut: offsets come from "now", so a clock change before the target moves it by an hour; use a time-zone library if that matters.
export function pauseUntil(text: string, tz: string, now = new Date()): Date | null {
  const t = text.toLowerCase(), f = /\bfor\s+(\d{1,3})\s*(m(?:in(?:ute)?s?)?|h(?:(?:ou)?rs?)?|days?)\b/.exec(t);
  if (f) return new Date(now.getTime() + Number(f[1]) * (f[2]![0] === "m" ? 60_000 : f[2]![0] === "h" ? 3_600_000 : DAY));
  const u = /\buntil\s+(?:(tomorrow)\s*)?(?:at\s+)?(?:(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?/.exec(t);
  if (!u || (!u[1] && !u[2])) return null;
  let h = Number(u[2] ?? 9); const m = Number(u[3] ?? 0);
  if (u[4] === "pm" && h < 12) h += 12; if (u[4] === "am" && h === 12) h = 0;
  if (h > 23 || m > 59) return null;
  const [lh, lm] = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now).split(":").map(Number);
  const mins = h * 60 + m - (lh! * 60 + lm!);
  return new Date(Math.floor(now.getTime() / 60_000) * 60_000 + (u[1] || mins <= 0 ? mins + 1440 : mins) * 60_000);
}
export async function leadPause(userId: string, input: unknown) {
  const b = z.object({ leadId: id, until: z.string().trim().max(80).optional() }).strict().parse(input), { lead } = await load(userId, b.leadId);
  const until = b.until ? pauseUntil(/^(for|until)\b/i.test(b.until) ? b.until : `until ${b.until}`, (await getLeadSettings(lead.userId)).timezone) : null;
  if (b.until && !until) throw err("invalid_time", `I could not read "${b.until}". Try "until 9 AM" or "for 2 hours".`);
  await patchCadence(lead.id, { aiPaused: true, pausedReason: "paused by you", pausedUntil: until?.toISOString() ?? "" });
  await logLead(lead.userId, lead.id, `Helm paused · ${lead.name}`, until ? `Until ${until.toISOString()}` : "Until you resume it", { by: "human" });
  return { status: "paused", lead: lead.name, until: until?.toISOString() ?? null };
}
export async function leadResume(userId: string, input: unknown) {
  const { lead } = await load(userId, z.object({ leadId: id }).strict().parse(input).leadId);
  await patchCadence(lead.id, { aiPaused: false, pausedReason: "", pausedUntil: "" });
  await logLead(lead.userId, lead.id, `Helm resumed · ${lead.name}`, "", { by: "human" });
  return { status: "resumed", lead: lead.name };
}
/** Worker: ends timed pauses, for single leads and for the whole account. */
export async function resumeDuePauses(now = new Date()) {
  const leads = await getDb().update(reLeads).set({ cadence: sql`${reLeads.cadence} || '{"aiPaused":false,"pausedUntil":"","pausedReason":""}'::jsonb` }).where(sql`coalesce(${reLeads.cadence}->>'pausedUntil', '') <> '' and (${reLeads.cadence}->>'pausedUntil')::timestamptz <= ${now}`).returning();
  for (const l of leads) await logLead(l.userId, l.id, `Helm resumed · ${l.name}`, "The timed pause ended");
  const owners = await getDb().update(userPreferences).set({ leadAutomationPaused: false, leadSettings: sql`${userPreferences.leadSettings} - 'pausedUntil'` }).where(sql`${userPreferences.leadSettings} ? 'pausedUntil' and (${userPreferences.leadSettings}->>'pausedUntil')::timestamptz <= ${now}`).returning({ userId: userPreferences.userId });
  for (const o of owners) await notify(o.userId, "Lead automation resumed", "The timed pause ended.");
  return leads.length + owners.length;
}
export async function pauseAll(userId: string, pause: boolean, until: Date | null = null) {
  await getLeadSettings(userId); // makes sure the row exists
  await getDb().update(userPreferences).set({ leadAutomationPaused: pause, leadSettings: until ? sql`${userPreferences.leadSettings} || ${JSON.stringify({ pausedUntil: until.toISOString() })}::jsonb` : sql`${userPreferences.leadSettings} - 'pausedUntil'`, updatedAt: new Date() }).where(eq(userPreferences.userId, userId));
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: pause ? "Lead automation paused" : "Lead automation resumed", detail: until ? `Until ${until.toISOString()}` : "", status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead_settings", by: "human" } });
}

/* ---------- one lead ---------- */
const ASK: Record<string, string> = { contact: "What is the best number or email to reach you?", service: "What do you need help with?", budget: "Do you have a budget in mind?", timeline: "When would you like to start?" };
async function leadMissingQuestions(userId: string, input: unknown) {
  const { actor, lead } = await load(userId, one.parse(input).leadId), missing = qualifyText(lead).qualification.missing;
  const row = missing.length && isOpen(lead) ? await updateLead(actor, lead.id, { nextAction: `Ask for: ${missing.join(", ")}` }, "ai") : lead;
  return { lead: leadDto(row, userId), missing, questions: missing.map((m) => ASK[m]) };
}
async function leadAskMissing(userId: string, input: unknown, key: string | null) {
  const { lead } = await load(userId, one.parse(input).leadId), qs = qualifyText(lead).qualification.missing.filter((m) => m !== "contact").map((m) => ASK[m]);
  if (!qs.length) return { message: { status: "not_needed" }, note: "Nothing is missing." };
  return sent(await leadDraftMessage(userId, { leadId: lead.id, body: `Hi ${firstName(lead.name)}, so I can help you properly: ${qs.join(" ")}` }, key));
}
/** First free slot in the next working days: 10:00, 14:00 or 16:00 in the owner's time zone. */
async function leadBookNextMeeting(userId: string, input: unknown, key: string | null) {
  const { lead } = await load(userId, one.parse(input).leadId), cfg = await getLeadSettings(lead.userId);
  for (let day = 1; day <= 7; day++) for (const hour of ["10:00", "14:00", "16:00"]) {
    const start = pauseUntil(`until tomorrow ${hour}`, cfg.timezone, new Date(Date.now() + (day - 1) * DAY))!;
    if (!cfg.workDays.includes(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: cfg.timezone }).format(start)))) continue;
    try { return await leadBookMeeting(userId, { leadId: lead.id, startsAt: start.toISOString() }, key); } catch (e: any) { if (e?.code !== "meeting_conflict") throw e; }
  }
  throw err("no_free_slot", "No free slot in the next 7 days. Choose a time yourself.", 409);
}
const meetings = (userId: string, ...where: (ReturnType<typeof eq> | undefined)[]) => getDb().select().from(calendarEventsCache).where(and(eq(calendarEventsCache.userId, userId), sql`${calendarEventsCache.raw}->>'kind' = 'sb_meeting'`, ...where)).orderBy(desc(calendarEventsCache.startAt)).limit(200);
async function leadPostMeeting(userId: string, input: unknown, key: string | null) {
  const b = one.parse(input), { lead } = await load(userId, b.leadId), [ev] = await meetings(userId, sql`${calendarEventsCache.raw}->>'leadId' = ${lead.id}`), t = (b.text ?? "").toLowerCase();
  if (!ev) throw err("no_meeting", `${lead.name} has no meeting.`, 404);
  const said = /no[- ]?show|didn'?t (come|show)/.test(t) ? "no_show" : /cancel/.test(t) ? "cancelled" : /attend|met|came|went|good|liked|done/.test(t) ? "attended" : null, outcome = String((ev.raw as any).outcome ?? said ?? "");
  if (!outcome) throw err("outcome_required", `Say how it went, for example "run L6 for ${lead.name}: attended, wants a proposal".`);
  if (!(ev.raw as any).outcome) await leadMeetingOutcome(userId, { meetingId: ev.id, outcome, notes: b.text ?? "" });
  const hi = `Hi ${firstName(lead.name)},`, body = ({ attended: `${hi} thank you for your time today. Would you like me to send a proposal?`, no_show: `${hi} sorry we missed each other. Would you like to pick a new time?`, cancelled: `${hi} our meeting was cancelled. Shall we find another time?` } as Record<string, string>)[outcome]!;
  return { meetingId: ev.id, outcome, ...sent(await leadDraftMessage(userId, { leadId: lead.id, subject: "Our meeting", body }, key ?? `postmeeting:${ev.id}`)) };
}
async function proposalNudge(userId: string, input: unknown, key: string | null) {
  const { actor, lead } = await load(userId, one.parse(input).leadId), deal = await openDeal(lead);
  if (!deal) throw err("no_open_deal", `${lead.name} has no open proposal or deal.`, 404);
  const { currency } = await getLeadSettings(lead.userId), idleDays = Math.floor((Date.now() - deal.updatedAt.getTime()) / DAY);
  await updateLead(actor, lead.id, { nextAction: `Waiting for an answer on ${deal.title}`.slice(0, 300), nextFollowUpAt: soon(2) }, "ai");
  return { deal: { id: deal.id, title: deal.title, value: money(deal.value, currency), idleDays }, ...sent(await leadDraftMessage(userId, { leadId: lead.id, subject: "Your proposal", body: followUpBody({ ...lead, stage: "negotiation" }, 0) }, key ?? `nudge:${deal.id}:${new Date().toISOString().slice(0, 10)}`)) };
}
async function leadWinBack(userId: string, input: unknown, key: string | null) {
  const { actor, lead } = await load(userId, one.parse(input).leadId);
  if (optedOut(lead)) throw err("opted_out", `${lead.name} asked not to be contacted.`);
  if (lead.stage === "won") throw err("already_won", `${lead.name} is already a client.`);
  if (lead.stage === "lost") await updateLead(actor, lead.id, { stage: "follow_up", nextAction: "Trying to win them back" }, "ai");
  const r: any = await leadDraftMessage(userId, { leadId: lead.id, subject: "Checking back in", body: `Hi ${firstName(lead.name)}, it's been a while since we spoke${lead.interest ? ` about ${lead.interest}` : ""}. Is this something you still need? I'm happy to help.` }, key);
  if (r.status === "blocked" && lead.stage === "lost") await updateLead(actor, lead.id, { stage: "lost", nextAction: lead.nextAction }, "ai");
  return { lead: lead.name, ...sent(r) };
}
export async function leadMarkLost(userId: string, input: unknown) {
  const b = z.object({ leadId: id, reason: z.string().trim().max(300).optional(), text: z.string().max(4000).optional() }).strict().parse(input), reason = (b.reason || (b.text ?? "").replace(/^\W*(reason\s*[:-]?)?/i, "")).trim().slice(0, 300);
  if (reason.length < 3) throw err("lost_reason_required", 'Give the reason, for example "run L14 for Omar Khan: chose another company".');
  const { actor, lead } = await load(userId, b.leadId);
  const row = await updateLead(actor, lead.id, { stage: "lost", lostReason: reason, nextFollowUpAt: null, nextAction: "" }, "ai");
  await patchCadence(lead.id, { active: false, stoppedReason: "lost" });
  return { lead: leadDto(row, userId), reason };
}

/* ---------- all leads ---------- */
const openLeads = async (userId: string) => (await listLeads(await actorFor(userId), 1000)).filter((l) => l.userId === userId && isOpen(l));
async function leadNextActions(userId: string) {
  const { timezone } = await getLeadSettings(userId), now = Date.now(), end = pauseUntil("until 23:59", timezone)!, busy = new Set((await meetings(userId, gte(calendarEventsCache.startAt, new Date(now)), lte(calendarEventsCache.startAt, end))).map((m) => (m.raw as any).leadId));
  const mine = (await listLeads(await actorFor(userId))).filter((l) => isOpen(l) && workerOf(l) === userId);
  const actions = mine.map((l) => {
    const why: string[] = []; let score = 0; const add = (n: number, w: string) => { score += n; why.push(w); };
    if (!l.firstResponseAt && l.slaDueAt && l.slaDueAt.getTime() < now) add(100, "no first reply yet");
    if (busy.has(l.id)) add(80, "meeting today");
    if (l.nextFollowUpAt && l.nextFollowUpAt.getTime() <= now) add(60, "follow-up overdue"); else if (l.nextFollowUpAt && l.nextFollowUpAt <= end) add(40, "due today");
    if (l.stage === "negotiation") add(35, "proposal open");
    if (l.priority === "high") add(30, "high priority");
    if (!l.nextAction) add(20, "no next step");
    return { leadId: l.id, name: l.name, stage: l.stage, score, why, nextAction: l.nextAction || "Set a next step" };
  }).filter((x) => x.score).sort((a, b) => b.score - a.score).slice(0, 20);
  return { openLeads: mine.length, actions };
}
const daysIn = z.object({ days: z.number().int().min(1).max(365).default(14) }).strict();
async function dealStaleScan(userId: string, input: unknown) {
  const { days } = daysIn.parse(input ?? {}), leads = new Map((await listLeads(await actorFor(userId), 1000)).map((l) => [l.id, l]));
  const deals = (await getDb().select().from(sbDeals).where(and(eq(sbDeals.userId, userId), notInArray(sbDeals.stage, ["won", "lost"]), lt(sbDeals.updatedAt, new Date(Date.now() - days * DAY)))).limit(200)).map((d) => ({ dealId: d.id, title: d.title, leadId: d.leadId, lead: (d.leadId && leads.get(d.leadId)?.name) || null, idleDays: Math.floor((Date.now() - d.updatedAt.getTime()) / DAY) }));
  if (deals.length) await notify(userId, `${deals.length} deal${deals.length > 1 ? "s" : ""} without news for ${days} days`, deals.slice(0, 10).map((d) => `${d.title}: ${d.idleDays} days`).join("\n"));
  return { thresholdDays: days, stuck: deals.length, deals };
}
async function meetingPrep(userId: string, input: unknown) {
  const { hours } = z.object({ hours: z.number().int().min(1).max(168).default(24) }).strict().parse(input ?? {}), actor = await actorFor(userId), { timezone } = await getLeadSettings(userId), out = [];
  for (const ev of await meetings(userId, sql`coalesce(${calendarEventsCache.raw}->>'outcome', '') = ''`, gte(calendarEventsCache.startAt, new Date()), lte(calendarEventsCache.startAt, new Date(Date.now() + hours * 3_600_000)))) {
    const lead = await getLead(actor, String((ev.raw as any).leadId)).catch(() => null); if (!lead) continue;
    const q = qualifyText(lead).qualification, r: any = await leadDraftMessage(userId, { leadId: lead.id, subject: "Reminder: our meeting", body: `Hi ${firstName(lead.name)}, a reminder of our meeting on ${fmtWhen(ev.startAt!, timezone)}. Reply here if you need to change the time.` }, `reminder:${ev.id}`);
    out.push({ meetingId: ev.id, lead: lead.name, startAt: ev.startAt!.toISOString(), prep: [`Wants: ${lead.interest || "not said yet"}`, `Budget: ${lead.budget || "unknown"}`, `Ask about: ${q.missing.join(", ") || "their decision and timing"}`, lead.notes && `Notes: ${lead.notes.slice(-300)}`].filter(Boolean), reminder: r.status });
  }
  return { windowHours: hours, meetings: out };
}
async function noShowRecover(userId: string) {
  const actor = await actorFor(userId), out = [];
  for (const ev of await meetings(userId, sql`${calendarEventsCache.raw}->>'outcome' = 'no_show'`, gte(calendarEventsCache.startAt, new Date(Date.now() - 14 * DAY)))) {
    const lead = await getLead(actor, String((ev.raw as any).leadId)).catch(() => null); if (!lead || !isOpen(lead)) continue;
    const r: any = await leadDraftMessage(userId, { leadId: lead.id, subject: "Shall we find a new time?", body: `Hi ${firstName(lead.name)}, sorry we missed each other. Would you like to pick a new time?` }, `postmeeting:${ev.id}`); // same card as the post-meeting step, so nobody is asked twice
    out.push({ meetingId: ev.id, lead: lead.name, message: r.status, blockedBy: r.blockedBy ?? [] });
  }
  return { count: out.length, meetings: out };
}
async function routeUnassigned(userId: string) {
  const out = []; for (const l of (await openLeads(userId)).filter((x) => !x.assignedUserId).slice(0, 100)) { const r = await leadAssign(userId, { leadId: l.id }); out.push({ lead: l.name, assignedUserId: r.assignedUserId, reason: r.reason }); }
  return { considered: out.length, routed: out.filter((o) => o.assignedUserId && o.assignedUserId !== userId).length, results: out };
}
async function slaEscalate(userId: string) {
  const actor = await actorFor(userId), late = (await openLeads(userId)).filter((l) => !l.firstResponseAt && l.slaDueAt && l.slaDueAt.getTime() < Date.now()), out = [];
  for (const l of late) {
    const fresh = !l.qualification.lateReplyAt;
    if (fresh) { await updateLead(actor, l.id, { nextAction: "Reply now: no first answer yet", qualification: { ...l.qualification, lateReplyAt: new Date().toISOString() } }, "ai"); for (const u of new Set([userId, workerOf(l)])) await notify(u, `No first reply yet: ${l.name}`, l.interest || "New lead waiting", { leadId: l.id }); }
    out.push({ leadId: l.id, lead: l.name, waitingMinutes: Math.round((Date.now() - l.createdAt.getTime()) / 60_000), notified: fresh });
  }
  return { late: out.length, leads: out };
}
async function qualifyBatch(userId: string) {
  const out = []; for (const l of (await openLeads(userId)).filter((x) => x.stage === "new").slice(0, 200)) { const r = await leadQualify(userId, { leadId: l.id }); out.push({ lead: l.name, score: r.score, stage: r.lead.stage, missing: r.qualification.missing }); }
  return { scored: out.length, qualified: out.filter((o) => o.stage === "qualified").length, leads: out };
}
async function highValue(userId: string, input: unknown) {
  const { threshold } = z.object({ threshold: z.number().positive().optional() }).strict().parse(input ?? {}), actor = await actorFor(userId), { currency } = await getLeadSettings(userId), out = [];
  for (const l of await openLeads(userId)) {
    const budget = parseBudget(l.notes, l.budget);
    if (l.qualification.highValue || !((threshold && (budget ?? 0) >= threshold) || (l.score ?? 0) >= 80)) continue;
    await updateLead(actor, l.id, { qualification: { ...l.qualification, highValue: true }, nextAction: "Important lead: call them yourself" }, "ai");
    await notify(userId, `Important lead: ${l.name}`, `${l.interest || "No request yet"}, budget ${money(budget, currency)}, score ${l.score ?? "not scored"}`, { leadId: l.id });
    out.push({ leadId: l.id, lead: l.name, budget, score: l.score });
  }
  return { flagged: out.length, leads: out };
}
async function leadDigest(userId: string) {
  const { runLeadCommand } = await import("./sb-lead-commands.js"), r = await runLeadCommand(await actorFor(userId), "morning brief");
  await notify(userId, "Your leads today", r!.text, { digest: true });
  return { digest: r!.text, rows: r!.card?.rows ?? [] };
}
async function reportSources(userId: string, input: unknown) {
  const { days } = daysIn.parse({ days: 90, ...(input as object) }), since = Date.now() - days * DAY, { currency } = await getLeadSettings(userId);
  const leads = (await listLeads(await actorFor(userId), 5000)).filter((l) => l.userId === userId && l.createdAt.getTime() >= since), won = await getDb().select().from(sbDeals).where(and(eq(sbDeals.userId, userId), eq(sbDeals.stage, "won")));
  const sources = [...new Set(leads.map((l) => l.source || "unknown"))].map((source) => { const ls = leads.filter((l) => (l.source || "unknown") === source), ids = new Set(ls.map((l) => l.id)); return { source, leads: ls.length, won: ls.filter((l) => l.stage === "won").length, revenue: won.filter((d) => d.leadId && ids.has(d.leadId)).reduce((t, d) => t + (d.value ?? 0), 0) }; }).sort((a, b) => b.revenue - a.revenue || b.leads - a.leads);
  return { days, currency, sources, note: "Cost per source is not recorded, so this ranks by income and number of leads." };
}
async function reengage(userId: string, input: unknown) {
  const { text } = z.object({ text: z.string().max(4000).default("") }).strict().parse(input ?? {}), stage = (["qualified", "new"] as const).find((s) => text.toLowerCase().includes(s)) ?? "follow_up", own = text.match(/message\s*[:-]\s*([\s\S]{10,})$/i)?.[1];
  return leadOutreach(userId, { stage, message: own ?? "Hi {first}, it's been a while. Is there anything I can help you with at the moment?", subject: "Checking in" });
}

/* ---------- discounts and other exceptions: anyone on the lead may ask, only its owner decides ---------- */
async function exceptionRequest(userId: string, input: unknown) {
  const b = one.parse(input), { actor, lead } = await load(userId, b.leadId), reason = (b.text ?? "").trim();
  if (reason.length < 5) throw err("exception_detail_required", `Describe it, for example "run L24 for ${lead.name}: 10% discount, reason: pays the full year".`);
  const [r] = await getDb().insert(sbRecords).values({ id: newId("sbr"), userId: lead.userId, kind: "exception", title: `Exception for ${lead.name}`.slice(0, 300), status: "pending", leadId: lead.id, data: { reason, requestedBy: userId, requestedByName: actor.name } }).returning();
  await notify(lead.userId, `Your decision: exception for ${lead.name}`, `${actor.name}: ${reason}. Say "approve exception ${r!.id}" or "reject exception ${r!.id}: reason".`, { recordId: r!.id, leadId: lead.id });
  return { exceptionId: r!.id, status: "pending", decidedBy: "the lead's owner" };
}
export async function exceptionDecide(userId: string, input: unknown) {
  const b = z.object({ exceptionId: id, decision: z.enum(["approved", "rejected"]), note: z.string().trim().max(1000).default("") }).strict().parse(input);
  if (b.decision === "rejected" && b.note.length < 3) throw err("reason_required", "Give a reason for the rejection.");
  const [r] = await getDb().update(sbRecords).set({ status: b.decision, data: sql`${sbRecords.data} || ${JSON.stringify({ note: b.note, decidedAt: new Date().toISOString() })}::jsonb`, updatedAt: new Date() }).where(and(eq(sbRecords.id, b.exceptionId), eq(sbRecords.userId, userId), eq(sbRecords.kind, "exception"), eq(sbRecords.status, "pending"))).returning();
  if (!r) throw err("not_found", "No pending exception with this id that you can decide.", 404);
  if (r.leadId) await logLead(userId, r.leadId, `Exception ${b.decision}`, `${r.data.reason}${b.note ? ` · ${b.note}` : ""}`, { by: "human" });
  if (r.data.requestedBy !== userId) await notify(r.data.requestedBy, `Exception ${b.decision}`, `${r.data.reason}${b.note ? ` · ${b.note}` : ""}`);
  return { exceptionId: r.id, status: r.status };
}

/* ---------- duplicates: a merge keeps the other lead and can be undone ---------- */
async function duplicatesScan(userId: string) {
  const rows = await getDb().select().from(reLeads).where(and(eq(reLeads.userId, userId), sql`${reLeads.qualification}->>'mergedInto' is null`)).limit(2000), groups = new Map<string, Lead[]>(), seen = new Set<string>(), plans = [];
  for (const l of rows) for (const k of [l.email && `email ${l.email.toLowerCase()}`, l.phone.replace(/\D/g, "").length >= 7 && `phone ${l.phone.replace(/\D/g, "").slice(-9)}`, `name ${l.name.toLowerCase().trim()}`]) if (k) groups.set(k, [...(groups.get(k) ?? []), l]);
  for (const [k, ls] of groups) {
    const sig = ls.map((l) => l.id).sort().join(); if (ls.length < 2 || seen.has(sig)) continue; seen.add(sig);
    const full = (l: Lead) => [l.email, l.phone, l.interest, l.budget, l.notes].filter(Boolean).length, [keep, ...rest] = [...ls].sort((a, b) => full(b) - full(a) || a.createdAt.getTime() - b.createdAt.getTime());
    plans.push({ match: `same ${k.split(" ")[0]}`, keep: { id: keep!.id, name: keep!.name }, duplicates: rest.map((d) => ({ id: d.id, name: d.name })), command: `merge ${rest[0]!.id} into ${keep!.id}` });
  }
  return { groups: plans.length, plans, note: "Nothing was merged." };
}
export async function leadMerge(userId: string, input: unknown) {
  const b = z.object({ fromLeadId: id, intoLeadId: id }).strict().parse(input), { actor, lead: from } = await load(userId, b.fromLeadId), into = await getLead(actor, b.intoLeadId);
  if (from.id === into.id) throw err("same_lead", "Choose two different leads.");
  if (from.userId !== userId || into.userId !== userId) throw err("forbidden", "Only the owner can merge leads.", 403);
  if (from.qualification.mergedInto || into.qualification.mergedInto) throw err("already_merged", "One of these leads is already merged.", 409);
  const fill = Object.fromEntries((["email", "phone", "interest", "budget"] as const).filter((k) => !into[k] && from[k]).map((k) => [k, from[k]])), notes = from.notes && !into.notes.includes(from.notes) ? `${into.notes}\n[from ${from.name}] ${from.notes}`.trim().slice(0, 5000) : null;
  const undo = { from: { stage: from.stage, lostReason: from.lostReason, nextAction: from.nextAction, nextFollowUpAt: from.nextFollowUpAt?.toISOString() ?? null }, into: { ...Object.fromEntries(Object.keys(fill).map((k) => [k, ""])), ...(notes ? { notes: into.notes } : {}) } };
  await getDb().transaction(async (tx) => {
    await tx.update(reLeads).set({ ...fill, ...(notes ? { notes } : {}), updatedAt: new Date() }).where(eq(reLeads.id, into.id));
    await tx.update(reLeads).set({ stage: "lost", lostReason: `Merged into ${into.name}`.slice(0, 300), nextFollowUpAt: null, nextAction: "", qualification: { ...from.qualification, mergedInto: into.id, mergeUndo: undo }, updatedAt: new Date() }).where(eq(reLeads.id, from.id));
  });
  await logLead(userId, into.id, `Lead merged · ${from.name} into ${into.name}`, `Copied: ${[...Object.keys(fill), notes && "notes"].filter(Boolean).join(", ") || "nothing"}`, { by: "human" });
  return { kept: into.id, merged: from.id, copied: Object.keys(fill), undo: `unmerge ${from.id}` };
}
export async function leadUnmerge(userId: string, input: unknown) {
  const { lead: from } = await load(userId, z.object({ leadId: id }).strict().parse(input).leadId), { mergedInto, mergeUndo: u, ...rest } = from.qualification;
  if (from.userId !== userId || !mergedInto || !u) throw err("not_merged", `${from.name} is not a merged lead.`, 409);
  await getDb().transaction(async (tx) => {
    if (Object.keys(u.into).length) await tx.update(reLeads).set({ ...u.into, updatedAt: new Date() }).where(and(eq(reLeads.id, mergedInto), eq(reLeads.userId, userId)));
    await tx.update(reLeads).set({ ...u.from, nextFollowUpAt: u.from.nextFollowUpAt ? new Date(u.from.nextFollowUpAt) : null, qualification: rest, updatedAt: new Date() }).where(eq(reLeads.id, from.id));
  });
  await logLead(userId, from.id, `Merge undone · ${from.name}`, "", { by: "human" });
  return { restored: from.id };
}
async function telegramLinkTool(userId: string, input: unknown) {
  const { lead } = await load(userId, z.object({ leadId: id }).strict().parse(input).leadId), url = lead.userId === userId && (await isChannelOwner(userId)) ? await telegramLink(userId, lead.id) : null;
  return url ? { url, linked: Boolean(lead.telegramChatId), note: `Send this to ${lead.name}. When they press Start, their Telegram chat is linked to this lead.` } : { url: null, note: "The Telegram bot is not connected (TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME)." };
}

/* ---------- registry ---------- */
export type SbTool = { name: string; description: string; risk: "low" | "medium" | "high"; card?: boolean; props?: Record<string, unknown>; required?: string[]; run: (userId: string, input: any, key: string | null) => Promise<unknown> }; // card: may answer with one approval card a workflow waits for
const s = { type: "string" }, n = { type: "number" }, L = { leadId: s }, need = ["leadId"];
export const LEAD_TOOLS: SbTool[] = [
  { name: "lead_capture", description: "Save a new lead from chat text or fields. Finds repeats by email or phone.", risk: "low", props: { text: s, name: s, email: s, phone: s, interest: s, budget: s, source: s, message: s }, run: leadCapture },
  { name: "lead_resolve", description: "Find the lead named in a sentence. Reports unclear names instead of guessing.", risk: "low", props: { text: s }, required: ["text"], run: leadResolve },
  { name: "lead_search", description: "Search the user's leads by name, email, phone, interest or notes, optionally by stage.", risk: "low", props: { query: s, stage: s, limit: n }, run: leadSearch },
  { name: "lead_get", description: "One lead with all its fields.", risk: "low", props: L, required: need, run: async (u, i) => ({ lead: leadDto((await load(u, one.parse(i).leadId)).lead, u) }) },
  { name: "lead_timeline", description: "Everything that happened with a lead, newest first.", risk: "low", props: { ...L, limit: n }, required: need, run: leadTimeline },
  { name: "lead_enrich", description: "Tidy a lead's phone and name, and note country and company from the details given.", risk: "low", props: L, required: need, run: leadEnrich },
  { name: "lead_qualify", description: "Score a lead with fixed rules and show the reasons.", risk: "low", props: { ...L, message: s }, required: need, run: leadQualify },
  { name: "lead_missing_questions", description: "What is still unknown about a lead, with the question to ask for each.", risk: "low", props: L, required: need, run: leadMissingQuestions },
  { name: "lead_match_services", description: "Match a lead with the services the business sells.", risk: "low", props: { ...L, message: s, limit: n }, required: need, run: leadMatchServices },
  { name: "lead_assign", description: "Give a lead to a team member, or let the rules and open workload choose.", risk: "low", props: { ...L, assignedUserId: s }, required: need, run: leadAssign },
  { name: "lead_set_next_action", description: "Set a lead's next step and when it is due.", risk: "low", props: { ...L, nextAction: s, dueInHours: n }, required: ["leadId", "nextAction"], run: leadSetNextAction },
  { name: "lead_draft_message", description: "Prepare an email, WhatsApp, SMS or Telegram message to a lead as an approval card. Without a body it writes a first reply. Nothing is sent until approved.", risk: "high", card: true, props: { ...L, channel: { type: "string", enum: ["email", "whatsapp", "telegram", "sms"] }, subject: s, body: s }, required: need, run: (u, i, k) => leadDraftMessage(u, i, k) },
  { name: "lead_ask_missing", description: "Prepare a message asking the lead for what is missing, as an approval card.", risk: "high", card: true, props: L, required: need, run: leadAskMissing },
  { name: "lead_ai_call", description: "Prepare an AI phone call that asks a lead the missing questions, as an approval card. transferTo is the user's own number for callers who want a person.", risk: "high", card: true, props: { ...L, transferTo: s }, required: need, run: leadAiCall },
  { name: "lead_telegram_link", description: "The Telegram link that connects a lead's chat.", risk: "low", props: L, required: need, run: telegramLinkTool },
  { name: "lead_followup_start", description: "Plan follow-ups for a lead on days 1, 3, 7, 14, 30, 60 and 90. Each one needs approval.", risk: "low", props: L, required: need, run: startCadence },
  { name: "lead_followups_run", description: "Prepare the follow-ups that are due now.", risk: "medium", run: (u) => runLeadCadence(new Date(), u) },
  { name: "lead_followup_pause", description: "Stop Helm drafting for one lead, optionally until a time ('until 9 AM', 'for 2 hours').", risk: "low", props: { ...L, until: s }, required: need, run: leadPause },
  { name: "lead_followup_resume", description: "Let Helm draft for a lead again.", risk: "low", props: L, required: need, run: leadResume },
  { name: "lead_book_meeting", description: "Book a meeting in the Helm calendar (startsAt in ISO time) and prepare the confirmation as an approval card.", risk: "medium", card: true, props: { ...L, startsAt: s, minutes: n, location: s, confirm: { type: "boolean" } }, required: ["leadId", "startsAt"], run: leadBookMeeting },
  { name: "lead_book_next_meeting", description: "Book the first free meeting slot in the next working days and prepare the confirmation.", risk: "medium", card: true, props: L, required: need, run: leadBookNextMeeting },
  { name: "lead_meeting_outcome", description: "Record how a meeting went: attended, no_show or cancelled.", risk: "low", props: { meetingId: s, outcome: { type: "string", enum: ["attended", "no_show", "cancelled"] }, notes: s }, required: ["meetingId", "outcome"], run: leadMeetingOutcome },
  { name: "lead_post_meeting", description: "Record how the last meeting went and prepare the follow-up message.", risk: "medium", card: true, props: { ...L, text: s }, required: need, run: leadPostMeeting },
  { name: "meeting_prep", description: "Notes for the meetings in the next hours, with a reminder draft for each client.", risk: "medium", props: { hours: n }, run: meetingPrep },
  { name: "meeting_no_show_recover", description: "Prepare a new-time message for clients who missed a meeting.", risk: "medium", run: noShowRecover },
  { name: "lead_record_proposal", description: "Record a proposal the user sent, or the client's answer. Helm never agrees a price itself.", risk: "medium", props: { ...L, amount: n, status: { type: "string", enum: ["sent", "countered", "accepted", "rejected"] }, serviceId: s, note: s }, required: ["leadId", "amount", "status"], run: leadRecordProposal },
  { name: "lead_proposal_nudge", description: "Prepare a follow-up on an open proposal.", risk: "medium", card: true, props: L, required: need, run: proposalNudge },
  { name: "lead_close_won", description: "Close a lead as won. Needs the value and proof, such as a signed contract or payment reference.", risk: "medium", props: { ...L, value: n, evidence: s, closedAt: s }, required: ["leadId", "value", "evidence"], run: leadCloseWon },
  { name: "lead_mark_lost", description: "Close a lead as lost, with the reason.", risk: "medium", props: { ...L, reason: s, text: s }, required: need, run: leadMarkLost },
  { name: "lead_win_back", description: "Prepare a message to an old or lost lead. Never for people who opted out.", risk: "medium", card: true, props: L, required: need, run: leadWinBack },
  { name: "lead_outreach", description: "Prepare one message for many leads who agreed to marketing. {first} becomes the first name. One approval card per person.", risk: "high", props: { leadIds: { type: "array", items: s }, stage: s, message: s, subject: s }, required: ["message"], run: leadOutreach },
  { name: "lead_reengage", description: "Prepare a check-in for a group of quiet leads who agreed to marketing.", risk: "high", props: { text: s }, run: reengage },
  { name: "lead_next_actions", description: "The user's open leads, most urgent first, with the reasons.", risk: "low", run: leadNextActions },
  { name: "lead_route_unassigned", description: "Assign all open leads nobody has yet.", risk: "low", run: routeUnassigned },
  { name: "lead_late_replies", description: "Leads past the first-reply target; tells the people responsible once.", risk: "low", run: slaEscalate },
  { name: "lead_qualify_batch", description: "Score all new leads.", risk: "low", run: qualifyBatch },
  { name: "lead_high_value", description: "Flag important leads by budget or score and tell the owner.", risk: "low", props: { threshold: n }, run: highValue },
  { name: "deal_stale_scan", description: "Deals with no news for a number of days.", risk: "low", props: { days: n }, run: dealStaleScan },
  { name: "lead_digest", description: "Today's lead summary as a notification.", risk: "low", run: leadDigest },
  { name: "report_ai_vs_human", description: "What Helm did and what people did, reply speed, results and weekly trends.", risk: "low", props: { days: n }, run: (u, i) => leadAnalytics(u, daysIn.parse({ days: 30, ...i }).days) },
  { name: "report_lead_sources", description: "Leads, wins and income by source.", risk: "low", props: { days: n }, run: reportSources },
  { name: "exception_request", description: "Ask the lead's owner for a discount or another exception.", risk: "low", props: { ...L, text: s }, required: ["leadId", "text"], run: exceptionRequest },
  { name: "lead_duplicates_scan", description: "Find leads that look the same. Merges nothing.", risk: "low", run: duplicatesScan },
];

export type SbPlaybook = { code: string; name: string; description: string; steps: unknown[] };
export const step = (sid: string, title: string, tool: string, input: Record<string, unknown> = {}) => ({ id: sid, kind: "api", title, inputs: { tool, input } });
const P = "{{input.prompt}}", R = "{{steps.resolve.output.output.leadId}}", REST = "{{steps.resolve.output.output.rest}}", C = "{{steps.capture.output.output.lead.id}}", find = step("resolve", "Find the lead", "lead_resolve", { text: P });
const forLead = (code: string, name: string, description: string, tool: string, title: string, input: Record<string, unknown> = {}): SbPlaybook => ({ code, name: `${code} ${name}`, description, steps: [find, step("run", title, tool, { leadId: R, ...input })] });
const forAll = (code: string, name: string, description: string, tool: string, title: string, input: Record<string, unknown> = {}): SbPlaybook => ({ code, name: `${code} ${name}`, description, steps: [step("run", title, tool, input)] });
export const LEAD_PLAYBOOKS: SbPlaybook[] = [
  { code: "L1", name: "L1 New lead", description: "Save the lead, score it, match your services, assign it, and prepare the first reply for your approval.", steps: [step("capture", "Save the lead", "lead_capture", { text: P }), step("qualify", "Score it", "lead_qualify", { leadId: C }), step("match", "Match your services", "lead_match_services", { leadId: C }), step("assign", "Assign it", "lead_assign", { leadId: C }), step("reply", "First reply (needs your approval)", "lead_draft_message", { leadId: C }), step("follow", "Plan follow-ups", "lead_followup_start", { leadId: C })] },
  forLead("L2", "What is missing", "What you still need to know about a lead.", "lead_missing_questions", "List what is missing"),
  forLead("L3", "Ask for details", "Prepare a message asking for what is missing.", "lead_ask_missing", "Prepare the questions (needs your approval)"),
  forLead("L4", "Match services", "Match a lead with your services.", "lead_match_services", "Match your services"),
  forLead("L5", "Book a meeting", "Book the first free slot and prepare the confirmation.", "lead_book_next_meeting", "Book and confirm (needs your approval)"),
  forLead("L6", "After the meeting", "Record how it went and prepare the follow-up.", "lead_post_meeting", "Record and follow up (needs your approval)", { text: REST }),
  forAll("L7", "Due follow-ups", "Prepare every follow-up that is due.", "lead_followups_run", "Prepare due follow-ups"),
  forLead("L8", "Proposal follow-up", "Prepare a follow-up on an open proposal.", "lead_proposal_nudge", "Prepare the follow-up (needs your approval)"),
  forLead("L9", "Start follow-ups", "Plan follow-ups on days 1, 3, 7, 14, 30, 60 and 90.", "lead_followup_start", "Plan follow-ups"),
  forLead("L10", "Win back", "Prepare a message to an old or lost lead.", "lead_win_back", "Prepare the message (needs your approval)"),
  forAll("L11", "My next actions", "Your leads, most urgent first.", "lead_next_actions", "Rank my leads"),
  forAll("L12", "Quiet deals", "Deals with no news for 14 days.", "deal_stale_scan", "Find quiet deals", { days: 14 }),
  forAll("L13", "Meeting preparation", "Notes and reminder drafts for the next 24 hours.", "meeting_prep", "Prepare meetings", { hours: 24 }),
  forLead("L14", "Close as lost", "Close a lead with the reason.", "lead_mark_lost", "Close with the reason", { text: REST }),
  forAll("L15", "Assign new leads", "Assign the leads nobody has yet.", "lead_route_unassigned", "Assign leads"),
  forAll("L16", "Late first replies", "Leads still waiting for a first answer.", "lead_late_replies", "Find late replies"),
  forAll("L17", "Score new leads", "Score every new lead.", "lead_qualify_batch", "Score leads"),
  forAll("L18", "Important leads", "Flag the leads worth a personal call.", "lead_high_value", "Find important leads"),
  forAll("L19", "Missed meetings", "Prepare a new-time message for no-shows.", "meeting_no_show_recover", "Prepare messages"),
  forAll("L20", "Check in with quiet leads", "Prepare a check-in for people who agreed to marketing.", "lead_reengage", "Prepare check-ins", { text: P }),
  forAll("L21", "Daily lead summary", "Today's lead summary as a notification.", "lead_digest", "Build the summary"),
  forAll("L22", "Helm and people report", "What Helm did and what people did.", "report_ai_vs_human", "Build the report", { days: 30 }),
  forAll("L23", "Lead source report", "Where your leads and income come from.", "report_lead_sources", "Build the report", { days: 90 }),
  forLead("L24", "Ask for an exception", "Ask the owner for a discount or other exception.", "exception_request", "Ask the owner", { text: REST }),
  forAll("L25", "Find duplicates", "Find leads that look the same.", "lead_duplicates_scan", "Find duplicates"),
];
