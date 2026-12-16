import { and, eq } from "drizzle-orm";
import fs from "node:fs/promises";
import { getDb } from "../db/client.js";
import { fileDerivatives, files } from "../db/schema.js";
import { resolveStoragePath } from "./file-storage.js";

type DiffOp = { type: "same" | "add" | "del"; line: string };
export type DocumentCompareResult = {
  left: { fileId: string; filename: string; derivativeId: string; sourceHash: string; pageCount: number; charCount: number };
  right: { fileId: string; filename: string; derivativeId: string; sourceHash: string; pageCount: number; charCount: number };
  identical: boolean;
  summary: { leftLines: number; rightLines: number; sameLines: number; addedLines: number; removedLines: number; changed: boolean };
  changes: { type: "add" | "del"; line: string }[];
  note: string;
};

function normLines(s: string): string[] {
  return String(s || "").replace(/\r\n/g, "\n").split("\n").map((l) => l.trimEnd()).filter((l, i, a) => !(i === a.length - 1 && l === ""));
}
function lcsOps(a: string[], b: string[], maxCells = 1200000): DiffOp[] | null {
  const n = a.length, m = b.length;
  if ((n + 1) * (m + 1) > maxCells) return null;
  const w = m + 1;
  const dp = new Uint16Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const idx = i * w + j;
      dp[idx] = a[i] === b[j] ? (dp[(i + 1) * w + (j + 1)] + 1) : Math.max(dp[(i + 1) * w + j], dp[i * w + (j + 1)]);
    }
  }
  const out: DiffOp[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ type: "same", line: a[i] }); i++; j++; }
    else if (dp[(i + 1) * w + j] >= dp[i * w + (j + 1)]) out.push({ type: "del", line: a[i++] });
    else out.push({ type: "add", line: b[j++] });
  }
  while (i < n) out.push({ type: "del", line: a[i++] });
  while (j < m) out.push({ type: "add", line: b[j++] });
  return out;
}
function fallbackOps(a: string[], b: string[]): DiffOp[] {
  const counts = new Map<string, number>();
  for (const l of a) counts.set(l, (counts.get(l) || 0) + 1);
  const out: DiffOp[] = [];
  const seen = new Map<string, number>();
  for (const l of b) { const have = counts.get(l) || 0; const used = seen.get(l) || 0; if (used < have) { out.push({ type: "same", line: l }); seen.set(l, used + 1); } else out.push({ type: "add", line: l }); }
  const inBCount = new Map<string, number>();
  for (const l of b) inBCount.set(l, (inBCount.get(l) || 0) + 1);
  const seenDel = new Map<string, number>();
  for (const l of a) { const inB = inBCount.get(l) || 0; const used = seenDel.get(l) || 0; if (used < inB) seenDel.set(l, used + 1); else out.push({ type: "del", line: l }); }
  return out;
}

async function loadOwnedDerivative(userId: string, fileId: string) {
  const db = getDb();
  const [fileRow] = await db.select().from(files).where(and(eq(files.id, fileId), eq(files.userId, userId))).limit(1);
  if (!fileRow) return { error: "file_not_found" as const };
  const [der] = await db.select().from(fileDerivatives).where(and(eq(fileDerivatives.fileId, fileId), eq(fileDerivatives.userId, userId), eq(fileDerivatives.kind, "markdown"), eq(fileDerivatives.status, "succeeded"))).limit(1);
  if (!der || !der.storageKey) return { error: "derivative_not_found" as const, file: fileRow };
  let md = "";
  try { md = (await fs.readFile(resolveStoragePath(der.storageKey))).toString("utf8"); } catch { return { error: "derivative_missing" as const, file: fileRow, derivative: der }; }
  return { file: fileRow, derivative: der, markdown: md };
}

export async function compareDocumentEvidence(args: { userId: string; leftFileId: string; rightFileId: string; maxChanges?: number }): Promise<{ ok: true; result: DocumentCompareResult } | { ok: false; code: string; message: string; status: number }> {
  const left = await loadOwnedDerivative(args.userId, args.leftFileId);
  if ("error" in left && left.error) return { ok: false, code: left.error, message: left.error === "file_not_found" ? "Left file not found" : "Left processed markdown not found", status: 404 };
  const right = await loadOwnedDerivative(args.userId, args.rightFileId);
  if ("error" in right && right.error) return { ok: false, code: right.error, message: right.error === "file_not_found" ? "Right file not found" : "Right processed markdown not found", status: 404 };
  const a = normLines((left as any).markdown);
  const b = normLines((right as any).markdown);
  let ops = lcsOps(a, b);
  let note = "Deterministic line diff over processed markdown derivatives.";
  if (!ops) { ops = fallbackOps(a, b); note = "Deterministic fallback diff (large document); line-order detail limited."; }
  const added = ops.filter((o) => o.type === "add");
  const removed = ops.filter((o) => o.type === "del");
  const same = ops.filter((o) => o.type === "same");
  const maxChanges = Math.max(1, Math.min(50, args.maxChanges ?? 20));
  const changes = [...removed.slice(0, Math.ceil(maxChanges / 2)).map((o) => ({ type: "del" as const, line: o.line })), ...added.slice(0, Math.floor(maxChanges / 2)).map((o) => ({ type: "add" as const, line: o.line }))].slice(0, maxChanges);
  const L = (left as any); const R = (right as any);
  const result: DocumentCompareResult = {
    left: { fileId: L.file.id, filename: L.file.name, derivativeId: L.derivative.id, sourceHash: String((L.derivative.metadata as any)?.sourceHash || ""), pageCount: L.derivative.pageCount ?? 0, charCount: L.derivative.charCount ?? 0 },
    right: { fileId: R.file.id, filename: R.file.name, derivativeId: R.derivative.id, sourceHash: String((R.derivative.metadata as any)?.sourceHash || ""), pageCount: R.derivative.pageCount ?? 0, charCount: R.derivative.charCount ?? 0 },
    identical: a.length === b.length && a.every((l, i) => l === b[i]),
    summary: { leftLines: a.length, rightLines: b.length, sameLines: same.length, addedLines: added.length, removedLines: removed.length, changed: !(a.length === b.length && a.every((l, i) => l === b[i])) },
    changes,
    note,
  };
  return { ok: true, result };
}
