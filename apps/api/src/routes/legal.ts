import express, { Router, type Request, type RequestHandler } from "express";
import { and, asc, desc, eq, ilike } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { files, legalCaseHistoryChanges, legalCaseHistoryVersions, legalCitations, legalClients, legalDocuments, legalDrafts, legalEvidenceItems, legalDeadlines, legalJudgmentTreatments, legalMatterClients, legalMatters, legalResearchQueries, legalSourceUnits, legalSources, legalUpdates } from "../db/schema.js";
import { fileStorageKey, toPublicFile, writeStoredFile } from "../lib/file-storage.js";
import { newId } from "../lib/ids.js";
import * as L from "../lib/legal.js";
import { isoDate } from "../lib/legal-text.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { rateLimit } from "../middleware/rate-limit.js";

export const legalRouter = Router();
legalRouter.use(requireAuth);
const h = (fn: (req: Request, userId: string) => Promise<unknown>, status = 200): RequestHandler => (req, res, next) => { fn(req, req.user!.id).then((out) => res.status(status).json(out), next); };
const p = (req: Request, k = "id") => String(req.params[k]);
const q = (req: Request, k: string) => typeof req.query[k] === "string" && (req.query[k] as string).trim() ? (req.query[k] as string).trim().slice(0, 500) : undefined;

const str = (max: number) => z.string().trim().max(max);
const id = z.string().trim().min(1).max(64);
const day = z.string().refine((s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return !!m && !!isoDate(+m[1], +m[2], +m[3]); }, "Use a real date as YYYY-MM-DD").nullable();
const url = z.union([z.literal(""), z.string().trim().max(2000).url().refine((u) => /^https?:/i.test(u), "Use an http(s) link")]);
const page = z.number().int().min(1).max(100000).nullable();

const party = z.object({ name: str(300).min(1), role: str(80).default("") }).strict();
const matterFields = { title: str(300).min(1), matterType: str(80).min(1), jurisdiction: str(160), court: str(240), caseNumber: str(160), stage: str(120), status: z.enum(["active", "on_hold", "closed", "archived"]), confidentiality: z.enum(["standard", "confidential", "privileged"]), parties: z.array(party).max(100), issues: z.array(str(1000).min(1)).max(100), summary: str(20000), assignedTo: str(200), openedOn: day, closedOn: day };
const matterPatch = z.object(matterFields).partial().strict();
const matterCreate = matterPatch.extend({ title: matterFields.title, clientId: id.optional() }).strict();
const client = z.object({ name: str(300).min(1), email: z.union([z.literal(""), str(320).email()]), phone: str(40), organisation: str(300), notes: str(10000) }).partial().strict();
const KINDS = ["constitution", "act", "book", "journal", "judgment", "other"] as const;
const sourceFields = z.object({ kind: z.enum(KINDS), title: str(500).min(1), fileId: id, authors: str(500), publisher: str(300), edition: str(160), jurisdiction: str(160), court: str(240), citation: str(300), publishedOn: day, licence: str(300), sourceUrl: url, supersedesId: id }).partial().strict();
const FACT = z.enum(["alleged", "verified", "admitted", "disputed"]);
const eventFields = { eventDate: day, title: str(300).min(1), description: str(10000), eventType: str(40).min(1), factStatus: FACT };
const eventInput = z.object({ ...eventFields, documentId: id.nullable(), page, quote: str(5000) }).partial().strict();
const evidence = z.object({ title: str(300).min(1), label: str(120), evidenceType: str(60).min(1), documentId: id.nullable(), eventId: id.nullable(), page, quote: str(5000), party: str(200), status: z.enum(["unverified", "verified", "disputed", "admitted"]), notes: str(10000) }).partial().strict();
const deadline = z.object({ title: str(300).min(1), kind: z.enum(["hearing", "filing", "compliance", "limitation", "deadline"]), dueAt: z.string().datetime({ offset: true }).transform((s) => new Date(s)), court: str(240), notes: str(5000), status: z.enum(["open", "done", "cancelled"]) }).partial().strict();
const need = (keys: string[]) => (v: any) => keys.every((k) => v[k] !== undefined);
const TREATMENTS = ["followed", "distinguished", "explained", "doubted", "reversed", "overruled", "affirmed"] as const;

// Raw upload so books and case bundles are not limited by the JSON body size.
const MAX_MB = Number(process.env.LEGAL_MAX_FILE_MB || 100);
legalRouter.post("/files", rateLimit("legal-upload", { windowMs: 60_000, max: 60 }), express.raw({ type: () => true, limit: `${MAX_MB}mb` }), h(async (req, userId) => {
  const name = (q(req, "name") || "").replace(/[\u0000-\u001f/\\]/g, "_"); const buf = req.body as Buffer;
  if (!name) throw new AppError({ code: "name_required", message: "File name is required", status: 400, retryable: false });
  if (!Buffer.isBuffer(buf) || !buf.length) throw new AppError({ code: "empty_file", message: "The file is empty", status: 400, retryable: false });
  const mime = buf.subarray(0, 1024).includes("%PDF-") ? "application/pdf" : /\.docx$/i.test(name) && buf[0] === 0x50 && buf[1] === 0x4b ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : /\.(txt|md|csv)$/i.test(name) ? "text/plain" : /\.png$/i.test(name) ? "image/png" : /\.jpe?g$/i.test(name) ? "image/jpeg" : null;
  if (!mime) throw new AppError({ code: "unsupported_media_type", message: "Upload a PDF, a Word .docx, a text file or a JPG/PNG scan.", status: 415, retryable: false });
  const fid = newId("file"); const storageKey = fileStorageKey(userId, fid, name); await writeStoredFile(storageKey, buf);
  const [row] = await getDb().insert(files).values({ id: fid, userId, name, mimeType: mime, sizeBytes: buf.length, storageKey, source: "upload", status: "ready", metadata: { folder: "Legal" } }).returning();
  return { file: toPublicFile(row) };
}, 201));

legalRouter.get("/dashboard", h((_r, u) => L.dashboard(u)));

// Clients
legalRouter.get("/clients", h(async (_r, u) => ({ clients: await getDb().select().from(legalClients).where(eq(legalClients.userId, u)).orderBy(asc(legalClients.name)).limit(500) })));
legalRouter.get("/clients/conflict-check", h(async (r, u) => ({ matches: await L.conflictCheck(u, q(r, "name") || "") })));
legalRouter.post("/clients", validateBody(client.refine(need(["name"]), "name is required")), h(async (r, u) => { const conflicts = await L.conflictCheck(u, r.body.name); const [c] = await getDb().insert(legalClients).values({ id: newId("lcl"), userId: u, ...r.body }).returning(); await L.audit(u, `Client added: ${c.name}`); return { client: c, conflicts }; }, 201));
legalRouter.patch("/clients/:id", validateBody(client), h(async (r, u) => { await L.own(legalClients, u, p(r), "Client"); const [c] = await getDb().update(legalClients).set({ ...r.body, updatedAt: new Date() }).where(eq(legalClients.id, p(r))).returning(); return { client: c }; }));

// Matters
legalRouter.get("/matters", h(async (r, u) => ({ matters: await L.listMatters(u, { q: q(r, "q"), status: q(r, "status") }) })));
legalRouter.post("/matters", validateBody(matterCreate), h((r, u) => L.createMatter(u, r.body), 201));
legalRouter.get("/matters/:id", h((r, u) => L.matterDetail(u, p(r))));
legalRouter.patch("/matters/:id", validateBody(matterPatch), h(async (r, u) => { await L.ownMatter(u, p(r)); const [m] = await getDb().update(legalMatters).set({ ...r.body, updatedAt: new Date() }).where(eq(legalMatters.id, p(r))).returning(); await L.audit(u, `Matter updated: ${m.title}`, Object.keys(r.body).join(", "), { matterId: m.id }); return { matter: m }; }));
legalRouter.post("/matters/:id/clients", validateBody(z.object({ clientId: id, role: str(80).default("client") }).strict()), h(async (r, u) => { await L.ownMatter(u, p(r)); await L.own(legalClients, u, r.body.clientId, "Client"); await getDb().insert(legalMatterClients).values({ matterId: p(r), ...r.body }).onConflictDoUpdate({ target: [legalMatterClients.matterId, legalMatterClients.clientId], set: { role: r.body.role } }); return { ok: true }; }, 201));

legalRouter.get("/matters/:id/documents", h(async (r, u) => { await L.ownMatter(u, p(r)); return { documents: await L.listDocuments(u, p(r)) }; }));
legalRouter.post("/matters/:id/documents", validateBody(z.object({ fileId: id, title: str(500).optional(), documentType: str(60).optional(), documentDate: day.optional(), privileged: z.boolean().optional() }).strict()), h((r, u) => L.linkDocument(u, p(r), r.body), 201));
legalRouter.patch("/documents/:id", validateBody(z.object({ title: str(500).min(1), documentType: str(60), documentDate: day, privileged: z.boolean() }).partial().strict()), h(async (r, u) => { await L.own(legalDocuments, u, p(r), "Document"); const [d] = await getDb().update(legalDocuments).set({ ...r.body, updatedAt: new Date() }).where(eq(legalDocuments.id, p(r))).returning(); return { document: d }; }));
legalRouter.delete("/documents/:id", h(async (r, u) => { const d = await L.own(legalDocuments, u, p(r), "Document"); await getDb().delete(legalDocuments).where(eq(legalDocuments.id, d.id)); await L.audit(u, `Document removed from matter: ${d.title}`, "The upload stays in Files until the regular data cleanup.", { matterId: d.matterId }); return { ok: true }; }));
legalRouter.get("/documents/:id/pages/:page", h((r, u) => L.readPage(u, { documentId: p(r) }, Number(p(r, "page")) || 1)));
legalRouter.post("/documents/:id/ingest", h((r, u) => L.reingest(u, "document", p(r)), 202));
legalRouter.post("/matters/:id/extract", h((r, u) => L.extractMatter(u, p(r))));

// Case history
legalRouter.get("/matters/:id/timeline", h((r, u) => L.timeline(u, p(r))));
legalRouter.get("/matters/:id/timeline/proposed", h(async (r, u) => { await L.ownMatter(u, p(r)); return { changes: await getDb().select().from(legalCaseHistoryChanges).where(and(eq(legalCaseHistoryChanges.matterId, p(r)), eq(legalCaseHistoryChanges.state, "proposed"))).orderBy(asc(legalCaseHistoryChanges.createdAt)).limit(1000) }; }));
legalRouter.post("/matters/:id/timeline/propose", validateBody(z.object({ changeType: z.enum(["add", "update", "delete"]), eventId: id.optional(), event: eventInput.optional(), reason: str(2000).optional() }).strict().refine((v) => v.changeType !== "add" || !!v.event?.title, "event.title is required")), h(async (r, u) => ({ change: await L.proposeChange(u, p(r), r.body) }), 201));
legalRouter.post("/matters/:id/timeline/approve", validateBody(z.object({ approve: z.array(z.object({ id, event: z.object(eventFields).partial().strict().optional() }).strict()).max(500).default([]), reject: z.array(id).max(500).default([]), summary: str(2000).optional(), baseVersion: z.number().int().min(0).optional() }).strict()), h((r, _u) => L.publishHistory(r.user!, p(r), r.body)));
legalRouter.get("/matters/:id/history/versions", h(async (r, u) => { await L.ownMatter(u, p(r)); return { versions: await getDb().select().from(legalCaseHistoryVersions).where(eq(legalCaseHistoryVersions.matterId, p(r))).orderBy(desc(legalCaseHistoryVersions.version)).limit(200) }; }));

// Evidence
legalRouter.get("/matters/:id/evidence", h((r, u) => L.evidenceRegister(u, p(r))));
legalRouter.post("/matters/:id/evidence/build", h((r, u) => L.buildEvidence(u, p(r))));
legalRouter.post("/matters/:id/evidence", validateBody(evidence.refine(need(["title"]), "title is required")), h(async (r, u) => ({ item: await L.saveEvidence(u, p(r), r.body) }), 201));
legalRouter.patch("/matters/:id/evidence/:eid", validateBody(evidence), h(async (r, u) => ({ item: await L.saveEvidence(u, p(r), r.body, p(r, "eid")) })));
legalRouter.delete("/matters/:id/evidence/:eid", h(async (r, u) => { const e = await L.own(legalEvidenceItems, u, p(r, "eid"), "Evidence item"); if (e.matterId !== p(r)) throw new AppError({ code: "not_found", message: "Evidence item not found", status: 404, retryable: false }); await getDb().delete(legalEvidenceItems).where(eq(legalEvidenceItems.id, e.id)); await L.audit(u, `Evidence removed: ${e.title}`, "", { matterId: e.matterId }); return { ok: true }; }));
legalRouter.get("/matters/:id/search", h(async (r, u) => ({ results: await L.searchPages(u, q(r, "q") || "", { matterId: p(r) }) })));

// Library
legalRouter.get("/sources", h(async (r, u) => { const text = q(r, "q"); return { sources: await getDb().select().from(legalSources).where(and(eq(legalSources.userId, u), q(r, "kind") ? eq(legalSources.kind, q(r, "kind")!) : undefined, text ? ilike(legalSources.title, `%${text.replace(/[%_\\]/g, "\\$&")}%`) : undefined)).orderBy(desc(legalSources.updatedAt)).limit(500) }; }));
legalRouter.post("/sources", validateBody(sourceFields.refine(need(["title", "kind"]), "title and kind are required")), h(async (r, u) => ({ source: await L.createSource(u, r.body) }), 201));
legalRouter.get("/sources/:id", h((r, u) => L.sourceDetail(u, p(r))));
legalRouter.patch("/sources/:id", validateBody(sourceFields.omit({ fileId: true, supersedesId: true }).extend({ status: z.literal("verified").optional() }).strict()), h(async (r, u) => { const s = await L.own(legalSources, u, p(r), "Source"); if (r.body.status && !["ready", "partial", "verified"].includes(s.status)) throw new AppError({ code: "not_ready", message: "Wait until the file has been read before marking it checked.", status: 409, retryable: false }); const [row] = await getDb().update(legalSources).set({ ...r.body, updatedAt: new Date() }).where(eq(legalSources.id, s.id)).returning(); return { source: row }; }));
legalRouter.delete("/sources/:id", h(async (r, u) => { const s = await L.own(legalSources, u, p(r), "Source"); await getDb().delete(legalSources).where(eq(legalSources.id, s.id)); await L.audit(u, `Library source removed: ${s.title}`); return { ok: true }; }));
legalRouter.post("/sources/:id/ingest", h((r, u) => L.reingest(u, "source", p(r)), 202));
legalRouter.get("/sources/:id/units", h(async (r, u) => { await L.own(legalSources, u, p(r), "Source"); return { units: await getDb().select().from(legalSourceUnits).where(eq(legalSourceUnits.sourceId, p(r))).orderBy(asc(legalSourceUnits.orderIndex)) }; }));
legalRouter.get("/sources/:id/pages/:page", h((r, u) => L.readPage(u, { sourceId: p(r) }, Number(p(r, "page")) || 1)));
legalRouter.post("/sources/:id/treatments", validateBody(z.object({ treatment: z.enum(TREATMENTS), byCitation: str(400).min(1), court: str(240).optional(), decidedOn: day.optional(), bySourceId: id.optional(), page: page.optional(), note: str(5000).optional() }).strict()), h(async (r, u) => { const s = await L.own(legalSources, u, p(r), "Source"); if (s.kind !== "judgment") throw new AppError({ code: "not_a_judgment", message: "Treatment history is kept for judgments only.", status: 400, retryable: false }); if (r.body.bySourceId) await L.own(legalSources, u, r.body.bySourceId, "Source"); const [t] = await getDb().insert(legalJudgmentTreatments).values({ id: newId("ltr"), userId: u, sourceId: s.id, ...r.body }).returning(); return { treatment: t }; }, 201));
legalRouter.get("/search", h(async (r, u) => ({ results: await L.searchPages(u, q(r, "q") || "", { sourceId: q(r, "sourceId"), matterId: q(r, "matterId"), kind: q(r, "kind"), limit: Number(q(r, "limit")) || 12 }) })));
legalRouter.get("/citations", h(async (r, u) => ({ citations: await getDb().select().from(legalCitations).where(and(eq(legalCitations.userId, u), q(r, "matterId") ? eq(legalCitations.matterId, q(r, "matterId")!) : undefined)).orderBy(asc(legalCitations.normalized)).limit(500) })));

// Research
legalRouter.get("/research", h(async (r, u) => ({ research: await getDb().select().from(legalResearchQueries).where(and(eq(legalResearchQueries.userId, u), q(r, "matterId") ? eq(legalResearchQueries.matterId, q(r, "matterId")!) : undefined)).orderBy(desc(legalResearchQueries.createdAt)).limit(100) })));
legalRouter.post("/research", validateBody(z.object({ question: str(2000).min(3), matterId: id.nullable().optional(), jurisdiction: str(160).optional() }).strict()), h((r, u) => L.runResearch(u, r.body), 201));
legalRouter.get("/research/:id", h((r, u) => L.researchDetail(u, p(r))));
legalRouter.post("/research/:id/verify", validateBody(z.object({ resultId: id, verification: z.enum(["verified", "rejected", "unverified"]), note: str(5000).optional(), treatment: z.enum([...TREATMENTS, "not_checked"]).optional() }).strict()), h(async (r, u) => ({ result: await L.verifyResult(u, p(r), r.body) })));

// Drafts
legalRouter.get("/drafts", h(async (r, u) => ({ types: Object.entries(L.DRAFT_TYPES).map(([key, v]) => ({ key, name: v.name })), drafts: (await getDb().select({ d: legalDrafts, matter: legalMatters.title }).from(legalDrafts).innerJoin(legalMatters, eq(legalMatters.id, legalDrafts.matterId)).where(and(eq(legalDrafts.userId, u), q(r, "matterId") ? eq(legalDrafts.matterId, q(r, "matterId")!) : undefined)).orderBy(desc(legalDrafts.updatedAt)).limit(200)).map(({ d: { content, revisions, ...d }, matter }) => ({ ...d, matter })) })));
legalRouter.post("/drafts", validateBody(z.object({ matterId: id, draftType: str(60), title: str(300).optional(), instructions: str(10000).optional() }).strict()), h(async (r, u) => ({ draft: await L.createDraft(u, r.body) }), 201));
legalRouter.get("/drafts/:id", h(async (r, u) => ({ draft: await L.own(legalDrafts, u, p(r), "Draft") })));
legalRouter.patch("/drafts/:id", validateBody(z.object({ content: z.string().max(500000).optional(), title: str(300).min(1).optional(), status: z.enum(["draft", "review"]).optional(), version: z.number().int().min(1) }).strict()), h(async (r, u) => ({ draft: await L.updateDraft(u, p(r), r.body) })));
legalRouter.post("/drafts/:id/approve", validateBody(z.object({ version: z.number().int().min(1) }).strict()), h(async (r, u) => ({ draft: await L.approveDraft(u, p(r), r.body.version) })));
legalRouter.get("/drafts/:id/export", (req, res, next) => { L.own(legalDrafts, req.user!.id, p(req), "Draft").then((d) => { res.setHeader("Content-Type", "application/msword; charset=utf-8"); res.setHeader("Content-Disposition", `attachment; filename="${String(d.title).replace(/[^\w .-]+/g, "_").slice(0, 100)}.doc"`); res.send(L.draftHtml(d)); }, next); });

// Deadlines
legalRouter.get("/deadlines", h(async (r, u) => ({ deadlines: await L.listDeadlines(u, { status: q(r, "status") }) })));
legalRouter.get("/matters/:id/deadlines", h(async (r, u) => { await L.ownMatter(u, p(r)); return { deadlines: await L.listDeadlines(u, { matterId: p(r) }) }; }));
legalRouter.post("/matters/:id/deadlines", validateBody<any>(deadline.refine(need(["title", "dueAt"]), "title and dueAt are required") as any), h(async (r, u) => ({ deadline: await L.saveDeadline(u, p(r), r.body) }), 201));
legalRouter.patch("/matters/:id/deadlines/:did", validateBody<any>(deadline as any), h(async (r, u) => ({ deadline: await L.saveDeadline(u, p(r), r.body, p(r, "did")) })));

// Updates
legalRouter.get("/updates", h(async (r, u) => ({ updates: await getDb().select().from(legalUpdates).where(and(eq(legalUpdates.userId, u), q(r, "status") ? eq(legalUpdates.status, q(r, "status")!) : undefined)).orderBy(desc(legalUpdates.createdAt)).limit(200) })));
legalRouter.post("/updates", validateBody(z.object({ title: str(400).min(3), kind: z.enum(["order", "amendment", "judgment", "journal", "document"]), summary: str(10000).optional(), matterId: id.optional(), sourceId: id.optional(), sourceUrl: url.optional(), effectiveOn: day.optional() }).strict()), h(async (r, u) => ({ update: await L.createUpdate(u, r.body) }), 201));
legalRouter.post("/updates/:id/apply", h((r, u) => L.decideUpdate(u, p(r), "apply")));
legalRouter.post("/updates/:id/dismiss", h((r, u) => L.decideUpdate(u, p(r), "dismiss")));
