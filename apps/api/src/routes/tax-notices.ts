import { facts, tcOpen } from "../lib/tc-ops.js";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { Router, type Request } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { createHash, randomBytes } from "node:crypto";
import { actions, fileDerivatives, files, notifications, playbooks, playbookVersions, workflowRuns, taxDocRequests, taxFirmMembers, taxNoticeEvents, taxNotices, tcRecords, users } from "../db/schema.js";
import { cacheDel, playbookCacheKey } from "../lib/playbook-cache.js";
import { runDto, startWorkflowRun } from "../lib/workflow-runs.js";
import { readStoredFile } from "../lib/file-storage.js";
import { matchEvidence, requestMessage, type Candidate } from "../lib/tax-evidence.js";
import { annexures, changed, checkRules, hash, investigate, legalResearch, officialSource, packFor, reconcile as buildRecon, settleRecon, templateDraft, validateDraft, type Case } from "../lib/tax-case.js";
import { aiComplete } from "../lib/ai.js";
import { aiConfig } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { rateLimit } from "../middleware/rate-limit.js";
import { storeUpload } from "./files.js";
import fs from "node:fs/promises";
import { getFileProcessingState } from "../lib/document-processing.js";
import { resolveStoragePath } from "../lib/file-storage.js";
import { extractNotice } from "../lib/tax-intake.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";

// Tax notice cases (TN-0..TN-6). Cases belong to a firm (the owner's account); members act with a role (G4).
export const taxNoticesRouter = Router();

const s = (max: number) => z.string().trim().max(max);
const issue = z.object({ ask: s(1000).min(1), action: s(4000), status: s(60), ref: s(60).optional(), amount: s(60).nullable().optional(), period: s(40).nullable().optional(), expectedEvidence: z.array(s(120)).max(10).optional() }).strict();
const evidence = z.object({ doc: s(300).min(1), issue: s(120), availability: z.enum(["Available", "Partial", "Missing"]), verification: s(120), reason: s(500).optional(), fileId: s(64).optional(), fileName: s(500).optional(), auto: z.boolean().optional() }).strict();
const amt = s(60).nullable().optional();
const reconcile = z.object({ particular: s(300), amount: s(60), result: s(300), issue: s(20).optional(), sourceA: s(300).optional(), sourceB: s(300).optional(), amountA: amt, amountB: amt, difference: amt,
  matched: z.array(s(300)).max(50).optional(), unmatched: z.array(s(300)).max(50).optional(), explanation: s(2000).optional(), docs: z.array(s(500)).max(50).optional() }).strict();
const check = z.object({ id: s(60), label: s(300), ok: z.boolean(), fix: s(1000) }).strict();
const attempt = z.object({ n: z.number().int().min(1), at: s(40), source: s(200), failed: z.array(s(300)).max(50) }).strict();
// Draft edits send the text; checks/validation are always recomputed here. checks/attempts are accepted only for legacy imports.
const draftIn = z.object({ text: z.string().max(100_000), checks: z.array(check).max(50).optional(), attempts: z.array(attempt).max(200).optional() }).strict();
const found = z.object({ value: s(300), page: z.number().int().min(1), line: z.number().int().min(1), text: s(300) }).strict();
// WU-01 human checkpoint: an intake is only stored once the CA confirmed identity, authenticity and dates.
const intake = z.object({
  fileId: s(64).nullable(), fileName: s(500).nullable(), extractedAt: s(40), summary: s(2000), flags: z.array(s(500)).max(50),
  fields: z.record(found), category: s(120), template: s(40).nullable(),
  checkpoint: z.object({ identity: z.literal(true), authenticity: z.literal(true), dates: z.literal(true), by: s(200), at: s(40) }).strict(),
}).strict();
const legalItem = z.object({ id: s(60).optional(), issue: s(20), act: s(200).min(1), provision: s(200).min(1), point: s(1000), source: s(300), url: s(500), status: z.enum(["Verified", "Unverified"]),
  note: s(500).optional(), verifiedBy: s(200).optional(), verifiedAt: s(40).optional(), verifiedUrl: s(500).optional(), origin: z.enum(["library", "ca"]).optional() }).strict();
const SUPPORT = ["Fully supported", "Partially supported", "Requires further evidence", "Requires legal interpretation", "Requires taxpayer clarification", "Requires CA decision"] as const;
const strategyIn = z.object({ rows: z.array(z.object({ issue: s(20), support: z.enum(SUPPORT), approach: s(2000).min(1) }).strict()).max(200) }).strict();
// Working statuses can be set directly; Approved / Submitted / outcomes only through their endpoints.
const WORK = ["Investigation", "Evidence review", "Drafting", "Pending documents", "Pending approval", "Needs consultant input"] as const;
const OUTCOMES = ["Awaiting department action", "Further information requested", "Hearing scheduled", "Assessment completed", "Demand raised", "Relief granted", "Appeal required", "Closed"] as const;

const fields = {
  ref: s(64).min(1), client: s(200).min(1), dept: z.enum(["Income Tax", "GST"]), section: s(40).min(1), title: s(300), din: s(120).nullable(), period: s(40).min(1), received: s(40),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), priority: z.enum(["Critical", "High", "Normal"]), status: z.enum(WORK), assignedCA: s(200),
  issues: z.array(issue).max(200), evidence: z.array(evidence).max(500), reconcile: z.array(reconcile).max(200), intake: intake.nullable(),
};
const timelineItem = z.object({ at: z.string().datetime(), text: s(2000).min(1) }).strict();
export const createSchema = z.object({ ...fields, din: fields.din.optional(), title: fields.title.optional(), received: fields.received.optional(), assignedCA: fields.assignedCA.optional(),
  status: s(60).optional(), reconcile: fields.reconcile.optional(), evidence: fields.evidence.optional(), intake: fields.intake.optional(), draft: draftIn.nullable().optional(), approval: z.null().optional(),
  timeline: z.array(timelineItem).max(200).optional(), linkedTo: s(64).optional() }).strict();
const patchSchema = z.object(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.optional()])) as { [K in keyof typeof fields]: z.ZodOptional<(typeof fields)[K]> })
  .extend({ draft: draftIn.optional(), legal: z.array(legalItem).max(100).optional(), strategy: strategyIn.optional(), event: s(2000).min(1).optional() }).strict();

export type Row = typeof taxNotices.$inferSelect;
// What Helm is doing in the background per case (AI drafts can take minutes). shortcut: in-memory, one API process; a restart leaves status "Drafting" and the CA simply drafts again.
const jobs = new Map<string, string>();
type EvRow = typeof taxNoticeEvents.$inferSelect;
const CREATE_KEYS = ["issues", "evidence", "reconcile", "intake"] as const;
const MATERIAL = ["issues", "evidence", "reconcile", "legal", "strategy", "draft"];

function dto(r: Row, events: EvRow[]) {
  const d = (r.data || {}) as any;
  return {
    id: r.id, ref: r.ref, client: r.client, dept: r.dept, section: r.section, title: r.title, din: r.din ?? undefined, period: r.period,
    received: r.received, deadline: r.deadline, priority: r.priority, status: r.status, assignedCA: r.assignedCA,
    issues: d.issues ?? [], evidence: d.evidence ?? [], reconcile: d.reconcile ?? [], draft: d.draft ?? undefined, approval: d.approval ?? undefined, intake: d.intake ?? undefined,
    findings: d.findings ?? [], strategy: d.strategy ?? undefined, legal: d.legal ?? [], annexures: d.annexures ?? [], versions: (d.versions ?? []).map(({ text, ...v }: any) => v),
    chat: d.chat ?? [], rounds: d.rounds ?? 0, loopFlag: d.loopFlag ?? null, submission: d.submission ?? undefined, followups: d.followups ?? [], brief: d.brief ?? undefined, sample: d.sample?.kind ?? undefined, linkedTo: d.linkedTo ?? undefined, related: d.related ?? [],
    timeline: events.filter((e) => e.noticeId === r.id).map((e) => ({ at: e.createdAt.toISOString(), text: e.text, actor: e.actor })),
    working: jobs.get(r.id) ?? null, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
  };
}
export const caseOf = (r: Row): Case => ({ ...(r.data as any), client: r.client, dept: r.dept, section: r.section, period: r.period, din: r.din ?? undefined, assignedCA: r.assignedCA, received: r.received,
  issues: (r.data as any).issues ?? [], evidence: (r.data as any).evidence ?? [], reconcile: (r.data as any).reconcile ?? [] });
const bad = (code: string, message: string, status = 400) => new AppError({ code, message, status, retryable: false });
const notFound = () => bad("not_found", "Notice not found", 404);
async function eventsFor(ids: string[]) {
  return ids.length ? getDb().select().from(taxNoticeEvents).where(inArray(taxNoticeEvents.noticeId, ids)).orderBy(desc(taxNoticeEvents.createdAt)) : [];
}

// ---------- G4 firm context ----------
export type Ctx = { firmId: string; role: "owner" | "ca" | "associate"; actor: string; userIds: string[] };
export async function firm(req: Request): Promise<Ctx> { return firmOf(req.user!); }
async function firmOf(me: { id: string; name?: string | null; email?: string | null }, via = ""): Promise<Ctx> {
  const actor = (me.name || me.email || "") + via;
  const [m] = await getDb().select().from(taxFirmMembers).where(eq(taxFirmMembers.email, (me.email || "").toLowerCase())).limit(1);
  const firmId = m && m.ownerUserId !== me.id ? m.ownerUserId : me.id;
  const emails = (await getDb().select({ email: taxFirmMembers.email }).from(taxFirmMembers).where(eq(taxFirmMembers.ownerUserId, firmId))).map((x) => x.email);
  const ids = emails.length ? (await getDb().select({ id: users.id }).from(users).where(inArray(users.email, emails))).map((u) => u.id) : [];
  return { firmId, role: firmId === me.id ? "owner" : (m!.role as Ctx["role"]), actor, userIds: [...new Set([firmId, ...ids])] };
}
export const needCA = (c: Ctx, what: string) => { if (c.role === "associate") throw bad("forbidden", `Only a CA can ${what} — ask a CA in your firm`, 403); };
export async function own(c: Ctx, id: string) {
  const [row] = await getDb().select().from(taxNotices).where(and(eq(taxNotices.id, id), eq(taxNotices.userId, c.firmId))).limit(1);
  if (!row) throw notFound();
  return row;
}
async function ownFile(c: Ctx, fileId: string) {
  const [f] = await getDb().select({ id: files.id }).from(files).where(and(eq(files.id, fileId), inArray(files.userId, c.userIds))).limit(1);
  if (!f) throw bad("not_found", "File not found", 404);
}
export async function addEvent(noticeId: string, userId: string, actor: string, text: string) {
  await getDb().insert(taxNoticeEvents).values({ id: newId("txe"), noticeId, userId, actor, text });
}
/** Firm people an alert goes to: the owner always, plus members with an account ("ca" leaves associates out). */
async function firmPeople(firmId: string, who: "all" | "ca") {
  const rows = await getDb().select({ id: users.id }).from(users).innerJoin(taxFirmMembers, sql`lower(${users.email}) = ${taxFirmMembers.email}`)
    .where(and(eq(taxFirmMembers.ownerUserId, firmId), ...(who === "ca" ? [eq(taxFirmMembers.role, "ca")] : [])));
  return [...new Set([firmId, ...rows.map((r) => r.id)])];
}
/** In-app alert for a case event (CA-12), one row per recipient; web push picks new rows up when it is configured. */
export async function alert(firmId: string, n: { id: string; ref: string; client: string }, title: string, body = "", o: { key?: string; who?: "all" | "ca" } = {}) {
  await getDb().insert(notifications).values((await firmPeople(firmId, o.who ?? "all")).map((userId) => ({ id: newId("ntf"), userId, title: `${n.ref} · ${title}`.slice(0, 300), body: `${n.client}${body ? ` — ${body}` : ""}`.slice(0, 2000), metadata: { kind: "tax", noticeId: n.id, ...(o.key ? { key: o.key } : {}) } })));
}
export const NOT_OPEN = ["Approved", "Submitted", ...OUTCOMES];
/** Deadline reminders (CA-12 core rule): open notices due within `days` or overdue get one alert per notice per day. */
export async function taxDeadlineScan(firmId?: string, days = 3) {
  const today = new Date().toISOString().slice(0, 10);
  const until = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  const rows = await getDb().select().from(taxNotices).where(and(sql`${taxNotices.deadline} <= ${until}`, sql`${taxNotices.status} not in (${sql.join(NOT_OPEN.map((x) => sql`${x}`), sql`, `)})`, ...(firmId ? [eq(taxNotices.userId, firmId)] : [])));
  let sent = 0;
  for (const r of rows) {
    const key = `tax-deadline:${r.id}:${today}`;
    const [dup] = await getDb().select({ id: notifications.id }).from(notifications).where(and(eq(notifications.userId, r.userId), sql`${notifications.metadata}->>'key' = ${key}`)).limit(1);
    if (dup) continue;
    const late = r.deadline < today;
    await alert(r.userId, r, late ? `Escalated: overdue since ${r.deadline}` : `Due ${r.deadline === today ? "today" : `on ${r.deadline}`}`, `status ${r.status}${r.assignedCA ? `, owner ${r.assignedCA}` : ""}`, { key });
    await addEvent(r.id, r.userId, "Helm", late ? `Reminder: deadline ${r.deadline} has passed and the reply is not approved` : `Reminder: deadline ${r.deadline} is close and the reply is not approved`);
    sent++;
  }
  return { checked: rows.length, sent };
}
export async function store(c: Ctx, row: Row, data: Record<string, unknown>, set: Record<string, unknown> = {}, event?: string) {
  const [upd] = await getDb().update(taxNotices).set({ ...set, data, updatedAt: new Date() }).where(and(eq(taxNotices.id, row.id), eq(taxNotices.userId, c.firmId))).returning();
  if (event) await addEvent(row.id, c.firmId, c.actor, event);
  return dto(upd, await eventsFor([row.id]));
}
export const isSubmitted = (r: Row) => r.status === "Submitted" || (OUTCOMES as readonly string[]).includes(r.status);
/** Recompute rule checks + WU-13 validation for the current draft text (facts may have changed). */
export function refreshDraft(data: any, r: Row) {
  if (!data.draft?.text) return;
  const c: Case = { ...caseOf(r), ...data };
  const ann = annexures(c); data.annexures = ann;
  data.draft = { ...data.draft, checks: checkRules(data.draft.text, c), validation: validateDraft(data.draft.text, c, ann) };
}
const notBusy = (id: string) => { if (jobs.has(id)) throw bad("busy", `Helm is still working on this case (${jobs.get(id)}) — try again when it finishes`, 409); };
/** Runs slow AI work after the request: answers within 20s with the case as it stands; the case updates itself when the work ends. */
async function inBackground(c: Ctx, id: string, label: string, work: () => Promise<string>) {
  notBusy(id); jobs.set(id, label);
  const p = work().catch(async (e: any) => {
    logger.error({ err: e?.message, id }, "tax background work failed");
    const r = await own(c, id).catch(() => null);
    if (r) { await store(c, r, r.data as any, { status: "Needs consultant input" }, `${label} failed: ${e?.message || e}`); await alert(c.firmId, r, `${label} failed`, "needs consultant input"); }
    return `${label} failed: ${e?.message || e}.`;
  }).finally(() => jobs.delete(id));
  const text = await Promise.race([p, new Promise<null>((ok) => setTimeout(() => ok(null), 20_000))]);
  return { notice: dto(await own(c, id), await eventsFor([id])), text: text ?? `${label} — the AI is still writing; the case updates itself when it is done.` };
}
export const draftReady = (d: any) => !!d?.checks?.every((x: any) => x.ok) && !!d?.validation?.ready;

// WU-01..03: read an uploaded notice (its extracted text) or pasted text into fields, classification and issue rows. Nothing is saved.
const extractSchema = z.object({ fileId: s(64).min(1).optional(), text: z.string().max(200_000).optional() }).strict().refine((b) => !!b.fileId !== !!b.text?.trim(), "Send fileId or text");
taxNoticesRouter.post("/extract", requireAuth, validateBody(extractSchema), async (req, res, next) => {
  try {
    const b = req.body as z.infer<typeof extractSchema>; let text = b.text ?? ""; let source = null as null | { fileId: string; fileName: string };
    if (b.fileId) {
      const st = await getFileProcessingState(req.user!.id, b.fileId);
      if (!st) throw bad("not_found", "File not found", 404);
      const d = st.derivative;
      if (!d || d.status === "queued" || d.status === "running") throw new AppError({ code: "processing", message: "The notice is still being read — try again in a few seconds", status: 409, retryable: true });
      if (d.status !== "succeeded" || !d.storageKey) throw bad("unreadable", "Could not read text from this file — upload a clearer copy or paste the text", 422);
      text = (await fs.readFile(resolveStoragePath(d.storageKey))).toString("utf8");
      source = { fileId: st.file.id, fileName: st.file.name };
    }
    if (!text.trim()) throw bad("unreadable", "The notice has no readable text — upload a clearer copy or paste the text", 422);
    res.json({ extraction: { ...extractNotice(text), source, extractedAt: new Date().toISOString() } });
  } catch (e) { next(e); }
});

taxNoticesRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const c = await firm(req);
    const rows = await getDb().select().from(taxNotices).where(eq(taxNotices.userId, c.firmId)).orderBy(asc(taxNotices.deadline)).limit(1000);
    const events = await eventsFor(rows.map((r) => r.id));
    res.json({ notices: rows.map((r) => dto(r, events)), role: c.role });
  } catch (e) { next(e); }
});

taxNoticesRouter.post("/deadline-scan", requireAuth, async (req, res, next) => {
  try { const c = await firm(req); res.json(await taxDeadlineScan(c.firmId, 3)); } catch (e) { next(e); }
});
taxNoticesRouter.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const row = await own(await firm(req), String(req.params.id));
    res.json({ notice: dto(row, await eventsFor([row.id])) });
  } catch (e) { next(e); }
});

export async function createNotice(c: Ctx, b: z.infer<typeof createSchema>) {
    const [dup] = await getDb().select({ id: taxNotices.id }).from(taxNotices).where(and(eq(taxNotices.userId, c.firmId), eq(taxNotices.ref, b.ref))).limit(1);
    if (dup) throw bad("conflict", `Notice ${b.ref} already exists`, 409);
    if (b.intake?.fileId) await ownFile(c, b.intake.fileId);
    const parent = b.linkedTo ? await own(c, b.linkedTo) : null;
    const data: Record<string, any> = {};
    for (const k of CREATE_KEYS) if (b[k] !== undefined && b[k] !== null) data[k] = b[k];
    if (b.draft) data.draft = { text: b.draft.text, attempts: b.draft.attempts ?? [] };
    if (parent) data.linkedTo = { id: parent.id, ref: parent.ref };
    const status = (WORK as readonly string[]).includes(b.status ?? "") ? b.status! : b.status ? "Needs consultant input" : "Investigation"; // imports never arrive approved
    const [row0] = await getDb().insert(taxNotices).values({
      id: newId("txn"), userId: c.firmId, ref: b.ref, client: b.client, dept: b.dept, section: b.section, title: b.title ?? "", din: b.din || null, period: b.period,
      received: b.received ?? "", deadline: b.deadline, priority: b.priority, status, assignedCA: b.assignedCA ?? c.actor, data,
    }).returning();
    let row = row0;
    if (data.draft) { refreshDraft(data, row); [row] = await getDb().update(taxNotices).set({ data }).where(eq(taxNotices.id, row.id)).returning(); }
    // Imported timelines keep their original times; a new notice gets one "registered" event.
    const timeline = b.timeline?.length ? b.timeline : [{ at: new Date().toISOString(), text: b.intake ? `Notice registered from ${b.intake.fileName || "pasted text"}; taxpayer identity, authenticity and dates confirmed by ${b.intake.checkpoint.by}` : parent ? `Follow-up notice registered for ${parent.ref}` : "Notice registered" }];
    await getDb().insert(taxNoticeEvents).values(timeline.map((t) => ({ id: newId("txe"), noticeId: row.id, userId: c.firmId, actor: c.actor, text: t.text, createdAt: new Date(t.at) })));
    if (parent) await store(c, parent, { ...(parent.data as any), related: [...((parent.data as any).related ?? []), { id: row.id, ref: row.ref, section: row.section, at: new Date().toISOString() }] }, {}, `Follow-up notice ${row.ref} (section ${row.section}) registered`);
    await alert(c.firmId, row, "New notice registered", `${row.dept} section ${row.section}, reply due ${row.deadline}`, { who: "ca" });
    return dto(row, await eventsFor([row.id]));
}
taxNoticesRouter.post("/", requireAuth, validateBody(createSchema), async (req, res, next) => {
  try {
    const c = await firm(req); res.status(201).json({ notice: await createNotice(c, req.body as z.infer<typeof createSchema>) });
  } catch (e) { next(e); }
});

taxNoticesRouter.patch("/:id", requireAuth, validateBody(patchSchema), async (req, res, next) => {
  try {
    const b = req.body as z.infer<typeof patchSchema>; const c = await firm(req);
    const prev = await own(c, String(req.params.id)); const old = prev.data as any; notBusy(prev.id);
    const { event, ...rest } = b;
    const material = MATERIAL.filter((k) => (rest as any)[k] !== undefined);
    if (material.length && isSubmitted(prev)) throw bad("submitted", "This reply was submitted — record a follow-up or register a follow-up notice instead", 409);
    const data: any = { ...old }; const set: Record<string, unknown> = {}; const events: string[] = event ? [event] : [];
    for (const k of ["issues", "evidence", "intake"] as const) if (rest[k] !== undefined) { if (rest[k] === null) delete data[k]; else data[k] = rest[k]; }
    if (rest.reconcile) data.reconcile = rest.reconcile.map((r) => (r.issue ? settleRecon(r as any) : r));
    if (rest.strategy) {
      const same = JSON.stringify(rest.strategy.rows) === JSON.stringify(old.strategy?.rows ?? []);
      data.strategy = { rows: rest.strategy.rows, validatedBy: same ? old.strategy?.validatedBy ?? null : null, validatedAt: same ? old.strategy?.validatedAt ?? null : null };
      if (!same && old.strategy?.validatedBy) events.push("Response strategy changed — CA validation needed again");
    }
    if (rest.legal) {
      // A citation stays Verified only if it was verified here before and is unchanged; anything else arrives Unverified (WU-09 control).
      const before = new Map(((old.legal ?? []) as any[]).map((l) => [l.id, l]));
      data.legal = rest.legal.map((l) => {
        const p = l.id ? before.get(l.id) : undefined;
        const keep = p && p.status === "Verified" && l.status === "Verified" && p.act === l.act && p.provision === l.provision && p.point === l.point;
        const base = { ...l, id: l.id || newId("lgl"), origin: p?.origin ?? l.origin ?? "ca" };
        if (keep) return { ...base, verifiedBy: p.verifiedBy, verifiedAt: p.verifiedAt, verifiedUrl: p.verifiedUrl };
        const { verifiedBy, verifiedAt, verifiedUrl, ...u } = base; return { ...u, status: "Unverified" };
      });
    }
    if (rest.draft) data.draft = { ...(old.draft ?? { attempts: [] }), text: rest.draft.text };
    for (const k of ["ref", "client", "dept", "section", "title", "din", "period", "received", "deadline", "priority", "status", "assignedCA"] as const) if (rest[k] !== undefined) set[k] = k === "din" ? (rest[k] || null) : rest[k];
    if (rest.intake?.fileId) await ownFile(c, rest.intake.fileId);
    if (rest.ref && rest.ref !== prev.ref) {
      const [dup] = await getDb().select({ id: taxNotices.id }).from(taxNotices).where(and(eq(taxNotices.userId, c.firmId), eq(taxNotices.ref, rest.ref))).limit(1);
      if (dup) throw bad("conflict", `Notice ${rest.ref} already exists`, 409);
    }
    const merged = { ...prev, ...set } as Row;
    refreshDraft(data, merged);
    // Any material change after approval invalidates it (WU-14).
    if (old.approval && (material.length || ["client", "period", "din", "section", "dept"].some((k) => set[k] !== undefined))) {
      const textChanged = rest.draft && hash(rest.draft.text) !== old.approval.textHash;
      if (textChanged || material.some((k) => k !== "draft")) { delete data.approval; set.status = "Needs consultant input"; events.push(textChanged ? "Draft edited after approval — approval withdrawn" : "Case facts changed after approval — approval withdrawn"); }
    }
    // A draft edit, or a fact change under a waiting draft, moves the case by the server's checks.
    if (!data.approval && !rest.status && data.draft?.text && (rest.draft || (material.length && ["Pending approval", "Needs consultant input"].includes(prev.status))))
      set.status = draftReady(data.draft) ? "Pending approval" : "Needs consultant input";
    const out = await store(c, prev, data, set);
    for (const e of events) await addEvent(prev.id, c.firmId, c.actor, e);
    res.json({ notice: events.length ? dto((await own(c, prev.id)), await eventsFor([prev.id])) : out });
  } catch (e) { next(e); }
});

// ---------- TN-2: evidence matching (WU-04..06) and client document requests (G6) ----------
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
async function runMatch(c: Ctx, row: Row) {
  const n = dto(row, []);
  // shortcut: newest 200 files of the firm are searched; add folder/period filters when firms keep thousands.
  const fl = await getDb().select().from(files).where(inArray(files.userId, c.userIds)).orderBy(desc(files.createdAt)).limit(200);
  const ders = fl.length ? await getDb().select().from(fileDerivatives).where(and(inArray(fileDerivatives.userId, c.userIds), eq(fileDerivatives.kind, "markdown"), inArray(fileDerivatives.fileId, fl.map((f) => f.id)))) : [];
  const cands: Candidate[] = [], sizes = new Map<number, number>();
  for (const f of fl) sizes.set(f.sizeBytes, (sizes.get(f.sizeBytes) ?? 0) + 1);
  for (const f of fl) {
    const d = ders.find((x) => x.fileId === f.id); const m = (f.metadata || {}) as any;
    let text: string | null = null, h = f.id;
    if (sizes.get(f.sizeBytes)! > 1) try { h = sha(await readStoredFile(f.storageKey)); } catch { /* file gone from disk: treated as unique */ } // only same-size files can be duplicates
    if (d?.status === "succeeded" && d.storageKey) text = await fs.readFile(resolveStoragePath(d.storageKey), "utf8").then((t) => t.slice(0, 200_000)).catch(() => null);
    cands.push({ id: f.id, name: f.name, text, readable: text !== null, hash: h, createdAt: f.createdAt.toISOString(), forNotice: m.taxNoticeId, forDoc: m.taxDoc });
  }
  const fields = (n.intake as any)?.fields ?? {};
  const r = matchEvidence({ id: row.id, client: row.client, period: row.period, pan: fields.pan?.value, gstin: fields.gstin?.value, noticeFileId: (n.intake as any)?.fileId, issues: n.issues, evidence: n.evidence }, cands);
  const prior = (await getDb().select({ ref: taxNotices.ref, section: taxNotices.section, period: taxNotices.period }).from(taxNotices).where(and(eq(taxNotices.userId, c.firmId), eq(taxNotices.client, row.client))))
    .filter((p) => p.ref !== row.ref);
  const count = (st: string) => r.evidence.filter((e) => e.auto && e.verification === st).length;
  const summary = `${count("Verified")} verified, ${count("Extracted, not verified") + count("Incomplete") + count("Conflicting")} to check, ${count("Missing")} missing`;
  return { evidence: r.evidence, report: { ...r.report, priorNotices: prior, searched: cands.length }, summary };
}

// Case steps shared by the buttons and the assistant. Each re-checks its own preconditions.
export async function stepMatch(c: Ctx, row: Row) {
  notBusy(row.id);
  if (isSubmitted(row)) throw bad("submitted", "This reply was submitted — evidence is frozen", 409);
  const m = await runMatch(c, row);
  const data: any = { ...(row.data as any), evidence: m.evidence }; refreshDraft(data, row);
  return { notice: await store(c, row, data, {}, `Evidence matched: ${m.summary}`), report: m.report, text: `Evidence matched: ${m.summary}.` };
}
taxNoticesRouter.post("/:id/evidence/match", requireAuth, async (req, res, next) => {
  try {
    const c = await firm(req); const r = await stepMatch(c, await own(c, String(req.params.id)));
    res.json({ notice: r.notice, report: r.report });
  } catch (e) { next(e); }
});

const MISSING = ["Missing", "Incomplete", "Conflicting"];
const reqSchema = z.object({ docs: z.array(z.object({ doc: s(300).min(1), issue: s(120) }).strict()).min(1).max(30).optional(), days: z.number().int().min(1).max(30).default(14) }).strict();
export const reqDto = (r: typeof taxDocRequests.$inferSelect) => ({ id: r.id, docs: r.docs.map((d) => ({ doc: d.doc, issue: d.issue, received: d.received?.length ?? 0, unavailable: d.unavailable ?? null, rejected: d.rejected ?? null, thread: d.thread ?? [] })), message: r.message, expiresAt: r.expiresAt.toISOString(), revoked: !!r.revokedAt, createdAt: r.createdAt.toISOString() });

export async function createDocRequest(c: Ctx, row: Row, b: z.infer<typeof reqSchema>) {
    const docs = b.docs ?? (((row.data as any).evidence ?? []) as any[]).filter((e) => e.auto && MISSING.includes(e.verification)).map((e) => ({ doc: e.doc, issue: e.issue })).slice(0, 30);
    if (!docs.length) throw bad("nothing_missing", "No missing documents — run Find & verify first, or pick documents");
    const token = randomBytes(24).toString("base64url"), expiresAt = new Date(Date.now() + b.days * 864e5);
    const message = requestMessage(row.client, row.ref, row.period, docs);
    const [r] = await getDb().insert(taxDocRequests).values({ id: newId("txr"), noticeId: row.id, userId: c.firmId, tokenHash: sha(token), docs, message, expiresAt }).returning();
    await addEvent(row.id, c.firmId, c.actor, `Upload link created for ${docs.length} document(s), valid until ${expiresAt.toISOString().slice(0, 10)} — not sent; share it with the client`);
    return { ...reqDto(r), token, path: `/r/${token}` }; // the token is shown once; only its hash is stored
}
taxNoticesRouter.post("/:id/requests", requireAuth, validateBody(reqSchema), async (req, res, next) => {
  try {
    const c = await firm(req); res.status(201).json({ request: await createDocRequest(c, await own(c, String(req.params.id)), req.body as z.infer<typeof reqSchema>) });
  } catch (e) { next(e); }
});
taxNoticesRouter.get("/:id/requests", requireAuth, async (req, res, next) => {
  try {
    const c = await firm(req); const row = await own(c, String(req.params.id));
    const rs = await getDb().select().from(taxDocRequests).where(and(eq(taxDocRequests.noticeId, row.id), eq(taxDocRequests.userId, c.firmId))).orderBy(desc(taxDocRequests.createdAt));
    res.json({ requests: rs.map(reqDto) });
  } catch (e) { next(e); }
});
taxNoticesRouter.post("/:id/requests/:rid/revoke", requireAuth, async (req, res, next) => {
  try {
    const c = await firm(req); const row = await own(c, String(req.params.id));
    const [r] = await getDb().update(taxDocRequests).set({ revokedAt: new Date() }).where(and(eq(taxDocRequests.id, String(req.params.rid)), eq(taxDocRequests.noticeId, row.id), eq(taxDocRequests.userId, c.firmId))).returning();
    if (!r) throw notFound();
    await addEvent(row.id, c.firmId, c.actor, "Upload link revoked");
    res.json({ request: reqDto(r) });
  } catch (e) { next(e); }
});

// ---------- TN-3: investigation (WU-07), reconciliation (WU-08), legal research (WU-09) ----------
function investigateInto(data: any, row: Row) {
  const c: Case = { ...caseOf(row), ...data };
  const inv = investigate(c);
  const oldRows = new Map(((data.strategy?.rows ?? []) as any[]).map((r) => [r.issue, r]));
  // The CA's wording survives when the support class is unchanged; a changed class needs the CA again.
  const rows = inv.strategy.map((r) => (oldRows.get(r.issue)?.support === r.support ? oldRows.get(r.issue) : r));
  const same = JSON.stringify(rows) === JSON.stringify(data.strategy?.rows ?? []);
  data.findings = inv.findings;
  data.strategy = { rows, validatedBy: same ? data.strategy?.validatedBy ?? null : null, validatedAt: same ? data.strategy?.validatedAt ?? null : null };
  data.reconcile = [...((data.reconcile ?? []) as any[]).filter((r) => !r.issue), ...buildRecon({ ...c, reconcile: data.reconcile ?? [] })];
  data.legal = legalResearch({ ...c, legal: data.legal });
  refreshDraft(data, row);
  return inv;
}
export async function stepInvestigate(c: Ctx, row: Row) {
  notBusy(row.id);
  if (isSubmitted(row)) throw bad("submitted", "This reply was submitted — investigation is frozen", 409);
  const data: any = { ...(row.data as any) }; const inv = investigateInto(data, row);
  const tally = (x: string) => inv.findings.filter((f) => f.support === x).length;
  const text = `Investigation: ${tally("Fully supported")} fully supported, ${tally("Partially supported")} partly, ${inv.findings.length - tally("Fully supported") - tally("Partially supported")} need evidence / clarification / CA decision`;
  return { notice: await store(c, row, data, {}, text), text: text + "." };
}
taxNoticesRouter.post("/:id/investigate", requireAuth, async (req, res, next) => {
  try {
    const c = await firm(req); res.json({ notice: (await stepInvestigate(c, await own(c, String(req.params.id)))).notice });
  } catch (e) { next(e); }
});

const verifySchema = z.object({ url: s(500).min(1), note: s(500).optional() }).strict();
export async function verifyLegal(c: Ctx, row: Row, lid: string, b: z.infer<typeof verifySchema>) {
  needCA(c, "verify a legal citation"); notBusy(row.id);
  if (!officialSource(b.url)) throw bad("unofficial_source", "Verify against an official source (https on a .gov.in or .nic.in site)");
  const data: any = { ...(row.data as any) }; const list = (data.legal ?? []) as any[];
  const l = list.find((x) => x.id === lid); if (!l) throw bad("not_found", "Citation not found", 404);
  data.legal = list.map((x) => (x === l ? { ...x, status: "Verified", verifiedBy: c.actor, verifiedAt: new Date().toISOString(), verifiedUrl: b.url, ...(b.note ? { note: b.note } : {}) } : x));
  refreshDraft(data, row);
  return store(c, row, data, {}, `${l.provision} of the ${l.act} verified by ${c.actor} against ${new URL(b.url).hostname}`);
}
taxNoticesRouter.post("/:id/legal/:lid/verify", requireAuth, validateBody(verifySchema), async (req, res, next) => {
  try { const c = await firm(req); res.json({ notice: await verifyLegal(c, await own(c, String(req.params.id)), String(req.params.lid), req.body as z.infer<typeof verifySchema>) }); } catch (e) { next(e); }
});

// ---------- TN-4: strategy checkpoint (WU-10), drafting (WU-11/12) and validation (WU-13) ----------
export async function validateStrategy(c: Ctx, row: Row) {
  needCA(c, "validate the response strategy"); notBusy(row.id);
  const data: any = { ...(row.data as any) };
  if (!data.strategy?.rows?.length) throw bad("no_strategy", "Run the investigation first — there is no strategy to validate");
  data.strategy = { ...data.strategy, validatedBy: c.actor, validatedAt: new Date().toISOString() }; refreshDraft(data, row);
  return store(c, row, data, {}, `Response strategy validated by ${c.actor}`);
}
taxNoticesRouter.post("/:id/strategy/validate", requireAuth, async (req, res, next) => {
  try { const c = await firm(req); res.json({ notice: await validateStrategy(c, await own(c, String(req.params.id))) }); } catch (e) { next(e); }
});

const AI_SYS = "You draft replies to Indian tax notices for a chartered accountant. Use ONLY the facts given; never invent amounts, dates, DINs, documents or legal authorities. " +
  "Cite only the legal provisions listed as verified. Refer to supporting documents only by the annexure letters given. Mark any document that is not available as \"to be furnished\". " +
  "Follow this structure: recipient and subject; taxpayer details; notice reference; preliminary submission; point-wise answers (repeat each question verbatim); financial explanation; legal submissions; documents enclosed; conclusion; verification and the authorised representative. Output the letter text only.";
async function aiLetter(userId: string, c: Case, ann: any[], previous: string, failed: string[], instruction: string) {
  if (!aiConfig.apiKey) return null;
  const facts = { client: c.client, taxpayerIds: c.intake?.fields ? { pan: c.intake.fields.pan?.value, gstin: c.intake.fields.gstin?.value, noticeDate: c.intake.fields.noticeDate?.value } : {}, dept: c.dept, section: c.section, period: c.period, din: c.din ?? null,
    assignedCA: c.assignedCA, issues: c.issues.map((i) => ({ ask: i.ask, amount: i.amount ?? null })), findings: c.findings, strategy: c.strategy?.rows, reconciliation: c.reconcile.filter((r) => r.issue),
    verifiedLaw: (c.legal ?? []).filter((l) => l.status === "Verified").map((l) => ({ act: l.act, provision: l.provision, point: l.point })),
    annexures: ann.map((a) => ({ letter: a.letter, title: a.title })), toBeFurnished: c.evidence.filter((e) => e.availability !== "Available").map((e) => e.doc), rulePack: packFor(c)?.rules.map((r) => `${r.label}: ${r.fix}`) };
  const ask = previous ? `Rebuild this draft. It failed: ${failed.join("; ")}.${instruction ? ` CA instruction: ${instruction}` : ""}\nFacts: ${JSON.stringify(facts)}\nPrevious draft:\n${previous}` : `Draft the reply.${instruction ? ` CA instruction: ${instruction}` : ""}\nFacts: ${JSON.stringify(facts)}`;
  try {
    // Reasoning models spend part of max_tokens thinking; the letter needs room after that.
    const r: any = await aiComplete({ temperature: 0.2, max_tokens: 12000, messages: [{ role: "system", content: AI_SYS }, { role: "user", content: ask }] }, { userId, purpose: "tax_notice_draft", hide: [c.client], timeoutMs: 240_000, maxRetries: 0 });
    const text = String(r?.choices?.[0]?.message?.content ?? "").trim();
    if (!text) logger.warn({ finish: r?.choices?.[0]?.finish_reason, usage: r?.usage }, "tax draft AI returned no letter; using the rule template");
    return text ? { text, source: `AI · ${r.modelUsed}` } : null;
  } catch (e: any) { logger.warn({ err: e?.message }, "tax draft AI failed; using the rule template"); return null; }
}
/** Draft → check → rebuild (max 3); saves a new version. Used by /draft and by the CA's return-to-AI loop. */
export async function draftVersion(c: Ctx, row: Row, data: any, instruction: string, task?: { kind: string; text: string }, useAi = true) {
  const cs: Case = { ...caseOf(row), ...data }; const ann = annexures(cs);
  const prevText: string = data.draft?.text ?? "";
  const attempts = [...(data.draft?.attempts ?? [])];
  let text = "", checks: any[] = [], validation: any = { checks: [], ready: false }, source = "";
  for (let k = 0; k < 3; k++) {
    const failed = k ? [...checks.filter((x) => !x.ok).map((x) => x.label), ...validation.checks.filter((x: any) => !x.ok && x.blocking).map((x: any) => `${x.label} (${x.detail})`)] : [];
    const ai = !useAi ? null : await aiLetter(c.firmId, cs, ann, k ? text : "", failed, instruction);
    text = ai?.text ?? templateDraft(cs, ann); source = ai?.source ?? (!useAi ? "Rule template (example)" : aiConfig.apiKey ? "Rule template (AI unavailable or empty)" : "Rule template (no AI model connected)");
    checks = checkRules(text, cs); validation = validateDraft(text, cs, ann);
    attempts.push({ n: attempts.length + 1, at: new Date().toISOString(), source, failed: [...checks.filter((x) => !x.ok).map((x) => x.label), ...validation.checks.filter((x: any) => !x.ok && x.blocking).map((x: any) => `${x.label} — ${x.detail}`.slice(0, 300))] });
    if ((checks.every((x) => x.ok) && validation.ready) || !ai) break; // a template rebuild gives the same letter again
    if (k === 2) { // three AI attempts failed: fall back to the rule template if it passes
      const t = templateDraft(cs, ann), tc = checkRules(t, cs), tv = validateDraft(t, cs, ann);
      if (tc.every((x) => x.ok) && tv.ready) { text = t; checks = tc; validation = tv; source = "Rule template (AI draft failed 3 checks)"; attempts.push({ n: attempts.length + 1, at: new Date().toISOString(), source, failed: [] }); }
    }
  }
  const versions = [...(data.versions ?? [])];
  const v = versions.length + 1;
  versions.push({ v, at: new Date().toISOString(), source, text, textHash: hash(text), checksOk: checks.every((x) => x.ok), ready: validation.ready, ...(task ? { task } : {}), changed: prevText ? changed(prevText, text) : null });
  data.versions = versions.slice(-50); data.annexures = ann;
  data.draft = { text, checks, attempts: attempts.slice(-200), validation, version: v };
  delete data.approval;
  return { v, ok: checks.every((x) => x.ok) && validation.ready, checks, validation, prevText, text };
}
async function stepDraft(c: Ctx, row: Row, instruction: string) {
  const data: any = { ...(row.data as any) };
  if (isSubmitted(row)) throw bad("submitted", "This reply was submitted — register a follow-up notice for a new reply", 409);
  if (data.approval) throw bad("approved_locked", "The approved version is locked — return it to the AI with a task to change it", 409);
  if (data.issues?.length && !data.strategy?.validatedBy) throw bad("strategy_not_validated", "Run the investigation and have a CA validate the response strategy before drafting (WU-10)", 409);
  notBusy(row.id); await store(c, row, data, { status: "Drafting" });
  return inBackground(c, row.id, "Drafting the reply", async () => {
    const now = await own(c, row.id), d: any = { ...(now.data as any) };
    const r = await draftVersion(c, now, d, instruction);
    const fails = r.checks.filter((x) => !x.ok).length + r.validation.checks.filter((x: any) => !x.ok && x.blocking).length;
    const text = r.ok ? `Draft v${r.v} passes every rule and validation check — sent for CA approval` : `Draft v${r.v}: ${fails} check(s) still fail — consultant input needed`;
    await store(c, now, d, { status: r.ok ? "Pending approval" : "Needs consultant input" }, text);
    await alert(c.firmId, now, r.ok ? "Draft ready for your approval" : "Draft needs consultant input", "", { who: r.ok ? "ca" : "all" });
    return text + ".";
  });
}
const draftSchema = z.object({ instruction: s(2000).optional() }).strict();
taxNoticesRouter.post("/:id/draft", requireAuth, validateBody(draftSchema), async (req, res, next) => {
  try {
    const c = await firm(req);
    res.json({ notice: (await stepDraft(c, await own(c, String(req.params.id)), (req.body as z.infer<typeof draftSchema>).instruction ?? "")).notice });
  } catch (e) { next(e); }
});

// ---------- TN-5: CA decision loop (WU-14) and submission (WU-15) ----------
const approveSchema = z.object({ exception: s(2000).optional() }).strict();
export async function approveReply(c: Ctx, row: Row, exception?: string) {
    needCA(c, "approve a reply"); notBusy(row.id); const data: any = { ...(row.data as any) }; exception = exception?.trim();
    if (isSubmitted(row)) throw bad("submitted", "Already submitted", 409);
    if (!data.draft?.text) throw bad("no_draft", "There is no draft to approve");
    refreshDraft(data, row);
    if (!draftReady(data.draft) && (!exception || exception.length < 10)) throw bad("not_ready", "The draft fails rule or validation checks — fix them or approve with a recorded exception (at least 10 characters)", 409);
    const textHash = hash(data.draft.text);
    const versions = [...(data.versions ?? [])];
    let v = [...versions].reverse().find((x: any) => x.textHash === textHash)?.v;
    if (!v) { v = versions.length + 1; versions.push({ v, at: new Date().toISOString(), source: `Edited by ${c.actor}`, text: data.draft.text, textHash, checksOk: data.draft.checks.every((x: any) => x.ok), ready: data.draft.validation.ready, changed: changed(versions.at(-1)?.text ?? "", data.draft.text) }); }
    data.versions = versions.map((x: any) => (x.v === v ? { ...x, decision: { kind: "approved", by: c.actor, at: new Date().toISOString(), ...(exception ? { exception } : {}) } } : x));
    data.approval = { by: c.actor, at: new Date().toISOString(), version: v, textHash, ...(exception ? { exception } : {}) };
    data.rounds = 0; data.loopFlag = null;
    data.chat = [...(data.chat ?? []), { at: new Date().toISOString(), who: "CA", name: c.actor, text: `Approved version ${v}${exception ? ` with exception: ${exception}` : ""}. Locked for submission.`, v }];
    await alert(c.firmId, row, `Reply v${v} approved`, `by ${c.actor} — ready to submit`);
    return (await store(c, row, data, { status: "Approved" }, exception ? `Version ${v} approved by ${c.actor} with recorded exception: ${exception}` : `Version ${v} approved and locked by ${c.actor}`));
}
taxNoticesRouter.post("/:id/approve", requireAuth, validateBody(approveSchema), async (req, res, next) => {
  try {
    const c = await firm(req); res.json({ notice: await approveReply(c, await own(c, String(req.params.id)), (req.body as z.infer<typeof approveSchema>).exception) });
  } catch (e) { next(e); }
});

const returnSchema = z.object({ kind: z.enum(["re-verify", "redraft"]), task: s(2000).min(5) }).strict();
export async function returnDraft(c: Ctx, row: Row, b: z.infer<typeof returnSchema>) {
    needCA(c, "return a draft to the AI"); const data: any = { ...(row.data as any) };
    if (isSubmitted(row)) throw bad("submitted", "Already submitted — register a follow-up notice instead", 409);
    if (!data.draft?.text) throw bad("no_draft", "There is no draft yet — generate one first");
    const rounds = (data.rounds ?? 0) + 1;
    if (rounds > 3) throw bad("manual_takeover", "Three rounds without approval — this case is flagged for the CA to finish manually (edit the draft, then approve)", 409);
    const fromV = data.draft.version ?? (data.versions?.length || 0);
    data.versions = (data.versions ?? []).map((x: any) => (x.v === fromV ? { ...x, decision: { kind: "returned", by: c.actor, at: new Date().toISOString(), reason: b.task } } : x));
    const now = () => new Date().toISOString();
    const chat = [...(data.chat ?? []), { at: now(), who: "CA", name: c.actor, text: `${b.kind === "re-verify" ? "Re-verify" : "Redraft"} v${fromV}: ${b.task}`, v: fromV }];
    notBusy(row.id);
    data.chat = chat.slice(-200); data.rounds = rounds;
    if (rounds === 3) data.loopFlag = { at: now(), rounds };
    await store(c, row, data, { status: "Drafting" }, `${c.actor} returned v${fromV} to the AI (${b.kind}): ${b.task}`);
    await alert(c.firmId, row, "Changes requested", b.task.slice(0, 200));
    const out = await inBackground(c, row.id, b.kind === "re-verify" ? "Re-verifying and redrafting" : "Redrafting", async () => {
    const row2 = await own(c, row.id), data2: any = { ...(row2.data as any) };
    const did: string[] = [];
    if (b.kind === "re-verify") {
      const m = await runMatch(c, row2); data2.evidence = m.evidence; did.push(`re-matched evidence (${m.summary})`);
      investigateInto(data2, row2); did.push("re-ran the investigation, reconciliation and legal list");
    }
    const r = await draftVersion(c, row2, data2, b.task, { kind: b.kind, text: b.task });
    const unresolved = [
      ...((data2.findings ?? []) as any[]).flatMap((f) => f.caQuestions.slice(0, 2)),
      ...((data2.legal ?? []) as any[]).filter((l) => l.status !== "Verified").map((l) => `${l.provision} is not verified — left out of the legal submissions`),
      ...(data2.findings?.length && !data2.strategy?.validatedBy ? ["The response strategy changed and needs your validation"] : []),
    ].slice(0, 6);
    const ch = changed(r.prevText, r.text);
    const msg = { at: now(), who: "AI", name: "Helm", v: r.v, text: [`Version ${r.v} ready: ${did.length ? did.join("; ") + "; " : ""}${ch.added + ch.removed ? `redrafted following your task (+${ch.added} / −${ch.removed} lines)` : "the text did not change — the AI could not apply your task, so edit the draft yourself or try again"}. ${r.ok ? "All rule and validation checks pass." : `${r.checks.filter((x) => !x.ok).length + r.validation.checks.filter((x: any) => !x.ok && x.blocking).length} check(s) still fail.`}`,
      ...(unresolved.length ? [`Could not resolve without you: ${unresolved.join(" · ")}`] : [])].join(" ") };
    data2.chat = [...(data2.chat ?? []), msg].slice(-200);
    await store(c, row2, data2, { status: r.ok ? "Pending approval" : "Needs consultant input" });
    await alert(c.firmId, row2, r.ok ? "Rebuilt draft ready for your approval" : "Rebuilt draft needs consultant input", "", { who: r.ok ? "ca" : "all" });
    await addEvent(row.id, c.firmId, "Helm", `Version ${r.v} returned to CA review${rounds === 3 ? " — 3 rounds without approval: flagged for the CA to take over manually" : ""}`);
    return msg.text;
    });
    return out.notice;
}
taxNoticesRouter.post("/:id/return", requireAuth, validateBody(returnSchema), async (req, res, next) => {
  try {
    const c = await firm(req); res.json({ notice: await returnDraft(c, await own(c, String(req.params.id)), req.body as z.infer<typeof returnSchema>) });
  } catch (e) { next(e); }
});

const PORTAL: Record<string, string> = { "Income Tax": "Income-tax e-filing portal — e-Proceedings response by the authorised person", GST: "GST portal — reply against the notice reference (Form DRC-06 where applicable)" };
function checklist(row: Row) {
  const d = row.data as any; const c = caseOf(row);
  const unchanged = !!d.approval && hash(d.draft?.text ?? "") === d.approval.textHash;
  const ann = (d.annexures ?? []) as any[];
  return [
    { id: "approved", label: "Approved version exists", ok: row.status === "Approved" && !!d.approval, detail: d.approval ? `v${d.approval.version} by ${d.approval.by}` : "Approve the reply first" },
    { id: "unchanged", label: "Final text is exactly the approved version", ok: unchanged, detail: unchanged ? "" : "The draft changed after approval" },
    { id: "validation", label: "Validation report passes (or exception recorded)", ok: draftReady(d.draft) || !!d.approval?.exception, detail: d.approval?.exception ? `Exception: ${d.approval.exception}` : "" },
    { id: "annexures", label: "Every annexure has its document", ok: ann.every((a) => a.fileId || a.generated), detail: ann.filter((a) => !a.fileId && !a.generated).map((a) => a.letter).join(", ") },
    { id: "deadline", label: "Within the response deadline", ok: row.deadline >= new Date().toISOString().slice(0, 10), detail: `Due ${row.deadline} — if passed, file with an adjournment / condonation request`, blocking: false },
    { id: "portal", label: `Portal: ${PORTAL[c.dept]}`, ok: true, detail: "Helm never logs in or files. The authorised person submits and enters the acknowledgement below.", blocking: false },
  ].map((x: any) => ({ blocking: true, ...x }));
}
taxNoticesRouter.get("/:id/submission/checklist", requireAuth, async (req, res, next) => {
  try {
    const row = await own(await firm(req), String(req.params.id)); const d = row.data as any;
    res.json({ checklist: checklist(row), package: d.approval ? { version: d.approval.version, text: d.draft?.text ?? "", annexures: d.annexures ?? [] } : null });
  } catch (e) { next(e); }
});
const submitSchema = z.object({ ackNumber: s(120).min(3), submittedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), portal: s(200).min(2), ackFileId: s(64).optional() }).strict();
export async function recordSubmission(c: Ctx, row: Row, b: z.infer<typeof submitSchema>) {
    needCA(c, "record a submission"); notBusy(row.id);
    if (isSubmitted(row)) throw bad("submitted", "Already submitted", 409);
    const failing = checklist(row).filter((x) => x.blocking && !x.ok);
    if (failing.length) throw bad("not_ready", `Not ready to submit: ${failing.map((x) => x.label).join("; ")}`, 409);
    if (b.ackFileId) await ownFile(c, b.ackFileId);
    const d: any = { ...(row.data as any) };
    // WU-15 step 9: keep the exact submitted text and a fingerprint of every annexure file.
    const fl = await getDb().select().from(files).where(inArray(files.id, ((d.annexures ?? []) as any[]).map((a) => a.fileId).filter(Boolean).concat(["-"])));
    const annex = await Promise.all(((d.annexures ?? []) as any[]).map(async (a) => {
      const f = fl.find((x) => x.id === a.fileId);
      return { letter: a.letter, title: a.title, fileId: a.fileId, sha256: f ? await readStoredFile(f.storageKey).then(sha).catch(() => null) : null };
    }));
    d.submission = { deadline: row.deadline, ackNumber: b.ackNumber, submittedOn: b.submittedOn, portal: b.portal, ackFileId: b.ackFileId ?? null, by: c.actor, at: new Date().toISOString(), version: d.approval.version, textHash: d.approval.textHash, text: d.draft.text, annexures: annex };
    await alert(c.firmId, row, "Reply submitted", `acknowledgement ${b.ackNumber}`);
    return (await store(c, row, d, { status: "Submitted" }, `Submitted on ${b.portal} on ${b.submittedOn} by ${c.actor} — acknowledgement ${b.ackNumber} (version ${d.approval.version})`));
}
taxNoticesRouter.post("/:id/submission", requireAuth, validateBody(submitSchema), async (req, res, next) => {
  try {
    const c = await firm(req); res.json({ notice: await recordSubmission(c, await own(c, String(req.params.id)), req.body as z.infer<typeof submitSchema>) });
  } catch (e) { next(e); }
});

// ---------- TN-6: follow-up and closure (WU-16) ----------
const followSchema = z.object({ outcome: z.enum(OUTCOMES), note: s(2000).default(""), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), demand: s(60).optional() }).strict();
export async function recordFollowup(c: Ctx, row: Row, b: z.infer<typeof followSchema>) {
    if (!isSubmitted(row)) throw bad("not_submitted", "Record the submission first — follow-ups track what happens after the reply is filed", 409);
    if (["Hearing scheduled", "Further information requested"].includes(b.outcome) && !b.deadline) throw bad("deadline_required", "Enter the hearing date / new due date");
    const d: any = { ...(row.data as any), followups: [...((row.data as any).followups ?? []), { ...b, by: c.actor, at: new Date().toISOString() }] };
    if (b.outcome === "Closed") { // CA-11 closure: a CA closes with the final communication noted; client links stop working
      if (c.role === "associate") throw bad("forbidden", "Only a CA or the firm owner can close a case", 403);
      if (!b.note.trim()) throw bad("note_required", "Note the final outcome or communication before closing the case");
      await getDb().update(taxDocRequests).set({ revokedAt: new Date() }).where(and(eq(taxDocRequests.noticeId, row.id), sql`${taxDocRequests.revokedAt} is null`));
    }
    const set: Record<string, unknown> = { status: b.outcome };
    if (b.deadline) set.deadline = b.deadline;
    await alert(c.firmId, row, b.outcome, b.deadline ? `next date ${b.deadline}` : b.note.slice(0, 200));
    return (await store(c, row, d, set, `${b.outcome}${b.deadline ? ` — next date ${b.deadline}` : ""}${b.demand ? ` — demand ₹${b.demand}` : ""}${b.note ? `: ${b.note}` : ""} (recorded by ${c.actor})`));
}
taxNoticesRouter.post("/:id/followups", requireAuth, validateBody(followSchema), async (req, res, next) => {
  try {
    const c = await firm(req); res.json({ notice: await recordFollowup(c, await own(c, String(req.params.id)), req.body as z.infer<typeof followSchema>) });
  } catch (e) { next(e); }
});

// ---------- Case assistant ("Ask Helm"): runs the preparation steps on request; CA decisions stay with the CA ----------
const STEPS = {
  match_evidence: { about: "Search the firm's files for the documents each issue needs and verify them", run: stepMatch },
  investigate: { about: "Compare each issue with the matched records; build findings, response strategy, reconciliation and legal list", run: stepInvestigate },
  draft_reply: { about: "Draft the reply and check it against the section rules and validation (needs a CA-validated strategy)", run: (c: Ctx, r: Row) => stepDraft(c, r, "") },
} as const;
type Step = keyof typeof STEPS;
/** Where the case stands and what the CA or Helm does next. */
function nextStep(row: Row) {
  const d = row.data as any, out: string[] = [];
  if (isSubmitted(row)) return `Submitted (acknowledgement ${d.submission?.ackNumber ?? "—"}); status ${row.status}. Record hearings, demands or closure under Submission & follow-up.`;
  if (!((d.evidence ?? []) as any[]).some((e) => e.auto)) return "Next: find and verify the evidence — say \"find evidence\".";
  const gaps = ((d.evidence ?? []) as any[]).filter((e) => e.auto && ["Missing", "Incomplete", "Conflicting"].includes(e.verification));
  if (gaps.length) out.push(`${gaps.length} document(s) still missing or doubtful (${gaps.slice(0, 3).map((e) => e.doc).join(", ")}${gaps.length > 3 ? "…" : ""}) — use "Request missing documents" on the Documents tab to send the client a link.`);
  if (!d.findings?.length) return [...out, "Next: run the investigation — say \"investigate\"."].join(" ");
  if (!d.strategy?.validatedBy) return [...out, "Next: a CA must review and validate the response strategy (Issues tab → Validate strategy). Then I can draft."].join(" ");
  const diff = ((d.reconcile ?? []) as any[]).filter((r) => r.issue && r.result?.startsWith("Unmatched") && !r.explanation?.trim());
  if (diff.length) out.push(`${diff.length} reconciliation difference(s) not explained (${diff.map((r) => `${r.issue}: ${r.result}`).join("; ")}) — add the explanation on the Reconciliation tab.`);
  const unv = ((d.legal ?? []) as any[]).filter((l) => l.status !== "Verified");
  if (unv.length) out.push(`${unv.length} legal citation(s) unverified — they stay out of the reply until a CA verifies them (Legal rules tab).`);
  if (!d.draft?.text) return [...out, "Next: say \"draft the reply\"."].join(" ");
  if (d.approval) return `Version ${d.approval.version} is approved and locked. Next: submit it on the portal and record the acknowledgement (Submission & follow-up tab).`;
  const fails = [...(d.draft.checks ?? []).filter((x: any) => !x.ok).map((x: any) => x.label), ...(d.draft.validation?.checks ?? []).filter((x: any) => !x.ok && x.blocking).map((x: any) => x.label)];
  return [...out, fails.length ? `Draft v${d.draft.version ?? 1} still fails: ${fails.slice(0, 4).join("; ")}. Edit it, or give me a task from Review & approval.` : `Draft v${d.draft.version ?? 1} passes every check — approve it or return it with a task (Review & approval tab).`].join(" ");
}
async function runStep(c: Ctx, id: string, name: Step) {
  try { return (await STEPS[name].run(c, await own(c, id))).text; }
  catch (e: any) { if (e instanceof AppError) return `Could not ${name.replace("_", " ")}: ${e.message}.`; throw e; }
}
/** Without an AI model the assistant still acts on plain requests. */
function stepsFor(msg: string): Step[] {
  const m = msg.toLowerCase();
  if (/\b(everything|all steps|full|start|prepare|do it|go ahead)\b/.test(m)) return ["match_evidence", "investigate", "draft_reply"];
  return ([[/evidence|document|find|match|verify|search/, "match_evidence"], [/investigat|analy[sz]|finding|reconcil|strateg/, "investigate"], [/draft|reply|write|letter|rebuild/, "draft_reply"]] as const)
    .filter(([re]) => re.test(m)).map(([, k]) => k as Step);
}
const ASSIST_SYS = "You are Helm, the assistant inside a chartered accountant's tax-notice case. Be brief and concrete. Use the tools to do preparation work when the CA asks. " +
  "You cannot approve, return, verify legal citations, validate the strategy, send anything to the client or submit: those are the CA's decisions — say which tab and button to use. " +
  "Use only the case facts given and tool results; never invent amounts, documents, law, tabs or buttons. A document listed as Verified is available — never call it missing. " +
  "The screen has these tabs and buttons only: Issues & questions (Run investigation, Validate strategy), Documents & evidence (Find & verify evidence, Request missing documents, N/A tick box), " +
  "Reconciliation (record amount, explanation), Legal rules (Verify with an official .gov.in/.nic.in link, Add citation), Response draft (Generate AI draft, edit text), " +
  "Review & approval (Approve & lock, Return to Helm, Approve with exception), Submission & follow-up (Record submission, Record follow-up, Register follow-up notice).";
async function assistantReply(c: Ctx, id: string, message: string) {
  const done: string[] = [];
  if (aiConfig.apiKey) {
    try {
      const row = await own(c, id); const d = row.data as any;
      const facts = { ref: row.ref, client: row.client, dept: row.dept, section: row.section, period: row.period, deadline: row.deadline, status: row.status, issues: (d.issues ?? []).map((i: any) => i.ask),
        evidence: ((d.evidence ?? []) as any[]).filter((e) => e.auto).map((e) => `${e.doc}: ${e.verification}`), findings: (d.findings ?? []).map((f: any) => `${f.issue}: ${f.support}`),
        strategyValidated: !!d.strategy?.validatedBy, draft: d.draft ? { version: d.draft.version, ready: draftReady(d.draft) } : null, approved: !!d.approval, nextStep: nextStep(row) };
      const messages: any[] = [{ role: "system", content: `${ASSIST_SYS}\nCase: ${JSON.stringify(facts)}` },
        ...((d.chat ?? []) as any[]).slice(-10).map((m) => ({ role: m.who === "AI" ? "assistant" : "user", content: m.text })), { role: "user", content: message }];
      const tools = Object.entries(STEPS).map(([name, x]) => ({ type: "function", function: { name, description: x.about, parameters: { type: "object", properties: {} } } }));
      for (let k = 0; k < 4; k++) {
        const r: any = await aiComplete({ temperature: 0.2, max_tokens: 800, messages, tools, tool_choice: "auto" }, { userId: c.firmId, purpose: "tax_case_assistant", hide: [row.client], timeoutMs: 60_000 });
        const msg = r?.choices?.[0]?.message;
        if (!msg?.tool_calls?.length) { const t = String(msg?.content ?? "").trim(); if (t) return { text: t, done }; break; }
        messages.push(msg);
        for (const tc of msg.tool_calls) {
          const name = tc.function?.name as Step; const out = name in STEPS ? await runStep(c, id, name) : `Unknown tool ${name}`;
          if (name in STEPS) done.push(name);
          messages.push({ role: "tool", tool_call_id: tc.id, content: out });
        }
      }
    } catch (e: any) { logger.warn({ err: e?.message }, "case assistant AI failed; answering by keyword"); }
  }
  const results: string[] = [];
  for (const st of done.length ? [] : stepsFor(message)) { results.push(await runStep(c, id, st)); done.push(st); }
  const now = await own(c, id);
  const decision = /\b(approve|submit|file it|verify|validate|send)\b/i.test(message) ? ["That is a CA decision — I don't approve, verify, validate, send or submit."] : [];
  return { text: [...decision, ...results, nextStep(now)].join("\n"), done };
}
const askSchema = z.object({ message: s(2000).min(1) }).strict();
taxNoticesRouter.post("/:id/assistant", requireAuth, validateBody(askSchema), async (req, res, next) => {
  try {
    const c = await firm(req); const id = String(req.params.id); await own(c, id);
    const { message } = req.body as z.infer<typeof askSchema>; const asked = new Date().toISOString();
    const r = await assistantReply(c, id, message);
    const row = await own(c, id); const d: any = { ...(row.data as any) };
    d.chat = [...(d.chat ?? []), { at: asked, who: "CA", name: c.actor, text: message, kind: "assistant" }, { at: new Date().toISOString(), who: "AI", name: "Helm", text: r.text, kind: "assistant", ...(r.done.length ? { did: r.done } : {}) }].slice(-200);
    res.json({ notice: await store(c, row, d) });
  } catch (e) { next(e); }
});

// ---------- T-B1/T-B4: the same case steps as agent tools (chat, agent runs, playbooks) ----------
// The agent acts under the caller's firm role. CA decisions (approve, verify law, submit) stay on the case screen;
// strategy validation runs only behind an approved workflow approval step (the CA's click in Activity).
/** Firm context for the tax operations engine (agent tools and /v1/tc routes). */
export async function tcFirm(user: { id: string; name?: string | null; email?: string | null }, via = "") { const c = await firmOf(user, via); return { ...c, userId: user.id }; }
async function agentCtx(userId: string) {
  const [me] = await getDb().select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (!me) throw notFound();
  return firmOf(me, " · via Helm agent");
}
async function findCase(c: Ctx, q: unknown) {
  const t = String(q ?? "").trim(); if (!t) throw bad("validation_error", "Say which notice: its reference (e.g. NTC-2026-0148) or client name");
  const rows = await getDb().select().from(taxNotices).where(eq(taxNotices.userId, c.firmId)).limit(1000);
  const ref = t.match(/[A-Z]{2,6}-\d{4}-\d{3,}/i)?.[0]?.toUpperCase();
  const T = t.toUpperCase(), byId = rows.filter((r) => t === r.id || t.startsWith(r.id)); // case-started runs pass the id, then the facts
  const inText = rows.filter((r) => r.ref.length >= 5 && T.includes(r.ref.toUpperCase())).sort((a, b) => b.ref.length - a.ref.length).slice(0, 1); // any reference format, longest wins
  const hit = byId.length ? byId : rows.filter((r) => ref && r.ref.toUpperCase() === ref).concat(inText).filter((r, k, all) => all.findIndex((x) => x.id === r.id) === k);
  const by = hit.length ? hit : rows.filter((r) => t.toLowerCase().includes(r.client.toLowerCase()) || r.client.toLowerCase().includes(t.toLowerCase()));
  if (by.length !== 1) throw bad(by.length ? "ambiguous" : "not_found", by.length ? `Several notices match: ${by.slice(0, 5).map((r) => `${r.ref} (${r.client}, ${r.section})`).join("; ")} — give the reference` : `No notice matches "${t.slice(0, 80)}"`, by.length ? 409 : 404);
  return by[0];
}
const brief = (r: Row) => ({ id: r.id, ref: r.ref, client: r.client, dept: r.dept, section: r.section, period: r.period, deadline: r.deadline, status: r.status, nextStep: nextStep(r) });
const after = async (c: Ctx, id: string, text: string) => ({ result: text, case: brief(await own(c, id)) });
type TaxTool = { name: string; description: string; risk: "low" | "medium" | "high"; props: Record<string, unknown>; required?: string[]; run: (userId: string, input: any) => Promise<unknown> };
const NOTICE = { notice: { type: "string", description: "Notice reference (e.g. NTC-2026-0148), case id or client name" } };
export const TAX_TOOLS: TaxTool[] = [
  { name: "tax_list_notices", description: "List the firm's tax notice cases (soonest deadline first) with status and the next step. Optional filter text and due-within-days.", risk: "low",
    props: { q: { type: "string" }, dueWithinDays: { type: "number" } },
    async run(userId, i) {
      const c = await agentCtx(userId); const q = String(i?.q ?? "").toLowerCase(); const lim = Number(i?.dueWithinDays) || 0;
      const rows = await getDb().select().from(taxNotices).where(eq(taxNotices.userId, c.firmId)).orderBy(asc(taxNotices.deadline)).limit(1000);
      const due = (r: Row) => (new Date(`${r.deadline}T00:00:00Z`).getTime() - Date.now()) / 86_400_000;
      const out = rows.filter((r) => (!q || `${r.ref} ${r.client} ${r.section} ${r.status} ${r.dept}`.toLowerCase().includes(q)) && (!lim || (due(r) <= lim && !isSubmitted(r))));
      return { count: out.length, notices: out.slice(0, 50).map(brief) };
    } },
  { name: "tax_case_status", description: "One tax notice case: facts, issues, evidence gaps, draft state, recent activity and the next step.", risk: "low", props: NOTICE, required: ["notice"],
    async run(userId, i) {
      const c = await agentCtx(userId); const r = await findCase(c, i?.notice); const d = r.data as any;
      return { ...brief(r), issues: (d.issues ?? []).map((x: any) => x.ask), gaps: ((d.evidence ?? []) as any[]).filter((e) => e.auto && MISSING.includes(e.verification)).map((e) => `${e.doc} (${e.verification})`),
        strategyValidated: !!d.strategy?.validatedBy, draft: d.draft ? { version: d.draft.version, ready: draftReady(d.draft) } : null, approved: !!d.approval,
        activity: (await eventsFor([r.id])).slice(0, 8).map((e) => `${e.createdAt.toISOString().slice(0, 16)} ${e.actor}: ${e.text}`) };
    } },
  { name: "tax_find_evidence", description: "Search the firm's files for the documents each issue of a notice needs and verify them (WU-04/05).", risk: "low", props: NOTICE, required: ["notice"],
    async run(userId, i) { const c = await agentCtx(userId); const r = await findCase(c, i?.notice); return after(c, r.id, await runStep(c, r.id, "match_evidence")); } },
  { name: "tax_investigate", description: "Investigate a notice: compare each issue with the matched records; build findings, strategy, reconciliation and legal list (WU-07..09).", risk: "low", props: NOTICE, required: ["notice"],
    async run(userId, i) { const c = await agentCtx(userId); const r = await findCase(c, i?.notice); return after(c, r.id, await runStep(c, r.id, "investigate")); } },
  { name: "tax_draft_reply", description: "Draft the reply to a notice and check it against the section rules (needs a CA-validated strategy). Optional CA instruction.", risk: "medium",
    props: { ...NOTICE, instruction: { type: "string" } }, required: ["notice"],
    async run(userId, i) { const c = await agentCtx(userId); const r = await findCase(c, i?.notice); return after(c, r.id, (await stepDraft(c, r, String(i?.instruction ?? "").slice(0, 2000))).text); } },
  { name: "tax_validate_strategy", description: "Record the CA's validation of a notice's response strategy. Works only inside a workflow, after its CA approval step was approved.", risk: "high",
    props: { ...NOTICE, approvalActionId: { type: "string" } }, required: ["notice", "approvalActionId"],
    async run(userId, i) {
      const c = await agentCtx(userId); needCA(c, "validate the response strategy");
      const [a] = await getDb().select().from(actions).where(and(eq(actions.id, String(i?.approvalActionId ?? "")), eq(actions.userId, userId))).limit(1);
      if (!a || a.kind !== "workflow.approval" || a.status !== "succeeded") throw bad("approval_required", "A CA must approve the workflow's review step first (Activity & approvals)", 403);
      const row = await findCase(c, i?.notice); notBusy(row.id); const data: any = { ...(row.data as any) };
      if (!data.strategy?.rows?.length) throw bad("no_strategy", "Run the investigation first — there is no strategy to validate");
      if (data.strategy.validatedBy) return after(c, row.id, `Strategy already validated by ${data.strategy.validatedBy}`);
      data.strategy = { ...data.strategy, validatedBy: c.actor, validatedAt: new Date().toISOString(), approvalActionId: a.id }; refreshDraft(data, row);
      await store(c, row, data, {}, `Response strategy validated (CA approval ${a.id} in the workflow)`);
      return after(c, row.id, "Strategy validated");
    } },
];
/** Installs the tax playbooks for a user once (they show on Workflows and run from chat: "run Tax notice reply NTC-…"). */
// ---------- Notice → reply workflows NR0-NR7: each CA decision is the workflow's approval step, recorded by the tool after it ----------
async function approvedStep(c: Ctx, id: unknown) {
  const [a] = id ? await getDb().select().from(actions).where(and(eq(actions.id, String(id)), inArray(actions.userId, c.userIds))).limit(1) : [];
  if (!a || a.kind !== "workflow.approval" || a.status !== "succeeded") throw bad("approval_required", "A CA must approve the workflow's approval step first (Activity & approvals)", 403);
}
// Drop "run NR6" and the notice reference so "run NR6 NTC-2026-0148 ack: X" reads as the fact "ack: X".
const textOf = (i: any) => String(i?.text ?? "").replace(/^\s*(?:\/?workflow|run|execute)\s+(?:NR|TC)\d{1,2}\b/i, "").replace(/[A-Z]{2,6}-\d{4}-\d{3,}/gi, ",").trim();
const today = () => new Date().toISOString().slice(0, 10);
const isoDay = (v?: string) => { if (!v) return undefined; const t = Date.parse(v); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : undefined; };
/** NR1: read pasted notice text into the fields a case needs; nothing is saved. Facts like "client: …, deadline: 2027-01-15" override what was read. */
function readNotice(raw: string) {
  const text = raw.trim(); if (text.length < 40) throw bad("validation_error", "Paste the full notice text after the command (at least a few lines)");
  const x = extractNotice(text), f = x.fields, over = facts(text.split("\n").slice(-3).join("\n"));
  const v = (k: keyof typeof f) => f[k]?.value;
  const draft = { client: over.client || v("taxpayer") || "", dept: (over.dept === "GST" || over.dept === "Income Tax" ? over.dept : x.dept) || "", section: over.section || v("section") || "",
    period: over.period || v("period") || "", deadline: isoDay(over.deadline) || isoDay(v("deadline")) || "", din: v("din") || null };
  const missing = Object.entries({ client: draft.client, department: draft.dept, section: draft.section, period: draft.period, deadline: draft.deadline }).filter(([, val]) => !val).map(([k]) => k);
  return { x, draft, missing };
}
const NOTICE_TEXT = { text: { type: "string", description: "The command text: notice reference plus facts as 'key: value'" } };
const NR_TOOLS: TaxTool[] = [
  { name: "tax_read_notice", description: "NR1: read a pasted notice into client, department, section, period, deadline, DIN and the points it raises. Nothing is saved.", risk: "low", props: NOTICE_TEXT, required: ["text"],
    async run(userId, i) {
      await agentCtx(userId); const { x, draft, missing } = readNotice(textOf(i));
      return { ...draft, issues: x.issues.map((q) => q.ask), flags: x.flags, summary: x.summary, missing, ready: !missing.length && x.issues.length > 0,
        note: missing.length ? `Add ${missing.map((m) => `"${m}: …"`).join(", ")} at the end of the notice text and run NR1 again.` : "Check these against the notice, then approve the next step to register the case." };
    } },
  { name: "tax_register_notice", description: "NR1: register the case read from the notice text, after the workflow's CA confirmation step (identity, authenticity, dates).", risk: "medium", props: { ...NOTICE_TEXT, approvalActionId: { type: "string" } }, required: ["text", "approvalActionId"],
    async run(userId, i) {
      const c = await agentCtx(userId); await approvedStep(c, i?.approvalActionId);
      const { x, draft, missing } = readNotice(textOf(i));
      if (missing.length || !x.issues.length) throw bad("case_incomplete", `Cannot register: ${[...missing, ...(x.issues.length ? [] : ["the points the notice raises"])].join(", ")} not found in the text`, 422);
      if (draft.din) { const [dup] = await getDb().select({ ref: taxNotices.ref }).from(taxNotices).where(and(eq(taxNotices.userId, c.firmId), eq(taxNotices.din, draft.din))).limit(1); if (dup) throw bad("conflict", `This notice (DIN ${draft.din}) is already registered as ${dup.ref}`, 409); }
      const days = (Date.parse(`${draft.deadline}T00:00:00Z`) - Date.now()) / 864e5;
      const b = createSchema.parse({ ref: `NTC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`, client: draft.client.slice(0, 200), dept: draft.dept, section: draft.section, period: draft.period, deadline: draft.deadline, din: draft.din,
        title: `Notice under Section ${draft.section}`, received: today(), priority: days <= 7 ? "Critical" : days <= 21 ? "High" : "Normal",
        issues: x.issues.map((q) => ({ ask: q.ask, action: "Explanation to be confirmed from client records", status: "Not started", ref: `Pasted text line ${q.line}`, ...(q.amount ? { amount: q.amount } : {}), ...(q.period ? { period: q.period } : {}), expectedEvidence: q.expectedEvidence })),
        evidence: [{ doc: "Original notice (pasted text)", issue: "All", availability: "Available", verification: "Uploaded" }], reconcile: [],
        intake: { fileId: null, fileName: null, extractedAt: new Date().toISOString(), summary: x.summary.slice(0, 2000), flags: x.flags.slice(0, 50), fields: x.fields, category: x.classification.category, template: x.classification.template, checkpoint: { identity: true, authenticity: true, dates: true, by: c.actor, at: new Date().toISOString() } } });
      const n = await createNotice(c, b);
      return { result: `Registered ${n.ref} for ${n.client} (${n.dept} ${n.section}, due ${n.deadline}) with ${x.issues.length} point(s).`, case: brief(await own(c, n.id)) };
    } },
  { name: "tax_request_documents", description: "NR2: create a secure upload link for the documents still missing on a notice (valid 14 days). The link is returned; nothing is sent to the client.", risk: "medium", props: NOTICE, required: ["notice"],
    async run(userId, i) { const c = await agentCtx(userId); const r = await findCase(c, i?.notice); const q = await createDocRequest(c, r, { days: 14 } as any); return { ...(await after(c, r.id, `Upload link for ${q.docs.length} document(s) created — share ${q.path} with the client.`)), request: q }; } },
  { name: "tax_approve_reply", description: "NR4: approve and lock the current draft of a notice, after the workflow's CA approval step. A draft failing checks needs 'exception: …' (10+ characters).", risk: "high", props: { ...NOTICE, ...NOTICE_TEXT, approvalActionId: { type: "string" } }, required: ["notice", "approvalActionId"],
    async run(userId, i) { const c = await agentCtx(userId); await approvedStep(c, i?.approvalActionId); const r = await findCase(c, i?.notice); const n = await approveReply(c, r, facts(textOf(i)).exception); return after(c, n.id, `Version ${n.approval?.version ?? ""} approved and locked.`); } },
  { name: "tax_return_draft", description: "NR5: return the draft to Helm with the CA's task ('task: …'; 're-verify' in the text re-checks evidence first), after the workflow's CA approval step. Max 3 rounds.", risk: "medium", props: { ...NOTICE, ...NOTICE_TEXT, approvalActionId: { type: "string" } }, required: ["notice", "text", "approvalActionId"],
    async run(userId, i) {
      const c = await agentCtx(userId); await approvedStep(c, i?.approvalActionId); const r = await findCase(c, i?.notice); const t = textOf(i), f = facts(t);
      const task = (f.task || f.instruction || Object.entries(f).find(([k]) => k.endsWith("task"))?.[1] || "").trim().slice(0, 2000);
      if (task.length < 5) throw bad("validation_error", 'Say what Helm should change, e.g. "task: add the PetPooja reconciliation to point 3"');
      const n = await returnDraft(c, r, { kind: /re-?verify/i.test(t) ? "re-verify" : "redraft", task });
      return after(c, n.id, `Returned to Helm (round ${(n as any).rounds ?? ""}): ${task}`);
    } },
  { name: "tax_submission_check", description: "NR6: the submission checklist of a notice (approved version, unchanged text, validation, annexures, deadline). Stops the run when a blocking item fails.", risk: "low", props: NOTICE, required: ["notice"],
    async run(userId, i) {
      const c = await agentCtx(userId); const r = await findCase(c, i?.notice); const list = checklist(r), failing = list.filter((x) => x.blocking && !x.ok);
      if (failing.length) throw bad("not_ready", `Not ready to submit: ${failing.map((x) => `${x.label}${x.detail ? ` (${x.detail})` : ""}`).join("; ")}`, 409);
      return { ...brief(r), checklist: list.map((x) => `${x.ok ? "✓" : x.blocking ? "✕" : "!"} ${x.label}${x.detail ? ` — ${x.detail}` : ""}`) };
    } },
  { name: "tax_record_submission", description: "NR6: record that the authorised person filed the approved reply on the portal ('ack: …', optional 'date: YYYY-MM-DD'), after the workflow's CA approval step. Helm never files.", risk: "high", props: { ...NOTICE, ...NOTICE_TEXT, approvalActionId: { type: "string" } }, required: ["notice", "text", "approvalActionId"],
    async run(userId, i) {
      const c = await agentCtx(userId); await approvedStep(c, i?.approvalActionId); const r = await findCase(c, i?.notice); const f = facts(textOf(i));
      const ack = (f.ack || f.ack_number || f.acknowledgement || f.arn || "").trim();
      if (ack.length < 3) throw bad("validation_error", 'Give the acknowledgement number from the portal, e.g. "ack: ITBA/COM/F/17/2026-27/1000123456"');
      const n = await recordSubmission(c, r, { ackNumber: ack.slice(0, 120), submittedOn: isoDay(f.date || f.submitted_on) || today(), portal: r.dept === "GST" ? "GST portal" : "Income-tax e-filing portal" });
      return after(c, n.id, `Submission recorded — acknowledgement ${ack}.`);
    } },
  { name: "tax_record_followup", description: `NR7: record what happened after filing ('outcome: …' one of ${OUTCOMES.join(", ")}; optional 'next date: YYYY-MM-DD', 'demand: …', 'note: …'), after the workflow's CA approval step.`, risk: "medium", props: { ...NOTICE, ...NOTICE_TEXT, approvalActionId: { type: "string" } }, required: ["notice", "text", "approvalActionId"],
    async run(userId, i) {
      const c = await agentCtx(userId); await approvedStep(c, i?.approvalActionId); const r = await findCase(c, i?.notice); const f = facts(textOf(i));
      const outcome = OUTCOMES.find((o) => o.toLowerCase() === String(f.outcome ?? "").trim().toLowerCase());
      if (!outcome) throw bad("validation_error", `Say the outcome, e.g. "outcome: Hearing scheduled, next date: 2027-02-10". One of: ${OUTCOMES.join(", ")}`);
      const next = isoDay(f.next_date || f.deadline || f.hearing || f.date);
      const n = await recordFollowup(c, r, { outcome, note: (f.note ?? "").slice(0, 2000), ...(next ? { deadline: next, date: next } : {}), ...(f.demand ? { demand: f.demand.slice(0, 60) } : {}) });
      return after(c, n.id, `${outcome} recorded${next ? ` — next date ${next}` : ""}.`);
    } },
];
TAX_TOOLS.push(...NR_TOOLS);
const N = "{{input.notice}}{{input.prompt}}", P = "{{input.prompt}}";
const api = (id: string, title: string, tool: string, input: Record<string, unknown>) => ({ id, kind: "api", title, inputs: { tool, input } });
const ok = (id: string, title: string) => ({ id, kind: "approval", title, inputs: { reason: title } });
const gate = (step: string) => `{{steps.${step}.output.approvalActionId}}`;
const PREP = [api("evidence", "Find & verify evidence", "tax_find_evidence", { notice: N }), api("investigate", "Investigate every issue", "tax_investigate", { notice: N }),
  ok("ca_review", "CA reviews the evidence, findings and response strategy"), api("validate", "Record CA strategy validation", "tax_validate_strategy", { notice: N, approvalActionId: gate("ca_review") }),
  api("draft", "Draft the reply and run the rule check", "tax_draft_reply", { notice: N })];
export const NR_PLAYBOOKS: { code: string; name: string; description: string; steps: unknown[] }[] = [
  { code: "NR0", name: "NR0 Notice to reply (end to end)", description: "Evidence → investigation → CA validates the strategy → AI draft with rule check → CA approves → locked for submission.", steps: [...PREP, ok("ca_approve", "CA approves the draft (checks must pass, or add 'exception: …' to the command)"), api("approve", "Approve & lock the reply", "tax_approve_reply", { notice: N, text: P, approvalActionId: gate("ca_approve") })] },
  { code: "NR1", name: "NR1 Notice intake", description: "Paste the notice after the command: Helm reads client, section, period, deadline, DIN and every point; CA confirms; case registered.", steps: [api("read", "Read the notice", "tax_read_notice", { text: P }), ok("confirm", "CA confirms taxpayer identity, notice authenticity and dates"), api("register", "Register the case", "tax_register_notice", { text: P, approvalActionId: gate("confirm") })] },
  { code: "NR2", name: "NR2 Missing documents", description: "Find & verify evidence, then a secure upload link for what is still missing (the link is shared by you; nothing is sent).", steps: [api("evidence", "Find & verify evidence", "tax_find_evidence", { notice: N }), ok("ca_ok", "CA agrees to ask the client for the missing documents"), api("request", "Create the upload link", "tax_request_documents", { notice: N })] },
  { code: "NR4", name: "NR4 Approve & lock reply", description: "Check the draft, CA approves, the reply is locked for submission.", steps: [api("status", "Check the draft and rule checks", "tax_case_status", { notice: N }), ok("ca_approve", "CA approves the draft"), api("approve", "Approve & lock the reply", "tax_approve_reply", { notice: N, text: P, approvalActionId: gate("ca_approve") })] },
  { code: "NR5", name: "NR5 Return & redraft", description: "CA's task ('task: …', add 're-verify' to re-check evidence) → Helm redrafts and re-runs the checks → back to the CA. Max 3 rounds.", steps: [ok("ca_task", "CA confirms the task for Helm"), api("return", "Redraft following the task", "tax_return_draft", { notice: N, text: P, approvalActionId: gate("ca_task") })] },
  { code: "NR6", name: "NR6 Submission record", description: "After you file on the portal: checklist → CA confirms → acknowledgement recorded with the exact approved text ('ack: …').", steps: [api("check", "Run the submission checklist", "tax_submission_check", { notice: N }), ok("ca_filed", "CA confirms the approved reply was filed with this acknowledgement"), api("submit", "Record the submission", "tax_record_submission", { notice: N, text: P, approvalActionId: gate("ca_filed") })] },
  { code: "NR7", name: "NR7 Follow-up & closure", description: "Record the department's response ('outcome: Hearing scheduled, next date: …'); a new date becomes the case deadline.", steps: [api("status", "Check the case", "tax_case_status", { notice: N }), ok("ca_ok", "CA confirms the outcome"), api("record", "Record the outcome", "tax_record_followup", { notice: N, text: P, approvalActionId: gate("ca_ok") })] },
];
// ---------- Examples and demo data: a ready-to-run command for every workflow, built from the firm's own cases ----------
const addDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const dmy = (iso: string) => iso.split("-").reverse().join("/");
/** A complete Section 142(1) notice (demo taxpayer); each call gets a new DIN so it can be registered again. */
export function demoNoticeText() {
  const din = `ITBA/AST/S/142(1)/2026-27/${String(Date.now()).slice(-10)}`;
  return `GOVERNMENT OF INDIA\nINCOME TAX DEPARTMENT\nOffice of the Assessing Officer, Ward 12(3), Mumbai\n\nDIN: ${din}\nDate: ${dmy(addDays(0))}\n\nTo,\nDemo Bistro Pvt. Ltd.\nPAN: AAACD1234K\n\nSubject: Notice under section 142(1) of the Income-tax Act, 1961 for Assessment Year 2025-26\n\nIn connection with the assessment proceedings for A.Y. 2025-26, you are requested to furnish the following on or before ${dmy(addDays(15))}:\n\n1. Explain the nature and source of cash deposits of Rs. 12,40,000 made in your bank account during the year, with copies of bank statements.\n2. Furnish copies of purchase invoices for expenditure claimed under the head "Professional charges".\n3. Reconcile the turnover shown in the return with the turnover reported in GST returns and Form 26AS.\n\nAssessing Officer\nWard 12(3), Mumbai`;
}
const DEMO_CLIENT = "Demo Bistro Pvt Ltd, PAN: AAACD1234K, GSTIN: 27AAACD1234K1Z5, email: demo.client@example.com, turnover: 12 crore, cash receipts: 20%, type: company";
/** Generate demo data: one registered notice (read from the demo notice text, CA checkpoint recorded) and one demo client. */
export async function generateDemo(c: Ctx) {
  const { x, draft } = readNotice(demoNoticeText());
  const n = await createNotice(c, createSchema.parse({ ref: `NTC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`, client: draft.client, dept: draft.dept, section: draft.section, period: draft.period, deadline: draft.deadline, din: draft.din,
    title: `Notice under Section ${draft.section} (demo)`, received: today(), priority: "High", issues: x.issues.map((q) => ({ ask: q.ask, action: "Explanation to be confirmed from client records", status: "Not started", ref: `Demo notice line ${q.line}`, expectedEvidence: q.expectedEvidence })),
    evidence: [{ doc: "Original notice (demo text)", issue: "All", availability: "Available", verification: "Uploaded" }], reconcile: [],
    intake: { fileId: null, fileName: null, extractedAt: new Date().toISOString(), summary: x.summary.slice(0, 2000), flags: x.flags.slice(0, 50), fields: x.fields, category: x.classification.category, template: x.classification.template, checkpoint: { identity: true, authenticity: true, dates: true, by: c.actor, at: new Date().toISOString() } } }));
  const cl = await tcOpen({ ...c, userId: (c as any).userId ?? c.firmId }, { kind: "client", text: DEMO_CLIENT });
  return { notice: { id: n.id, ref: n.ref, client: n.client }, client: cl.client };
}
/** A filled "run <code> …" for the firm's data: the right case for the stage (e.g. NR6 needs an approved reply), demo values for the facts. */
export async function workflowExample(c: Ctx, code: string): Promise<{ code: string; text: string | null; note: string }> {
  const C = code.toUpperCase();
  if (C === "NR1") return { code: C, text: `run NR1\n${demoNoticeText()}`, note: "A demo Section 142(1) notice (new DIN each time). Paste your own notice text the same way." };
  if (C.startsWith("TC")) {
    const [cl] = await getDb().select({ title: tcRecords.title }).from(tcRecords).where(and(eq(tcRecords.firmId, c.firmId), eq(tcRecords.kind, "client"))).orderBy(desc(tcRecords.updatedAt)).limit(1);
    const who = cl?.title || "Demo Bistro Pvt Ltd";
    const T: Record<string, string> = { TC1: `run TC1 Client onboarding for ${DEMO_CLIENT}`, TC2: `run TC2 Compliance calendar for ${who}`, TC3: `run TC3 Tax audit for ${who}, turnover: 12 crore, cash_pct: 20`,
      TC4: `run TC4 Document request for ${who}, documents: bank statements, purchase invoices`, TC5: "run TC5 Deadline scan", TC6: `run TC6 Filing acknowledgement for ${who}, return_type: ITR-6`, TC7: `run TC7 Fee invoice for ${who}, fee: 25000, firm_state: 27`, TC8: "run TC8 Staff workload" };
    return T[C] ? { code: C, text: T[C], note: "Demo values — change them to your client's. Emails go out only after you approve, and only to the address shown (example.com never delivers)." } : { code: C, text: null, note: "Unknown workflow" };
  }
  const rows = await getDb().select().from(taxNotices).where(eq(taxNotices.userId, c.firmId)).orderBy(desc(taxNotices.updatedAt)).limit(200);
  const d = (r: Row) => r.data as any;
  const pick: Record<string, [(r: Row) => boolean, (r: Row) => string, string]> = {
    NR0: [(r) => !isSubmitted(r) && !d(r).approval, (r) => `run NR0 ${r.ref} exception: demo — remaining documents to be furnished at the hearing`, "a notice not yet approved"],
    NR2: [(r) => !isSubmitted(r), (r) => `run NR2 ${r.ref}`, "an open notice"],
    NR3: [(r) => !isSubmitted(r) && !d(r).approval, (r) => `run NR3 ${r.ref}`, "a notice not yet approved"],
    NR4: [(r) => !!d(r).draft && !d(r).approval && !isSubmitted(r), (r) => `run NR4 ${r.ref} exception: demo — remaining documents to be furnished at the hearing`, "a notice with a draft (run NR3 first)"],
    NR5: [(r) => !!d(r).draft && !d(r).approval && !isSubmitted(r), (r) => `run NR5 ${r.ref} task: add the bank statement reference to point 1`, "a notice with a draft (run NR3 first)"],
    NR6: [(r) => !!d(r).approval && !isSubmitted(r), (r) => `run NR6 ${r.ref} ack: DEMO-ACK-${String(Date.now()).slice(-8)}, date: ${today()}`, "an approved reply (run NR4 first)"],
    NR7: [(r) => isSubmitted(r), (r) => `run NR7 ${r.ref} outcome: Hearing scheduled, next date: ${addDays(30)}, note: demo follow-up`, "a submitted reply (run NR6 first)"],
  };
  const p = pick[C]; if (!p) return { code: C, text: null, note: "Unknown workflow" };
  const r = rows.find(p[0]);
  return r ? { code: C, text: p[1](r), note: `Uses ${r.ref} (${r.client}). Demo values are marked "demo" — replace them with real ones.` }
    : { code: C, text: null, note: `No case is at this stage yet: ${C} needs ${p[2]}. Generate demo data, or run the earlier workflow first.` };
}
export const NR3_PLAYBOOK = { code: "NR3", name: "Tax notice reply", description: "Evidence → investigation → CA validates the strategy → AI draft with rule check. Approve & lock stays with NR4.", steps: PREP as unknown[] }; // same steps ensureTaxPlaybooks installs
for (const pb of NR_PLAYBOOKS) { const ids = (pb.steps as any[]).map((x) => x.id); if (new Set(ids).size !== ids.length) throw new Error(`duplicate step id in ${pb.code}`); }

export async function ensureTaxPlaybooks(userId: string) {
  const { TC_PLAYBOOKS } = await import("../lib/tc-ops.js");
  for (const pb of [...NR_PLAYBOOKS, ...TC_PLAYBOOKS]) await installPlaybook(userId, pb.name, pb.description, pb.steps, { origin: "tax_catalog", domain: "tax", code: pb.code });
  const name = "Tax notice reply";
  const [have] = await getDb().select({ id: playbooks.id }).from(playbooks).where(and(eq(playbooks.userId, userId), eq(playbooks.name, name))).limit(1);
  if (have) return;
  const N = "{{input.notice}}{{input.prompt}}", now = new Date(), id = newId("pb");
  const steps = [
    { id: "evidence", kind: "api", title: "Find & verify evidence", inputs: { tool: "tax_find_evidence", input: { notice: N } } },
    { id: "investigate", kind: "api", title: "Investigate every issue", inputs: { tool: "tax_investigate", input: { notice: N } } },
    { id: "ca_review", kind: "approval", title: "CA reviews the evidence, findings and response strategy", inputs: {} },
    { id: "validate", kind: "api", title: "Record CA strategy validation", inputs: { tool: "tax_validate_strategy", input: { notice: N, approvalActionId: "{{steps.ca_review.output.approvalActionId}}" } } },
    { id: "draft", kind: "api", title: "Draft the reply and run the rule check", inputs: { tool: "tax_draft_reply", input: { notice: N } } },
  ];
  const metadata = { origin: "tax_catalog", domain: "tax", code: "NR3" }, description = "NR3 — Evidence → investigation → CA approval → strategy validated → AI draft with rule check. Approve & lock and submission stay with the CA on the case.";
  await getDb().insert(playbooks).values({ id, userId, name, description, status: "active", latestVersion: 1, metadata, createdAt: now, updatedAt: now } as any);
  await getDb().insert(playbookVersions).values({ id: newId("pbv"), playbookId: id, userId, version: 1, name, description, status: "published", steps, metadata, createdAt: now } as any);
  cacheDel(playbookCacheKey(userId));
}

async function installPlaybook(userId: string, name: string, description: string, steps: unknown[], metadata: Record<string, unknown>) {
  const [have] = await getDb().select({ id: playbooks.id }).from(playbooks).where(and(eq(playbooks.userId, userId), eq(playbooks.name, name))).limit(1);
  if (have) return;
  const now = new Date(), id = newId("pb");
  await getDb().insert(playbooks).values({ id, userId, name, description, status: "active", latestVersion: 1, metadata, createdAt: now, updatedAt: now } as any);
  await getDb().insert(playbookVersions).values({ id: newId("pbv"), playbookId: id, userId, version: 1, name, description, status: "published", steps, metadata, createdAt: now } as any);
  cacheDel(playbookCacheKey(userId));
}

// ---------- T-B2: case activity (people, Helm agent, workflows) ----------
const who = (actor: string) => (/via Helm agent/.test(actor) ? "agent" : /^Helm\b/.test(actor) ? "system" : "person");
const runBrief = (r: typeof workflowRuns.$inferSelect) => { const d: any = runDto(r); return { id: d.id, playbookId: r.playbookId, status: d.status, createdAt: d.createdAt, updatedAt: d.updatedAt, currentStepId: d.currentStepId ?? null, steps: (d.stepStates ?? []).map((x: any) => ({ id: x.id, title: x.title, status: x.status, actionId: x.actionId ?? x.output?.approvalActionId ?? null, error: x.error ?? null })), mine: false, userId: r.userId }; };
async function caseRuns(c: Ctx, noticeId: string) {
  return getDb().select().from(workflowRuns).where(and(inArray(workflowRuns.userId, c.userIds), sql`${workflowRuns.input}->>'noticeId' = ${noticeId}`)).orderBy(desc(workflowRuns.createdAt)).limit(20);
}
taxNoticesRouter.get("/:id/activity", requireAuth, async (req, res, next) => {
  try {
    const c = await firm(req); const row = await own(c, String(req.params.id));
    const events = (await eventsFor([row.id])).map((e) => ({ at: e.createdAt.toISOString(), actor: e.actor, kind: who(e.actor), text: e.text }));
    const runs = (await caseRuns(c, row.id)).map((r) => ({ ...runBrief(r), mine: r.userId === req.user!.id }));
    res.json({ events, runs });
  } catch (e) { next(e); }
});
const noteSchema = z.object({ text: s(2000).min(1) }).strict();
taxNoticesRouter.post("/:id/activity", requireAuth, validateBody(noteSchema), async (req, res, next) => {
  try {
    const c = await firm(req); const row = await own(c, String(req.params.id));
    await addEvent(row.id, c.firmId, c.actor, `Note: ${(req.body as z.infer<typeof noteSchema>).text}`);
    res.status(201).json({ notice: dto(await own(c, row.id), await eventsFor([row.id])) });
  } catch (e) { next(e); }
});
export const taxActivityRouter = Router();
taxActivityRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const c = await firm(req);
    const rows = await getDb().select({ id: taxNotices.id, ref: taxNotices.ref, client: taxNotices.client }).from(taxNotices).where(eq(taxNotices.userId, c.firmId)).limit(1000);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ev = rows.length ? await getDb().select().from(taxNoticeEvents).where(inArray(taxNoticeEvents.noticeId, rows.map((r) => r.id))).orderBy(desc(taxNoticeEvents.createdAt)).limit(Math.min(200, Number(req.query.limit) || 100)) : [];
    res.json({ events: ev.map((e) => ({ at: e.createdAt.toISOString(), actor: e.actor, kind: who(e.actor), text: e.text, noticeId: e.noticeId, ref: byId.get(e.noticeId)?.ref, client: byId.get(e.noticeId)?.client })) });
  } catch (e) { next(e); }
});

// ---------- T-B3: workflows started from a case ----------
taxNoticesRouter.get("/:id/workflows", requireAuth, async (req, res, next) => {
  try {
    const c = await firm(req); const row = await own(c, String(req.params.id)); await ensureTaxPlaybooks(req.user!.id);
    const pbs = await getDb().select().from(playbooks).where(and(eq(playbooks.userId, req.user!.id), sql`${playbooks.metadata}->>'domain' = 'tax'`));
    res.json({ playbooks: pbs.map((p) => ({ id: p.id, name: p.name, description: p.description, code: p.name === "Tax notice reply" ? "NR3" : String((p.metadata as any)?.code ?? "") })).filter((p) => /^NR[02-7]$/.test(p.code)).sort((a, b) => a.code.localeCompare(b.code)), runs: (await caseRuns(c, row.id)).map((r) => ({ ...runBrief(r), mine: r.userId === req.user!.id })) });
  } catch (e) { next(e); }
});
const startSchema = z.object({ playbookId: s(64).optional(), text: s(2000).optional() }).strict();
taxNoticesRouter.post("/:id/workflows", requireAuth, validateBody(startSchema), async (req, res, next) => {
  try {
    const c = await firm(req); const row = await own(c, String(req.params.id)); const me = req.user!.id; await ensureTaxPlaybooks(me);
    const live = (await caseRuns(c, row.id)).find((r) => ["queued", "running", "waiting_approval"].includes(r.status));
    if (live) throw bad("workflow_running", `A workflow is already running on this case (${live.status.replace("_", " ")}) — finish or cancel it first`, 409);
    const pbId = (req.body as z.infer<typeof startSchema>).playbookId
      ?? (await getDb().select({ id: playbooks.id }).from(playbooks).where(and(eq(playbooks.userId, me), eq(playbooks.name, "Tax notice reply"))).limit(1))[0]?.id;
    if (!pbId) throw notFound();
    const [pb] = await getDb().select().from(playbooks).where(and(eq(playbooks.id, pbId), eq(playbooks.userId, me))).limit(1);
    const code = String((pb?.metadata as any)?.code ?? "");
    if (!pb || (pb.metadata as any)?.domain !== "tax" || code === "NR1" || code.startsWith("TC")) throw bad("validation_error", "Pick one of this case's notice workflows");
    if (isSubmitted(row) && code !== "NR7") throw bad("submitted", "This reply was submitted — only NR7 Follow-up & closure runs now, or register a follow-up notice", 409);
    const text = (req.body as z.infer<typeof startSchema>).text?.trim();
    // Steps get the case id then the facts ("ack: …", "task: …"); findCase matches the id at the start.
    const { run } = await startWorkflowRun({ userId: me, playbookId: pb.id, input: { noticeId: row.id, notice: row.id, prompt: text ? `, ${text}` : "", source: "tax_case" }, idempotencyKey: `case:${row.id}:${Date.now()}`, trigger: "manual" });
    await addEvent(row.id, c.firmId, c.actor, `Workflow started: ${pb.name} (${run.id})`);
    res.status(201).json({ run: { ...runBrief(run as any), mine: true } });
  } catch (e) { next(e); }
});

// ---------- G4: firm members ----------
export const taxFirmRouter = Router();
taxFirmRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const c = await firm(req);
    const [owner] = await getDb().select({ name: users.name, email: users.email }).from(users).where(eq(users.id, c.firmId)).limit(1);
    const members = await getDb().select({ email: taxFirmMembers.email, role: taxFirmMembers.role, createdAt: taxFirmMembers.createdAt }).from(taxFirmMembers).where(eq(taxFirmMembers.ownerUserId, c.firmId));
    res.json({ role: c.role, owner, members });
  } catch (e) { next(e); }
});
const memberSchema = z.object({ email: z.string().trim().toLowerCase().email().max(320), role: z.enum(["ca", "associate"]) }).strict();
taxFirmRouter.post("/members", requireAuth, validateBody(memberSchema), async (req, res, next) => {
  try {
    const c = await firm(req); if (c.role !== "owner") throw bad("forbidden", "Only the firm owner manages members", 403);
    const b = req.body as z.infer<typeof memberSchema>;
    if (b.email === (req.user!.email || "").toLowerCase()) throw bad("validation_error", "You already own this firm");
    const [taken] = await getDb().select().from(taxFirmMembers).where(eq(taxFirmMembers.email, b.email)).limit(1);
    if (taken && taken.ownerUserId !== c.firmId) throw bad("conflict", "That person already belongs to another firm", 409);
    if (taken) await getDb().update(taxFirmMembers).set({ role: b.role }).where(eq(taxFirmMembers.id, taken.id));
    else await getDb().insert(taxFirmMembers).values({ id: newId("tfm"), ownerUserId: c.firmId, email: b.email, role: b.role });
    res.status(201).json({ member: { email: b.email, role: b.role } });
  } catch (e) { next(e); }
});
taxFirmRouter.delete("/members/:email", requireAuth, async (req, res, next) => {
  try {
    const c = await firm(req); if (c.role !== "owner") throw bad("forbidden", "Only the firm owner manages members", 403);
    const del = await getDb().delete(taxFirmMembers).where(and(eq(taxFirmMembers.ownerUserId, c.firmId), eq(taxFirmMembers.email, String(req.params.email).toLowerCase()))).returning();
    if (!del.length) throw bad("not_found", "Not a member", 404);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Public: the client opens /r/<token> without logging in. The token is the only credential.
export const taxRequestsRouter = Router();
taxRequestsRouter.use(rateLimit("tax_requests", { windowMs: 60_000, max: 30 }));
export async function openRequest(token: string) {
  const [r] = await getDb().select().from(taxDocRequests).where(eq(taxDocRequests.tokenHash, sha(token))).limit(1);
  if (!r) throw bad("not_found", "This link is not valid", 404);
  if (r.revokedAt || r.expiresAt.getTime() < Date.now()) throw bad("link_expired", "This link has expired — ask your consultant for a new one", 410);
  const [n] = await getDb().select().from(taxNotices).where(eq(taxNotices.id, r.noticeId)).limit(1);
  if (!n) throw bad("not_found", "This link is not valid", 404);
  return { r, n };
}
/** Change one requested document under a row lock, so two uploads or replies at once never lose each other. */
export async function editRequestDoc(id: string, index: number, fn: (d: ReqDoc) => ReqDoc): Promise<ReqDoc[]> {
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select({ docs: taxDocRequests.docs }).from(taxDocRequests).where(eq(taxDocRequests.id, id)).for("update");
    if (!cur?.docs[index]) throw bad("validation_error", "Unknown document");
    const docs = cur.docs.map((d, i) => (i === index ? fn(d) : d));
    await tx.update(taxDocRequests).set({ docs }).where(eq(taxDocRequests.id, id));
    return docs;
  });
}
type ReqDoc = (typeof taxDocRequests.$inferSelect)["docs"][number];
taxRequestsRouter.get("/:token", async (req, res, next) => {
  try {
    const { r, n } = await openRequest(String(req.params.token));
    res.json({ request: { ref: n.ref, client: n.client, period: n.period, expiresAt: r.expiresAt.toISOString(), // The client sees the plain explanation only after a CA accepted it.
      explanation: (n.data as any).brief?.acceptedBy ? (n.data as any).brief.simple : null, deadline: n.deadline,
      docs: r.docs.map((d) => ({ doc: d.doc, issue: d.issue, received: d.received?.length ?? 0, unavailable: !!d.unavailable, rejected: d.rejected?.reason ?? null, thread: (d.thread ?? []).map((t) => ({ from: t.from, text: t.text, at: t.at })) })) } });
  } catch (e) { next(e); }
});
const clientUpload = z.object({ index: z.number().int().min(0).max(29), name: s(200).min(1), mimeType: s(200).optional(), contentBase64: z.string().min(1) }).strict();
// The client must accept the privacy notice shown on the page; its version is kept in the case history with every upload.
export const PRIVACY_VERSION = "2026-12-25";
const publicUpload = clientUpload.extend({ consent: z.literal(PRIVACY_VERSION, { errorMap: () => ({ message: "Accept the privacy notice before uploading" }) }) });
export async function receiveUpload(r: typeof taxDocRequests.$inferSelect, n: Row, b: z.infer<typeof clientUpload> & { consent?: string }) {
  const d = r.docs[b.index]; if (!d) throw bad("validation_error", "Unknown document");
  if (r.docs.reduce((k, x) => k + (x.received?.length ?? 0), 0) >= 50) throw bad("limit_reached", "Upload limit for this link reached — contact your consultant", 429);
  const f = await storeUpload(n.userId, { name: b.name, mimeType: b.mimeType, contentBase64: b.contentBase64, source: "client_upload", folder: `Tax notices/${n.ref}`.slice(0, 120), metadata: { taxNoticeId: n.id, taxDoc: d.doc, taxRequestId: r.id } });
  const docs = await editRequestDoc(r.id, b.index, (x) => ({ ...x, unavailable: undefined, rejected: undefined, received: [...(x.received ?? []), { fileId: f.id, name: f.name, at: new Date().toISOString() }] }));
  if (!isSubmitted(n)) {
    const ev = (((n.data as any).evidence ?? []) as any[]).map((e) => e.auto && e.doc === d.doc && e.issue === d.issue && e.verification !== "Verified"
      ? { ...e, availability: "Partial", verification: "Extracted, not verified", reason: "received from the client — run Find & verify", fileId: f.id, fileName: f.name } : e);
    await getDb().update(taxNotices).set({ data: { ...(n.data as any), evidence: ev }, updatedAt: new Date() }).where(eq(taxNotices.id, n.id));
  }
  await addEvent(n.id, n.userId, "Client", `Client uploaded "${f.name}" for ${d.doc} (${d.issue})${b.consent ? ` · accepted privacy notice ${b.consent}` : ""}`);
  await alert(n.userId, n, "Client uploaded a document", `${f.name} for ${d.doc}`);
  return { ok: true, doc: d.doc, received: docs[b.index].received!.length };
}
taxRequestsRouter.post("/:token/upload", validateBody(publicUpload), async (req, res, next) => {
  try { const { r, n } = await openRequest(String(req.params.token)); res.status(201).json(await receiveUpload(r, n, req.body as z.infer<typeof publicUpload>)); } catch (e) { next(e); }
});
