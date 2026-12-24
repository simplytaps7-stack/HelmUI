import { Router, type RequestHandler } from "express";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { eduClasses, eduEnrollments, eduRecords, eduSessions, eduAttendance, eduStaff, eduStudents, eduSubmissions } from "../db/schema.js";
import { bad, classFor, getEduSettings, logEdu, myRosterIds, myWork, myWorkDto, notifyEdu, ownStudent, studentOnly, studentStats, teacherOnly, visibleClasses } from "../lib/edu-core.js";
import { queueSync } from "../lib/edu-crm-sync.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/errors.js";

// /v1/edu: the teacher's roster and staff, the student's own view (/my), and personal records for both.
export const eduStudentsRouter = Router();
eduStudentsRouter.use(requireAuth);
const h = (fn: (req: any) => Promise<unknown>, status = 200): RequestHandler => (req, res, next) => { fn(req).then((body) => res.status(status).json(body)).catch(next); };
const id = (v: unknown) => String(v);
const email = z.string().trim().toLowerCase().email().max(320).or(z.literal(""));
const uniqueEmail = (e: any) => { throw (e?.code ?? e?.cause?.code) === "23505" ? bad("duplicate_email", "Someone with this email is already on the list.", 409) : e; };

// ---------- roster ----------
const studentBody = z.object({ name: z.string().trim().min(1).max(200), email, guardianName: z.string().trim().max(200), guardianEmail: email, phone: z.string().trim().max(40), guardianPhone: z.string().trim().max(40), status: z.enum(["active", "inactive"]), contactConsent: z.enum(["unknown", "granted", "opted_out"]), notes: z.string().trim().max(5000) }).strict();
const dto = (s: typeof eduStudents.$inferSelect) => ({ id: s.id, name: s.name, email: s.email, guardianName: s.guardianName, guardianEmail: s.guardianEmail, phone: s.phone, guardianPhone: s.guardianPhone, telegram: { student: !!s.telegramChatId, guardian: !!s.guardianTelegramChatId }, status: s.status, contactConsent: s.contactConsent, notes: s.notes, createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString() });
eduStudentsRouter.get("/students", teacherOnly, h(async (req) => {
  const q = z.object({ q: z.string().trim().max(200).optional(), status: z.enum(["active", "inactive"]).optional(), limit: z.coerce.number().int().min(1).max(500).default(100), offset: z.coerce.number().int().min(0).default(0) }).parse(req.query); const like = `%${(q.q ?? "").replace(/[\\%_]/g, "\\$&")}%`;
  const where = and(eq(eduStudents.userId, req.user.id), q.status ? eq(eduStudents.status, q.status) : undefined, q.q ? or(ilike(eduStudents.name, like), ilike(eduStudents.email, like)) : undefined);
  const [rows, [n]] = await Promise.all([getDb().select().from(eduStudents).where(where).orderBy(asc(eduStudents.name), asc(eduStudents.id)).limit(q.limit).offset(q.offset), getDb().select({ n: sql<number>`count(*)::int` }).from(eduStudents).where(where)]);
  return { students: rows.map(dto), total: n.n };
}));
eduStudentsRouter.post("/students", teacherOnly, validateBody(studentBody.partial().required({ name: true })), h(async (req) => {
  const [s] = await getDb().insert(eduStudents).values({ ...req.body, id: newId("estu"), userId: req.user.id }).returning().catch(uniqueEmail);
  await queueSync(req.user.id, [s.id]);
  await logEdu(req.user.id, `Student added: ${s.name}`, "", { studentId: s.id });
  return { student: dto(s) };
}, 201));
eduStudentsRouter.post("/students/import", teacherOnly, validateBody(z.object({ students: z.array(studentBody.pick({ name: true, email: true, guardianName: true, guardianEmail: true, phone: true, guardianPhone: true }).partial().required({ name: true })).min(1).max(500), classId: z.string().max(64).optional() }).strict()), h(async (req) => {
  const cls = req.body.classId ? await classFor(req.user, req.body.classId, "owner") : null;
  const rows = await getDb().transaction(async (tx) => {
    const added = await tx.insert(eduStudents).values(req.body.students.map((s: any) => ({ ...s, id: newId("estu"), userId: req.user.id }))).onConflictDoNothing().returning();
    if (cls && added.length) await tx.insert(eduEnrollments).values(added.map((s) => ({ id: newId("eenr"), userId: req.user.id, classId: cls.id, studentId: s.id })));
    return added;
  });
  await queueSync(req.user.id, rows.map((s) => s.id));
  await logEdu(req.user.id, "Students imported", `${rows.length} added, ${req.body.students.length - rows.length} already on the list`, { classId: cls?.id });
  return { added: rows.length, skipped: req.body.students.length - rows.length, students: rows.map(dto) };
}, 201));
eduStudentsRouter.get("/students/:id", teacherOnly, h(async (req) => {
  const s = await ownStudent(req.user.id, id(req.params.id)); const classes = await visibleClasses(req.user);
  return { student: dto(s), classes: (await studentStats(classes, await getEduSettings(req.user.id))).filter((x) => x.studentId === s.id) };
}));
eduStudentsRouter.patch("/students/:id", teacherOnly, validateBody(studentBody.partial()), h(async (req) => {
  const s = await ownStudent(req.user.id, id(req.params.id));
  const [u] = await getDb().update(eduStudents).set({ ...req.body, updatedAt: new Date() }).where(eq(eduStudents.id, s.id)).returning().catch(uniqueEmail);
  await queueSync(req.user.id, [s.id]);
  await logEdu(req.user.id, `Student updated: ${u.name}`, Object.keys(req.body).join(", "), { studentId: s.id });
  return { student: dto(u) };
}));

// ---------- staff (co-teachers sign in with their own account; access follows their verified email) ----------
const staffBody = z.object({ name: z.string().trim().min(1).max(200), email: z.string().trim().toLowerCase().email().max(320), access: z.enum(["assistant", "manager"]), status: z.enum(["active", "inactive"]) }).strict();
const staffDto = (s: typeof eduStaff.$inferSelect) => ({ id: s.id, name: s.name, email: s.email, access: s.access, status: s.status });
eduStudentsRouter.get("/staff", teacherOnly, h(async (req) => ({ staff: (await getDb().select().from(eduStaff).where(eq(eduStaff.userId, req.user.id)).orderBy(eduStaff.name)).map(staffDto) })));
eduStudentsRouter.post("/staff", teacherOnly, validateBody(staffBody.partial().required({ name: true, email: true })), h(async (req) => {
  if (req.body.email === req.user.email.toLowerCase()) throw bad("own_email", "You already own these classes.");
  const [s] = await getDb().insert(eduStaff).values({ ...req.body, id: newId("estf"), userId: req.user.id }).returning().catch(uniqueEmail);
  await logEdu(req.user.id, `Staff access given: ${s.name}`, s.access, { staffId: s.id }); return { staff: staffDto(s) };
}, 201));
eduStudentsRouter.patch("/staff/:id", teacherOnly, validateBody(staffBody.omit({ email: true }).partial()), h(async (req) => {
  const [s] = await getDb().update(eduStaff).set({ ...req.body, updatedAt: new Date() }).where(and(eq(eduStaff.id, id(req.params.id)), eq(eduStaff.userId, req.user.id))).returning(); if (!s) throw bad("not_found", "Staff member not found", 404);
  await logEdu(req.user.id, `Staff access changed: ${s.name}`, `${s.access}, ${s.status}`, { staffId: s.id }); return { staff: staffDto(s) };
}));

// ---------- the student's own view ----------
eduStudentsRouter.get("/my/classes", studentOnly, h(async (req) => {
  const roster = await myRosterIds(req.user); if (!roster.length) return { classes: [] };
  const rows = await getDb().select({ c: eduClasses, status: eduEnrollments.status }).from(eduEnrollments).innerJoin(eduClasses, eq(eduClasses.id, eduEnrollments.classId)).where(and(inArray(eduEnrollments.studentId, roster), inArray(eduEnrollments.status, ["active", "completed"]), inArray(eduClasses.status, ["active", "archived"]))).orderBy(eduClasses.name);
  return { classes: rows.map(({ c, status }) => ({ id: c.id, name: c.name, subject: c.subject, grade: c.grade, section: c.section, room: c.room, description: c.description, schedule: c.schedule, status: c.status, enrollmentStatus: status })) };
}));
eduStudentsRouter.get("/my/assignments", studentOnly, h(async (req) => ({ assignments: (await myWork(req.user)).map((w) => myWorkDto(w)) })));
eduStudentsRouter.get("/my/attendance", studentOnly, h(async (req) => {
  const roster = await myRosterIds(req.user); if (!roster.length) return { attendance: [] };
  const rows = await getDb().select({ status: eduAttendance.status, startsAt: eduSessions.startsAt, className: eduClasses.name }).from(eduAttendance).innerJoin(eduSessions, eq(eduSessions.id, eduAttendance.sessionId)).innerJoin(eduClasses, eq(eduClasses.id, eduSessions.classId)).where(inArray(eduAttendance.studentId, roster)).orderBy(desc(eduSessions.startsAt)).limit(500);
  return { attendance: rows.map((r) => ({ ...r, startsAt: r.startsAt.toISOString() })) };
}));
eduStudentsRouter.post("/my/submissions/:id/submit", studentOnly, validateBody(z.object({ content: z.string().trim().min(1, "Add your work first").max(100_000) }).strict()), h(async (req) => {
  const w = (await myWork(req.user)).find((x) => x.submission.id === id(req.params.id)); if (!w) throw bad("not_found", "Assignment not found", 404);
  if (w.assignment.status !== "published") throw bad("closed", "This assignment is closed.", 409);
  const at = new Date();
  // The status check is part of the update, so work cannot change while it is being released.
  const [s] = await getDb().update(eduSubmissions).set({ content: req.body.content, status: "submitted", submittedAt: at, feedbackDraft: "", updatedAt: at }).where(and(eq(eduSubmissions.id, w.submission.id), inArray(eduSubmissions.status, ["assigned", "submitted", "needs_revision"]))).returning();
  if (!s) throw bad("already_reviewed", "This work was already reviewed.", 409);
  await notifyEdu(w.assignment.userId, `Work handed in: ${w.assignment.title}`, w.className, { submissionId: s.id, assignmentId: w.assignment.id });
  await logEdu(req.user.id, `Handed in: ${w.assignment.title}`, w.className, { submissionId: s.id }, "done");
  return { assignment: myWorkDto({ ...w, submission: s }) };
}));

// ---------- personal records (study plans, exams, applications, lesson plans, reports ...) ----------
const KINDS = ["assignment", "exam", "scholarship", "application", "project", "goal", "study_plan", "research", "lesson_plan", "progress_report", "note"] as const;
const recBody = z.object({ kind: z.enum(KINDS), title: z.string().trim().min(1).max(300), status: z.enum(["open", "done", "archived"]), dueAt: z.string().datetime({ offset: true }).nullable(), data: z.record(z.unknown()).refine((d) => JSON.stringify(d).length <= 100_000, "Too large") }).strict();
const recDto = (r: typeof eduRecords.$inferSelect) => ({ id: r.id, kind: r.kind, title: r.title, status: r.status, dueAt: r.dueAt?.toISOString() ?? null, classId: r.classId, data: r.data, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() });
const due = (b: any) => (b.dueAt === undefined ? b : { ...b, dueAt: b.dueAt ? new Date(b.dueAt) : null });
eduStudentsRouter.get("/records", h(async (req) => {
  const q = z.object({ kind: z.enum(KINDS).optional(), status: z.enum(["open", "done", "archived"]).optional() }).parse(req.query);
  return { records: (await getDb().select().from(eduRecords).where(and(eq(eduRecords.userId, req.user.id), q.kind ? eq(eduRecords.kind, q.kind) : undefined, q.status ? eq(eduRecords.status, q.status) : undefined)).orderBy(desc(eduRecords.updatedAt)).limit(300)).map(recDto) };
}));
eduStudentsRouter.post("/records", validateBody(recBody.partial().required({ kind: true, title: true })), h(async (req) => ({ record: recDto((await getDb().insert(eduRecords).values({ ...due(req.body), id: newId("erec"), userId: req.user.id }).returning())[0]) }), 201));
eduStudentsRouter.patch("/records/:id", validateBody(recBody.omit({ kind: true }).partial()), h(async (req) => {
  const [r] = await getDb().update(eduRecords).set({ ...due(req.body), updatedAt: new Date() }).where(and(eq(eduRecords.id, id(req.params.id)), eq(eduRecords.userId, req.user.id))).returning(); if (!r) throw bad("not_found", "Record not found", 404);
  return { record: recDto(r) };
}));
