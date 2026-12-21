// M31 broker god's-eye map: the broker's own book only (properties, open leads, viewings, deals, attention) placed by area.
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { calendarEventsCache, reDeals, reLeads, reProperties } from "../db/schema.js";
import { env } from "../config/env.js";
import { areaPoint } from "./re-areas.js";
import { assignableUsers, getLeadSettings } from "../routes/re-leads.js";
import { getOrCreatePreferences } from "../routes/shell.js";
import { AppError } from "../middleware/errors.js";

export type MapFilters = { stage?: string; owner?: string; sla?: "breached" | "all"; days?: number };
const CLOSED = ["won", "lost", "dormant"];

// shortcut: records only carry an area name, so each pin sits near its area centre with a stable per-id offset (~300 m); store lat/lng on records for exact pins.
function place(id: string, p: { lat: number; lng: number } | null) {
  if (!p) return null;
  let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  const a = ((h >>> 0) % 360) * Math.PI / 180, r = 0.0012 + ((h >>> 9) % 100) / 100 * 0.0022;
  return { lat: +(p.lat + r * Math.sin(a)).toFixed(5), lng: +(p.lng + r * Math.cos(a)).toFixed(5) };
}

export async function assertBroker(userId: string) {
  const prefs: any = await getOrCreatePreferences(userId);
  if (prefs.workspaceRole !== "broker") throw new AppError({ code: "broker_only", message: "The god's-eye map is only available in the broker workspace.", status: 403, retryable: false });
}

const localDay = (d: Date, tz: string) => d.toLocaleDateString("en-CA", { timeZone: tz });

export async function godsEyeMap(ownerId: string, f: MapFilters = {}) {
  const db = getDb(); const now = new Date(); const days = Math.min(30, Math.max(1, f.days || 1));
  const { timezone } = await getLeadSettings(ownerId);
  const props = await db.select({ id: reProperties.id, title: reProperties.title, area: reProperties.area, status: reProperties.status, priceAed: reProperties.priceAed })
    .from(reProperties).where(eq(reProperties.userId, ownerId)).limit(2000);
  const propPoint = new Map(props.map((p) => [p.id, areaPoint(p.area)]));
  const members = [{ userId: ownerId, name: "Me" }, ...(await assignableUsers(ownerId)).map((u) => ({ userId: u.userId, name: u.name }))];
  const nameOf = new Map(members.map((m) => [m.userId, m.name]));

  const leadRows = await db.select().from(reLeads).where(eq(reLeads.userId, ownerId)).limit(5000);
  const leads = leadRows.filter((l) => {
    if (f.stage && f.stage !== "all" ? (f.stage === "open" ? CLOSED.includes(l.stage) : l.stage !== f.stage) : !f.stage && CLOSED.includes(l.stage)) return false;
    const owner = l.assignedUserId ?? ownerId;
    if (f.owner && f.owner !== "all" && (f.owner === "unassigned" ? !!l.assignedUserId : owner !== f.owner)) return false;
    return true;
  }).map((l) => {
    const slaBreached = !l.firstResponseAt && !!l.slaDueAt && l.slaDueAt < now && !CLOSED.includes(l.stage);
    const overdue = !!l.nextFollowUpAt && l.nextFollowUpAt.getTime() < now.getTime() - 3_600_000 && !CLOSED.includes(l.stage);
    const hot = l.priority === "high" || (l.score ?? 0) >= 70;
    const area = String((l.qualification as any)?.area ?? "");
    return { id: l.id, name: l.name, stage: l.stage, priority: l.priority, score: l.score, hot, owner: nameOf.get(l.assignedUserId ?? ownerId) ?? "Team member",
      attention: slaBreached ? "sla_breached" : overdue ? "follow_up_overdue" : null, nextAction: l.nextAction,
      ...place(l.id, areaPoint(`${area} ${l.interest} ${l.notes}`)) as any, placed: !!areaPoint(`${area} ${l.interest} ${l.notes}`) };
  }).filter((l) => f.sla !== "breached" || l.attention === "sla_breached");

  const from = new Date(now.getTime() - 36 * 3_600_000), to = new Date(now.getTime() + (days + 1) * 86_400_000);
  const today = localDay(now, timezone), last = localDay(new Date(now.getTime() + (days - 1) * 86_400_000), timezone);
  const evs = await db.select().from(calendarEventsCache).where(and(eq(calendarEventsCache.userId, ownerId), sql`${calendarEventsCache.raw}->>'kind' = 're_viewing'`,
    sql`coalesce(${calendarEventsCache.raw}->>'outcome', '') <> 'cancelled'`, gte(calendarEventsCache.startAt, from), lt(calendarEventsCache.startAt, to))).limit(500);
  const viewings = evs.filter((e) => e.startAt && localDay(e.startAt, timezone) >= today && localDay(e.startAt, timezone) <= last).map((e) => {
    const raw = e.raw as any; const p = (raw.propertyId && propPoint.get(raw.propertyId)) || areaPoint(e.location);
    return { id: e.id, title: e.title, startAt: e.startAt, leadId: raw.leadId ?? null, propertyId: raw.propertyId ?? null, ...place(e.id, p) as any, placed: !!p };
  });

  const dealRows = await db.select({ id: reDeals.id, title: reDeals.title, stage: reDeals.stage, valueAed: reDeals.valueAed, propertyId: reDeals.propertyId }).from(reDeals).where(eq(reDeals.userId, ownerId)).limit(5000);
  const deals = dealRows.filter((d) => d.stage !== "lost").map((d) => { const p = d.propertyId ? propPoint.get(d.propertyId) ?? null : null; return { ...d, ...place(d.id, p) as any, placed: !!p }; });
  const properties = props.map((p) => ({ ...p, ...place(p.id, propPoint.get(p.id) ?? null) as any, placed: !!propPoint.get(p.id) }));

  const placed = <T extends { placed: boolean }>(xs: T[]) => xs.filter((x) => x.placed);
  return {
    generatedAt: now.toISOString(), timezone, filters: { stage: f.stage || "open", owner: f.owner || "all", sla: f.sla || "all", days },
    owners: members,
    counts: { properties: properties.length, leads: leads.length, hotLeads: leads.filter((l) => l.hot).length, attention: leads.filter((l) => l.attention).length,
      viewings: viewings.length, openDeals: deals.filter((d) => d.stage !== "won").length, dealValueAed: deals.reduce((t, d) => t + (d.valueAed ?? 0), 0) },
    unplaced: { properties: properties.length - placed(properties).length, leads: leads.length - placed(leads).length, viewings: viewings.length - placed(viewings).length, deals: deals.length - placed(deals).length },
    // area name markers so the map reads even without street tiles
    areas: [...new Map(props.map((p) => [p.area.trim(), areaPoint(p.area)] as const).filter(([a, pt]) => a && pt)).entries()].map(([area, pt]) => ({ area, ...pt! })),
    layers: { properties: placed(properties), leads: placed(leads), viewings: placed(viewings), deals: placed(deals) },
    map: { tileUrl: env.MAP_TILE_URL || null, satelliteUrl: env.MAP_SATELLITE_URL || null, attribution: env.MAP_TILE_ATTRIBUTION },
  };
}
