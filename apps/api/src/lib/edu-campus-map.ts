import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { eduEnrollments, eduSessions, type CampusArea } from "../db/schema.js";
import { integrationsFor } from "./edu-channels.js";
import { addDays, assertTeacher, getEduSettings, localDate, visibleClasses, zonedTime, type Actor } from "./edu-core.js";

/** The area a room belongs to: listed by name, or the area's own name is part of the room ("Science Block 204"). */
export function areaFor(room: string, areas: CampusArea[]) {
  const r = room.trim().toLowerCase(); if (!r) return null;
  return areas.find((a) => a.rooms.some((x) => x.trim().toLowerCase() === r)) ?? areas.find((a) => r.includes(a.name.trim().toLowerCase())) ?? null;
}
/** The teacher's classes and today's sessions, placed on the campus areas they entered. */
export async function campusMap(actor: Actor, now = new Date()) {
  assertTeacher(actor); const { timezone: tz } = await getEduSettings(actor.id); const { campusAreas: areas } = await integrationsFor(actor.id);
  const classes = await visibleClasses(actor, "active"); const ids = classes.map((c) => c.id); const today = localDate(now, tz); const from = zonedTime(today, "00:00", tz), to = zonedTime(addDays(today, 1), "00:00", tz);
  const counts = ids.length ? await getDb().select({ classId: eduEnrollments.classId, n: sql<number>`count(*)::int` }).from(eduEnrollments).where(and(inArray(eduEnrollments.classId, ids), eq(eduEnrollments.status, "active"))).groupBy(eduEnrollments.classId) : [];
  const sessions = ids.length ? await getDb().select().from(eduSessions).where(and(inArray(eduSessions.classId, ids), ne(eduSessions.status, "cancelled"), sql`${eduSessions.startsAt} >= ${from.toISOString()}::timestamptz and ${eduSessions.startsAt} < ${to.toISOString()}::timestamptz`)).orderBy(eduSessions.startsAt) : [];
  const placed = classes.map((c) => ({ classId: c.id, name: c.name, room: c.room, students: counts.find((x) => x.classId === c.id)?.n ?? 0, area: areaFor(c.room, areas)?.name ?? null,
    today: sessions.filter((s) => s.classId === c.id).map((s) => ({ id: s.id, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString(), now: s.startsAt <= now && s.endsAt > now })) }));
  return { date: today, timezone: tz, areas: areas.map((a) => ({ ...a, classes: placed.filter((c) => c.area === a.name) })), unplaced: placed.filter((c) => !c.area) };
}
