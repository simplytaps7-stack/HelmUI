import { Router, type RequestHandler } from "express";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { eduAssignments, eduAttendance, eduClasses, eduEnrollments, eduSessions, eduStaff, eduStudents, eduSubmissions } from "../db/schema.js";
import { assignmentFor, bad, classFor, classStudents, generateSessions, getEduSettings, isLate, logEdu, notifyEdu, openSubmissions, publishAssignment, releaseFeedback, studentAccounts, submissionFor, teacherOnly, visibleClasses, workStatus, type EduClass } from "../lib/edu-core.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/errors.js";

// /v1/edu teacher side: classes, sessions, attendance, enrollments, assignments, submissions. Classes and work are archived or closed, never deleted.
export const eduClassesRouter = Router();
eduClassesRouter.use(requireAuth, teacherOnly);
const h = (fn: (req: any) => Promise<unknown>, status = 200): RequestHandler => (req, res, next) => { fn(req).then((body) => res.status(status).json(body)).catch(next); };
const id = (v: unknown) => String(v);
const now = () => new Date();
const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").refine((v) => { const d = new Date(`${v}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v); }, "Not a real date");
const slot = z.object({ day: z.number().int().min(0).max(6), start: hm, end: hm }).strict().refine((s) => s.end > s.start, "A class must end after it starts");
const when = z.string().datetime({ offset: true });

// ---------- classes ----------
const classBody = z.object({ name: z.string().trim().min(1).max(200), subject: z.string().trim().max(120), grade: z.string().trim().max(60), section: z.string().trim().max(60), room: z.string().trim().max(120), description: z.string().trim().max(5000), status: z.enum(["draft", "active", "archived"]), schedule: z.array(slot).max(30), startsOn: ymd.nullable(), endsOn: ymd.nullable(), staffId: z.string().max(64).nullable() }).strict();
const checkClass = async (ownerId: string, b: { startsOn?: string | null; endsOn?: string | null; staffId?: string | null }) => {
  if (b.startsOn && b.endsOn && b.endsOn < b.startsOn) throw bad("validation_error", "The class must end after it starts.");
  if (b.staffId && !(await getDb().select({ id: eduStaff.id }).from(eduStaff).where(and(eq(eduStaff.id, b.staffId), eq(eduStaff.userId, ownerId))).limit(1)).length) throw bad("not_found", "Staff member not found", 404);
};
const dto = (c: EduClass & { access?: string }) => ({ id: c.id, name: c.name, subject: c.subject, grade: c.grade, section: c.section, room: c.room, description: c.description, status: c.status, schedule: c.schedule, startsOn: c.startsOn, endsOn: c.endsOn, staffId: c.staffId, access: c.access ?? "owner", createdAt: c.createdAt.toISOString(), updatedAt: c.updatedAt.toISOString() });
eduClassesRouter.get("/classes", h(async (req) => {
  const classes = await visibleClasses(req.user, req.query.status ? String(req.query.status) : undefined);
  const counts = classes.length ? await getDb().select({ classId: eduEnrollments.classId, n: sql<number>`count(*)::int` }).from(eduEnrollments).where(and(inArray(eduEnrollments.classId, classes.map((c) => c.id)), eq(eduEnrollments.status, "active"))).groupBy(eduEnrollments.classId) : [];
  return { classes: classes.map((c) => ({ ...dto(c), students: counts.find((x) => x.classId === c.id)?.n ?? 0 })) };
}));
eduClassesRouter.post("/classes", validateBody(classBody.partial().required({ name: true })), h(async (req) => {
  await checkClass(req.user.id, req.body);
  const [c] = await getDb().insert(eduClasses).values({ ...req.body, id: newId("ecls"), userId: req.user.id }).returning();
  await logEdu(req.user.id, `Class created: ${c.name}`, c.subject, { classId: c.id });
  return { class: dto(c) };
}, 201));
eduClassesRouter.get("/classes/:id", h(async (req) => {
  const c = await classFor(req.user, id(req.params.id)); const students = await classStudents(c.id, false);
  return { class: dto(c), students: students.map((r) => ({ enrollmentId: r.enrollment.id, enrollmentStatus: r.enrollment.status, reason: r.enrollment.reason, id: r.student.id, name: r.student.name, email: r.student.email, status: r.student.status })) };
}));
eduClassesRouter.patch("/classes/:id", validateBody(classBody.partial()), h(async (req) => {
  const c = await classFor(req.user, id(req.params.id), "manager"); await checkClass(c.userId, { startsOn: c.startsOn, endsOn: c.endsOn, ...req.body });
  const [u] = await getDb().update(eduClasses).set({ ...req.body, updatedAt: now() }).where(eq(eduClasses.id, c.id)).returning();
  await logEdu(c.userId, `Class updated: ${u.name}`, Object.keys(req.body).join(", "), { classId: c.id, actor: req.user.id });
  return { class: dto({ ...u, access: c.access } as any) };
}));

// ---------- enrollments ----------
eduClassesRouter.post("/classes/:id/enrollments", validateBody(z.object({ studentIds: z.array(z.string().max(64)).min(1).max(500) }).strict()), h(async (req) => {
  const c = await classFor(req.user, id(req.params.id), "manager"); const ids = [...new Set(req.body.studentIds as string[])];
  const found = await getDb().select({ id: eduStudents.id }).from(eduStudents).where(and(eq(eduStudents.userId, c.userId), inArray(eduStudents.id, ids)));
  if (found.length !== ids.length) throw bad("not_found", "One or more students are not on the roster.", 404);
  await getDb().insert(eduEnrollments).values(ids.map((studentId) => ({ id: newId("eenr"), userId: c.userId, classId: c.id, studentId }))).onConflictDoUpdate({ target: [eduEnrollments.classId, eduEnrollments.studentId], set: { status: "active", reason: "", updatedAt: now() } });
  for (const a of await getDb().select().from(eduAssignments).where(and(eq(eduAssignments.classId, c.id), eq(eduAssignments.status, "published")))) await openSubmissions(a, ids); // late joiners get the open work too
  await logEdu(c.userId, `Students enrolled: ${c.name}`, `${ids.length}`, { classId: c.id, studentIds: ids, actor: req.user.id });
  return { enrolled: ids.length };
}, 201));
eduClassesRouter.patch("/enrollments/:id", validateBody(z.object({ status: z.enum(["active", "paused", "withdrawn", "completed"]), reason: z.string().trim().max(300).default("") }).strict()), h(async (req) => {
  const [e] = await getDb().select().from(eduEnrollments).where(eq(eduEnrollments.id, id(req.params.id))).limit(1); if (!e) throw bad("not_found", "Enrollment not found", 404);
  await classFor(req.user, e.classId, "manager");
  const [u] = await getDb().update(eduEnrollments).set({ status: req.body.status, reason: req.body.reason, updatedAt: now() }).where(eq(eduEnrollments.id, e.id)).returning();
  await logEdu(e.userId, `Enrollment ${e.status} -> ${u.status}`, u.reason, { classId: e.classId, studentId: e.studentId, actor: req.user.id });
  return { enrollment: { id: u.id, status: u.status, reason: u.reason } };
}));

// ---------- sessions + attendance ----------
const sessionDto = (s: typeof eduSessions.$inferSelect) => ({ id: s.id, classId: s.classId, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString(), type: s.type, status: s.status, topic: s.topic, plan: s.plan });
eduClassesRouter.get("/classes/:id/sessions", h(async (req) => {
  const c = await classFor(req.user, id(req.params.id)); const q = z.object({ from: when.optional(), to: when.optional() }).parse(req.query);
  const rows = await getDb().select().from(eduSessions).where(and(eq(eduSessions.classId, c.id), q.from ? gte(eduSessions.startsAt, new Date(q.from)) : undefined, q.to ? lte(eduSessions.startsAt, new Date(q.to)) : undefined)).orderBy(eduSessions.startsAt).limit(500);
  return { sessions: rows.map(sessionDto) };
}));
eduClassesRouter.post("/classes/:id/sessions/generate", validateBody(z.object({ days: z.number().int().min(1).max(120).default(28) }).strict()), h(async (req) => {
  const c = await classFor(req.user, id(req.params.id), "manager"); if (!c.schedule.length) throw bad("no_schedule", "Add a weekly schedule to the class first.", 409);
  const rows = await generateSessions(c, (await getEduSettings(c.userId)).timezone, req.body.days);
  if (rows.length) await logEdu(c.userId, `Sessions planned: ${c.name}`, `${rows.length} new sessions`, { classId: c.id, actor: req.user.id });
  return { created: rows.length, sessions: rows.map(sessionDto) };
}, 201));
eduClassesRouter.post("/classes/:id/sessions", validateBody(z.object({ startsAt: when, endsAt: when, type: z.enum(["regular", "extra", "makeup"]).default("extra"), topic: z.string().trim().max(300).default("") }).strict().refine((b) => Date.parse(b.endsAt) > Date.parse(b.startsAt), "A session must end after it starts")), h(async (req) => {
  const c = await classFor(req.user, id(req.params.id), "manager");
  const [s] = await getDb().insert(eduSessions).values({ id: newId("eses"), userId: c.userId, classId: c.id, type: req.body.type, topic: req.body.topic, startsAt: new Date(req.body.startsAt), endsAt: new Date(req.body.endsAt) }).onConflictDoNothing().returning();
  if (!s) throw bad("duplicate_session", "This class already has a session at that time.", 409);
  await logEdu(c.userId, `Session added: ${c.name}`, s.startsAt.toISOString(), { classId: c.id, sessionId: s.id, actor: req.user.id });
  return { session: sessionDto(s) };
}, 201));
async function sessionFor(req: any, need: "assistant" | "manager" = "assistant") {
  const [s] = await getDb().select().from(eduSessions).where(eq(eduSessions.id, id(req.params.id))).limit(1); if (!s) throw bad("not_found", "Session not found", 404);
  return { s, c: await classFor(req.user, s.classId, need) };
}
eduClassesRouter.patch("/sessions/:id", validateBody(z.object({ status: z.enum(["scheduled", "completed", "cancelled"]).optional(), topic: z.string().trim().max(300).optional(), plan: z.string().max(20_000).optional() }).strict()), h(async (req) => {
  const { s, c } = await sessionFor(req, "manager"); const [u] = await getDb().update(eduSessions).set({ ...req.body, updatedAt: now() }).where(eq(eduSessions.id, s.id)).returning();
  if (u.status !== s.status) await logEdu(c.userId, `Session ${u.status}: ${c.name}`, s.startsAt.toISOString(), { classId: c.id, sessionId: s.id, actor: req.user.id });
  return { session: sessionDto(u) };
}));
eduClassesRouter.get("/sessions/:id/attendance", h(async (req) => {
  const { s, c } = await sessionFor(req); const marks = await getDb().select().from(eduAttendance).where(eq(eduAttendance.sessionId, s.id));
  return { session: sessionDto(s), attendance: (await classStudents(c.id)).map(({ student }) => { const m = marks.find((x) => x.studentId === student.id); return { studentId: student.id, name: student.name, status: m?.status ?? null, note: m?.note ?? "" }; }) };
}));
const marksBody = z.object({ marks: z.array(z.object({ studentId: z.string().max(64), status: z.enum(["present", "late", "absent", "excused"]), note: z.string().trim().max(300).default("") }).strict()).min(1).max(500) }).strict();
eduClassesRouter.put("/sessions/:id/attendance", validateBody(marksBody), h(async (req) => {
  const { s, c } = await sessionFor(req); const marks = req.body.marks as z.infer<typeof marksBody>["marks"];
  if (s.status === "cancelled") throw bad("session_cancelled", "This session was cancelled.", 409);
  if (s.startsAt > now()) throw bad("session_not_started", "Attendance opens when the session starts.", 409);
  const roster = new Set((await classStudents(c.id)).map((r) => r.student.id));
  if (marks.some((m) => !roster.has(m.studentId)) || new Set(marks.map((m) => m.studentId)).size !== marks.length) throw bad("not_found", "One or more students are not enrolled in this class, or are listed twice.", 404);
  const changed = await getDb().transaction(async (tx) => {
    await tx.select({ id: eduSessions.id }).from(eduSessions).where(eq(eduSessions.id, s.id)).for("update"); // two people marking at once are handled one after the other
    const before = new Map((await tx.select().from(eduAttendance).where(eq(eduAttendance.sessionId, s.id))).map((r) => [r.studentId, r.status]));
    const overrides = marks.filter((m) => before.has(m.studentId) && before.get(m.studentId) !== m.status);
    if (overrides.some((m) => !m.note)) throw bad("override_reason_required", "Changing a saved mark needs a short reason in the note.", 409);
    for (const m of marks) await tx.insert(eduAttendance).values({ id: newId("eatt"), userId: c.userId, sessionId: s.id, studentId: m.studentId, status: m.status, note: m.note, markedBy: req.user.id })
      .onConflictDoUpdate({ target: [eduAttendance.sessionId, eduAttendance.studentId], set: { status: m.status, note: m.note, markedBy: req.user.id, updatedAt: now() } });
    if (s.status === "scheduled") await tx.update(eduSessions).set({ status: "completed", updatedAt: now() }).where(eq(eduSessions.id, s.id));
    return overrides.map((m) => ({ studentId: m.studentId, from: before.get(m.studentId), to: m.status, reason: m.note }));
  });
  await logEdu(c.userId, `Attendance ${changed.length ? "changed" : "saved"}: ${c.name}`, `${marks.length} marked${changed.length ? `, ${changed.length} changed` : ""}`, { classId: c.id, sessionId: s.id, actor: req.user.id, overrides: changed }, "done");
  return { saved: marks.length, changed: changed.length };
}));

// ---------- assignments ----------
const asgBody = z.object({ title: z.string().trim().min(1).max(300), instructions: z.string().max(20_000), points: z.number().int().min(1).max(1000), dueAt: when.nullable() }).strict();
const asgDto = (a: typeof eduAssignments.$inferSelect) => ({ id: a.id, classId: a.classId, title: a.title, instructions: a.instructions, points: a.points, dueAt: a.dueAt?.toISOString() ?? null, status: a.status, publishedAt: a.publishedAt?.toISOString() ?? null, createdAt: a.createdAt.toISOString() });
const withDue = (b: any) => (b.dueAt === undefined ? b : { ...b, dueAt: b.dueAt ? new Date(b.dueAt) : null });
eduClassesRouter.get("/classes/:id/assignments", h(async (req) => {
  const c = await classFor(req.user, id(req.params.id));
  const rows = await getDb().select().from(eduAssignments).where(eq(eduAssignments.classId, c.id)).orderBy(desc(eduAssignments.createdAt)).limit(500);
  const counts = rows.length ? await getDb().select({ id: eduSubmissions.assignmentId, students: sql<number>`count(*)::int`, handedIn: sql<number>`count(${eduSubmissions.submittedAt})::int`, waiting: sql<number>`count(*) filter (where ${eduSubmissions.status} = 'submitted')::int` }).from(eduSubmissions).where(inArray(eduSubmissions.assignmentId, rows.map((a) => a.id))).groupBy(eduSubmissions.assignmentId) : [];
  return { assignments: rows.map((a) => { const n = counts.find((x) => x.id === a.id); return { ...asgDto(a), students: n?.students ?? 0, handedIn: n?.handedIn ?? 0, waiting: n?.waiting ?? 0 }; }) };
}));
eduClassesRouter.post("/classes/:id/assignments", validateBody(asgBody.partial().required({ title: true })), h(async (req) => {
  const c = await classFor(req.user, id(req.params.id), "manager");
  const [a] = await getDb().insert(eduAssignments).values({ ...withDue(req.body), id: newId("easg"), userId: c.userId, classId: c.id }).returning();
  return { assignment: asgDto(a) };
}, 201));
eduClassesRouter.get("/assignments/:id", h(async (req) => ({ assignment: asgDto((await assignmentFor(req.user, id(req.params.id))).assignment) })));
eduClassesRouter.patch("/assignments/:id", validateBody(asgBody.partial()), h(async (req) => {
  const { assignment: a, cls } = await assignmentFor(req.user, id(req.params.id), "manager"); if (a.status === "closed") throw bad("closed", "Reopen the assignment before editing it.", 409);
  if (req.body.points && req.body.points < a.points) { const [top] = await getDb().select({ m: sql<number | null>`max(${eduSubmissions.score})::int` }).from(eduSubmissions).where(eq(eduSubmissions.assignmentId, a.id)); if ((top?.m ?? 0) > req.body.points) throw bad("points_below_score", `A student already has ${top.m} points.`, 409); }
  const [u] = await getDb().update(eduAssignments).set({ ...withDue(req.body), updatedAt: now() }).where(eq(eduAssignments.id, a.id)).returning();
  await logEdu(cls.userId, `Assignment edited: ${u.title}`, Object.keys(req.body).join(", "), { assignmentId: a.id, classId: cls.id, actor: req.user.id });
  return { assignment: asgDto(u) };
}));
eduClassesRouter.post("/assignments/:id/publish", h(async (req) => { const r = await publishAssignment(req.user, id(req.params.id), "teacher"); return { assignment: asgDto(r.assignment), students: r.students, alreadyPublished: r.alreadyPublished }; }));
for (const [path, from, to] of [["close", "published", "closed"], ["reopen", "closed", "published"]] as const) eduClassesRouter.post(`/assignments/:id/${path}`, h(async (req) => {
  const { assignment, cls } = await assignmentFor(req.user, id(req.params.id), "manager");
  const [u] = await getDb().update(eduAssignments).set({ status: to, updatedAt: now() }).where(and(eq(eduAssignments.id, assignment.id), eq(eduAssignments.status, from))).returning(); if (!u) throw bad("conflict", `Only a ${from} assignment can do that.`, 409);
  await logEdu(cls.userId, `Assignment ${to}: ${u.title}`, cls.name, { assignmentId: u.id, classId: cls.id, actor: req.user.id });
  return { assignment: asgDto(u) };
}));

// ---------- submissions ----------
const subDto = (s: typeof eduSubmissions.$inferSelect, a: typeof eduAssignments.$inferSelect, name?: string) => ({ id: s.id, assignmentId: s.assignmentId, studentId: s.studentId, student: name, status: workStatus(s, a), late: isLate(s, a), content: s.content, submittedAt: s.submittedAt?.toISOString() ?? null, score: s.score, feedbackDraft: s.feedbackDraft, feedback: s.feedback, releasedAt: s.releasedAt?.toISOString() ?? null });
eduClassesRouter.get("/assignments/:id/submissions", h(async (req) => {
  const { assignment } = await assignmentFor(req.user, id(req.params.id));
  const rows = await getDb().select({ s: eduSubmissions, name: eduStudents.name }).from(eduSubmissions).innerJoin(eduStudents, eq(eduStudents.id, eduSubmissions.studentId)).where(eq(eduSubmissions.assignmentId, assignment.id)).orderBy(eduStudents.name).limit(1000);
  return { assignment: asgDto(assignment), submissions: rows.map((r) => subDto(r.s, assignment, r.name)) };
}));
eduClassesRouter.patch("/submissions/:id", validateBody(z.object({ score: z.number().int().min(0).nullable().optional(), feedback: z.string().max(10_000).optional() }).strict()), h(async (req) => {
  const { submission: s, assignment: a } = await submissionFor(req.user, id(req.params.id), "manager");
  if (req.body.score > a.points) throw bad("score_too_high", `The score can be at most ${a.points}.`);
  const [u] = await getDb().update(eduSubmissions).set({ ...req.body, updatedAt: now() }).where(and(eq(eduSubmissions.id, s.id), eq(eduSubmissions.status, "submitted"))).returning();
  if (!u) throw bad("not_editable", "Only submitted work that is not released yet can be marked.", 409);
  return { submission: subDto(u, a) };
}));
eduClassesRouter.post("/submissions/:id/release", h(async (req) => {
  const { submission: s } = await submissionFor(req.user, id(req.params.id), "manager");
  if (s.status === "submitted" && !s.feedback.trim() && s.score == null) throw bad("nothing_to_release", "Write feedback or set a score first. An AI draft is not released until you save it as your feedback.", 409);
  return { released: (await releaseFeedback(req.user, [{ submissionId: s.id, feedback: s.feedback }], "teacher"))[0] };
}));
eduClassesRouter.post("/submissions/:id/return", validateBody(z.object({ feedback: z.string().trim().min(1).max(10_000) }).strict()), h(async (req) => {
  const { submission: s, assignment: a, cls } = await submissionFor(req.user, id(req.params.id), "manager");
  const [u] = await getDb().update(eduSubmissions).set({ status: "needs_revision", feedback: req.body.feedback, score: null, releasedAt: null, updatedAt: now() }).where(and(eq(eduSubmissions.id, s.id), inArray(eduSubmissions.status, ["submitted", "reviewed"]))).returning();
  if (!u) throw bad("not_returnable", "Only submitted or reviewed work can be sent back.", 409);
  const userId = (await studentAccounts([s.studentId])).get(s.studentId); if (userId) await notifyEdu(userId, `Changes requested: ${a.title}`, cls.name, { submissionId: s.id });
  await logEdu(cls.userId, `Returned for changes: ${a.title}`, s.score == null ? "" : `previous score ${s.score}/${a.points}`, { submissionId: s.id, studentId: s.studentId, actor: req.user.id });
  return { submission: subDto(u, a) };
}));
