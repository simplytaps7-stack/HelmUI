// Start-here guide: the 12 steps of the product (Docs/ca-tax/end_to_end.md §4) with example data for each.
// A finished example shows every step filled in; a practice case lets the person do the steps. Both run the real case steps.
// The guide never calls the AI, so it is instant and costs nothing; the case screens still use it.
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { fileDerivatives, files, notifications, taxDocRequests, taxNoticeEvents, taxNotices, tcRecords } from "../db/schema.js";
import { settleRecon } from "../lib/tax-case.js";
import { deleteStoredFile } from "../lib/file-storage.js";
import { tcOpen } from "../lib/tc-ops.js";
import { gstinCheck } from "../lib/tax-calc.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { storeUpload } from "./files.js";
import { acceptBrief, explainNotice, replyToClient } from "./tax-desk.js";
import { addEvent, approveReply, createDocRequest, createNotice, createSchema, draftVersion, editRequestDoc, firm, isSubmitted, needCA, openRequest, own, receiveUpload, recordFollowup, recordSubmission, refreshDraft, stepInvestigate, stepMatch, store, draftReady, validateStrategy, verifyLegal, type Ctx, type Row } from "./tax-notices.js";

const bad = (code: string, message: string, status = 409) => new AppError({ code, message, status, retryable: false });
const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const dmy = (iso: string) => iso.split("-").reverse().join("/");
type Kind = "finished" | "practice";
const gst = (pan: string) => { const g = `27${pan}1Z`; return g + gstinCheck(g); };
const WHO: Record<Kind, { ref: string; client: string; pan: string; din: string; received: number; due: number }> = {
  finished: { ref: "SAMPLE-FINISHED", client: "Sunrise Textiles Pvt. Ltd.", pan: "AAACS1234K", din: "ITBA/AST/S/142(1)/2026-27/1000000001", received: -30, due: -10 },
  practice: { ref: "SAMPLE-PRACTICE", client: "Green Leaf Foods Pvt. Ltd.", pan: "AAACG5678L", din: "ITBA/AST/S/142(1)/2026-27/1000000002", received: 0, due: 15 },
};
const PERIOD = "AY 2025-26";
const ISSUES = [
  { ask: "Explain the nature and source of cash deposits of Rs. 12,40,000 made in your bank account during the year, with copies of bank statements.", amount: "12,40,000", action: "The deposits are retail cash sales recorded in the cash book and banked every quarter.", docs: ["Bank statements", "Cash book"] },
  { ask: "Furnish copies of purchase invoices for expenditure claimed under the head \"Professional charges\".", amount: null, action: "The charges are accounting and legal fees paid by bank transfer.", docs: ["Invoices", "Payment proofs"] },
  { ask: "Reconcile the turnover shown in the return with the turnover reported in GST returns and Form 26AS.", amount: "84,60,000", action: "The difference is an advance taxed under GST when received and shown as sales when the goods were delivered.", docs: ["GSTR-3B", "ITR"] },
];
const letter = (k: Kind) => { const w = WHO[k]; return `SAMPLE NOTICE - FOR TRAINING ONLY\nINCOME TAX DEPARTMENT\nOffice of the Assessing Officer, Ward 12(3), Mumbai\n\nDIN: ${w.din}\nDate: ${dmy(day(w.received))}\n\nTo,\n${w.client}\nPAN: ${w.pan}\nGSTIN: ${gst(w.pan)}\n\nSubject: Notice under section 142(1) of the Income-tax Act, 1961 for Assessment Year 2025-26\n\nYou are requested to furnish the following on or before ${dmy(day(w.due))}:\n\n${ISSUES.map((i, n) => `${n + 1}. ${i.ask}`).join("\n")}\n\nAssessing Officer\nWard 12(3), Mumbai`; };
// Contents of the example client documents: right taxpayer and year, so the real checks verify them.
const BODY: Record<string, string> = {
  "Bank statements": "Date        Details                 Credit (Rs.)\n30/06/2024  Cash deposit            3,10,000\n30/09/2024  Cash deposit            3,10,000\n31/12/2024  Cash deposit            3,10,000\n31/03/2025  Cash deposit            3,10,000\nTotal cash deposited                12,40,000",
  "Cash book": "Quarter     Counter sales in cash   Deposited (Rs.)\nQ1          3,10,000                3,10,000\nQ2          3,10,000                3,10,000\nQ3          3,10,000                3,10,000\nQ4          3,10,000                3,10,000\nTotal                               12,40,000",
  Invoices: "No.   Date        Supplier                 Service              Amount (Rs.)\n118   10/07/2024  Mehta & Associates       Accounting fees      1,20,000\n204   15/01/2025  Rao Legal Services       Contract drafting    80,000",
  "Payment proofs": "Date        Paid to                  Bank reference       Amount (Rs.)\n12/07/2024  Mehta & Associates       NEFT SAMPLE0001      1,20,000\n17/01/2025  Rao Legal Services       NEFT SAMPLE0002      80,000",
  "GSTR-3B": "Outward taxable supplies for the year (Rs.)   84,60,000\nIncludes advance received on 28/03/2025       2,50,000",
  ITR: "Revenue from operations (Rs.)                 82,10,000\nAdvance from customers, shown as liability    2,50,000",
};
const doc = (k: Kind, name: string) => `${name}\n${WHO[k].client}\nPAN: ${WHO[k].pan}\nFinancial year 2024-25\n\n${BODY[name]}\n\nSAMPLE DOCUMENT - FOR TRAINING ONLY`;
const b64 = (t: string) => Buffer.from(t).toString("base64");

const find = async (c: Ctx, k: Kind) => (await getDb().select().from(taxNotices).where(and(eq(taxNotices.userId, c.firmId), eq(taxNotices.ref, WHO[k].ref))).limit(1)).find((r) => (r.data as any).sample);
const mark = async (c: Ctx, id: string, m: Record<string, unknown>, event?: string, set = {}) => { const r = await own(c, id), d = r.data as any; await store(c, r, { ...d, sample: { ...d.sample, ...m } }, set, event); };

/** The first step still to do (1-12), read from the case itself, so work done by hand on the case screens counts too. 13 = finished. */
function nextOf(row?: Row) {
  if (!row) return 1;
  const d = row.data as any, auto = (d.evidence ?? []).filter((e: any) => e.auto);
  const done = [true, !!d.brief?.acceptedBy, !!d.sample?.owner, auto.length > 0, auto.some((e: any) => e.fileId), !!d.findings?.length, !!d.strategy?.validatedBy, !!d.draft?.text, !!d.sample?.reviewed, !!d.approval, isSubmitted(row), row.status === "Closed"];
  return done.lastIndexOf(true) + 2;
}

/** Text extraction runs in the worker; evidence can only be checked once the example files were read. */
async function filesRead(noticeId: string) {
  for (let i = 0; i < 40; i++) {
    const rows = await getDb().select({ id: files.id, status: fileDerivatives.status }).from(files).leftJoin(fileDerivatives, and(eq(fileDerivatives.fileId, files.id), eq(fileDerivatives.kind, "markdown"))).where(sql`${files.metadata}->>'taxNoticeId' = ${noticeId}`);
    if (rows.length && rows.every((r) => r.status && !["queued", "processing", "running"].includes(r.status))) return;
    await new Promise((ok) => setTimeout(ok, 500));
  }
  throw bad("still_reading", "Helm is still reading the example documents — try this step again in a few seconds");
}

const STEPS: ((c: Ctx, k: Kind, id: string) => Promise<unknown>)[] = [
  async (c, k) => { // 1 notice received
    const w = WHO[k], text = letter(k);
    const f = await storeUpload(c.firmId, { name: `Notice ${w.ref}.txt`, mimeType: "text/plain", contentBase64: b64(text), folder: `Tax notices/${w.ref}`, metadata: { sample: true } });
    const field = (value: string) => { const lines = text.split("\n"), at = lines.findIndex((l) => l.includes(value)); return { value, page: 1, line: at + 1, text: lines[at] }; };
    const n = await createNotice(c, createSchema.parse({ ref: w.ref, client: w.client, dept: "Income Tax", section: "142(1)", period: PERIOD, deadline: day(w.due), din: w.din, title: "Sample notice: cash deposits, professional charges and turnover", received: day(w.received), priority: "Normal",
      issues: ISSUES.map((i, x) => ({ ask: i.ask, amount: i.amount, period: PERIOD, action: i.action, status: "Not started", ref: `Notice, point ${x + 1}`, expectedEvidence: i.docs })), evidence: [], reconcile: [],
      intake: { fileId: f.id, fileName: f.name, extractedAt: new Date().toISOString(), summary: "Sample Section 142(1) notice with three questions", flags: [], fields: { pan: field(w.pan), gstin: field(gst(w.pan)), din: field(w.din), noticeDate: field(dmy(day(w.received))) }, category: "Income Tax", template: "142(1)",
        checkpoint: { identity: true, authenticity: true, dates: true, by: c.actor, at: new Date().toISOString() } } }));
    await mark(c, n.id, { kind: k });
    return n.id;
  },
  async (c, _k, id) => { // 2 explained
    const n: any = await explainNotice(c, id, null); await acceptBrief(c, id, { simple: n.brief.simple, professional: n.brief.professional });
  },
  async (c, _k, id) => { // 3 owner and dates
    const r = await own(c, id), t = (part: number) => new Date(Date.parse(r.received) + (Date.parse(r.deadline) - Date.parse(r.received)) * part).toISOString().slice(0, 10);
    await mark(c, id, { owner: true }, `Case owner: ${c.actor}. Priority High. Internal dates: documents by ${t(0.35)}, draft by ${t(0.6)}, approval by ${t(0.8)}, reply due ${r.deadline}`, { priority: "High", assignedCA: c.actor });
  },
  async (c, _k, id) => stepMatch(c, await own(c, id)), // 4 list of documents needed for each question
  async (c, k, id) => { // 5 the client answers on the upload link
    const rq = await createDocRequest(c, await own(c, id), { docs: undefined, days: 14 });
    const { r } = await openRequest(rq.token), at = () => new Date().toISOString();
    await editRequestDoc(r.id, 0, (d) => ({ ...d, thread: [...(d.thread ?? []), { from: "client", text: "Do you need the whole year or only March 2025?", at: at() }] }));
    await addEvent(id, c.firmId, "Client", `Client asked about ${r.docs[0].doc}: Do you need the whole year or only March 2025?`);
    await replyToClient(c, await own(c, id), r.id, 0, { action: "reply", text: "The whole financial year 2024-25, please." });
    for (const [i, d] of r.docs.entries()) await receiveUpload(r, await own(c, id), { index: i, name: `${d.doc} FY 2024-25.txt`, mimeType: "text/plain", contentBase64: b64(doc(k, d.doc)) });
    await mark(c, id, { link: rq.path }); // example case only: a real link is shown once and never stored
  },
  async (c, _k, id) => { // 6 documents checked, figures compared
    await filesRead(id); await stepMatch(c, await own(c, id)); await stepInvestigate(c, await own(c, id));
    const r = await own(c, id), d = { ...(r.data as any) };
    d.reconcile = d.reconcile.map((x: any) => (x.issue === "Issue 03" ? settleRecon({ ...x, amountB: "82,10,000", explanation: "Advance of 28/03/2025: in the GST return when received, in the income-tax return as a liability. Delivered and billed in April 2025." }) : x.issue === "Issue 02" ? settleRecon({ ...x, amountA: "2,00,000", amountB: "2,00,000", explanation: "Two invoices, both paid by bank transfer." }) : x.result === "Matched" ? { ...x, explanation: "Every cash deposit agrees with the cash book." } : x));
    d.issues = d.issues.map((x: any) => ({ ...x, status: "Evidence verified" }));
    refreshDraft(d, r); await store(c, r, d, {}, "Figures compared: cash deposits match the cash book; the turnover difference of ₹2,50,000 is explained by an advance");
  },
  async (c, _k, id) => { // 7 law checked, position agreed
    for (const l of ((await own(c, id)).data as any).legal ?? []) if (l.status !== "Verified") await verifyLegal(c, await own(c, id), l.id, { url: l.url, note: "Example only: open the official text yourself on a real case" });
    await validateStrategy(c, await own(c, id));
  },
  async (c, _k, id) => { // 8 draft written and rule-checked
    const r = await own(c, id), d: any = { ...(r.data as any) }; if (d.approval || isSubmitted(r)) throw bad("approved_locked", "This reply is already approved");
    const v = await draftVersion(c, r, d, "", undefined, false);
    await store(c, r, d, { status: v.ok ? "Pending approval" : "Needs consultant input" }, `Draft v${v.v} prepared: ${v.checks.filter((x) => x.ok).length} of ${v.checks.length} section rules pass`);
  },
  async (c, _k, id) => { // 9 CA corrects the wording
    const r = await own(c, id), d: any = { ...(r.data as any) }; if (d.approval) throw bad("approved_locked", "This reply is already approved");
    const add = "The assessee has co-operated fully and will provide any further clarification the department requires.";
    if (!d.draft.text.includes(add)) d.draft = { ...d.draft, text: d.draft.text.replace("6. Conclusion\n", `6. Conclusion\n${add} `) };
    refreshDraft(d, r); d.sample = { ...d.sample, reviewed: true };
    await store(c, r, d, { status: draftReady(d.draft) ? "Pending approval" : "Needs consultant input" }, `${c.actor} reviewed the draft and corrected the conclusion; all rules checked again`);
  },
  async (c, _k, id) => { // 10 approval locks the exact text
    const r = await own(c, id); await approveReply(c, r, draftReady((r.data as any).draft) ? undefined : "Example case: open points accepted for training");
  },
  async (c, k, id) => recordSubmission(c, await own(c, id), { ackNumber: `SAMPLE-ACK-${k === "finished" ? "0001" : "0002"}`, submittedOn: k === "finished" ? day(-12) : day(0), portal: "Income-tax e-filing portal (example, nothing was filed)" }), // 11
  async (c, _k, id) => { // 12 department's answer and closure
    await recordFollowup(c, await own(c, id), { outcome: "Assessment completed", note: "Example: the department accepted the explanation, no additional tax." });
    await recordFollowup(c, await own(c, id), { outcome: "Closed", note: "Example: final order filed and shared with the client." });
  },
];
/** Finished example only: move what a step just wrote to the day it would have happened, so the timeline reads like a real case. */
const DAYS = [-30, -30, -29, -29, -25, -22, -20, -18, -15, -14, -12, -2];
async function backdate(id: string, since: Date, days: number) {
  const back = (t: string) => (Date.parse(t) >= since.getTime() ? new Date(Date.parse(t) + days * 864e5).toISOString() : t);
  await getDb().update(taxNoticeEvents).set({ createdAt: sql`${taxNoticeEvents.createdAt} + make_interval(days => ${days})` }).where(and(eq(taxNoticeEvents.noticeId, id), gte(taxNoticeEvents.createdAt, since)));
  const [r] = await getDb().select().from(taxNotices).where(eq(taxNotices.id, id)).limit(1);
  await getDb().update(taxNotices).set({ data: JSON.parse(JSON.stringify(r.data).replace(/"(20\d\d-\d\d-\d\dT[\d:.]+Z)"/g, (_m, t) => `"${back(t)}"`)), ...(days === DAYS[0] ? { createdAt: new Date(Date.now() + days * 864e5) } : {}) }).where(eq(taxNotices.id, id));
}

async function wipe(c: Ctx) {
  const ids = (await Promise.all((["finished", "practice"] as Kind[]).map((k) => find(c, k)))).filter(Boolean).map((r) => r!.id);
  if (ids.length) {
    await getDb().delete(notifications).where(sql`${notifications.metadata}->>'noticeId' in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);
    await getDb().delete(taxNotices).where(and(eq(taxNotices.userId, c.firmId), inArray(taxNotices.id, ids)));
  }
  const old = await getDb().select().from(files).where(and(eq(files.userId, c.firmId), sql`(${files.metadata}->>'sample' = 'true' ${ids.length ? sql`or ${files.metadata}->>'taxNoticeId' in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})` : sql``})`));
  if (old.length) { await getDb().delete(files).where(inArray(files.id, old.map((f) => f.id))); for (const f of old) await deleteStoredFile(f.storageKey); }
  await getDb().delete(tcRecords).where(and(eq(tcRecords.firmId, c.firmId), eq(tcRecords.kind, "client"), sql`${tcRecords.data}->'fields'->>'pan' in (${WHO.finished.pan}, ${WHO.practice.pan})`));
}
async function state(c: Ctx) {
  const [f, p] = await Promise.all([find(c, "finished"), find(c, "practice")]);
  return { finished: f && nextOf(f) > 12 ? f.id : null, practice: p?.id ?? null, next: nextOf(p), link: p && !isSubmitted(p) ? ((p.data as any).sample.link ?? null) : null };
}
const busy = new Map<string, Promise<unknown>>(); // shortcut: one API process; use a database lock when several run
async function once<T>(firmId: string, work: () => Promise<T>): Promise<T> {
  if (busy.has(firmId)) throw bad("busy", "The example is still being prepared — wait a few seconds");
  const p = work(); busy.set(firmId, p); try { return await p; } finally { busy.delete(firmId); }
}

export const taxJourneyRouter = Router();
taxJourneyRouter.use(requireAuth);
taxJourneyRouter.get("/", async (req, res, next) => { try { const c = await firm(req); res.json({ ...(await state(c)), preparing: busy.has(c.firmId) }); } catch (e) { next(e); } });
/** Loads the examples (only when missing) or, with reset, starts them again. Only cases marked as examples are ever removed. */
taxJourneyRouter.post("/start", validateBody(z.object({ reset: z.boolean().optional() }).strict()), async (req, res, next) => {
  try {
    const c = await firm(req); needCA(c, "load the example data");
    await once(c.firmId, async () => {
      if (!req.body.reset && (await state(c)).finished) return;
      await wipe(c);
      let id = "";
      for (const [i, step] of STEPS.entries()) { const t = new Date(); const out = await step(c, "finished", id); if (!i) id = out as string; await backdate(id, t, DAYS[i]); }
      await getDb().update(notifications).set({ read: true }).where(sql`${notifications.metadata}->>'noticeId' = ${id}`); // old news: no bell for it
      for (const w of [WHO.finished, WHO.practice]) await tcOpen({ ...c, userId: req.user!.id }, { kind: "client", text: `${w.client}, PAN: ${w.pan}, GSTIN: ${gst(w.pan)}, email: sample@example.com, type: company` });
    });
    res.status(201).json(await state(c));
  } catch (e) { next(e); }
});
taxJourneyRouter.post("/step", validateBody(z.object({ step: z.number().int().min(1).max(12) }).strict()), async (req, res, next) => {
  try {
    const c = await firm(req); needCA(c, "do the example steps");
    await once(c.firmId, async () => {
      const row = await find(c, "practice"), want = nextOf(row);
      if (req.body.step !== want) throw bad("wrong_step", want > 12 ? "The practice case is finished — reset it to start again" : `Do step ${want} first`);
      await STEPS[want - 1](c, "practice", row?.id ?? "");
    });
    res.json(await state(c));
  } catch (e) { next(e); }
});
taxJourneyRouter.delete("/", async (req, res, next) => { try { const c = await firm(req); needCA(c, "remove the example data"); await once(c.firmId, () => wipe(c)); res.json(await state(c)); } catch (e) { next(e); } });
