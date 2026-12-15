// Semantic business-document type classification (WF2 reopen). Additive to technical file detection in document-detection.ts.
// Reconstructed 2026-12-15: the original file was never committed; behaviour rebuilt from its callers and Docs/implement.md.
// shortcut: lexical TF-IDF cosine against reference descriptions stands in for the planned all-MiniLM-L6-v2 embeddings; swap embed() for the model once that dependency is approved.
// shortcut: MIN_SCORE/MIN_MARGIN are provisional, not calibrated; re-pick them from the labelled validation set the WF2 plan asks for.

export type BusinessDocumentLabel =
  | "invoice" | "bank_statement" | "gst_return" | "itr" | "balance_sheet" | "ledger" | "audit_report" | "unknown";

export type BusinessClassificationResult = {
  label: BusinessDocumentLabel;
  confidenceScore: number;
  confidenceBand: "high" | "medium" | "low" | "none";
  model: string | null;
  method: string;
  topMatches: { label: BusinessDocumentLabel; score: number }[];
  evidence: string[];
  fallbackReason?: string | null;
};

export const BUSINESS_CLASSIFIER_MODEL = "helm-lexical-tfidf-v1";
const METHOD = "tfidf-cosine-reference-descriptions";
const CHUNK_CHARS = 2000;
const MIN_SCORE = 0.12;
const MIN_MARGIN = 0.02;

const REFERENCES: Record<Exclude<BusinessDocumentLabel, "unknown">, string[]> = {
  invoice: [
    "tax invoice invoice number invoice date bill to ship to seller buyer supplier customer",
    "item description quantity unit price amount subtotal tax vat gst total amount due payment terms due date net 30",
    "commercial invoice billing proforma invoice number total payable remit payment",
  ],
  bank_statement: [
    "bank statement account statement account number account holder statement period branch ifsc iban",
    "opening balance closing balance available balance debit credit withdrawal deposit transaction date value date",
    "cheque neft rtgs imps upi transfer narration reference running balance",
  ],
  gst_return: [
    "gst return gstr gstr-1 gstr-3b gstr-9 gstin goods and services tax return filing",
    "outward supplies inward supplies input tax credit itc igst cgst sgst cess taxable value",
    "return period filing date arn tax liability reverse charge hsn summary",
  ],
  itr: [
    "income tax return itr itr-1 itr-2 itr-3 itr-4 acknowledgement assessment year pan",
    "gross total income total income tax payable refund deductions chapter vi-a 80c 80d",
    "salary income house property capital gains business profession tds advance tax self assessment tax verification",
  ],
  balance_sheet: [
    "balance sheet as at assets liabilities equity shareholders funds share capital reserves and surplus",
    "non-current assets current assets fixed assets property plant equipment inventories trade receivables cash and cash equivalents",
    "current liabilities non-current liabilities borrowings trade payables provisions total assets total equity and liabilities",
  ],
  ledger: [
    "general ledger ledger account ledger entries account head particulars voucher number voucher type",
    "date particulars debit credit balance opening balance carried forward brought forward journal entry",
    "trial balance posting folio contra account sub-ledger account code",
  ],
  audit_report: [
    "independent auditor's report audit report opinion basis for opinion key audit matters",
    "true and fair view financial statements standards on auditing material misstatement qualified opinion unqualified",
    "responsibilities of management auditor's responsibilities chartered accountants udin membership number firm registration",
  ],
};

const STOPWORDS = new Set("a an and are as at be by for from in is it of on or the to with this that we our your".split(" "));

function tokens(text: string): string[] {
  const words = text.toLowerCase().normalize("NFKC").split(/[^a-z0-9]+/).filter(w => w.length > 1 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  const out = [...words];
  for (let i = 0; i + 1 < words.length; i++) out.push(`${words[i]} ${words[i + 1]}`);
  return out;
}

function counts(toks: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of toks) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}

type Vec = Map<string, number>;
const LABELS = Object.keys(REFERENCES) as Exclude<BusinessDocumentLabel, "unknown">[];
const refCounts = LABELS.map(l => counts(tokens(REFERENCES[l].join(" "))));
// IDF over the label references, so terms every type shares (date, amount, total) weigh little.
const idf = new Map<string, number>();
for (const c of refCounts) for (const t of c.keys()) idf.set(t, (idf.get(t) ?? 0) + 1);
for (const [t, df] of idf) idf.set(t, Math.log(1 + LABELS.length / df));

function embed(c: Map<string, number>): Vec {
  const v: Vec = new Map();
  let norm = 0;
  for (const [t, n] of c) {
    const w = idf.get(t);
    if (!w) continue; // only terms the references know can carry evidence
    const x = (1 + Math.log(n)) * w;
    v.set(t, x);
    norm += x * x;
  }
  norm = Math.sqrt(norm);
  if (norm > 0) for (const [t, x] of v) v.set(t, x / norm);
  return v;
}

const refVecs = refCounts.map(embed);

function cosine(a: Vec, b: Vec): number {
  let s = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const [t, x] of small) { const y = big.get(t); if (y) s += x * y; }
  return s;
}

function chunks(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += CHUNK_CHARS) out.push(text.slice(i, i + CHUNK_CHARS));
  return out;
}

function band(score: number): BusinessClassificationResult["confidenceBand"] {
  if (score >= 0.35) return "high";
  if (score >= 0.2) return "medium";
  return "low";
}

const round = (n: number) => Math.round(n * 1000) / 1000;

export function businessClassificationUnavailable(reason: string): BusinessClassificationResult {
  return { label: "unknown", confidenceScore: 0, confidenceBand: "none", model: null, method: "none", topMatches: [], evidence: [], fallbackReason: reason };
}

export async function classifyBusinessDocumentText(text: string): Promise<BusinessClassificationResult> {
  const normalized = String(text || "").trim();
  if (!normalized) return businessClassificationUnavailable("text_unavailable");

  // Every chunk is scored (no silent truncation); a label's score is its best chunk.
  const best = LABELS.map(() => ({ score: 0, chunk: -1 }));
  const chunkVecs = chunks(normalized).map(c => embed(counts(tokens(c))));
  chunkVecs.forEach((v, ci) => {
    refVecs.forEach((r, li) => {
      const s = cosine(v, r);
      if (s > best[li].score) best[li] = { score: s, chunk: ci };
    });
  });

  const ranked = LABELS.map((label, i) => ({ label, score: best[i].score, chunk: best[i].chunk })).sort((a, b) => b.score - a.score);
  const topMatches = ranked.slice(0, 3).map(r => ({ label: r.label as BusinessDocumentLabel, score: round(r.score) }));
  const [top, second] = ranked;
  const base = { model: BUSINESS_CLASSIFIER_MODEL, method: METHOD, topMatches };

  if (top.score < MIN_SCORE) return { ...base, label: "unknown", confidenceScore: round(top.score), confidenceBand: "low", evidence: [], fallbackReason: "insufficient_confidence" };
  if (top.score - (second?.score ?? 0) < MIN_MARGIN) return { ...base, label: "unknown", confidenceScore: round(top.score), confidenceBand: "low", evidence: [], fallbackReason: "ambiguous_top_matches" };

  const refVec = refVecs[LABELS.indexOf(top.label)];
  const evidence = [...chunkVecs[top.chunk].entries()]
    .filter(([t]) => refVec.has(t))
    .sort((a, b) => b[1] * (refVec.get(b[0]) ?? 0) - a[1] * (refVec.get(a[0]) ?? 0))
    .slice(0, 8)
    .map(([t]) => t);

  return { ...base, label: top.label, confidenceScore: round(top.score), confidenceBand: band(top.score), evidence, fallbackReason: null };
}
