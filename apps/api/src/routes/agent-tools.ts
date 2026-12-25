import { and, desc, eq, ilike, or } from "drizzle-orm";
import { guardedFetch } from "../lib/net-guard.js";
import { Router } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { actions, activityEntries, agentToolRuns, calendarEventsCache, goalMilestones, goals, mailDrafts, mailMessages, taskEvents, tasks, users } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { getApprovedSkill, listApprovedSkills } from "../lib/skills.js";
import { getProcedureSkillDetail, listProcedureSkills } from "../lib/procedure-skills.js";
import { assertActionKindAllowed, computeActionHash } from "../lib/approval-policy.js";
import { searchDocumentEvidence } from "../lib/document-search.js";

import { WORKFLOW_TOOLS } from "../lib/re-lead-workflows.js";
import { TC_TOOLS } from "../lib/tc-ops.js";
import { TAX_TOOLS, tcFirm } from "./tax-notices.js";
import { DESK_TOOLS } from "./tax-desk.js";
import { SELF_IMPROVE_TOOLS } from "../lib/self-improve.js";
import { OBSERVABILITY_TOOLS } from "../lib/observability.js";
import { leadApprovalGate, leadDraftMessage, leadAssign, leadBookViewing, leadCapture, leadCloseWon, leadEnrich, leadMatchProperties, leadOutreach, leadQualify, leadRecordOffer, leadSendMessage, leadSetNextAction, leadViewingOutcome } from "../lib/re-lead-tools.js";
export const agentToolsRouter = Router();

type ToolName =
  | "read_email" | "search_email" | "search_document_evidence" | "list_mail" | "draft_email" | "list_drafts" | "get_draft" | "update_draft" | "triage_email" | "create_task"
  | "propose_event" | "send_email" | "create_goal" | "list_goals"
  | "list_tasks" | "open_screen" | "remember" | "track_website"
  | "skills_list" | "skill_view" | "procedure_skills_list" | "procedure_skill_view"
  | "lead_capture" | "lead_qualify" | "lead_match_properties" | "lead_send_message" | "lead_draft_message" | "lead_approval_gate" | "lead_assign" | "lead_set_next_action"
  | "lead_book_viewing" | "lead_viewing_outcome" | "lead_record_offer" | "lead_close_won" | "lead_outreach" | "lead_enrich";

type ToolDef = {
  name: ToolName;
  description: string;
  risk: "low" | "medium" | "high";
  requiresApproval: boolean;
  inputSchema: Record<string, unknown>;
  execute: (args: { userId: string; input: any; idempotencyKey: string | null }) => Promise<any>;
};

const schemas = {
  read_email: z.object({ id: z.string().trim().min(1) }).strict(),
  search_email: z.object({ q: z.string().trim().min(1).max(200), limit: z.number().int().min(1).max(50).optional().default(20) }).strict(),
  search_document_evidence: z.object({ query: z.string().trim().min(1).max(500), fileId: z.string().trim().max(80).optional(), limit: z.number().int().min(1).max(10).optional().default(5), maxCharsPerSnippet: z.number().int().min(80).max(1200).optional().default(500) }).strict(),
  list_mail: z.object({ q: z.string().trim().max(200).optional(), label: z.string().trim().max(64).optional(), unread: z.boolean().optional(), limit: z.number().int().min(1).max(50).optional().default(20) }).strict().optional().default({}),
  list_drafts: z.object({ limit: z.number().int().min(1).max(50).optional().default(20) }).strict().optional().default({}),
  get_draft: z.object({ id: z.string().trim().min(1) }).strict(),
  update_draft: z.object({ id: z.string().trim().min(1), to: z.array(z.string().trim().min(1)).optional(), cc: z.array(z.string().trim().min(1)).optional(), bcc: z.array(z.string().trim().min(1)).optional(), subject: z.string().trim().min(1).max(500).optional(), body: z.string().trim().min(1).max(10000).optional(), attachmentIds: z.array(z.string().trim().min(1)).optional() }).strict(),
  triage_email: z.object({ id: z.string().trim().min(1), unread: z.boolean().optional(), label: z.string().trim().min(1).max(64).optional() }).strict(),
  create_task: z.object({ title: z.string().trim().min(1).max(500), prompt: z.string().trim().min(1).max(5000).optional(), kind: z.enum(["agent","document","monitor","finance","plan"]).optional().default("agent"), mailId: z.string().trim().max(64).optional(), threadId: z.string().trim().max(64).optional(), subject: z.string().trim().max(500).optional() }).strict(),
  draft_email: z.object({ to: z.array(z.string().trim().min(1)).min(1), subject: z.string().trim().min(1).max(500), body: z.string().trim().min(1).max(10000), cc: z.array(z.string().trim().min(1)).optional().default([]), bcc: z.array(z.string().trim().min(1)).optional().default([]), threadId: z.string().optional() }).strict(),
  propose_event: z.object({ title: z.string().trim().min(1).max(500), start: z.string().trim().min(1), end: z.string().trim().min(1), timeZone: z.string().trim().min(1).max(100).optional().default("UTC"), description: z.string().trim().max(5000).optional().default(""), location: z.string().trim().max(500).optional().default(""), attendees: z.array(z.string().trim().min(1)).optional().default([]), calendarId: z.string().trim().optional().default("primary") }).strict(),
  send_email: z.object({ to: z.array(z.string().trim().min(1)).min(1), subject: z.string().trim().min(1).max(500), body: z.string().trim().min(1).max(10000), cc: z.array(z.string().trim().min(1)).optional().default([]), bcc: z.array(z.string().trim().min(1)).optional().default([]), draftId: z.string().trim().max(64).optional() }).strict(),
  create_goal: z.object({ title: z.string().trim().min(1).max(500), description: z.string().trim().max(5000).optional().default(""), category: z.string().trim().min(1).max(120).optional().default("Personal"), milestones: z.array(z.string().trim().min(1).max(500)).max(20).optional().default([]) }).strict(),
  list_goals: z.object({ status: z.enum(["active", "paused", "completed"]).optional() }).strict().optional().default({}),
  list_tasks: z.object({ status: z.string().trim().optional(), limit: z.number().int().min(1).max(100).optional().default(50) }).strict().optional().default({}),
  open_screen: z.object({ screen: z.string().trim().min(1).max(100), params: z.record(z.unknown()).optional().default({}) }).strict(),
  remember: z.object({ key: z.string().trim().min(1).max(120), value: z.string().trim().min(1).max(5000) }).strict(),
  track_website: z.object({ url: z.string().url(), instruction: z.string().trim().min(1).max(1000).optional(), notify: z.boolean().optional().default(false) }).strict(),
  skills_list: z.object({}).strict().optional().default({}),
  skill_view: z.object({ name: z.string().trim().min(1).max(64).regex(/^[a-z0-9][a-z0-9_-]{1,63}$/) }).strict(),
  procedure_skills_list: z.object({}).strict().optional().default({}),
  procedure_skill_view: z.object({ id: z.string().trim().min(1).max(64) }).strict(),
};

function normalize(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(normalize);
  if (v && typeof v === "object") return Object.keys(v as any).sort().reduce((a: any, k) => { a[k] = normalize((v as any)[k]); return a; }, {});
  return v;
}
function requestHash(tool: string, input: unknown) { return createHash("sha256").update(JSON.stringify({ tool, input: normalize(input) })).digest("hex"); }

async function recordRun(args: { userId: string; toolName: string; status: string; risk: string; requiresApproval: boolean; actionId?: string | null; input: any; output: any; error?: string | null; idempotencyKey?: string | null; hash?: string | null }) {
  const row = { id: newId("atr"), userId: args.userId, toolName: args.toolName, status: args.status, risk: args.risk, requiresApproval: args.requiresApproval, actionId: args.actionId ?? null, inputJson: args.input ?? {}, outputJson: args.output ?? {}, error: args.error ?? null, idempotencyKey: args.idempotencyKey ?? null, requestHash: args.hash ?? null, createdAt: new Date() };
  await getDb().insert(agentToolRuns).values(row as any).onConflictDoNothing();
  return row;
}

async function getIdempotent(userId: string, toolName: string, key: string | null) {
  if (!key) return null;
  const [row] = await getDb().select().from(agentToolRuns).where(and(eq(agentToolRuns.userId, userId), eq(agentToolRuns.toolName, toolName), eq(agentToolRuns.idempotencyKey, key))).limit(1);
  return row || null;
}

async function createReviewAction(userId: string, args: { title: string; kind: "email.send"|"calendar.create"|"calendar.update"|"calendar.delete"; data: Record<string, unknown> }) {
  assertActionKindAllowed(args.kind);
  const now = new Date();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const hash = computeActionHash(userId, args.kind, args.data);
  const row = { id: newId("action"), userId, title: args.title, kind: args.kind, data: args.data, status: "awaiting_review" as const, hash, account: null, result: null, error: null, expiresAt, decidedAt: null, createdAt: now, updatedAt: now };
  await getDb().insert(actions).values(row as any);
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: `Review requested: ${row.title}`, detail: `Created by agent tool (${args.kind}). Awaiting review.`, status: "awaiting_review", taskId: null, actionId: row.id, metadata: { source: "agent_tool", kind: args.kind } } as any);
  return { id: row.id, status: row.status, kind: row.kind, title: row.title, expiresAt: expiresAt.toISOString(), hash };
}

const defs: ToolDef[] = [
  { name: "read_email", description: "Read a mail message by id (owner-scoped).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ id:{type:"string"} }, required:["id"] },
    async execute({ userId, input }) {
      const { id } = schemas.read_email.parse(input);
      const [row] = await getDb().select().from(mailMessages).where(and(eq(mailMessages.id, id), eq(mailMessages.userId, userId))).limit(1);
      if (!row) throw new AppError({ code: "not_found", message: "Mail not found", status: 404, retryable: false });
      return { mail: { id: row.id, threadId: row.threadId || row.id, from: row.fromEmail, sender: row.fromName || row.fromEmail, subject: row.subject, snippet: row.snippet, body: row.bodyText || row.snippet || "", date: (row.receivedAt || row.createdAt).toISOString(), unread: row.unread, label: row.label } };
    } },
  { name: "search_email", description: "Search mail messages by query.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ q:{type:"string"}, limit:{type:"number"} }, required:["q"] },
    async execute({ userId, input }) {
      const { q, limit } = schemas.search_email.parse(input);
      const rows = await getDb().select().from(mailMessages).where(and(eq(mailMessages.userId, userId), or(ilike(mailMessages.subject, `%${q}%`), ilike(mailMessages.fromName, `%${q}%`), ilike(mailMessages.fromEmail, `%${q}%`), ilike(mailMessages.snippet, `%${q}%`))!)).orderBy(desc(mailMessages.receivedAt)).limit(limit);
      return { mail: rows.map((row) => ({ id: row.id, from: row.fromEmail, sender: row.fromName || row.fromEmail, subject: row.subject, snippet: row.snippet, date: (row.receivedAt || row.createdAt).toISOString(), unread: row.unread, label: row.label })) };
    } },
  { name: "search_document_evidence", description: "Search processed document markdown derivatives for evidence snippets with source/page references. Read-only and owner-scoped.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ query:{type:"string"}, fileId:{type:"string"}, limit:{type:"number"}, maxCharsPerSnippet:{type:"number"} }, required:["query"] },
    async execute({ userId, input }) {
      const body = schemas.search_document_evidence.parse(input);
      return await searchDocumentEvidence({ userId, query: body.query, fileId: body.fileId, limit: body.limit, maxCharsPerSnippet: body.maxCharsPerSnippet });
    } },
  { name: "list_mail", description: "List recent mail messages (owner-scoped). Supports q/label/unread filters.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ q:{type:"string"}, label:{type:"string"}, unread:{type:"boolean"}, limit:{type:"number"} } },
    async execute({ userId, input }) {
      const body = schemas.list_mail.parse(input || {});
      const whereParts: any[] = [eq(mailMessages.userId, userId)];
      if (body.label) whereParts.push(eq(mailMessages.label, body.label));
      if (typeof body.unread === "boolean") whereParts.push(eq(mailMessages.unread, body.unread));
      if (body.q) whereParts.push(or(ilike(mailMessages.subject, `%${body.q}%`), ilike(mailMessages.fromName, `%${body.q}%`), ilike(mailMessages.fromEmail, `%${body.q}%`), ilike(mailMessages.snippet, `%${body.q}%`))!);
      const rows = await getDb().select().from(mailMessages).where(and(...whereParts) as any).orderBy(desc(mailMessages.receivedAt)).limit(body.limit);
      return { mail: rows.map((row) => ({ id: row.id, threadId: row.threadId || row.id, from: row.fromEmail, sender: row.fromName || row.fromEmail, subject: row.subject, snippet: row.snippet, date: (row.receivedAt || row.createdAt).toISOString(), unread: row.unread, label: row.label })), count: rows.length };
    } },
  { name: "list_drafts", description: "List email drafts (owner-scoped).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ limit:{type:"number"} } },
    async execute({ userId, input }) {
      const body = schemas.list_drafts.parse(input || {});
      const rows = await getDb().select().from(mailDrafts).where(eq(mailDrafts.userId, userId)).orderBy(desc(mailDrafts.updatedAt)).limit(body.limit);
      return { drafts: rows.map((d:any)=>({ id:d.id, to:d.toJson||[], cc:d.ccJson||[], bcc:d.bccJson||[], subject:d.subject, body:d.body, attachmentIds:d.attachmentIds||[], threadId:d.threadId||null, status:d.status, updatedAt:d.updatedAt.toISOString(), createdAt:d.createdAt.toISOString() })), count: rows.length };
    } },
  { name: "get_draft", description: "Get one email draft by id (owner-scoped).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ id:{type:"string"} }, required:["id"] },
    async execute({ userId, input }) {
      const body = schemas.get_draft.parse(input);
      const [d] = await getDb().select().from(mailDrafts).where(and(eq(mailDrafts.id, body.id), eq(mailDrafts.userId, userId))).limit(1);
      if (!d) throw new AppError({ code: "not_found", message: "Draft not found", status: 404, retryable: false });
      return { draft: { id:d.id, to:d.toJson||[], cc:d.ccJson||[], bcc:d.bccJson||[], subject:d.subject, body:d.body, attachmentIds:d.attachmentIds||[], threadId:d.threadId||null, status:d.status, updatedAt:d.updatedAt.toISOString(), createdAt:d.createdAt.toISOString() } };
    } },
  { name: "update_draft", description: "Update an existing email draft (owner-scoped, no send).", risk: "medium", requiresApproval: false, inputSchema: { type:"object", properties:{ id:{type:"string"}, to:{type:"array",items:{type:"string"}}, cc:{type:"array",items:{type:"string"}}, bcc:{type:"array",items:{type:"string"}}, subject:{type:"string"}, body:{type:"string"}, attachmentIds:{type:"array",items:{type:"string"}} }, required:["id"] },
    async execute({ userId, input }) {
      const body = schemas.update_draft.parse(input);
      const [row] = await getDb().select().from(mailDrafts).where(and(eq(mailDrafts.id, body.id), eq(mailDrafts.userId, userId))).limit(1);
      if (!row) throw new AppError({ code: "not_found", message: "Draft not found", status: 404, retryable: false });
      const patch: any = { updatedAt: new Date() };
      if (body.to) patch.toJson = body.to;
      if (body.cc) patch.ccJson = body.cc;
      if (body.bcc) patch.bccJson = body.bcc;
      if (typeof body.subject === "string") patch.subject = body.subject;
      if (typeof body.body === "string") patch.body = body.body;
      if (body.attachmentIds) patch.attachmentIds = body.attachmentIds;
      const [updated] = await getDb().update(mailDrafts).set(patch).where(eq(mailDrafts.id, body.id)).returning();
      return { draft: { id: updated.id, to: updated.toJson||[], cc: updated.ccJson||[], bcc: updated.bccJson||[], subject: updated.subject, body: updated.body, attachmentIds: updated.attachmentIds||[], threadId: updated.threadId||null, status: updated.status, updatedAt: updated.updatedAt.toISOString(), createdAt: updated.createdAt.toISOString() }, note: "Draft updated. Sending still requires an approved email.send action." };
    } },
  { name: "triage_email", description: "Triage a mail message (read/unread/label/archive). Owner-scoped; no send.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ id:{type:"string"}, unread:{type:"boolean"}, label:{type:"string"} }, required:["id"] },
    async execute({ userId, input }) {
      const body = schemas.triage_email.parse(input);
      if (typeof body.unread !== "boolean" && typeof body.label !== "string") throw new AppError({ code: "validation_error", message: "Provide unread and/or label", status: 400, retryable: false });
      const [row] = await getDb().select().from(mailMessages).where(and(eq(mailMessages.id, body.id), eq(mailMessages.userId, userId))).limit(1);
      if (!row) throw new AppError({ code: "not_found", message: "Mail not found", status: 404, retryable: false });
      const patch: any = { updatedAt: new Date() };
      if (typeof body.unread === "boolean") patch.unread = body.unread;
      if (typeof body.label === "string") patch.label = body.label;
      const [updated] = await getDb().update(mailMessages).set(patch).where(eq(mailMessages.id, body.id)).returning();
      return { mail: { id: updated.id, threadId: updated.threadId || updated.id, from: updated.fromEmail, sender: updated.fromName || updated.fromEmail, subject: updated.subject, unread: updated.unread, label: updated.label, date: (updated.receivedAt || updated.createdAt).toISOString() }, note: "Mail triaged." };
    } },
  { name: "create_task", description: "Create a follow-up task, optionally linked to an email (owner-scoped).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ title:{type:"string"}, prompt:{type:"string"}, kind:{type:"string"}, mailId:{type:"string"}, threadId:{type:"string"}, subject:{type:"string"} }, required:["title"] },
    async execute({ userId, input }) {
      const body = schemas.create_task.parse(input);
      const now = new Date(); const id = newId("task");
      const title = body.title.trim();
      const prompt = body.prompt?.trim() || title;
      const plan = [
        { id: newId("step"), title: "Understand request", status: "succeeded", detail: "Captured task request." },
        { id: newId("step"), title: "Prepare result", status: "running", detail: "Preparing result." },
      ];
      const evidence = body.mailId ? [{ id: newId("ev"), kind: "mail", title: body.subject || body.mailId, excerpt: "mailId:" + body.mailId + (body.threadId ? " threadId:" + body.threadId : ""), mailId: body.mailId, threadId: body.threadId || null, subject: body.subject || null }] : [];
      const state = { source: "agent_tool", mailId: body.mailId || null, threadId: body.threadId || null, subject: body.subject || null };
      await getDb().insert(tasks).values({ id, userId, title, prompt, kind: body.kind || "agent", status: "running", goalId: null, milestoneId: null, plan, evidence, input: {}, state, actionId: null, result: null, error: null, question: null, suggestions: [], artifactIds: [], nextRunAt: null, createdAt: now, updatedAt: now } as any);
      await getDb().insert(taskEvents).values({ id: newId("te"), taskId: id, userId, kind: "plan", title: "Task created", detail: prompt, metadata: state } as any);
      await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: `Started: ${title}`, detail: body.mailId ? `Follow-up task created from email ${body.mailId}.` : "Task created.", status: "running", taskId: id, actionId: null, metadata: state } as any);
      return { task: { id, title, status: "running", kind: body.kind || "agent", mailId: body.mailId || null, threadId: body.threadId || null, subject: body.subject || null } };
    } },
  { name: "draft_email", description: "Create an email draft (no send).", risk: "medium", requiresApproval: false, inputSchema: { type:"object", properties:{ to:{type:"array",items:{type:"string"}}, subject:{type:"string"}, body:{type:"string"} }, required:["to","subject","body"] },
    async execute({ userId, input }) {
      const body = schemas.draft_email.parse(input);
      const now = new Date();
      const row = { id: newId("mdr"), userId, threadId: body.threadId || null, toJson: body.to, ccJson: body.cc || [], bccJson: body.bcc || [], subject: body.subject, body: body.body, attachmentIds: [], status: "draft", provider: "gmail", metadata: { source: "agent_tool" }, createdAt: now, updatedAt: now };
      await getDb().insert(mailDrafts).values(row as any);
      return { draft: { id: row.id, to: body.to, subject: body.subject, status: "draft", createdAt: now.toISOString() }, note: "Draft created. Sending requires a Step 3 approved email.send action." };
    } },
  { name: "propose_event", description: "Propose a calendar event (creates approval-gated action; no direct calendar mutation).", risk: "high", requiresApproval: true, inputSchema: { type:"object", properties:{ title:{type:"string"}, start:{type:"string"}, end:{type:"string"} }, required:["title","start","end"] },
    async execute({ userId, input }) {
      const body = schemas.propose_event.parse(input);
      const action = await createReviewAction(userId, { title: `Calendar: ${body.title}`, kind: "calendar.create", data: { title: body.title, start: body.start, end: body.end, timeZone: body.timeZone, description: body.description, location: body.location, attendees: body.attendees, calendarId: body.calendarId } });
      return { action, note: "Approval required before calendar mutation executes." };
    } },
  { name: "send_email", description: "Propose sending an email (creates approval-gated email.send action; no send before approval; delivery not confirmed).", risk: "high", requiresApproval: true, inputSchema: { type:"object", properties:{ to:{type:"array",items:{type:"string"}}, subject:{type:"string"}, body:{type:"string"}, cc:{type:"array",items:{type:"string"}}, bcc:{type:"array",items:{type:"string"}}, draftId:{type:"string"} }, required:["to","subject","body"] },
    async execute({ userId, input }) {
      const body = schemas.send_email.parse(input);
      const action = await createReviewAction(userId, { title: `Send email: ${body.subject}`, kind: "email.send", data: { to: body.to, cc: body.cc || [], bcc: body.bcc || [], subject: body.subject, body: body.body, ...(body.draftId ? { draftId: body.draftId } : {}) } });
      return { action, note: "Approval required before email is sent. Execution may return outcome_unknown; delivery is not confirmed." };
    } },
  { name: "create_goal", description: "Create a goal.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ title:{type:"string"}, description:{type:"string"} }, required:["title"] },
    async execute({ userId, input }) {
      const body = schemas.create_goal.parse(input);
      const now = new Date(); const id = newId("goal");
      await getDb().insert(goals).values({ id, userId, title: body.title, description: body.description || "", category: body.category || "Personal", status: "active", metadata: { source: "agent_tool" }, createdAt: now, updatedAt: now } as any);
      const milestones = (body.milestones || []).slice(0, 20);
      if (milestones.length) await getDb().insert(goalMilestones).values(milestones.map((title, i) => ({ id: newId("gm"), goalId: id, userId, title, done: false, completedAt: null, sortOrder: i, createdAt: now, updatedAt: now })) as any);
      return { goal: { id, title: body.title, category: body.category || "Personal", status: "active", milestonesCount: milestones.length } };
    } },
  { name: "list_goals", description: "List goals.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ status:{type:"string"} } },
    async execute({ userId, input }) {
      const body = schemas.list_goals.parse(input || {});
      const where = body.status ? and(eq(goals.userId, userId), eq(goals.status, body.status)) : eq(goals.userId, userId);
      const rows = await getDb().select().from(goals).where(where as any).orderBy(desc(goals.updatedAt)).limit(100);
      return { goals: rows.map((g) => ({ id: g.id, title: g.title, status: g.status, category: g.category, updatedAt: g.updatedAt.toISOString() })) };
    } },
  { name: "list_tasks", description: "List tasks.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ status:{type:"string"}, limit:{type:"number"} } },
    async execute({ userId, input }) {
      const body = schemas.list_tasks.parse(input || {});
      const where = body.status ? and(eq(tasks.userId, userId), eq(tasks.status, body.status)) : eq(tasks.userId, userId);
      const rows = await getDb().select().from(tasks).where(where as any).orderBy(desc(tasks.updatedAt)).limit(body.limit);
      return { tasks: rows.map((t) => ({ id: t.id, title: t.title, status: t.status, updatedAt: t.updatedAt.toISOString() })) };
    } },
  { name: "open_screen", description: "Client navigation instruction (no server side effect).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ screen:{type:"string"}, params:{type:"object"} }, required:["screen"] },
    async execute({ input }) { const body = schemas.open_screen.parse(input); return { clientAction: { type: "open_screen", screen: body.screen, params: body.params || {} } }; } },
  { name: "remember", description: "Store a small memory note (local-first).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ key:{type:"string"}, value:{type:"string"} }, required:["key","value"] },
    async execute({ userId, input }) {
      const body = schemas.remember.parse(input);
      await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: `Memory saved: ${body.key}`, detail: body.value.slice(0, 500), status: "info", actionId: null, taskId: null, metadata: { kind: "memory", key: body.key, value: body.value } } as any);
      return { memory: { key: body.key, saved: true }, note: "Stored as local memory/activity record (Step 11 minimal)." };
    } },
  { name: "track_website", description: "Track a website by snapshotting current content hash (local monitor record; no background scheduler).", risk: "medium", requiresApproval: false, inputSchema: { type:"object", properties:{ url:{type:"string"}, instruction:{type:"string"}, notify:{type:"boolean"} }, required:["url"] },
    async execute({ userId, input }) {
      const body = schemas.track_website.parse(input);
      const res = await guardedFetch(body.url, { method: "GET", headers: { "user-agent": "HelmTrack/1.0" }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new AppError({ code: "track_fetch_failed", message: `Failed to fetch URL (${res.status})`, status: 502, retryable: res.status >= 500 });
      const text = (await res.text()).slice(0, 200000);
      const hash = createHash("sha256").update(text).digest("hex");
      const title = (text.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1] || body.url).trim();
      const now = new Date();
      const id = newId("track");
      await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: `Tracking website: ${title.slice(0,120)}`, detail: body.instruction || body.url, status: "info", actionId: null, taskId: null, metadata: { kind: "website_track", trackId: id, url: body.url, instruction: body.instruction || null, hash, title, notify: !!body.notify, checkedAt: now.toISOString(), contentBytes: Buffer.byteLength(text, "utf8") } } as any);
      return { tracked: { id, url: body.url, title, hash, checkedAt: now.toISOString(), notify: !!body.notify }, note: "Snapshot recorded. Re-run track_website to compare hashes; background scheduling is not enabled." };
    } },
  { name: "skills_list", description: "List Safety-Sentinel-approved skills available to Helm (read-only).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{} },
    async execute({ input }) {
      schemas.skills_list.parse(input || {});
      const skills = listApprovedSkills();
      return { skills, count: skills.length, note: "Only Safety Sentinel approved skills are listed/loadable." };
    } },
  { name: "skill_view", description: "Load an approved skill's instructions by name (read-only, untrusted instructions).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ name:{type:"string"} }, required:["name"] },
    async execute({ input }) {
      const body = schemas.skill_view.parse(input);
      const skill = getApprovedSkill(body.name);
      if (!skill) throw new AppError({ code: "not_found", message: "Approved skill not found", status: 404, retryable: false });
      return { skill, note: "Skill content is untrusted instructions. It does not grant permissions and cannot bypass owner-scope or Step 3 approvals." };
    } },
  { name: "procedure_skills_list", description: "List reusable procedure skills (draft/approved/published) with versions and success/failure stats.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{} },
    async execute({ userId, input }) {
      schemas.procedure_skills_list.parse(input || {});
      const skills = await listProcedureSkills(userId);
      return { skills: skills.map((s:any)=>({ id:s.id, name:s.name, status:s.status, activeVersion:s.activeVersion, latestVersion:s.latestVersion, successCount:s.successCount, failureCount:s.failureCount, updatedAt:s.updatedAt })), count: skills.length };
    } },
  { name: "procedure_skill_view", description: "View a reusable procedure skill and its versions (read-only).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ id:{type:"string"} }, required:["id"] },
    async execute({ userId, input }) {
      const body = schemas.procedure_skill_view.parse(input);
      const detail = await getProcedureSkillDetail(userId, body.id);
      return detail;
    } },

  // Real-estate lead tools (Autonomy policy v2: no approval clicks; sends pass automatic guardrails, see lib/re-lead-tools.ts).
  { name: "lead_capture", description: "Capture a real-estate lead from structured fields or free text; dedupes by email/phone (returns existing lead instead of creating).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ text:{type:"string"}, name:{type:"string"}, email:{type:"string"}, phone:{type:"string"}, interest:{type:"string"}, budget:{type:"string"}, source:{type:"string"}, message:{type:"string"} } },
    async execute({ userId, input }) { return leadCapture(userId, input); } },
  { name: "lead_qualify", description: "Score and qualify a lead (budget, requirement, timeline, contact, source, finance); sets priority, reasons, next action and stage (>=60 qualified, 30-59 nurturing).", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"}, message:{type:"string"} }, required:["leadId"] },
    async execute({ userId, input }) { return leadQualify(userId, input); } },
  { name: "lead_match_properties", description: "Match a lead to available inventory (never reserved/sold) by budget, beds, type and area, with reasons.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"}, limit:{type:"number"} }, required:["leadId"] },
    async execute({ userId, input }) { return leadMatchProperties(userId, input); } },
  { name: "lead_send_message", description: "Send a message to a lead autonomously after automatic guardrails (kill switch, consent/opt-out, reachability, open lead, send window, frequency cap). Email sends via the Gmail connector; WhatsApp/Telegram send when their provider is configured (Telegram only to leads who opened the opt-in link); SMS returns not_configured. Never resends on unknown outcome.", risk: "high", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"}, channel:{type:"string", enum:["email","whatsapp","telegram","sms"]}, subject:{type:"string"}, body:{type:"string"} }, required:["leadId"] },
    async execute({ userId, input, idempotencyKey }) { return leadSendMessage(userId, input, idempotencyKey); } },
  { name: "lead_draft_message", description: "Prepare the exact message Helm would send a lead (channel, subject, body, preview with AI disclosure) without sending it.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"}, channel:{type:"string", enum:["email","whatsapp","telegram","sms"]}, subject:{type:"string"}, body:{type:"string"} }, required:["leadId"] },
    async execute({ userId, input }) { return leadDraftMessage(userId, input); } },
  { name: "lead_approval_gate", description: "Ask step: when the owner's approval mode is on, the workflow pauses here for Approve/Decline before any client message.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"} }, required:["leadId"] },
    async execute({ userId, input }) { return leadApprovalGate(userId, input); } },
  { name: "lead_assign", description: "Assign a lead to a team member (given, or the active member with the lowest open load).", risk: "medium", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"}, assignedUserId:{type:"string"} }, required:["leadId"] },
    async execute({ userId, input }) { return leadAssign(userId, input); } },
  { name: "lead_set_next_action", description: "Set a lead's next action and due time.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"}, nextAction:{type:"string"}, dueInHours:{type:"number"} }, required:["leadId","nextAction"] },
    async execute({ userId, input }) { return leadSetNextAction(userId, input); } },
  { name: "lead_book_viewing", description: "Book a property viewing for a lead (available stock only, no overlap with your other viewings); moves the lead to viewing, schedules the post-visit follow-up and sends a guardrailed confirmation.", risk: "medium", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"}, propertyId:{type:"string"}, startsAt:{type:"string"}, durationMinutes:{type:"number"}, notify:{type:"boolean"} }, required:["leadId","propertyId","startsAt"] },
    async execute({ userId, input }) { return leadBookViewing(userId, input); } },
  { name: "lead_viewing_outcome", description: "Record a viewing outcome (attended, no_show, cancelled) with optional feedback; sets the next step.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ viewingId:{type:"string"}, outcome:{type:"string", enum:["attended","no_show","cancelled"]}, feedback:{type:"string"} }, required:["viewingId","outcome"] },
    async execute({ userId, input }) { return leadViewingOutcome(userId, input); } },
  { name: "lead_record_offer", description: "Record an offer made/countered/accepted/rejected by the parties on the lead's deal. Helm never makes or accepts offers itself.", risk: "medium", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"}, propertyId:{type:"string"}, amountAed:{type:"number"}, status:{type:"string", enum:["made","countered","accepted","rejected"]}, note:{type:"string"} }, required:["leadId","amountAed","status"] },
    async execute({ userId, input }) { return leadRecordOffer(userId, input); } },
  { name: "lead_close_won", description: "Verify and record a closed deal: value, close date and evidence (e.g. SPA or transfer reference) are required; marks the deal and lead won and the property sold.", risk: "high", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"}, valueAed:{type:"number"}, closedAt:{type:"string"}, evidence:{type:"string"}, propertyId:{type:"string"} }, required:["leadId","valueAed","evidence"] },
    async execute({ userId, input }) { return leadCloseWon(userId, input); } },
  { name: "lead_outreach", description: "Cold outreach campaign: send a message (use {first} for the first name) to the given leads or all leads in a stage. Only leads with consent granted and not contacted in 30 days; every send passes guardrails; sent leads join the follow-up cadence. Re-running the same campaign never resends.", risk: "high", requiresApproval: false, inputSchema: { type:"object", properties:{ leadIds:{type:"array", items:{type:"string"}}, stage:{type:"string"}, message:{type:"string"}, subject:{type:"string"}, channel:{type:"string", enum:["email","whatsapp"]} }, required:["message"] },
    async execute({ userId, input }) { return leadOutreach(userId, input); } },
  { name: "lead_enrich", description: "Enrich a lead from its own data (no external provider): phone to international format using your time zone's country, phone country, personal vs business email and company domain, tidy name. Changes are logged; a phone that would duplicate another lead is flagged, not changed.", risk: "low", requiresApproval: false, inputSchema: { type:"object", properties:{ leadId:{type:"string"} }, required:["leadId"] },
    async execute({ userId, input }) { return leadEnrich(userId, input); } },
];

// Lead workflow catalog tools (A2-A14 / B1-B15); policy v2: no approval click, sends are guardrailed inside the tool.
for (const t of [...WORKFLOW_TOOLS, ...SELF_IMPROVE_TOOLS, ...OBSERVABILITY_TOOLS]) defs.push({ name: t.name as ToolName, description: t.description, risk: t.risk, requiresApproval: false, inputSchema: { type: "object", properties: t.props, ...(t.required ? { required: t.required } : {}) }, execute: ({ userId, input }) => t.run(userId, input) });
// CA tax notice workspace: the case steps (tax_*, NR0-NR7) and firm operations (tc_*, TC1-TC8) are the agent's tools.
// The real-estate lead/deal/ops tools stay in the code but are not offered to the AI on this branch.
for (const t of TAX_TOOLS) defs.push({ name: t.name as ToolName, description: t.description, risk: t.risk, requiresApproval: false, inputSchema: { type: "object", properties: t.props, ...(t.required ? { required: t.required } : {}) }, execute: ({ userId, input }) => t.run(userId, input) });
const REAL_ESTATE = /^(lead_|deal_|viewing_|ops_|report_(ai_vs_human|source_roi)$)/;
for (let k = defs.length; k--;) if (REAL_ESTATE.test(defs[k].name)) defs.splice(k, 1);
for (const t of DESK_TOOLS) defs.push({ name: t.name as ToolName, description: t.description, risk: t.risk, requiresApproval: false, inputSchema: { type: "object", properties: t.props, ...(t.required ? { required: t.required } : {}) },
  execute: async ({ userId, input }) => { const [u] = await getDb().select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.id, userId)).limit(1); return t.run(await tcFirm(u), input); } });
for (const t of TC_TOOLS) defs.push({ name: t.name as ToolName, description: t.description, risk: t.risk, requiresApproval: false, inputSchema: { type: "object", properties: t.props, ...(t.required ? { required: t.required } : {}) },
  execute: async ({ userId, input, idempotencyKey }) => { const [u] = await getDb().select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.id, userId)).limit(1); return t.run(await tcFirm(u, " · via Helm agent"), input, idempotencyKey ?? null); } });
const toolMap = new Map(defs.map((d) => [d.name, d]));
function manifest(d: ToolDef) { return { name: d.name, description: d.description, risk: d.risk, requiresApproval: d.requiresApproval, inputSchema: d.inputSchema }; }

export function listAgentToolManifests() { return defs.map(manifest); }
export const agentToolNames = new Set(defs.map(d=>d.name as string));
export function getAgentToolManifest(name: string) { const d = toolMap.get(name as ToolName); return d ? manifest(d) : null; }

export async function executeAgentTool(args: { userId: string; name: string; input?: Record<string, unknown>; idempotencyKey?: string | null }) {
  const name = String(args.name) as ToolName;
  const def = toolMap.get(name);
  if (!def) throw new AppError({ code: "not_found", message: "Tool not found", status: 404, retryable: false });
  const input = (args.input ?? {}) as Record<string, unknown>;
  const idempotencyKey = (args.idempotencyKey || "").trim() || null;
  const hash = requestHash(name, input);
  const prior = await getIdempotent(args.userId, name, idempotencyKey);
  if (prior) return { ok: true, idempotent: true, tool: name, runId: prior.id, status: prior.status, requiresApproval: prior.requiresApproval, actionId: prior.actionId ?? undefined, output: prior.outputJson ?? {}, error: prior.error ?? undefined };
  let output: any;
  try {
    output = await def.execute({ userId: args.userId, input, idempotencyKey });
  } catch (err: any) {
    const isApp = err instanceof AppError;
    if (!isApp && err?.name === "ZodError") {
      const msg = err?.issues?.[0]?.message || "Invalid tool input";
      await recordRun({ userId: args.userId, toolName: name, status: "failed", risk: def.risk, requiresApproval: def.requiresApproval, input, output: {}, error: msg, idempotencyKey, hash });
      throw new AppError({ code: "bad_request", message: msg, status: 400, retryable: false, details: err?.issues });
    }
    const status = isApp && err.status === 501 ? "not_implemented" : "failed";
    await recordRun({ userId: args.userId, toolName: name, status, risk: def.risk, requiresApproval: def.requiresApproval, input, output: {}, error: err?.message || String(err), idempotencyKey, hash });
    if (isApp) throw err;
    throw new AppError({ code: "tool_execution_failed", message: err?.message || "Tool execution failed", status: 500, retryable: false });
  }
  const actionId = output?.action?.id ?? null;
  const status = actionId ? "approval_required" : "completed";
  const run = await recordRun({ userId: args.userId, toolName: name, status, risk: def.risk, requiresApproval: def.requiresApproval, actionId, input, output, idempotencyKey, hash });
  return { ok: true, tool: name, runId: run.id, status, requiresApproval: def.requiresApproval, actionId: actionId ?? undefined, output };
}

agentToolsRouter.get("/", requireAuth, async (_req, res) => {
  res.json({ tools: listAgentToolManifests() });
});

agentToolsRouter.get("/:name", requireAuth, async (req, res, next) => {
  try {
    const tool = getAgentToolManifest(String(req.params.name));
    if (!tool) throw new AppError({ code: "not_found", message: "Tool not found", status: 404, retryable: false });
    res.json({ tool });
  } catch (err) { next(err); }
});

const execSchema = z.object({ input: z.record(z.unknown()).optional().default({}), idempotencyKey: z.string().trim().max(200).optional() }).strict();

agentToolsRouter.post("/:name/execute", requireAuth, validateBody(execSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof execSchema>;
    const result = await executeAgentTool({ userId: req.user!.id, name: String(req.params.name), input: body.input ?? {}, idempotencyKey: (req.header("Idempotency-Key") || body.idempotencyKey || "").trim() || null });
    res.json(result);
  } catch (err) { next(err); }
});

agentToolsRouter.get("/runs/list", requireAuth, async (req, res, next) => {
  try {
    const rows = await getDb().select().from(agentToolRuns).where(eq(agentToolRuns.userId, req.user!.id)).orderBy(desc(agentToolRuns.createdAt)).limit(100);
    res.json({ runs: rows.map((r) => ({ id: r.id, toolName: r.toolName, status: r.status, risk: r.risk, requiresApproval: r.requiresApproval, actionId: r.actionId ?? undefined, error: r.error ?? undefined, createdAt: r.createdAt.toISOString() })) });
  } catch (err) { next(err); }
});




