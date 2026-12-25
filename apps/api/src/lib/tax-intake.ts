// TN-1 (WU-01..03): read a tax notice's text into fields, classification and issue rows.
// shortcut: pattern-based (Indian IT/GST notices are templated); add AI enrichment for free-form notices when an AI key is the norm.

export type Found = { value: string; page: number; line: number; text: string };
export type IntakeIssue = { n: string; ask: string; page: number; line: number; amount: string | null; period: string | null; expectedEvidence: string[] };
export type Extraction = {
  fields: Partial<Record<"din" | "pan" | "gstin" | "taxpayer" | "authority" | "act" | "section" | "period" | "noticeDate" | "deadline", Found>>;
  dept: "Income Tax" | "GST" | null;
  classification: { category: string; urgency: "Critical" | "High" | "Normal"; daysLeft: number | null; template: string | null; requiredResponse: string };
  issues: IntakeIssue[];
  flags: string[];
  summary: string;
};

// Rule packs that exist in apps/web/src/tax/rules.ts (PACKS); a notice outside these gets manual review.
const TEMPLATES = new Set(["Income Tax|142(1)", "Income Tax|143(1)(a)", "Income Tax|148A(b)", "GST|73", "GST|16"]);
const CATEGORY: Record<string, [string, string]> = {
  "142(1)": ["Information request", "Furnish the information and documents asked for"],
  "143(1)(a)": ["Proposed adjustment", "Agree or disagree with each adjustment, with reasons"],
  "143(2)": ["Scrutiny assessment", "Furnish details and attend scrutiny proceedings"],
  "148A(b)": ["Show cause — reassessment", "Show cause why the case should not be reopened"],
  "148": ["Reassessment", "File the return of income in response"],
  "139(9)": ["Defective return", "Correct the defect and refile"],
  "73": ["Show cause — tax demand", "Reply in Form GST DRC-06 against the proposed demand"],
  "74": ["Show cause — tax demand (fraud alleged)", "Reply in Form GST DRC-06 against the proposed demand"],
  "61": ["Return scrutiny", "Explain the discrepancies in Form GST ASMT-11"],
  "16": ["Input tax credit eligibility", "Show the credit meets every condition"],
};
// Section 142(1) information requests (the 11 requests of a Income Tax notice). When a request matches one of these, only these apply.
const REQUESTS_142: [RegExp, string[]][] = [
  [/nature of (your )?business|business\/ ?income/i, ["Business profile and nature of operations", "Business-wise income summary"]],
  [/computation of (the )?total income/i, ["Computation of total income", "Reconciliation with the filed ITR"]],
  [/bank accounts? details|all bank accounts?/i, ["Bank account master list", "Bank statements"]],
  [/final accounts|annexure\(s\)/i, ["Final accounts", "Balance sheet", "Profit & loss account", "Notes to accounts", "Audit report"]],
  [/expenses claimed|trading and P&L/i, ["Expense-wise ledger extracts", "Trading and P&L schedules"]],
  [/TDS (return|challan|deduction)|challan/i, ["TDS deduction summary", "TDS returns", "TDS challans"]],
  [/194JB|194C|194J|194JA|party.?wise|purchaser/i, ["Party-wise receipts statement (name, PAN, amount, date)", "TDS certificates for each party"]],
  [/squared up|unsecured loan|creditworth/i, ["Lender-wise loan statement", "Lender confirmations", "Lender PAN and creditworthiness evidence", "Loan agreements", "Lender ledger accounts"]],
  [/sundry debtors|debtors and creditors|debtor/i, ["Debtors list", "Creditors list", "Party-wise ledger accounts (opening and closing)", "Balance confirmations"]],
  [/foreign customers?|ledger account of foreign/i, ["Foreign customer ledger accounts", "Bank statements highlighting foreign credits"]],
  [/you have received foreign remittances|\bremitter\b/i, ["Remittance details (remitter name, address, PAN/TIN, country, purpose, date)", "Foreign remittance bank advices (FIRC)"]],
  [/SEBI|penalty/i, ["SEBI penalty order", "Penalty payment proofs", "Penalty and interest ledger", "Contingent liability ledger (Note 22)", "Accounting entries for the penalty"]],
];
// WU-04: documents each kind of question needs (spec table in tax_notice_response_reply.md); only matching rows apply.
export const EVIDENCE: [RegExp, string[]][] = [
  // Specific asks first: requiredDocs keeps the first 8 documents.
  [/sources? of income|business activit|business profile/i, ["Note on all income sources", "Business profile of each outlet"]],
  [/computation of (total )?income|income computation/i, ["Computation of total income"]],
  [/P\s*&\s*L|profit (and|&) loss/i, ["Profit & loss account"]], [/balance sheet/i, ["Balance sheet"]],
  [/audit/i, ["Tax audit report (Form 3CA/3CB + 3CD)"]],
  [/\bFDs?\b|fixed deposit/i, ["FD list", "FD certificates"]],
  [/modif|delet/i, ["Bill edit / deletion (audit-log) report"]], [/\bMIS\b/, ["Monthly MIS reports"]],
  [/billing|accounting software/i, ["Billing / accounting software details (name, version, users, period)"]],
  [/petpooja|\bPOS\b|turnover .*not disclosed/i, ["POS (PetPooja) sales export"]],
  [/bill-?wise|outlet-?wise|each outlet/i, ["Bill-wise sales register (each outlet)"]],
  [/daily cash|cash sales|closing balance/i, ["Daily cash register (sales, expenses, deposits, closing balance)"]],
  [/cash (expen|payment)|day-?wise|branch-?wise/i, ["Cash expense register (day-wise, branch-wise)"]],
  [/staff|tables|restaurant-?wise/i, ["Outlet-wise staff, tables and annual sales"]], [/salary income|form 16/i, ["Form 16"]], [/salary|wages/i, ["Salary register"]],
  [/legal proceeding|stay order|litigation/i, ["Declaration of legal proceedings / stay orders (or nil)"]],
  [/deduction|exemption/i, ["Proofs for each deduction / exemption claimed"]],
  [/\bGST returns?\b|GSTR-9|annual return/i, ["GSTR-1", "GSTR-3B", "GSTR-9 (if filed)"]], [/how .*(recorded|accounted)/i, ["Note on how sales are recorded"]],
  [/reconcil/i, ["Reconciliation statement"]],
  [/expen/i, ["Expense ledger", "Invoices", "Payment proofs"]], [/invoice|\bbills?\b/i, ["Invoices"]],
  [/bank|deposit|cash/i, ["Bank statements", "Cash book", "Transaction explanations"]], [/ledgers?\b/i, ["General ledger"]],
  [/26AS|\bAIS\b|\bTIS\b|TDS|turnover|reported income|income mismatch/i, ["ITR", "AIS / TIS", "Form 26AS"]],
  [/input tax|\bITC\b|credit/i, ["GSTR-2B", "GSTR-3B", "Purchase register", "Invoices"]], [/GSTR-1|outward/i, ["GSTR-1", "GSTR-3B"]],
  [/loan|unsecured/i, ["Loan confirmations", "Lender bank statements"]], [/capital gain|sale deed|property/i, ["Sale / purchase deeds"]],
  [/stock|inventory/i, ["Stock register"]], [/books of account/i, ["Books of account"]],
];
export const requiredDocs = (ask: string) => {
  const specific = REQUESTS_142.filter(([re]) => re.test(ask)).flatMap(([, d]) => d);
  return [...new Set(specific.length ? specific : EVIDENCE.filter(([re]) => re.test(ask)).flatMap(([, d]) => d))].slice(0, 8);
};
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = String.raw`(\d{4}-\d{2}-\d{2}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9},?\s+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})`;

/** Any common Indian notice date format -> YYYY-MM-DD (day first for d/m/y). */
export function isoDate(raw: string): string | null {
  const t = raw.trim().replace(/(\d)(st|nd|rd|th)/, "$1").replace(",", "");
  let y: number, m: number, d: number, x: RegExpMatchArray | null;
  if ((x = t.match(/^(\d{4})-(\d{2})-(\d{2})$/))) [y, m, d] = [+x[1], +x[2], +x[3]];
  else if ((x = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/))) [d, m, y] = [+x[1], +x[2], +x[3]];
  else if ((x = t.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/))) [d, m, y] = [+x[1], MONTHS.indexOf(x[2].slice(0, 3).toLowerCase()) + 1, +x[3]];
  else if ((x = t.match(/^([A-Za-z]{3,9})\s+(\d{1,2})\s+(\d{4})$/))) [m, d, y] = [MONTHS.indexOf(x[1].slice(0, 3).toLowerCase()) + 1, +x[2], +x[3]];
  else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return m >= 1 && dt.getUTCDate() === d && dt.getUTCMonth() === m - 1 ? dt.toISOString().slice(0, 10) : null;
}

export function extractNotice(text: string, today = new Date()): Extraction {
  // Extracted files arrive as markdown: "<!-- source: file:x#page=N -->", "## Page N" (or "## Document"), blank, then the page text.
  const raw = text.replace(/\r/g, "").split("\n"); const pos: { page: number; line: number }[] = [];
  let page = 1, start = 0;
  const lines = raw.map((l, i) => {
    const m = l.match(/^<!-- source: \S+#(?:page|section)=(\d+) -->$/);
    if (m) { page = +m[1]; start = i + 3; pos.push({ page, line: 0 }); return ""; }
    if (i < start) { pos.push({ page, line: 0 }); return ""; } // page heading + blank line
    pos.push({ page, line: i - start + 1 });
    return l.replace(/\*\*|__|`/g, "").replace(/^[ \t]*(?:#{1,6}|>)[ \t]+/, "");
  });
  text = lines.join("\n");
  const find = (re: RegExp, pick = (m: RegExpMatchArray) => m[1]): Found | undefined => {
    for (let i = 0; i < lines.length; i++) { const m = lines[i].match(re); if (m) return { value: pick(m).trim(), ...pos[i], text: lines[i].trim().slice(0, 300) }; }
  };
  const all = (re: RegExp) => [...new Set([...text.matchAll(re)].map((m) => m[0]))];
  const f: Extraction["fields"] = {};
  const flags: string[] = [];

  f.din = find(/\b(ITBA\/[A-Z0-9\/().\-]+\/\d{6,})/) ?? find(/\b(?:DIN|Document Identification Number|Reference No\.?|Ref\.? No\.?)\s*[:\-.]?\s*([A-Z0-9][A-Z0-9\/().\-]{7,})/i);
  const pans = all(/\b[A-Z]{3}[PCHFATBLJG][A-Z]\d{4}[A-Z]\b/g), gstins = all(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g);
  const panOnly = pans.filter((p) => !gstins.some((g) => g.includes(p)));
  if (panOnly.length) f.pan = find(new RegExp(`(${panOnly[0]})`));
  if (gstins.length) f.gstin = find(new RegExp(`(${gstins[0]})`));
  if (panOnly.length > 1 || gstins.length > 1) flags.push(`More than one PAN/GSTIN in the notice (${[...panOnly, ...gstins].join(", ")}) — confirm the right client`);
  f.taxpayer = find(/(?:name of (?:the )?(?:assessee|taxpayer|registered person)|assessee name|taxpayer name|legal name|^\s*name)\s*[:\-]\s*(.{3,120})/i);
  if (!f.taxpayer) { const to = lines.findIndex((l) => /^\s*To[,:]?\s*$/i.test(l)); if (to >= 0) { const i = lines.slice(to + 1).findIndex((l) => l.trim()); if (i >= 0) f.taxpayer = { value: lines[to + 1 + i].trim().replace(/,$/, ""), ...pos[to + 1 + i], text: lines[to + 1 + i].trim() }; } }
  f.authority = find(/((?:Joint |Additional |Deputy |Assistant )?Commissioner of (?:Income[- ]tax|State Tax|Central Tax)[^,\n]*|(?:Income[- ]tax|Assessing) Officer[^,\n]*|Proper Officer[^,\n]*|Superintendent[^,\n]*|Centrali[sz]ed Processing Cent(?:re|er)|National Faceless Assessment Cent(?:re|er)|NaFAC)/i);

  const gst = /\bCGST\b|\bSGST\b|\bGSTIN\b|Goods and Services Tax|\bDRC-0\d\b|\bASMT-1\d\b/i.test(text);
  const it = /Income[- ]tax Act|\bITBA\b|Assessment Year|\bPAN\b|\bA\.Y\./i.test(text);
  const dept = gst ? "GST" : it ? "Income Tax" : null;
  if (gst && it && !gstins.length) flags.push("Mentions both Income Tax and GST — confirm the department");
  f.act = find(/((?:Income[- ]tax Act|Central Goods and Services Tax Act|CGST Act|[A-Z][a-z]+ Goods and Services Tax Act)(?:,?\s*\d{4})?)/);
  f.section = find(/(?:u\/s\.?|under section|section|sec\.)\s*(\d{1,3}[A-Z]{0,2}(?:\s*\(\s*[0-9a-z]{1,4}\s*\))*)/i, (m) => m[1].replace(/\s+/g, ""));
  f.period = find(/(?:Assessment Year|A\.Y\.?|\bAY)\s*[:\-]?\s*(20\d{2}\s*-\s*\d{2,4})/i, (m) => `AY ${m[1].replace(/\s+/g, "")}`)
    ?? find(/(?:Financial Year|F\.Y\.?|\bFY|tax period|period)\s*[:\-]?\s*(?:from\s+)?(20\d{2}\s*-\s*\d{2,4})/i, (m) => `FY ${m[1].replace(/\s+/g, "")}`);
  f.noticeDate = find(new RegExp(String.raw`(?:Date of (?:issue|notice)|Notice date|Dated|^\s*Date)\s*[:\-]?\s*${DATE}`, "i"), (m) => isoDate(m[1]) ?? m[1]);
  f.deadline = find(new RegExp(String.raw`(?:on or before|due date|last date|not later than|by|before)\s*[:\-]?\s*${DATE}`, "i"), (m) => isoDate(m[1]) ?? m[1]);
  if (!f.deadline && f.noticeDate && /^\d{4}-/.test(f.noticeDate.value)) {
    const w = find(/within\s+(\d{1,3})\s+days/i);
    if (w) { const d = new Date(f.noticeDate.value + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + +w.value); f.deadline = { ...w, value: d.toISOString().slice(0, 10) }; flags.push(`Deadline worked out as notice date + ${w.value} days — verify on the portal`); }
  }

  // Questions: numbered items ("1.", "(2)", "Q3:", "(a)"); following lines join until a blank or the next item.
  // A notice's ANNEXURE lists its requests as 1, 2, 3 … in order. The points under a request (i, ii, a, b) belong to it;
  // the cover letter's own "1." lines, the Hindi lines and the page footers are not requests.
  type Req = { n: string; main: string; subs: string[]; at: { page: number; line: number } };
  const reqs: Req[] = [];
  const item = /^\s*(?:Q\.?\s*)?\(?(\d{1,2}|[a-h]|[ivx]{1,4})(?:[.):]\s+|\t+)(.{8,})/i; // "1. …", "(2) …", "3<tab>…" (tables pasted from a portal)
  const annex = lines.findIndex((l) => /ANNEXURE/.test(l));
  const footer = /^(Page \d+ of \d+|A\.Y\. \d{4}-\d{2}|ITBA\/AST\S*|[A-Z]{5}\d{4}[A-Z]-|Assessment Unit\/|Income Tax Department|NOTE:)/;
  const instruction = /is\/are sought|following .*sought|[\u0900-\u097F]/i;
  let next = 1;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(item); if (!m) continue;
    const start = i; let ask = m[2].trim(); const at = pos[i];
    while (i + 1 < lines.length && lines[i + 1].trim() && !item.test(lines[i + 1]) && !footer.test(lines[i + 1].trim()) && ask.length < 1000) ask += " " + lines[++i].trim();
    if (/^(?:enclosure|copy to|place|signature)/i.test(ask) || /^mark .*not applicable/i.test(ask)) continue; // an instruction to the reader, not a question
    if (annex >= 0 && start < annex) continue; // the cover letter's own points are not requests
    if (annex >= 0 && start > annex) {
      if (/^\d+$/.test(m[1])) { if (+m[1] === next && !instruction.test(ask)) { reqs.push({ n: m[1], main: ask, subs: [], at }); next++; } }
      else if (reqs.length) reqs[reqs.length - 1].subs.push(`${m[1]}) ${ask}`);
      continue;
    }
    reqs.push({ n: m[1], main: ask, subs: [], at });
  }
  const issues: IntakeIssue[] = reqs.map((r) => {
    const full = [r.main, ...r.subs].join(" | ");
    const amt = full.match(/(?:Rs\.?|INR|₹)\s*([\d,]+(?:\.\d+)?)/i);
    const per = full.match(/(?:A\.?Y\.?|F\.?Y\.?|year)\s*(20\d{2}-\d{2,4})/i);
    const ev = requiredDocs(r.main); // the request itself decides the documents; its points only add detail
    return { n: r.n, ask: full.slice(0, 3000), ...r.at, amount: amt ? amt[1] : null, period: per ? per[1] : f.period?.value ?? null, expectedEvidence: ev.length ? ev : ["Supporting documents (CA to specify)"] };
  });

  const deadline = f.deadline && /^\d{4}-\d{2}-\d{2}$/.test(f.deadline.value) ? f.deadline.value : null;
  const daysLeft = deadline ? Math.round((Date.parse(deadline) - Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) / 864e5) : null;
  if (!f.din) flags.push("No DIN / reference number found — verify the notice is genuine on the portal");
  if (!f.pan && !f.gstin) flags.push("No PAN or GSTIN found — confirm the taxpayer");
  if (!deadline) flags.push("Response deadline not found — verify it before relying on any date");
  else if (daysLeft! < 0) flags.push(`Deadline ${deadline} has already passed — consider an adjournment or condonation request`);
  if (!f.section) flags.push("Section not found — classify manually");
  if (!dept) flags.push("Department (Income Tax / GST) not clear — choose it manually");
  if (!issues.length) flags.push("No numbered questions found — add the issues by hand");

  const sec = f.section?.value ?? "";
  const [category, requiredResponse] = CATEGORY[sec] ?? ["Other notice", "CA to decide the response"];
  const template = dept && TEMPLATES.has(`${dept}|${sec}`) ? sec : null;
  if (sec && !template) flags.push(`No rule pack for ${dept ? dept + " " : ""}section ${sec} yet — the draft needs full manual review`);
  const urgency = daysLeft === null || daysLeft <= 3 ? "Critical" : daysLeft <= 10 ? "High" : "Normal";
  const summary = [`${dept ?? "Tax"} notice${sec ? ` under section ${sec}` : ""} (${category.toLowerCase()})`,
    f.taxpayer ? `to ${f.taxpayer.value}` : "", f.period ? `for ${f.period.value}` : "",
    `${issues.length} point(s) to answer`, deadline ? `reply due ${deadline}${daysLeft !== null ? ` (${daysLeft} day(s) left)` : ""}` : "deadline unknown"].filter(Boolean).join(", ") + ".";
  return { fields: Object.fromEntries(Object.entries(f).filter(([, v]) => v)), dept, classification: { category, urgency, daysLeft, template, requiredResponse }, issues, flags, summary };
}
