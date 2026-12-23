// Helm Personal Companion for older adults (Docs/older-adult/companion_step.md). Data lives in re_records (oa_* kinds);
// WF-01..WF-10 are playbooks on the normal runner: open -> draft -> ok (asks when something leaves Helm) -> send -> finish.
import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, calendarEventsCache, notifications, reRecords, users, workflowRuns } from "../db/schema.js";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errors.js";
import { DAYS, addDays, localParts, nextOccurrence, parseWhen, resolveWhen, sayAt, sayDays, sayTime, zonedToUtc } from "./companion-time.js";
import { GENERIC_GUIDE, GUIDES, reportPlace, scamCheck } from "./companion-know.js";
import { newId } from "./ids.js";
import { sendSystemEmail } from "./mail.js";
import { ensureLeadPlaybooks, runApproved, sendSms, sendWhatsapp, twilioConfigured } from "./re-lead-tools.js";
import { facts, sendEmail } from "./re-ops.js";

export type Rec = typeof reRecords.$inferSelect;
export type Link = { label: string; href: string };
export type Channel = "sms" | "whatsapp" | "email";
type Out = { id: string; to: string; name: string; channel: Channel; address: string; subject: string; body: string; status?: string; result?: string; href: string; token?: string };
const bad = (code: string, message: string, status = 400) => new AppError({ code, message, status, retryable: false });
const has = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const joinAnd = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a[0] ?? "");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------- records ----------
export const PROFILE_DEFAULTS = {
  name: "", language: "English", speech: "normal" as "slow" | "normal", readAloud: false, textSize: "normal" as "normal" | "large" | "xlarge", likes: [] as string[], city: "",
  timezone: "UTC", emergencyNumber: "112", emergencyPreauth: false, eveningSummary: false, onboardedAt: null as string | null, shopping: [] as string[], shareLocation: false, familyUpdateTime: "", difficulties: {} as Record<string, number>,
};
export type Profile = typeof PROFILE_DEFAULTS;
const profileId = (userId: string) => `oa_profile_${createHash("sha256").update(userId).digest("hex").slice(0, 24)}`; // one per user, even when two first loads race
export async function findProfile(userId: string): Promise<Profile | null> {
  const [r] = await getDb().select().from(reRecords).where(eq(reRecords.id, profileId(userId))).limit(1);
  return r ? { ...PROFILE_DEFAULTS, ...(r.data as any) } : null;
}
export async function ensureProfile(userId: string, timezone?: string): Promise<Profile> {
  const found = await findProfile(userId); if (found) return found;
  await getDb().insert(reRecords).values({ id: profileId(userId), userId, kind: "oa_profile", title: "My information", data: { timezone: timezone || "UTC" } }).onConflictDoNothing();
  return (await findProfile(userId))!;
}
export async function saveProfile(userId: string, patch: Partial<Profile>) {
  await ensureProfile(userId);
  await getDb().update(reRecords).set({ data: sql`${reRecords.data} || ${JSON.stringify(patch)}::jsonb`, updatedAt: new Date() } as any).where(eq(reRecords.id, profileId(userId)));
  return (await findProfile(userId))!;
}
export async function getRec(userId: string, id: string, kind: string) {
  const [r] = await getDb().select().from(reRecords).where(and(eq(reRecords.id, id), eq(reRecords.userId, userId), eq(reRecords.kind, kind))).limit(1);
  if (!r) throw bad("not_found", "I could not find that.", 404);
  return r;
}
export const listRecs = (userId: string, kind: string, limit = 500) => getDb().select().from(reRecords).where(and(eq(reRecords.userId, userId), eq(reRecords.kind, kind))).orderBy(asc(reRecords.createdAt)).limit(limit);
export async function addRec(userId: string, kind: string, title: string, data: Record<string, any>, extra: Partial<Rec> = {}) {
  const [r] = await getDb().insert(reRecords).values({ id: newId("oa"), userId, kind, title: title.slice(0, 300), data, ...extra } as any).returning();
  return r;
}
export async function patchRec(r: Rec, patch: { title?: string; status?: string; dueAt?: Date | null; data?: Record<string, any> }) {
  const [u] = await getDb().update(reRecords).set({ ...patch, data: { ...(r.data as any), ...(patch.data ?? {}) }, updatedAt: new Date() } as any).where(eq(reRecords.id, r.id)).returning();
  return u;
}
export async function log(userId: string, title: string, detail = "", status = "succeeded", meta: Record<string, unknown> = {}) {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: title.slice(0, 300), detail: detail.slice(0, 2000), status, taskId: null, actionId: null, metadata: { kind: "companion", ...meta } } as any);
}
export async function notify(userId: string, title: string, body: string, meta: Record<string, unknown>) {
  await getDb().insert(notifications).values({ id: newId("ntf"), userId, title: title.slice(0, 300), body, read: false, taskId: null, actionId: null, metadata: meta } as any);
}
async function displayName(userId: string, p: Profile) {
  if (p.name) return p.name;
  const [u] = await getDb().select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  return u?.name || "your friend";
}

// ---------- people ----------
const EMAIL = /[^\s@,;:<>()]+@[^\s@,;:<>()]+\.[a-z]{2,}/i, PHONE = /\+?\d[\d ()-]{5,18}\d/;
const digits = (v: string) => v.replace(/[^\d+]/g, "");
export type Person = { id: string; name: string; relation: string; phone: string; email: string; channel: Channel | ""; type: "person" | "service"; updates: boolean; emergency: boolean; lastContactAt: string | null };
export const personOf = (r: Rec): Person => ({ relation: "", phone: "", email: "", channel: "", type: "person", updates: false, emergency: false, lastContactAt: null, ...(r.data as any), id: r.id, name: r.title });
export const people = async (userId: string) => (await listRecs(userId, "oa_person")).map(personOf);
// Longest name or relation named in the text wins, so "granddaughter" never matches "daughter".
function findPerson(list: Person[], text: string) {
  const hits = list.flatMap((p) => [p.name, p.name.split(/\s+/)[0], p.relation].filter((n) => n && n.length > 1).map((n) => ({ p, n, at: text.search(new RegExp(`(?<![\\w-])${esc(n)}(?![\\w-])`, "i")) }))).filter((h) => h.at >= 0);
  return hits.sort((a, b) => a.at - b.at || b.n.length - a.n.length)[0];
}
const channelOf = (p: Person): Channel | null => (p.channel === "email" && p.email ? "email" : p.channel && p.channel !== "email" && p.phone ? p.channel : p.phone ? "sms" : p.email ? "email" : null);
// Opens the phone's own app with the text ready, so the person can always send it themselves.
const deviceLink = (channel: Channel, address: string, subject: string, body: string) =>
  channel === "sms" ? `sms:${digits(address)}?&body=${encodeURIComponent(body)}` : channel === "whatsapp" ? `https://wa.me/${address.replace(/\D/g, "")}?text=${encodeURIComponent(body)}` : `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
const callLink = (label: string, phone: string): Link => ({ label, href: `tel:${digits(phone)}` });
export function message(p: Person, subject: string, body: string): Out | null {
  const channel = channelOf(p); if (!channel) return null;
  const address = channel === "email" ? p.email : p.phone;
  return { id: createHash("sha256").update(`${p.id}\n${body}`).digest("hex").slice(0, 12), to: p.id, name: p.name, channel, address, subject, body, href: deviceLink(channel, address, subject, body) };
}

// ---------- the day ----------
export type DayItem = { id: string; title: string; time: string; at: string; category: string; state: "done" | "skipped" | "due" | "later" | "unanswered"; source: "reminder" | "calendar"; location?: string };
export async function dayPlan(userId: string, date?: string, now = new Date()): Promise<{ date: string; items: DayItem[]; clashes: string[] }> {
  const { timezone: tz } = (await findProfile(userId)) ?? PROFILE_DEFAULTS;
  const today = localParts(now, tz).date, day = date ?? today, dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  const from = zonedToUtc(day, "00:00", tz), to = zonedToUtc(addDays(day, 1), "00:00", tz);
  const items: DayItem[] = [];
  for (const r of await listRecs(userId, "oa_reminder")) {
    const d = r.data as any; const answer = (d.log ?? []).filter((l: any) => l.date === day).at(-1)?.outcome;
    const snoozedToday = r.status === "active" && r.dueAt && r.dueAt < to && (r.dueAt >= from || day === today);
    if (!answer && !snoozedToday && !(r.status === "active" && d.days?.length && d.days.includes(dow) && day > today)) continue;
    const at = snoozedToday && !answer ? r.dueAt! : zonedToUtc(day, d.time, tz);
    items.push({ id: r.id, title: r.title, time: localParts(at, tz).time, at: at.toISOString(), category: d.category || "other", state: answer ?? (at <= now ? "due" : "later"), source: "reminder" });
  }
  const events = await getDb().select().from(calendarEventsCache).where(and(eq(calendarEventsCache.userId, userId), gte(calendarEventsCache.startAt, from), lt(calendarEventsCache.startAt, to))).limit(50);
  for (const e of events) items.push({ id: e.id, title: e.title || "Appointment", time: e.allDay ? "00:00" : localParts(e.startAt!, tz).time, at: e.startAt!.toISOString(), category: "appointment", state: (e.endAt ?? e.startAt!) < now ? "done" : "later", source: "calendar", location: e.location });
  items.sort((a, b) => a.at.localeCompare(b.at));
  const open = items.filter((i) => ["due", "later"].includes(i.state));
  const clashes = open.slice(1).flatMap((b, i) => (Date.parse(b.at) - Date.parse(open[i].at) < 30 * 60_000 && [open[i], b].some((x) => ["appointment", "visit"].includes(x.category)) ? [`${open[i].title} and ${b.title} are close together`] : []));
  return { date: day, items, clashes };
}
const sayDay = (label: string, d: Awaited<ReturnType<typeof dayPlan>>) => {
  const left = d.items.filter((i) => ["due", "later"].includes(i.state)), done = d.items.filter((i) => i.state === "done").length;
  return `${left.length ? `${label} you have ${left.length === 1 ? "one thing" : `${left.length} things`}: ${joinAnd(left.map((i) => `${i.title} at ${sayTime(i.time)}`))}.` : `You have nothing ${done ? "else " : ""}planned ${label.toLowerCase()}.`}${done ? ` ${done === 1 ? "One thing is" : `${done} things are`} already done.` : ""}${d.clashes.length ? ` Please note: ${d.clashes.join("; ")}.` : ""}`;
};

const CATEGORY: [string, RegExp][] = [["medicine", /\b(medicine|medication|tablets?|pills?|insulin|eye ?drops|vitamins?)\b/i], ["call", /\b(call|ring|phone)\b/i], ["appointment", /\b(appointment|doctor|dentist|clinic|hospital|optician|hairdresser|meeting)\b/i],
  ["visit", /\b(visit|visiting|lunch with|tea with|coffee with|meet)\b/i], ["exercise", /\b(walk|exercise|stretch|swim|yoga|fresh air)\b/i], ["meal", /\b(breakfast|lunch|dinner|supper|eat|drink|water\b(?! (the|my)? ?plants))\b/i], ["home", /\b(plants?|bins?|laundry|clean|bills?|rent|feed)\b/i]];
export const categoryOf = (t: string) => CATEGORY.find(([, re]) => re.test(t))?.[0] ?? "other";
export async function addReminders(userId: string, title: string, when: { time: string; days: number[]; at: Date }[], category?: string) {
  const recs = [];
  for (const w of when) recs.push(await addRec(userId, "oa_reminder", title, { time: w.time, days: w.days, category: category || categoryOf(title), log: [], notified: false }, { status: "active", dueAt: w.at }));
  const { timezone: tz } = (await findProfile(userId)) ?? PROFILE_DEFAULTS;
  const say = when[0].days.length ? `${sayDays(when[0].days)} at ${joinAnd(when.map((w) => sayTime(w.time)))}` : joinAnd(when.map((w) => sayAt(w.at, tz)));
  await log(userId, `Reminder added: ${title}`, say, "succeeded", { recordId: recs[0].id });
  return { recs, say };
}
export async function answerReminder(userId: string, id: string, outcome: "done" | "skipped" | "later", minutes = 30, now = new Date()) {
  const r = await getRec(userId, id, "oa_reminder"), d = r.data as any; const { timezone: tz } = (await findProfile(userId)) ?? PROFILE_DEFAULTS;
  if (r.status !== "active") throw bad("already_answered", "That reminder is already finished.", 409);
  if (outcome === "later") { const u = await patchRec(r, { dueAt: new Date(now.getTime() + minutes * 60_000), data: { notified: false } }); await log(userId, `Moved to later: ${r.title}`, sayAt(u.dueAt!, tz, now), "info", { recordId: id }); return u; }
  // Done early: the next one is after today's time, not again today.
  const today = localParts(now, tz).date, slot = zonedToUtc(today, d.time, tz), next = d.days.length ? nextOccurrence(d.time, d.days, tz, slot > now ? slot : now) : null;
  const u = await patchRec(r, { status: next ? "active" : outcome, dueAt: next, data: { notified: false, log: [...(d.log ?? []), { date: today, at: now.toISOString(), outcome }].slice(-120) } });
  await log(userId, `${outcome === "done" ? "Done" : "Skipped"}: ${r.title}`, next ? `Next: ${sayAt(next, tz, now)}` : "", outcome === "done" ? "succeeded" : "info", { recordId: id });
  return u;
}

// ---------- worker: due reminders and the evening summary ----------
export async function runCompanionReminders(now = new Date()) {
  const db = getDb();
  // Claimed in one statement, so two workers never remind twice.
  const due = await db.update(reRecords).set({ data: sql`${reRecords.data} || '{"notified":true}'::jsonb` } as any).where(and(eq(reRecords.kind, "oa_reminder"), eq(reRecords.status, "active"), sql`${reRecords.dueAt} <= ${now.toISOString()}::timestamptz`, sql`coalesce(${reRecords.data}->>'notified','false') = 'false'`)).returning();
  for (const r of due) {
    const { timezone: tz } = (await findProfile(r.userId)) ?? PROFILE_DEFAULTS;
    await notify(r.userId, `Time for: ${r.title}`, `This is your ${sayTime(localParts(r.dueAt!, tz).time)} reminder. Open Helm to say it is done, or to be reminded later.`, { kind: "oa_reminder", recordId: r.id });
    await log(r.userId, `Reminded you: ${r.title}`, sayAt(r.dueAt!, tz, now), "info", { recordId: r.id });
  }
  // No answer before the next time comes round: write it down and move on. A missed reminder is never treated as an emergency.
  const waiting = await db.select().from(reRecords).where(and(eq(reRecords.kind, "oa_reminder"), eq(reRecords.status, "active"), lt(reRecords.dueAt, now), sql`${reRecords.data}->>'notified' = 'true'`, sql`jsonb_array_length(coalesce(${reRecords.data}->'days','[]'::jsonb)) > 0`)).limit(500);
  for (const r of waiting) {
    const d = r.data as any; const { timezone: tz } = (await findProfile(r.userId)) ?? PROFILE_DEFAULTS;
    const next = nextOccurrence(d.time, d.days, tz, r.dueAt!); if (!next || next > now) continue;
    const upcoming = nextOccurrence(d.time, d.days, tz, now);
    await patchRec(r, { dueAt: upcoming, data: { notified: false, log: [...(d.log ?? []), { date: localParts(r.dueAt!, tz).date, at: now.toISOString(), outcome: "unanswered" }].slice(-120) } });
    await log(r.userId, `No answer: ${r.title}`, "Written down only. Nobody was contacted.", "info", { recordId: r.id });
  }
  const evening = await db.select().from(reRecords).where(and(eq(reRecords.kind, "oa_profile"), sql`${reRecords.data}->>'eveningSummary' = 'true'`)).limit(1000);
  for (const p of evening) {
    const local = localParts(now, (p.data as any).timezone || "UTC"); if (local.time < "20:00") continue;
    const [mine] = await db.update(reRecords).set({ data: sql`${reRecords.data} || ${JSON.stringify({ lastSummary: local.date })}::jsonb` } as any).where(and(eq(reRecords.id, p.id), sql`coalesce(${reRecords.data}->>'lastSummary','') <> ${local.date}`)).returning({ id: reRecords.id });
    if (!mine) continue;
    const [d, t] = [await dayPlan(p.userId, undefined, now), await dayPlan(p.userId, addDays(local.date, 1), now)];
    await notify(p.userId, "Your day in a few words", `${sayDay("Today", d)} ${sayDay("Tomorrow", t)}`, { kind: "oa_summary" });
  }
  return { reminded: due.length };
}

// ---------- understanding a request ----------
const SERVICE = /\b(plumber|electrician|cleaner|carpenter|gardener|handyman|locksmith|painter|decorator|window cleaner|chimney sweep|roofer|mechanic)\b/i;
const items = (t: string) => t.replace(/^.*?\b(?:add|buy|order|need|get|for|list|grocer(?:y|ies))\b:?/i, "").replace(/\b(?:to|on|from) (?:my |the )?(?:shopping |grocery )?list\b.*$/i, "").replace(/\b(?:from|at) the (?:shop|store|supermarket)\b|\bplease\b|\bfor me\b/gi, "")
  .split(/,|\band\b|\n|;/i).map((s) => s.replace(/^\s*(?:some|a few|also|my|the|groceries|shopping|to buy|buy)\b/i, "").replace(/[.!?]+$/, "").trim()).filter((s) => s.length > 1 && s.length < 80 && !/^(groceries|shopping|food|things|list|it|them|some)$/i.test(s)).slice(0, 40);
export type Ctx = { userId: string; profile: Profile; people: Person[]; name: string; now: Date };
export const context = async (userId: string): Promise<Ctx> => { const profile = await ensureProfile(userId); return { userId, profile, people: await people(userId), name: await displayName(userId, profile), now: new Date() }; };
type Fields = Record<string, any>;
const strip = (t: string) => t.replace(/^\s*(?:\/?workflow|run|execute)\s+wf-?\d{1,2}\b\s*[:\-]?\s*/i, "").trim();

function understand(c: Ctx, code: string, raw: string): Fields {
  const text = strip(raw), f: Fields = {};
  if (code === "WF-01") {
    const k = facts(text); const list = (v?: string) => (v ? v.split(/,|\band\b|;/i).map((s) => s.trim()).filter(Boolean) : undefined);
    Object.assign(f, { name: k.name || text.match(/\b(?:call me|my name is|i am called)\s+([\p{L}' -]{2,40}?)(?=[,.;]|$| and )/iu)?.[1], language: k.language, likes: list(k.likes || k.interests || k.hobbies || text.match(/\bi (?:like|love|enjoy)\s+([^.;]+)/i)?.[1]), city: k.city || k.town, speech: /\bslow/i.test(k.speech || text) ? "slow" : undefined });
  }
  if (["WF-04", "WF-09", "WF-07", "WF-06"].includes(code)) { const hit = findPerson(c.people.filter((p) => code !== "WF-06" || p.type === "person"), text); if (hit) { f.personId = hit.p.id; f.said = hit.n; } }
  if (code === "WF-04") {
    f.kind = /\b(?:share|send)\b.*\b(?:my day|daily update|today'?s update|how my day)\b/i.test(text) ? "update" : "message";
    const who = f.said ? esc(f.said) : "[\\p{L}'-]+(?:\\s[\\p{Lu}][\\p{L}'-]+)?"; // unknown people: the word after the verb
    const lead = "(?:please |can you |could you |will you )?(?:send |write )?(?:an? )?(?:quick )?";
    const verb = text.match(new RegExp(`^${lead}(?:text|sms|whatsapp|email|e-mail|message|tell|let|ask|note)(?: message)?\\s+(?:to\\s+)?(?:my\\s+)?(${who})\\b\\s*(?:know\\b)?\\s*(?:that\\b|saying\\b|to say\\b|:|,)?\\s*([\\s\\S]*)$`, "iu"));
    if (verb) { if (!f.personId) f.personName = verb[1]; if (f.kind === "message" && verb[2].trim()) f.message = `${/\bask\s/i.test(verb[0].slice(0, 25)) && /^to\b/i.test(verb[2]) ? "Please " + verb[2].replace(/^to\s+/i, "") : verb[2].trim()}`; }
    if (/\bwhats ?app\b/i.test(text)) f.channel = "whatsapp"; else if (/\be-?mail\b/i.test(text)) f.channel = "email"; else if (/\b(?:text|sms)\b/i.test(text)) f.channel = "sms";
  }
  if (code === "WF-06") {
    const s = text.match(SERVICE)?.[1]; const w = parseWhen(text, c.profile.timezone, c.now);
    if (s) { f.service = s.toLowerCase(); const why = text.match(/\b(?:to|because|for)\s+(?!(?:book|find|call|get)\b)([^.]{4,200})/i)?.[1]; if (why) f.need = parseWhen(why, c.profile.timezone, c.now).rest || why; if (w.times.length || w.date || w.at) f.when = resolveWhen(w, c.profile.timezone, c.now)[0]?.at ? sayAt(resolveWhen(w, c.profile.timezone, c.now)[0].at, c.profile.timezone, c.now) : w.date; }
    else { const list = items(text.replace(f.said ? new RegExp(`\\b(?:ask|tell)\\s+(?:my )?${esc(f.said)}\\b`, "i") : /$^/, "")); f.items = [...new Set([...list, ...c.profile.shopping])]; }
  }
  if (code === "WF-07") {
    const w = parseWhen(text, c.profile.timezone, c.now), at = resolveWhen(w, c.profile.timezone, c.now)[0]?.at; if (at) f.at = at.toISOString();
    const clean = w.rest.replace(/[,.]?\s*\band (?:tell|let|text)\b[\s\S]*$/i, "");
    const from = clean.match(/\bfrom\s+(.+?)(?=\s+to\s|$)/i)?.[1]; if (from) f.pickup = from;
    const dest = clean.replace(/\bfrom\s+.+?(?=\s+to\s|$)/i, " ").match(/\bto (?!(?:get|go|book|take|arrange|be)\b)(.{2,120})$/i)?.[1] ?? clean.match(/\b(?:get|go|going|travel|taken?|ride|taxi|cab) to (.{2,120})$/i)?.[1]; if (dest) f.destination = dest.trim();
    if (/\bwheel ?chair|walker|walking frame|accessible\b/i.test(text)) f.access = "wheelchair or walking aid";
  }
  if (code === "WF-08") f.problem = text;
  if (code === "WF-09") { const t = text.replace(/^.*?\b(?:scam|safe|real|genuine|suspicious|fraud|check(?: this)?)\b\s*(?:message|email|text|call)?\s*[?:.\-]*\s*/i, "").replace(/^["“]|["”]$/g, "").trim(); f.content = t.length >= 12 ? t : /\b(?:asked|asking|called|says?|said|wants?|sent|won)\b/i.test(text) ? text : undefined; }
  if (["WF-03", "WF-05", "WF-10", "WF-02"].includes(code)) f.request = text;
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)));
}
// The one thing still needed, as a spoken question.
function missing(c: Ctx, code: string, f: Fields): { field: string; question: string } | null {
  if (code === "WF-04") {
    const p = c.people.find((x) => x.id === f.personId);
    if (!p) return f.personName ? { field: "contact", question: `I don't have ${f.personName} in your people yet. What is their phone number or email address?` } : { field: "person", question: "Who is the message for?" };
    if (!channelOf(p)) return { field: "contact", question: `I don't have a phone number or email address for ${p.name}. What is it?` };
    if (f.kind === "update" && !p.updates) return { field: "", question: `${p.name} is not allowed to get daily updates. You can switch that on in Family & friends.` };
    if (f.kind !== "update" && !has(f.message)) return { field: "message", question: `What would you like to say to ${p.name}?` };
  }
  if (code === "WF-06" && !f.service && !f.items?.length) return { field: "items", question: "What would you like to buy?" };
  if (code === "WF-06" && f.service && !has(f.need)) return { field: "need", question: `What do you need the ${f.service} for?` };
  if (code === "WF-07" && !has(f.destination)) return { field: "destination", question: "Where would you like to go?" };
  if (code === "WF-07" && !f.at) return { field: "when", question: `What day and time would you like to leave for ${f.destination}?` };
  if (code === "WF-08" && String(f.problem ?? "").length < 6) return { field: "problem", question: "What would you like help with? For example: Wi-Fi, a video call, or making the text bigger." };
  if (code === "WF-09" && !has(f.content)) return { field: "content", question: "Please read me the message, or paste it here. Do not click anything in it." };
  if (code === "WF-01" && !Object.keys(f).length && !c.profile.name) return { field: "name", question: "Hello, I'm Helm. What would you like me to call you?" };
  return null;
}
// Puts the answer to our question into the case. Returns false when the answer does not fit.
async function fillAnswer(c: Ctx, f: Fields, field: string, answer: string): Promise<boolean> {
  const a = answer.trim();
  if (field === "person") { const hit = findPerson(c.people, a); if (hit) f.personId = hit.p.id; else f.personName = a.replace(/^(?:to|my|for)\s+/i, "").slice(0, 60); return true; }
  if (field === "contact") {
    const email = a.match(EMAIL)?.[0] ?? "", phone = email ? "" : a.match(PHONE)?.[0] ?? ""; if (!email && !phone) return false;
    const known = c.people.find((p) => p.id === f.personId);
    if (known) await patchRec(await getRec(c.userId, known.id, "oa_person"), { data: email ? { email } : { phone: digits(phone) } });
    else f.personId = (await addRec(c.userId, "oa_person", String(f.personName).replace(/^\p{Ll}/u, (x) => x.toUpperCase()), { relation: "", phone: digits(phone), email, channel: "", type: "person" })).id;
    c.people = await people(c.userId); return true;
  }
  if (field === "items") { const l = items(`buy ${a}`); if (!l.length) return false; f.items = l; return true; }
  if (field === "when") { const at = resolveWhen(parseWhen(a, c.profile.timezone, c.now), c.profile.timezone, c.now)[0]?.at; if (!at) return false; f.at = at.toISOString(); return true; }
  f[field] = field === "name" ? a.replace(/^(?:please )?(?:call me|my name is|i am|i'm|it's)\s+/i, "").replace(/[.!]$/, "").slice(0, 60) : a.slice(0, 4000); return true;
}

// ---------- workflow step tools ----------
const runOf = (key: string | null) => key?.match(/^wfr:([^:]+):/)?.[1] ?? null;
const openSchema = z.object({ workflow: z.string().regex(/^WF-\d{2}$/), text: z.string().max(8000).optional().default(""), caseId: z.string().max(64).optional() }).strict();
async function wfOpen(userId: string, input: unknown, key: string | null) {
  const b = openSchema.parse(input), c = await context(userId);
  let r = b.caseId ? await getRec(userId, b.caseId, "oa_case") : null;
  const fields = r ? (r.data as any).fields : understand(c, b.workflow, b.text);
  const need = missing(c, b.workflow, fields); if (need) throw bad("more_needed", need.question);
  const name = WORKFLOWS.find((w) => w.code === b.workflow)?.name ?? b.workflow;
  r = r ? await patchRec(r, { status: "working", data: { asking: null, runId: runOf(key) } }) : await addRec(userId, "oa_case", name, { workflow: b.workflow, text: strip(b.text).slice(0, 2000), fields, outbox: [], runId: runOf(key) }, { status: "working" });
  return { caseId: r.id, understood: Object.keys(fields).filter((k) => k !== "said") };
}

/** The daily update: counts only, because titles can be private. */
export async function updateFor(c: Ctx, p: Person) {
  const d = await dayPlan(c.userId), done = d.items.filter((i) => i.state === "done").length, left = d.items.filter((i) => ["due", "later"].includes(i.state)).length;
  return message(p, `An update from ${c.name}`, `Hello ${p.name},\n\nToday ${c.name} ${d.items.length ? `has finished ${done} of ${d.items.length} planned things${left ? `, with ${left} still to come` : ""}` : "had nothing planned"}.\n\nSent by Helm, ${c.name}'s AI assistant, with ${c.name}'s permission.`);
}
export const helpLink = (token: string) => `${env.APP_WEB_URL.replace(/\/$/, "")}/?help#${token}`; // after #, so it never reaches a server log
const caseInput = z.object({ caseId: z.string().min(1).max(64) }).strict();
type Draft = { say: string; outbox?: (Out | null)[]; links?: Link[]; ask?: string; data?: Record<string, any> };
const DRAFTS: Record<string, (c: Ctx, f: Fields, r: Rec) => Promise<Draft>> = {
  "WF-01": async (c, f) => ({ say: "Here is what I would like to remember.", ask: `May I remember this about you? ${joinAnd([f.name && `your name is ${f.name}`, f.language && `you speak ${f.language}`, f.likes && `you like ${joinAnd(f.likes)}`, f.city && `you live in ${f.city}`, f.speech === "slow" && "I should speak slowly"].filter(Boolean) as string[]) || "nothing new"}.` }),
  "WF-02": async (c, f) => { const w = classify(f.request, c); if (!w) return { say: "I did not find a task in that. You can ask me in your own words." }; const res = await startCompanion(c.userId, w, f.request, `route:${createHash("sha256").update(f.request + c.now.toISOString().slice(0, 16)).digest("hex").slice(0, 16)}`); return { say: "question" in res ? res.question : `I started: ${WORKFLOWS.find((x) => x.code === w)!.name}.` }; },
  "WF-03": async (c, f) => {
    const old = c.people.filter((p) => p.type === "person" && p.phone).sort((a, b) => String(a.lastContactAt ?? "").localeCompare(String(b.lastContactAt ?? "")))[0]; const like = c.profile.likes[0];
    const q = `${like ? `${like} group` : "social clubs and activities for older adults"} near ${c.profile.city || "me"}`;
    return { say: `I'm glad to keep you company. ${like ? `Would you like to tell me about ${like}?` : "What have you enjoyed lately?"}${old ? ` You could also call ${old.name}.` : ""} I can look for something nice to do near you too.`, links: [...(old ? [callLink(`Call ${old.name}`, old.phone)] : []), { label: "Find activities near me", href: `https://www.google.com/search?q=${encodeURIComponent(q)}` }] };
  },
  "WF-04": async (c, f) => {
    let p = c.people.find((x) => x.id === f.personId)!; if (f.channel && (f.channel === "email" ? p.email : p.phone)) p = { ...p, channel: f.channel };
    if (f.kind === "update") {
      if (!p.updates) throw bad("not_allowed", "Daily updates are not allowed for this person."); // switched off since the request
      return { say: `I wrote a short update for ${p.name}.`, outbox: [await updateFor(c, p)] };
    }
    return { say: `I wrote this message to ${p.name}.`, outbox: [message(p, `A message from ${c.name}`, `Hello ${p.name},\n\n${c.name} asked me to pass this on:\n"${f.message}"\n\nSent by Helm, ${c.name}'s AI assistant.`)] };
  },
  "WF-05": async (c) => { const today = localParts(c.now, c.profile.timezone).date; return { say: `${sayDay("Today", await dayPlan(c.userId))} ${sayDay("Tomorrow", await dayPlan(c.userId, addDays(today, 1)))}` }; },
  "WF-06": async (c, f) => {
    const what = f.service ? `${f.service}: ${f.need}${f.when ? `, ${f.when}` : ""}` : joinAnd(f.items);
    const to = c.people.find((p) => p.id === f.personId) ?? c.people.find((p) => p.type === "service" && channelOf(p) && (f.service ? new RegExp(`\\b${esc(f.service)}\\b`, "i") : /\b(grocer\w*|shop|supermarket|store)\b/i).test(`${p.relation} ${p.name}`));
    if (!f.service) await saveProfile(c.userId, { shopping: f.items });
    const search: Link = { label: f.service ? `Look for a ${f.service}` : "Look for a shop that delivers", href: `https://www.google.com/search?q=${encodeURIComponent(`${f.service || "grocery delivery"} near ${c.profile.city || "me"}`)}` };
    if (!to || !channelOf(to)) return { say: `${f.service ? `You need a ${f.service} for: ${f.need}.` : `Your shopping list is saved: ${what}.`} I have no ${f.service || "shop"} in your people, so nothing was ordered and nobody was contacted. You can add one in Family & friends, or look for one now.`, links: [search] };
    return { say: `I wrote a request to ${to.name}.`, outbox: [message(to, f.service ? `Request for a ${f.service}` : "Shopping request", `Hello ${to.name},\n\n${c.name} ${f.service ? `needs help with: ${f.need}${f.when ? ` (${f.when})` : ""}. Please reply with a price and a time that suits you.` : `would like: ${what}. Please reply with the total and the delivery time.`} Please do not go ahead before ${c.name} has agreed the price.\n\nSent by Helm, ${c.name}'s AI assistant.`)], data: { followUp: `Check if ${to.name} replied` } };
  },
  "WF-07": async (c, f) => {
    const when = sayAt(new Date(f.at), c.profile.timezone, c.now), taxi = c.people.find((p) => p.type === "service" && channelOf(p) && /\b(taxi|cab|driver|transport)\b/i.test(`${p.relation} ${p.name}`)), share = c.people.find((p) => p.id === f.personId && p.type === "person");
    const trip = `${f.destination}, ${when}${f.pickup ? `, from ${f.pickup}` : ""}${f.access ? ` (needs ${f.access})` : ""}`;
    return { say: `${taxi ? `I wrote a taxi request to ${taxi.name}` : "I have no taxi service in your people, so no taxi is booked"}: ${trip}.${share ? ` I also wrote a note for ${share.name}.` : ""}`,
      outbox: [taxi ? message(taxi, "Taxi request", `Hello ${taxi.name},\n\n${c.name} would like a ride to ${trip}. Please reply with the price and confirm the pickup.\n\nSent by Helm, ${c.name}'s AI assistant.`) : null, share ? message(share, `${c.name}'s trip`, `Hello ${share.name},\n\n${c.name} wants you to know about this trip: ${trip}.${taxi ? "" : " A ride is not booked yet."}\n\nSent by Helm, ${c.name}'s AI assistant.`) : null],
      links: [...(taxi?.phone ? [callLink(`Call ${taxi.name}`, taxi.phone)] : [{ label: "Look for a taxi", href: `https://www.google.com/search?q=${encodeURIComponent(`taxi near ${c.profile.city || "me"}`)}` }]), { label: "Show the way", href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.destination)}` }], data: { getReady: true } };
  },
  "WF-08": async (c, f) => { const g = GUIDES.find((x) => x.match.test(f.problem)) ?? GENERIC_GUIDE; const times = (c.profile.difficulties[g.topic] ?? 0) + 1; await saveProfile(c.userId, { difficulties: { ...c.profile.difficulties, [g.topic]: times } });
    return { say: `${g.title}. We'll go one step at a time.\n\nStep 1 of ${g.steps.length}: ${g.steps[0]}\n\nSay "next" when you have done it, "repeat" to hear it again, or "it didn't work".`, data: { guide: { title: g.title, steps: g.steps, at: 0 } } }; },
  "WF-09": async (c, f) => {
    const s = scamCheck(f.content), p = c.people.find((x) => x.id === f.personId) ?? c.people.find((x) => x.type === "person" && x.emergency && channelOf(x));
    const place = s.risk === "low" ? null : reportPlace(c.profile.timezone);
    if (place) await addRec(c.userId, "oa_note", "Suspicious message", { text: `Suspicious message, ${sayAt(c.now, c.profile.timezone, c.now)}\n\n"${f.content.slice(0, 1500)}"\n\nWarning signs: ${s.signs.join(" ")}\nWhere to report: ${place.name}, ${place.how}` });
    return { say: place ? `${s.say}\n\nYou can report it to ${place.name}: ${place.how}. I saved what it said in My notes, so you have it ready.` : s.say, links: place ? [{ label: `Report to ${place.name}`, href: place.href }] : [], data: { risk: s.risk, signs: s.signs }, ...(s.risk !== "low" && p ? { outbox: [message(p, `${c.name} got a suspicious message`, `Hello ${p.name},\n\n${c.name} received something that looks suspicious and would like your advice before doing anything:\n"${f.content.slice(0, 600)}"\n\nPlease contact ${c.name} directly. Do not open any link in it.\n\nSent by Helm, ${c.name}'s AI assistant.`)] } : {}) };
  },
  "WF-10": async (c, f) => {
    const who = c.people.filter((p) => p.type === "person" && p.emergency), time = sayTime(localParts(c.now, c.profile.timezone).time);
    return { say: `If you are in danger, call ${c.profile.emergencyNumber} now.${who.length ? ` ${c.profile.emergencyPreauth ? "I am alerting" : "I can alert"} ${joinAnd(who.map((p) => p.name))}.` : " You have no emergency contacts saved, so I cannot alert anyone."}`,
      links: [callLink(`Call ${c.profile.emergencyNumber}`, c.profile.emergencyNumber), ...who.filter((p) => p.phone).map((p) => callLink(`Call ${p.name}`, p.phone))],
      ask: who.length && !c.profile.emergencyPreauth ? `Shall I alert ${joinAnd(who.map((p) => p.name))}? If nobody answers, I will alert them again after 5 and 10 minutes.` : undefined,
      outbox: who.map((p) => { const token = randomBytes(24).toString("base64url"), m = message(p, `URGENT: ${c.name} needs help`, `URGENT. This is Helm, ${c.name}'s AI assistant. At ${time} ${c.name} asked for urgent help${f.request ? `: "${f.request.slice(0, 200)}"` : ""}. Please call ${c.name} now. If you cannot reach them, call the emergency services.\n\nTell us you are helping: ${helpLink(token)}`); return m && { ...m, token }; }) };
  },
};
async function wfDraft(userId: string, input: unknown) {
  const { caseId } = caseInput.parse(input), r = await getRec(userId, caseId, "oa_case"), d = r.data as any;
  const out = await DRAFTS[d.workflow](await context(userId), d.fields, r); const outbox = (out.outbox ?? []).filter(Boolean) as Out[];
  await patchRec(r, { data: { outbox, say: out.say, links: out.links ?? [], ask: out.ask ?? null, ...(out.data ?? {}) } });
  return { caseId, say: out.say, links: out.links ?? [], ask: out.ask, messages: outbox.map((o) => ({ to: o.name, channel: o.channel, body: o.body })) };
}
/** Runner hook: does the "ok" step have to stop and wait for a yes? */
export async function companionNeedsOk(userId: string, runId: string) {
  const [r] = await getDb().select().from(reRecords).where(and(eq(reRecords.userId, userId), eq(reRecords.kind, "oa_case"), sql`${reRecords.data}->>'runId' = ${runId}`)).limit(1);
  if (!r) return true;
  const d = r.data as any; return Boolean(d.ask) || ((d.outbox ?? []).length > 0 && !(await emergencyAllowed(userId, d.workflow)));
}
// The only send without a click: the person asked for urgent help and had switched this on beforehand.
const emergencyAllowed = async (userId: string, workflow: string) => workflow === "WF-10" && (await findProfile(userId))?.emergencyPreauth === true;

export async function deliver(userId: string, o: Out, key: string): Promise<{ status: string; result?: string }> {
  if (o.channel === "email") { let r: { status: string; result?: any } = await sendEmail(userId, o.address, o.subject, o.body, key); if (r.status === "not_configured") r = await sendSystemEmail(o.address, o.subject, o.body, key); return { status: r.status, result: r.result ?? undefined }; }
  if (o.channel === "sms" ? !twilioConfigured() : !(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID)) return { status: "not_configured" };
  const r = o.channel === "sms" ? await sendSms(digits(o.address), o.body) : await sendWhatsapp(o.address.replace(/\D/g, ""), o.body);
  return { status: r.status === "succeeded" ? "sent" : r.status, result: r.result };
}
async function wfSend(userId: string, input: unknown, key: string | null) {
  const { caseId } = caseInput.parse(input); let r = await getRec(userId, caseId, "oa_case"); const d = r.data as any; const outbox: Out[] = d.outbox ?? [];
  if (!outbox.length) return { sent: 0, note: "Nothing to send." };
  if (!(await runApproved(userId, key)) && !(await emergencyAllowed(userId, d.workflow))) throw bad("approval_required", "Nothing was sent. This needs your yes first.");
  for (const o of outbox) {
    if (o.status === "sending") o.status = "outcome_unknown"; // stopped half-way: it may have gone out, so it is never repeated
    if (o.status) continue;
    o.status = "sending"; r = await patchRec(r, { data: { outbox } });
    try { Object.assign(o, await deliver(userId, o, `${key}:${o.id}`)); } catch (e: any) { o.status = "outcome_unknown"; o.result = String(e?.message || e).slice(0, 300); }
    r = await patchRec(r, { data: { outbox } });
    if (o.status === "sent") await patchRec(await getRec(userId, o.to, "oa_person"), { data: { lastContactAt: new Date().toISOString() } }).catch(() => null);
    await log(userId, o.status === "sent" ? `Message sent to ${o.name}` : `Message to ${o.name}: ${o.status.replace(/_/g, " ")}`, o.result || (o.status === "not_configured" ? "No messaging service is connected. Nothing was sent." : ""), o.status === "sent" ? "succeeded" : "info", { caseId });
  }
  return { sent: outbox.filter((o) => o.status === "sent").length, results: outbox.map((o) => ({ to: o.name, channel: o.channel, status: o.status, result: o.result })) };
}
async function wfFinish(userId: string, input: unknown, key: string | null) {
  const { caseId } = caseInput.parse(input), r = await getRec(userId, caseId, "oa_case"), d = r.data as any, f = d.fields as Fields; const c = await context(userId);
  const outbox: Out[] = d.outbox ?? []; let say: string = d.say ?? ""; const links: Link[] = [...(d.links ?? [])];
  if (d.workflow === "WF-01") {
    if (!(await runApproved(userId, key))) throw bad("approval_required", "Nothing was saved. This needs your yes first.");
    const { name, language, likes, city, speech } = f; const p = await saveProfile(userId, JSON.parse(JSON.stringify({ name, language, likes, city, speech, onboardedAt: c.now.toISOString() })));
    say = `Thank you${p.name ? `, ${p.name}` : ""}. I will remember that. You can say: "Remind me to call my daughter at 5", "What is my plan today?" or "Is this message a scam?"`;
  }
  if (outbox.length) {
    const sent = outbox.filter((o) => o.status === "sent"), not = outbox.filter((o) => o.status === "not_configured"), odd = outbox.filter((o) => !["sent", "not_configured"].includes(String(o.status)));
    const parts = [sent.length && `I sent your message to ${joinAnd(sent.map((o) => o.name))}.`, not.length && `I could not send it to ${joinAnd(not.map((o) => o.name))}, because no messaging service is connected to Helm yet. Nothing was sent. You can send it yourself with the button below.`, odd.length && `I am not sure it reached ${joinAnd(odd.map((o) => o.name))}. Please check with them. I will not send it twice.`].filter(Boolean);
    say = `${["WF-09", "WF-10"].includes(d.workflow) ? `${d.say}\n\n` : ""}${parts.join(" ")}`;
    links.push(...[...not, ...odd].map((o) => ({ label: `Send to ${o.name} myself`, href: o.href })));
    if (d.workflow === "WF-10" && not.length + odd.length) await notify(userId, "Please call your emergency contact yourself", `I could not confirm that ${joinAnd([...not, ...odd].map((o) => o.name))} got the alert.`, { kind: "oa_emergency", caseId });
    if (sent.length && d.followUp) { const at = zonedToUtc(addDays(localParts(c.now, c.profile.timezone).date, 1), "10:00", c.profile.timezone); await addReminders(userId, d.followUp, [{ time: "10:00", days: [], at }], "other"); say += " I'll remind you tomorrow to check for a reply."; }
  }
  // Only when an alert may have arrived: someone without a messaging service was already told to call themselves.
  const alert = d.workflow === "WF-10" && !d.alert && outbox.some((o) => ["sent", "outcome_unknown"].includes(String(o.status))) ? { state: "open", at: c.now.toISOString(), round: 1 } : null;
  if (alert) say += " If nobody answers, I will alert them again in 5 minutes.";
  if (d.getReady) { const leave = new Date(f.at), at = new Date(Math.max(leave.getTime() - 30 * 60_000, c.now.getTime() + 60_000)); if (leave > c.now) { await addReminders(userId, `Get ready to go to ${f.destination}`, [{ time: localParts(at, c.profile.timezone).time, days: [], at }], "visit"); say = `${outbox.length ? say : d.say} I will remind you to get ready.`; } }
  await patchRec(r, { status: d.guide ? "guiding" : "done", ...(alert ? { dueAt: new Date(c.now.getTime() + 5 * 60_000) } : {}), data: { say, links, ...(alert ? { alert } : {}) } });
  await log(userId, WORKFLOWS.find((w) => w.code === d.workflow)!.name, say.slice(0, 500), "succeeded", { caseId, workflow: d.workflow });
  return { say, links };
}

const wf = (code: string, name: string, description: string, titles: [string, string, string, string, string]) => ({
  code, name, description, rev: 1,
  steps: (["open", "draft", "ok", "send", "finish"] as const).map((id, i) => ({ id, kind: "api", title: titles[i], inputs: { tool: `companion_${id}`, input: id === "open" ? { workflow: code, text: "{{input.prompt}}", caseId: "{{input.caseId}}" } : { caseId: "{{steps.open.output.output.caseId}}" } } })),
});
export const WORKFLOWS = [
  wf("WF-01", "Getting to know you", "Your name, language and interests, saved only after you say yes.", ["Listen to what you tell me", "Show what I would remember", "Ask if I may remember it", "Nothing to send", "Save it and explain how to start"]),
  wf("WF-02", "Everyday help", "Say what you need. Helm picks the right help and starts it.", ["Listen to your request", "Choose the right help", "Check if a yes is needed", "Nothing to send", "Tell you what I started"]),
  wf("WF-03", "Company and connection", "A friendly chat, a call to someone you miss, or something to do nearby.", ["Listen to how you are", "Think of people and activities you enjoy", "Check if a yes is needed", "Nothing to send", "Share the ideas"]),
  wf("WF-04", "Messages to family and friends", "Helm writes the message, you check it, then it goes.", ["Find the person and the message", "Write the message", "Ask you before sending", "Send the message", "Tell you what happened"]),
  wf("WF-05", "My day", "Your plan for today and tomorrow, with anything that clashes.", ["Look up your day", "Read today and tomorrow", "Check if a yes is needed", "Nothing to send", "Tell you the plan"]),
  wf("WF-06", "Shopping and help at home", "A shopping list, or a request to a plumber, cleaner or shop you know.", ["Understand what you need", "Write the list or request", "Ask you before contacting anyone", "Send the request", "Tell you what happened"]),
  wf("WF-07", "Getting out and about", "Plan a trip, ask your taxi service, and let family know if you wish.", ["Find the place and time", "Plan the trip", "Ask you before contacting anyone", "Send the requests", "Remind you to get ready"]),
  wf("WF-08", "Help with my phone and computer", "One simple step at a time, at your pace.", ["Listen to the problem", "Find the right guide", "Check if a yes is needed", "Nothing to send", "Start with step one"]),
  wf("WF-09", "Is this a scam?", "Checks a message or call for warning signs, and can ask someone you trust.", ["Read the message", "Look for warning signs", "Ask before showing it to someone you trust", "Send it to them", "Explain what to do"]),
  wf("WF-10", "Urgent help", "Shows the emergency number and alerts the contacts you chose.", ["Hear that you need help", "Show who to call", "Ask before alerting your contacts", "Alert your contacts", "Tell you who was reached"]),
];

// ---------- choosing the workflow ----------
const URGENT = /^\s*(?:emergency|sos|help me|help)\s*[!.]*\s*$|\b(?:this is|it'?s|it is|i have) an emergency\b|\bi(?:'ve| have)? (?:just )?(?:fallen|fell|had a fall)\b(?! (?:asleep|in love|for|behind|out))|\bi can(?:'?t|not) (?:breathe|get up)\b|\bchest pains?\b|\bcall (?:an |the )?(?:ambulance|police|fire brigade)\b|\bi need (?:urgent |emergency )(?:help|medical)|\bi need help (?:right )?now\b|\balert my (?:family|emergency contacts?)\b|\bhaving a (?:stroke|heart attack)\b/i;
const CRISIS = /\b(?:kill myself|end my life|want to die|wish i (?:was|were) dead|don'?t want to (?:live|be here) any ?more|suicid\w*|hurt myself|harm myself)\b/i;
export function classify(text: string, c: Pick<Ctx, "people">): string | null {
  const t = text.trim();
  if (URGENT.test(t)) return "WF-10";
  if (/\bscam|\bsuspicious\b|\bfraud|\bphishing\b|\bis (?:this|it|that) (?:message|call|email|text|link|letter|offer)?\s*(?:real|safe|genuine|true)\b|\b(?:asked|asking|asks|wants?) (?:me )?(?:for )?my (?:pin|password|bank|card|otp|code)\b|\b(?:otp|one[- ]time (?:code|password))\b|\bwon (?:a |the )?(?:prize|lottery)\b/i.test(t)) return "WF-09";
  if (/\b(?:share|send)\b.*\b(?:my day|daily update|today'?s update)\b.*\b(?:with|to)\b/i.test(t)) return "WF-04";
  if (/^(?:please |can you |could you |will you )*(?:send|write) (?:an? )?(?:quick )?(?:message|text|email|e-mail|note|whatsapp)\b/i.test(t) || /^(?:please |can you |could you |will you )*(?:text|message|email|e-mail|whatsapp) (?!me\b|this\b|is\b|app\b|apps\b|on\b|not\b|won'?t\b)\w/i.test(t) && !/\?$/.test(t)) return "WF-04";
  const told = t.match(/^(?:please |can you |could you |will you )*(?:tell|let|ask) (?:my )?([\p{L}'-]+)/iu);
  if (told && !/^(?:me|us|you|a|the|helm|him|her|them|it|if|about)$/i.test(told[1]) && (findPerson(c.people as Person[], t) || /^\p{Lu}/u.test(told[1]))) return /\b(?:buy|get|bring) (?:me )?(?:some |my )?(?:groceries|shopping)\b/i.test(t) ? "WF-06" : "WF-04";
  if (/\b(?:taxi|cab|uber|a ride|a lift|transport)\b/i.test(t) && !/\bhow (?:do|can) i use\b/i.test(t) || /^(?:i (?:want|need|would like) to|please|can you|help me)?\s*(?:get|go|take me) to (?!sleep|bed|know)/i.test(t) && parseWhen(t, "UTC").times.length) return "WF-07";
  if (SERVICE.test(t) && /\b(?:need|find|book|call|get|arrange|want|looking for|ask)\b/i.test(t) || /\b(?:grocer(?:y|ies)|shopping list)\b/i.test(t) && /\b(?:order|buy|need|get|send|do)\b/i.test(t) || /^(?:please |can you |i need to |i want to |i'd like to )*(?:order|buy) (?!a (?:house|flat|car)|tickets)/i.test(t)) return "WF-06";
  if (/\b(?:phone|wi-?fi|internet|whats ?app|zoom|video call|apps?|password|tablet|ipad|computer|laptop|printer|tv|remote|photos?|picture|volume|sound|text size|letters|bluetooth|update|battery|charge|screen|email)\b/i.test(t) && /\b(?:how (?:do|can|to)|help me|teach|show me|can'?t|cannot|won'?t|not working|doesn'?t|isn'?t|stuck|too (?:small|quiet|loud)|frozen|bigger|forgot)\b/i.test(t)) return "WF-08";
  if (/\b(?:lonely|bored|feeling (?:sad|low|down|alone)|keep me company|someone to talk to|talk (?:to|with) me|chat with me)\b/i.test(t) || /\b(?:activities|events|classes|clubs|something (?:nice |fun )?to do)\b.*\b(?:near|nearby|local|around)\b/i.test(t)) return "WF-03";
  if (/^(?:what(?:'s| is| do i have)|tell me|read|show|plan|how is|how's)\b.*\b(?:my day|(?:my |the )?(?:plan|schedule|calendar)|planned|on today|today|tomorrow)\b/i.test(t) && !/\b(?:weather|news|date|time is it|day is it)\b/i.test(t) || /^(?:my day|today'?s plan|my plan)\b/i.test(t)) return "WF-05";
  if (/^(?:set (?:me )?up|get started|let'?s get started|get to know me)\b|\b(?:[Mm]y name is|[Cc]all me)\s+\p{Lu}/u.test(t)) return "WF-01";
  return null;
}

/** Starts a workflow, or returns the one question that still has to be answered. */
export async function startCompanion(userId: string, code: string, text: string, key: string, threadId?: string): Promise<{ question: string } | { code: string; caseId: string; runId: string }> {
  const c = await context(userId), fields = understand(c, code, text), need = missing(c, code, fields), name = WORKFLOWS.find((w) => w.code === code)!.name;
  await stopAsking(userId, threadId);
  if (need && !need.field) return { question: need.question }; // a refusal, nothing to answer
  const r = await addRec(userId, "oa_case", name, { workflow: code, text: strip(text).slice(0, 2000), fields, outbox: [], asking: need?.field ?? null, threadId: threadId ?? null }, { status: need ? "asking" : "working" });
  return need ? { question: need.question } : { code, caseId: r.id, runId: await startRun(userId, code, r, key) };
}
async function startRun(userId: string, code: string, r: Rec, key: string) {
  const [{ startWorkflowRun }, { playbooks, playbookVersions }] = await Promise.all([import("./workflow-runs.js"), import("../db/schema.js")]);
  await ensureLeadPlaybooks(userId, WORKFLOWS);
  const [pb] = await getDb().select({ id: playbooks.id }).from(playbooks).where(and(eq(playbooks.userId, userId), sql`${playbooks.metadata}->>'leadCatalogCode' = ${code}`)).orderBy(asc(playbooks.createdAt)).limit(1);
  // Harness 2 may leave an improved draft behind; only a published version may act for someone.
  const [ver] = await getDb().select({ version: playbookVersions.version }).from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.status, "published"))).orderBy(desc(playbookVersions.version)).limit(1);
  const { run } = await startWorkflowRun({ userId, playbookId: pb.id, version: ver?.version, input: { source: "companion", prompt: (r.data as any).text, caseId: r.id }, idempotencyKey: `oa:${r.id}:${key}`.slice(0, 180), trigger: "chat" });
  return String(run.id);
}
const inThread = (threadId?: string) => sql`coalesce(${reRecords.data}->>'threadId','') = ${threadId ?? ""}`;
async function stopAsking(userId: string, threadId?: string) { await getDb().update(reRecords).set({ status: "cancelled", updatedAt: new Date() } as any).where(and(eq(reRecords.userId, userId), eq(reRecords.kind, "oa_case"), inArray(reRecords.status, ["asking", "guiding"]), inThread(threadId))); }

// ---------- chat ----------
export type CompanionReply = { text: string; links?: Link[]; run?: { id: string; title: string; answered?: boolean } };
/** Answers what the companion can do itself. null = let the model talk. Only for people who use the companion (they have a profile). */
export async function companionChat(userId: string, threadId: string, prompt: string, key: string): Promise<CompanionReply | null> {
  if (!(await findProfile(userId))) return null;
  const c = await context(userId), tz = c.profile.timezone, t = prompt.trim();
  const begin = async (code: string, text: string): Promise<CompanionReply> => { const s = await startCompanion(userId, code, text, key, threadId); if ("question" in s) return { text: s.question }; return { text: "", run: { id: s.runId, title: WORKFLOWS.find((w) => w.code === code)!.name }, ...(code === "WF-10" ? { links: [callLink(`Call ${c.profile.emergencyNumber}`, c.profile.emergencyNumber)] } : {}) }; };

  if (CRISIS.test(t)) {
    const near = c.people.filter((p) => p.type === "person" && p.phone).sort((a, b) => Number(b.emergency) - Number(a.emergency)).slice(0, 2); // never logged or shared
    return { text: `I'm really sorry you feel this way. You matter, and you don't have to be alone with this. Please talk to someone right now${near.length ? `: ${joinAnd(near.map((p) => p.name))} would want to know` : ""}. If you might hurt yourself, call ${c.profile.emergencyNumber} now. I'm here, and you can keep talking to me.`, links: [callLink(`Call ${c.profile.emergencyNumber}`, c.profile.emergencyNumber), ...near.map((p) => callLink(`Call ${p.name}`, p.phone))] };
  }
  const explicit = t.match(/^(?:\/?workflow|run|execute)\s+wf-?(\d{1,2})\b\s*[:\-]?\s*([\s\S]*)$/i);
  if (explicit) { const code = `WF-${explicit[1].padStart(2, "0")}`; return WORKFLOWS.some((w) => w.code === code) ? begin(code, explicit[2]) : { text: "I don't have that one. My helpers are WF-01 to WF-10." }; }
  if (/^(?:(?:i'?m|i am) (?:ok(?:ay)?|fine|all right|alright|safe)(?: now)?|false alarm|it was a mistake)\s*[.!]*$/i.test(t)) {
    const { alertOk, currentAlert } = await import("./companion-alerts.js"), now = await currentAlert(userId);
    if (now) { const { told } = await alertOk(userId, now.id); return { text: `I'm glad you are all right.${told.length ? ` I told ${joinAnd(told)}.` : " I have stopped the alerts."}` }; }
  }
  if (URGENT.test(t)) return begin("WF-10", t);

  // "Yes" or "no" to something that is waiting in this chat.
  const answer = /^(?:yes|yes please|yes,? send(?: it)?|send it|ok(?:ay)?,? send it|go ahead|please do)\s*[.!]*$/i.test(t) ? "approve" : /^(?:no|no thanks?|no thank you|don'?t(?: send(?: it)?)?|do not send(?: it)?|cancel|stop)\s*[.!]*$/i.test(t) ? "deny" : null;
  if (answer) {
    const cases = await getDb().select({ runId: sql<string>`${reRecords.data}->>'runId'`, title: reRecords.title, stepStates: workflowRuns.stepStates }).from(reRecords).innerJoin(workflowRuns, eq(workflowRuns.id, sql`${reRecords.data}->>'runId'`))
      .where(and(eq(reRecords.userId, userId), eq(reRecords.kind, "oa_case"), inThread(threadId), eq(workflowRuns.status, "waiting_approval"), gte(reRecords.updatedAt, new Date(Date.now() - 30 * 60_000))));
    if (cases.length > 1) return { text: "More than one thing is waiting for your answer. Please press the button on the one you mean." };
    const actionId = (cases[0]?.stepStates as any[])?.find((s) => s.status === "waiting_approval")?.actionId;
    if (actionId) { await (await import("../routes/actions.js")).decideFromChat(userId, actionId, answer); return answer === "deny" ? { text: "All right. Nothing was sent." } : { text: "", run: { id: cases[0].runId, title: cases[0].title, answered: true } }; }
  }

  // An open question or a running step-by-step guide in this chat.
  const [open] = await getDb().select().from(reRecords).where(and(eq(reRecords.userId, userId), eq(reRecords.kind, "oa_case"), inArray(reRecords.status, ["asking", "guiding"]), inThread(threadId), gte(reRecords.updatedAt, new Date(Date.now() - 30 * 60_000)))).orderBy(desc(reRecords.updatedAt)).limit(1);
  if (open) {
    const d = open.data as any;
    if (/^(?:cancel|stop|never ?mind|forget it|no thanks?|no)\s*[.!]*$/i.test(t)) { await patchRec(open, { status: "cancelled" }); return { text: "That's fine. I've stopped, and nothing was sent." }; }
    if (open.status === "guiding") {
      const g = d.guide, step = (at: number) => `Step ${at + 1} of ${g.steps.length}: ${g.steps[at]}`;
      if (/\b(?:repeat|again|say that|pardon|what was that)\b/i.test(t)) { await patchRec(open, {}); return { text: step(g.at) }; }
      if (/\b(?:didn'?t work|not working|stuck|can'?t (?:find|see|do)|doesn'?t work)\b/i.test(t) && t.length < 80) { const who = c.people.find((p) => p.type === "person" && p.phone); await patchRec(open, {}); return { text: `That's all right, it isn't your fault. Let's try it once more.\n\n${step(g.at)}\n\nIf it still doesn't work, tell me what you see on the screen${who ? `, or call ${who.name} for a hand` : ""}.`, links: who ? [callLink(`Call ${who.name}`, who.phone)] : undefined }; }
      if (/^(?:next|done|ok(?:ay)?|yes|ready|did it|i did(?: it)?|finished|go on|continue|worked|it worked)\b/i.test(t) && t.length < 60) {
        if (g.at + 1 >= g.steps.length) { await patchRec(open, { status: "done" }); await log(userId, `Finished: ${g.title}`, "", "succeeded", { caseId: open.id }); return { text: "Well done, that was the last step. Did it work? You can ask me to go through it again any time." }; }
        await patchRec(open, { data: { guide: { ...g, at: g.at + 1 } } }); return { text: step(g.at + 1) };
      }
    }
    if (open.status === "asking" && (["message", "content"].includes(d.asking) || !classify(t, c) && !/^remind me\b/i.test(t))) {
      if (d.workflow === "reminder") {
        const w = parseWhen(t, tz, c.now), when = w.unsupported ? [] : resolveWhen({ ...w, days: w.days.length ? w.days : d.fields.days ?? [], date: w.date ?? d.fields.date ?? null }, tz, c.now);
        if (!when.length) return { text: "I didn't catch a time that is still to come. Please say it like: tomorrow at 9 in the morning." };
        const r = await addReminders(userId, d.fields.title, when); await patchRec(open, { status: "done" }); return { text: `All right. I'll remind you: ${d.fields.title}, ${r.say}.` };
      }
      const f = { ...d.fields }; if (!(await fillAnswer(c, f, d.asking, t))) return { text: `I didn't quite get that. ${missing(c, d.workflow, d.fields)?.question ?? ""}`.trim() };
      const need = missing(c, d.workflow, f); const r = await patchRec(open, { status: need ? "asking" : "working", data: { fields: f, asking: need?.field ?? null } });
      return need ? { text: need.question } : { text: "", run: { id: await startRun(userId, d.workflow, r, key), title: open.title } };
    }
  }

  // Small things that stay inside Helm: done at once, no yes needed.
  const rem = t.match(/^(?:please |can you |could you |will you )*(?:remind me|set (?:me )?a reminder|add a reminder|don'?t let me forget)\b\s*(?:to|for|about|that)?\s*([\s\S]*)$/i);
  if (rem) {
    const w = parseWhen(rem[1], tz, c.now), title = w.rest.replace(/^(?:to|that|about)\s+/i, "").replace(/^\p{Ll}/u, (x) => x.toUpperCase()).slice(0, 200);
    if (!title) return { text: 'What should I remind you about? You can say: "Remind me to call Maya at 5".' };
    const when = w.unsupported ? [] : resolveWhen(w, tz, c.now);
    if (when.length) { const r = await addReminders(userId, title, when); return { text: `All right. I'll remind you: ${title}, ${r.say}.` }; }
    await stopAsking(userId, threadId); await addRec(userId, "oa_case", title, { workflow: "reminder", asking: "when", threadId, fields: { title, days: w.unsupported ? [] : w.days, date: w.unsupported ? null : w.date } }, { status: "asking" });
    return { text: w.unsupported ? `I can remind you every day or on days of the week, but not in that pattern yet. Which days and what time for: ${title}?` : `What time should I remind you: ${title}?` };
  }
  const did = t.match(/^i(?:'ve| have)?(?: just)? (?:taken|took|done|did|finished|had|called|watered)\b\s*(.*)$/i);
  if (did) {
    const due = (await dayPlan(userId)).items.filter((i) => i.source === "reminder" && ["due", "later"].includes(i.state)), words = did[0].toLowerCase().match(/\p{L}{4,}/gu)?.filter((w) => !["have", "just", "taken", "took", "done", "finished", "called"].includes(w)).map((w) => w.replace(/s$/, "")) ?? [];
    const hits = due.filter((i) => words.some((w) => i.title.toLowerCase().includes(w))), hit = hits.find((i) => i.state === "due") ?? hits[0];
    if (hit) { await answerReminder(userId, hit.id, "done"); return { text: `Well done. I've marked "${hit.title}" as done.` }; }
  }
  const note = t.match(/^(?:please )?(?:note|make a note|write (?:this )?down|remember)\s*(?:that|this|:)?\s*:?\s+([\s\S]{3,})$/i);
  if (note && !/\?$/.test(t)) { await addRec(userId, "oa_note", note[1], { text: note[1].slice(0, 4000) }); await log(userId, "Note saved", note[1].slice(0, 200)); return { text: `I've written that down: ${note[1]}` }; }
  if (/^(?:what'?s|what is|read|show)\b.*\b(?:shopping|grocery) list\b/i.test(t)) return { text: c.profile.shopping.length ? `Your shopping list: ${joinAnd(c.profile.shopping)}.` : "Your shopping list is empty." };
  if (/\b(?:clear|empty) (?:my |the )?(?:shopping|grocery) list\b/i.test(t)) { await saveProfile(userId, { shopping: [] }); return { text: "Your shopping list is empty now." }; }
  if (/\b(?:add|put)\b.*\b(?:shopping|grocery) list\b/i.test(t)) { const add = items(t); if (add.length) { const shopping = [...new Set([...c.profile.shopping, ...add])]; await saveProfile(userId, { shopping }); return { text: `Added ${joinAnd(add)}. Your list has ${shopping.length} ${shopping.length === 1 ? "thing" : "things"} now.` }; } }
  const call = t.match(/^(?:please |can you |could you |i want to |i'd like to |help me )*(?:video ?call|call|ring|phone|telephone)\s+(?:my )?(.+)$/i);
  if (call && !classify(t, c)) {
    const hit = findPerson(c.people, call[1]);
    if (hit?.p.phone) { await log(userId, `Call offered: ${hit.p.name}`, "You make the call from your phone.", "info"); return { text: `Press the button to call ${hit.p.name}. The call is made from your own phone.`, links: [callLink(`Call ${hit.p.name}`, hit.p.phone), ...(/video/i.test(t) ? [{ label: `Video call on WhatsApp`, href: `https://wa.me/${hit.p.phone.replace(/\D/g, "")}` }] : [])] }; }
    return { text: `I don't have a phone number for ${hit?.p.name ?? call[1].replace(/[.!?]+$/, "")}. You can add it in Family & friends.` };
  }
  const code = classify(t, c); if (!code) return null;
  if (code === "WF-03" && !/\b(?:activities|events|classes|clubs|to do)\b/i.test(t) && (await import("../config/env.js")).aiConfig.apiKey) return null; // a real chat is better company than a workflow
  return begin(code, t);
}

/** Who the model is talking to, and the rules it must keep. */
export async function companionPersona(userId: string) {
  const p = await findProfile(userId); if (!p) return "";
  const list = (await people(userId)).filter((x) => x.type === "person").slice(0, 20), today = await dayPlan(userId);
  return ["You are a warm, patient companion for an older adult. Use short sentences and everyday words. No technical terms, no lists longer than three, one question at a time.",
    p.name ? `Call them ${p.name}.` : "", p.language && !/^english$/i.test(p.language) ? `Reply in ${p.language}.` : "", p.likes.length ? `They enjoy ${p.likes.join(", ")}.` : "", list.length ? `Their people: ${list.map((x) => `${x.name}${x.relation ? ` (${x.relation})` : ""}`).join(", ")}.` : "",
    `It is ${sayAt(new Date(), p.timezone).replace("today", localParts(new Date(), p.timezone).date)}, ${DAYS[localParts(new Date(), p.timezone).dow]}. ${sayDay("Today", today)}`,
    "For reminders use companion_remind. For messages, shopping, rides, phone help, suspicious messages or urgent help use companion_start with their own words. Those tools ask for a yes before anything is sent.",
    "Never diagnose, never give medicine doses, never say someone is medically safe; suggest their doctor or the emergency number. Never ask for or repeat a PIN, password, one-time code or card number. Encourage real contact with family and friends, and never pretend to be human."].filter(Boolean).join(" ");
}

// ---------- tools (runner steps + a few the model may use) ----------
const str = { type: "string" };
export const COMPANION_TOOLS: { name: string; description: string; risk: "low" | "medium" | "high"; props: Record<string, unknown>; required?: string[]; run: (userId: string, input: any, key: string | null) => Promise<any> }[] = [
  { name: "companion_open", description: "Workflow step: open a companion case from a request.", risk: "low", props: { workflow: str, text: str, caseId: str }, required: ["workflow"], run: wfOpen },
  { name: "companion_draft", description: "Workflow step: prepare the answer or message for a case. Sends nothing.", risk: "low", props: { caseId: str }, required: ["caseId"], run: (u, i) => wfDraft(u, i) },
  { name: "companion_ok", description: "Workflow step: wait for the person's yes when something would leave Helm.", risk: "low", props: { caseId: str }, required: ["caseId"], run: async (u, i, k) => ({ approved: await runApproved(u, k) }) },
  { name: "companion_send", description: "Workflow step: send the messages the person approved in this run. Refuses without that approval.", risk: "high", props: { caseId: str }, required: ["caseId"], run: wfSend },
  { name: "companion_finish", description: "Workflow step: save the result and say it in plain words.", risk: "low", props: { caseId: str }, required: ["caseId"], run: wfFinish },
  { name: "companion_today", description: "The person's plan for today, or for a date (YYYY-MM-DD).", risk: "low", props: { date: str }, run: async (u, i) => dayPlan(u, z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).strict().parse(i ?? {}).date) },
  { name: "companion_remind", description: "Set a reminder. 'when' in plain words, e.g. 'every day at 8am' or 'tomorrow at 5pm'.", risk: "low", props: { title: str, when: str }, required: ["title", "when"], run: async (u, i) => {
    const b = z.object({ title: z.string().trim().min(1).max(200), when: z.string().trim().min(2).max(200) }).strict().parse(i), p = await ensureProfile(u), w = parseWhen(b.when, p.timezone), when = w.unsupported ? [] : resolveWhen(w, p.timezone);
    if (!when.length) throw bad("time_needed", "That time is missing, already past, or a pattern Helm cannot repeat. Ask for a day and a time.");
    return { reminder: b.title, when: (await addReminders(u, b.title, when)).say }; } },
  { name: "companion_start", description: "Start companion help. workflow: WF-04 message, WF-06 shopping/household, WF-07 ride, WF-08 phone/computer help, WF-09 scam check, WF-10 urgent help. 'request' in the person's own words. Returns a question when something is missing. Never sends without a yes.", risk: "medium", props: { workflow: { type: "string", enum: WORKFLOWS.map((w) => w.code) }, request: str }, required: ["workflow", "request"], run: async (u, i, k) => {
    const b = z.object({ workflow: z.enum(WORKFLOWS.map((w) => w.code) as [string, ...string[]]), request: z.string().trim().min(1).max(4000) }).strict().parse(i); return startCompanion(u, b.workflow, b.request, k || newId("oa")); } },
];
