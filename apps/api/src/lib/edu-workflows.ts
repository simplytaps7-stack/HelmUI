import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { playbooks, playbookVersions } from "../db/schema.js";
import { actorFor } from "./edu-core.js";
import { newId } from "./ids.js";
import { cacheDel, playbookCacheKey } from "./playbook-cache.js";

// Education workflow catalog (Docs/educaton/improvement_execution_plan.md section 5). Steps marked "approve" stop until a person approves them.
type Step = { id: string; kind: "api"; title: string; inputs: { tool: string; input: Record<string, unknown> }; requiresApproval?: boolean };
type Entry = { code: string; name: string; description: string; steps: Step[]; rev?: number };
const T = "{{input.prompt}}", C = "{{steps.class.output.output.class.id}}";
const step = (id: string, title: string, tool: string, input: Record<string, unknown> = {}, approve = false): Step => ({ id, kind: "api", title, inputs: { tool, input }, ...(approve ? { requiresApproval: true } : {}) });
const cls = step("class", "Find the class", "edu_class_resolve", { text: T, classId: "{{input.classId}}" });
const out = (id: string, path: string) => `{{steps.${id}.output.output.${path}}}`;
const message = (from: string) => step("send", "Send, after your approval", "edu_message", { studentIds: out(from, "studentIds"), audience: out(from, "audience"), channel: out(from, "channel"), subject: out(from, "subject"), body: out(from, "body") });

export const EDU_PLAYBOOKS: Record<"teacher" | "student", Entry[]> = {
  teacher: [
    { code: "T1", name: "T1 Daily teaching brief", description: "Today's sessions and what needs attention.", steps: [step("brief", "Today and what needs attention", "edu_daily_brief")] },
    { code: "T2", name: "T2 Class and session planning", description: "Creates the next four weeks of sessions from the schedule and shows how the class is doing.", steps: [cls, step("sessions", "Plan the next four weeks", "edu_sessions_generate", { classId: C }), step("summary", "Class summary", "edu_class_summary", { classId: C })] },
    { code: "T3", name: "T3 Lesson plan draft", description: "Drafts a lesson plan for you to review.", steps: [cls, step("plan", "Draft the lesson plan", "edu_lesson_plan_draft", { classId: C, text: T })] },
    { code: "T4", name: "T4 Create and publish an assignment", description: "Drafts the assignment, then waits for your approval before students see it.", steps: [cls, step("draft", "Draft the assignment", "edu_assignment_draft", { classId: C, text: T }), step("publish", "Publish to the class", "edu_assignment_publish", { assignmentId: out("draft", "assignment.id"), title: out("draft", "assignment.title"), instructions: out("draft", "assignment.instructions"), dueAt: out("draft", "assignment.dueAt") }, true)] },
    { code: "T5", rev: 2, name: "T5 Attendance follow-up", description: "Finds recent absences and prepares a message to guardians. Sent only after your approval.", steps: [cls, step("absent", "Find recent absences", "edu_attendance_followup", { classId: C }), message("absent")] },
    { code: "T6", name: "T6 Exam planning", description: "Plans the steps before an exam.", steps: [cls, step("exam", "Plan the exam", "edu_exam_plan", { classId: C, text: T })] },
    { code: "T7", name: "T7 Feedback on submissions", description: "Drafts feedback, then waits for your approval before students see it. Scores are only ever yours.", steps: [cls, step("draft", "Draft feedback", "edu_feedback_draft", { classId: C }), step("release", "Release feedback to students", "edu_feedback_release", { items: out("draft", "items") }, true)] },
    { code: "T8", name: "T8 Students who need support", description: "Checks attendance, missing work and scores.", steps: [step("risk", "Check every class", "edu_at_risk", { text: T })] },
    { code: "T9", rev: 2, name: "T9 Message to students or guardians", description: "Drafts a message (add \"by WhatsApp\", \"by SMS\", \"on Telegram\" or \"by phone\"; email otherwise). Sent only after your approval.", steps: [step("draft", "Draft the message", "edu_message_draft", { text: T }), message("draft")] },
    { code: "T10", name: "T10 Organize teaching resources", description: "Groups your files by class and subject. Moves nothing.", steps: [step("files", "Group files", "edu_resources_organize")] },
    { code: "T11", name: "T11 Timetable check", description: "Finds overlapping sessions and sessions without a topic or plan in the next two weeks. Changes nothing.", steps: [step("check", "Check the next two weeks", "edu_timetable_check")] },
    { code: "T12", name: "T12 Class progress report", description: "Saves a progress report for one class, or all classes, and lists students who need support.", steps: [step("report", "Save the report", "edu_progress_report", { text: T }), step("risk", "Students who need support", "edu_at_risk", { text: T })] },
  ],
  student: [
    { code: "S1", name: "S1 Daily study plan", description: "Shows what is due and spreads it over the week.", steps: [step("brief", "What is due", "edu_daily_brief"), step("plan", "Plan the week", "edu_study_plan")] },
    { code: "S2", name: "S2 Add an assignment", description: "Saves an assignment with its steps and deadline.", steps: [step("add", "Save the assignment", "edu_record_add", { kind: "assignment", text: T }), step("plan", "Update the study plan", "edu_study_plan")] },
    { code: "S3", name: "S3 Research with sources", description: "Outline with citations from your own files.", steps: [step("research", "Collect sources and outline", "edu_research_outline", { text: T })] },
    { code: "S4", name: "S4 Exam preparation", description: "Plans revision up to the exam.", steps: [step("exam", "Plan the exam", "edu_exam_plan", { text: T }), step("plan", "Update the study plan", "edu_study_plan")] },
    { code: "S5", name: "S5 Organize notes", description: "Groups your files by class. Moves nothing.", steps: [step("files", "Group files", "edu_resources_organize")] },
    { code: "S6", name: "S6 Scholarship tracker", description: "Saves a scholarship with its steps and deadline.", steps: [step("add", "Save the scholarship", "edu_record_add", { kind: "scholarship", text: T })] },
    { code: "S7", name: "S7 Application checklist", description: "Saves an application with its document checklist.", steps: [step("add", "Save the application", "edu_record_add", { kind: "application", text: T })] },
    { code: "S8", name: "S8 Review my draft", description: "Suggestions on a pasted draft. No rewriting, no grade.", steps: [step("review", "Review the draft", "edu_draft_review", { text: T })] },
    { code: "S9", name: "S9 Academic email", description: "Finds unread academic email and saves reply drafts. Sends nothing.", steps: [step("mail", "Sort email and draft replies", "edu_email_triage")] },
    { code: "S10", name: "S10 Progress report", description: "Saves a report of your work, attendance and released scores.", steps: [step("report", "Build the report", "edu_progress_report")] },
    { code: "S11", name: "S11 Internship or project", description: "Saves an internship or project with its milestones and deadline, and updates your study plan.", steps: [step("add", "Save the project", "edu_record_add", { kind: "project", text: T }), step("plan", "Update the study plan", "edu_study_plan")] },
    { code: "S12", name: "S12 Application documents", description: "Shows which application documents you have and which are missing. Moves nothing.", steps: [step("documents", "Check your documents", "edu_documents_check")] },
  ],
};

/** What a run found or saved, in plain words for the chat. Reads the tool outputs of the finished steps. */
export function eduRunText(states: { status?: string; output?: any }[]): string {
  const list = (title: string, rows: string[]) => (rows.length ? [`**${title}**`, ...rows.slice(0, 12).map((r) => `- ${r}`), ...(rows.length > 12 ? [`- and ${rows.length - 12} more`] : [])] : []);
  const pct = (v: unknown) => (v == null ? "no data yet" : `${v}%`);
  const out: string[] = [];
  for (const st of states) {
    const o = st.output?.output; if (st.status !== "succeeded" || !o || typeof o !== "object") continue;
    const p = o.progress, s = o.summary; const body = o.text ?? o.suggestions;
    if (o.record?.title) out.push(`Saved: **${o.record.title}**`);
    if (o.assignment?.title) out.push(`Assignment: **${o.assignment.title}**`);
    if (typeof body === "string") out.push(body.slice(0, 3000));
    if (o.attention) out.push(...list("Needs attention", o.attention.map((a: any) => `${a.title}${a.detail ? `: ${a.detail}` : ""}`)));
    if (o.sessions && typeof o.created === "number") out.push(`${o.created} new session${o.created === 1 ? "" : "s"} planned.`);
    if (o.conflicts) out.push(...list("Overlaps", o.conflicts.map((c: any) => `${c.first} and ${c.second} (${c.why})`)), ...list("No topic or plan", o.unprepared));
    if (o.found instanceof Array) out.push(...list("You have", o.found.map((d: any) => `${d.document}: ${d.files.map((f: any) => f.name).join(", ")}`)), ...list("Missing", o.missing));
    if (o.plan instanceof Array) out.push(...list("Your days", o.plan.filter((d: any) => d.tasks.length).map((d: any) => `${d.date}: ${d.tasks.join(", ")}`)));
    if (o.schedule) out.push(...list("Steps", o.schedule.map((x: any) => (x.date ? `${x.date}: ${x.step}` : x.step)))); else if (o.steps) out.push(...list("Steps", o.steps));
    if (o.groups) out.push(...list("Files", Object.entries(o.groups).map(([k, f]) => `${k}: ${(f as any[]).map((x) => x.name).join(", ")}`)));
    if (o.items) out.push(...list(o.items[0]?.feedback ? "Feedback drafts" : "Email", o.items.map((i: any) => (i.feedback ? `${i.student}: ${i.feedback}` : `${i.subject} (${i.from})${i.draftId ? ", reply drafted" : ""}`))));
    for (const c of p?.classes ?? (s ? [s] : [])) out.push(`- ${c.name}: ${c.students} student${c.students === 1 ? "" : "s"}, attendance ${pct(c.attendancePct)}, average ${pct(c.averagePct)}, ${c.atRisk} need support`);
    if (p && !p.classes) out.push(`Handed in ${p.handedIn} of ${p.assignments}, missing ${p.missing}, average ${pct(p.averagePct)}.`);
    if (o.classesChecked != null) out.push(...(o.students.length ? list("Need support", o.students.map((x: any) => `${x.name}: ${x.reasons.join(", ")}`)) : ["No student is below your support limits."]));
    if (o.status === "published") out.push(`Published to ${o.students} student${o.students === 1 ? "" : "s"}.`);
    if (o.released) out.push(`Released to ${o.released.length} student${o.released.length === 1 ? "" : "s"}.`);
    if (o.sourceNote ?? o.note) out.push(o.sourceNote ?? o.note);
  }
  return out.join("\n");
}

/** Installs the catalog for the user's role on first use, and upgrades installed copies when `rev` goes up (old runs keep their version). */
export async function ensureEduPlaybooks(userId: string) {
  const { role } = await actorFor(userId); const all = role === "teacher" || role === "student" ? EDU_PLAYBOOKS[role] : [];
  if (!all.length) return all;
  // The lock makes two first uses at the same moment install the catalog once.
  await getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`edu_catalog:${userId}`}))`);
    const have = await tx.select().from(playbooks).where(and(eq(playbooks.userId, userId), sql`${playbooks.metadata}->>'eduCatalogCode' is not null`));
    const now = new Date();
    for (const pb of all) {
      const cur = have.find((h) => (h.metadata as any).eduCatalogCode === pb.code); const rev = pb.rev ?? 1;
      if (cur && Number((cur.metadata as any).rev ?? 1) >= rev) continue;
      const id = cur?.id ?? newId("pb"), version = (cur?.latestVersion ?? 0) + 1, metadata = { ...(cur?.metadata as any), origin: "edu_catalog", eduCatalogCode: pb.code, role, rev };
      if (cur) await tx.update(playbooks).set({ latestVersion: version, description: pb.description, metadata, updatedAt: now } as any).where(eq(playbooks.id, id));
      else await tx.insert(playbooks).values({ id, userId, name: pb.name, description: pb.description, status: "active", latestVersion: version, metadata, createdAt: now, updatedAt: now } as any);
      await tx.insert(playbookVersions).values({ id: newId("pbv"), playbookId: id, userId, version, name: pb.name, description: pb.description, status: "published", steps: pb.steps, metadata, createdAt: now } as any);
    }
  });
  cacheDel(playbookCacheKey(userId));
  return all;
}
