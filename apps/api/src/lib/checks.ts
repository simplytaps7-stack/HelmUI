import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { files } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { readStoredFile } from "./file-storage.js";
import { createFindings } from "./findings.js";

// Core C1 check engine: tables in, exceptions out (one standard shape). Domain packs register more checks.
export type Row = Record<string, string>;
export type Table = { fileId: string; name: string; rows: Row[] };
export type Exception = { severity: "low" | "medium" | "high"; title: string; detail: string; evidence: { fileId: string; file: string; row: number; values: Row }[] };
export type CheckDef = { id: string; label: string; description: string; tables: 1 | 2; params: string; run: (t: Table[], p: Record<string, any>) => Exception[] };

const MAX_ROWS = 20_000;

/** Cells starting with = + - @ get a leading ' so a spreadsheet never runs them as formulas. The BOM makes Excel read every language. */
export function toCsv(cols: string[], rows: Record<string, unknown>[]) {
  const cell = (v: unknown) => { let t = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; return `"${t.replace(/"/g, '""')}"`; };
  return `\ufeff${[cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n")}\r\n`;
}
export function parseCsv(text: string): Row[] {
  const out: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && src[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((v) => v.trim())) out.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((v) => v.trim())) out.push(row);
  const [head, ...body] = out;
  if (!head) return [];
  const keys = head.map((h) => h.trim());
  return body.slice(0, MAX_ROWS).map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

export const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/[,\s₹$€£]|INR|Rs\.?/gi, "")); return Number.isFinite(n) ? n : NaN; };
export function parseDate(v: unknown): Date | null {
  const s = String(v ?? "").trim(); if (!s) return null;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // dd/mm/yyyy (Indian/European style)
  const d = m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
const col = (rows: Row[], name: unknown) => {
  const want = String(name || "").trim().toLowerCase(); if (!want) return "";
  const keys = Object.keys(rows[0] || {});
  return keys.find((k) => k.toLowerCase() === want) || keys.find((k) => k.toLowerCase().includes(want)) || "";
};
const need = (rows: Row[], name: unknown, what: string) => {
  const c = col(rows, name);
  if (!c) throw new AppError({ code: "validation_error", message: `Column for ${what} not found: "${name}". Columns: ${Object.keys(rows[0] || {}).join(", ")}`, status: 400, retryable: false });
  return c;
};
const ev = (t: Table, i: number) => ({ fileId: t.fileId, file: t.name, row: i + 2, values: t.rows[i] }); // +2: header line + 1-based
const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, " ");

const builtins: CheckDef[] = [
  { id: "duplicates", label: "Duplicate entries", description: "Rows that repeat the same values in the chosen columns (e.g. invoice number + vendor).", tables: 1, params: "{ columns: string[] }",
    run([t], p) {
      const cols = (Array.isArray(p.columns) && p.columns.length ? p.columns : [Object.keys(t.rows[0] || {})[0]]).map((c: string) => need(t.rows, c, "duplicates"));
      const groups = new Map<string, number[]>();
      t.rows.forEach((r, i) => { const k = cols.map((c: string) => norm(r[c] || "")).join("|"); if (k.replace(/\|/g, "")) groups.set(k, [...(groups.get(k) || []), i]); });
      return [...groups.values()].filter((g) => g.length > 1).map((g) => ({ severity: "high" as const, title: `Duplicate ${cols.join(" + ")}: ${cols.map((c: string) => t.rows[g[0]][c]).join(" / ")}`, detail: `${g.length} rows share the same ${cols.join(" + ")} (rows ${g.map((i) => i + 2).join(", ")}).`, evidence: g.map((i) => ev(t, i)) }));
    } },
  { id: "match", label: "Match two tables", description: "Match rows of table A to table B by a key; report missing on either side and amount differences.", tables: 2, params: "{ key: string, rightKey?: string, amount?: string, rightAmount?: string, tolerance?: number }",
    run([a, b], p) {
      const ka = need(a.rows, p.key, "key in first table"), kb = need(b.rows, p.rightKey || p.key, "key in second table");
      const aa = p.amount ? need(a.rows, p.amount, "amount in first table") : "", ab = p.amount ? need(b.rows, p.rightAmount || p.amount, "amount in second table") : "";
      const tol = Number.isFinite(Number(p.tolerance)) ? Number(p.tolerance) : 0.01;
      const idx = new Map<string, number>(); b.rows.forEach((r, i) => { const k = norm(r[kb] || ""); if (k && !idx.has(k)) idx.set(k, i); });
      const used = new Set<number>(); const out: Exception[] = [];
      a.rows.forEach((r, i) => {
        const k = norm(r[ka] || ""); if (!k) return;
        const j = idx.get(k);
        if (j === undefined) { out.push({ severity: "high", title: `In ${a.name} but not in ${b.name}: ${r[ka]}`, detail: `No row in ${b.name} has ${kb} = ${r[ka]}.`, evidence: [ev(a, i)] }); return; }
        used.add(j);
        if (aa) { const x = num(r[aa]), y = num(b.rows[j][ab]); if (Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) > tol) out.push({ severity: "medium", title: `Amount differs for ${r[ka]}: ${x} vs ${y}`, detail: `Difference ${Math.round((x - y) * 100) / 100} (${a.name} ${aa} vs ${b.name} ${ab}).`, evidence: [ev(a, i), ev(b, j)] }); }
      });
      b.rows.forEach((r, j) => { if (!used.has(j) && norm(r[kb] || "")) out.push({ severity: "medium", title: `In ${b.name} but not in ${a.name}: ${r[kb]}`, detail: `No row in ${a.name} has ${ka} = ${r[kb]}.`, evidence: [ev(b, j)] }); });
      return out;
    } },
  { id: "missing", label: "Missing values", description: "Rows where any required column is blank.", tables: 1, params: "{ columns: string[] }",
    run([t], p) {
      const cols = (Array.isArray(p.columns) ? p.columns : []).map((c: string) => need(t.rows, c, "required value"));
      if (!cols.length) throw new AppError({ code: "validation_error", message: "missing check needs columns", status: 400, retryable: false });
      return t.rows.flatMap((r, i) => { const blank = cols.filter((c: string) => !String(r[c] ?? "").trim()); return blank.length ? [{ severity: "low" as const, title: `Row ${i + 2}: blank ${blank.join(", ")}`, detail: `Required value missing in ${blank.join(", ")}.`, evidence: [ev(t, i)] }] : []; });
    } },
  { id: "outliers", label: "Unusual entries", description: "Amounts above a threshold, suspiciously round amounts, and weekend dates.", tables: 1, params: "{ amount: string, date?: string, threshold?: number, roundTo?: number }",
    run([t], p) {
      const ac = need(t.rows, p.amount, "amount"), dc = p.date ? need(t.rows, p.date, "date") : "";
      const threshold = Number(p.threshold) || Infinity, roundTo = Number(p.roundTo) || 1000;
      return t.rows.flatMap((r, i) => {
        const why: string[] = []; const a = num(r[ac]);
        if (Number.isFinite(a) && a >= threshold) why.push(`amount ${a} ≥ ${threshold}`);
        if (Number.isFinite(a) && a >= roundTo * 10 && a % roundTo === 0) why.push(`round amount ${a}`);
        const d = dc ? parseDate(r[dc]) : null; if (d && [0, 6].includes(d.getUTCDay())) why.push(`weekend date ${r[dc]}`);
        return why.length ? [{ severity: why.length > 1 ? "medium" as const : "low" as const, title: `Row ${i + 2}: ${why.join("; ")}`, detail: `Flagged because: ${why.join("; ")}.`, evidence: [ev(t, i)] }] : [];
      });
    } },
];

const registry = new Map(builtins.map((c) => [c.id, c]));
export function registerCheck(def: CheckDef) { registry.set(def.id, def); }
export function listChecks() { return [...registry.values()].map(({ run, ...m }) => m); }

export async function loadTables(userId: string, fileIds: string[]): Promise<Table[]> {
  const rows = await getDb().select().from(files).where(and(eq(files.userId, userId), inArray(files.id, fileIds)));
  return Promise.all(fileIds.map(async (id) => {
    const f = rows.find((r) => r.id === id);
    if (!f) throw new AppError({ code: "not_found", message: `File not found: ${id}`, status: 404, retryable: false });
    const text = (await readStoredFile(f.storageKey)).toString("utf8");
    let data: Row[];
    if (/json/.test(f.mimeType) || f.name.toLowerCase().endsWith(".json")) { const j = JSON.parse(text); data = (Array.isArray(j) ? j : []).slice(0, MAX_ROWS).map((o: any) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, String(v ?? "")]))); }
    else data = parseCsv(text);
    if (!data.length) throw new AppError({ code: "validation_error", message: `${f.name} has no table rows (CSV with a header row, or a JSON array)`, status: 400, retryable: false });
    return { fileId: f.id, name: f.name, rows: data };
  }));
}

export async function runCheck(userId: string, a: { check: string; fileIds: string[]; params?: Record<string, any>; record?: boolean; domain?: string; runId?: string | null }) {
  const def = registry.get(a.check);
  if (!def) throw new AppError({ code: "not_found", message: `Unknown check "${a.check}". Available: ${[...registry.keys()].join(", ")}`, status: 404, retryable: false });
  if (a.fileIds.length !== def.tables) throw new AppError({ code: "validation_error", message: `${def.id} needs ${def.tables} file(s)`, status: 400, retryable: false });
  const tables = await loadTables(userId, a.fileIds);
  const exceptions = def.run(tables, a.params || {});
  const saved = a.record ? await createFindings(userId, exceptions.slice(0, 200).map((e) => ({ domain: a.domain || "general", severity: e.severity, title: e.title, detail: e.detail, evidence: e.evidence as any, source: "check" as const, checkId: def.id, runId: a.runId ?? null }))) : [];
  const bySev = { high: 0, medium: 0, low: 0 } as Record<string, number>; exceptions.forEach((e) => bySev[e.severity]++);
  const summary = { check: def.id, label: def.label, files: tables.map((t) => ({ fileId: t.fileId, name: t.name, rows: t.rows.length })), exceptions: exceptions.length, bySeverity: bySev };
  const cards = [
    { type: "ui", card: { kind: "table", title: `${def.label}: ${exceptions.length} exception${exceptions.length === 1 ? "" : "s"}`, columns: ["Severity", "Exception", "Evidence"], rows: exceptions.slice(0, 30).map((e) => [e.severity, e.title, e.evidence.map((x) => `${x.file} row ${x.row}`).join("; ")]) } },
    ...(exceptions.length ? [{ type: "ui", card: { kind: "chart", title: "Exceptions by severity", chartType: "bar", labels: ["High", "Medium", "Low"], values: [bySev.high, bySev.medium, bySev.low] } }] : []),
  ];
  return { summary, exceptions: exceptions.slice(0, 200), truncated: exceptions.length > 200, findingIds: saved.map((r) => r.id), cards };
}
