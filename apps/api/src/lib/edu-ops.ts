import { createHash } from "node:crypto";
import { and, eq, gte, inArray, lt, lte, ne, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { actions, eduAssignments, eduAttendance, eduClasses, eduEnrollments, eduRecords, eduSessions, eduSubmissions } from "../db/schema.js";
import { addDays, assertTeacher, DAY, fmt, getEduSettings, localDate, missingAttendance, myRosterIds, myWork, myWorkDto, notifyEdu, studentStats, visibleClasses, zonedTime, type Actor } from "./edu-core.js";
import { logger } from "./logger.js";

// Education operations: what needs attention, the daily brief, analytics and the reminder tick. Plain rules over saved data, no model.
export type AttentionItem = { type: string; severity: "high" | "medium" | "low"; title: string; detail: string; ref: Record<string, string> };
const ORDER = { high: 0, medium: 1, low: 2 };
const sorted = (items: AttentionItem[]) => items.sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);

async function openRecords(userId: string, until: Date) {
  return getDb().select().from(eduRecords).where(and(eq(eduRecords.userId, userId), eq(eduRecords.status, "open"), lte(eduRecords.dueAt, until))).orderBy(eduRecords.dueAt).limit(200);
}
const recordItem = (r: typeof eduRecords.$inferSelect, tz: string, now: Date): AttentionItem => ({ type: r.dueAt! < now ? "record_overdue" : "record_due", severity: r.dueAt! < now ? "high" : "medium", title: r.title, detail: `${r.kind.replace(/_/g, " ")} ${r.dueAt! < now ? "was due" : "due"} ${fmt(r.dueAt, tz)}`, ref: { recordId: r.id } });

export async function attention(actor: Actor, now = new Date()): Promise<AttentionItem[]> {
  const cfg = await getEduSettings(actor.id); const tz = cfg.timezone; const soon = new Date(now.getTime() + 2 * DAY);
  const items = (await openRecords(actor.id, soon)).map((r) => recordItem(r, tz, now));
  if (actor.role === "student") {
    for (const w of (await myWork(actor)).map((x) => myWorkDto(x, now))) {
      const ref = { assignmentId: w.assignmentId }; const due = w.dueAt ? new Date(w.dueAt) : null;
      if (w.assignmentStatus !== "published") continue;
      if (w.status === "missing") items.push({ type: "work_missing", severity: "high", title: w.title, detail: `${w.className}: was due ${fmt(due, tz)}`, ref });
      else if (w.status === "needs_revision") items.push({ type: "work_revision", severity: "high", title: w.title, detail: `${w.className}: your teacher asked for changes`, ref });
      else if (w.status === "assigned" && due && due <= soon) items.push({ type: "work_due", severity: "medium", title: w.title, detail: `${w.className}: due ${fmt(due, tz)}`, ref });
    }
    return sorted(items);
  }
  assertTeacher(actor);
  const classes = await visibleClasses(actor, "active"); const ids = classes.map((c) => c.id); const nameOf = new Map(classes.map((c) => [c.id, c.name]));
  for (const m of await missingAttendance(ids, cfg.attendanceGraceMinutes, now)) items.push({ type: "attendance_missing", severity: "high", title: `Take attendance: ${m.className}`, detail: `Session on ${fmt(m.session.startsAt, tz)}`, ref: { sessionId: m.session.id, classId: m.session.classId } });
  if (ids.length) {
    const backlog = await getDb().select({ id: eduAssignments.id, title: eduAssignments.title, classId: eduAssignments.classId, n: sql<number>`count(*)::int`, oldest: sql<string>`min(${eduSubmissions.submittedAt})` }).from(eduSubmissions).innerJoin(eduAssignments, eq(eduAssignments.id, eduSubmissions.assignmentId))
      .where(and(inArray(eduAssignments.classId, ids), eq(eduSubmissions.status, "submitted"))).groupBy(eduAssignments.id).limit(200);
    for (const b of backlog) { const late = Date.parse(b.oldest) < now.getTime() - cfg.reviewBacklogDays * DAY; items.push({ type: "review_backlog", severity: late ? "high" : "medium", title: `Review ${b.n} submission${b.n === 1 ? "" : "s"}: ${b.title}`, detail: `${nameOf.get(b.classId)}, oldest from ${fmt(new Date(b.oldest), tz)}`, ref: { assignmentId: b.id, classId: b.classId } }); }
    for (const d of await getDb().select().from(eduAssignments).where(and(inArray(eduAssignments.classId, ids), eq(eduAssignments.status, "draft"))).limit(100)) items.push({ type: "assignment_draft", severity: "low", title: `Unpublished draft: ${d.title}`, detail: nameOf.get(d.classId) ?? "", ref: { assignmentId: d.id, classId: d.classId } });
  }
  for (const s of (await studentStats(classes, cfg, now)).filter((x) => x.level !== "ok")) items.push({ type: "student_risk", severity: s.level === "high" ? "high" : "medium", title: `${s.name} needs support`, detail: `${s.className}: ${s.reasons.join(", ")}`, ref: { studentId: s.studentId, classId: s.classId } });
  const waiting = await getDb().select({ id: actions.id, title: actions.title }).from(actions).where(and(eq(actions.userId, actor.id), eq(actions.status, "awaiting_review"), gte(actions.expiresAt, now))).limit(50);
  for (const a of waiting) items.push({ type: "approval_waiting", severity: "medium", title: a.title, detail: "Waiting for your approval", ref: { actionId: a.id } });
  return sorted(items);
}

export async function dailyBrief(actor: Actor, now = new Date()) {
  const cfg = await getEduSettings(actor.id); const tz = cfg.timezone; const today = localDate(now, tz);
  const from = zonedTime(today, "00:00", tz), to = zonedTime(addDays(today, 1), "00:00", tz);
  let classIds: string[];
  if (actor.role === "student") {
    const roster = await myRosterIds(actor);
    classIds = roster.length ? (await getDb().select({ id: eduEnrollments.classId }).from(eduEnrollments).where(and(inArray(eduEnrollments.studentId, roster), eq(eduEnrollments.status, "active")))).map((r) => r.id) : [];
  } else classIds = (await visibleClasses(actor, "active")).map((c) => c.id);
  const sessions = classIds.length ? await getDb().select({ id: eduSessions.id, classId: eduSessions.classId, className: eduClasses.name, room: eduClasses.room, topic: eduSessions.topic, startsAt: eduSessions.startsAt, endsAt: eduSessions.endsAt, status: eduSessions.status }).from(eduSessions).innerJoin(eduClasses, eq(eduClasses.id, eduSessions.classId))
    .where(and(inArray(eduSessions.classId, classIds), eq(eduClasses.status, "active"), ne(eduSessions.status, "cancelled"), gte(eduSessions.startsAt, from), lt(eduSessions.startsAt, to))).orderBy(eduSessions.startsAt) : [];
  const items = await attention(actor, now);
  const text = `${today}: ${sessions.length} session${sessions.length === 1 ? "" : "s"} today, ${items.length} item${items.length === 1 ? "" : "s"} need attention (${items.filter((i) => i.severity === "high").length} urgent).${cfg.paused ? " Automation is paused." : ""}`;
  return { date: today, timezone: tz, paused: cfg.paused, text, sessions: sessions.map((s) => ({ ...s, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString() })), attention: items };
}

export async function teacherAnalytics(actor: Actor, classId?: string) {
  const cfg = await getEduSettings(actor.id);
  const classes = (await visibleClasses(actor, "active")).filter((c) => !classId || c.id === classId);
  const stats = await studentStats(classes, cfg);
  const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  const work = classes.length ? await getDb().select({ classId: eduAssignments.classId, assignments: sql<number>`count(distinct ${eduAssignments.id})::int`, expected: sql<number>`count(*)::int`, handedIn: sql<number>`count(*) filter (where ${eduSubmissions.submittedAt} is not null)::int`, waiting: sql<number>`count(*) filter (where ${eduSubmissions.status} = 'submitted')::int` })
    .from(eduAssignments).innerJoin(eduSubmissions, eq(eduSubmissions.assignmentId, eduAssignments.id)).where(and(inArray(eduAssignments.classId, classes.map((c) => c.id)), ne(eduAssignments.status, "draft"))).groupBy(eduAssignments.classId) : [];
  return { classes: classes.map((c) => { const s = stats.filter((x) => x.classId === c.id); const w = work.find((x) => x.classId === c.id);
    return { classId: c.id, name: c.name, students: s.length, attendancePct: avg(s.map((x) => x.attendancePct)), averagePct: avg(s.map((x) => x.averagePct)), assignments: w?.assignments ?? 0, submissionRatePct: w?.expected ? Math.round((100 * w.handedIn) / w.expected) : null, waitingReview: w?.waiting ?? 0, atRisk: s.filter((x) => x.level !== "ok").length }; }), students: stats };
}
/** A student's own progress: only released scores count. */
export async function studentProgress(actor: Actor, now = new Date()) {
  const work = (await myWork(actor)).map((w) => myWorkDto(w, now)); const roster = await myRosterIds(actor);
  const att = roster.length ? await getDb().select({ classId: eduSessions.classId, className: eduClasses.name, there: sql<number>`count(*) filter (where ${eduAttendance.status} in ('present','late'))::int`, total: sql<number>`count(*) filter (where ${eduAttendance.status} <> 'excused')::int` })
    .from(eduAttendance).innerJoin(eduSessions, eq(eduSessions.id, eduAttendance.sessionId)).innerJoin(eduClasses, eq(eduClasses.id, eduSessions.classId)).where(inArray(eduAttendance.studentId, roster)).groupBy(eduSessions.classId, eduClasses.name) : [];
  const graded = work.filter((w) => w.score != null && w.points > 0);
  return { assignments: work.length, handedIn: work.filter((w) => w.submittedAt).length, missing: work.filter((w) => w.status === "missing").length, reviewed: work.filter((w) => w.status === "reviewed").length,
    averagePct: graded.length ? Math.round(graded.reduce((a, w) => a + (100 * w.score!) / w.points, 0) / graded.length) : null, attendance: att.map((a) => ({ classId: a.classId, className: a.className, attendancePct: a.total ? Math.round((100 * a.there) / a.total) : null, sessions: a.total })) };
}

/** Worker tick (once a minute): in-app reminders only, nothing leaves Helm. Deterministic ids make every reminder fire once, across workers and restarts. */
export async function runEduReminders(now = new Date()) {
  // shortcut: checks every user with education data one by one; move to one set-based query per reminder type past a few thousand active users.
  const owners = (await getDb().execute(sql`select u.id, u.email, u.name, u.role from users u where u.role in ('teacher','student') and (
      exists (select 1 from edu_classes c where c.user_id = u.id and c.status = 'active') or exists (select 1 from edu_staff s where s.email = lower(u.email) and s.status = 'active')
      or exists (select 1 from edu_students s where s.email = lower(u.email) and s.status <> 'inactive') or exists (select 1 from edu_records r where r.user_id = u.id and r.status = 'open'))
      and not exists (select 1 from user_preferences p where p.user_id = u.id and (p.edu_automation_paused or p.edu_settings->>'remindersEnabled' = 'false'))`)).rows as unknown as Actor[];
  let sent = 0;
  for (const actor of owners) try {
    const cfg = await getEduSettings(actor.id); const tz = cfg.timezone;
    const say = async (key: string, title: string, body: string, ref: Record<string, unknown>) => { if (await notifyEdu(actor.id, title, body, { reminder: true, ...ref }, `ntf_edu_${createHash("sha256").update(`${key}:${actor.id}`).digest("hex").slice(0, 32)}`)) sent++; };
    const brief = await dailyBrief(actor, now);
    for (const s of brief.sessions) { const mins = (Date.parse(s.startsAt) - now.getTime()) / 60_000; if (s.status === "scheduled" && mins > 0 && mins <= cfg.sessionReminderMinutes) await say(`s_${s.id}`, `${s.className} starts at ${fmt(new Date(s.startsAt), tz)}`, s.room ? `Room ${s.room}` : "", { sessionId: s.id }); }
    for (const i of brief.attention) {
      const id = Object.values(i.ref)[0];
      if (["attendance_missing", "work_due", "record_due"].includes(i.type) || (i.type === "review_backlog" && i.severity === "high")) await say(`${{ attendance_missing: "att", work_due: "due", record_due: "rec", review_backlog: "rev" }[i.type]}_${id}`, i.title, i.detail, i.ref);
    }
  } catch (err: any) { logger.error({ err: String(err?.message || err).slice(0, 200), userId: actor.id }, "education reminders failed for one user"); }
  return sent;
}
