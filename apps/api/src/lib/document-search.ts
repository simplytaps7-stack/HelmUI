import { and, desc, eq } from "drizzle-orm";
import fs from "node:fs/promises";
import { getDb } from "../db/client.js";
import { fileDerivatives, files } from "../db/schema.js";
import { resolveStoragePath } from "./file-storage.js";

export type DocumentEvidenceHit = {
  fileId: string;
  filename: string;
  sourceRef: string;
  sourceHash: string;
  snippet: string;
  score: number;
  derivativeId: string;
  pageCount: number;
};

export async function searchDocumentEvidence(args: {
  userId: string;
  query: string;
  fileId?: string;
  limit?: number;
  maxCharsPerSnippet?: number;
}): Promise<{ evidence: DocumentEvidenceHit[]; found: boolean; query: string; note: string }> {
  const query = String(args.query || "").trim();
  const limit = Math.max(1, Math.min(10, args.limit ?? 5));
  const maxCharsPerSnippet = Math.max(80, Math.min(1200, args.maxCharsPerSnippet ?? 500));
  const terms = query.toLowerCase().split(/\s+/).map((t) => t.trim()).filter((t) => t.length >= 2).slice(0, 12);
  if (terms.length === 0) return { evidence: [], found: false, query, note: "Query too short after normalization." };

  const db = getDb();
  const where = args.fileId
    ? and(eq(fileDerivatives.userId, args.userId), eq(fileDerivatives.kind, "markdown"), eq(fileDerivatives.status, "succeeded"), eq(fileDerivatives.fileId, args.fileId))
    : and(eq(fileDerivatives.userId, args.userId), eq(fileDerivatives.kind, "markdown"), eq(fileDerivatives.status, "succeeded"));
  const ders = await db.select().from(fileDerivatives).where(where as any).orderBy(desc(fileDerivatives.updatedAt)).limit(20);
  const out: DocumentEvidenceHit[] = [];
  for (const d of ders) {
    if (out.length >= limit) break;
    if (!d.storageKey) continue;
    const [fileRow] = await db.select().from(files).where(and(eq(files.id, d.fileId), eq(files.userId, args.userId))).limit(1);
    if (!fileRow) continue;
    let md = "";
    try { md = (await fs.readFile(resolveStoragePath(d.storageKey))).toString("utf8"); } catch { continue; }
    const lower = md.toLowerCase();
    let score = 0; for (const t of terms) { if (lower.includes(t)) score++; }
    if (score === 0) continue;
    let bestIdx = -1;
    for (const t of terms) { const idx = lower.indexOf(t); if (idx >= 0 && (bestIdx < 0 || idx < bestIdx)) bestIdx = idx; }
    if (bestIdx < 0) bestIdx = 0;
    const before = md.slice(0, bestIdx);
    const refs = Array.from(before.matchAll(/<!--\s*source:\s*([^>]+?)\s*-->/g));
    const sourceRef = refs.length ? String((refs[refs.length - 1] as any)[1]).trim() : (((d.metadata as any)?.pages?.[0]?.sourceRef) || `file:${d.fileId}`);
    const start = Math.max(0, bestIdx - Math.floor(maxCharsPerSnippet / 3));
    const end = Math.min(md.length, start + maxCharsPerSnippet);
    const snippet = md.slice(start, end).replace(/\s+/g, " ").trim();
    out.push({ fileId: d.fileId, filename: fileRow.name, sourceRef, sourceHash: String((d.metadata as any)?.sourceHash || ""), snippet, score, derivativeId: d.id, pageCount: d.pageCount ?? 0 });
  }
  out.sort((a, b) => b.score - a.score || a.filename.localeCompare(b.filename));
  const evidence = out.slice(0, limit);
  return { evidence, found: evidence.length > 0, query, note: evidence.length ? "Evidence returned from stored document derivatives." : "No matching evidence found in processed documents." };
}
