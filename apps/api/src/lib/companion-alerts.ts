// What happens after a companion message left Helm: urgent-help escalation, scheduled family updates, replies. (companion_step.md, OA-2)
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { activityEntries, reRecords } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { addDays, localParts, sayTime } from "./companion-time.js";
import { context, deliver, findProfile, getRec, helpLink, log, message, notify, patchRec, people, personOf, updateFor, type Channel, type Person, type Rec } from "./companion.js";

export const ALERT_EVERY_MS = 5 * 60_000, ALERT_ROUNDS = 3, LINK_MS = 24 * 3_600_000;
const isAlert = and(eq(reRecords.kind, "oa_case"), sql`${reRecords.data}->>'workflow' = 'WF-10'`, sql`${reRecords.data}->'alert' is not null`);
const isOpen = and(isAlert, sql`${reRecords.data}->'alert'->>'state' = 'open'`);
/** Changes the alert only while it is still in `from`, so an answer and a repeat cannot cross. */
async function setAlert(r: Rec, patch: Record<string, unknown>, dueAt: Date | null, from = ["open"]) {
  const [u] = await getDb().update(reRecords).set({ dueAt, updatedAt: new Date(), data: sql`jsonb_set(${reRecords.data}, '{alert}', (${reRecords.data}->'alert') || ${JSON.stringify(patch)}::jsonb)` } as any)
    .where(and(eq(reRecords.id, r.id), sql`${reRecords.data}->'alert'->>'state' in (${sql.join(from.map((s) => sql`${s}`), sql`, `)})`)).returning();
  return u ?? null;
}
const names = (r: Rec) => ((r.data as any).outbox ?? []).map((o: any) => o.name as string);

export async function runCompanionAlerts(now = new Date()) {
  // Moving dueAt is the claim: two workers never send the same round.
  const due = await getDb().update(reRecords).set({ dueAt: new Date(now.getTime() + ALERT_EVERY_MS), data: sql`jsonb_set(${reRecords.data}, '{alert,round}', to_jsonb((${reRecords.data}->'alert'->>'round')::int + 1))` } as any).where(and(isOpen, lte(reRecords.dueAt, now))).returning();
  for (const r of due) {
    const d = r.data as any, c = await context(r.userId), round = d.alert.round as number;
    if (round > ALERT_ROUNDS) {
      if (!(await setAlert(r, { state: "unanswered", closedAt: now.toISOString() }, null))) continue;
      await notify(r.userId, `Nobody has answered. Call ${c.profile.emergencyNumber} now if you need help`, `I alerted ${names(r).join(", ")} ${ALERT_ROUNDS} times and nobody confirmed.`, { kind: "oa_emergency", caseId: r.id });
      await log(r.userId, "Urgent help: nobody answered", "I stopped alerting your contacts and told you.", "attention", { caseId: r.id });
      continue;
    }
    for (const o of d.outbox) {
      const p = c.people.find((x) => x.id === o.to); if (!p?.emergency) continue; // permission taken away since
      const [cur] = await getDb().select({ s: sql<string>`${reRecords.data}->'alert'->>'state'` }).from(reRecords).where(eq(reRecords.id, r.id)); if (cur?.s !== "open") break;
      const other: Channel = o.channel === "email" ? "sms" : p.email ? "email" : o.channel === "sms" ? "whatsapp" : "sms"; // round 2 uses the other way to reach them
      const usable = other === "email" ? p.email : p.phone, m = message({ ...p, channel: round % 2 === 0 && usable ? other : o.channel }, `URGENT: ${c.name} still needs help`, `URGENT, alert ${round} of ${ALERT_ROUNDS}. ${c.name} asked for help at ${sayTime(localParts(new Date(d.alert.at), c.profile.timezone).time)} and nobody has answered yet. Please call ${c.name} now. If you cannot reach them, call the emergency services.\n\nTell us you are helping: ${helpLink(o.token)}`);
      if (!m) continue;
      let out = await deliver(r.userId, m, `alert:${r.id}:${round}:${o.to}`).catch((e: any) => ({ status: "outcome_unknown", result: String(e?.message || e).slice(0, 200) }));
      if (out.status !== "sent" && m.channel !== o.channel) out = await deliver(r.userId, { ...m, channel: o.channel, address: o.address }, `alert:${r.id}:${round}:${o.to}:b`).catch(() => out);
      await log(r.userId, `Alert ${round} to ${o.name}: ${out.status.replace(/_/g, " ")}`, out.result ?? "", out.status === "sent" ? "succeeded" : "info", { caseId: r.id });
    }
  }
  return { rounds: due.length };
}

async function answered(r: Rec, who: string, how: string) {
  const u = await setAlert(r, { state: "answered", by: who, answeredAt: new Date().toISOString() }, null, ["open", "unanswered"]); if (!u) return false;
  await notify(r.userId, `${who} has answered your call for help`, how, { kind: "oa_emergency", caseId: r.id });
  await log(r.userId, `Urgent help: ${who} answered`, how, "succeeded", { caseId: r.id });
  return true;
}

// ---------- the private page a contact opens ----------
async function byToken(token: string) {
  const [r] = await getDb().select().from(reRecords).where(and(isAlert, gte(reRecords.createdAt, new Date(Date.now() - LINK_MS)), sql`${reRecords.data}->'outbox' @> ${JSON.stringify([{ token }])}::jsonb`)).limit(1);
  if (!r) throw new AppError({ code: "link_ended", message: "This link has ended. Please call them directly.", status: 404, retryable: false });
  return { r, contact: (r.data as any).outbox.find((o: any) => o.token === token) };
}
export async function helpView(token: string) {
  const { r, contact } = await byToken(token), c = await context(r.userId), a = (r.data as any).alert;
  return { name: c.name, you: contact.name, at: a.at, time: sayTime(localParts(new Date(a.at), c.profile.timezone).time), state: a.state, by: a.by ?? null, location: c.profile.shareLocation && a.state !== "ok" ? a.location ?? null : null, emergencyNumber: c.profile.emergencyNumber };
}
export async function helpAnswer(token: string) { const { r, contact } = await byToken(token); await answered(r, contact.name, `${contact.name} pressed "I am helping".`); return helpView(token); }

// ---------- the person's own side ----------
export async function currentAlert(userId: string) {
  const [r] = await getDb().select().from(reRecords).where(and(eq(reRecords.userId, userId), isAlert, sql`${reRecords.data}->'alert'->>'state' <> 'ok'`, gte(reRecords.createdAt, new Date(Date.now() - 2 * 3_600_000)))).orderBy(desc(reRecords.createdAt)).limit(1);
  if (!r) return null; const a = (r.data as any).alert;
  return { id: r.id, state: a.state as string, by: a.by ?? null, contacts: names(r), round: Math.min(a.round, ALERT_ROUNDS), nextAt: a.state === "open" ? r.dueAt : null, located: Boolean(a.location) };
}
export async function alertLocation(userId: string, id: string, at: { lat: number; lng: number }) {
  const r = await getRec(userId, id, "oa_case"); if (!(await findProfile(userId))?.shareLocation) throw new AppError({ code: "location_off", message: "Sharing your location is switched off.", status: 403, retryable: false });
  return { ok: Boolean(await setAlert(r, { location: { ...at, at: new Date().toISOString() } }, r.dueAt, ["open", "answered", "unanswered"])) };
}
export async function alertOk(userId: string, id: string) {
  const r = await getRec(userId, id, "oa_case"), u = await setAlert(r, { state: "ok", closedAt: new Date().toISOString() }, null, ["open", "answered", "unanswered"]);
  if (!u) return { ok: true, told: [] as string[] };
  const c = await context(userId), told: string[] = [];
  for (const o of (r.data as any).outbox) {
    const p = c.people.find((x) => x.id === o.to), m = p && message({ ...p, channel: o.channel }, `${c.name} is OK now`, `${c.name} pressed "I'm OK now" in Helm. You do not need to do anything more, but a call is always nice.`);
    if (m && ["sent", "outcome_unknown"].includes(o.status) && (await deliver(userId, m, `alertok:${r.id}:${o.to}`).catch(() => null))?.status === "sent") told.push(o.name);
  }
  await log(userId, "Urgent help ended: you said you are OK", told.length ? `Told ${told.join(", ")}.` : "", "succeeded", { caseId: id });
  return { ok: true, told };
}

// ---------- scheduled family updates ----------
export async function runFamilyUpdates(now = new Date()) {
  const on = await getDb().select().from(reRecords).where(and(eq(reRecords.kind, "oa_profile"), sql`coalesce(${reRecords.data}->>'familyUpdateTime','') <> ''`)).limit(1000); let sent = 0;
  for (const row of on) {
    const d = row.data as any, local = localParts(now, d.timezone || "UTC"); if (local.time < d.familyUpdateTime) continue;
    const [mine] = await getDb().update(reRecords).set({ data: sql`${reRecords.data} || ${JSON.stringify({ lastFamilyUpdate: local.date })}::jsonb` } as any).where(and(eq(reRecords.id, row.id), sql`coalesce(${reRecords.data}->>'lastFamilyUpdate','') <> ${local.date}`)).returning({ id: reRecords.id });
    if (!mine) continue;
    const c = await context(row.userId), failed: string[] = [];
    for (const p of c.people.filter((x) => x.type === "person" && x.updates)) {
      const m = await updateFor(c, p); if (!m) continue;
      const out = await deliver(row.userId, m, `family:${p.id}:${local.date}`).catch(() => ({ status: "outcome_unknown" }));
      if (out.status === "sent") { sent++; await patchRec(await getRec(row.userId, p.id, "oa_person"), { data: { lastContactAt: now.toISOString() } }); } else failed.push(p.name);
      await log(row.userId, `Daily update to ${p.name}: ${out.status.replace(/_/g, " ")}`, m.body, out.status === "sent" ? "succeeded" : "info", { person: p.id });
    }
    if (failed.length) await notify(row.userId, "Your daily update did not go out", `I could not confirm it for ${failed.join(", ")}.`, { kind: "oa_update" });
  }
  return { sent };
}
/** Someone who turns this on at 9 in the evening for 7 o'clock starts tomorrow, not at once. */
export const familyUpdateStart = (time: string, timezone: string, now = new Date()) => { const l = localParts(now, timezone); return l.time >= time ? l.date : addDays(l.date, -1); };

// ---------- replies ----------
const COMING = /^\s*(?:yes|yep|yeah|ok(?:ay)?|sure|coming|on (?:my|the) way|i(?:'m| am) (?:coming|on|here|with|calling|helping)|calling)\b/i;
export async function companionInbound(channel: "sms" | "whatsapp", from: string, text: string, ref: string) {
  const n = from.replace(/\D/g, ""); if (n.length < 6) return null;
  const [r] = await getDb().select().from(reRecords).where(and(eq(reRecords.kind, "oa_person"), sql`regexp_replace(coalesce(${reRecords.data}->>'phone',''), '[^0-9]', '', 'g') = ${n}`, sql`(${reRecords.data}->>'lastContactAt')::timestamptz > now() - interval '30 days'`)).orderBy(sql`${reRecords.data}->>'lastContactAt' desc`).limit(1);
  if (!r) return null; // Helm did not write to this number: nobody's business
  if ((await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, r.userId), sql`${activityEntries.metadata}->>'inboundRef' = ${ref}`)).limit(1))[0]) return { outcome: "duplicate" };
  const p: Person = personOf(r), body = text.trim().slice(0, 1000);
  await log(r.userId, `${p.name} replied`, body, "succeeded", { inboundRef: ref, channel, person: p.id });
  const [open] = p.emergency && COMING.test(body) ? await getDb().select().from(reRecords).where(and(eq(reRecords.userId, r.userId), isOpen, sql`${reRecords.data}->'outbox' @> ${JSON.stringify([{ to: p.id }])}::jsonb`)).orderBy(desc(reRecords.createdAt)).limit(1) : [];
  if (open) { await answered(open, p.name, `${p.name} wrote: "${body.slice(0, 300)}"`); return { outcome: "alert_answered" }; }
  await notify(r.userId, `${p.name} replied`, body, { kind: "oa_reply", person: p.id });
  return { outcome: "told_person" };
}
