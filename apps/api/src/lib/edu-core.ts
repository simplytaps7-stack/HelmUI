import { and, eq, inArray, isNotNull, lte, ne, sql } from "drizzle-orm";
import type { RequestHandler } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, authAccounts, eduAssignments, eduAttendance, eduClasses, eduEnrollments, eduSessions, eduStaff, eduStudents, eduSubmissions, notifications, userPreferences, users, type EduSlot } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { devSessionEnabled } from "../routes/auth.js";
import { getOrCreatePreferences } from "../routes/shell.js";
import { newId } from "./ids.js";

// Education domain rules shared by the REST routes, the agent tools and the worker. Every row is owned by the class owner (user_id).
export type Actor = { id: string; email: string; name?: string | null; role?: string | null };
export type EduClass = typeof eduClasses.$inferSelect;
export type EduStudent = typeof eduStudents.$inferSelect;
export const DAY = 86_400_000;
export const bad = (code: string, message: string, status = 400, details?: unknown) => new AppError({ code, message, status, retryable: false, details });

export async function actorFor(userId: string): Promise<Actor> {
  const [u] = await getDb().select({ id: users.id, email: users.email, name: users.name, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw bad("not_found", "User not found", 404);
  return u;
}
export function assertTeacher(actor: Actor) { if (actor.role !== "teacher") throw bad("teacher_only", "This is available in the teacher workspace.", 403); }
export function assertStudent(actor: Actor) { if (actor.role !== "student") throw bad("student_only", "This is available in the student workspace.", 403); }
export const teacherOnly: RequestHandler = (req, _res, next) => { try { assertTeacher(req.user!); next(); } catch (e) { next(e); } };
export const studentOnly: RequestHandler = (req, _res, next) => { try { assertStudent(req.user!); next(); } catch (e) { next(e); } };

// ---------- settings ----------
const isTimeZone = (tz: string) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } };
export const settingsSchema = z.object({
  timezone: z.string().max(64).refine(isTimeZone, "Unknown time zone").default("UTC"),
  remindersEnabled: z.boolean().default(true),
  sessionReminderMinutes: z.number().int().min(5).max(1440).default(60),
  attendanceGraceMinutes: z.number().int().min(0).max(1440).default(30),
  maxMessagesPer24h: z.number().int().min(1).max(20).default(3),
  attendanceRiskPct: z.number().int().min(1).max(100).default(75),
  averageRiskPct: z.number().int().min(1).max(100).default(50),
  missingWorkRisk: z.number().int().min(1).max(50).default(2),
  reviewBacklogDays: z.number().int().min(1).max(60).default(3),
}).strict();
export type EduSettings = z.infer<typeof settingsSchema> & { paused: boolean };
export async function getEduSettings(userId: string): Promise<EduSettings> {
  const p = await getOrCreatePreferences(userId);
  const saved = settingsSchema.safeParse(p.eduSettings ?? {});
  return { ...(saved.success ? saved.data : settingsSchema.parse({})), paused: p.eduAutomationPaused };
}
export async function saveEduSettings(userId: string, patch: Partial<EduSettings>) {
  const { paused, ...rest } = patch;
  const { paused: _was, ...current } = await getEduSettings(userId);
  await getDb().update(userPreferences).set({ eduSettings: settingsSchema.parse({ ...current, ...rest }), ...(paused === undefined ? {} : { eduAutomationPaused: paused }), updatedAt: new Date() }).where(eq(userPreferences.userId, userId));
  await logEdu(userId, "Education settings changed", Object.entries(patch).map(([k, v]) => `${k}: ${v}`).join(", "), { settings: patch });
  return getEduSettings(userId);
}

// ---------- audit + in-app notifications ----------
export async function logEdu(userId: string, title: string, detail: string, meta: Record<string, unknown> = {}, status = "info") {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: title.slice(0, 300), detail: detail.slice(0, 2000), status, taskId: null, actionId: (meta.actionId as string) ?? null, metadata: { kind: "edu", ...meta } } as any);
}
/** Same id = same notification, so repeated reminder ticks never duplicate it. Returns true when it was new. */
export async function notifyEdu(userId: string, title: string, body: string, meta: Record<string, unknown> = {}, id = newId("ntf")) {
  const r = await getDb().insert(notifications).values({ id, userId, title: title.slice(0, 300), body, read: false, metadata: { kind: "edu", ...meta } } as any).onConflictDoNothing().returning({ id: notifications.id });
  return r.length > 0;
}

// ---------- access ----------
// Rosters are matched to accounts by email, so the email must be proven: verified by Google, or a local dev-session account.
const trustedUser = () => sql`(exists (select 1 from ${authAccounts} a where a.user_id = ${users.id} and a.email_verified and lower(a.email) = lower(${users.email}))
  or (${devSessionEnabled()} and not exists (select 1 from ${authAccounts} a where a.user_id = ${users.id})))`;
export async function emailTrusted(userId: string) {
  return (await getDb().select({ id: users.id }).from(users).where(and(eq(users.id, userId), trustedUser())).limit(1)).length > 0;
}
/** Accounts that belong to these roster entries (student id -> user id). */
export async function studentAccounts(studentIds: string[]) {
  if (!studentIds.length) return new Map<string, string>();
  const rows = await getDb().select({ studentId: eduStudents.id, userId: users.id }).from(eduStudents)
    .innerJoin(users, and(sql`lower(${users.email}) = ${eduStudents.email}`, eq(users.role, "student")))
    .where(and(inArray(eduStudents.id, studentIds), ne(eduStudents.email, ""), ne(eduStudents.status, "inactive"), trustedUser()));
  return new Map(rows.map((r) => [r.studentId, r.userId]));
}

export type Access = "owner" | "manager" | "assistant";
const RANK: Record<Access, number> = { assistant: 1, manager: 2, owner: 3 };
async function staffLinks(actor: Actor) {
  if (!(await emailTrusted(actor.id))) return [];
  return getDb().select().from(eduStaff).where(and(eq(eduStaff.email, actor.email.toLowerCase()), eq(eduStaff.status, "active")));
}
/** Classes a teacher can open: their own, all classes of owners they manage for, and classes they assist in. */
export async function visibleClasses(actor: Actor, status?: string): Promise<(EduClass & { access: Access })[]> {
  assertTeacher(actor);
  const links = await staffLinks(actor);
  const managed = links.filter((l) => l.access === "manager").map((l) => l.userId);
  const rows = await getDb().select().from(eduClasses).where(and(
    sql`(${eduClasses.userId} = ${actor.id}${managed.length ? sql` or ${inArray(eduClasses.userId, managed)}` : sql``}${links.length ? sql` or ${inArray(eduClasses.staffId, links.map((l) => l.id))}` : sql``})`,
    status ? eq(eduClasses.status, status) : undefined)).orderBy(eduClasses.name).limit(500);
  return rows.map((c) => ({ ...c, access: c.userId === actor.id ? "owner" as const : managed.includes(c.userId) ? "manager" as const : "assistant" as const }));
}
/** 404 when the class is not visible (never reveals that it exists), 403 when it is visible but the access level is too low. */
export async function classFor(actor: Actor, classId: string, need: Access = "assistant") {
  const c = (await visibleClasses(actor)).find((x) => x.id === classId);
  if (!c) throw bad("not_found", "Class not found", 404);
  if (RANK[c.access] < RANK[need]) throw bad("forbidden", `This needs ${need} access to the class.`, 403);
  return c;
}
export async function ownStudent(userId: string, id: string) {
  const [s] = await getDb().select().from(eduStudents).where(and(eq(eduStudents.id, id), eq(eduStudents.userId, userId))).limit(1);
  if (!s) throw bad("not_found", "Student not found", 404);
  return s;
}
export async function classStudents(classId: string, onlyActive = true) {
  const rows = await getDb().select({ student: eduStudents, enrollment: eduEnrollments }).from(eduEnrollments).innerJoin(eduStudents, eq(eduStudents.id, eduEnrollments.studentId))
    .where(and(eq(eduEnrollments.classId, classId), onlyActive ? and(eq(eduEnrollments.status, "active"), ne(eduStudents.status, "inactive")) : undefined)).orderBy(eduStudents.name).limit(1000);
  return rows;
}

// ---------- time ----------
const parts = (d: Date, tz: string) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(d).map((p) => [p.type, Number(p.value)]));
export function localDate(d: Date, tz: string) { const p = parts(d, tz); return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`; }
/** Wall-clock date + time in a time zone -> the exact moment (daylight saving included). */
export function zonedTime(ymd: string, hm: string, tz: string): Date {
  const want = Date.parse(`${ymd}T${hm}:00Z`);
  let t = want;
  for (let i = 0; i < 2; i++) { const p = parts(new Date(t), tz); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); }
  return new Date(t);
}
export const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const weekday = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
export const fmt = (d: Date | null | undefined, tz: string) => (d ? d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }) : "no date");
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Finds a due date in plain text ("due Friday 5pm", "by 12 Jan", "2027-02-01", "in 2 weeks"). Null when there is none; never guesses. */
export function parseDue(text: string, tz: string, now = new Date()): Date | null {
  const low = text.toLowerCase(); const today = localDate(now, tz);
  const clock = low.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) ?? low.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  let hm = "23:59";
  if (clock) { let h = Number(clock[1]); if (clock[3]) h = (h % 12) + (clock[3] === "pm" ? 12 : 0); if (h < 24) hm = `${String(h).padStart(2, "0")}:${clock[2] ?? "00"}`; }
  const valid = (y: number, m: number, d: number) => { const s = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; const t = new Date(`${s}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(s) ? s : null; };
  let ymd: string | null = null; let m: RegExpMatchArray | null;
  if ((m = low.match(/\b(\d{4})-(\d{2})-(\d{2})\b/))) ymd = valid(+m[1], +m[2], +m[3]);
  else if ((m = low.match(/\bin (\d{1,3}) (day|week)s?\b/))) ymd = addDays(today, +m[1] * (m[2] === "week" ? 7 : 1));
  else if (/\btomorrow\b/.test(low)) ymd = addDays(today, 1);
  else if (/\b(today|tonight)\b/.test(low)) ymd = today;
  else {
    const mon = MONTHS.join("|");
    const a = low.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${mon})[a-z]*\\b(?:,?\\s+(\\d{4}))?`)); const b = low.match(new RegExp(`\\b(${mon})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`));
    const day = a ? +a[1] : b ? +b[2] : 0; const month = MONTHS.indexOf((a?.[2] ?? b?.[1] ?? "") as string) + 1; const year = Number(a?.[3] ?? b?.[3] ?? 0);
    if (month && day) { const y = Number(today.slice(0, 4)); ymd = valid(year || y, month, day); if (!year && ymd && ymd < today) ymd = valid(y + 1, month, day); }
    else if ((m = low.match(new RegExp(`\\b(${DAYS.join("|")})\\b`)))) ymd = addDays(today, ((DAYS.indexOf(m[1]) - weekday(today) + 7) % 7) || 7);
  }
  return ymd ? zonedTime(ymd, hm, tz) : null;
}

// ---------- class sessions ----------
export async function generateSessions(cls: EduClass, tz: string, days = 28, now = new Date()) {
  const today = localDate(now, tz); const from = cls.startsOn && cls.startsOn > today ? cls.startsOn : today;
  const last = addDays(from, days - 1); const to = cls.endsOn && cls.endsOn < last ? cls.endsOn : last;
  const rows = [];
  for (let d = from; d <= to; d = addDays(d, 1)) for (const s of (cls.schedule as EduSlot[]).filter((x) => x.day === weekday(d))) {
    const startsAt = zonedTime(d, s.start, tz); if (startsAt <= now) continue;
    rows.push({ id: newId("eses"), userId: cls.userId, classId: cls.id, startsAt, endsAt: zonedTime(d, s.end, tz) });
  }
  if (!rows.length) return [];
  return getDb().insert(eduSessions).values(rows).onConflictDoNothing().returning(); // unique (class, start): safe to run again
}

// ---------- assignments ----------
export async function openSubmissions(assignment: { id: string; userId: string }, studentIds: string[]) {
  if (studentIds.length) await getDb().insert(eduSubmissions).values(studentIds.map((studentId) => ({ id: newId("esub"), userId: assignment.userId, assignmentId: assignment.id, studentId }))).onConflictDoNothing();
}
export async function assignmentFor(actor: Actor, id: string, need: Access = "assistant") {
  const [a] = await getDb().select().from(eduAssignments).where(eq(eduAssignments.id, id)).limit(1);
  if (!a) throw bad("not_found", "Assignment not found", 404);
  const cls = await classFor(actor, a.classId, need).catch((e) => { throw e?.status === 404 ? bad("not_found", "Assignment not found", 404) : e; });
  return { assignment: a, cls };
}
export async function publishAssignment(actor: Actor, id: string, by: "teacher" | "workflow") {
  const { assignment, cls } = await assignmentFor(actor, id, "manager");
  if (assignment.status === "published") return { assignment, students: 0, alreadyPublished: true };
  if (assignment.status !== "draft") throw bad("not_draft", "Only a draft can be published.", 409);
  if (cls.status !== "active") throw bad("class_inactive", "The class is not active.", 409);
  const [a] = await getDb().update(eduAssignments).set({ status: "published", publishedAt: new Date(), updatedAt: new Date() }).where(and(eq(eduAssignments.id, id), eq(eduAssignments.status, "draft"))).returning();
  if (!a) throw bad("conflict", "The assignment changed; reload and try again.", 409);
  const students = (await classStudents(cls.id)).map((r) => r.student.id);
  await openSubmissions(a, students);
  for (const [studentId, userId] of await studentAccounts(students)) await notifyEdu(userId, `New assignment: ${a.title}`, `${cls.name}${a.dueAt ? `, due ${a.dueAt.toISOString()}` : ""}`, { assignmentId: a.id }, `ntf_edu_pub_${a.id}_${studentId}`.slice(0, 64));
  await logEdu(cls.userId, `Assignment published: ${a.title}`, `${cls.name}, ${students.length} students`, { assignmentId: a.id, classId: cls.id, by, actor: actor.id }, "done");
  return { assignment: a, students: students.length, alreadyPublished: false };
}
export const releaseItems = z.array(z.object({ submissionId: z.string().trim().min(1), feedback: z.string().trim().min(1).max(10_000) }).passthrough()).min(1).max(50);
/** Makes feedback (and the teacher's score, if set) visible to the student. The text is exactly what the teacher approved. */
export async function releaseFeedback(actor: Actor, items: { submissionId: string; feedback: string }[], by: "teacher" | "workflow") {
  const out = [];
  for (const item of items) {
    const { submission, assignment, cls } = await submissionFor(actor, item.submissionId, "manager");
    const now = new Date();
    // Conditional on the reviewed version: if the student resubmitted meanwhile, nothing is released.
    const [r] = await getDb().update(eduSubmissions).set({ feedback: item.feedback, feedbackDraft: "", status: "reviewed", releasedAt: now, updatedAt: now })
      .where(and(eq(eduSubmissions.id, submission.id), eq(eduSubmissions.status, "submitted"), submission.submittedAt ? eq(eduSubmissions.submittedAt, submission.submittedAt) : undefined)).returning();
    if (!r) throw bad("not_releasable", `Submission ${submission.id} is ${submission.status}; only submitted work can be released.`, 409);
    const userId = (await studentAccounts([r.studentId])).get(r.studentId);
    if (userId) await notifyEdu(userId, `Feedback ready: ${assignment.title}`, cls.name, { submissionId: r.id });
    await logEdu(cls.userId, `Feedback released: ${assignment.title}`, r.score == null ? "no score" : `score ${r.score}/${assignment.points}`, { submissionId: r.id, assignmentId: assignment.id, studentId: r.studentId, by, actor: actor.id }, "done");
    out.push({ submissionId: r.id, studentId: r.studentId, score: r.score, releasedAt: now.toISOString() });
  }
  return out;
}
export async function submissionFor(actor: Actor, id: string, need: Access = "assistant") {
  const [submission] = await getDb().select().from(eduSubmissions).where(eq(eduSubmissions.id, id)).limit(1);
  if (!submission) throw bad("not_found", "Submission not found", 404);
  const { assignment, cls } = await assignmentFor(actor, submission.assignmentId, need).catch((e) => { throw e?.status === 404 ? bad("not_found", "Submission not found", 404) : e; });
  return { submission, assignment, cls };
}

// ---------- the student's own view ----------
/** Roster entries that are this signed-in student, across all teachers. Empty when the email is not verified. */
export async function myRosterIds(actor: Actor) {
  if (!(await emailTrusted(actor.id))) return [];
  return (await getDb().select({ id: eduStudents.id }).from(eduStudents).where(and(eq(eduStudents.email, actor.email.toLowerCase()), ne(eduStudents.status, "inactive")))).map((r) => r.id);
}
export async function myWork(actor: Actor) {
  const ids = await myRosterIds(actor); if (!ids.length) return [];
  return getDb().select({ submission: eduSubmissions, assignment: eduAssignments, className: eduClasses.name, classId: eduClasses.id }).from(eduSubmissions)
    .innerJoin(eduAssignments, eq(eduAssignments.id, eduSubmissions.assignmentId)).innerJoin(eduClasses, eq(eduClasses.id, eduAssignments.classId))
    .innerJoin(eduEnrollments, and(eq(eduEnrollments.classId, eduClasses.id), eq(eduEnrollments.studentId, eduSubmissions.studentId), inArray(eduEnrollments.status, ["active", "completed"])))
    .where(and(inArray(eduSubmissions.studentId, ids), ne(eduAssignments.status, "draft"))).orderBy(sql`${eduAssignments.dueAt} asc nulls last`).limit(500);
}
/** What a student may see: the AI draft never, score and feedback only once released. */
export const myWorkDto = (w: Awaited<ReturnType<typeof myWork>>[number], now = new Date()) => ({
  assignmentId: w.assignment.id, submissionId: w.submission.id, classId: w.classId, className: w.className, title: w.assignment.title, instructions: w.assignment.instructions, points: w.assignment.points,
  dueAt: w.assignment.dueAt?.toISOString() ?? null, assignmentStatus: w.assignment.status, status: workStatus(w.submission, w.assignment, now), content: w.submission.content, submittedAt: w.submission.submittedAt?.toISOString() ?? null,
  late: isLate(w.submission, w.assignment), score: w.submission.releasedAt ? w.submission.score : null, feedback: w.submission.releasedAt || w.submission.status === "needs_revision" ? w.submission.feedback : null, releasedAt: w.submission.releasedAt?.toISOString() ?? null,
});
type Sub = Pick<typeof eduSubmissions.$inferSelect, "status" | "submittedAt">; type Asg = Pick<typeof eduAssignments.$inferSelect, "dueAt">;
/** "missing" is computed from the due date, never stored, so it cannot go stale. */
export const workStatus = (s: Sub, a: Asg, now = new Date()) => (s.status === "assigned" && a.dueAt && a.dueAt < now ? "missing" : s.status);
export const isLate = (s: Sub, a: Asg) => !!(s.submittedAt && a.dueAt && s.submittedAt > a.dueAt);

// ---------- progress + risk (plain rules, no model) ----------
export type StudentStats = { studentId: string; name: string; classId: string; className: string; attendancePct: number | null; sessions: number; missing: number; averagePct: number | null; graded: number; reasons: string[]; level: "ok" | "watch" | "high" };
export function riskReasons(s: { attendancePct: number | null; sessions: number; missing: number; averagePct: number | null }, cfg: Pick<EduSettings, "attendanceRiskPct" | "averageRiskPct" | "missingWorkRisk">) {
  const r: string[] = [];
  if (s.attendancePct != null && s.sessions >= 3 && s.attendancePct < cfg.attendanceRiskPct) r.push(`attendance ${s.attendancePct}%`);
  if (s.missing >= cfg.missingWorkRisk) r.push(`${s.missing} missing assignments`);
  if (s.averagePct != null && s.averagePct < cfg.averageRiskPct) r.push(`average ${s.averagePct}%`);
  return r;
}
export async function studentStats(classes: Pick<EduClass, "id" | "name">[], cfg: EduSettings, now = new Date()): Promise<StudentStats[]> {
  if (!classes.length) return [];
  const ids = classes.map((c) => c.id);
  const roster = await getDb().select({ classId: eduEnrollments.classId, studentId: eduStudents.id, name: eduStudents.name }).from(eduEnrollments).innerJoin(eduStudents, eq(eduStudents.id, eduEnrollments.studentId))
    .where(and(inArray(eduEnrollments.classId, ids), eq(eduEnrollments.status, "active"), ne(eduStudents.status, "inactive")));
  const att = await getDb().select({ classId: eduSessions.classId, studentId: eduAttendance.studentId, there: sql<number>`count(*) filter (where ${eduAttendance.status} in ('present','late'))::int`, total: sql<number>`count(*) filter (where ${eduAttendance.status} <> 'excused')::int` })
    .from(eduAttendance).innerJoin(eduSessions, eq(eduSessions.id, eduAttendance.sessionId)).where(inArray(eduSessions.classId, ids)).groupBy(eduSessions.classId, eduAttendance.studentId);
  const work = await getDb().select({ classId: eduAssignments.classId, studentId: eduSubmissions.studentId, missing: sql<number>`count(*) filter (where ${eduSubmissions.status} = 'assigned' and ${eduAssignments.dueAt} < ${now.toISOString()}::timestamptz)::int`,
    graded: sql<number>`count(${eduSubmissions.score})::int`, avg: sql<number | null>`round(avg(100.0 * ${eduSubmissions.score} / nullif(${eduAssignments.points}, 0)))::int` })
    .from(eduSubmissions).innerJoin(eduAssignments, eq(eduAssignments.id, eduSubmissions.assignmentId)).where(and(inArray(eduAssignments.classId, ids), ne(eduAssignments.status, "draft"))).groupBy(eduAssignments.classId, eduSubmissions.studentId);
  const key = (r: { classId: string; studentId: string }) => `${r.classId}:${r.studentId}`;
  const a = new Map(att.map((r) => [key(r), r])); const w = new Map(work.map((r) => [key(r), r])); const names = new Map(classes.map((c) => [c.id, c.name]));
  return roster.map((r) => {
    const at = a.get(key(r)), wk = w.get(key(r));
    const s = { attendancePct: at?.total ? Math.round((100 * at.there) / at.total) : null, sessions: at?.total ?? 0, missing: wk?.missing ?? 0, averagePct: wk?.avg ?? null, graded: wk?.graded ?? 0 };
    const reasons = riskReasons(s, cfg);
    return { studentId: r.studentId, name: r.name, classId: r.classId, className: names.get(r.classId) ?? "", ...s, reasons, level: reasons.length >= 2 ? "high" as const : reasons.length ? "watch" as const : "ok" as const };
  });
}
/** Ended sessions of these classes that nobody took attendance for. */
export async function missingAttendance(classIds: string[], graceMinutes: number, now = new Date(), days = 14) {
  if (!classIds.length) return [];
  return getDb().select({ session: eduSessions, className: eduClasses.name }).from(eduSessions).innerJoin(eduClasses, eq(eduClasses.id, eduSessions.classId))
    .where(and(inArray(eduSessions.classId, classIds), isNotNull(eduSessions.endsAt), lte(eduSessions.endsAt, new Date(now.getTime() - graceMinutes * 60_000)), sql`${eduSessions.endsAt} > ${new Date(now.getTime() - days * DAY).toISOString()}::timestamptz`, eq(eduSessions.status, "scheduled"),
      sql`exists (select 1 from ${eduEnrollments} e where e.class_id = ${eduSessions.classId} and e.status = 'active')`,
      sql`not exists (select 1 from ${eduAttendance} a where a.session_id = ${eduSessions.id})`)).orderBy(eduSessions.startsAt).limit(200);
}
