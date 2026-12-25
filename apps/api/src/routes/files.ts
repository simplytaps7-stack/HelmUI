import { and, desc, eq } from "drizzle-orm";
import { guardedFetch } from "../lib/net-guard.js";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { files } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { checkUpload } from "../lib/upload-scan.js";
import { deleteStoredFile, ensureFilesDir, fileStorageKey, readStoredFile, toPublicFile, writeStoredFile } from "../lib/file-storage.js";
import { signFileAccess, verifyFileAccess } from "../lib/file-access.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { detectAndEnqueueDocumentProcessing, classifyForDetection } from "../lib/document-processing.js";
import { detectDocument, detectionSummary } from "../lib/document-detection.js";
import { classifyBusinessDocumentText, businessClassificationUnavailable } from "../lib/business-document-classifier.js";
import { searchDocumentEvidence } from "../lib/document-search.js";
import { compareDocumentEvidence } from "../lib/document-compare.js";

export const filesRouter = Router();

const MAX_FILE_BYTES = Number(process.env.MAX_FILE_BYTES || 10 * 1024 * 1024);
const ALLOWED_MIME = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/tiff",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/octet-stream",
]);

const uploadSchema = z.object({
  name: z.string().trim().min(1).max(500),
  mimeType: z.string().trim().min(1).max(200).optional(),
  size: z.number().int().nonnegative().optional(),
  contentBase64: z.string().min(1).optional(),
  text: z.string().optional(),
  url: z.string().optional(),
  source: z.string().trim().min(1).max(64).optional(),
  folder: z.string().trim().min(1).max(120).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

const importSchema = z.object({
  name: z.string().trim().min(1).max(500),
  mimeType: z.string().trim().min(1).max(200).optional(),
  contentBase64: z.string().min(1).optional(),
  text: z.string().optional(),
  url: z.string().url().optional(),
  source: z.string().trim().min(1).max(64).optional(),
  folder: z.string().trim().min(1).max(120).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict().refine((v) => !!v.contentBase64 || typeof v.text === "string" || !!v.url, { message: "contentBase64, text, or url is required" });

const fillSchema = z.object({
  values: z.record(z.string(), z.union([z.string(), z.boolean(), z.number()])).default({}),
  name: z.string().trim().min(1).max(500).optional(),
  folder: z.string().trim().min(1).max(120).optional(),
}).strict();

function normalizeMime(m?: string | null) {
  const v = (m || "application/octet-stream").trim().toLowerCase();
  return v || "application/octet-stream";
}

function assertAllowedMime(mime: string) {
  if (!ALLOWED_MIME.has(mime) && !mime.startsWith("text/")) {
    throw new AppError({ code: "unsupported_media_type", message: `Unsupported file type: ${mime}`, status: 415, retryable: false });
  }
}

function decodeContent(body: { contentBase64?: string; text?: string; mimeType?: string }) {
  if (typeof body.contentBase64 === "string" && body.contentBase64) {
    const b64 = body.contentBase64.includes(",") ? body.contentBase64.split(",").pop()! : body.contentBase64;
    const buf = Buffer.from(b64, "base64");
    if (!buf.length) throw new AppError({ code: "invalid_file", message: "contentBase64 decoded to empty file", status: 400, retryable: false });
    return buf;
  }
  if (typeof body.text === "string") return Buffer.from(body.text, "utf8");
  return null;
}

function safeMetadata(meta: unknown): Record<string, unknown> {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta as Record<string, unknown>)) {
    if (k.length > 64) continue;
    if (["__proto__", "prototype", "constructor"].includes(k)) continue;
    out[k] = v;
  }
  return out;
}

async function getOwnedFile(userId: string, id: string) {
  const [row] = await getDb().select().from(files).where(and(eq(files.id, id), eq(files.userId, userId))).limit(1);
  if (!row) throw new AppError({ code: "not_found", message: "File not found", status: 404, retryable: false });
  return row;
}

filesRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const rows = await getDb().select().from(files).where(eq(files.userId, userId)).orderBy(desc(files.createdAt)).limit(200);
    res.json({ files: rows.map(toPublicFile) });
  } catch (err) { next(err); }
});

filesRouter.get("/search", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const q = typeof req.query.q === "string" ? req.query.q : (typeof req.query.query === "string" ? req.query.query : "");
    const fileId = typeof req.query.fileId === "string" && req.query.fileId.trim() ? req.query.fileId.trim() : undefined;
    const limit = Math.max(1, Math.min(10, Number(req.query.limit || 5) || 5));
    const result = await searchDocumentEvidence({ userId, query: q, fileId, limit, maxCharsPerSnippet: 400 });
    res.json(result);
  } catch (err) { next(err); }
});

const compareBodySchema = z.object({
  leftFileId: z.string().trim().min(1),
  rightFileId: z.string().trim().min(1),
  maxChanges: z.number().int().min(1).max(50).optional(),
}).strict().refine((v) => v.leftFileId !== v.rightFileId, { message: "leftFileId and rightFileId must be different" });

filesRouter.post("/compare", requireAuth, validateBody(compareBodySchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof compareBodySchema>;
    const out = await compareDocumentEvidence({ userId, leftFileId: body.leftFileId, rightFileId: body.rightFileId, maxChanges: body.maxChanges });
    if (!out.ok) throw new AppError({ code: out.code, message: out.message, status: out.status, retryable: false });
    res.json(out.result);
  } catch (err) { next(err); }
});

filesRouter.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const row = await getOwnedFile(req.user!.id, String(req.params.id));
    res.json({ file: toPublicFile(row) });
  } catch (err) { next(err); }
});

filesRouter.get("/:id/signed-url", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const row = await getOwnedFile(userId, String(req.params.id));
    const expiresAtMs = Date.now() + 5 * 60 * 1000;
    const token = signFileAccess(row.id, userId, expiresAtMs);
    const url = `/v1/files/${encodeURIComponent(row.id)}/content?token=${encodeURIComponent(token)}&uid=${encodeURIComponent(userId)}`;
    res.json({ url, expiresAt: new Date(expiresAtMs).toISOString() });
  } catch (err) { next(err); }
});

filesRouter.get("/:id/content", async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const token = typeof req.query.token === "string" ? req.query.token : undefined;
    const uid = typeof req.query.uid === "string" ? req.query.uid : undefined;
    let userId: string | null = null;
    // auth path
    try {
      const { getSessionToken } = await import("../middleware/auth.js");
      const { getSessionUserByToken } = await import("../db/bootstrap.js");
      const tok = getSessionToken(req as any);
      if (tok) {
        const user = await getSessionUserByToken(tok);
        if (user) userId = user.id;
      }
    } catch {}
    // signed URL path
    if (!userId && token && uid && verifyFileAccess(id, uid, token)) {
      userId = uid;
    }
    if (!userId) throw new AppError({ code: "unauthorized", message: "Authentication required", status: 401, retryable: false });
    const row = await getOwnedFile(userId, id);
    const buf = await readStoredFile(row.storageKey);
    const type = row.mimeType || "application/octet-stream", shown = type === "application/pdf" || type.startsWith("image/") || type.startsWith("text/") || type === "application/json";
    // Uploads come from outsiders (client links): text of any kind is shown as plain text and never runs as a page on this site.
    res.setHeader("Content-Type", type.startsWith("text/") ? "text/plain; charset=utf-8" : type);
    if (type !== "application/pdf") res.setHeader("Content-Security-Policy", "sandbox"); // the browser's PDF viewer does not open in a sandbox
    res.setHeader("Content-Length", String(buf.length));
    res.setHeader("Cache-Control", "private, max-age=0, no-store");
    res.setHeader("Content-Disposition", `${shown ? "inline" : "attachment"}; filename="${row.name.replace(/[^a-zA-Z0-9._-]/g, "_")}"`);
    res.status(200).send(buf);
  } catch (err) { next(err); }
});

filesRouter.get("/:id/fields", requireAuth, async (req, res, next) => {
  try {
    const row = await getOwnedFile(req.user!.id, String(req.params.id));
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    const fields = Array.isArray(meta.fields) ? meta.fields : [];
    res.json({ fileId: row.id, fields });
  } catch (err) { next(err); }
});

/** Store an upload for userId (type/size checks, then background text extraction). Shared with the tax client-upload link (TN-2). */
export async function storeUpload(userId: string, body: { name: string; mimeType?: string; contentBase64?: string; text?: string; source?: string; folder?: string; metadata?: Record<string, unknown> }) {
  const mimeType = normalizeMime(body.mimeType);
  assertAllowedMime(mimeType);
  const buf = decodeContent(body) ?? Buffer.from("");
  if (buf.length > MAX_FILE_BYTES) throw new AppError({ code: "file_too_large", message: `File exceeds max size (${MAX_FILE_BYTES} bytes)`, status: 413, retryable: false });
  await checkUpload(mimeType, buf);
  const id = newId("file");
  const name = body.name;
  const storageKey = fileStorageKey(userId, id, name);
  await ensureFilesDir();
  await writeStoredFile(storageKey, buf);
  const now = new Date();
  const metadata = { ...safeMetadata(body.metadata), folder: (body.folder || (safeMetadata(body.metadata).folder as string) || "Unsorted").trim() || "Unsorted" };
  const [row] = await getDb().insert(files).values({
    id,
    userId,
    name,
    mimeType,
    sizeBytes: buf.length,
    storageKey,
    source: body.source?.trim() || "upload",
    status: "ready",
    metadata,
    createdAt: now,
    updatedAt: now,
  }).returning();
  try {
    await detectAndEnqueueDocumentProcessing({ userId, fileId: row.id, buffer: buf });
    const [fresh] = await getDb().select().from(files).where(and(eq(files.id, row.id), eq(files.userId, userId))).limit(1);
    return fresh ?? row;
  } catch {
    // Detection/enqueue failure must not break upload; original file remains downloadable.
    return row;
  }
}

filesRouter.post("/upload", requireAuth, validateBody(uploadSchema), async (req, res, next) => {
  try {
    res.status(201).json({ file: toPublicFile(await storeUpload(req.user!.id, req.body as z.infer<typeof uploadSchema>)) });
  } catch (err) { next(err); }
});

filesRouter.post("/import", requireAuth, validateBody(importSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof importSchema>;
    const mimeType = normalizeMime(body.mimeType || (body.url?.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream"));
    assertAllowedMime(mimeType);
    let buf = decodeContent(body);
    let source = body.source?.trim() || "import";
    const metadata: Record<string, unknown> = { ...safeMetadata(body.metadata), folder: (body.folder || (safeMetadata(body.metadata).folder as string) || "Imported").trim() || "Imported" };
    if (!buf && body.url) {
      const r = await guardedFetch(body.url, { signal: AbortSignal.timeout(10000) }); // http(s) + public hosts only, every redirect re-checked
      if (!r.ok) throw new AppError({ code: "import_failed", message: `Failed to fetch URL (${r.status})`, status: 502, retryable: r.status >= 500 });
      const arr = Buffer.from(await r.arrayBuffer());
      if (arr.length > MAX_FILE_BYTES) throw new AppError({ code: "file_too_large", message: `File exceeds max size (${MAX_FILE_BYTES} bytes)`, status: 413, retryable: false });
      buf = arr;
      source = "url_import";
      metadata.importedFromUrl = body.url;
    }
    if (buf) await checkUpload(mimeType, buf);
    if (!buf) throw new AppError({ code: "invalid_file", message: "No import content provided", status: 400, retryable: false });
    const id = newId("file");
    const storageKey = fileStorageKey(userId, id, body.name);
    await ensureFilesDir();
    await writeStoredFile(storageKey, buf);
    const now = new Date();
    const [row] = await getDb().insert(files).values({
      id, userId, name: body.name, mimeType, sizeBytes: buf.length, storageKey, source, status: "ready", metadata, createdAt: now, updatedAt: now,
    }).returning();
    try {
      await detectAndEnqueueDocumentProcessing({ userId, fileId: row.id, buffer: buf });
      const [fresh] = await getDb().select().from(files).where(and(eq(files.id, row.id), eq(files.userId, userId))).limit(1);
      res.status(201).json({ file: toPublicFile(fresh ?? row) });
    } catch {
      // Detection/enqueue failure must not break import; original file remains downloadable.
      res.status(201).json({ file: toPublicFile(row) });
    }
  } catch (err) { next(err); }
});

filesRouter.post("/:id/fill", requireAuth, validateBody(fillSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const src = await getOwnedFile(userId, String(req.params.id));
    const body = req.body as z.infer<typeof fillSchema>;
    const original = await readStoredFile(src.storageKey);
    const out = Buffer.from(original); // local-first copy; real PDF field rendering deferred
    const id = newId("file");
    const name = body.name?.trim() || `${src.name.replace(/\.pdf$/i, "")}-filled${src.name.toLowerCase().endsWith(".pdf") ? ".pdf" : ""}`;
    const storageKey = fileStorageKey(userId, id, name);
    await ensureFilesDir();
    await writeStoredFile(storageKey, out);
    const now = new Date();
    const srcMeta = (src.metadata ?? {}) as Record<string, unknown>;
    const srcFields = Array.isArray(srcMeta.fields) ? srcMeta.fields as Array<Record<string, unknown>> : [];
    const filledFields = srcFields.length
      ? srcFields.map((f) => {
          const k = String((f as any).name || "");
          const v = body.values[k];
          return v === undefined ? f : { ...f, value: String(v) };
        })
      : Object.entries(body.values).map(([k, v]) => ({ name: k, value: String(v), type: typeof v === "boolean" ? "checkbox" : "text" }));
    const detection = detectDocument({ name, mimeType: src.mimeType, buffer: out });
    // Additive semantic classification: recompute from copied bytes/text (no stale copy); fail closed.
    let businessClassification: any;
    try {
      businessClassification = await classifyForDetection({ detection, buffer: out, markdown: null });
    } catch {
      businessClassification = businessClassificationUnavailable("model_unavailable");
    }
    const metadata = {
      ...srcMeta,
      parentId: src.id,
      filledFrom: src.id,
      filledValues: body.values,
      fields: filledFields,
      folder: (body.folder || (srcMeta.folder as string) || "Filled copies").trim() || "Filled copies",
      documentType: detection.documentType,
      classification: detection.classification,
      detection: detectionSummary(detection),
      businessClassification,
      processing: { status: "not_processed", reason: "filled_copy_not_processed" },
    };
    const [row] = await getDb().insert(files).values({
      id, userId, name, mimeType: src.mimeType, sizeBytes: out.length, storageKey, source: "filled_copy", status: "ready", metadata, createdAt: now, updatedAt: now,
    }).returning();
    res.status(201).json({ file: toPublicFile(row), originalFileId: src.id });
  } catch (err) { next(err); }
});

filesRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const row = await getOwnedFile(userId, String(req.params.id));
    await getDb().delete(files).where(and(eq(files.id, row.id), eq(files.userId, userId)));
    await deleteStoredFile(row.storageKey);
    res.json({ ok: true, id: row.id });
  } catch (err) { next(err); }
});

const patchSchema = z.object({
  folder: z.string().trim().min(1).max(120).optional(),
  name: z.string().trim().min(1).max(500).optional(),
}).strict().refine((v) => v.folder !== undefined || v.name !== undefined, { message: "folder or name is required" });

filesRouter.patch("/:id", requireAuth, validateBody(patchSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const row = await getOwnedFile(userId, String(req.params.id));
    const body = req.body as z.infer<typeof patchSchema>;
    const meta = { ...((row.metadata ?? {}) as Record<string, unknown>) };
    if (body.folder !== undefined) meta.folder = body.folder.trim() || "Unsorted";
    const [updated] = await getDb().update(files).set({
      ...(body.name !== undefined ? { name: body.name.trim() } : {}),
      metadata: meta,
      updatedAt: new Date(),
    }).where(and(eq(files.id, row.id), eq(files.userId, userId))).returning();
    res.json({ file: toPublicFile(updated) });
  } catch (err) { next(err); }
});
