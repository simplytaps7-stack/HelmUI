// TN-3..TN-5 case work on the server: investigation (WU-07), reconciliation (WU-08), legal research list (WU-09),
// strategy (WU-10), letter (WU-11), annexures (WU-12), rule pack + validation (WU-13). Pure functions over the case DTO.
import { createHash } from "node:crypto";

export type Ev = { doc: string; issue: string; availability: string; verification: string; reason?: string; fileId?: string; fileName?: string; auto?: boolean };
export type Iss = { ask: string; action: string; status: string; amount?: string | null; period?: string | null; expectedEvidence?: string[]; ref?: string };
export type Finding = { issue: string; departmentPosition: string; records: string[]; supporting: string[]; contradicting: string[]; difference: string; missing: string[]; finding: string; caQuestions: string[]; support: Support };
export type Support = "Fully supported" | "Partially supported" | "Requires further evidence" | "Requires legal interpretation" | "Requires taxpayer clarification" | "Requires CA decision" | "Not applicable";
export type Recon = { particular: string; amount: string; result: string; issue?: string; sourceA?: string; sourceB?: string; amountA?: string | null; amountB?: string | null; difference?: string | null; matched?: string[]; unmatched?: string[]; explanation?: string; docs?: string[] };
export type Legal = { id: string; issue: string; act: string; provision: string; point: string; source: string; url: string; status: "Verified" | "Unverified"; note?: string; verifiedBy?: string; verifiedAt?: string; verifiedUrl?: string; origin: "library" | "ca" };
export type Strategy = { issue: string; support: Support; approach: string };
export type Annex = { letter: string; title: string; doc: string; issues: string[]; fileId: string | null; fileName: string | null; checked: boolean; generated?: boolean };
export type Check = { id: string; label: string; ok: boolean; fix: string };
export type VCheck = { id: string; group: string; label: string; ok: boolean; detail: string; blocking: boolean };
export type Case = { client: string; dept: string; section: string; period: string; din?: string; assignedCA: string; received: string; issues: Iss[]; evidence: Ev[]; reconcile: Recon[];
  findings?: Finding[]; strategy?: { rows: Strategy[]; validatedBy?: string | null; validatedAt?: string | null }; legal?: Legal[]; intake?: any };

export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const label = (k: number) => `Issue ${String(k + 1).padStart(2, "0")}`;
const num = (s?: string | null) => (s ? Number(String(s).replace(/[^\d.]/g, "")) : NaN);
/** The question repeated in the reply, ignoring quote styles, case and spacing (models re-type “quotes”). */
const flat = (x: string) => x.toLowerCase().replace(/[“”"'‘’`]/g, "").replace(/\s+/g, " ").trim();
export const asks = (t: string, q: string) => flat(t).includes(flat(q));
/** "AY 2025-26" may be written out as "Assessment Year 2025-26" (FY likewise). */
export const saysPeriod = (t: string, p: string) => { const lo = t.toLowerCase().replace(/\s+/g, " "); return [p, p.replace(/^AY\s*/i, "assessment year "), p.replace(/^FY\s*/i, "financial year ")].some((x) => lo.includes(x.toLowerCase())); };
const inr = (v: number) => v.toLocaleString("en-IN");

// ---------- WU-07 investigation + WU-10 proposed strategy ----------
const APPROACH: Record<Support, string> = {
  "Fully supported": "Explain the position point-wise and enclose the supporting documents as annexures.",
  "Partially supported": "Explain with the documents available; list the rest as to be furnished and seek time for them.",
  "Requires further evidence": "Request the missing documents from the client; seek an adjournment for this point.",
  "Requires legal interpretation": "Take a legal position after the research is verified.",
  "Requires taxpayer clarification": "Obtain the taxpayer's explanation before replying on this point.",
  "Requires CA decision": "CA to decide the position — the records conflict.",
  "Not applicable": "State that this point is not applicable to the assessee.",
};
/** Client-safe wording for the reply letter; the CA's internal guidance (APPROACH) never goes into the letter. */
export const LETTER: Record<Support, string> = {
  "Fully supported": "The position is explained below and supported by the annexures listed.",
  "Partially supported": "The position is explained with the documents available; the remaining documents are to be furnished.",
  "Requires further evidence": "The documents for this point are to be furnished; a short time is requested for them.",
  "Requires legal interpretation": "The assessee's position on the legal point is set out below.",
  "Requires taxpayer clarification": "The assessee's explanation is set out below.",
  "Requires CA decision": "The assessee's position is set out below.",
  "Not applicable": "This point is not applicable to the assessee.",
};
const CASH = /cash (payment|expen)|paid in cash|payments? in cash/i; // Section 40A(3): cash paid above ₹10,000 to a person in a day
const cashCase = (c: Pick<Case, "dept" | "issues">) => c.dept === "Income Tax" && c.issues.some((i) => CASH.test(i.ask));
const na = (i: { status?: string }) => i.status === "Not applicable";
export function investigate(c: Case): { findings: Finding[]; strategy: Strategy[] } {
  const findings = c.issues.map((iss, k): Finding => {
    if (na(iss)) return { issue: label(k), departmentPosition: iss.ask, records: [], supporting: [], contradicting: [], difference: "Not applicable", missing: [], finding: "Marked not applicable by the CA.", caQuestions: [], support: "Not applicable" };
    const rows = c.evidence.filter((e) => e.issue === label(k) && e.auto);
    const got = (s: string) => rows.filter((e) => e.verification === s);
    const supporting = got("Verified").map((e) => `${e.doc} — ${e.fileName}${e.reason ? ` (${e.reason})` : ""}`);
    const contradicting = got("Conflicting").map((e) => `${e.doc} — ${e.fileName}: ${e.reason}`);
    const toCheck = [...got("Extracted, not verified"), ...got("Incomplete")];
    const missing = got("Missing").map((e) => e.doc);
    const traced = iss.amount && rows.some((e) => e.reason?.includes(`₹${iss.amount} found`));
    const difference = !iss.amount ? "No amount stated in the notice" : traced ? `No difference: ₹${iss.amount} traced in the records` : `₹${iss.amount} not yet traced in any document`;
    const legalAsk = /show cause|why .* not|addition|disallow|penalty|escaped|reopen/i.test(iss.ask);
    const support: Support = contradicting.length ? "Requires CA decision" : !rows.length ? "Requires taxpayer clarification"
      : missing.length && !supporting.length ? "Requires further evidence" : missing.length || toCheck.length || (iss.amount && !traced) ? "Partially supported"
      : legalAsk ? "Requires legal interpretation" : "Fully supported";
    const caQuestions = [
      ...contradicting.map((x) => `Which record is right? ${x}`),
      ...toCheck.map((e) => `Confirm ${e.doc} (${e.fileName}) belongs to ${c.client} for ${c.period}`),
      ...missing.map((d) => `Can the client provide ${d}, or is it not applicable?`),
      ...(iss.amount && !traced ? [`Where does the ₹${iss.amount} in the notice come from in the client's records?`] : []),
    ].slice(0, 6);
    const finding = [`${supporting.length} supporting, ${contradicting.length} contradicting, ${toCheck.length} to check, ${missing.length} missing document(s).`, difference + "."].join(" ");
    return { issue: label(k), departmentPosition: iss.ask + (iss.amount ? ` (₹${iss.amount})` : ""), records: rows.filter((e) => e.fileName).map((e) => `${e.doc}: ${e.fileName}`),
      supporting, contradicting, difference, missing, finding, caQuestions, support };
  });
  return { findings, strategy: findings.map((f) => ({ issue: f.issue, support: f.support, approach: APPROACH[f.support] })) };
}

// ---------- WU-08 reconciliation (only where the issue calls for one) ----------
const RECON: [RegExp, string, RegExp][] = [
  [/26AS|\bAIS\b|\bTIS\b|turnover|reported income|income mismatch/i, "Reported income vs AIS / Form 26AS", /26AS|AIS|TIS|ITR/i],
  [/bank|deposit|cash/i, "Bank deposits vs books / sales", /bank|cash/i],
  [/expen/i, "Expense ledger vs invoices / payments", /ledger|invoice|payment/i],
  [/input tax|\bITC\b|credit/i, "GSTR-3B ITC vs GSTR-2B", /GSTR-2B|GSTR-3B|purchase/i],
  [/GSTR-1|outward/i, "GSTR-1 vs GSTR-3B", /GSTR/i],
  [/petpooja|\bPOS\b|not disclosed/i, "POS (PetPooja) turnover vs ITR turnover", /POS|sales|ITR/i],
  [/reconcil.*(cash book|ledger)/i, "Cash expenses vs cash book / ledgers", /cash|ledger/i],
  [/(26AS|AIS).*(GST|ITR)|GST returns?.*ITR/i, "ITR vs AIS vs Form 26AS vs GST returns", /ITR|AIS|26AS|GSTR/i],
  [CASH, "Cash payments vs Section 40A(3) limit (₹10,000 per person per day)", /cash/i],
];
export function reconcile(c: Case): Recon[] {
  const prev = new Map(c.reconcile.filter((r) => r.issue).map((r) => [`${r.issue}|${r.particular}`, r]));
  const out: Recon[] = [];
  c.issues.forEach((iss, k) => {
    for (const [re, particular, docRe] of RECON) {
      if (na(iss) || !re.test(iss.ask)) continue;
      const rows = c.evidence.filter((e) => e.issue === label(k) && e.auto && e.fileName && docRe.test(e.doc));
      const found = iss.amount && rows.find((e) => e.reason?.includes(`₹${iss.amount} found`));
      const old = prev.get(`${label(k)}|${particular}`);
      const amountA = iss.amount ?? null, amountB = old?.amountB ?? (found ? iss.amount! : null);
      const a = num(amountA), b = num(amountB);
      const diff = Number.isFinite(a) && Number.isFinite(b) ? a - b : null;
      out.push({
        issue: label(k), particular, sourceA: "Notice — department's figure", sourceB: rows[0] ? `${rows[0].doc} (${rows[0].fileName})` : "No document yet",
        amountA, amountB, difference: diff === null ? null : inr(diff),
        matched: diff === 0 ? [`₹${amountA}`] : [], unmatched: diff === null ? [amountA ? `₹${amountA} not traced` : "No amount in the notice — enter both figures"] : diff !== 0 ? [`Difference ₹${inr(diff)}`] : [],
        explanation: old?.explanation ?? "", docs: rows.map((e) => e.fileName!),
        amount: amountA ? `₹${amountA}` : "—", result: diff === 0 ? "Matched" : diff === null ? "Needs figures" : `Unmatched — ₹${inr(diff)}`,
      });
    }
  });
  return out;
}
/** Recompute difference/result after the CA edits amount B. */
export function settleRecon(r: Recon): Recon {
  const a = num(r.amountA), b = num(r.amountB);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return { ...r, difference: null, result: "Needs figures" };
  const d = a - b;
  return { ...r, difference: inr(d), result: d === 0 ? "Matched" : `Unmatched — ₹${inr(d)}`, matched: d === 0 ? [`₹${r.amountA}`] : [], unmatched: d === 0 ? [] : [`Difference ₹${inr(d)}`] };
}

// ---------- WU-09 legal research: statute pointers only, always Unverified until a CA checks the official text ----------
const IT = { act: "Income-tax Act, 1961", source: "India Code / Income Tax Department", url: "https://www.indiacode.nic.in/" };
const GSTA = { act: "CGST Act, 2017", source: "CBIC GST portal", url: "https://cbic-gst.gov.in/" };
const LIBRARY: Record<string, Omit<Legal, "id" | "issue" | "status" | "origin">[]> = {
  "Income Tax|142(1)": [{ ...IT, provision: "Section 142(1)", point: "Power of the Assessing Officer to call for accounts, documents and information before assessment." }],
  "Income Tax|143(1)(a)": [{ ...IT, provision: "Section 143(1)(a), first proviso", point: "No adjustment without intimating the assessee and considering the response received within the time allowed." }],
  "Income Tax|148A(b)": [{ ...IT, provision: "Section 148A", point: "Opportunity to show cause on the information relied upon before a notice under section 148." },
    { ...IT, provision: "Section 149", point: "Time limits for issuing a notice under section 148." }],
  "GST|73": [{ ...GSTA, provision: "Section 73", point: "Determination of tax not paid / short paid or ITC wrongly availed, in cases not involving fraud." },
    { ...GSTA, provision: "Section 75(4)", point: "Opportunity of personal hearing before an adverse decision." },
    { ...GSTA, act: "CGST Rules, 2017", provision: "Rule 142(4)", point: "Reply to the show cause notice in Form GST DRC-06." }],
  "GST|16": [{ ...GSTA, provision: "Section 16(2)", point: "Conditions for taking input tax credit (invoice, receipt, tax paid, return furnished)." },
    { ...GSTA, provision: "Section 16(4)", point: "Time limit for availing input tax credit." }],
};
export function legalResearch(c: Case): Legal[] {
  const kept = (c.legal ?? []).filter((l) => l.origin === "ca" || l.status === "Verified");
  const startYear = +(c.period.match(/(20\d{2})/)?.[1] ?? 0), isAY = /^\s*AY/i.test(c.period);
  const fyStart = isAY ? startYear - 1 : startYear;
  const note = c.dept === "Income Tax" && fyStart >= 2026 ? "Period is FY 2026-27 or later: the Income-tax Act, 2025 may apply — confirm the corresponding provision."
    : c.dept === "GST" && c.section === "73" && fyStart >= 2024 ? "Period is FY 2024-25 or later: check whether Section 74A applies instead of Section 73." : undefined;
  const lib = (LIBRARY[`${c.dept}|${c.section}`] ?? []).map((l, i): Legal => ({ ...l, id: `lib-${i}`, issue: "All", status: "Unverified", origin: "library", ...(note ? { note } : {}) }));
  if (cashCase(c)) lib.push({ ...IT, provision: "Section 40A(3)", point: "Expenditure paid in cash above ₹10,000 to a person in a day is not allowed as a deduction, except the cases in Rule 6DD.", id: "lib-40a3", issue: "All", status: "Unverified", origin: "library" });
  return [...lib.filter((l) => !kept.some((k) => k.provision === l.provision && k.act === l.act)), ...kept];
}
/** Only official Indian government sites count as a verified source. */
export const officialSource = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && /(\.gov\.in|\.nic\.in)$/.test(x.hostname); } catch { return false; } };

// ---------- WU-12 annexures ----------
export function annexures(c: Case): Annex[] {
  const byFile = new Map<string, Annex>();
  c.issues.forEach((_, k) => {
    for (const e of c.evidence.filter((x) => x.issue === label(k) && x.fileId && ["Verified", "Extracted, not verified"].includes(x.verification))) {
      const a = byFile.get(e.fileId!) ?? { letter: "", title: `${e.doc} — ${e.fileName}`, doc: e.doc, issues: [], fileId: e.fileId!, fileName: e.fileName ?? null, checked: e.verification === "Verified" };
      if (!a.issues.includes(label(k))) a.issues.push(label(k)); byFile.set(e.fileId!, a);
    }
  });
  const list = [...byFile.values()];
  if (c.reconcile.some((r) => r.issue)) list.push({ letter: "", title: "Reconciliation working paper (prepared by the representative)", doc: "Reconciliation working paper", issues: [...new Set(c.reconcile.filter((r) => r.issue).map((r) => r.issue!))], fileId: null, fileName: null, checked: true, generated: true });
  return list.map((a, i) => ({ ...a, letter: String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : "") }));
}

// ---------- rule packs (ported from the web rules.ts; the server is now the source of truth) ----------
type Rule = { id: string; label: string; fix: string; test: (t: string, c: Case) => boolean };
type Pack = { key: string; act: string; heading: string; authority: string; closing: string; rules: Rule[] };
const has = (re: RegExp) => (t: string) => re.test(t);
const common = (sec: RegExp, secLabel: string): Rule[] => [
  { id: "section", label: `Cites ${secLabel}`, fix: `Reference ${secLabel} in the subject and opening.`, test: has(sec) },
  { id: "din", label: "Quotes the notice DIN / reference number", fix: "Add the DIN printed on the notice (the case has none recorded).", test: (t, c) => !!c.din && t.includes(c.din) },
  { id: "period", label: "States the assessment year / tax period", fix: "State the AY or tax period the notice covers.", test: (t, c) => saysPeriod(t, c.period) },
  { id: "pointwise", label: "Answers every point the notice raises", fix: "Add a numbered reply for each issue in the issue register.", test: (t, c) => c.issues.every((i) => asks(t, i.ask)) },
  { id: "annexure", label: "Links supporting documents as annexures", fix: "List each supporting document as an annexure.", test: has(/annexure\s+[A-Z0-9]/i) },
  { id: "gaps", label: "Flags missing evidence instead of asserting it", fix: 'Mark documents that are partial or missing as "to be furnished" — do not claim them.', test: (t, c) => c.evidence.filter((e) => e.availability !== "Available").every((e) => new RegExp(`${esc(e.doc)}[^\\n]*to be furnished`, "i").test(t)) },
  { id: "signature", label: "Signed by the authorised representative", fix: "Close with the authorised representative and the assigned CA.", test: (t, c) => /authori[sz]ed representative/i.test(t) && t.includes(c.assignedCA) },
];
export const PACKS: Record<string, Pack> = {
  "Income Tax|142(1)": { key: "142(1)", act: "Income-tax Act, 1961", heading: "Reply to notice under Section 142(1)", authority: "The Assessing Officer",
    closing: "The assessee requests that the above be taken on record and that an opportunity of personal hearing be granted before any adverse view is taken.",
    rules: [...common(/142\s*\(1\)/, "Section 142(1) of the Income-tax Act, 1961"),
      { id: "adjourn", label: "Seeks adjournment for any item not yet available", fix: "Request time for items still to be furnished.", test: (t, c) => c.evidence.every((e) => e.availability === "Available") || /adjournment/i.test(t) }] },
  "Income Tax|143(1)(a)": { key: "143(1)(a)", act: "Income-tax Act, 1961", heading: "Response to proposed adjustment under Section 143(1)(a)", authority: "The Centralized Processing Centre",
    closing: "The assessee requests that the proposed adjustment be dropped to the extent disagreed above and the return be processed as filed.",
    rules: [...common(/143\s*\(1\)\s*\(a\)/, "Section 143(1)(a) of the Income-tax Act, 1961"),
      { id: "agree", label: "Agrees or disagrees with each adjustment", fix: 'State "agree" or "disagree" for every proposed adjustment.', test: has(/\b(dis)?agrees?\b/i) },
      { id: "source", label: "Refers to the mismatch source (26AS / AIS / Form 16 / audit report)", fix: "Name the source document the mismatch comes from.", test: has(/26AS|AIS|Form 16|audit report/i) }] },
  "Income Tax|148A(b)": { key: "148A(b)", act: "Income-tax Act, 1961", heading: "Reply to show-cause notice under Section 148A(b)", authority: "The Assessing Officer",
    closing: "The assessee requests that the proceedings be dropped and that no notice under Section 148 be issued, and seeks a personal hearing.",
    rules: [...common(/148A\s*\(b\)/, "Section 148A(b) of the Income-tax Act, 1961"),
      { id: "material", label: "Asks for / addresses the information relied upon", fix: "Address the information relied upon and request a copy if not supplied.", test: has(/information relied upon/i) },
      { id: "limitation", label: "Raises the Section 149 time limit", fix: "Reserve objections on limitation under Section 149.", test: has(/section 149/i) }] },
  "GST|73": { key: "73", act: "CGST Act, 2017", heading: "Reply to show cause notice under Section 73 (Form GST DRC-06)", authority: "The Proper Officer",
    closing: "The noticee requests that the demand be dropped and that a personal hearing be granted under Section 75(4) before any order is passed.",
    rules: [...common(/section 73\b/i, "Section 73 of the CGST Act, 2017"),
      { id: "drc06", label: "Filed in Form GST DRC-06", fix: "State that the reply is in Form GST DRC-06.", test: has(/DRC-06/i) },
      { id: "hearing", label: "Requests personal hearing under Section 75(4)", fix: "Request a hearing under Section 75(4).", test: has(/75\s*\(4\)/) },
      { id: "recon", label: "Reconciles GSTR-1 / GSTR-3B / GSTR-2B", fix: "Include the return-to-return reconciliation.", test: has(/GSTR-(1|3B|2B)/i) }] },
  "GST|16": { key: "16", act: "CGST Act, 2017", heading: "Reply on eligibility of input tax credit under Section 16", authority: "The Proper Officer",
    closing: "The noticee requests that the credit be allowed as availed and the proposal to reverse it be dropped.",
    rules: [...common(/section 16\b/i, "Section 16 of the CGST Act, 2017"),
      { id: "cond", label: "Shows each condition of Section 16(2)", fix: "Address Section 16(2)(a)-(d) one by one.", test: has(/16\s*\(2\)/) },
      { id: "timelimit", label: "Addresses the Section 16(4) time limit", fix: "Confirm credit was availed within Section 16(4).", test: has(/16\s*\(4\)/) },
      { id: "gstr2b", label: "Matches credit to GSTR-2B", fix: "Reconcile the credit with GSTR-2B.", test: has(/GSTR-2B/i) }] },
};
export const packFor = (c: Pick<Case, "dept" | "section">) => PACKS[`${c.dept}|${c.section}`];
export function checkRules(text: string, c: Case): Check[] {
  const p = packFor(c);
  if (!p) return [{ id: "pack", label: `Rule pack for ${c.dept} ${c.section}`, ok: false, fix: "No rule pack for this section yet — the consultant must review the draft manually." }];
  const out = p.rules.map((r) => ({ id: r.id, label: r.label, ok: r.test(text, c), fix: r.fix }));
  if (cashCase(c)) out.push({ id: "40a3", label: "Addresses the Section 40A(3) cash-payment limit", ok: /40A\s*\(3\)/.test(text), fix: "State how cash payments compare with the ₹10,000 limit of Section 40A(3) (Rule 6DD exceptions)." });
  return out;
}

// ---------- WU-11 letter (template; the AI path gets the same facts and must pass the same checks) ----------
export function templateDraft(c: Case, ann: Annex[]): string {
  const p = packFor(c), f = c.intake?.fields ?? {};
  const strat = new Map((c.strategy?.rows ?? []).map((s) => [s.issue, s]));
  const fnd = new Map((c.findings ?? []).map((x) => [x.issue, x]));
  const verified = (c.legal ?? []).filter((l) => l.status === "Verified");
  const annFor = (issue: string) => ann.filter((a) => a.issues.includes(issue)).map((a) => `Annexure ${a.letter} (${a.doc})`);
  const pending = c.evidence.filter((e) => e.availability !== "Available");
  const lines = [
    `To,\n${p?.authority || "The Proper Officer"},\n${c.dept === "GST" ? "GST Department" : "Income Tax Department"}`, "",
    `Subject: ${p?.heading || `Reply to notice under Section ${c.section}`}${p ? ` of the ${p.act}` : ""} — ${c.client}`,
    `Taxpayer: ${c.client}${f.pan ? `, PAN ${f.pan.value}` : ""}${f.gstin ? `, GSTIN ${f.gstin.value}` : ""}`,
    `DIN / Reference: ${c.din || "[to be confirmed from notice]"}`,
    `${c.dept === "GST" ? "Tax period" : "Assessment year"}: ${c.period}`, "",
    "Respected Sir/Madam,", "",
    "1. Preliminary submission",
    `This reply is submitted on behalf of ${c.client} to the notice${f.noticeDate ? ` dated ${f.noticeDate.value}` : ""} issued under Section ${c.section}${p ? ` of the ${p.act}` : ""}. The facts below are stated only to the extent supported by the records enclosed; anything not yet available is identified as to be furnished.`, "",
    "2. Point-wise reply",
    ...c.issues.flatMap((iss, k) => {
      const id = label(k), s = strat.get(id), x = fnd.get(id), refs = annFor(id);
      if (na(iss)) return [`${k + 1}. ${iss.ask}`, "   Reply: Not applicable to the assessee."];
      return [`${k + 1}. ${iss.ask}`,
        `   Reply: ${iss.action && !/to be confirmed/i.test(iss.action) ? iss.action + " " : ""}${s ? LETTER[s.support] : "Position to be confirmed by the representative."}`,
        ...(x?.supporting.length ? [`   Supporting records: ${refs.join(", ") || x.supporting.join("; ")}.`] : []),
        ...(x?.missing.length ? [`   ${x.missing.map((d) => `${d}: to be furnished.`).join(" ")}`] : []),
        ...(iss.amount ? [`   Amount referred to in the notice: ₹${iss.amount}. ${x?.difference ?? ""}`.trimEnd()] : [])];
    }), "",
    "3. Financial explanation",
    ...(c.reconcile.some((r) => r.issue) ? c.reconcile.filter((r) => r.issue).map((r) => `• ${r.issue} — ${r.particular}: ${r.sourceA} ${r.amountA ? `₹${r.amountA}` : "—"}; ${r.sourceB} ${r.amountB ? `₹${r.amountB}` : "—"}; ${r.result}.${r.explanation ? ` ${r.explanation}` : ""}`) : ["No reconciliation is required for the points raised."]), "",
    "4. Legal submissions",
    ...(verified.length ? verified.map((l) => `• ${l.provision} of the ${l.act}: ${l.point}`) : ["The assessee reserves the right to make legal submissions once the applicable provisions are verified."]), "",
    "5. Documents enclosed",
    ...(ann.length ? ann.map((a) => `Annexure ${a.letter}: ${a.title}`) : ["No annexures."]),
    ...pending.map((e) => `• ${e.doc}: to be furnished — ${e.availability.toLowerCase()} at the time of this reply.`),
    ...(pending.length && p?.key === "142(1)" ? ["", "A short adjournment is requested for the documents still to be furnished."] : []),
    ...(cashCase(c) ? ["", "Cash payments are being examined against the limit of ₹10,000 per person per day under Section 40A(3) (exceptions in Rule 6DD); the cash expense register is listed with the documents above."] : []),
    ...(p?.key === "148A(b)" ? ["", "The assessee requests a copy of the information relied upon, if not already supplied, and reserves all objections under Section 149."] : []),
    ...(p?.key === "73" ? ["", "This reply is filed in Form GST DRC-06. The GSTR-1, GSTR-3B and GSTR-2B figures are reconciled in the annexure. A personal hearing is requested under Section 75(4)."] : []),
    ...(p?.key === "16" ? ["", "Each condition of Section 16(2)(a)-(d) and the time limit of Section 16(4) are addressed with reference to GSTR-2B in the annexures."] : []),
    ...(p?.key === "143(1)(a)" ? ["", "For each proposed adjustment the assessee states whether it agrees or disagrees, with reference to Form 26AS / AIS."] : []), "",
    "6. Conclusion",
    p?.closing || "The noticee requests that the above be taken on record.", "",
    "Verification: the contents of this reply are true to the best of the knowledge and belief of the undersigned, based on the records listed above.", "",
    `For ${c.client}`, `${c.assignedCA}, Authorised Representative`,
  ];
  return lines.join("\n");
}

// ---------- WU-13 validation ----------
export function validateDraft(text: string, c: Case, ann: Annex[]): { checks: VCheck[]; ready: boolean } {
  const t = text, lo = t.toLowerCase(), f = c.intake?.fields ?? {}, p = packFor(c);
  const add = (group: string, id: string, label: string, ok: boolean, detail: string, blocking = true): VCheck => ({ id, group, label, ok, detail: ok ? "" : detail, blocking });
  const known = new Set<number>([...c.issues.map((i) => num(i.amount)), ...c.reconcile.flatMap((r) => [num(r.amountA), num(r.amountB), num(r.difference)])].filter((x) => Number.isFinite(x)));
  // WU plan §4 "financial mismatch -> investigation task": an unmatched difference needs the CA's explanation before the reply goes out.
  const unexplained = c.reconcile.filter((r) => r.issue && r.result?.startsWith("Unmatched") && !r.explanation?.trim());
  const amounts = [...t.matchAll(/(?:₹|\bRs\.?|\bINR)\s*([\d,]+(?:\.\d+)?)/gi)].map((m) => m[1]);
  const strange = amounts.filter((a) => !known.has(num(a)));
  const cited = [...t.matchAll(/Annexure\s+([A-Z]\d*)\b/g)].map((m) => m[1]);
  const unknownAnn = [...new Set(cited.filter((x) => !ann.some((a) => a.letter === x)))];
  const enclosedMissing = c.evidence.filter((e) => e.availability === "Missing" && new RegExp(`${esc(e.doc)}[^\\n]*(enclosed|annexure)|annexure\\s+[A-Z]\\d*\\s*\\(${esc(e.doc)}\\)`, "i").test(t));
  const unverifiedUsed = (c.legal ?? []).filter((l) => l.status !== "Verified" && lo.includes(`${l.provision.toLowerCase()} of the ${l.act.toLowerCase()}:`));
  const checks: VCheck[] = [
    add("Notice coverage", "every-question", "Every question answered", c.issues.every((i) => asks(t, i.ask)), `Missing: ${c.issues.filter((i) => !asks(t, i.ask)).map((i) => i.ask.slice(0, 50)).join("; ")}`),
    add("Notice coverage", "every-document", "Every requested document considered", c.evidence.filter((e) => e.auto && e.verification !== "Not applicable").every((e) => lo.includes(e.doc.toLowerCase())), `Not mentioned: ${c.evidence.filter((e) => e.auto && e.verification !== "Not applicable" && !lo.includes(e.doc.toLowerCase())).map((e) => e.doc).join(", ")}`),
    add("Factual", "taxpayer", "Correct taxpayer", t.includes(c.client) && (!f.pan || t.includes(f.pan.value)) && (!f.gstin || t.includes(f.gstin.value)), "Taxpayer name / PAN / GSTIN missing from the reply"),
    add("Factual", "recon-explained", "Every reconciliation difference is explained", !unexplained.length, `Explain on the Reconciliation tab: ${unexplained.map((r) => `${r.issue} ${r.particular} (${r.result})`).join("; ")}`),
    add("Factual", "period", "Correct assessment year / period", saysPeriod(t, c.period), `State ${c.period}`),
    add("Factual", "amounts", "Every amount comes from the case records", !strange.length, `Not in the notice or reconciliation: ₹${strange.join(", ₹")} — remove or support it`),
    add("Evidence", "annexures-exist", "Every cited annexure exists", !unknownAnn.length, `Unknown annexure(s): ${unknownAnn.join(", ")}`),
    add("Evidence", "no-false-enclosure", "Missing documents are not claimed as enclosed", !enclosedMissing.length, `Claimed but missing: ${enclosedMissing.map((e) => e.doc).join(", ")}`),
    add("Evidence", "annexures-checked", "Annexures are verified documents", ann.every((a) => a.checked), `Not yet verified: ${ann.filter((a) => !a.checked).map((a) => a.letter).join(", ")}`, false),
    add("Legal", "act", "Correct Act named", !p || t.includes(p.act), `Name the ${p?.act}`),
    add("Legal", "section", "Notice section cited", new RegExp(`section\\s*${esc(c.section)}`, "i").test(t), `Cite Section ${c.section}`),
    add("Legal", "citations-verified", "Only verified legal citations relied on", !unverifiedUsed.length, `Unverified: ${unverifiedUsed.map((l) => l.provision).join(", ")} — verify against the official source or remove`),
    add("Legal", "period-law", "Law applicable to the period confirmed", !(c.legal ?? []).some((l) => l.note && l.status !== "Verified"), "A provision carries a period warning and is not yet verified", false),
    add("Submission", "declaration", "Verification and authorisation included", /verification/i.test(t) && /authori[sz]ed representative/i.test(t) && t.includes(c.assignedCA), "Add the verification and the authorised representative's signature block"),
    add("Submission", "portal", c.dept === "GST" ? "GST portal requirement (Form DRC-06 / reference)" : "Income-tax portal requirement (DIN quoted)", c.dept === "GST" ? (c.section !== "73" || /DRC-06/i.test(t)) && (!c.din || t.includes(c.din)) : !!c.din && t.includes(c.din), c.dept === "GST" ? "Quote the reference number and Form DRC-06" : "Quote the DIN printed on the notice"),
    add("Submission", "strategy", "Response strategy validated by the CA", !c.findings?.length || !!c.strategy?.validatedBy, "Validate the response strategy (Issues tab) before approval"),
  ];
  return { checks, ready: checks.every((x) => x.ok || !x.blocking) };
}

/** Lines added / removed between two versions (for "what changed"). */
export function changed(a: string, b: string) {
  const A = new Set(a.split("\n").map((l) => l.trim()).filter(Boolean)), B = new Set(b.split("\n").map((l) => l.trim()).filter(Boolean));
  return { added: [...B].filter((l) => !A.has(l)).length, removed: [...A].filter((l) => !B.has(l)).length };
}
