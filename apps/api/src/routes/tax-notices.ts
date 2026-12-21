import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { files, taxNoticeEvents, taxNotices } from "../db/schema.js";
import fs from "node:fs/promises";
import { getFileProcessingState } from "../lib/document-processing.js";
import { resolveStoragePath } from "../lib/file-storage.js";
import { extractNotice } from "../lib/tax-intake.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";

// TN-0: owner-scoped storage for tax notice cases. Shapes match apps/web/src/tax/rules.ts `Notice`.
export const taxNoticesRouter = Router();

const s = (max: number) => z.string().trim().max(max);
const issue = z.object({ ask: s(1000).min(1), action: s(4000), status: s(60), ref: s(60).optional(), amount: s(60).nullable().optional(), period: s(40).nullable().optional(), expectedEvidence: z.array(s(120)).max(10).optional() }).strict();
const evidence = z.object({ doc: s(300).min(1), issue: s(120), availability: z.enum(["Available", "Partial", "Missing"]), verification: s(120) }).strict();
const reconcile = z.object({ particular: s(300), amount: s(60), result: s(300) }).strict();
const check = z.object({ id: s(60), label: s(300), ok: z.boolean(), fix: s(1000) }).strict();
const attempt = z.object({ n: z.number().int().min(1), at: s(40), source: s(200), failed: z.array(s(300)).max(50) }).strict();
const draft = z.object({ text: z.string().max(100_000), checks: z.array(check).max(50), attempts: z.array(attempt).max(200) }).strict();
const approval = z.object({ by: s(200), at: s(40), exception: s(2000).optional() }).strict();
const found = z.object({ value: s(300), page: z.number().int().min(1), line: z.number().int().min(1), text: s(300) }).strict();
// WU-01 human checkpoint: an intake is only stored once the CA confirmed identity, authenticity and dates.
const intake = z.object({
  fileId: s(64).nullable(), fileName: s(500).nullable(), extractedAt: s(40), summary: s(2000), flags: z.array(s(500)).max(50),
  fields: z.record(found), category: s(120), template: s(40).nullable(),
  checkpoint: z.object({ identity: z.literal(true), authenticity: z.literal(true), dates: z.literal(true), by: s(200), at: s(40) }).strict(),
}).strict();
const STATUSES = ["Investigation", "Evidence review", "Drafting", "Pending documents", "Pending approval", "Needs consultant input", "Approved", "Submitted"] as const;

const fields = {
  ref: s(64).min(1),
  client: s(200).min(1),
  dept: z.enum(["Income Tax", "GST"]),
  section: s(40).min(1),
  title: s(300),
  din: s(120).nullable(),
  period: s(40).min(1),
  received: s(40),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  priority: z.enum(["Critical", "High", "Normal"]),
  status: z.enum(STATUSES),
  assignedCA: s(200),
  issues: z.array(issue).max(200),
  evidence: z.array(evidence).max(500),
  reconcile: z.array(reconcile).max(200),
  draft: draft.nullable(),
  approval: approval.nullable(),
  intake: intake.nullable(),
};
const timelineItem = z.object({ at: z.string().datetime(), text: s(2000).min(1) }).strict();
const createSchema = z.object({ ...fields, din: fields.din.optional(), title: fields.title.optional(), received: fields.received.optional(), status: fields.status.optional(), assignedCA: fields.assignedCA.optional(), reconcile: fields.reconcile.optional(), evidence: fields.evidence.optional(), draft: fields.draft.optional(), approval: fields.approval.optional(), intake: fields.intake.optional(), timeline: z.array(timelineItem).max(200).optional() }).strict();
const patchSchema = z.object(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.optional()])) as { [K in keyof typeof fields]: z.ZodOptional<(typeof fields)[K]> }).extend({ event: s(2000).min(1).optional() }).strict();

type Row = typeof taxNotices.$inferSelect;
type Ev = typeof taxNoticeEvents.$inferSelect;
const DATA_KEYS = ["issues", "evidence", "reconcile", "draft", "approval", "intake"] as const;

function dto(r: Row, events: Ev[]) {
  const d = (r.data || {}) as any;
  return {
    id: r.id, ref: r.ref, client: r.client, dept: r.dept, section: r.section, title: r.title, din: r.din ?? undefined, period: r.period,
    received: r.received, deadline: r.deadline, priority: r.priority, status: r.status, assignedCA: r.assignedCA,
    issues: d.issues ?? [], evidence: d.evidence ?? [], reconcile: d.reconcile ?? [], draft: d.draft ?? undefined, approval: d.approval ?? undefined, intake: d.intake ?? undefined,
    timeline: events.filter((e) => e.noticeId === r.id).map((e) => ({ at: e.createdAt.toISOString(), text: e.text })),
    createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
  };
}
const notFound = () => new AppError({ code: "not_found", message: "Notice not found", status: 404, retryable: false });
async function eventsFor(ids: string[]) {
  return ids.length ? getDb().select().from(taxNoticeEvents).where(inArray(taxNoticeEvents.noticeId, ids)).orderBy(desc(taxNoticeEvents.createdAt)) : [];
}
async function own(userId: string, id: string) {
  const [row] = await getDb().select().from(taxNotices).where(and(eq(taxNotices.id, id), eq(taxNotices.userId, userId))).limit(1);
  if (!row) throw notFound();
  return row;
}

async function ownFile(userId: string, fileId: string) {
  const [f] = await getDb().select({ id: files.id }).from(files).where(and(eq(files.id, fileId), eq(files.userId, userId))).limit(1);
  if (!f) throw new AppError({ code: "not_found", message: "File not found", status: 404, retryable: false });
}

// WU-01..03: read an uploaded notice (its extracted text) or pasted text into fields, classification and issue rows. Nothing is saved.
const extractSchema = z.object({ fileId: s(64).min(1).optional(), text: z.string().max(200_000).optional() }).strict().refine((b) => !!b.fileId !== !!b.text?.trim(), "Send fileId or text");
taxNoticesRouter.post("/extract", requireAuth, validateBody(extractSchema), async (req, res, next) => {
  try {
    const b = req.body as z.infer<typeof extractSchema>; let text = b.text ?? ""; let source = null as null | { fileId: string; fileName: string };
    if (b.fileId) {
      const st = await getFileProcessingState(req.user!.id, b.fileId);
      if (!st) throw new AppError({ code: "not_found", message: "File not found", status: 404, retryable: false });
      const d = st.derivative;
      if (!d || d.status === "queued" || d.status === "running") throw new AppError({ code: "processing", message: "The notice is still being read — try again in a few seconds", status: 409, retryable: true });
      if (d.status !== "succeeded" || !d.storageKey) throw new AppError({ code: "unreadable", message: "Could not read text from this file — upload a clearer copy or paste the text", status: 422, retryable: false });
      text = (await fs.readFile(resolveStoragePath(d.storageKey))).toString("utf8");
      source = { fileId: st.file.id, fileName: st.file.name };
    }
    if (!text.trim()) throw new AppError({ code: "unreadable", message: "The notice has no readable text — upload a clearer copy or paste the text", status: 422, retryable: false });
    res.json({ extraction: { ...extractNotice(text), source, extractedAt: new Date().toISOString() } });
  } catch (e) { next(e); }
});

taxNoticesRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const rows = await getDb().select().from(taxNotices).where(eq(taxNotices.userId, req.user!.id)).orderBy(asc(taxNotices.deadline)).limit(1000);
    const events = await eventsFor(rows.map((r) => r.id));
    res.json({ notices: rows.map((r) => dto(r, events)) });
  } catch (e) { next(e); }
});

taxNoticesRouter.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const row = await own(req.user!.id, String(req.params.id));
    res.json({ notice: dto(row, await eventsFor([row.id])) });
  } catch (e) { next(e); }
});

taxNoticesRouter.post("/", requireAuth, validateBody(createSchema), async (req, res, next) => {
  try {
    const b = req.body as z.infer<typeof createSchema>; const userId = req.user!.id; const actor = req.user!.name || req.user!.email || "";
    const [dup] = await getDb().select({ id: taxNotices.id }).from(taxNotices).where(and(eq(taxNotices.userId, userId), eq(taxNotices.ref, b.ref))).limit(1);
    if (dup) throw new AppError({ code: "conflict", message: `Notice ${b.ref} already exists`, status: 409, retryable: false });
    if (b.intake?.fileId) await ownFile(userId, b.intake.fileId);
    const data: Record<string, unknown> = {};
    for (const k of DATA_KEYS) if (b[k] !== undefined && b[k] !== null) data[k] = b[k];
    const [row] = await getDb().insert(taxNotices).values({
      id: newId("txn"), userId, ref: b.ref, client: b.client, dept: b.dept, section: b.section, title: b.title ?? "", din: b.din || null, period: b.period,
      received: b.received ?? "", deadline: b.deadline, priority: b.priority, status: b.status ?? "Investigation", assignedCA: b.assignedCA ?? actor, data,
    }).returning();
    // Imported timelines keep their original times; a new notice gets one "registered" event.
    const timeline = b.timeline?.length ? b.timeline : [{ at: new Date().toISOString(), text: b.intake ? `Notice registered from ${b.intake.fileName || "pasted text"}; taxpayer identity, authenticity and dates confirmed by ${b.intake.checkpoint.by}` : "Notice registered" }];
    await getDb().insert(taxNoticeEvents).values(timeline.map((t) => ({ id: newId("txe"), noticeId: row.id, userId, actor, text: t.text, createdAt: new Date(t.at) })));
    res.status(201).json({ notice: dto(row, await eventsFor([row.id])) });
  } catch (e) { next(e); }
});

taxNoticesRouter.patch("/:id", requireAuth, validateBody(patchSchema), async (req, res, next) => {
  try {
    const b = req.body as z.infer<typeof patchSchema>; const userId = req.user!.id;
    const prev = await own(userId, String(req.params.id));
    const { event, ...rest } = b;
    const data: Record<string, unknown> = { ...(prev.data as any) };
    const set: Record<string, unknown> = { updatedAt: new Date() };
    for (const [k, v] of Object.entries(rest)) {
      if (v === undefined) continue;
      if ((DATA_KEYS as readonly string[]).includes(k)) { if (v === null) delete data[k]; else data[k] = v; }
      else set[k] = k === "din" ? (v || null) : v;
    }
    if (rest.intake?.fileId) await ownFile(userId, rest.intake.fileId);
    if (rest.ref && rest.ref !== prev.ref) {
      const [dup] = await getDb().select({ id: taxNotices.id }).from(taxNotices).where(and(eq(taxNotices.userId, userId), eq(taxNotices.ref, rest.ref))).limit(1);
      if (dup) throw new AppError({ code: "conflict", message: `Notice ${rest.ref} already exists`, status: 409, retryable: false });
    }
    set.data = data;
    const [row] = await getDb().update(taxNotices).set(set).where(and(eq(taxNotices.id, prev.id), eq(taxNotices.userId, userId))).returning();
    if (event) await getDb().insert(taxNoticeEvents).values({ id: newId("txe"), noticeId: row.id, userId, actor: req.user!.name || req.user!.email || "", text: event });
    res.json({ notice: dto(row, await eventsFor([row.id])) });
  } catch (e) { next(e); }
});
