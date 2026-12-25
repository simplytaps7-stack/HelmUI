import { createHash } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { actionAudits, actions, activityEntries, notifications, taxNotices, tasks, tcRecords, users, workflowRuns } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { computeActionHash } from "./approval-policy.js";
import { executeApprovedAction } from "./executors.js";
import { newId } from "./ids.js";

// Tax operations workflows TC1-TC8 (Docs/tc-ai-agent-backend-implementation-plan.md): client onboarding, compliance calendar,
// tax audit (Section 44AB / Form 3CD), document requests, deadline scan, filing acknowledgement, fee invoice, staff workload.
// Same pattern as the real-estate ops engine: a few step tools working on one firm-shared case row in tc_records.
// Sending needs the run's approved approval step; portal numbers (UDIN, ARN, acknowledgement) are entered by a person.

type Rec = typeof tcRecords.$inferSelect;
export type Firm = { firmId: string; userId: string; userIds: string[]; actor: string };
const DAY = 86_400_000;
const bad = (code: string, message: string, status = 400) => new AppError({ code, message, status, retryable: false });

// Due dates and limits are settings: defaults follow the Income-tax Act / CGST rules as commonly applied; the CBDT and CBIC
// extend dates often, so the firm confirms them each year.
export const TC_DEFAULTS = {
  gstr1Day: 11, gstr3bDay: 20, gstr1QuarterlyDay: 13, gstr3bQuarterlyDay: 22, tdsDepositDay: 7, reminderDaysBefore: 7, deadlineScanDays: 14,
  auditTurnoverLakh: 100, auditTurnoverLowCashLakh: 1000, auditCashPct: 5, auditProfessionLakh: 50, feeGstPct: 18,
};
export type TcSettings = typeof TC_DEFAULTS;
export async function tcSettings(f: Firm): Promise<TcSettings> {
  const [s] = await getDb().select().from(tcRecords).where(and(eq(tcRecords.firmId, f.firmId), eq(tcRecords.kind, "settings"))).limit(1);
  return { ...TC_DEFAULTS, ...((s?.data as any)?.values ?? {}) };
}
export async function saveTcSettings(f: Firm, values: unknown) {
  const clean = z.object(Object.fromEntries(Object.keys(TC_DEFAULTS).map((k) => [k, z.number().min(0).max(100_000).optional()]))).strict().parse(values ?? {});
  const [s] = await getDb().select().from(tcRecords).where(and(eq(tcRecords.firmId, f.firmId), eq(tcRecords.kind, "settings"))).limit(1);
  const merged = { ...((s?.data as any)?.values ?? {}), ...clean };
  if (s) await getDb().update(tcRecords).set({ data: { values: merged }, updatedAt: new Date() }).where(eq(tcRecords.id, s.id));
  else await getDb().insert(tcRecords).values({ id: newId("tcr"), firmId: f.firmId, createdBy: f.userId, kind: "settings", title: "Tax workflow settings", data: { values: merged } });
  return tcSettings(f);
}

// ---------- facts from text: "PAN: AABCS1234K, turnover: 4.5 crore, cash receipts: 3%, email: a@b.com" ----------
export function rupees(v: string): number | null {
  const m = String(v).toLowerCase().replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(crores?|cr|lakhs?|lacs?|l\b|k\b|thousand)?/);
  if (!m) return null;
  const u = m[2] ?? "", n = Number(m[1]) * (/^cr/.test(u) ? 1e7 : /^(lakh|lac|l$)/.test(u) ? 1e5 : /^(k|th)/.test(u) ? 1e3 : 1);
  return Number.isFinite(n) ? Math.round(n) : null;
}
const KEY = (k: string) => k.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
export function facts(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const ms = [...text.matchAll(/(?<=^|[,;\n(]\s*)([a-zA-Z][a-zA-Z0-9 /_-]{0,30}?)\s*[:=](?!\/)\s*/g)];
  ms.forEach((m, i) => { const v = text.slice(m.index! + m[0].length, i + 1 < ms.length ? ms[i + 1].index! : text.length).replace(/[\s,;]+$/, "").trim(); if (v) out[KEY(m[1])] = v; });
  const email = text.match(/[^\s,;:]+@[^\s,;]+\.[a-z]{2,}/i)?.[0]; if (email && !out.email) out.email = email;
  const gstin = text.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/)?.[0]; if (gstin && !out.gstin) out.gstin = gstin;
  const pan = text.replace(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g, "").match(/\b[A-Z]{5}\d{4}[A-Z]\b/)?.[0] ?? gstin?.slice(2, 12); if (pan && !out.pan) out.pan = pan;
  return out;
}
const num = (d: Record<string, any>, ...keys: string[]) => { for (const k of keys) { const v = d[k]; if (v != null && v !== "") { const n = rupees(String(v)); if (n != null) return n; } } return null; };
export const inr = (n: number | null | undefined) => (n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const PAN_TYPE: Record<string, string> = { P: "Individual", C: "Company", H: "HUF", F: "Firm / LLP", A: "AOP", T: "Trust", B: "BOI", L: "Local authority", J: "Artificial juridical person", G: "Government" };

// ---------- records (firm-shared: every member sees the firm's cases) ----------
async function getRec(f: Firm, id: string) {
  const [r] = await getDb().select().from(tcRecords).where(and(eq(tcRecords.id, id), eq(tcRecords.firmId, f.firmId))).limit(1);
  if (!r) throw bad("case_not_found", "Case not found", 404);
  return r;
}
async function patchRec(r: Rec, patch: { data?: Record<string, any>; status?: string; dueAt?: Date | null; clientId?: string | null }) {
  const [u] = await getDb().update(tcRecords).set({ ...patch, data: { ...(r.data as any), ...(patch.data ?? {}) }, updatedAt: new Date() } as any).where(eq(tcRecords.id, r.id)).returning();
  return u;
}
async function log(f: Firm, r: Rec, title: string, detail: string) {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId: f.userId, title: title.slice(0, 300), detail: detail.slice(0, 2000), status: "info", taskId: null, actionId: null, metadata: { kind: "tc_ops", recordId: r.id, caseKind: r.kind, by: f.actor } } as any);
}
// Same item -> same task id, so reruns never create copies.
async function task(f: Firm, key: string, title: string, due: Date, recordId?: string) {
  const id = `task_tc_${createHash("sha256").update(`${f.firmId}:${key}`).digest("hex").slice(0, 24)}`;
  const now = new Date();
  const res = await getDb().insert(tasks).values({ id, userId: f.userId, title: title.slice(0, 500), prompt: title, kind: "tc_ops", status: "scheduled", plan: [], evidence: [], input: { recordId }, state: {}, suggestions: [], artifactIds: [], nextRunAt: due, createdAt: now, updatedAt: now } as any).onConflictDoNothing().returning({ id: tasks.id });
  return { id, created: res.length > 0, title };
}
const clientsOf = (f: Firm) => getDb().select().from(tcRecords).where(and(eq(tcRecords.firmId, f.firmId), eq(tcRecords.kind, "client"))).limit(2000);
const nameOf = (r: Rec) => r.title;

const KINDS = ["client", "audit", "compliance", "docrequest", "filing", "invoice"] as const;
const openSchema = z.object({ kind: z.enum(KINDS), text: z.string().max(8000).optional().default(""), clientId: z.string().optional() }).strict();
// Find or open the client (by PAN / GSTIN / name) and the case of this kind for it; record the facts the text gives.
export async function tcOpen(f: Firm, input: unknown) {
  const b = openSchema.parse(input);
  const text = b.text.replace(/^\s*(?:\/?workflow|run|execute)\s+tc\d\b(?:[^:\n]*?\bfor\b|[^:\n]*?:)?\s*/i, "").trim();
  const fx = facts(text), low = text.toLowerCase();
  const all = await clientsOf(f);
  let client = b.clientId ? all.find((c) => c.id === b.clientId) : undefined;
  client ??= all.find((c) => { const d = (c.data as any).fields ?? {}; return (fx.pan && d.pan === fx.pan) || (fx.gstin && d.gstin === fx.gstin); });
  client ??= all.filter((c) => c.title.length >= 3 && low.includes(c.title.toLowerCase())).sort((a, z2) => z2.title.length - a.title.length)[0];
  const name = (fx.client || fx.name || fx.client_name || text.split(/[,:;\n]/)[0] || "").trim().slice(0, 200);
  if (!client) {
    if (b.kind !== "client") throw bad("client_not_found", `No client matches. Run TC1 Client onboarding first (e.g. "client: ${name || "Spice Route Restaurants"}, PAN: …"), or name the client exactly.`, 404);
    if (name.length < 3) throw bad("client_name_required", 'Give the client name, e.g. "client: Spice Route Restaurants Pvt Ltd, PAN: AABCS1234K".');
    [client] = await getDb().insert(tcRecords).values({ id: newId("tcr"), firmId: f.firmId, createdBy: f.userId, kind: "client", title: name, data: { fields: {}, history: [] } }).returning();
    await log(f, client, `Client added · ${client.title}`, text.slice(0, 500));
  }
  let rec = client;
  if (b.kind !== "client") {
    const open = (await getDb().select().from(tcRecords).where(and(eq(tcRecords.firmId, f.firmId), eq(tcRecords.kind, b.kind), eq(tcRecords.clientId, client.id))).orderBy(desc(tcRecords.updatedAt)).limit(50)).filter((r) => !["closed", "cancelled", "filed"].includes(r.status));
    rec = open[0] ?? (await getDb().insert(tcRecords).values({ id: newId("tcr"), firmId: f.firmId, createdBy: f.userId, kind: b.kind, clientId: client.id, title: `${b.kind}: ${nameOf(client)}`, status: b.kind === "audit" ? "planning" : "open", data: { fields: {}, history: [], outbox: [] } }).returning())[0];
    if (!open[0]) await log(f, rec, `Case opened · ${rec.title}`, text.slice(0, 500));
  }
  const d = rec.data as any, keep = { ...fx }; if (rec.kind !== "client") { delete keep.client; delete keep.name; }
  rec = await patchRec(rec, { data: { fields: { ...(d.fields ?? {}), ...keep }, history: [...(d.history ?? []), ...(text ? [{ at: new Date().toISOString(), by: f.actor, text: text.slice(0, 1000) }] : [])].slice(-50) } });
  if (rec.id !== client.id && (fx.pan || fx.gstin || fx.email)) { const cd = client.data as any; await patchRec(client, { data: { fields: { ...(cd.fields ?? {}), ...Object.fromEntries(["pan", "gstin", "email"].filter((k) => fx[k]).map((k) => [k, fx[k]])) } } }); }
  return { recordId: rec.id, clientId: client.id, client: nameOf(client), kind: rec.kind, status: rec.status, fields: (rec.data as any).fields, newFacts: fx };
}
const fieldsOf = async (f: Firm, r: Rec) => { const c = r.clientId ? await getRec(f, r.clientId).catch(() => null) : null; return { ...((c?.data as any)?.fields ?? {}), ...((r.data as any).fields ?? {}) }; };

const reqSchema = z.object({ recordId: z.string().min(1), fields: z.array(z.string()).optional().default([]), docs: z.array(z.string()).optional().default([]), strict: z.boolean().optional(), label: z.string().max(200).optional() }).strict();
// Required fields / documents: missing items become tasks; strict stops the run with what to add.
export async function tcRequire(f: Firm, input: unknown) {
  const b = reqSchema.parse(input);
  const r = await getRec(f, b.recordId), fl = await fieldsOf(f, r);
  const docsGiven = String(fl.docs ?? fl.documents ?? "").toLowerCase();
  const has = (k: string) => k.split("|").some((x) => fl[x] != null && String(fl[x]).trim() !== "" && String(fl[x]).toLowerCase() !== "missing");
  const missing = [...b.fields.filter((k) => !has(k)).map((k) => k.split("|")[0]), ...b.docs.filter((k) => !has(k) && !docsGiven.includes(k.replace(/_/g, " "))).map((k) => `document: ${k.replace(/_/g, " ")}`)];
  if (b.strict && missing.length) throw bad("case_incomplete", `${b.label || "Missing on this case"}: ${missing.join(", ")}. Add it in chat (e.g. "${missing[0].replace("document: ", "")}: …") or on the approval card, then run the workflow again.`);
  const made = [];
  for (const m of missing) made.push(await task(f, `${r.id}:missing:${m}`, `${r.title}: get ${m.replace(/_/g, " ")}`, new Date(Date.now() + 2 * DAY), r.id));
  await patchRec(r, { data: { missing } });
  return { recordId: r.id, complete: missing.length === 0, missing, tasks: made.filter((t) => t.created).length };
}

// ---------- calculations ----------
type Ctx = { f: Firm; r?: Rec; s: TcSettings; fl: Record<string, any> };
const fyOf = (v: unknown, now = new Date()) => { const m = String(v ?? "").match(/(20\d{2})/); const y = m ? +m[1] : now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1; return y; };
const at = (y: number, mo: number, d: number) => new Date(Date.UTC(y, mo, d));
export function calendar(fl: Record<string, any>, s: TcSettings, fyStart: number) {
  const out: { due: string; item: string }[] = [], gst = String(fl.gst ?? (fl.gstin ? "monthly" : "")).toLowerCase(), tds = /^(y|yes|true|1)/i.test(String(fl.tds ?? ""));
  const audit = /^(y|yes|true|1)/i.test(String(fl.audit ?? "")), months = Array.from({ length: 12 }, (_, k) => [fyStart + Math.floor((3 + k) / 12), (3 + k) % 12] as const);
  const label = (y: number, m: number) => new Date(Date.UTC(y, m, 1)).toLocaleString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
  if (gst.startsWith("month")) months.forEach(([y, m]) => { out.push({ due: iso(at(y, m + 1, s.gstr1Day)), item: `GSTR-1 for ${label(y, m)}` }, { due: iso(at(y, m + 1, s.gstr3bDay)), item: `GSTR-3B for ${label(y, m)}` }); });
  if (gst.startsWith("quarter")) [[fyStart, 5], [fyStart, 8], [fyStart, 11], [fyStart + 1, 2]].forEach(([y, m], q) => { out.push({ due: iso(at(y, m + 1, s.gstr1QuarterlyDay)), item: `GSTR-1 (QRMP) Q${q + 1}` }, { due: iso(at(y, m + 1, s.gstr3bQuarterlyDay)), item: `GSTR-3B (QRMP) Q${q + 1} — 22nd or 24th by state` }); });
  if (gst) out.push({ due: iso(at(fyStart + 1, 11, 31)), item: `GSTR-9 annual return FY ${fyStart}-${String(fyStart + 1).slice(2)}` });
  if (tds) { months.forEach(([y, m]) => out.push({ due: iso(m === 2 ? at(y, 3, 30) : at(y, m + 1, s.tdsDepositDay)), item: `TDS deposit for ${label(y, m)}` })); [[fyStart, 6, 31], [fyStart, 9, 31], [fyStart + 1, 0, 31], [fyStart + 1, 4, 31]].forEach(([y, m, d], q) => out.push({ due: iso(at(y, m, d)), item: `TDS return (24Q/26Q) Q${q + 1}` })); }
  [[fyStart, 5, "15%"], [fyStart, 8, "45%"], [fyStart, 11, "75%"], [fyStart + 1, 2, "100%"]].forEach(([y, m, p]) => out.push({ due: iso(at(+y, +m, 15)), item: `Advance tax instalment (${p} cumulative)` }));
  if (audit) out.push({ due: iso(at(fyStart + 1, 8, 30)), item: "Tax audit report (Form 3CA/3CB + 3CD)" });
  out.push({ due: iso(at(fyStart + 1, audit ? 9 : 6, audit ? 31 : 31)), item: `Income-tax return AY ${fyStart + 1}-${String(fyStart + 2).slice(2)}${audit ? " (audit case)" : ""}` });
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
export function auditApplies(fl: Record<string, any>, s: TcSettings) {
  const turnover = num(fl, "turnover", "gross_receipts", "sales"), cash = num(fl, "cash_pct", "cash_receipts", "cash"), prof = /profession|doctor|lawyer|architect|consult/i.test(String(fl.business ?? fl.nature ?? ""));
  if (turnover == null) return { applies: null, reason: 'Turnover not given — add "turnover: 4.5 crore".', turnover: null };
  const limit = prof ? s.auditProfessionLakh * 1e5 : cash != null && cash <= s.auditCashPct ? s.auditTurnoverLowCashLakh * 1e5 : s.auditTurnoverLakh * 1e5;
  const why = prof ? "profession: gross receipts limit" : cash != null && cash <= s.auditCashPct ? `cash receipts and payments ≤ ${s.auditCashPct}%: higher limit` : cash == null ? "cash share not given: basic limit used" : `cash share ${cash}% > ${s.auditCashPct}%: basic limit`;
  return { applies: turnover > limit, turnover: inr(turnover), limit: inr(limit), reason: `${inr(turnover)} ${turnover > limit ? ">" : "≤"} ${inr(limit)} (${why}) — Section 44AB.` };
}
export const CALC: Record<string, (c: Ctx) => Promise<Record<string, any>>> = {
  async client_check({ fl }) {
    const pan = String(fl.pan ?? "").toUpperCase(), gstin = String(fl.gstin ?? "").toUpperCase(), issues: string[] = [];
    if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) issues.push(pan ? `PAN ${pan} is not in the AAAAA9999A format` : "PAN missing");
    if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) issues.push(`GSTIN ${gstin} is not a valid format`);
    if (gstin && pan && gstin.slice(2, 12) !== pan) issues.push(`GSTIN ${gstin} does not contain PAN ${pan}`);
    return { ok: !issues.length, issues, entityType: PAN_TYPE[pan[3]] ?? "unknown", stateCode: gstin ? gstin.slice(0, 2) : null };
  },
  async compliance_calendar({ f, r, s, fl }) {
    const fy = fyOf(fl.fy), items = calendar(fl, s, fy), today = iso(new Date());
    let made = 0;
    for (const it of items.filter((x) => x.due >= today).slice(0, 60)) { const due = new Date(Date.parse(it.due) - s.reminderDaysBefore * DAY); if ((await task(f, `${r!.clientId}:${it.item}:${it.due}`, `${nameOf(r!).replace(/^\w+: /, "")}: ${it.item} due ${it.due}`, due < new Date() ? new Date() : due, r!.id)).created) made++; }
    const next = items.find((x) => x.due >= today);
    if (next) await patchRec(await getRec(f, r!.id), { dueAt: new Date(next.due) });
    return { fy: `${fy}-${String(fy + 1).slice(2)}`, items, upcoming: items.filter((x) => x.due >= today).length, remindersCreated: made, next: next ?? null, note: "Due dates follow the usual statutory calendar; confirm extensions notified by CBDT / CBIC." };
  },
  async audit_applicability({ s, fl }) { return auditApplies(fl, s); },
  async audit_checklist() {
    return { checklist: ["Books of account and trial balance", "Fixed asset register and depreciation (clause 18)", "Section 40A(3) cash payments > ₹10,000 (clause 21)", "Section 43B statutory dues paid (clause 26)", "TDS / TCS compliance (clause 34)", "Loans / deposits accepted or repaid in cash — 269SS / 269T (clause 31)", "GST turnover reconciliation (clause 44)", "Quantitative details of stock (clause 35)"], note: "Form 3CD clause references are pointers for the auditor; the auditor signs and generates the UDIN." };
  },
  async fee_invoice({ s, fl }) {
    const fee = num(fl, "fee", "fees", "amount"); if (fee == null) throw bad("case_incomplete", 'Fee missing: add "fee: 25000".');
    const firmState = String(fl.firm_state ?? "").slice(0, 2), clientState = String(fl.gstin ?? "").slice(0, 2), intra = !!firmState && firmState === clientState;
    const gst = Math.round(fee * s.feeGstPct / 100);
    return { fee: inr(fee), gst: inr(gst), split: intra ? `CGST ${inr(gst / 2)} + SGST ${inr(gst - Math.round(gst / 2))}` : `IGST ${inr(gst)}`, total: inr(fee + gst), sac: "998221" };
  },
  async deadline_scan({ f, s }) {
    const until = new Date(Date.now() + s.deadlineScanDays * DAY), today = iso(new Date()), lim = iso(until);
    const nts = (await getDb().select().from(taxNotices).where(eq(taxNotices.userId, f.firmId)).limit(2000)).filter((n) => !/submitted|closed|accepted|dropped/i.test(n.status) && n.deadline && n.deadline <= lim);
    const comp = (await getDb().select().from(tcRecords).where(and(eq(tcRecords.firmId, f.firmId), eq(tcRecords.kind, "compliance"))).limit(2000))
      .flatMap((r) => (((r.data as any).computed?.compliance_calendar?.items ?? []) as { due: string; item: string }[]).filter((x) => x.due >= today && x.due <= lim).map((x) => ({ ...x, client: r.title.replace(/^\w+: /, "") })));
    const items = [...nts.map((n) => ({ due: n.deadline, item: `Notice ${n.ref} reply (${n.dept} ${n.section})`, client: n.client, overdue: n.deadline < today })), ...comp.map((x) => ({ ...x, overdue: false }))].sort((a, b) => a.due.localeCompare(b.due));
    if (items.length) await getDb().insert(notifications).values({ id: newId("ntf"), userId: f.userId, title: `${items.length} tax deadline(s) in the next ${s.deadlineScanDays} days`, body: items.slice(0, 10).map((x) => `${x.due} · ${x.client}: ${x.item}${x.overdue ? " (overdue)" : ""}`).join("\n"), read: false, taskId: null, actionId: null, metadata: { kind: "tc_ops" } } as any);
    return { days: s.deadlineScanDays, count: items.length, overdue: items.filter((x) => x.overdue).length, items: items.slice(0, 50) };
  },
  async workload({ f }) {
    const nts = (await getDb().select({ ca: taxNotices.assignedCA, status: taxNotices.status }).from(taxNotices).where(eq(taxNotices.userId, f.firmId)).limit(5000)).filter((n) => !/submitted|closed|accepted|dropped/i.test(n.status));
    const aud = (await getDb().select().from(tcRecords).where(and(eq(tcRecords.firmId, f.firmId), eq(tcRecords.kind, "audit"))).limit(2000)).filter((r) => r.status !== "filed");
    const by: Record<string, { notices: number; audits: number }> = {};
    for (const n of nts) (by[n.ca || "Unassigned"] ??= { notices: 0, audits: 0 }).notices++;
    for (const a of aud) (by[String((a.data as any).fields?.assignee ?? "Unassigned")] ??= { notices: 0, audits: 0 }).audits++;
    const rows = Object.entries(by).map(([who, v]) => ({ who, ...v, total: v.notices + v.audits })).sort((a, b) => b.total - a.total);
    return { staff: rows, busiest: rows[0]?.who ?? null, suggestion: rows.length > 1 && rows[0].total - rows[rows.length - 1].total > 2 ? `Move work from ${rows[0].who} to ${rows[rows.length - 1].who}.` : "Workload is balanced." };
  },
};
const SCANS = new Set(["deadline_scan", "workload"]);
export async function tcCompute(f: Firm, input: unknown) {
  const b = z.object({ calc: z.string().min(1), recordId: z.string().optional() }).strict().parse(input);
  const fn = CALC[b.calc]; if (!fn) throw bad("unknown_calc", `Unknown calculation ${b.calc}`);
  const r = b.recordId ? await getRec(f, b.recordId) : undefined;
  if (!r && !SCANS.has(b.calc)) throw bad("case_required", "This step needs the case from the first step.");
  const res = await fn({ f, r, s: await tcSettings(f), fl: r ? await fieldsOf(f, r) : {} });
  if (r) { const fresh = await getRec(f, r.id); await patchRec(fresh, { data: { computed: { ...((fresh.data as any).computed ?? {}), [b.calc]: res } } }); }
  return { ...(r ? { recordId: r.id } : {}), ...res };
}

// ---------- drafting + sending ----------
const T: Record<string, { subject: string; body: string }> = {
  engagement_letter: { subject: "Engagement letter — {client}", body: "Dear {client},\n\nThank you for appointing us. We will handle: {services}.\nPlease send: PAN card, GST registration certificate (if any), last year's ITR and financial statements, and a contact for accounts.\nOur fee and terms are as agreed; the engagement starts when you confirm this letter.\n\nRegards,\n{firm}" },
  doc_request: { subject: "Documents needed — {client}", body: "Dear {client},\n\nTo complete the work we need:\n{missing_list}\n\nPlease upload or email them by {by_date}. Anything not applicable, just tell us.\n\nRegards,\n{firm}" },
  audit_engagement: { subject: "Tax audit FY {fy} — {client}", body: "Dear {client},\n\n{reason}\nWe will carry out the tax audit (Form 3CA/3CB + 3CD). Please keep these ready:\n{checklist_list}\n\nThe report is due by 30 September (subject to any extension notified by CBDT).\n\nRegards,\n{firm}" },
  invoice: { subject: "Invoice — professional fees — {client}", body: "Dear {client},\n\nProfessional fees: {fee}\nGST @ {gst_pct}%: {gst} ({split})\nTotal: {total}\nSAC 998221.\n\nRegards,\n{firm}" },
  filing_confirmation: { subject: "{return_type} filed — {client}", body: "Dear {client},\n\nYour {return_type} has been filed. Acknowledgement / reference: {ack_number}.\nPlease keep this for your records.\n\nRegards,\n{firm}" },
};
const fill = (s: string, v: Record<string, any>) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] == null || v[k] === "" ? "—" : String(v[k])));
type Out = { id: string; to: string; subject: string; body: string; status?: string; actionId?: string; result?: string; sentAt?: string };
const outId = (to: string, subject: string, body: string) => createHash("sha256").update(`${to}\n${subject}\n${body}`).digest("hex").slice(0, 16);
export async function tcDraft(f: Firm, input: unknown) {
  const b = z.object({ recordId: z.string().min(1), template: z.string().min(1), to: z.enum(["client", "me"]) }).strict().parse(input);
  const tpl = T[b.template]; if (!tpl) throw bad("unknown_template", `Unknown template ${b.template}`);
  const r = await getRec(f, b.recordId), fl = await fieldsOf(f, r), d = r.data as any, comp = d.computed ?? {};
  let to = b.to === "me" ? (await getDb().select({ email: users.email }).from(users).where(eq(users.id, f.userId)).limit(1))[0]?.email : fl.client_email || fl.email;
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to))) throw bad("no_recipient", 'No client email on this case. Add "email: name@example.com" in chat and run the workflow again.');
  to = String(to).trim();
  const v = { client: r.title.replace(/^\w+: /, ""), firm: f.actor.replace(/ · via Helm agent$/, ""), services: fl.services || "income-tax and GST compliance", fy: comp.compliance_calendar?.fy ?? `${fyOf(fl.fy)}-${String(fyOf(fl.fy) + 1).slice(2)}`,
    missing_list: (d.missing ?? []).map((m: string) => `• ${m.replace(/^document: /, "")}`).join("\n") || "• (nothing pending)", by_date: iso(new Date(Date.now() + 7 * DAY)),
    checklist_list: (comp.audit_checklist?.checklist ?? []).map((x: string) => `• ${x}`).join("\n"), reason: comp.audit_applicability?.reason ?? "", gst_pct: (await tcSettings(f)).feeGstPct,
    ...(comp.fee_invoice ?? {}), return_type: fl.return_type || "return", ...fl };
  const subject = fill(tpl.subject, v).slice(0, 300), body = fill(tpl.body, v);
  const outbox: Out[] = [...(d.outbox ?? [])], id = outId(to, subject, body);
  if (!outbox.some((o) => o.id === id)) outbox.push({ id, to, subject, body });
  await patchRec(r, { data: { outbox: outbox.slice(-200) } });
  return { recordId: r.id, to, subject, body, queued: outbox.filter((o) => !o.status).length };
}
// The send step names the approval step of its own run; that action must be an approved workflow approval of this firm.
async function approvedStep(f: Firm, actionId: unknown) {
  const [a] = actionId ? await getDb().select().from(actions).where(and(eq(actions.id, String(actionId)), inArray(actions.userId, f.userIds))).limit(1) : [];
  return !!a && a.kind === "workflow.approval" && a.status === "succeeded";
}
export async function tcSend(f: Firm, input: unknown, key: string | null) {
  const b = z.object({ recordId: z.string().min(1), approvalActionId: z.string().optional() }).strict().parse(input);
  if (!(await approvedStep(f, b.approvalActionId))) throw bad("approval_required", "Nothing was sent: this step only runs after the approval step of the same workflow run.", 403);
  const r = await getRec(f, b.recordId), outbox: Out[] = [...((r.data as any).outbox ?? [])], results = [];
  for (const o of outbox) {
    if (o.status && !["blocked", "not_configured"].includes(o.status)) continue; // sent, failed or unknown never repeat
    const res = await sendEmail(f, o.to, o.subject, o.body, `${key ?? b.approvalActionId}:${o.id}`);
    Object.assign(o, { status: res.status, actionId: res.actionId, result: res.result ?? undefined, sentAt: new Date().toISOString() });
    results.push({ to: o.to, subject: o.subject, status: o.status, result: o.result });
  }
  await patchRec(r, { data: { outbox } });
  await log(f, r, `Messages processed · ${r.title}`, results.map((x) => `${x.to}: ${x.status}`).join("; ") || "nothing queued");
  return { recordId: r.id, processed: results.length, sent: results.filter((x) => x.status === "sent").length, results, note: "Sent = accepted by the mail provider; delivery is not confirmed." };
}
async function sendEmail(f: Firm, to: string, subject: string, body: string, key: string) {
  const kind = "email.send", data = { to: [to], cc: [], bcc: [], subject, body, source: "tc_ops.send" };
  const actionId = `action_tc_${createHash("sha256").update(`${f.userId}:${key}`).digest("hex").slice(0, 24)}`;
  const [prior] = await getDb().select().from(actions).where(and(eq(actions.id, actionId), eq(actions.userId, f.userId))).limit(1);
  if (prior && prior.status !== "executing") return { status: prior.status === "succeeded" ? "sent" : prior.status, actionId, result: prior.result };
  const now = new Date();
  if (!prior) {
    await getDb().insert(actions).values({ id: actionId, userId: f.userId, title: `Email: ${subject}`.slice(0, 300), kind, data, status: "executing", hash: computeActionHash(f.userId, kind, data as any), account: null, result: null, error: null, expiresAt: new Date(now.getTime() + DAY), decidedAt: now, createdAt: now, updatedAt: now } as any).onConflictDoNothing();
    await getDb().insert(actionAudits).values({ id: newId("aa"), actionId, userId: f.userId, event: "approved_in_workflow", idempotencyKey: `${key}:approved`, requestHash: null, detail: { source: "tc_ops" } } as any).onConflictDoNothing();
  }
  let out;
  try { out = await executeApprovedAction({ id: actionId, kind, data, title: `Email: ${subject}` } as any, f.userId, { idempotencyKey: `action:${actionId}:execute` }); }
  catch (e: any) { out = { status: "outcome_unknown" as const, result: e?.message || "Email send outcome unknown" }; }
  await getDb().update(actions).set({ status: out.status, result: out.result, error: out.status === "failed" ? out.result : null, updatedAt: new Date() } as any).where(and(eq(actions.id, actionId), eq(actions.status, "executing")));
  return { status: out.status === "succeeded" ? "sent" : out.status === "outcome_unknown" && /not configured/i.test(out.result || "") ? "not_configured" : out.status, actionId, result: out.result };
}

const AUDIT_STAGES = ["planning", "fieldwork", "review", "signed", "filed"] as const;
export async function tcSet(f: Firm, input: unknown) {
  const b = z.object({ recordId: z.string().min(1), status: z.string().max(40).optional(), dueInDays: z.number().min(0).max(3650).optional(), assignee: z.string().max(120).optional(), note: z.string().max(500).optional() }).strict().parse(input);
  const r = await getRec(f, b.recordId);
  if (r.kind === "audit" && b.status && !AUDIT_STAGES.includes(b.status as any)) throw bad("validation_error", `Audit stage must be one of ${AUDIT_STAGES.join(", ")}`);
  if (r.kind === "audit" && b.status && AUDIT_STAGES.indexOf(b.status as any) >= 3 && !(await fieldsOf(f, r)).udin) throw bad("udin_required", "An audit is signed only with its UDIN: enter it on the [you] step first.", 409);
  const u = await patchRec(r, { ...(b.status ? { status: b.status } : {}), ...(b.dueInDays != null ? { dueAt: new Date(Date.now() + b.dueInDays * DAY) } : {}), ...(b.assignee ? { data: { fields: { ...((r.data as any).fields ?? {}), assignee: b.assignee } } } : {}) });
  await log(f, u, `Case updated · ${u.title}`, [b.status && `status ${b.status}`, b.assignee && `assigned to ${b.assignee}`, b.note].filter(Boolean).join(", "));
  return { recordId: u.id, status: u.status, dueAt: u.dueAt?.toISOString() ?? null };
}
export async function tcTask(f: Firm, input: unknown) {
  const b = z.object({ recordId: z.string().min(1), title: z.string().min(1).max(300), dueInDays: z.number().min(0).max(3650).optional().default(1) }).strict().parse(input);
  const r = await getRec(f, b.recordId);
  return { recordId: r.id, task: await task(f, `${r.id}:${b.title}`, `${r.title.replace(/^\w+: /, "")}: ${b.title}`, new Date(Date.now() + b.dueInDays * DAY), r.id) };
}

// ---------- [you] portal step: a person enters the official number (UDIN, ARN, acknowledgement), which approves the step ----------
export async function tcPortalSubmit(f: Firm, actionId: string, value: string) {
  const v = z.string().trim().min(1).max(120).parse(value);
  const [a] = await getDb().select().from(actions).where(and(eq(actions.id, actionId), inArray(actions.userId, f.userIds))).limit(1);
  const d = (a?.data ?? {}) as any, field = d.stepInputs?.portalField;
  if (!a || a.kind !== "workflow.approval" || !field) throw bad("not_a_portal_step", "This approval is not a portal step.", 404);
  if (a.status !== "awaiting_review") throw bad("already_decided", `This step is already ${a.status}.`, 409);
  if (field === "udin" && !/^\d{8}[A-Z0-9]{10}$/i.test(v)) throw bad("validation_error", "A UDIN has 18 characters: 8 digits then 10 letters/digits.");
  const [run] = await getDb().select().from(workflowRuns).where(and(eq(workflowRuns.id, String(d.workflowRunId)), eq(workflowRuns.userId, a.userId))).limit(1);
  const recordId = ((run?.stepStates ?? []) as any[]).find((s) => s.id === "open")?.output?.output?.recordId;
  if (!recordId) throw bad("case_not_found", "Could not find the case for this workflow run.", 404);
  const r = await getRec(f, recordId);
  await patchRec(r, { data: { fields: { ...((r.data as any).fields ?? {}), [field]: v }, numbers: { ...((r.data as any).numbers ?? {}), [field]: { value: v, at: new Date().toISOString(), by: f.actor } } } });
  await log(f, r, `${d.stepInputs?.portalLabel ?? field} recorded · ${r.title}`, v);
  const now = new Date();
  const ok = await getDb().update(actions).set({ status: "succeeded", result: `Recorded ${d.stepInputs?.portalLabel ?? field}: ${v}. Workflow will continue.`, decidedAt: now, updatedAt: now, error: null } as any).where(and(eq(actions.id, a.id), eq(actions.status, "awaiting_review"))).returning();
  if (!ok.length) throw bad("already_decided", "This step was decided meanwhile.", 409);
  await getDb().insert(actionAudits).values({ id: newId("aa"), actionId: a.id, userId: f.userId, event: "approved", idempotencyKey: `portal:${a.id}`, requestHash: a.hash, detail: { portalField: field, value: v } } as any).onConflictDoNothing();
  const { resumeWorkflowRunAfterApproval } = await import("./workflow-runs.js");
  await resumeWorkflowRunAfterApproval({ userId: a.userId, runId: String(d.workflowRunId), stepId: String(d.workflowStepId), approved: true, actionId: a.id, reason: undefined });
  return { recordId: r.id, field, value: v };
}

const dto = (r: Rec) => { const d = r.data as any; return { id: r.id, kind: r.kind, title: r.title, status: r.status, clientId: r.clientId, dueAt: r.dueAt?.toISOString() ?? null, updatedAt: r.updatedAt.toISOString(), fields: d.fields ?? {}, missing: d.missing ?? [], numbers: Object.fromEntries(Object.entries(d.numbers ?? {}).map(([k, x]: any) => [k, x.value])), computed: d.computed ?? {}, queued: (d.outbox ?? []).filter((o: Out) => !o.status).length, sent: (d.outbox ?? []).filter((o: Out) => o.status === "sent").length }; };
export async function listTc(f: Firm, kind?: string) {
  const rows = await getDb().select().from(tcRecords).where(and(eq(tcRecords.firmId, f.firmId), kind ? eq(tcRecords.kind, kind) : sql`${tcRecords.kind} not in ('settings', 'digest')`)).orderBy(desc(tcRecords.updatedAt)).limit(200);
  return rows.map(dto);
}
export async function setAuditStage(f: Firm, id: string, stage: string) { const r = await getRec(f, id); if (r.kind !== "audit") throw bad("case_not_found", "Audit not found", 404); return tcSet(f, { recordId: id, status: stage }); }

// ---------- registry tools ----------
type Run = (f: Firm, input: unknown, key: string | null) => Promise<unknown>;
export const TC_TOOLS: { name: string; description: string; risk: "low" | "medium" | "high"; props: Record<string, unknown>; required?: string[]; run: Run }[] = [
  { name: "tc_open", description: "TC1-TC8: find or add the client (by PAN, GSTIN or name) and open its case (client, audit, compliance, docrequest, filing, invoice); records facts given as 'key: value'.", risk: "low", props: { kind: { type: "string", enum: [...KINDS] }, text: { type: "string" }, clientId: { type: "string" } }, required: ["kind"], run: (f, i) => tcOpen(f, i) },
  { name: "tc_require", description: "Check required fields/documents on a tax case; missing items become tasks (strict stops the run).", risk: "low", props: { recordId: { type: "string" }, fields: { type: "array", items: { type: "string" } }, docs: { type: "array", items: { type: "string" } }, strict: { type: "boolean" } }, required: ["recordId"], run: (f, i) => tcRequire(f, i) },
  { name: "tc_compute", description: `Run a tax calculation or scan: ${Object.keys(CALC).join(", ")}.`, risk: "low", props: { calc: { type: "string", enum: Object.keys(CALC) }, recordId: { type: "string" } }, required: ["calc"], run: (f, i) => tcCompute(f, i) },
  { name: "tc_draft", description: `Queue an email for the case from a template (${Object.keys(T).join(", ")}) to the client or me. Nothing is sent.`, risk: "low", props: { recordId: { type: "string" }, template: { type: "string", enum: Object.keys(T) }, to: { type: "string", enum: ["client", "me"] } }, required: ["recordId", "template", "to"], run: (f, i) => tcDraft(f, i) },
  { name: "tc_send", description: "Send the queued emails of a tax case. Only inside a workflow run, with the approved approval step's approvalActionId; never sends twice.", risk: "high", props: { recordId: { type: "string" }, approvalActionId: { type: "string" } }, required: ["recordId", "approvalActionId"], run: (f, i, k) => tcSend(f, i, k) },
  { name: "tc_set", description: `Update a tax case status (audit stages: ${AUDIT_STAGES.join(", ")}), assignee or due date.`, risk: "medium", props: { recordId: { type: "string" }, status: { type: "string" }, assignee: { type: "string" }, dueInDays: { type: "number" } }, required: ["recordId"], run: (f, i) => tcSet(f, i) },
  { name: "tc_task", description: "Create a reminder task on a tax case (no copies).", risk: "low", props: { recordId: { type: "string" }, title: { type: "string" }, dueInDays: { type: "number" } }, required: ["recordId", "title"], run: (f, i) => tcTask(f, i) },
];

// ---------- the playbooks ----------
const RID = "{{steps.open.output.output.recordId}}", P = "{{input.prompt}}";
const st = (id: string, title: string, tool: string, input: Record<string, unknown> = {}) => ({ id, kind: "api", title, inputs: { tool, input } });
const open = (kind: string) => st("open", "Open the client / case", "tc_open", { kind, text: P });
const req = (id: string, title: string, fields: string[], docs: string[] = [], strict = false) => st(id, title, "tc_require", { recordId: RID, fields, docs, ...(strict ? { strict: true } : {}) });
const calc = (id: string, title: string, c: string) => st(id, title, "tc_compute", { calc: c, recordId: RID });
const scan = (title: string, c: string) => st("open", title, "tc_compute", { calc: c });
const draft = (id: string, title: string, template: string) => st(id, title, "tc_draft", { recordId: RID, template, to: "client" });
const appr = (id: string, title: string) => ({ id, kind: "approval", title: `Approve: ${title}`, inputs: { reason: title } });
const send = (approvalId = "approve") => st("send", "Send the approved email", "tc_send", { recordId: RID, approvalActionId: `{{steps.${approvalId}.output.approvalActionId}}` });
const set = (id: string, title: string, status: string) => st(id, title, "tc_set", { recordId: RID, status });
const you = (id: string, title: string, field: string, label: string) => [{ id, kind: "approval", title: `[you] ${title}`, inputs: { reason: title, portalField: field, portalLabel: label } }, req(`${id}_ok`, `Check the ${label} is recorded`, [field], [], true)];
export const TC_PLAYBOOKS: { code: string; name: string; description: string; steps: unknown[] }[] = [
  { code: "TC1", name: "TC1 Client onboarding", description: "Add the client, check PAN / GSTIN, collect KYC documents, engagement letter after approval.", steps: [open("client"), calc("check", "Check PAN and GSTIN", "client_check"), req("kyc", "Collect KYC (missing -> tasks)", ["pan", "email"], ["pan_card", "gst_certificate", "last_itr"]), draft("draft", "Prepare the engagement letter", "engagement_letter"), appr("approve", "engagement letter to the client"), send()] },
  { code: "TC2", name: "TC2 Compliance calendar", description: "GST, TDS, advance tax, audit and ITR due dates for the year; a reminder task before each.", steps: [open("compliance"), calc("calendar", "Build the year's due dates and reminders", "compliance_calendar")] },
  { code: "TC3", name: "TC3 Tax audit (44AB / Form 3CD)", description: "Check applicability, 3CD checklist, engagement email after approval, UDIN from the auditor, mark signed.", steps: [open("audit"), req("turnover", "Check turnover is recorded", ["turnover"], [], true), calc("applies", "Check Section 44AB applicability", "audit_applicability"), calc("checklist", "Prepare the Form 3CD checklist", "audit_checklist"), draft("draft", "Audit engagement email", "audit_engagement"), appr("approve", "audit engagement email"), send(), ...you("udin", "Enter the UDIN generated for the signed report", "udin", "UDIN"), set("signed", "Mark the audit signed", "signed")] },
  { code: "TC4", name: "TC4 Document request", description: "List what is missing, email the client after approval, follow-up task.", steps: [open("docrequest"), req("docs", "Find missing documents (missing -> tasks)", [], ["bank_statements", "sales_register", "purchase_register"]), draft("draft", "Prepare the document request", "doc_request"), appr("approve", "document request to the client"), send(), st("follow", "Follow up in 5 days", "tc_task", { recordId: RID, title: "follow up the document request", dueInDays: 5 })] },
  { code: "TC5", name: "TC5 Deadline scan", description: "Notices and compliance items due soon across the firm; one notification.", steps: [scan("Scan notice and compliance deadlines", "deadline_scan")] },
  { code: "TC6", name: "TC6 Filing acknowledgement", description: "Record the return filed, enter the acknowledgement / ARN, confirm to the client after approval.", steps: [open("filing"), req("type", "Check the return type is recorded", ["return_type"], [], true), ...you("ack", "Enter the acknowledgement number / ARN from the portal", "ack_number", "acknowledgement number"), draft("draft", "Filing confirmation for the client", "filing_confirmation"), appr("approve", "filing confirmation"), send(), set("done", "Close the filing", "filed")] },
  { code: "TC7", name: "TC7 Fee invoice", description: "Fee plus GST (CGST+SGST or IGST), invoice email after approval.", steps: [open("invoice"), req("fee", "Check the fee is recorded", ["fee"], [], true), calc("calc", "Calculate GST on the fee", "fee_invoice"), draft("draft", "Prepare the invoice", "invoice"), appr("approve", "invoice to the client"), send()] },
  { code: "TC8", name: "TC8 Staff workload", description: "Open notices and audits per CA; rebalancing suggestion.", steps: [scan("Count open work per CA", "workload")] },
];
// Self-check: unique step ids; every [you] step is followed by its strict check; every send names an approval step that comes before it.
for (const pb of TC_PLAYBOOKS) {
  const s = pb.steps as any[], ids = s.map((x) => x.id); if (new Set(ids).size !== ids.length) throw new Error(`duplicate step id in ${pb.code}`);
  s.forEach((x, i) => {
    if (x.inputs?.portalField && s[i + 1]?.inputs?.input?.strict !== true) throw new Error(`${pb.code}: portal step without check`);
    const a = String(x.inputs?.input?.approvalActionId ?? "").match(/steps\.(\w+)\./)?.[1]; if (x.inputs?.tool === "tc_send" && !(a && ids.indexOf(a) > -1 && ids.indexOf(a) < i && s[ids.indexOf(a)].kind === "approval")) throw new Error(`${pb.code}: send without approval`);
  });
}
