import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import {
  actionAudits, actions, activityEntries, files, notifications, users, volAssignments, volAttendance, volEvidence, volFeedback, volFieldUpdates, volInvites,
  volMessageDeliveries, volMessages, volOrganizations, volOrgMembers, volProjects, volProjectTasks, volRegistrations, volReports, volResources, volVolunteers,
} from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { computeActionHash } from "./approval-policy.js";
import { newId } from "./ids.js";

// Volunteer Agent rules in one place: the /v1/vol routes and the agent tools both call these functions,
// so the agent can never do more than the person it works for. Plan: Docs/volunteer/implementation_plan.md.

type Role = "admin" | "coordinator" | "leader" | "viewer";
export const MANAGE: Role[] = ["admin", "coordinator"];
export const FIELD: Role[] = [...MANAGE, "leader"];
export const ANY: Role[] = [...FIELD, "viewer"];
export const CATEGORIES = ["Environment", "Education", "Food support", "Healthcare", "Disaster relief", "Animal welfare", "Community", "Other"] as const;
export const CHANNELS = ["inapp", "email", "whatsapp", "telegram", "sms"] as const;
export type Channel = typeof CHANNELS[number];
type Project = typeof volProjects.$inferSelect;
type Volunteer = typeof volVolunteers.$inferSelect;
type Task = typeof volProjectTasks.$inferSelect;

export const fail = (code: string, message: string, status = 400, details?: unknown) => new AppError({ code, message, status, retryable: false, details });
const missing = (what: string) => fail("not_found", `${what} not found`, 404);

// ---------- access ----------
export async function access(userId: string, orgId?: string | null, roles: Role[] = ANY) {
  const [row] = await getDb().select({ org: volOrganizations, role: volOrgMembers.role }).from(volOrgMembers)
    .innerJoin(volOrganizations, eq(volOrganizations.id, volOrgMembers.orgId))
    .where(and(eq(volOrgMembers.userId, userId), orgId ? eq(volOrgMembers.orgId, orgId) : undefined)).orderBy(asc(volOrgMembers.createdAt)).limit(1);
  if (!row) throw orgId ? missing("Organisation") : fail("no_organisation", "You are not part of an organisation yet. Create one or use an invitation link first.", 404);
  if (!roles.includes(row.role)) throw fail("forbidden", `Your role (${row.role}) cannot do this.`, 403);
  return row;
}
const TABLES = { project: volProjects, task: volProjectTasks, volunteer: volVolunteers, registration: volRegistrations, assignment: volAssignments, resource: volResources, message: volMessages, attendance: volAttendance, update: volFieldUpdates, evidence: volEvidence } as const;
type Kind = keyof typeof TABLES;
// Loads a row and checks the caller's role in the row's own organisation. Rows of other organisations read as not found.
async function own<K extends Kind>(userId: string, kind: K, id: string, roles: Role[]) {
  const t: any = TABLES[kind];
  const [row] = await getDb().select().from(t).where(eq(t.id, String(id))).limit(1);
  if (!row) throw missing(kind[0].toUpperCase() + kind.slice(1));
  const a = await access(userId, (row as any).orgId, roles).catch((e) => { throw e?.status === 404 ? missing(kind[0].toUpperCase() + kind.slice(1)) : e; });
  return { row: row as (typeof TABLES)[K]["$inferSelect"], org: a.org, role: a.role };
}
async function log(userId: string, orgId: string, title: string, detail = "", extra: Record<string, unknown> = {}, status = "done") {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: title.slice(0, 500), detail, status, actionId: (extra.actionId as string) ?? null, taskId: null, metadata: { kind: "vol", volOrgId: orgId, ...extra } } as any);
}
export async function notify(userIds: (string | null | undefined)[], title: string, body: string, metadata: Record<string, unknown> = {}) {
  const ids = [...new Set(userIds.filter((u): u is string => Boolean(u)))];
  if (ids.length) await getDb().insert(notifications).values(ids.map((userId) => ({ id: newId("ntf"), userId, title: title.slice(0, 300), body, metadata: { kind: "vol", ...metadata } })));
}
const managersOf = async (orgId: string, roles: Role[] = MANAGE) => (await getDb().select({ id: volOrgMembers.userId }).from(volOrgMembers).where(and(eq(volOrgMembers.orgId, orgId), inArray(volOrgMembers.role, roles)))).map((r) => r.id);
const OPEN = ["published", "in_progress"];
const assertEditable = (p: Project) => { if (["completed", "cancelled"].includes(p.status)) throw fail("project_closed", `"${p.name}" is ${p.status}; it can no longer be changed.`, 409); };

// ---------- organisations, members, invitations ----------
const list = (max = 30) => z.array(z.string().trim().min(1).max(80)).max(max);
const email = z.string().trim().toLowerCase().email().or(z.literal(""));
const orgFields = z.object({
  name: z.string().trim().min(2).max(200), description: z.string().trim().max(4000), workTypes: list(), locations: list(), contactEmail: email, contactPhone: z.string().trim().max(40),
  policies: z.string().trim().max(8000), currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  timezone: z.string().trim().max(64).refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }, "Unknown time zone"),
}).strict();
export async function createOrg(userId: string, input: unknown) {
  const b = orgFields.partial().required({ name: true }).parse(input);
  const id = newId("vorg");
  await getDb().transaction(async (tx) => {
    await tx.insert(volOrganizations).values({ id, ...b, createdBy: userId });
    await tx.insert(volOrgMembers).values({ id: newId("vmem"), orgId: id, userId, role: "admin" });
  });
  await log(userId, id, `Organisation created · ${b.name}`, "Submit it for verification before publishing projects.");
  return { organization: (await access(userId, id)).org };
}
export async function updateOrg(userId: string, orgId: string, input: unknown) {
  const { org } = await access(userId, orgId, ["admin"]);
  const b = orgFields.partial().parse(input);
  // A verified name must stay the name that was verified.
  const recheck = b.name !== undefined && b.name !== org.name && org.verification !== "unverified";
  const [row] = await getDb().update(volOrganizations).set({ ...b, ...(recheck ? { verification: "unverified" as const, verificationNote: "Name changed; submit again for verification." } : {}), updatedAt: new Date() }).where(eq(volOrganizations.id, orgId)).returning();
  return { organization: row };
}
export async function submitOrgVerification(userId: string, orgId: string) {
  const { org } = await access(userId, orgId, MANAGE);
  if (org.verification === "verified") return { organization: org };
  if (!org.description || !org.workTypes.length || !org.locations.length || !(org.contactEmail || org.contactPhone)) throw fail("profile_incomplete", "Add a description, type of work, location and a contact before asking for verification.", 422);
  const [row] = await getDb().update(volOrganizations).set({ verification: "pending", verificationNote: "", updatedAt: new Date() }).where(eq(volOrganizations.id, orgId)).returning();
  await log(userId, orgId, `Verification requested · ${org.name}`, "Waiting for the platform reviewer.", {}, "awaiting_review");
  return { organization: row };
}
export const pendingOrgs = async () => ({ organizations: await getDb().select().from(volOrganizations).where(eq(volOrganizations.verification, "pending")).orderBy(asc(volOrganizations.updatedAt)).limit(100) });
export async function reviewOrg(orgId: string, input: unknown) {
  const b = z.object({ decision: z.enum(["verified", "rejected"]), note: z.string().trim().max(1000).optional().default("") }).strict().parse(input);
  const [row] = await getDb().update(volOrganizations).set({ verification: b.decision, verificationNote: b.note, updatedAt: new Date() }).where(and(eq(volOrganizations.id, orgId), ne(volOrganizations.verification, "unverified"))).returning();
  if (!row) throw missing("Organisation awaiting verification");
  await notify(await managersOf(orgId), b.decision === "verified" ? "Your organisation is verified" : "Verification was not approved", b.note || (b.decision === "verified" ? "You can now publish projects and recruit volunteers." : "Update your profile and submit again."));
  return { organization: row };
}
const tokenHash = (t: string) => createHash("sha256").update(t).digest("hex");
export async function createInvite(userId: string, input: unknown) {
  const b = z.object({ orgId: z.string().optional(), role: z.enum(["coordinator", "leader", "viewer", "volunteer"]), volunteerId: z.string().optional() }).strict().parse(input);
  const { org } = await access(userId, b.orgId, b.role === "volunteer" ? MANAGE : ["admin"]);
  if (b.volunteerId) {
    const v = (await own(userId, "volunteer", b.volunteerId, MANAGE)).row;
    if (v.orgId !== org.id || b.role !== "volunteer") throw missing("Volunteer");
    if (v.userId) throw fail("already_linked", `${v.name} already has an account.`, 409);
  }
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + 14 * 86_400_000);
  await getDb().insert(volInvites).values({ id: newId("vinv"), orgId: org.id, tokenHash: tokenHash(token), role: b.role, volunteerId: b.volunteerId ?? null, createdBy: userId, expiresAt });
  await log(userId, org.id, `Invitation link created · ${b.role}`, "Single use, valid for 14 days.");
  return { token, role: b.role, expiresAt: expiresAt.toISOString() }; // the token is shown once; only its hash is stored
}
const findInvite = async (token: unknown) => {
  const [row] = await getDb().select({ inv: volInvites, org: volOrganizations }).from(volInvites).innerJoin(volOrganizations, eq(volOrganizations.id, volInvites.orgId))
    .where(and(eq(volInvites.tokenHash, tokenHash(String(token ?? ""))), isNull(volInvites.usedAt), sql`${volInvites.expiresAt} > now()`)).limit(1);
  if (!row) throw fail("invite_invalid", "This invitation is no longer valid. Ask the organisation for a new one.", 404);
  return row;
};
export const previewInvite = async (token: unknown) => { const { inv, org } = await findInvite(token); return { organization: org.name, role: inv.role }; };
export async function acceptInvite(userId: string, token: unknown) {
  const { inv, org } = await findInvite(token);
  const [u] = await getDb().select().from(users).where(eq(users.id, userId)).limit(1);
  await getDb().transaction(async (tx) => {
    const claimed = await tx.update(volInvites).set({ usedAt: new Date() }).where(and(eq(volInvites.id, inv.id), isNull(volInvites.usedAt))).returning();
    if (!claimed.length) throw fail("invite_invalid", "This invitation was already used.", 409);
    if (inv.role !== "volunteer") {
      const added = await tx.insert(volOrgMembers).values({ id: newId("vmem"), orgId: org.id, userId, role: inv.role as Role }).onConflictDoNothing().returning();
      if (!added.length) throw fail("already_member", `You are already a member of ${org.name}.`, 409);
      return;
    }
    const [mine] = await tx.select().from(volVolunteers).where(and(eq(volVolunteers.orgId, org.id), eq(volVolunteers.userId, userId))).limit(1);
    if (mine) throw fail("already_member", `You are already a volunteer with ${org.name}.`, 409);
    if (inv.volunteerId) {
      const linked = await tx.update(volVolunteers).set({ userId, updatedAt: new Date() }).where(and(eq(volVolunteers.id, inv.volunteerId), isNull(volVolunteers.userId))).returning();
      if (!linked.length) throw fail("invite_invalid", "This volunteer profile is already linked to an account.", 409);
    } else await tx.insert(volVolunteers).values({ id: newId("vvol"), orgId: org.id, userId, name: u?.name ?? "Volunteer", email: u?.email ?? "" });
  });
  await log(userId, org.id, `${u?.name ?? "Someone"} joined as ${inv.role}`);
  return { orgId: org.id, organization: org.name, role: inv.role };
}
export async function setMemberRole(userId: string, memberId: string, input: unknown) {
  const b = z.object({ role: z.enum(["admin", "coordinator", "leader", "viewer"]).nullable() }).strict().parse(input); // null removes the member
  const [m] = await getDb().select().from(volOrgMembers).where(eq(volOrgMembers.id, memberId)).limit(1);
  if (!m) throw missing("Member");
  await access(userId, m.orgId, ["admin"]).catch((e) => { throw e.status === 404 ? missing("Member") : e; });
  await getDb().transaction(async (tx) => {
    await tx.select().from(volOrganizations).where(eq(volOrganizations.id, m.orgId)).for("update"); // two admins demoting each other at once
    const admins = await tx.select().from(volOrgMembers).where(and(eq(volOrgMembers.orgId, m.orgId), eq(volOrgMembers.role, "admin")));
    if (b.role !== "admin" && admins.length === 1 && admins[0].id === m.id) throw fail("last_admin", "An organisation needs at least one admin.", 409);
    if (b.role) await tx.update(volOrgMembers).set({ role: b.role, updatedAt: new Date() }).where(eq(volOrgMembers.id, m.id));
    else await tx.delete(volOrgMembers).where(eq(volOrgMembers.id, m.id));
  });
  await log(userId, m.orgId, b.role ? `Member role changed to ${b.role}` : "Member removed");
  return { ok: true };
}

// ---------- volunteers ----------
const consentShape = z.object({ email: z.boolean(), whatsapp: z.boolean(), telegram: z.boolean(), sms: z.boolean() }).partial().strict();
const profileFields = { name: z.string().trim().min(1).max(200), email, phone: z.string().trim().max(40).regex(/^[+0-9 ()-]*$/, "Phone may contain digits, spaces, + ( ) and -"), skills: list(), interests: list(), availability: list(), location: z.string().trim().max(200), consent: consentShape };
export async function addVolunteer(userId: string, input: unknown) {
  const b = z.object({ orgId: z.string().optional(), ...profileFields, notes: z.string().trim().max(4000) }).partial().required({ name: true }).strict().parse(input);
  const { org } = await access(userId, b.orgId, MANAGE);
  if (b.email) {
    const [dup] = await getDb().select().from(volVolunteers).where(and(eq(volVolunteers.orgId, org.id), sql`lower(${volVolunteers.email}) = ${b.email}`)).limit(1);
    if (dup) return { volunteer: dup, duplicate: true };
  }
  const [row] = await getDb().insert(volVolunteers).values({ ...b, id: newId("vvol"), orgId: org.id }).returning();
  await log(userId, org.id, `Volunteer added · ${row.name}`);
  return { volunteer: row, duplicate: false };
}
export async function updateVolunteer(userId: string, id: string, input: unknown) {
  const b = z.object({ ...profileFields, notes: z.string().trim().max(4000), status: z.enum(["active", "inactive"]) }).partial().strict().parse(input);
  const { row } = await own(userId, "volunteer", id, MANAGE);
  if (b.consent && row.userId) throw fail("consent_is_theirs", `${row.name} manages their own contact preferences.`, 409);
  const [out] = await getDb().update(volVolunteers).set({ ...b, updatedAt: new Date() }).where(eq(volVolunteers.id, id)).returning();
  return { volunteer: out };
}

// ---------- projects and planning ----------
const when = z.string().datetime({ offset: true }).transform((s) => new Date(s));
const projectFields = z.object({
  name: z.string().trim().min(2).max(200), category: z.enum(CATEGORIES), objective: z.string().trim().max(4000), outcomeTarget: z.string().trim().max(300), location: z.string().trim().max(300),
  startsAt: when.nullable(), endsAt: when.nullable(), volunteersNeeded: z.number().int().min(0).max(100_000), instructions: z.string().trim().max(8000), safetyNotes: z.string().trim().max(8000),
}).strict();
const checkDates = (a?: Date | null, b?: Date | null) => { if (a && b && b <= a) throw fail("bad_dates", "The end must be after the start.", 400); };

const CATEGORY_WORDS: [typeof CATEGORIES[number], RegExp][] = [
  ["Environment", /plant|tree|clean|park|beach|river|waste|recycl|environment|garden/i], ["Education", /teach|learn|school|tutor|mentor|education|reading|literacy/i],
  ["Food support", /food|meal|ration|kitchen|hunger|grocer/i], ["Healthcare", /health|medical|blood|clinic|vaccin/i], ["Disaster relief", /flood|cyclone|relief|earthquake|disaster|shelter/i],
  ["Animal welfare", /animal|dog|cat|stray|wildlife/i], ["Community", /community|festival|elder|neighbour/i],
];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// Local wall-clock time in a zone -> UTC instant.
export function zoned(y: number, m: number, d: number, h: number, tz: string) {
  const guess = Date.UTC(y, m, d, h);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(guess).map((x) => [x.type, Number(x.value)]));
  return new Date(guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - guess));
}
// Reads a one-line request ("tree plantation drive in Bhubaneswar next Sunday, need 30 volunteers"). Anything it cannot read stays empty and is asked for; nothing is guessed.
export function parseProjectText(raw: string, tz = "UTC", now = new Date()) {
  const text = raw.replace(/^\s*(?:run\s+)?v\d+\b[\s:,-]*/i, "").trim();
  const need = text.match(/(\d{1,6})\s*(?:more\s+)?(?:volunteers?|people|helpers?|participants?)/i);
  const local = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now).map((x) => [x.type, Number(x.value)]));
  const today = new Date(Date.UTC(local.year, local.month - 1, local.day));
  let day: Date | null = null;
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  const dm = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join("|")})[a-z]*\\.?(?:\\s+(20\\d{2}))?`, "i"));
  const md = dm ? null : text.match(new RegExp(`\\b(${MONTHS.join("|")})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d{2}))?`, "i"));
  const wd = text.match(new RegExp(`\\b(next\\s+|this\\s+|on\\s+)?(${DAYS.join("|")})\\b`, "i"));
  if (iso) day = new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3]));
  else if (dm || md) {
    const [d, mon, y] = dm ? [+dm[1], dm[2], dm[3]] : [+md![2], md![1], md![3]];
    const month = MONTHS.indexOf(mon.toLowerCase());
    day = new Date(Date.UTC(y ? +y : today.getUTCFullYear(), month, d));
    if (!y && day < today) day = new Date(Date.UTC(today.getUTCFullYear() + 1, month, d));
    if (day.getUTCMonth() !== month) day = null; // 31 Feb
  } else if (/\bday after tomorrow\b/i.test(text)) day = new Date(today.getTime() + 2 * 86_400_000);
  else if (/\btomorrow\b/i.test(text)) day = new Date(today.getTime() + 86_400_000);
  else if (wd) day = new Date(today.getTime() + ((((DAYS.indexOf(wd[2].toLowerCase()) - today.getUTCDay() + 7) % 7) || 7)) * 86_400_000);
  const time = text.match(/\bat\s+(\d{1,2})(?::\d{2})?\s*(am|pm)\b/i);
  const hour = time ? (Number(time[1]) % 12) + (/pm/i.test(time[2]) ? 12 : 0) : 9;
  const stop = `(?=\\s+(?:next|this|on|from|for|with|at\\s+\\d|need|and\\s+need|tomorrow|day after|${DAYS.join("|")}|\\d)|[,.;]|$)`;
  const loc = text.match(new RegExp(`\\b(?:in|at|near)\\s+((?!\\d)[^,.;]+?)${stop}`, "i"));
  const title = text.replace(/^(?:please\s+)?(?:we\s+(?:want|need)\s+to\s+)?(?:create|start|plan|organi[sz]e|set up|make|launch|new)\b\s*/i, "").replace(/^(?:an?|the|our)\s+/i, "").replace(/^(?:new\s+)?(?:project|event)\b\s*(?:for|called|named|about|:|-)?\s*(?:an?\s+|the\s+)?/i, "")
    .split(new RegExp(`\\s+(?:in|at|near|next|this|on|from|for|with|need|tomorrow|${DAYS.join("|")})\\b|[,.;]|\\s+\\d`, "i"))[0].trim();
  return {
    name: title.length > 2 ? title.replace(/\b\p{L}/gu, (c, i) => (i === 0 ? c.toUpperCase() : c)).slice(0, 200) : "",
    category: CATEGORY_WORDS.find(([, re]) => re.test(text))?.[0] ?? null,
    location: loc?.[1].trim().slice(0, 300) ?? "", volunteersNeeded: need ? Number(need[1]) : null,
    startsAt: day ? zoned(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, tz) : null,
  };
}
export const missingInfo = (p: { location: string; startsAt: Date | null; volunteersNeeded: number }) => [!p.startsAt && "the date", !p.location && "the location", !p.volunteersNeeded && "how many volunteers are needed"].filter((x): x is string => Boolean(x));

export async function createProject(userId: string, input: unknown) {
  const b = projectFields.extend({ orgId: z.string(), text: z.string().trim().max(4000) }).partial().strict().parse(input);
  const { org } = await access(userId, b.orgId, MANAGE);
  const { orgId: _o, text, ...fields } = b;
  const read = text ? parseProjectText(text, org.timezone) : null;
  const name = fields.name || read?.name;
  if (!name) throw fail("name_required", "What should the project be called?", 422);
  const startsAt = fields.startsAt ?? read?.startsAt ?? null;
  checkDates(startsAt, fields.endsAt);
  const [row] = await getDb().insert(volProjects).values({
    ...fields, id: newId("vprj"), orgId: org.id, createdBy: userId, name, category: fields.category ?? read?.category ?? "Other", objective: fields.objective ?? text ?? "",
    location: fields.location || read?.location || "", startsAt, volunteersNeeded: fields.volunteersNeeded ?? read?.volunteersNeeded ?? 0,
  }).returning();
  await log(userId, org.id, `Project draft created · ${row.name}`, "", { projectId: row.id });
  return { project: row, missing: missingInfo(row) };
}
async function cancelPendingAction(actionId: string | null, reason: string) {
  if (actionId) await getDb().update(actions).set({ status: "cancelled", result: reason, updatedAt: new Date() }).where(and(eq(actions.id, actionId), eq(actions.status, "awaiting_review")));
}
// What was approved must be what gets published, so any edit to a waiting project takes it back to draft.
async function reopen(p: Project) {
  if (p.status !== "awaiting_approval") return;
  await cancelPendingAction(p.actionId, "The project changed after approval was requested.");
  await getDb().update(volProjects).set({ status: "draft", actionId: null, updatedAt: new Date() }).where(eq(volProjects.id, p.id));
}
export async function updateProject(userId: string, id: string, input: unknown) {
  const b = projectFields.partial().parse(input);
  const { row, org } = await own(userId, "project", id, MANAGE);
  assertEditable(row);
  checkDates(b.startsAt === undefined ? row.startsAt : b.startsAt, b.endsAt === undefined ? row.endsAt : b.endsAt);
  await reopen(row);
  const [out] = await getDb().update(volProjects).set({ ...b, updatedAt: new Date() }).where(eq(volProjects.id, id)).returning();
  const moved = (["location", "startsAt", "endsAt", "instructions"] as const).filter((k) => String((row as any)[k] ?? "") !== String((out as any)[k] ?? ""));
  if (OPEN.includes(row.status) && moved.length) await notify(await participantUsers(id), `${row.name} was updated`, `Changed: ${moved.map((m) => ({ location: "location", startsAt: "start time", endsAt: "end time", instructions: "instructions" })[m]).join(", ")}. Open the project for the current details.`, { projectId: id });
  await log(userId, org.id, `Project updated · ${out.name}`, Object.keys(b).join(", "), { projectId: id });
  return { project: out, missing: missingInfo(out) };
}
const participantUsers = async (projectId: string) => (await getDb().select({ u: volVolunteers.userId }).from(volRegistrations).innerJoin(volVolunteers, eq(volVolunteers.id, volRegistrations.volunteerId)).where(and(eq(volRegistrations.projectId, projectId), inArray(volRegistrations.status, ["registered", "confirmed", "waitlisted"])))).map((r) => r.u);

// share = part of the volunteer target; 0 = one person. sensitive roles always need a coordinator to send the assignment.
type Plan = { tasks: [title: string, share: number, sensitive?: boolean][]; resources: [name: string, perPerson: number, unit: string][]; safety: string };
const PLANS: Record<string, Plan> = {
  Environment: { tasks: [["Confirm site access and permissions", 0], ["Site preparation", 0.2], ["Main field team", 0.5], ["Sorting and waste handling", 0.2], ["Photo record and evidence", 0.1]], resources: [["Gloves", 1, "pairs"], ["Collection bags", 2, "bags"], ["Drinking water", 1, "bottles"], ["First-aid kit", 0, "kit"]], safety: "Wear gloves and closed shoes. Do not handle sharp or medical waste. Share the emergency contact at the briefing." },
  Education: { tasks: [["Confirm venue and timings", 0], ["Session leads", 0.3, true], ["Learning support", 0.5, true], ["Registration desk", 0.1], ["Materials and set-up", 0.1]], resources: [["Learning kits", 1, "kits"], ["Drinking water", 1, "bottles"], ["First-aid kit", 0, "kit"]], safety: "Work with children needs safeguarding checks and at least two adults in every group. No photos of children without written consent." },
  "Food support": { tasks: [["Confirm venue and food safety rules", 0], ["Packing", 0.4], ["Distribution", 0.4], ["Transport and logistics", 0.1], ["Records and evidence", 0.1]], resources: [["Food packs", 4, "packs"], ["Gloves", 1, "pairs"], ["Transport vehicle", 0, "vehicle"], ["First-aid kit", 0, "kit"]], safety: "Check hygiene, storage temperature and allergy labels. Keep beneficiary details private." },
  Healthcare: { tasks: [["Confirm qualified medical lead and permissions", 0, true], ["Visitor support", 0.5, true], ["Registration desk", 0.3], ["Set-up and closing", 0.2]], resources: [["Masks", 2, "masks"], ["Hand sanitiser", 0.2, "bottles"], ["First-aid kit", 0, "kit"]], safety: "Medical work is done only by qualified staff. Health information stays private." },
  "Disaster relief": { tasks: [["Confirm authority clearance and safe zones", 0, true], ["Relief packing", 0.4], ["Distribution team", 0.4, true], ["Communications and records", 0.2]], resources: [["Relief kits", 4, "kits"], ["Safety vests", 1, "vests"], ["First-aid kit", 0, "kit"]], safety: "Enter only areas cleared by the authorities. Work in pairs and report hazards at once." },
  "Animal welfare": { tasks: [["Confirm partner and site", 0], ["Animal handling (trained)", 0.2, true], ["Feeding and cleaning", 0.6], ["Records and photos", 0.2]], resources: [["Gloves", 1, "pairs"], ["Food supplies", 1, "packs"], ["First-aid kit", 0, "kit"]], safety: "Only trained volunteers handle animals. Report bites or scratches immediately." },
};
const GENERIC: Plan = { tasks: [["Confirm venue and permissions", 0], ["Set-up", 0.2], ["Main activity team", 0.6], ["Evidence and closing", 0.2]], resources: [["Drinking water", 1, "bottles"], ["First-aid kit", 0, "kit"]], safety: "Brief everyone on the emergency contact and meeting point." };
export async function planProject(userId: string, id: string) {
  const { row: p, org } = await own(userId, "project", id, MANAGE);
  assertEditable(p);
  const db = getDb();
  const existing = await db.select({ id: volProjectTasks.id }).from(volProjectTasks).where(eq(volProjectTasks.projectId, id)).limit(1);
  if (existing.length) return { ...(await projectDetail(userId, id)), created: false };
  const plan = PLANS[p.category] ?? GENERIC;
  await reopen(p);
  await db.transaction(async (tx) => {
    await tx.insert(volProjectTasks).values(plan.tasks.map(([title, share, sensitive], i) => ({ id: newId("vtsk"), orgId: org.id, projectId: id, title, needed: Math.max(1, Math.round(share * p.volunteersNeeded)), sensitive: Boolean(sensitive), position: i, dueAt: share === 0 && p.startsAt ? new Date(p.startsAt.getTime() - 86_400_000) : p.startsAt })));
    const have = await tx.select({ id: volResources.id }).from(volResources).where(eq(volResources.projectId, id)).limit(1);
    if (!have.length) await tx.insert(volResources).values(plan.resources.map(([name, per, unit]) => ({ id: newId("vres"), orgId: org.id, projectId: id, name, unit, quantity: Math.max(1, Math.ceil(per * p.volunteersNeeded)) })));
    if (!p.safetyNotes) await tx.update(volProjects).set({ safetyNotes: plan.safety, updatedAt: new Date() }).where(eq(volProjects.id, id));
  });
  await log(userId, org.id, `Project plan prepared · ${p.name}`, `${plan.tasks.length} tasks created from the ${p.category} checklist`, { projectId: id });
  return { ...(await projectDetail(userId, id)), created: true };
}
export async function projectDetail(userId: string, id: string) {
  const { row: project } = await own(userId, "project", id, ANY);
  const db = getDb();
  const [tasks, resources, registrations, assignments] = await Promise.all([
    db.select().from(volProjectTasks).where(eq(volProjectTasks.projectId, id)).orderBy(asc(volProjectTasks.position), asc(volProjectTasks.createdAt)),
    db.select().from(volResources).where(eq(volResources.projectId, id)).orderBy(asc(volResources.createdAt)),
    db.select().from(volRegistrations).where(eq(volRegistrations.projectId, id)), db.select().from(volAssignments).where(eq(volAssignments.projectId, id)),
  ]);
  return { project, tasks, resources, registrations, assignments, missing: missingInfo(project) };
}
export async function saveTask(userId: string, id: string | null, input: unknown) {
  const fields = z.object({ title: z.string().trim().min(1).max(300), description: z.string().trim().max(4000), needed: z.number().int().min(1).max(10_000), sensitive: z.boolean(), dueAt: when.nullable(), status: z.enum(["not_started", "assigned", "in_progress", "blocked"]) }).partial();
  if (!id) {
    const b = fields.extend({ projectId: z.string() }).required({ title: true, projectId: true }).strict().parse(input);
    const { row: p } = await own(userId, "project", b.projectId, MANAGE);
    assertEditable(p); await reopen(p);
    const [{ n }] = await getDb().select({ n: sql<number>`count(*)::int` }).from(volProjectTasks).where(eq(volProjectTasks.projectId, p.id));
    const [row] = await getDb().insert(volProjectTasks).values({ ...b, id: newId("vtsk"), orgId: p.orgId, position: n }).returning();
    return { task: row };
  }
  const b = fields.strict().parse(input); // "reported" and "verified" are only reached through reportTask and reviewEvidence
  const { row: t, role } = await own(userId, "task", id, Object.keys(b as object).every((k) => k === "status") ? FIELD : MANAGE);
  const { row: p } = await own(userId, "project", t.projectId, ANY);
  assertEditable(p);
  if (t.status === "verified" && role === "leader") throw fail("task_verified", "This task is already verified; only a coordinator can reopen it.", 409);
  if (Object.keys(b as object).some((k) => k !== "status")) await reopen(p);
  const [row] = await getDb().update(volProjectTasks).set({ ...b, ...(b.status ? { verifiedAt: null, verifiedBy: null } : {}), updatedAt: new Date() }).where(eq(volProjectTasks.id, id)).returning();
  await log(userId, t.orgId, `Task updated · ${row.title}`, b.status ? `Status: ${row.status.replace(/_/g, " ")}` : "", { projectId: t.projectId });
  return { task: row };
}
export async function deleteTask(userId: string, id: string) {
  const { row: t } = await own(userId, "task", id, MANAGE);
  const { row: p } = await own(userId, "project", t.projectId, MANAGE);
  assertEditable(p);
  const [ev] = await getDb().select({ id: volEvidence.id }).from(volEvidence).where(eq(volEvidence.taskId, id)).limit(1);
  if (ev) throw fail("task_has_evidence", "This task has submitted evidence and cannot be deleted.", 409);
  await reopen(p);
  await getDb().delete(volProjectTasks).where(eq(volProjectTasks.id, id));
  await log(userId, t.orgId, `Task removed · ${t.title}`, "", { projectId: t.projectId });
  return { ok: true };
}

// ---------- approvals (existing actions table: hash, expiry, audit, approve/deny in chat, sheet or API) ----------
async function requestApproval(userId: string, orgId: string, kind: "vol.project_publish" | "vol.message_send", title: string, payload: Record<string, unknown>, key: string | null) {
  // Inside a workflow run the action carries the run and step, so approving it continues the run.
  const wf = key?.match(/^wfr:([^:]+):([^:]+)/);
  const data = { ...payload, orgId, ...(wf ? { workflowRunId: wf[1], workflowStepId: wf[2] } : {}) };
  const now = new Date(), id = newId("action");
  const row = { id, userId, title: title.slice(0, 500), kind, data, status: "awaiting_review" as const, hash: computeActionHash(userId, kind, data), account: null, result: null, error: null, expiresAt: new Date(now.getTime() + 24 * 3600_000), decidedAt: null, createdAt: now, updatedAt: now };
  await getDb().insert(actions).values(row);
  await getDb().insert(actionAudits).values({ id: newId("aa"), actionId: id, userId, event: "created", idempotencyKey: null, requestHash: row.hash, detail: { kind } } as any);
  await log(userId, orgId, `Approval requested: ${title}`, "Nothing happens until you approve.", { actionId: id }, "awaiting_review");
  return { id, title: row.title, kind, status: row.status, data, hash: row.hash, createdAt: now.toISOString(), expiresAt: row.expiresAt.toISOString() };
}
const projectSnapshot = (p: Project, tasks: Task[]) => ({ projectId: p.id, name: p.name, category: p.category, location: p.location, startsAt: p.startsAt?.toISOString() ?? null, endsAt: p.endsAt?.toISOString() ?? null, volunteersNeeded: p.volunteersNeeded, objective: p.objective, safetyNotes: p.safetyNotes, tasks: tasks.map((t) => `${t.title} (${t.needed})`) });
const tasksOf = (projectId: string) => getDb().select().from(volProjectTasks).where(eq(volProjectTasks.projectId, projectId)).orderBy(asc(volProjectTasks.position), asc(volProjectTasks.createdAt));
export async function requestPublish(userId: string, id: string, key: string | null = null) {
  const { row: p, org } = await own(userId, "project", id, MANAGE);
  await reconcile(p.orgId);
  if (org.verification !== "verified") throw fail("organisation_not_verified", `${org.name} must be verified before a project can be published. Submit the organisation profile for verification in Settings.`, 409);
  const tasks = await tasksOf(id);
  const gaps = [...missingInfo(p), ...(tasks.length ? [] : ["a task plan"])];
  if (gaps.length) throw fail("project_incomplete", `Before publishing, add ${gaps.join(", ")}.`, 422, { missing: gaps });
  if (p.startsAt! < new Date()) throw fail("project_in_past", "The project date has already passed.", 422);
  // Claim the draft first: two clicks must not create two approvals.
  const [claimed] = await getDb().update(volProjects).set({ status: "awaiting_approval", actionId: null, updatedAt: new Date() }).where(and(eq(volProjects.id, id), eq(volProjects.status, "draft"))).returning();
  if (!claimed) throw fail("not_a_draft", `"${p.name}" is ${p.status.replace("_", " ")}, not a draft.`, 409, { actionId: p.actionId });
  try {
    const action = await requestApproval(userId, p.orgId, "vol.project_publish", `Publish project: ${p.name}`, projectSnapshot(claimed, tasks), key);
    await getDb().update(volProjects).set({ actionId: action.id }).where(eq(volProjects.id, id));
    return { action, project: { ...claimed, actionId: action.id } };
  } catch (e) { await getDb().update(volProjects).set({ status: "draft" }).where(eq(volProjects.id, id)); throw e; }
}
// Denied, expired or cancelled approvals put the project/message back to draft (checked on read, no timer needed).
export async function reconcile(orgId: string) {
  for (const t of [volProjects, volMessages]) await getDb().execute(sql`update ${t} t set status = 'draft', action_id = null, updated_at = now() from ${actions} a
    where t.org_id = ${orgId} and t.status = 'awaiting_approval' and a.id = t.action_id and (a.status in ('denied','expired','cancelled','failed') or (a.status = 'awaiting_review' and a.expires_at <= now()))`);
}
export async function setProjectStatus(userId: string, id: string, input: unknown) {
  const b = z.object({ status: z.enum(["in_progress", "completed", "cancelled"]) }).strict().parse(input);
  const { row: p, org } = await own(userId, "project", id, b.status === "in_progress" ? FIELD : MANAGE);
  const from: Record<string, string[]> = { in_progress: ["published"], completed: OPEN, cancelled: ["draft", "awaiting_approval", ...OPEN] };
  if (!from[b.status].includes(p.status)) throw fail("bad_status", `A project that is ${p.status.replace("_", " ")} cannot become ${b.status.replace("_", " ")}.`, 409);
  if (b.status === "completed") {
    const open = (await tasksOf(id)).filter((t) => t.status !== "verified");
    const safety = await getDb().select().from(volFieldUpdates).where(and(eq(volFieldUpdates.projectId, id), inArray(volFieldUpdates.kind, ["safety", "blocker"]), eq(volFieldUpdates.status, "open")));
    if (open.length || safety.length) throw fail("not_verified", `Cannot close yet: ${[open.length && `${open.length} task${open.length > 1 ? "s" : ""} not verified (${open.slice(0, 3).map((t) => t.title).join(", ")})`, safety.length && `${safety.length} open safety or blocker report${safety.length > 1 ? "s" : ""}`].filter(Boolean).join("; ")}.`, 409);
  }
  if (b.status === "cancelled") await cancelPendingAction(p.actionId, "The project was cancelled.");
  const [out] = await getDb().update(volProjects).set({ status: b.status, ...(b.status === "completed" ? { completedAt: new Date() } : {}), updatedAt: new Date() }).where(and(eq(volProjects.id, id), eq(volProjects.status, p.status))).returning();
  if (!out) throw fail("conflict", "The project changed at the same time. Reload and try again.", 409);
  if (b.status === "cancelled") await notify(await participantUsers(id), `${p.name} was cancelled`, "Please do not travel to the site. The organisation will share any follow-up.", { projectId: id });
  await log(userId, org.id, `Project ${b.status.replace("_", " ")} · ${p.name}`, "", { projectId: id });
  return { project: out };
}

// ---------- registration, matching, assignment ----------
const nameOf = async (volunteerId: string) => (await getDb().select().from(volVolunteers).where(eq(volVolunteers.id, volunteerId)).limit(1))[0]!;
export async function setRegistration(userId: string, input: unknown) {
  const b = z.object({ projectId: z.string(), volunteerId: z.string(), status: z.enum(["registered", "confirmed", "waitlisted", "declined"]), note: z.string().trim().max(1000).optional() }).strict().parse(input);
  const { row: p } = await own(userId, "project", b.projectId, MANAGE);
  if (!OPEN.includes(p.status)) throw fail("project_not_open", "Registrations open once the project is published.", 409);
  const v = (await own(userId, "volunteer", b.volunteerId, MANAGE)).row;
  if (v.orgId !== p.orgId) throw missing("Volunteer");
  const row = await getDb().transaction(async (tx) => {
    await tx.select().from(volProjects).where(eq(volProjects.id, p.id)).for("update"); // one confirmation at a time, so the target cannot be passed
    if (b.status === "confirmed" && p.volunteersNeeded) {
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(volRegistrations).where(and(eq(volRegistrations.projectId, p.id), eq(volRegistrations.status, "confirmed"), ne(volRegistrations.volunteerId, v.id)));
      if (n >= p.volunteersNeeded) throw fail("project_full", `All ${p.volunteersNeeded} places are confirmed. Put ${v.name} on the waitlist or raise the target.`, 409);
    }
    return (await tx.insert(volRegistrations).values({ id: newId("vreg"), orgId: p.orgId, ...b }).onConflictDoUpdate({ target: [volRegistrations.projectId, volRegistrations.volunteerId], set: { status: b.status, ...(b.note !== undefined ? { note: b.note } : {}), updatedAt: new Date() } }).returning())[0];
  });
  await notify([v.userId], { confirmed: `You are confirmed for ${p.name}`, waitlisted: `You are on the waitlist for ${p.name}`, declined: `${p.name}: registration not accepted`, registered: `You are registered for ${p.name}` }[b.status], b.note ?? "", { projectId: p.id });
  await log(userId, p.orgId, `Registration ${b.status} · ${v.name}`, p.name, { projectId: p.id });
  return { registration: row };
}
const words = (s: string) => new Set(s.toLowerCase().match(/\p{L}{3,}/gu) ?? []);
// Uses only what volunteers stated themselves. Every point carries its reason, so a person can check the suggestion.
export function scoreMatch(v: Pick<Volunteer, "skills" | "interests" | "availability" | "location">, p: Pick<Project, "name" | "category" | "location" | "startsAt" | "objective">, task: Pick<Task, "title" | "description"> | null, tz: string) {
  let score = 20; const reasons: string[] = [];
  const want = words(`${task ? `${task.title} ${task.description}` : p.objective} ${p.name}`);
  const skill = v.skills.find((s) => [...words(s)].some((w) => [...want].some((x) => x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5)))));
  if (skill) { score += 30; reasons.push(`skill: ${skill}`); }
  const interest = v.interests.find((i) => i.toLowerCase().includes(p.category.toLowerCase().split(" ")[0]) || CATEGORY_WORDS.some(([c, re]) => c === p.category && re.test(i)));
  if (interest) { score += 20; reasons.push(`interest: ${interest}`); }
  if (p.startsAt && v.availability.length) {
    const day = new Intl.DateTimeFormat("en", { weekday: "long", timeZone: tz }).format(p.startsAt).toLowerCase();
    const a = v.availability.join(" ").toLowerCase(), weekend = day === "saturday" || day === "sunday";
    if (/flexible|any/.test(a) || a.includes(day) || a.includes(weekend ? "weekend" : "weekday")) { score += 20; reasons.push(`available: ${v.availability.join(", ")}`); }
    else { score -= 20; reasons.push(`check availability (${v.availability.join(", ")})`); }
  } else reasons.push("availability not stated");
  if (v.location && p.location && [...words(v.location)].some((w) => words(p.location).has(w))) { score += 10; reasons.push(`near ${v.location}`); }
  return { score: Math.max(0, Math.min(100, score)), reason: reasons.join(" · ").slice(0, 300) };
}
export async function matchVolunteers(userId: string, input: unknown) {
  const b = z.object({ projectId: z.string(), taskId: z.string().optional(), limit: z.number().int().min(1).max(50).optional().default(8) }).strict().parse(input);
  const { row: p, org } = await own(userId, "project", b.projectId, FIELD);
  const db = getDb();
  const tasks = await tasksOf(p.id);
  const task = b.taskId ? tasks.find((t) => t.id === b.taskId) ?? null : null;
  if (b.taskId && !task) throw missing("Task");
  const [vols, regs, asg, busy] = await Promise.all([
    db.select().from(volVolunteers).where(and(eq(volVolunteers.orgId, p.orgId), eq(volVolunteers.status, "active"))),
    db.select().from(volRegistrations).where(eq(volRegistrations.projectId, p.id)), db.select().from(volAssignments).where(eq(volAssignments.projectId, p.id)),
    p.startsAt ? db.select({ v: volRegistrations.volunteerId, name: volProjects.name }).from(volRegistrations).innerJoin(volProjects, eq(volProjects.id, volRegistrations.projectId))
      .where(and(eq(volRegistrations.orgId, p.orgId), ne(volProjects.id, p.id), eq(volRegistrations.status, "confirmed"), inArray(volProjects.status, OPEN), sql`${volProjects.startsAt}::date = ${p.startsAt.toISOString()}::date`)) : [],
  ]);
  const out = new Set(regs.filter((r) => ["declined", "withdrawn"].includes(r.status)).map((r) => r.volunteerId));
  for (const a of asg) if (task ? a.taskId === task.id : ["proposed", "accepted"].includes(a.status)) out.add(a.volunteerId);
  const matches = vols.filter((v) => !out.has(v.id)).map((v) => {
    const m = scoreMatch(v, p, task, org.timezone), clash = busy.find((x) => x.v === v.id), reg = regs.find((r) => r.volunteerId === v.id);
    return { volunteerId: v.id, name: v.name, skills: v.skills, availability: v.availability, registration: reg?.status ?? null, score: Math.min(100, clash ? Math.min(m.score, 30) : m.score + (reg?.status === "confirmed" ? 10 : 0)), reason: clash ? `already confirmed for ${clash.name} that day · ${m.reason}` : m.reason };
  }).sort((x, y) => y.score - x.score || x.name.localeCompare(y.name)).slice(0, b.limit);
  const accepted = (t: Task) => asg.filter((a) => a.taskId === t.id && ["accepted", "completed"].includes(a.status)).length;
  return { projectId: p.id, project: p.name, taskId: task?.id ?? null, matches, unfilled: tasks.filter((t) => t.status !== "verified" && accepted(t) < t.needed).map((t) => ({ taskId: t.id, title: t.title, needed: t.needed, accepted: accepted(t), sensitive: t.sensitive })) };
}
// by "agent": sensitive roles stay a suggestion until a coordinator sends them (approval matrix, volunteer_plan.md §6).
export async function assign(userId: string, input: unknown, by: "person" | "agent" = "person") {
  const b = z.object({ taskId: z.string(), volunteerId: z.string(), suggest: z.boolean().optional() }).strict().parse(input);
  const { row: t } = await own(userId, "task", b.taskId, MANAGE);
  const { row: p, org } = await own(userId, "project", t.projectId, MANAGE);
  assertEditable(p);
  const v = (await own(userId, "volunteer", b.volunteerId, MANAGE)).row;
  if (v.orgId !== t.orgId) throw missing("Volunteer");
  if (v.status !== "active") throw fail("volunteer_inactive", `${v.name} is not an active volunteer.`, 409);
  const suggest = b.suggest || (by === "agent" && t.sensitive);
  if (!suggest && !OPEN.includes(p.status)) throw fail("project_not_open", "Publish the project before sending assignments.", 409);
  const [prior] = await getDb().select().from(volAssignments).where(and(eq(volAssignments.taskId, t.id), eq(volAssignments.volunteerId, v.id))).limit(1);
  if (prior && (["proposed", "accepted", "completed"].includes(prior.status) || (prior.status === "suggested" && suggest) || (prior.status === "declined" && by === "agent"))) return { assignment: prior, duplicate: true, volunteer: v.name, task: t.title };
  const status = suggest ? "suggested" : "proposed";
  const [row] = await getDb().insert(volAssignments).values({ id: newId("vasg"), orgId: t.orgId, projectId: t.projectId, taskId: t.id, volunteerId: v.id, status, reason: scoreMatch(v, p, t, org.timezone).reason })
    .onConflictDoUpdate({ target: [volAssignments.taskId, volAssignments.volunteerId], set: { status, respondedBy: null, updatedAt: new Date() } }).returning();
  if (!suggest) await notify([v.userId], `New task offered: ${t.title}`, `${p.name}. Please accept or decline.`, { projectId: p.id });
  await log(userId, t.orgId, `${suggest ? "Assignment suggested" : "Assignment sent"} · ${v.name}`, `${t.title} · ${p.name}`, { projectId: p.id });
  return { assignment: row, duplicate: false, volunteer: v.name, task: t.title, ...(suggest && t.sensitive ? { note: "Sensitive role: a coordinator must send this assignment." } : {}) };
}
async function respond(row: typeof volAssignments.$inferSelect, status: "accepted" | "declined", actor: string) {
  if (row.status !== "proposed" && !(row.status === "accepted" && status === "declined")) throw fail("bad_status", `This assignment is ${row.status}.`, 409);
  return getDb().transaction(async (tx) => {
    const [t] = await tx.select().from(volProjectTasks).where(eq(volProjectTasks.id, row.taskId)).for("update");
    if (status === "accepted") {
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(volAssignments).where(and(eq(volAssignments.taskId, t.id), inArray(volAssignments.status, ["accepted", "completed"]), ne(volAssignments.id, row.id)));
      if (n >= t.needed) throw fail("role_full", `"${t.title}" already has all ${t.needed} people.`, 409);
      if (t.status === "not_started") await tx.update(volProjectTasks).set({ status: "assigned", updatedAt: new Date() }).where(eq(volProjectTasks.id, t.id));
      await tx.insert(volRegistrations).values({ id: newId("vreg"), orgId: row.orgId, projectId: row.projectId, volunteerId: row.volunteerId, status: "registered" }).onConflictDoNothing();
    }
    return { assignment: (await tx.update(volAssignments).set({ status, respondedBy: actor, updatedAt: new Date() }).where(eq(volAssignments.id, row.id)).returning())[0], task: t };
  });
}
export async function setAssignment(userId: string, id: string, input: unknown) {
  const b = z.object({ status: z.enum(["accepted", "declined", "removed"]) }).strict().parse(input); // staff record an answer given in person or by phone
  const { row } = await own(userId, "assignment", id, MANAGE);
  const v = await nameOf(row.volunteerId);
  if (b.status !== "removed" && v.userId && v.userId !== userId) throw fail("answer_is_theirs", `${v.name} has an account and answers this themselves.`, 409);
  const assignment = b.status === "removed" ? (await getDb().update(volAssignments).set({ status: "removed", updatedAt: new Date() }).where(eq(volAssignments.id, id)).returning())[0] : (await respond(row, b.status, userId)).assignment;
  await log(userId, row.orgId, `Assignment ${b.status} · ${v.name}`, b.status === "removed" ? "" : "Recorded by staff for a volunteer without an account.", { projectId: row.projectId });
  return { assignment };
}

// ---------- resources ----------
export async function saveResource(userId: string, id: string | null, input: unknown) {
  const fields = z.object({ name: z.string().trim().min(1).max(200), quantity: z.number().int().min(1).max(10_000_000), unit: z.string().trim().max(40), status: z.enum(["needed", "requested", "promised", "received"]), source: z.string().trim().max(200), owner: z.string().trim().max(200), pledgedValue: z.number().int().min(0).max(2_000_000_000) }).partial();
  if (!id) {
    const b = fields.extend({ projectId: z.string() }).required({ name: true, projectId: true }).strict().parse(input);
    const { row: p } = await own(userId, "project", b.projectId, FIELD);
    assertEditable(p);
    const [row] = await getDb().insert(volResources).values({ ...b, id: newId("vres"), orgId: p.orgId }).returning();
    await log(userId, p.orgId, `Resource added · ${row.name}`, `${row.quantity} ${row.unit}`.trim(), { projectId: p.id });
    return { resource: row };
  }
  const { row: r } = await own(userId, "resource", id, FIELD);
  const b = fields.strict().parse(input);
  const [row] = await getDb().update(volResources).set({ ...b, updatedAt: new Date() }).where(eq(volResources.id, id)).returning();
  await log(userId, r.orgId, `Resource updated · ${row.name}`, `${row.status}${row.source ? ` · ${row.source}` : ""}`, { projectId: r.projectId });
  return { resource: row };
}
export async function deleteResource(userId: string, id: string) {
  const { row } = await own(userId, "resource", id, MANAGE);
  await getDb().delete(volResources).where(eq(volResources.id, id));
  await log(userId, row.orgId, `Resource removed · ${row.name}`, "", { projectId: row.projectId });
  return { ok: true };
}

// ---------- messages (draft -> approval -> one delivery per recipient) ----------
const AUDIENCES = ["all", "registered", "confirmed", "unconfirmed", "selected"] as const;
const messageFields = z.object({
  projectId: z.string().nullable(), kind: z.enum(["recruitment", "reminder", "update", "thanks", "sponsor"]), channel: z.enum(CHANNELS), audience: z.enum(AUDIENCES), recipientIds: z.array(z.string()).max(2000),
  subject: z.string().trim().max(300), body: z.string().trim().max(4000), sendAt: when.nullable(),
}).partial();
// Default texts use only stored project facts, so a draft can never invent details.
export function composeMessage(kind: string, p: Project | null, org: { name: string; timezone: string }) {
  const at = p?.startsAt ? new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: org.timezone }).format(p.startsAt) : "a date to be confirmed";
  const name = p?.name ?? org.name, place = p?.location || "a place to be confirmed";
  const [subject, body] = ({
    recruitment: [`Volunteers needed: ${name}`, `${org.name} is looking for volunteers for ${name} on ${at} at ${place}.${p?.objective ? ` ${p.objective}` : ""} Reply or register if you can take part.`],
    reminder: [`Reminder: ${name}`, `A reminder that ${name} is on ${at} at ${place}.${p?.instructions ? ` ${p.instructions}` : ""} Please tell us if you can no longer come.`],
    thanks: [`Thank you: ${name}`, `Thank you for taking part in ${name}. Please share your feedback; it helps us plan the next project.`],
    sponsor: [`Support request: ${name}`, `${org.name} is preparing ${name} on ${at} at ${place} and is looking for in-kind support.`],
  } as Record<string, string[]>)[kind] ?? [`Update: ${name}`, `Current details for ${name}: ${at}, ${place}.`];
  return { subject, body };
}
export async function saveMessage(userId: string, id: string | null, input: unknown) {
  if (!id) {
    const b = messageFields.extend({ orgId: z.string().optional() }).strict().parse(input);
    const p = b.projectId ? (await own(userId, "project", b.projectId, MANAGE)).row : null;
    const { org } = await access(userId, p?.orgId ?? b.orgId, MANAGE);
    const text = composeMessage(b.kind ?? "update", p, org);
    const { orgId: _o, ...rest } = b;
    const [row] = await getDb().insert(volMessages).values({ ...rest, id: newId("vmsg"), orgId: org.id, createdBy: userId, audience: b.audience ?? (b.recipientIds?.length ? "selected" : p ? "confirmed" : "all"), subject: b.subject || text.subject, body: b.body || text.body }).returning();
    await log(userId, org.id, `Message drafted · ${row.subject}`, `Channel: ${row.channel}`, { projectId: p?.id });
    return { message: row };
  }
  const b = messageFields.strict().parse(input);
  const { row: m } = await own(userId, "message", id, MANAGE);
  if (b.projectId && (await own(userId, "project", b.projectId, MANAGE)).row.orgId !== m.orgId) throw missing("Project");
  if (!["draft", "awaiting_approval"].includes(m.status)) throw fail("message_locked", `This message is ${m.status.replace("_", " ")} and can no longer be changed.`, 409);
  await cancelPendingAction(m.actionId, "The message changed after approval was requested.");
  const [row] = await getDb().update(volMessages).set({ ...b, status: "draft", actionId: null, updatedAt: new Date() }).where(and(eq(volMessages.id, id), inArray(volMessages.status, ["draft", "awaiting_approval"]))).returning();
  if (!row) throw fail("message_locked", "This message was already approved.", 409);
  return { message: row };
}
export async function cancelMessage(userId: string, id: string) {
  const { row: m } = await own(userId, "message", id, MANAGE);
  const [row] = await getDb().update(volMessages).set({ status: "cancelled", updatedAt: new Date() }).where(and(eq(volMessages.id, id), inArray(volMessages.status, ["draft", "awaiting_approval", "scheduled"]))).returning();
  if (!row) throw fail("message_locked", `This message is ${m.status.replace("_", " ")} and cannot be cancelled.`, 409);
  await cancelPendingAction(m.actionId, "The message was cancelled.");
  await log(userId, m.orgId, `Message cancelled · ${m.subject}`);
  return { message: row };
}
// Why a volunteer cannot be reached on a channel; null = allowed. Checked when approval is asked and again at the moment of sending.
export function blockedReason(v: Volunteer, channel: Channel): string | null {
  if (v.status !== "active") return "inactive";
  if (channel === "inapp") return v.userId ? null : "no account";
  if (v.optedOut) return "opted out";
  if (!v.consent?.[channel]) return `no ${channel} consent`;
  const address = channel === "email" ? v.email : channel === "telegram" ? v.telegramChatId : v.phone.replace(/\D/g, "");
  return address ? null : `no ${channel} contact`;
}
async function audienceOf(m: typeof volMessages.$inferSelect) {
  const db = getDb();
  if (["registered", "confirmed", "unconfirmed"].includes(m.audience) && !m.projectId) throw fail("project_required", "Choose a project for this audience.", 422);
  const all = await db.select().from(volVolunteers).where(eq(volVolunteers.orgId, m.orgId));
  if (m.audience === "all") return all;
  if (m.audience === "selected") return all.filter((v) => m.recipientIds.includes(v.id));
  const regs = await db.select().from(volRegistrations).where(eq(volRegistrations.projectId, m.projectId!));
  const asg = await db.select().from(volAssignments).where(eq(volAssignments.projectId, m.projectId!));
  const has = (v: Volunteer, ...s: string[]) => regs.some((r) => r.volunteerId === v.id && s.includes(r.status));
  if (m.audience === "registered") return all.filter((v) => has(v, "registered", "confirmed"));
  if (m.audience === "confirmed") return all.filter((v) => has(v, "confirmed"));
  return all.filter((v) => has(v, "registered") || (!has(v, "withdrawn", "declined") && asg.some((a) => a.volunteerId === v.id && a.status === "proposed")));
}
const messageSnapshot = (m: typeof volMessages.$inferSelect) => ({ messageId: m.id, channel: m.channel, messageKind: m.kind, audience: m.audience, subject: m.subject, body: m.body, sendAt: m.sendAt?.toISOString() ?? null, recipientIds: m.recipientIds });
export async function requestSend(userId: string, id: string, key: string | null = null) {
  const { row: m, org } = await own(userId, "message", id, MANAGE);
  await reconcile(m.orgId);
  if (["recruitment", "sponsor"].includes(m.kind) && org.verification !== "verified") throw fail("organisation_not_verified", `${org.name} must be verified before recruiting or asking for support.`, 409);
  const channel = m.channel as Channel;
  const people = await audienceOf(m);
  const ok = people.filter((v) => !blockedReason(v, channel)), skipped = people.filter((v) => blockedReason(v, channel)).map((v) => ({ name: v.name, reason: blockedReason(v, channel)! }));
  if (!ok.length) throw fail("no_recipients", people.length ? `Nobody in this audience can be contacted by ${channel}: ${[...new Set(skipped.map((s) => s.reason))].join(", ")}.` : "This audience is empty.", 422, { skipped: skipped.slice(0, 50) });
  const [claimed] = await getDb().update(volMessages).set({ status: "awaiting_approval", actionId: null, recipientIds: ok.map((v) => v.id), updatedAt: new Date() }).where(and(eq(volMessages.id, id), eq(volMessages.status, "draft"))).returning();
  if (!claimed) throw fail("not_a_draft", `This message is ${m.status.replace("_", " ")}, not a draft.`, 409, { actionId: m.actionId });
  try {
    const action = await requestApproval(userId, m.orgId, "vol.message_send", `Send ${channel === "inapp" ? "in-app" : channel} message to ${ok.length} ${ok.length === 1 ? "person" : "people"}: ${m.subject}`, { ...messageSnapshot(claimed), recipientNames: ok.slice(0, 50).map((v) => v.name), skipped: skipped.slice(0, 50) }, key);
    await getDb().update(volMessages).set({ actionId: action.id }).where(eq(volMessages.id, id));
    return { action, message: { ...claimed, actionId: action.id }, recipients: ok.length, skipped };
  } catch (e) { await getDb().update(volMessages).set({ status: "draft" }).where(eq(volMessages.id, id)); throw e; }
}

// ---------- approved actions (called from lib/executors.ts after hash + expiry checks) ----------
const same = (a: unknown, b: any) => Object.entries(a as object).every(([k, v]) => JSON.stringify(v) === JSON.stringify(b?.[k]));
export async function executeVolAction(action: { id: string; kind: string; data: Record<string, any> }, userId: string): Promise<{ status: "succeeded" | "failed"; result: string; metadata: Record<string, unknown> }> {
  const no = (result: string) => ({ status: "failed" as const, result, metadata: { outcome: "failed", delivery: "not_applicable" } });
  try {
    if (action.kind === "vol.project_publish") {
      const { row: p, org } = await own(userId, "project", String(action.data.projectId), MANAGE); // role is checked again: it may have changed since the request
      if (p.actionId !== action.id || p.status !== "awaiting_approval") return no("The project changed after approval was requested. Ask for approval again.");
      if (org.verification !== "verified") return no("The organisation is no longer verified.");
      if (!same(projectSnapshot(p, await tasksOf(p.id)), action.data)) return no("The plan changed after approval was requested. Ask for approval again.");
      const [out] = await getDb().update(volProjects).set({ status: "published", publishedAt: new Date(), updatedAt: new Date() }).where(and(eq(volProjects.id, p.id), eq(volProjects.status, "awaiting_approval"), eq(volProjects.actionId, action.id))).returning();
      if (!out) return no("The project changed at the same time.");
      await log(userId, p.orgId, `Project published · ${p.name}`, "Volunteers can now register.", { projectId: p.id, actionId: action.id });
      return { status: "succeeded", result: `"${p.name}" is published. Volunteers can now register.`, metadata: { projectId: p.id } };
    }
    const { row: m } = await own(userId, "message", String(action.data.messageId), MANAGE);
    if (m.actionId !== action.id || m.status !== "awaiting_approval" || !same(messageSnapshot(m), action.data)) return no("The message changed after approval was requested. Ask for approval again.");
    const { enqueueJob } = await import("./jobs.js");
    const [out] = await getDb().update(volMessages).set({ status: "scheduled", updatedAt: new Date() }).where(and(eq(volMessages.id, m.id), eq(volMessages.status, "awaiting_approval"), eq(volMessages.actionId, action.id))).returning();
    if (!out) return no("The message changed at the same time.");
    await enqueueJob({ userId, kind: "vol.message_send", payload: { messageId: m.id }, idempotencyKey: `vol-message:${m.id}:${action.id}`, maxAttempts: 3, runAfter: m.sendAt && m.sendAt > new Date() ? m.sendAt : undefined });
    return { status: "succeeded", result: `Approved. Queued for ${m.recipientIds.length} recipient(s)${m.sendAt && m.sendAt > new Date() ? ` at ${m.sendAt.toISOString()}` : ""}. The delivery result per person is on the message.`, metadata: { messageId: m.id, delivery: "queued" } };
  } catch (e: any) { return no(e?.message || String(e)); }
}
const FOOTER: Record<Channel, string> = { inapp: "", email: "To stop these emails, change your contact preferences in Volunteer Agent or tell the organisation.", whatsapp: "Reply STOP to opt out.", telegram: "Reply STOP to opt out.", sms: "Reply STOP to opt out." };
async function deliver(m: typeof volMessages.$inferSelect, v: Volunteer, org: { name: string }, deliveryId: string, senderId: string): Promise<{ status: string; result: string }> {
  const channel = m.channel as Channel;
  if (channel === "inapp") { await notify([v.userId], m.subject || org.name, m.body, { messageId: m.id, projectId: m.projectId }); return { status: "delivered", result: "Shown in the app" }; }
  const t = await import("./re-lead-tools.js"); // shared provider adapters (Meta, Telegram, Twilio)
  const text = `${m.body}\n\n${org.name}. ${FOOTER[channel]}`;
  const phone = v.phone.replace(/\D/g, "");
  // The Gmail executor reports a missing connection as "outcome_unknown"; nothing was sent in that case, so say so.
  const map = (r: { status: string; result: string }) => ({ status: r.status === "succeeded" ? "accepted" : /not configured|not connected/i.test(r.result) ? "not_configured" : r.status, result: r.result });
  // shortcut: WhatsApp free text only reaches people inside Meta's 24-hour window; add approved templates when a WhatsApp number is connected.
  if (channel === "whatsapp") return t.whatsappConfigured() ? map(await t.sendWhatsapp(phone, text)) : { status: "not_configured", result: "WhatsApp is not connected; nothing was sent." };
  if (channel === "telegram") return t.telegramConfigured() ? map(await t.sendTelegram(v.telegramChatId, text)) : { status: "not_configured", result: "Telegram is not connected; nothing was sent." };
  if (channel === "sms") return t.twilioConfigured() ? map(await t.sendSms(`+${phone}`, text)) : { status: "not_configured", result: "SMS is not connected; nothing was sent." };
  // Email goes through the existing Gmail executor, which needs an action row for its receipt.
  const { executeApprovedAction } = await import("./executors.js");
  const id = `action_${deliveryId}`, now = new Date(), data = { to: [v.email], cc: [], bcc: [], subject: m.subject, body: text, source: "vol.message_send", messageId: m.id, parentActionId: m.actionId };
  await getDb().insert(actions).values({ id, userId: senderId, title: `Volunteer email: ${v.name}`, kind: "email.send", data, status: "executing", hash: computeActionHash(senderId, "email.send", data), account: null, result: null, error: null, expiresAt: new Date(now.getTime() + 24 * 3600_000), decidedAt: now, createdAt: now, updatedAt: now });
  let out: { status: string; result: string };
  try { out = await executeApprovedAction({ id, kind: "email.send", data, title: `Volunteer email: ${v.name}` }, senderId, { idempotencyKey: `action:${id}:execute` }); }
  catch (e: any) { out = { status: ["composio_not_configured", "connection_required", "provider_not_connected"].includes(e?.code) ? "not_configured" : "failed", result: e?.message || "Email was not sent" }; } // the executor throws only before it contacts the provider
  await getDb().update(actions).set({ status: out.status === "succeeded" || out.status === "outcome_unknown" ? out.status : "failed", result: out.result, updatedAt: new Date() } as any).where(eq(actions.id, id));
  return map(out);
}
export async function runMessageJob(job: { payload?: any; userId?: string | null }) {
  const db = getDb(), id = String(job.payload?.messageId ?? "");
  const [m] = await db.update(volMessages).set({ status: "sending", updatedAt: new Date() }).where(and(eq(volMessages.id, id), inArray(volMessages.status, ["scheduled", "sending"]))).returning();
  if (!m) return { skipped: true, reason: "message is not scheduled" };
  const [org] = await db.select().from(volOrganizations).where(eq(volOrganizations.id, m.orgId)).limit(1);
  const [p] = m.projectId ? await db.select().from(volProjects).where(eq(volProjects.id, m.projectId)).limit(1) : [];
  if (p?.status === "cancelled" && m.kind !== "update") { await db.update(volMessages).set({ status: "cancelled", updatedAt: new Date() }).where(eq(volMessages.id, id)); return { skipped: true, reason: "project cancelled" }; }
  for (const volunteerId of m.recipientIds) {
    const deliveryId = newId("vdel");
    const [claim] = await db.insert(volMessageDeliveries).values({ id: deliveryId, messageId: id, recipient: volunteerId, status: "sending" }).onConflictDoNothing().returning();
    if (!claim) { // an earlier attempt already handled this person; if it was cut off mid-send we do not know, and never send twice
      await db.update(volMessageDeliveries).set({ status: "outcome_unknown", result: "Interrupted while sending; not sent again.", updatedAt: new Date() }).where(and(eq(volMessageDeliveries.messageId, id), eq(volMessageDeliveries.recipient, volunteerId), eq(volMessageDeliveries.status, "sending")));
      continue;
    }
    const [v] = await db.select().from(volVolunteers).where(eq(volVolunteers.id, volunteerId)).limit(1);
    const blocked = v ? blockedReason(v, m.channel as Channel) : "volunteer removed";
    const out = blocked ? { status: "blocked", result: `Not sent: ${blocked}` } : await deliver(m, v, org, deliveryId, m.createdBy ?? String(job.userId)).catch((e: any) => ({ status: "outcome_unknown", result: e?.message || String(e) }));
    await db.update(volMessageDeliveries).set({ ...out, updatedAt: new Date() }).where(eq(volMessageDeliveries.id, deliveryId));
  }
  const rows = await db.select().from(volMessageDeliveries).where(eq(volMessageDeliveries.messageId, id));
  const good = rows.filter((r) => ["accepted", "delivered"].includes(r.status)).length;
  const status = good === rows.length ? "sent" : good ? "partly_sent" : rows.every((r) => r.status === "not_configured") ? "not_configured" : rows.some((r) => r.status === "outcome_unknown") ? "outcome_unknown" : "failed";
  await db.update(volMessages).set({ status, sentAt: good ? new Date() : null, updatedAt: new Date() }).where(eq(volMessages.id, id));
  await log(String(m.createdBy ?? job.userId), m.orgId, `Message ${status.replace("_", " ")} · ${m.subject}`, `${good} of ${rows.length} accepted on ${m.channel}`, { projectId: m.projectId ?? undefined }, good ? "done" : "attention");
  return { status, accepted: good, total: rows.length };
}

// ---------- field work: attendance, updates, evidence ----------
async function checkOpen(p: Project) { if (!OPEN.includes(p.status)) throw fail("project_not_open", `"${p.name}" is ${p.status.replace("_", " ")}.`, 409); }
async function recordAttendance(p: Project, volunteerId: string, out: boolean, confirmedBy: string | null) {
  await checkOpen(p);
  const db = getDb(), now = new Date();
  if (!out) {
    const [row] = await db.insert(volAttendance).values({ id: newId("vatt"), orgId: p.orgId, projectId: p.id, volunteerId, checkedInAt: now, confirmedBy }).onConflictDoUpdate({ target: [volAttendance.projectId, volAttendance.volunteerId], set: { ...(confirmedBy ? { confirmedBy } : {}), updatedAt: now } }).returning();
    return row;
  }
  const [row] = await db.select().from(volAttendance).where(and(eq(volAttendance.projectId, p.id), eq(volAttendance.volunteerId, volunteerId))).limit(1);
  if (!row) throw fail("not_checked_in", "Check in first.", 409);
  if (row.checkedOutAt) return row;
  return (await db.update(volAttendance).set({ checkedOutAt: now, minutes: Math.max(0, Math.round((now.getTime() - row.checkedInAt.getTime()) / 60_000)), ...(confirmedBy ? { confirmedBy } : {}), updatedAt: now }).where(eq(volAttendance.id, row.id)).returning())[0];
}
export async function staffAttendance(userId: string, input: unknown) {
  const b = z.object({ projectId: z.string(), volunteerId: z.string(), out: z.boolean().optional().default(false), minutes: z.number().int().min(0).max(24 * 60 * 14).optional() }).strict().parse(input);
  const { row: p } = await own(userId, "project", b.projectId, FIELD);
  const v = (await own(userId, "volunteer", b.volunteerId, FIELD)).row;
  if (v.orgId !== p.orgId) throw missing("Volunteer");
  if (v.userId === userId) throw fail("self_confirm", "Someone else has to confirm your own attendance.", 403);
  let row = await recordAttendance(p, v.id, b.out, userId);
  if (b.minutes !== undefined) row = (await getDb().update(volAttendance).set({ minutes: b.minutes, checkedOutAt: row.checkedOutAt ?? new Date(), confirmedBy: userId, updatedAt: new Date() }).where(eq(volAttendance.id, row.id)).returning())[0];
  await log(userId, p.orgId, `${b.out || b.minutes !== undefined ? "Checked out" : "Checked in"} · ${v.name}`, p.name, { projectId: p.id });
  return { attendance: row };
}
async function addUpdate(userId: string, p: Project, b: { kind: string; body: string; taskId?: string }) {
  await checkOpen(p);
  if (b.taskId) await taskIn(p, b.taskId);
  const [u] = await getDb().select().from(users).where(eq(users.id, userId)).limit(1);
  const [row] = await getDb().insert(volFieldUpdates).values({ id: newId("vupd"), orgId: p.orgId, projectId: p.id, taskId: b.taskId ?? null, kind: b.kind, body: b.body, status: b.kind === "update" ? "resolved" : "open", author: u?.name ?? "", createdBy: userId }).returning();
  if (b.kind === "blocker" && b.taskId) await getDb().update(volProjectTasks).set({ status: "blocked", updatedAt: new Date() }).where(and(eq(volProjectTasks.id, b.taskId), inArray(volProjectTasks.status, ["not_started", "assigned", "in_progress"])));
  // Safety is never handled automatically: people are told, and only a person can close it.
  if (b.kind !== "update") await notify(await managersOf(p.orgId, FIELD), b.kind === "safety" ? `Safety report: ${p.name}` : `Blocked: ${p.name}`, b.body, { projectId: p.id, urgent: b.kind === "safety" });
  await log(userId, p.orgId, `${{ safety: "Safety report", blocker: "Blocker reported", update: "Field update" }[b.kind]} · ${p.name}`, b.body, { projectId: p.id }, b.kind === "update" ? "done" : "attention");
  return row;
}
const taskIn = async (p: Project, taskId: string) => { const [t] = await getDb().select().from(volProjectTasks).where(and(eq(volProjectTasks.id, taskId), eq(volProjectTasks.projectId, p.id))).limit(1); if (!t) throw missing("Task"); return t; };
const updateShape = z.object({ projectId: z.string(), taskId: z.string().optional(), kind: z.enum(["update", "blocker", "safety"]).optional().default("update"), body: z.string().trim().min(2).max(4000) }).strict();
export async function fieldUpdate(userId: string, input: unknown) { const b = updateShape.parse(input); return { update: await addUpdate(userId, (await own(userId, "project", b.projectId, FIELD)).row, b) }; }
export async function resolveUpdate(userId: string, id: string, input: unknown) {
  const b = z.object({ resolution: z.string().trim().min(2).max(2000) }).strict().parse(input);
  const { row: u, role } = await own(userId, "update", id, FIELD);
  if (u.kind === "safety" && role === "leader") throw fail("forbidden", "A coordinator has to close a safety report.", 403);
  const [row] = await getDb().update(volFieldUpdates).set({ status: "resolved", resolution: b.resolution, resolvedBy: userId, updatedAt: new Date() }).where(eq(volFieldUpdates.id, id)).returning();
  if (u.taskId) await getDb().update(volProjectTasks).set({ status: "in_progress", updatedAt: new Date() }).where(and(eq(volProjectTasks.id, u.taskId), eq(volProjectTasks.status, "blocked")));
  await log(userId, u.orgId, `${u.kind === "safety" ? "Safety report" : "Blocker"} resolved`, b.resolution, { projectId: u.projectId });
  return { update: row };
}
const evidenceShape = z.object({ projectId: z.string(), taskId: z.string().optional(), kind: z.enum(["photo", "document", "checklist", "confirmation", "quantity"]).optional().default("confirmation"), note: z.string().trim().max(4000).optional().default(""), quantity: z.number().int().min(0).max(1_000_000_000).optional(), unit: z.string().trim().max(60).optional().default(""), fileId: z.string().optional() }).strict()
  .refine((v) => v.note || v.fileId || v.quantity !== undefined, { message: "Add a note, a file or a quantity" });
async function addEvidence(userId: string, p: Project, b: z.infer<typeof evidenceShape>) {
  await checkOpen(p);
  const task = b.taskId ? await taskIn(p, b.taskId) : null;
  if (task?.status === "verified") throw fail("task_verified", "This task is already verified.", 409);
  if (b.fileId && !(await getDb().select({ id: files.id }).from(files).where(and(eq(files.id, b.fileId), eq(files.userId, userId))).limit(1)).length) throw missing("File"); // only your own upload
  const [u] = await getDb().select().from(users).where(eq(users.id, userId)).limit(1);
  const [row] = await getDb().insert(volEvidence).values({ ...b, id: newId("vevd"), orgId: p.orgId, taskId: b.taskId ?? null, submittedBy: userId, submitterName: u?.name ?? "" }).returning();
  // A report is not a verified result: it moves the task to "reported" and waits for a person.
  if (task) await getDb().update(volProjectTasks).set({ status: "reported_complete", updatedAt: new Date() }).where(eq(volProjectTasks.id, task.id));
  await notify((await managersOf(p.orgId, FIELD)).filter((x) => x !== userId), `Evidence to review: ${p.name}`, task?.title ?? b.note, { projectId: p.id });
  await log(userId, p.orgId, `Completion reported · ${task?.title ?? p.name}`, "Waiting for review.", { projectId: p.id }, "awaiting_review");
  return row;
}
export async function submitEvidence(userId: string, input: unknown) { const b = evidenceShape.parse(input); return { evidence: await addEvidence(userId, (await own(userId, "project", b.projectId, FIELD)).row, b) }; }
export async function reviewEvidence(userId: string, id: string, input: unknown) {
  const b = z.object({ decision: z.enum(["verified", "clarification"]), note: z.string().trim().max(2000).optional().default("") }).strict().parse(input);
  const { row: e, role } = await own(userId, "evidence", id, FIELD);
  if (e.submittedBy === userId && role === "leader") throw fail("self_verify", "Someone else has to verify the evidence you submitted.", 403);
  if (b.decision === "clarification" && !b.note) throw fail("note_required", "Say what is missing.", 422);
  const { row: p } = await own(userId, "project", e.projectId, FIELD);
  assertEditable(p);
  const note = [e.submittedBy === userId ? "Verified by the person who submitted it." : "", b.note].filter(Boolean).join(" ");
  const row = await getDb().transaction(async (tx) => {
    const [r] = await tx.update(volEvidence).set({ status: b.decision, reviewNote: note, reviewedBy: userId, reviewedAt: new Date(), updatedAt: new Date() }).where(and(eq(volEvidence.id, id), ne(volEvidence.status, "verified"))).returning();
    if (!r) throw fail("already_verified", "This evidence is already verified.", 409);
    if (e.taskId) await tx.update(volProjectTasks).set(b.decision === "verified" ? { status: "verified", verifiedBy: userId, verifiedAt: new Date(), updatedAt: new Date() } : { status: "in_progress", updatedAt: new Date() }).where(and(eq(volProjectTasks.id, e.taskId), eq(volProjectTasks.status, "reported_complete")));
    return r;
  });
  if (e.submittedBy !== userId) await notify([e.submittedBy], b.decision === "verified" ? "Your work was verified" : "More information needed", b.note || p.name, { projectId: p.id });
  await log(userId, e.orgId, `Evidence ${b.decision === "verified" ? "verified" : "sent back"} · ${p.name}`, note, { projectId: p.id });
  return { evidence: row };
}
export async function evidenceFile(userId: string, id: string) {
  const [e] = await getDb().select().from(volEvidence).where(eq(volEvidence.id, id)).limit(1);
  if (!e?.fileId) throw missing("File");
  if (e.submittedBy !== userId) await access(userId, e.orgId, FIELD).catch(() => { throw missing("File"); });
  const [f] = await getDb().select().from(files).where(eq(files.id, e.fileId)).limit(1);
  if (!f) throw missing("File");
  return f;
}

// ---------- reports ----------
export async function projectFacts(projectId: string) {
  const db = getDb();
  const [[p], tasks, regs, asg, res, att, ups, evd, fb] = await Promise.all([
    db.select().from(volProjects).where(eq(volProjects.id, projectId)), tasksOf(projectId), db.select().from(volRegistrations).where(eq(volRegistrations.projectId, projectId)),
    db.select().from(volAssignments).where(eq(volAssignments.projectId, projectId)), db.select().from(volResources).where(eq(volResources.projectId, projectId)), db.select().from(volAttendance).where(eq(volAttendance.projectId, projectId)),
    db.select().from(volFieldUpdates).where(eq(volFieldUpdates.projectId, projectId)), db.select().from(volEvidence).where(eq(volEvidence.projectId, projectId)), db.select().from(volFeedback).where(eq(volFeedback.projectId, projectId)),
  ]);
  const hours = (rows: typeof att) => Math.round(rows.reduce((a, r) => a + r.minutes, 0) / 6) / 10;
  const sums = (rows: typeof evd) => { const o: Record<string, number> = {}; for (const e of rows) if (e.quantity != null) o[e.unit || "items"] = (o[e.unit || "items"] ?? 0) + e.quantity; return o; };
  const seen = att.filter((a) => a.confirmedBy), done = tasks.filter((t) => t.status === "verified");
  return {
    project: { id: p.id, name: p.name, status: p.status, category: p.category, location: p.location, startsAt: p.startsAt?.toISOString() ?? null, outcomeTarget: p.outcomeTarget },
    planned: { volunteers: p.volunteersNeeded, tasks: tasks.length, roles: tasks.reduce((a, t) => a + t.needed, 0) },
    reported: { registered: regs.filter((r) => ["registered", "confirmed", "waitlisted"].includes(r.status)).length, confirmed: regs.filter((r) => r.status === "confirmed").length, accepted: asg.filter((a) => ["accepted", "completed"].includes(a.status)).length, attended: att.length, hours: hours(att), tasksReported: tasks.filter((t) => ["reported_complete", "verified"].includes(t.status)).length, quantities: sums(evd) },
    verified: { attended: seen.length, hours: hours(seen), tasks: done.length, evidence: evd.filter((e) => e.status === "verified").length, quantities: sums(evd.filter((e) => e.status === "verified")) },
    resources: { total: res.length, received: res.filter((r) => r.status === "received").length, missing: res.filter((r) => r.status !== "received").map((r) => r.name) },
    feedback: { count: fb.length, average: fb.length ? Math.round((10 * fb.reduce((a, f) => a + f.rating, 0)) / fb.length) / 10 : null, wouldReturn: fb.filter((f) => f.wouldReturn).length, comments: fb.map((f) => f.comment).filter(Boolean).slice(0, 10) },
    open: { tasks: tasks.filter((t) => t.status !== "verified").map((t) => ({ id: t.id, title: t.title, status: t.status })), issues: ups.filter((u) => u.status === "open").map((u) => ({ kind: u.kind, body: u.body })) },
  };
}
export async function createReport(userId: string, projectId: string) {
  const { row: p } = await own(userId, "project", projectId, FIELD);
  const f = await projectFacts(projectId), q = Object.entries(f.verified.quantities).map(([u, n]) => `${n} ${u}`).join(", ");
  const pending = f.reported.tasksReported - f.verified.tasks;
  const summary = [
    `${p.name}${p.location ? `, ${p.location}` : ""}: ${f.verified.tasks} of ${f.planned.tasks} tasks verified.`,
    `${f.verified.attended} volunteers attended with confirmed attendance, giving ${f.verified.hours} confirmed hours (target ${f.planned.volunteers} volunteers).`,
    q ? `Verified results: ${q}.` : "No measured results have been verified yet.",
    pending > 0 ? `${pending} reported task(s) still wait for verification and are not counted as results.` : "",
    f.open.issues.length ? `${f.open.issues.length} issue(s) are still open.` : "",
    f.feedback.count ? `Volunteer feedback: ${f.feedback.average}/5 from ${f.feedback.count} response(s).` : "",
  ].filter(Boolean).join(" ");
  const [row] = await getDb().insert(volReports).values({ id: newId("vrpt"), orgId: p.orgId, projectId, summary, data: f, createdBy: userId }).returning();
  await log(userId, p.orgId, `Impact report created · ${p.name}`, "Built from stored evidence.", { projectId });
  return { report: row };
}

// ---------- everything the dashboard shows ----------
export async function workspace(userId: string, orgId?: string) {
  const { org, role } = await access(userId, orgId);
  await reconcile(org.id);
  const db = getDb();
  const all = <T extends { orgId: any; createdAt: any }>(t: T, limit = 2000): Promise<any[]> => db.select().from(t as any).where(eq(t.orgId, org.id)).orderBy(desc(t.createdAt)).limit(limit);
  const [organizations, members, volunteers, projects, tasks, registrations, assignments, resources, messages, attendance, updates, evidence, feedback, reports, activity] = await Promise.all([
    db.select({ id: volOrganizations.id, name: volOrganizations.name, role: volOrgMembers.role }).from(volOrgMembers).innerJoin(volOrganizations, eq(volOrganizations.id, volOrgMembers.orgId)).where(eq(volOrgMembers.userId, userId)).orderBy(asc(volOrgMembers.createdAt)),
    db.select({ id: volOrgMembers.id, userId: volOrgMembers.userId, role: volOrgMembers.role, name: users.name, email: users.email }).from(volOrgMembers).innerJoin(users, eq(users.id, volOrgMembers.userId)).where(eq(volOrgMembers.orgId, org.id)).orderBy(asc(volOrgMembers.createdAt)),
    all(volVolunteers) as Promise<Volunteer[]>, all(volProjects, 500) as Promise<Project[]>,
    db.select().from(volProjectTasks).where(eq(volProjectTasks.orgId, org.id)).orderBy(asc(volProjectTasks.position), asc(volProjectTasks.createdAt)).limit(5000),
    all(volRegistrations, 10_000) as Promise<(typeof volRegistrations.$inferSelect)[]>, all(volAssignments, 10_000) as Promise<(typeof volAssignments.$inferSelect)[]>, all(volResources) as Promise<(typeof volResources.$inferSelect)[]>,
    all(volMessages, 200) as Promise<(typeof volMessages.$inferSelect)[]>, all(volAttendance, 10_000) as Promise<(typeof volAttendance.$inferSelect)[]>, all(volFieldUpdates, 500) as Promise<(typeof volFieldUpdates.$inferSelect)[]>,
    all(volEvidence, 1000) as Promise<(typeof volEvidence.$inferSelect)[]>, all(volFeedback, 1000) as Promise<(typeof volFeedback.$inferSelect)[]>, all(volReports, 100) as Promise<(typeof volReports.$inferSelect)[]>,
    db.select({ id: activityEntries.id, title: activityEntries.title, detail: activityEntries.detail, status: activityEntries.status, metadata: activityEntries.metadata, createdAt: activityEntries.createdAt, by: users.name }).from(activityEntries).innerJoin(users, eq(users.id, activityEntries.userId)).where(sql`${activityEntries.metadata}->>'volOrgId' = ${org.id}`).orderBy(desc(activityEntries.createdAt)).limit(60),
  ]);
  const deliveries = messages.length ? await db.select().from(volMessageDeliveries).where(inArray(volMessageDeliveries.messageId, messages.map((m) => m.id))) : [];
  const viewer = role === "viewer"; // viewers see the work, not people's contact details or messages
  const open = projects.filter((p) => OPEN.includes(p.status)), ids = new Set(open.map((p) => p.id));
  const approvals = projects.filter((p) => p.status === "awaiting_approval").length + messages.filter((m) => m.status === "awaiting_approval").length;
  const review = evidence.filter((e) => e.status === "submitted").length, issues = updates.filter((u) => u.status === "open" && u.kind !== "update").length, pendingTasks = tasks.filter((t) => ids.has(t.projectId) && t.status !== "verified").length;
  return {
    organizations, organization: org, role,
    summary: { activeProjects: open.length, volunteers: volunteers.filter((v) => v.status === "active").length, availableVolunteers: volunteers.filter((v) => v.status === "active" && !assignments.some((a) => a.volunteerId === v.id && ids.has(a.projectId) && ["proposed", "accepted"].includes(a.status))).length, pendingTasks, verifiedTasks: tasks.filter((t) => t.status === "verified").length, confirmedHours: Math.round(attendance.filter((a) => a.confirmedBy).reduce((s, a) => s + a.minutes, 0) / 6) / 10, approvals, review, issues, attention: approvals + review + issues },
    members: viewer ? members.map((m) => ({ ...m, email: "" })) : members,
    volunteers: viewer ? volunteers.map((v) => ({ ...v, email: "", phone: "", telegramChatId: "", notes: "" })) : volunteers.map((v) => ({ ...v, telegramChatId: v.telegramChatId ? "linked" : "" })),
    projects, tasks, registrations, assignments, resources, messages: viewer ? [] : messages, deliveries: viewer ? [] : deliveries, attendance, updates, evidence, feedback, reports, activity: viewer ? [] : activity,
  };
}
export async function publicProjects() {
  const rows = await getDb().select({ id: volProjects.id, name: volProjects.name, category: volProjects.category, objective: volProjects.objective, location: volProjects.location, startsAt: volProjects.startsAt, endsAt: volProjects.endsAt, volunteersNeeded: volProjects.volunteersNeeded, organization: volOrganizations.name, confirmed: sql<number>`(select count(*)::int from ${volRegistrations} r where r.project_id = ${volProjects.id} and r.status = 'confirmed')` })
    .from(volProjects).innerJoin(volOrganizations, eq(volOrganizations.id, volProjects.orgId)).where(and(inArray(volProjects.status, OPEN), eq(volOrganizations.verification, "verified"), sql`coalesce(${volProjects.endsAt}, ${volProjects.startsAt} + interval '1 day') > now()`)).orderBy(asc(volProjects.startsAt)).limit(100);
  return { projects: rows };
}

// ---------- the volunteer's own side ----------
export async function me(userId: string) {
  const db = getDb();
  const profiles = await db.select({ profile: volVolunteers, organization: volOrganizations.name }).from(volVolunteers).innerJoin(volOrganizations, eq(volOrganizations.id, volVolunteers.orgId)).where(eq(volVolunteers.userId, userId));
  const memberships = await db.select({ orgId: volOrgMembers.orgId, role: volOrgMembers.role }).from(volOrgMembers).where(eq(volOrgMembers.userId, userId));
  const ids = profiles.map((p) => p.profile.id);
  const opportunities = (await publicProjects()).projects;
  if (!ids.length) return { memberships, profiles: [], opportunities, registrations: [], assignments: [], attendance: [], evidence: [], feedback: [] };
  const project = { id: volProjects.id, name: volProjects.name, category: volProjects.category, location: volProjects.location, startsAt: volProjects.startsAt, endsAt: volProjects.endsAt, status: volProjects.status, instructions: volProjects.instructions, safetyNotes: volProjects.safetyNotes };
  const task = { id: volProjectTasks.id, title: volProjectTasks.title, description: volProjectTasks.description, status: volProjectTasks.status, dueAt: volProjectTasks.dueAt };
  const [registrations, assignments, attendance, evidence, feedback] = await Promise.all([
    db.select({ registration: volRegistrations, project, organization: volOrganizations.name }).from(volRegistrations).innerJoin(volProjects, eq(volProjects.id, volRegistrations.projectId)).innerJoin(volOrganizations, eq(volOrganizations.id, volProjects.orgId)).where(inArray(volRegistrations.volunteerId, ids)).orderBy(desc(volProjects.startsAt)),
    db.select({ assignment: volAssignments, task, project }).from(volAssignments).innerJoin(volProjectTasks, eq(volProjectTasks.id, volAssignments.taskId)).innerJoin(volProjects, eq(volProjects.id, volAssignments.projectId)).where(and(inArray(volAssignments.volunteerId, ids), inArray(volAssignments.status, ["proposed", "accepted", "declined", "completed"]))).orderBy(desc(volAssignments.createdAt)),
    db.select().from(volAttendance).where(inArray(volAttendance.volunteerId, ids)), db.select().from(volEvidence).where(eq(volEvidence.submittedBy, userId)).orderBy(desc(volEvidence.createdAt)).limit(100), db.select().from(volFeedback).where(inArray(volFeedback.volunteerId, ids)),
  ]);
  const { telegramLink } = await import("./re-lead-tools.js");
  return { memberships, profiles: profiles.map((p) => { const { notes: _n, telegramChatId, ...profile } = p.profile; return { ...profile, organization: p.organization, telegramLinked: Boolean(telegramChatId), telegramLink: telegramLink("v", p.profile.id) }; }), opportunities, registrations, assignments, attendance, evidence, feedback };
}
// The volunteer row of this account in the project's organisation, only while the person takes part.
async function mine(userId: string, projectId: string, taking = true) {
  const db = getDb();
  const [p] = await db.select().from(volProjects).where(eq(volProjects.id, projectId)).limit(1);
  const [v] = p ? await db.select().from(volVolunteers).where(and(eq(volVolunteers.orgId, p.orgId), eq(volVolunteers.userId, userId))).limit(1) : [];
  if (!p || !v) throw missing("Project");
  if (taking && !(await db.select({ id: volRegistrations.id }).from(volRegistrations).where(and(eq(volRegistrations.projectId, p.id), eq(volRegistrations.volunteerId, v.id), eq(volRegistrations.status, "confirmed"))).limit(1)).length
    && !(await db.select({ id: volAssignments.id }).from(volAssignments).where(and(eq(volAssignments.projectId, p.id), eq(volAssignments.volunteerId, v.id), eq(volAssignments.status, "accepted"))).limit(1)).length)
    throw fail("not_confirmed", "You can do this once your place is confirmed.", 403);
  return { p, v };
}
const myProfile = z.object({ ...profileFields, optedOut: z.boolean() }).partial();
export async function meRegister(userId: string, input: unknown) {
  const b = myProfile.extend({ projectId: z.string(), note: z.string().trim().max(1000).optional().default("") }).strict().parse(input);
  const { projectId, note, ...profile } = b;
  const db = getDb();
  if (!(await publicProjects()).projects.some((x) => x.id === projectId)) throw missing("Open project");
  const [p] = await db.select().from(volProjects).where(eq(volProjects.id, projectId)).limit(1);
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  await db.insert(volVolunteers).values({ name: u.name, email: u.email, ...profile, id: newId("vvol"), orgId: p.orgId, userId }).onConflictDoNothing();
  const [v] = await db.select().from(volVolunteers).where(and(eq(volVolunteers.orgId, p.orgId), eq(volVolunteers.userId, userId))).limit(1);
  if (v.status !== "active") throw fail("volunteer_inactive", "Your profile with this organisation is not active. Please contact them.", 403);
  const [prior] = await db.select().from(volRegistrations).where(and(eq(volRegistrations.projectId, p.id), eq(volRegistrations.volunteerId, v.id))).limit(1);
  if (prior && prior.status !== "withdrawn") return { registration: prior, duplicate: true };
  const [row] = await db.insert(volRegistrations).values({ id: newId("vreg"), orgId: p.orgId, projectId: p.id, volunteerId: v.id, note }).onConflictDoUpdate({ target: [volRegistrations.projectId, volRegistrations.volunteerId], set: { status: "registered", note, updatedAt: new Date() } }).returning();
  await notify(await managersOf(p.orgId), `New registration: ${v.name}`, p.name, { projectId: p.id });
  await log(userId, p.orgId, `Registered · ${v.name}`, p.name, { projectId: p.id });
  return { registration: row, duplicate: false };
}
export async function meWithdraw(userId: string, projectId: string) {
  const { p, v } = await mine(userId, projectId, false);
  await getDb().transaction(async (tx) => {
    const out = await tx.update(volRegistrations).set({ status: "withdrawn", updatedAt: new Date() }).where(and(eq(volRegistrations.projectId, p.id), eq(volRegistrations.volunteerId, v.id), inArray(volRegistrations.status, ["registered", "confirmed", "waitlisted"]))).returning();
    if (!out.length) throw missing("Registration");
    await tx.update(volAssignments).set({ status: "declined", respondedBy: userId, updatedAt: new Date() }).where(and(eq(volAssignments.projectId, p.id), eq(volAssignments.volunteerId, v.id), inArray(volAssignments.status, ["proposed", "accepted"])));
  });
  await notify(await managersOf(p.orgId), `${v.name} withdrew`, `${p.name}. A place may be open again.`, { projectId: p.id });
  await log(userId, p.orgId, `Withdrew · ${v.name}`, p.name, { projectId: p.id }, "attention");
  return { ok: true };
}
export async function meProfile(userId: string, id: string, input: unknown) {
  const b = myProfile.strict().parse(input);
  const [row] = await getDb().update(volVolunteers).set({ ...b, updatedAt: new Date() }).where(and(eq(volVolunteers.id, id), eq(volVolunteers.userId, userId))).returning();
  if (!row) throw missing("Profile");
  await log(userId, row.orgId, `Profile updated · ${row.name}`, Object.keys(b).join(", "));
  return { ok: true };
}
export async function meRespond(userId: string, assignmentId: string, input: unknown) {
  const b = z.object({ status: z.enum(["accepted", "declined"]) }).strict().parse(input);
  const [row] = await getDb().select({ a: volAssignments, v: volVolunteers }).from(volAssignments).innerJoin(volVolunteers, eq(volVolunteers.id, volAssignments.volunteerId)).where(and(eq(volAssignments.id, assignmentId), eq(volVolunteers.userId, userId), ne(volAssignments.status, "suggested"))).limit(1);
  if (!row) throw missing("Assignment");
  const { assignment, task } = await respond(row.a, b.status, userId);
  await notify(await managersOf(row.a.orgId), `${row.v.name} ${b.status} a task`, task.title, { projectId: row.a.projectId });
  await log(userId, row.a.orgId, `Assignment ${b.status} · ${row.v.name}`, task.title, { projectId: row.a.projectId }, b.status === "accepted" ? "done" : "attention");
  return { assignment };
}
export async function meAttendance(userId: string, projectId: string, out: boolean) {
  const { p, v } = await mine(userId, projectId);
  if (!out && p.startsAt && p.startsAt.getTime() - Date.now() > 12 * 3600_000) throw fail("too_early", "Check-in opens 12 hours before the start.", 409);
  const row = await recordAttendance(p, v.id, out, null); // a leader or coordinator still confirms it
  await log(userId, p.orgId, `${out ? "Checked out" : "Checked in"} · ${v.name}`, "Self-reported; needs confirmation.", { projectId: p.id });
  return { attendance: row };
}
export async function meReport(userId: string, input: unknown) {
  const b = evidenceShape.parse(input);
  const { p, v } = await mine(userId, b.projectId);
  if (b.taskId && !(await getDb().select({ id: volAssignments.id }).from(volAssignments).where(and(eq(volAssignments.taskId, b.taskId), eq(volAssignments.volunteerId, v.id), eq(volAssignments.status, "accepted"))).limit(1)).length) throw missing("Task");
  return { evidence: await addEvidence(userId, p, b) };
}
export async function meUpdate(userId: string, input: unknown) { const b = updateShape.parse(input); return { update: await addUpdate(userId, (await mine(userId, b.projectId)).p, b) }; }
export async function meFeedback(userId: string, input: unknown) {
  const b = z.object({ projectId: z.string(), rating: z.number().int().min(1).max(5), wouldReturn: z.boolean().optional().default(true), comment: z.string().trim().max(4000).optional().default("") }).strict().parse(input);
  const { p, v } = await mine(userId, b.projectId);
  if (!["in_progress", "completed"].includes(p.status)) throw fail("too_early", "Feedback opens when the project starts.", 409);
  const [row] = await getDb().insert(volFeedback).values({ id: newId("vfbk"), orgId: p.orgId, volunteerId: v.id, ...b }).onConflictDoUpdate({ target: [volFeedback.projectId, volFeedback.volunteerId], set: { rating: b.rating, wouldReturn: b.wouldReturn, comment: b.comment, updatedAt: new Date() } }).returning();
  return { feedback: row };
}
