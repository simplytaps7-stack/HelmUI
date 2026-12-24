import { and, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { playbooks, playbookVersions, reLeads, volOrganizations, volOrgMembers, volProjects, volProjectTasks, volRegistrations, volAssignments, volVolunteers } from "../db/schema.js";
import * as vol from "./volunteer.js";
import { newId } from "./ids.js";
import { cacheDel, playbookCacheKey } from "./playbook-cache.js";

// The agent's side of Volunteer Agent: tools (chat model + workflow steps), playbooks V1-V4, and the chat commands that work without a model.
// All of them call lib/volunteer.ts, so roles, approval and consent rules are the same as in the dashboard.

// People find projects by name in chat. Exact id first, then a name mentioned in the text; one open project needs no name. Never guesses between several.
async function findProject(userId: string, input: { projectId?: string; project?: string }) {
  const { org } = await vol.access(userId);
  if (input.projectId) return (await vol.projectDetail(userId, input.projectId)).project;
  const rows = await getDb().select().from(volProjects).where(and(eq(volProjects.orgId, org.id), notInArray(volProjects.status, ["cancelled"]))).orderBy(desc(volProjects.createdAt)).limit(200);
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const q = norm((input.project ?? "").replace(/^\s*(?:run\s+)?v\d+\b/i, ""));
  const named = q ? rows.filter((p) => q.includes(norm(p.name)) || (q.length > 3 && norm(p.name).includes(q))).sort((a, b) => b.name.length - a.name.length) : [];
  if (named.length && named.filter((p) => norm(p.name) === norm(named[0].name)).length === 1) return named[0];
  const open = rows.filter((p) => p.status !== "completed");
  if (!named.length && open.length === 1) return open[0];
  if (!rows.length) throw vol.fail("no_projects", "There are no projects yet. Try: Create a park cleanup in <place> next Sunday, need 20 volunteers.", 404);
  throw vol.fail("which_project", `Which project? ${(named.length ? named : open.length ? open : rows).slice(0, 6).map((p) => p.name).join("; ")}`, 422);
}
const day = (d: Date | null, tz: string) => (d ? new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(d) : "no date");

async function overview(userId: string) {
  const w = await vol.workspace(userId);
  return { organization: { name: w.organization.name, verification: w.organization.verification, role: w.role }, ...w.summary, projects: w.projects.slice(0, 20).map((p) => ({ id: p.id, name: p.name, status: p.status, date: day(p.startsAt, w.organization.timezone), location: p.location, volunteersNeeded: p.volunteersNeeded, confirmed: w.registrations.filter((r) => r.projectId === p.id && r.status === "confirmed").length })) };
}
async function searchVolunteers(userId: string, input: unknown) {
  const b = z.object({ query: z.string().trim().max(200).optional().default(""), limit: z.number().int().min(1).max(50).optional().default(15) }).strict().parse(input);
  const { org } = await vol.access(userId, null, vol.FIELD);
  const rows = await getDb().select().from(volVolunteers).where(and(eq(volVolunteers.orgId, org.id), eq(volVolunteers.status, "active")));
  const terms = b.query.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
  const hits = rows.filter((v) => !terms.length || terms.some((t) => [v.name, v.location, ...v.skills, ...v.interests, ...v.availability].join(" ").toLowerCase().includes(t)));
  return { total: hits.length, volunteers: hits.slice(0, b.limit).map((v) => ({ id: v.id, name: v.name, skills: v.skills, interests: v.interests, availability: v.availability, location: v.location, optedOut: v.optedOut })) }; // no contact details to the model
}
async function unconfirmed(userId: string, projectId: string) {
  await vol.projectDetail(userId, projectId); // access check
  const db = getDb();
  const [regs, asg] = await Promise.all([
    db.select({ name: volVolunteers.name }).from(volRegistrations).innerJoin(volVolunteers, eq(volVolunteers.id, volRegistrations.volunteerId)).where(and(eq(volRegistrations.projectId, projectId), eq(volRegistrations.status, "registered"))),
    db.select({ name: volVolunteers.name, task: volProjectTasks.title }).from(volAssignments).innerJoin(volVolunteers, eq(volVolunteers.id, volAssignments.volunteerId)).innerJoin(volProjectTasks, eq(volProjectTasks.id, volAssignments.taskId)).where(and(eq(volAssignments.projectId, projectId), eq(volAssignments.status, "proposed"))),
  ]);
  return { awaitingConfirmation: regs.map((r) => r.name), awaitingTaskAnswer: asg };
}
const ref = z.object({ projectId: z.string().optional(), project: z.string().max(4000).optional() });
const refProps = { projectId: { type: "string" }, project: { type: "string", description: "project name when the id is not known" } };
const str = { type: "string" };

type Tool = { name: string; description: string; risk: "low" | "medium" | "high"; requiresApproval?: boolean; props: Record<string, unknown>; required?: string[]; run: (userId: string, input: any, key: string | null) => Promise<unknown> };
export const VOL_TOOLS: Tool[] = [
  { name: "vol_overview", description: "Organisation status: active projects, available volunteers, pending tasks, items needing attention, project list with ids.", risk: "low", props: {}, run: (u) => overview(u) },
  { name: "vol_project_create", description: "Create a project DRAFT. Pass the coordinator's words as text; also pass any field you are sure about. Returns 'missing': ask the user for those, never invent them.", risk: "low", props: { text: str, name: str, category: { type: "string", enum: vol.CATEGORIES }, objective: str, location: str, startsAt: { type: "string", description: "ISO date-time with offset" }, endsAt: str, volunteersNeeded: { type: "integer" }, outcomeTarget: str }, run: (u, i) => vol.createProject(u, i) },
  { name: "vol_project_update", description: "Change fields of a project (date, location, target, instructions, safety notes). A project waiting for approval goes back to draft.", risk: "medium", props: { projectId: str, name: str, category: { type: "string", enum: vol.CATEGORIES }, objective: str, location: str, startsAt: str, endsAt: str, volunteersNeeded: { type: "integer" }, outcomeTarget: str, instructions: str, safetyNotes: str }, required: ["projectId"], run: (u, { projectId, ...f }) => vol.updateProject(u, String(projectId), f) },
  { name: "vol_project_plan", description: "Prepare tasks, roles, resource checklist and safety notes for a project from the category checklist. Does nothing if tasks already exist.", risk: "low", props: refProps, run: async (u, i) => vol.planProject(u, (await findProject(u, ref.strict().parse(i))).id) },
  { name: "vol_project_publish", description: "Ask the coordinator to approve publishing a project. Nothing is published until they approve the card.", risk: "high", requiresApproval: true, props: refProps, run: async (u, i, key) => vol.requestPublish(u, (await findProject(u, ref.strict().parse(i))).id, key) },
  { name: "vol_project_status", description: "Facts about one project: planned, reported and verified numbers, resources still missing, open tasks and issues, who has not confirmed.", risk: "low", props: refProps, run: async (u, i) => { const p = await findProject(u, ref.strict().parse(i)); return { projectId: p.id, ...(await vol.projectFacts(p.id)), ...(await unconfirmed(u, p.id)) }; } },
  { name: "vol_volunteer_search", description: "Search the volunteer directory by skill, interest, availability, place or name.", risk: "low", props: { query: str, limit: { type: "integer" } }, run: searchVolunteers },
  { name: "vol_volunteer_match", description: "Recommend volunteers for a project or one of its tasks, with a score and the reasons, plus roles still unfilled.", risk: "low", props: { ...refProps, taskId: str, limit: { type: "integer" } }, run: async (u, i) => { const b = ref.extend({ taskId: z.string().optional(), limit: z.number().optional() }).strict().parse(i); return vol.matchVolunteers(u, { projectId: (await findProject(u, b)).id, taskId: b.taskId, limit: b.limit }); } },
  { name: "vol_volunteer_add", description: "Add a volunteer to the directory. Only record consent the person actually gave.", risk: "medium", props: { name: str, email: str, phone: str, skills: { type: "array", items: str }, interests: { type: "array", items: str }, availability: { type: "array", items: str }, location: str, consent: { type: "object", properties: { email: { type: "boolean" }, whatsapp: { type: "boolean" }, telegram: { type: "boolean" }, sms: { type: "boolean" } } } }, required: ["name"], run: (u, i) => vol.addVolunteer(u, i) },
  { name: "vol_assign", description: "Offer a task to a volunteer; they must accept it themselves. Sensitive roles are only saved as a suggestion for a coordinator.", risk: "medium", props: { taskId: str, volunteerId: str }, required: ["taskId", "volunteerId"], run: (u, i) => vol.assign(u, i, "agent") },
  { name: "vol_task_update", description: "Set a task to not_started, assigned, in_progress or blocked. Verified can only be set by a person reviewing evidence.", risk: "low", props: { taskId: str, status: { type: "string", enum: ["not_started", "assigned", "in_progress", "blocked"] } }, required: ["taskId", "status"], run: (u, i) => vol.saveTask(u, String(i?.taskId ?? ""), { status: i?.status }) },
  { name: "vol_resource_add", description: "Add a needed item to a project's resource list. This never buys or pays for anything.", risk: "low", props: { ...refProps, name: str, quantity: { type: "integer" }, unit: str }, required: ["name"], run: async (u, i) => { const { projectId, project, ...r } = i ?? {}; return vol.saveResource(u, null, { ...r, projectId: (await findProject(u, { projectId, project })).id }); } },
  { name: "vol_message_draft", description: "Draft a message to volunteers. Without body a text is written from stored project facts. Nothing is sent.", risk: "low", props: { ...refProps, kind: { type: "string", enum: ["recruitment", "reminder", "update", "thanks", "sponsor"] }, channel: { type: "string", enum: vol.CHANNELS }, audience: { type: "string", enum: ["all", "registered", "confirmed", "unconfirmed"] }, subject: str, body: str, sendAt: { type: "string", description: "ISO date-time with offset" } }, required: ["kind"], run: async (u, i) => { const { projectId, project, ...m } = i ?? {}; return vol.saveMessage(u, null, { ...m, projectId: (await findProject(u, { projectId, project })).id }); } },
  { name: "vol_message_send", description: "Ask the coordinator to approve sending a drafted message. Only people who gave consent are included. Nothing is sent until they approve the card.", risk: "high", requiresApproval: true, props: { messageId: str }, required: ["messageId"], run: (u, i, key) => vol.requestSend(u, String(i?.messageId ?? ""), key) },
  { name: "vol_field_log", description: "Log a field update, a blocker or a safety report. Safety reports go to the responsible people at once; never advise beyond calling local emergency services.", risk: "medium", props: { ...refProps, kind: { type: "string", enum: ["update", "blocker", "safety"] }, body: str }, required: ["body"], run: async (u, i) => { const { projectId, project, ...f } = i ?? {}; return vol.fieldUpdate(u, { ...f, projectId: (await findProject(u, { projectId, project })).id }); } },
  { name: "vol_impact_report", description: "Create an impact report from stored evidence. Verified and unverified results are kept apart.", risk: "low", props: refProps, run: async (u, i) => vol.createReport(u, (await findProject(u, ref.strict().parse(i))).id) },
];

// ---------- playbooks (installed per user on first use, run by the existing workflow engine) ----------
const step = (id: string, title: string, tool: string, input: Record<string, unknown>) => ({ id, kind: "api", title, inputs: { tool, input } });
const byName = { project: "{{input.prompt}}" };
export const VOL_PLAYBOOKS = [
  { code: "V1", name: "V1 Project launch", description: "Understand the request, create the draft, prepare tasks and resources, then ask for approval to publish.", steps: [
    step("create", "Understand · create project draft", "vol_project_create", { text: "{{input.prompt}}" }),
    step("plan", "Prepare · tasks, roles and resources", "vol_project_plan", { projectId: "{{steps.create.output.output.project.id}}" }),
    step("publish", "Ask · coordinator approves publishing", "vol_project_publish", { projectId: "{{steps.create.output.output.project.id}}" }) ] },
  { code: "V2", name: "V2 Recruitment cycle", description: "Check gaps, suggest matching volunteers, draft the announcement and send it after approval.", steps: [
    step("match", "Check · unfilled roles and matches", "vol_volunteer_match", { ...byName, limit: 20 }),
    step("draft", "Prepare · recruitment message", "vol_message_draft", { projectId: "{{steps.match.output.output.projectId}}", kind: "recruitment", audience: "all" }),
    step("send", "Ask · approve, then send", "vol_message_send", { messageId: "{{steps.draft.output.output.message.id}}" }) ] },
  { code: "V3", name: "V3 Event day", description: "Check readiness, then remind confirmed volunteers after approval.", steps: [
    step("ready", "Check · confirmations, roles and resources", "vol_project_status", byName),
    step("draft", "Prepare · reminder with current details", "vol_message_draft", { projectId: "{{steps.ready.output.output.projectId}}", kind: "reminder", audience: "confirmed" }),
    step("send", "Ask · approve, then send", "vol_message_send", { messageId: "{{steps.draft.output.output.message.id}}" }) ] },
  { code: "V4", name: "V4 Project closeout", description: "Check what is verified, create the impact report, then thank volunteers after approval.", steps: [
    step("facts", "Check · verified work and open items", "vol_project_status", byName),
    step("report", "Prepare · impact report from evidence", "vol_impact_report", { projectId: "{{steps.facts.output.output.projectId}}" }),
    step("draft", "Prepare · thank-you message", "vol_message_draft", { projectId: "{{steps.facts.output.output.projectId}}", kind: "thanks", audience: "confirmed" }),
    step("send", "Ask · approve, then send", "vol_message_send", { messageId: "{{steps.draft.output.output.message.id}}" }) ] },
];
export async function ensureVolPlaybooks(userId: string) {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`vol-playbooks:${userId}`}))`); // two tabs opening the page must not install twice
    const have = new Set((await tx.select({ code: sql<string>`${playbooks.metadata}->>'leadCatalogCode'` }).from(playbooks).where(eq(playbooks.userId, userId))).map((r) => r.code));
    for (const pb of VOL_PLAYBOOKS.filter((p) => !have.has(p.code))) {
      const id = newId("pb"), now = new Date(), metadata = { origin: "volunteer_catalog", leadCatalogCode: pb.code, rev: 1 }; // same key as the older catalog: the chat matches "run <code>" on it
      await tx.insert(playbooks).values({ id, userId, name: pb.name, description: pb.description, status: "active", latestVersion: 1, metadata, createdAt: now, updatedAt: now } as any);
      await tx.insert(playbookVersions).values({ id: newId("pbv"), playbookId: id, userId, version: 1, name: pb.name, description: pb.description, status: "published", steps: pb.steps, metadata, createdAt: now } as any);
    }
  });
  cacheDel(playbookCacheKey(userId));
  return db.select({ id: playbooks.id, name: playbooks.name, description: playbooks.description, code: sql<string>`${playbooks.metadata}->>'leadCatalogCode'` }).from(playbooks).where(and(eq(playbooks.userId, userId), sql`${playbooks.metadata}->>'origin' = 'volunteer_catalog'`)).orderBy(sql`${playbooks.metadata}->>'leadCatalogCode'`);
}

// ---------- chat ----------
export async function volContext(userId: string) {
  const [m] = await getDb().select({ org: volOrganizations, role: volOrgMembers.role }).from(volOrgMembers).innerJoin(volOrganizations, eq(volOrganizations.id, volOrgMembers.orgId)).where(eq(volOrgMembers.userId, userId)).orderBy(volOrgMembers.createdAt).limit(1);
  if (m) return { staff: true as const, org: m.org, role: m.role };
  const [v] = await getDb().select({ id: volVolunteers.id }).from(volVolunteers).where(eq(volVolunteers.userId, userId)).limit(1);
  return v ? { staff: false as const } : null;
}
export type VolContext = Awaited<ReturnType<typeof volContext>>;
// The earlier real-estate commands and tools stay available only to accounts that already use them.
export const usesLeads = async (userId: string) => Boolean((await getDb().select({ id: reLeads.id }).from(reLeads).where(eq(reLeads.userId, userId)).limit(1)).length);

export const listProjectsForCall = async (orgId: string) => (await getDb().select({ name: volProjects.name, category: volProjects.category, location: volProjects.location, startsAt: volProjects.startsAt, objective: volProjects.objective }).from(volProjects)
  .where(and(eq(volProjects.orgId, orgId), inArray(volProjects.status, ["published", "in_progress"]))).orderBy(volProjects.startsAt).limit(10));

export function volSystemPrompt(ctx: VolContext) {
  if (!ctx) return "The product is Volunteer Agent. This person has no organisation or volunteer profile yet; suggest creating an organisation or finding a project in the app.";
  if (!ctx.staff) return "The product is Volunteer Agent. This person is a volunteer, not staff: help with general questions; registrations, tasks and check-in are on their home page.";
  return [
    `The product is Volunteer Agent. You work for ${ctx.org.name} (verification: ${ctx.org.verification}, time zone ${ctx.org.timezone}, today ${new Date().toISOString().slice(0, 10)}). The user's role is ${ctx.role}.`,
    "Use the vol_* tools for projects, volunteers, assignments, resources, messages, field work and reports. Create drafts directly; ask for the date, place or number of volunteers when missing instead of inventing them.",
    "Publishing and sending always need the coordinator's approval card: say that it is waiting for approval, never that it is done.",
    "A volunteer's report is not a verified result; keep planned, reported and verified numbers apart. Never spend money, accept commitments, make public fundraising claims, decide about vulnerable people or handle safety incidents yourself: log them and point to the responsible person.",
  ].join(" ");
}

type Reply = { text: string; card?: any; actionId?: string };
const table = (title: string, columns: string[], rows: unknown[][]) => ({ kind: "table", title, columns, rows: rows.map((r) => r.map((c) => String(c ?? ""))) });
// Coordinator commands answered from real data when no AI provider is configured, so the core chat flow works without a key.
export async function runVolCommand(userId: string, raw: string): Promise<Reply | null> {
  const t = raw.trim();
  if (/^(?:run|execute)\s+v\d/i.test(t)) return null; // playbook path
  if (/^(?:please\s+)?(?:we\s+(?:want|need)\s+to\s+)?(?:create|start|plan|organi[sz]e|set up)\b/i.test(t) && /\b(project|event|drive|cleanup|clean-up|plantation|camp|distribution|class|circle|workshop|volunteers?)\b/i.test(t) && !/\bmessage\b/i.test(t)) {
    const c = await vol.createProject(userId, { text: t });
    const { org } = await vol.access(userId);
    if (c.missing.length) return { text: `I created the draft "${c.project.name}". Before I plan it I need ${c.missing.join(", ")}. Open the project to add them.` };
    const d = await vol.planProject(userId, c.project.id);
    const base = `I created "${c.project.name}" for ${day(c.project.startsAt, org.timezone)} in ${c.project.location}, with ${d.tasks.length} tasks and ${d.resources.length} resources for ${c.project.volunteersNeeded} volunteers.`;
    const card = table("Task plan (draft)", ["Task", "People", "Note"], d.tasks.map((x) => [x.title, x.needed, x.sensitive ? "Sensitive: coordinator assigns" : ""]));
    try { const r = await vol.requestPublish(userId, c.project.id); return { text: `${base} It is not published yet. Please review and approve publishing.`, card, actionId: r.action.id }; }
    catch (e: any) { return { text: `${base} It stays a draft: ${e.message}`, card }; }
  }
  if (/\b(?:find|suggest|match|recommend)\b.*\bvolunteers?\b/i.test(t) || /\bassign\b.*\brole/i.test(t)) {
    const p = await findProject(userId, { project: t }), m = await vol.matchVolunteers(userId, { projectId: p.id });
    return { text: m.matches.length ? `${m.matches.length} suggestions for ${p.name}. ${m.unfilled.length} role(s) still need people. You make the final choice, and volunteers accept their own tasks.` : `No available volunteers to suggest for ${p.name}. Add or invite volunteers first.`, card: m.matches.length ? table(`Suggested volunteers · ${p.name}`, ["Volunteer", "Fit", "Why"], m.matches.map((x) => [x.name, `${x.score}%`, x.reason])) : undefined };
  }
  if (/\b(?:not|hasn'?t|haven'?t|un)\s*-?confirmed\b|\bwho\b.*\bconfirm/i.test(t)) {
    const p = await findProject(userId, { project: t }), u = await unconfirmed(userId, p.id), n = u.awaitingConfirmation.length + u.awaitingTaskAnswer.length;
    return { text: n ? `${p.name}: ${u.awaitingConfirmation.length} registration(s) to confirm and ${u.awaitingTaskAnswer.length} task offer(s) without an answer.` : `${p.name}: everyone has answered.`, card: n ? table("Waiting for an answer", ["Volunteer", "Waiting for"], [...u.awaitingConfirmation.map((x) => [x, "Registration"]), ...u.awaitingTaskAnswer.map((x) => [x.name, x.task])]) : undefined };
  }
  if (/\bblocked\b/i.test(t)) {
    const w = await vol.workspace(userId), rows = w.tasks.filter((x) => x.status === "blocked");
    return { text: rows.length ? `${rows.length} task(s) are blocked.` : "No tasks are blocked.", card: rows.length ? table("Blocked tasks", ["Task", "Project", "Reported"], rows.map((x) => [x.title, w.projects.find((p) => p.id === x.projectId)?.name, w.updates.find((u) => u.taskId === x.id && u.kind === "blocker")?.body])) : undefined };
  }
  if (/\b(?:impact|completion|project)?\s*report\b/i.test(t) && /\b(generate|create|make|prepare|impact|show)\b/i.test(t)) {
    const p = await findProject(userId, { project: t }), { report: r } = await vol.createReport(userId, p.id), f = r.data as Awaited<ReturnType<typeof vol.projectFacts>>;
    return { text: r.summary, card: table(`Impact · ${p.name}`, ["", "Planned", "Reported", "Verified"], [["Volunteers", f.planned.volunteers, f.reported.attended, f.verified.attended], ["Tasks", f.planned.tasks, f.reported.tasksReported, f.verified.tasks], ["Hours", "", f.reported.hours, f.verified.hours]]) };
  }
  if (/\b(?:draft|prepare|write|send)\b.*\b(message|reminder|announcement|invitation|thank)/i.test(t)) {
    const p = await findProject(userId, { project: t });
    const kind = /remind/i.test(t) ? "reminder" : /thank/i.test(t) ? "thanks" : /announce|invit|recruit/i.test(t) ? "recruitment" : "update";
    const channel = (/whats\s?app/i.exec(t) && "whatsapp") || (/telegram/i.exec(t) && "telegram") || (/\bemail\b/i.exec(t) && "email") || (/\bsms\b/i.exec(t) && "sms") || "inapp";
    const { message } = await vol.saveMessage(userId, null, { projectId: p.id, kind, channel, audience: kind === "recruitment" ? "all" : "confirmed" });
    try { const r = await vol.requestSend(userId, message.id); return { text: `Draft for ${r.recipients} volunteer(s) by ${channel === "inapp" ? "in-app message" : channel}:\n\n${message.body}\n\nNothing is sent until you approve.`, actionId: r.action.id }; }
    catch (e: any) { return { text: `Draft saved in Communication:\n\n${message.body}\n\nIt cannot be sent yet: ${e.message}` }; }
  }
  if (/\b(status|overview|attention|summary|how are we doing)\b/i.test(t)) {
    const o = await overview(userId);
    return { text: `${o.organization.name}: ${o.activeProjects} active project(s), ${o.availableVolunteers} available volunteer(s), ${o.pendingTasks} pending task(s), ${o.attention} item(s) needing attention.`, card: o.projects.length ? table("Projects", ["Project", "Status", "Date", "Confirmed"], o.projects.map((p) => [p.name, p.status.replace("_", " "), p.date, `${p.confirmed}/${p.volunteersNeeded}`])) : undefined };
  }
  return null;
}
export const VOL_HELP = "I can work on your real data without an AI provider for these requests: create a project (\"Create a tree plantation drive in Bhubaneswar next Sunday, need 30 volunteers\"), find volunteers, who has not confirmed, blocked tasks, draft a reminder, generate an impact report, or run V1 to V4. For free conversation, an AI provider key (LLM_API_KEY) must be set on the server.";

// STOP from any channel also opts the matching volunteers out; START-links connect a volunteer's Telegram chat.
export async function volunteerInbound(channel: string, from: string, stop: boolean) {
  const digits = from.replace(/\D/g, "");
  if (channel !== "telegram" && channel !== "email" && digits.length < 6) return 0;
  const who = channel === "telegram" ? eq(volVolunteers.telegramChatId, from) : channel === "email" ? sql`lower(${volVolunteers.email}) = ${from.trim().toLowerCase()}` : sql`regexp_replace(${volVolunteers.phone}, '[^0-9]', '', 'g') = ${digits}`;
  if (!from) return 0;
  const rows = await getDb().select().from(volVolunteers).where(who).limit(50);
  if (stop && rows.length) await getDb().update(volVolunteers).set({ optedOut: true, updatedAt: new Date() }).where(inArray(volVolunteers.id, rows.map((r) => r.id)));
  return rows.length;
}
export async function linkVolunteerTelegram(volunteerId: string, chatId: string) {
  const [v] = await getDb().select().from(volVolunteers).where(eq(volVolunteers.id, volunteerId)).limit(1);
  if (!v) return null;
  // Pressing Start is an explicit opt-in to this channel; an earlier STOP still wins.
  await getDb().update(volVolunteers).set({ telegramChatId: chatId, consent: { ...v.consent, telegram: true }, updatedAt: new Date() }).where(eq(volVolunteers.id, v.id));
  const [org] = await getDb().select().from(volOrganizations).where(eq(volOrganizations.id, v.orgId)).limit(1);
  return { name: v.name, organization: org.name, optedOut: v.optedOut };
}
