import { and, eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import path from "node:path";
import { getDb } from "../db/client.js";
import { fileDerivatives, files } from "../db/schema.js";
import { newId } from "./ids.js";
import { enqueueJob } from "./jobs.js";
import { detectDocument, detectionSummary, type DocumentDetection } from "./document-detection.js";
import { ensureFilesDir, readStoredFile, writeStoredFile } from "./file-storage.js";
import { extractDigitalPdfToMarkdown, extractJsonToMarkdown, extractTextToMarkdown, extractPdfWithPaddleOcr, extractImageWithPaddleOcr, isUsableDigitalPageText, type ExtractionResult } from "./document-extract.js";
import { classifyBusinessDocumentText, businessClassificationUnavailable, type BusinessClassificationResult } from "./business-document-classifier.js";

export type DocumentProcessingStatus = "queued" | "running" | "succeeded" | "failed" | "unsupported";
export const DOCUMENT_PROCESSING_VERSION = 1;
export const DOCUMENT_PARSER_VERSION = "slice2-markdown-v1";

function sha256(buf: Buffer): string { return createHash("sha256").update(buf).digest("hex"); }

export function extractorVersionFor(d: DocumentDetection): string {
  if (d.documentType === "pdf" && d.classification === "digital_pdf") return "slice2-pdf-text-v1";
  if (d.documentType === "pdf" && d.classification === "scanned_pdf") return "slice3-paddleocr-vl-pdf-v1";
  if (d.documentType === "pdf" && d.classification === "mixed_pdf") return "slice3-paddleocr-vl-pdf-mixed-v1";
  if (d.documentType === "image") return "slice3-paddleocr-vl-image-v1";
  if (d.documentType === "json") return "slice2-json-markdown-v1";
  if (d.documentType === "markdown") return "slice2-markdown-normalize-v1";
  if (d.documentType === "text") return "slice2-text-normalize-v1";
  return "slice1-detection-v1";
}

export function isSupportedForMarkdownFoundation(d: DocumentDetection): boolean {
  return (d.documentType === "pdf" && (d.classification === "digital_pdf" || d.classification === "scanned_pdf" || d.classification === "mixed_pdf"))
    || d.documentType === "text" || d.documentType === "markdown" || d.documentType === "json"
    || d.documentType === "image";
}

export async function getFileProcessingState(userId: string, fileId: string) {
  const db = getDb();
  const [file] = await db.select().from(files).where(and(eq(files.id, fileId), eq(files.userId, userId))).limit(1);
  if (!file) return null;
  const [derivative] = await db.select().from(fileDerivatives)
    .where(and(eq(fileDerivatives.fileId, fileId), eq(fileDerivatives.userId, userId), eq(fileDerivatives.kind, "markdown")))
    .limit(1);
  return { file, derivative: derivative ?? null };
}

function mergeMetadata(existing: Record<string, unknown> | null | undefined, patch: Record<string, unknown>) {
  return { ...(existing ?? {}), ...patch };
}

function businessClassificationMeta(result: BusinessClassificationResult) {
  return {
    label: result.label,
    confidenceScore: result.confidenceScore,
    confidenceBand: result.confidenceBand,
    model: result.model,
    method: result.method,
    topMatches: result.topMatches,
    evidence: result.evidence,
    fallbackReason: result.fallbackReason ?? null,
    classifiedAt: new Date().toISOString(),
  };
}

async function classifyFromTextSafely(text: string | null | undefined, fallbackReason: string): Promise<BusinessClassificationResult> {
  const normalized = String(text || "").trim();
  if (!normalized) return businessClassificationUnavailable(fallbackReason);
  try {
    return await classifyBusinessDocumentText(normalized);
  } catch {
    return businessClassificationUnavailable("model_unavailable");
  }
}

export async function classifyForDetection(args: { detection: DocumentDetection; buffer: Buffer; markdown?: string | null }): Promise<BusinessClassificationResult> {
  const { detection, buffer, markdown } = args;
  if (typeof markdown === "string" && markdown.trim()) return classifyFromTextSafely(markdown, "text_unavailable");
  if (!isSupportedForMarkdownFoundation(detection)) {
    if (detection.documentType === "pdf" && detection.classification === "scanned_pdf") return businessClassificationUnavailable("text_unavailable_scanned_pdf");
    if (detection.documentType === "image") return businessClassificationUnavailable("text_unavailable_image");
    return businessClassificationUnavailable("unsupported_file_type");
  }
  try {
    if (detection.documentType === "pdf" && (detection.classification === "digital_pdf" || detection.classification === "mixed_pdf")) {
      const extraction = extractDigitalPdfToMarkdown("preview", buffer);
      if (String(extraction.markdown || "").trim()) return classifyFromTextSafely(extraction.markdown, "text_unavailable");
      if (detection.classification === "mixed_pdf") return businessClassificationUnavailable("ocr_pending_for_mixed_pdf");
      return businessClassificationUnavailable("text_extraction_failed");
    }
    if (detection.documentType === "pdf" && detection.classification === "scanned_pdf") return businessClassificationUnavailable("ocr_pending_for_scanned_pdf");
    if (detection.documentType === "image") return businessClassificationUnavailable("ocr_pending_for_image");
    if (detection.documentType === "json") {
      const extraction = extractJsonToMarkdown("preview", buffer);
      return classifyFromTextSafely(extraction.markdown, "text_unavailable");
    }
    if (detection.documentType === "text" || detection.documentType === "markdown") {
      const extraction = extractTextToMarkdown("preview", detection.documentType === "markdown" ? "document.md" : "document.txt", buffer);
      return classifyFromTextSafely(extraction.markdown, "text_unavailable");
    }
  } catch {
    return businessClassificationUnavailable("text_extraction_failed");
  }
  return businessClassificationUnavailable("text_unavailable");
}

export async function detectAndEnqueueDocumentProcessing(args: { userId: string; fileId: string; buffer?: Buffer; force?: boolean }) {
  const db = getDb();
  const [file] = await db.select().from(files).where(and(eq(files.id, args.fileId), eq(files.userId, args.userId))).limit(1);
  if (!file) throw new Error("file_not_found");

  const buf = args.buffer ?? await readStoredFile(file.storageKey);
  const detection = detectDocument({ name: file.name, mimeType: file.mimeType, buffer: buf });
  const supported = isSupportedForMarkdownFoundation(detection);
  const now = new Date();
  const extractorVersion = extractorVersionFor(detection);
  const sourceHash = sha256(buf);
  const idempotencyKey = `file:${file.id}:document.process:v${DOCUMENT_PROCESSING_VERSION}:${extractorVersion}:${sourceHash}`;

  const [existing] = await db.select().from(fileDerivatives)
    .where(and(eq(fileDerivatives.fileId, file.id), eq(fileDerivatives.userId, file.userId), eq(fileDerivatives.kind, "markdown"), eq(fileDerivatives.version, DOCUMENT_PROCESSING_VERSION)))
    .limit(1);

  if (existing && !args.force) {
    const existingMeta = (existing.metadata as any) ?? {};
    const sameSource = existingMeta.sourceHash === sourceHash;
    const sameParser = existing.extractorVersion === extractorVersion;
    const reusable = sameSource && sameParser && (existing.status === "succeeded" || existing.status === "queued" || existing.status === "running");
    if (reusable) {
      const meta = mergeMetadata((file.metadata as any) ?? {}, {
        documentType: detection.documentType,
        classification: detection.classification,
        detection: detectionSummary(detection),
        processing: {
          status: existing.status,
          kind: "markdown",
          version: existing.version,
          derivativeId: existing.id,
          extractorVersion,
          sourceHash,
          error: existing.error ?? null,
          updatedAt: now.toISOString(),
          duplicate: true,
        },
      });
      await db.update(files).set({ metadata: meta, updatedAt: now } as any).where(and(eq(files.id, file.id), eq(files.userId, file.userId)));
      return { fileId: file.id, enqueued: false, duplicate: true, status: existing.status as DocumentProcessingStatus, detection, derivativeId: existing.id, jobId: null, sourceHash };
    }
  }

  const derivativeId = existing?.id ?? newId("fdrv");
  const status: DocumentProcessingStatus = supported ? "queued" : "unsupported";
  const error = supported ? null : "unsupported_file_type";
  const businessClassification = businessClassificationMeta(await classifyForDetection({ detection, buffer: buf, markdown: null }));
  const derivativeRow = {
    id: derivativeId,
    fileId: file.id,
    userId: file.userId,
    kind: "markdown",
    version: DOCUMENT_PROCESSING_VERSION,
    status,
    storageKey: existing?.storageKey ?? null,
    mimeType: "text/markdown",
    charCount: 0,
    pageCount: 0,
    extractorVersion,
    error,
    metadata: { detection: detectionSummary(detection), slice: 2, supported, sourceHash, sourceName: file.name, sourceMimeType: file.mimeType, parserVersion: DOCUMENT_PARSER_VERSION, businessClassification, ...(supported ? {} : { reason: error }) },
    startedAt: null,
    finishedAt: supported ? null : now,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  if (existing) {
    await db.update(fileDerivatives).set({
      status,
      storageKey: supported ? existing.storageKey : existing.storageKey,
      mimeType: "text/markdown",
      charCount: supported ? 0 : (existing.charCount ?? 0),
      pageCount: supported ? 0 : (existing.pageCount ?? 0),
      extractorVersion,
      error,
      metadata: derivativeRow.metadata,
      startedAt: null,
      finishedAt: derivativeRow.finishedAt,
      updatedAt: now,
    } as any).where(and(eq(fileDerivatives.id, existing.id), eq(fileDerivatives.userId, file.userId)));
  } else {
    await db.insert(fileDerivatives).values(derivativeRow as any).onConflictDoNothing();
  }

  let jobId: string | null = null;
  if (supported) {
    const job = await enqueueJob({
      userId: file.userId,
      kind: "document.process",
      payload: { fileId: file.id, derivativeId, version: DOCUMENT_PROCESSING_VERSION, extractorVersion, sourceHash },
      idempotencyKey,
      maxAttempts: 3,
    });
    jobId = (job as any)?.id ?? null;
  }

  const meta = mergeMetadata((file.metadata as any) ?? {}, {
    documentType: detection.documentType,
    classification: detection.classification,
    detection: detectionSummary(detection),
    businessClassification,
    processing: {
      status,
      kind: "markdown",
      version: DOCUMENT_PROCESSING_VERSION,
      derivativeId,
      jobId,
      extractorVersion,
      sourceHash,
      error,
      reason: error,
      enqueuedAt: now.toISOString(),
      updatedAt: now.toISOString(),
      supported,
    },
  });
  await db.update(files).set({ metadata: meta, updatedAt: now } as any).where(and(eq(files.id, file.id), eq(files.userId, file.userId)));

  return { fileId: file.id, enqueued: supported, duplicate: false, status, detection, derivativeId, jobId, sourceHash, businessClassification };
}

export async function markDocumentProcessingRunning(args: { userId: string; fileId: string; derivativeId?: string; jobId?: string }) {
  const db = getDb();
  const now = new Date();
  const [file] = await db.select().from(files).where(and(eq(files.id, args.fileId), eq(files.userId, args.userId))).limit(1);
  if (!file) throw new Error("file_not_found");
  const derivativeWhere = args.derivativeId
    ? and(eq(fileDerivatives.id, args.derivativeId), eq(fileDerivatives.userId, args.userId))
    : and(eq(fileDerivatives.fileId, args.fileId), eq(fileDerivatives.userId, args.userId), eq(fileDerivatives.kind, "markdown"), eq(fileDerivatives.version, 1));
  const [derivative] = await db.update(fileDerivatives).set({ status: "running", error: null, startedAt: now, updatedAt: now } as any).where(derivativeWhere as any).returning();
  const meta = mergeMetadata((file.metadata as any) ?? {}, {
    processing: { ...(((file.metadata as any)?.processing) ?? {}), status: "running", jobId: args.jobId ?? (((file.metadata as any)?.processing)?.jobId ?? null), startedAt: now.toISOString(), updatedAt: now.toISOString(), error: null },
  });
  await db.update(files).set({ metadata: meta, updatedAt: now } as any).where(eq(files.id, file.id));
  return { file, derivative: derivative ?? null };
}

export async function markDocumentProcessingFailed(args: { userId: string; fileId: string; derivativeId?: string; jobId?: string; error: string; metadata?: Record<string, unknown>; fileMetadata?: Record<string, unknown> }) {
  const db = getDb();
  const now = new Date();
  const [file] = await db.select().from(files).where(and(eq(files.id, args.fileId), eq(files.userId, args.userId))).limit(1);
  if (!file) throw new Error("file_not_found");
  const derivativeWhere = args.derivativeId
    ? and(eq(fileDerivatives.id, args.derivativeId), eq(fileDerivatives.userId, args.userId))
    : and(eq(fileDerivatives.fileId, args.fileId), eq(fileDerivatives.userId, args.userId), eq(fileDerivatives.kind, "markdown"), eq(fileDerivatives.version, 1));
  const [existingDer] = await db.select().from(fileDerivatives).where(derivativeWhere as any).limit(1);
  const [derivative] = await db.update(fileDerivatives).set({ status: "failed", error: args.error, metadata: mergeMetadata((existingDer?.metadata as any) ?? {}, args.metadata ?? {}), finishedAt: now, updatedAt: now } as any).where(derivativeWhere as any).returning();
  const meta = mergeMetadata((file.metadata as any) ?? {}, {
    ...(args.fileMetadata ?? {}),
    processing: { ...(((file.metadata as any)?.processing) ?? {}), status: "failed", jobId: args.jobId ?? (((file.metadata as any)?.processing)?.jobId ?? null), error: args.error, finishedAt: now.toISOString(), updatedAt: now.toISOString() },
  });
  await db.update(files).set({ metadata: meta, updatedAt: now } as any).where(eq(files.id, file.id));
  return { file, derivative: derivative ?? null };
}

export async function markDocumentProcessingUnsupported(args: { userId: string; fileId: string; derivativeId?: string; jobId?: string; error: string; metadata?: Record<string, unknown>; fileMetadata?: Record<string, unknown> }) {
  const db = getDb();
  const now = new Date();
  const [file] = await db.select().from(files).where(and(eq(files.id, args.fileId), eq(files.userId, args.userId))).limit(1);
  if (!file) throw new Error("file_not_found");
  const derivativeWhere = args.derivativeId
    ? and(eq(fileDerivatives.id, args.derivativeId), eq(fileDerivatives.userId, args.userId))
    : and(eq(fileDerivatives.fileId, args.fileId), eq(fileDerivatives.userId, args.userId), eq(fileDerivatives.kind, "markdown"), eq(fileDerivatives.version, 1));
  const [existingDer] = await db.select().from(fileDerivatives).where(derivativeWhere as any).limit(1);
  const [derivative] = await db.update(fileDerivatives).set({ status: "unsupported", error: args.error, metadata: mergeMetadata((existingDer?.metadata as any) ?? {}, args.metadata ?? {}), finishedAt: now, updatedAt: now } as any).where(derivativeWhere as any).returning();
  const meta = mergeMetadata((file.metadata as any) ?? {}, {
    ...(args.fileMetadata ?? {}),
    processing: { ...(((file.metadata as any)?.processing) ?? {}), status: "unsupported", jobId: args.jobId ?? (((file.metadata as any)?.processing)?.jobId ?? null), error: args.error, reason: args.error, finishedAt: now.toISOString(), updatedAt: now.toISOString() },
  });
  await db.update(files).set({ metadata: meta, updatedAt: now } as any).where(eq(files.id, file.id));
  return { file, derivative: derivative ?? null };
}

export async function markDocumentProcessingSucceeded(args: { userId: string; fileId: string; derivativeId?: string; jobId?: string; metadata?: Record<string, unknown>; fileMetadata?: Record<string, unknown> }) {
  const db = getDb();
  const now = new Date();
  const [file] = await db.select().from(files).where(and(eq(files.id, args.fileId), eq(files.userId, args.userId))).limit(1);
  if (!file) throw new Error("file_not_found");
  const derivativeWhere = args.derivativeId
    ? and(eq(fileDerivatives.id, args.derivativeId), eq(fileDerivatives.userId, args.userId))
    : and(eq(fileDerivatives.fileId, args.fileId), eq(fileDerivatives.userId, args.userId), eq(fileDerivatives.kind, "markdown"), eq(fileDerivatives.version, 1));
  const [existingDer] = await db.select().from(fileDerivatives).where(derivativeWhere as any).limit(1);
  const [derivative] = await db.update(fileDerivatives).set({ status: "succeeded", error: null, metadata: mergeMetadata((existingDer?.metadata as any) ?? {}, args.metadata ?? {}), finishedAt: now, updatedAt: now } as any).where(derivativeWhere as any).returning();
  const meta = mergeMetadata((file.metadata as any) ?? {}, {
    ...(args.fileMetadata ?? {}),
    processing: { ...(((file.metadata as any)?.processing) ?? {}), status: "succeeded", jobId: args.jobId ?? (((file.metadata as any)?.processing)?.jobId ?? null), error: null, finishedAt: now.toISOString(), updatedAt: now.toISOString() },
  });
  await db.update(files).set({ metadata: meta, updatedAt: now } as any).where(eq(files.id, file.id));
  return { file, derivative: derivative ?? null };
}

function markdownStorageKey(userId: string, fileId: string, derivativeId: string): string {
  return path.join(userId, "derivatives", fileId, `${derivativeId}.md`);
}

async function readDerivativeMarkdown(storageKey: string | null | undefined): Promise<string | null> {
  if (!storageKey) return null;
  try { return (await readStoredFile(storageKey)).toString("utf8"); } catch { return null; }
}

async function buildExtraction(args: { userId: string; fileId: string; name: string; mimeType: string; sourceHash: string; detection: DocumentDetection; buffer: Buffer }): Promise<ExtractionResult> {
  const { userId, fileId, name, mimeType, sourceHash, detection, buffer } = args;
  if (detection.documentType === "pdf" && detection.classification === "digital_pdf") return extractDigitalPdfToMarkdown(fileId, buffer);
  if (detection.documentType === "pdf" && (detection.classification === "mixed_pdf" || detection.classification === "scanned_pdf")) {
    const digital = extractDigitalPdfToMarkdown(fileId, buffer);
    const digitalPagesWithText = digital.pages.filter(p => isUsableDigitalPageText(p.text)).length;
    if (detection.classification === "mixed_pdf" && digitalPagesWithText === digital.pages.length && digital.pages.length > 0) {
      return { ...digital, warnings: Array.from(new Set([...(digital.warnings || []), "mixed_pdf_digital_text_sufficient_skip_ocr"])) };
    }
    const needsOcr = detection.classification === "scanned_pdf"
      ? digital.pages.map(p => p.pageNumber).filter((_, i) => !isUsableDigitalPageText(digital.pages[i]?.text || ""))
      : digital.pages.filter(p => !isUsableDigitalPageText(p.text)).map(p => p.pageNumber);
    const pageRange = needsOcr.length > 0 && needsOcr.length < digital.pages.length ? { mode: "pages" as const, pages: needsOcr } : { mode: "all" as const };
    return await extractPdfWithPaddleOcr({ fileId, userId, sourceHash, filename: name, mimeType: mimeType || "application/pdf", sizeBytes: buffer.length, buffer, pageRange, digitalPages: digital.pages, totalPagesHint: digital.pages.length || undefined });
  }
  if (detection.documentType === "image") return await extractImageWithPaddleOcr({ fileId, userId, sourceHash, filename: name, mimeType: mimeType || "application/octet-stream", sizeBytes: buffer.length, buffer });
  if (detection.documentType === "json") return extractJsonToMarkdown(fileId, buffer);
  if (detection.documentType === "text" || detection.documentType === "markdown") return extractTextToMarkdown(fileId, name, buffer);
  const err: any = new Error("unsupported_file_type");
  err.code = err.message;
  throw err;
}

export async function processDocumentJob(args: { userId: string; fileId: string; derivativeId?: string; jobId?: string }) {
  try {
    const state = await getFileProcessingState(args.userId, args.fileId);
    const file = state?.file;
    const derivative = state?.derivative;
    if (!file) throw new Error("file_not_found");
    const buf = await readStoredFile(file.storageKey);
    const det = detectDocument({ name: file.name, mimeType: file.mimeType, buffer: buf });
    const sourceHash = sha256(buf);
    const extractorVersion = extractorVersionFor(det);
    const supported = isSupportedForMarkdownFoundation(det);
    const targetDerivativeId = args.derivativeId || derivative?.id;

    if (!supported) {
      const reason = "unsupported_file_type";
      const businessClassification = businessClassificationMeta(await classifyForDetection({ detection: det, buffer: buf, markdown: null }));
      await markDocumentProcessingUnsupported({ userId: args.userId, fileId: args.fileId, derivativeId: targetDerivativeId, jobId: args.jobId, error: reason, metadata: { detection: detectionSummary(det), slice: 2, sourceHash, extractorVersion, parserVersion: DOCUMENT_PARSER_VERSION, businessClassification }, fileMetadata: { documentType: det.documentType, classification: det.classification, detection: detectionSummary(det), businessClassification } });
      return { ok: true, status: "unsupported", fileId: file.id, reason, detection: detectionSummary(det), businessClassification };
    }

    if (derivative && derivative.status === "succeeded" && derivative.extractorVersion === extractorVersion) {
      const dmeta = (derivative.metadata as any) ?? {};
      if (dmeta.sourceHash === sourceHash && derivative.storageKey) {
        const existingMd = await readDerivativeMarkdown(derivative.storageKey);
        if (existingMd != null) {
          const businessClassification = dmeta.businessClassification ?? businessClassificationMeta(await classifyForDetection({ detection: det, buffer: buf, markdown: existingMd }));
          await markDocumentProcessingSucceeded({ userId: args.userId, fileId: args.fileId, derivativeId: derivative.id, jobId: args.jobId, metadata: { ...dmeta, detection: detectionSummary(det), slice: 2, sourceHash, parserVersion: DOCUMENT_PARSER_VERSION, duplicate: true, businessClassification }, fileMetadata: { documentType: det.documentType, classification: det.classification, detection: detectionSummary(det), businessClassification } });
          return { ok: true, status: "succeeded", fileId: file.id, derivativeId: derivative.id, duplicate: true, detection: detectionSummary(det), markdownGenerated: true, businessClassification };
        }
      }
    }

    await markDocumentProcessingRunning({ userId: args.userId, fileId: args.fileId, derivativeId: targetDerivativeId, jobId: args.jobId });
    const extraction = await buildExtraction({ userId: args.userId, fileId: file.id, name: file.name, mimeType: file.mimeType || det.normalizedMimeType || "application/octet-stream", sourceHash, detection: det, buffer: buf });
    const businessClassification = businessClassificationMeta(await classifyForDetection({ detection: det, buffer: buf, markdown: extraction.markdown }));
    const derivativeId = targetDerivativeId || newId("fdrv");
    const storageKey = markdownStorageKey(args.userId, file.id, derivativeId);
    await ensureFilesDir();
    await writeStoredFile(storageKey, Buffer.from(extraction.markdown, "utf8"));

    const db = getDb();
    const now = new Date();
    const [fileRow] = await db.select().from(files).where(and(eq(files.id, args.fileId), eq(files.userId, args.userId))).limit(1);
    if (!fileRow) throw new Error("file_not_found");
    const [existingDer] = await db.select().from(fileDerivatives).where(and(eq(fileDerivatives.id, derivativeId), eq(fileDerivatives.userId, args.userId))).limit(1);
    const metadata = mergeMetadata((existingDer?.metadata as any) ?? {}, {
      detection: detectionSummary(det),
      slice: 2,
      sourceHash,
      sourceName: file.name,
      sourceMimeType: file.mimeType,
      parserVersion: DOCUMENT_PARSER_VERSION,
      extractor: extraction.extractor,
      markdownGenerated: true,
      pageCount: extraction.pageCount,
      charCount: extraction.charCount,
      warnings: extraction.warnings,
      pages: extraction.pages.map(p => ({ pageNumber: p.pageNumber, sourceRef: p.sourceRef, charCount: p.charCount })),
      ocr: extraction.ocr ?? null,
      businessClassification,
    });
    await db.update(fileDerivatives).set({
      status: "succeeded",
      storageKey,
      mimeType: "text/markdown",
      charCount: extraction.charCount,
      pageCount: extraction.pageCount,
      extractorVersion,
      error: null,
      metadata,
      finishedAt: now,
      updatedAt: now,
    } as any).where(and(eq(fileDerivatives.id, derivativeId), eq(fileDerivatives.userId, args.userId)));

    const fileMeta = mergeMetadata((fileRow.metadata as any) ?? {}, {
      documentType: det.documentType,
      classification: det.classification,
      detection: detectionSummary(det),
      businessClassification,
      processing: {
        ...((((fileRow.metadata as any)?.processing) ?? {})),
        status: "succeeded",
        kind: "markdown",
        version: DOCUMENT_PROCESSING_VERSION,
        derivativeId,
        jobId: args.jobId ?? ((((fileRow.metadata as any)?.processing) ?? {}).jobId ?? null),
        extractorVersion,
        sourceHash,
        error: null,
        markdownGenerated: true,
        markdownStorageKey: storageKey,
        pageCount: extraction.pageCount,
        charCount: extraction.charCount,
        warnings: extraction.warnings,
        finishedAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    });
    await db.update(files).set({ metadata: fileMeta, updatedAt: now } as any).where(and(eq(files.id, fileRow.id), eq(files.userId, args.userId)));

    return { ok: true, status: "succeeded", fileId: file.id, derivativeId, detection: detectionSummary(det), markdownGenerated: true, pageCount: extraction.pageCount, charCount: extraction.charCount, warnings: extraction.warnings, sourceHash, businessClassification };
  } catch (e: any) {
    const msg = e?.code || e?.message || String(e);
    try {
      await markDocumentProcessingFailed({ userId: args.userId, fileId: args.fileId, derivativeId: args.derivativeId, jobId: args.jobId, error: msg, metadata: { slice: 2, parserVersion: DOCUMENT_PARSER_VERSION, ocrError: { code: e?.code || null, message: e?.message || String(e), retryable: !!e?.retryable } } });
    } catch {}
    throw e;
  }
}

export function businessClassificationFromMetadata(metadata: any): BusinessClassificationResult | null {
  const bc = metadata?.businessClassification;
  if (!bc || typeof bc !== "object") return null;
  if (typeof bc.label !== "string") return null;
  return bc as BusinessClassificationResult;
}
