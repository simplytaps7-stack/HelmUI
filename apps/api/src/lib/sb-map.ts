import { and, eq, gte, lt, sql } from "drizzle-orm";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { calendarEventsCache, sbServices } from "../db/schema.js";
import { actorFor, assignableUsers, DAY, getLeadSettings, isOpen, listLeads } from "./sb-leads.js";

// The owner's own leads, meetings and services placed by the service areas they set (name + centre point) in the lead settings.
// shortcut: a pin sits near its area centre with a fixed small offset per id; store addresses on leads if exact pins are needed.
function near(id: string, c: { lat: number; lng: number }) {
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const a = ((h % 360) * Math.PI) / 180, r = 0.001 + ((h >>> 9) % 100) / 50_000;
  return { lat: +(c.lat + r * Math.sin(a)).toFixed(5), lng: +(c.lng + r * Math.cos(a)).toFixed(5) };
}
export async function businessMap(ownerId: string, f: { stage?: string; owner?: string; days?: number } = {}) {
  const cfg = await getLeadSettings(ownerId), now = new Date(), days = Math.min(30, Math.max(1, f.days || 1));
  const areaOf = (text: string) => { const t = text.toLowerCase(); return cfg.serviceAreas.filter((a) => t.includes(a.name.toLowerCase())).sort((x, y) => y.name.length - x.name.length)[0] ?? null; };
  const pin = <T extends { id: string }>(x: T, text: string) => { const a = areaOf(text); return { ...x, area: a?.name ?? null, ...(a ? near(x.id, a) : {}) }; };
  const team = new Map([{ userId: ownerId, name: "Me" }, ...(await assignableUsers(ownerId))].map((m) => [m.userId, m.name]));
  const all = (await listLeads(await actorFor(ownerId), 5000)).filter((l) => l.userId === ownerId), textOf = new Map(all.map((l) => [l.id, `${l.interest} ${l.notes}`]));
  const leads = all.filter((l) => (f.stage ? l.stage === f.stage : isOpen(l)) && (!f.owner || (l.assignedUserId ?? ownerId) === f.owner)).map((l) => pin({ id: l.id, name: l.name, stage: l.stage, priority: l.priority, owner: team.get(l.assignedUserId ?? ownerId) ?? "Team member", nextAction: l.nextAction, attention: !l.firstResponseAt && l.slaDueAt && l.slaDueAt < now ? "no_first_reply" : l.nextFollowUpAt && l.nextFollowUpAt < now ? "follow_up_overdue" : null }, textOf.get(l.id)!));
  const meetings = (await getDb().select().from(calendarEventsCache).where(and(eq(calendarEventsCache.userId, ownerId), sql`${calendarEventsCache.raw}->>'kind' = 'sb_meeting'`, sql`coalesce(${calendarEventsCache.raw}->>'outcome', '') <> 'cancelled'`, gte(calendarEventsCache.startAt, now), lt(calendarEventsCache.startAt, new Date(now.getTime() + days * DAY)))).limit(500)).map((e) => pin({ id: e.id, title: e.title, startAt: e.startAt!.toISOString(), leadId: String(e.raw.leadId) }, `${e.location} ${textOf.get(String(e.raw.leadId)) ?? ""}`));
  const services = (await getDb().select({ id: sbServices.id, name: sbServices.name, a: sbServices.area }).from(sbServices).where(and(eq(sbServices.userId, ownerId), eq(sbServices.status, "active"))).limit(500)).map(({ a, ...s }) => pin(s, a));
  const on = <T extends { area: string | null }>(xs: T[]) => xs.filter((x) => x.area), off = (xs: { area: string | null }[]) => xs.length - on(xs).length;
  return { generatedAt: now.toISOString(), areas: cfg.serviceAreas.map((a) => ({ ...a, leads: leads.filter((l) => l.area === a.name).length })), layers: { leads: on(leads), meetings: on(meetings), services: on(services) }, unplaced: { leads: off(leads), meetings: off(meetings), services: off(services) }, tiles: { url: env.MAP_TILE_URL ?? null, attribution: env.MAP_TILE_ATTRIBUTION } };
}
