import { createHash } from "node:crypto";

export type BusinessDocLabel =
  | "invoice"
  | "bank_statement"
  | "gst_return"
  | "itr"
  | "balance_sheet"
  | "ledger"
  | "audit_report"
  | "unknown";

export type BusinessClassificationEvidence = {
  chunksUsed: number;
  chunkCount: number;
  aggregation: "mean_cosine_per_label_across_chunks";
  topMatches: Array<{ label: Exclude<BusinessDocLabel, "unknown">; score: number }>;
  chunkTopLabels: Array<{ chunkIndex: number; label: Exclude<BusinessDocLabel, "unknown">; score: number }>;
};

export type BusinessClassificationResult = {
  label: BusinessDocLabel;
  confidenceScore: number;
  confidenceBand: "high" | "medium" | "low" | "unknown";
  model: string;
  method: "embedding_cosine";
  topMatches: Array<{ label: Exclude<BusinessDocLabel, "unknown">; score: number }>;
  evidence: BusinessClassificationEvidence;
  fallbackReason?: string;
};

type LabelDef = { label: Exclude<BusinessDocLabel, "unknown">; description: string };

const MODEL_ID = "Xenova/all-MiniLM-L6-v2";
const MODEL_NAME = "all-MiniLM-L6-v2";

// Deterministic chunking policy (documented): normalize whitespace, then slice by characters
// with overlap so long documents are represented by multiple chunks (no silent truncation).
// all-MiniLM-L6-v2 max sequence length is 256 tokens; ~1200 chars keeps chunks safely under
// that budget for typical English/business text while preserving local semantic evidence.
const CHUNK_SIZE_CHARS = 1200;
const CHUNK_OVERLAP_CHARS = 200;
const MAX_CHUNKS = 12; // bounded for performance; covers start/middle/end of long docs

// Decision rule selected from labelled validation evidence (see Docs/test.md WF2R validation table).
// Validation measured score distributions on realistic/confusable/ambiguous/unrelated samples across formats.
// Rule: fail closed to Unknown unless top aggregated score clears the measured positive/ambiguous separation
// and the margin over the second label shows separation. Conservative values favor Unknown over false positives.
const MIN_TOP_SCORE = 0.33;
const MIN_MARGIN = 0.03;
const MIN_TEXT_CHARS = 24;

const LABELS: LabelDef[] = [
  {
    label: "invoice",
    description:
      "Invoice tax invoice commercial invoice bill for goods or services. Includes invoice number, invoice date, due date, seller, buyer, line items, quantity, unit price, subtotal, tax, GST, VAT, total amount due, payment terms.",
  },
  {
    label: "bank_statement",
    description:
      "Bank statement account statement transaction statement. Includes account number, account holder, opening balance, closing balance, deposits, withdrawals, debit, credit, transaction date, description, running balance, bank name.",
  },
  {
    label: "gst_return",
    description:
      "GST return goods and services tax return filing. Includes GSTIN, tax period, GSTR, outward taxable supplies, inward supplies, input tax credit ITC, IGST CGST SGST, tax liability, return filing summary.",
  },
  {
    label: "itr",
    description:
      "Income tax return ITR tax filing form. Includes assessment year, PAN, taxpayer name, income from salary house property business capital gains, deductions, total income, tax payable, refund, verification, ITR form.",
  },
  {
    label: "balance_sheet",
    description:
      "Balance sheet statement of financial position. Includes assets liabilities equity, current assets, non-current assets, fixed assets, current liabilities, long term liabilities, shareholders equity, total assets equal total liabilities and equity, as at date.",
  },
  {
    label: "ledger",
    description:
      "Ledger account ledger general ledger transaction ledger. Includes account name, date, particulars, voucher number, debit, credit, balance, opening balance, closing balance, ledger entries posted by account.",
  },
  {
    label: "audit_report",
    description:
      "Audit report auditor's report independent auditor opinion. Includes auditor opinion, true and fair view, financial statements audited, scope of audit, basis for opinion, responsibilities of management and auditor, qualified unqualified opinion, signed by auditor.",
  },
];

type Embedder = (text: string) => Promise<number[]>;

let embedderPromise: Promise<Embedder> | null = null;
let labelEmbeddingsPromise: Promise<Array<{ label: Exclude<BusinessDocLabel, "unknown">; embedding: number[] }>> | null = null;

function normalizeText(text: string): string {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function chunkTextDeterministic(text: string): string[] {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  if (normalized.length <= CHUNK_SIZE_CHARS) return [normalized];
  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length && chunks.length < MAX_CHUNKS) {
    const end = Math.min(normalized.length, start + CHUNK_SIZE_CHARS);
    let chunk = normalized.slice(start, end).trim();
    // avoid cutting a mid-line too awkwardly when possible
    if (end < normalized.length) {
      const lastBreak = Math.max(chunk.lastIndexOf("\n"), chunk.lastIndexOf(". "), chunk.lastIndexOf(" "));
      if (lastBreak > Math.floor(CHUNK_SIZE_CHARS * 0.6)) {
        chunk = chunk.slice(0, lastBreak + 1).trim();
      }
    }
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    const consumed = Math.max(1, chunk.length);
    start = start + Math.max(1, consumed - CHUNK_OVERLAP_CHARS);
  }
  return chunks;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    dot += av * bv;
    na += av * av;
    nb += bv * bv;
  }
  if (na <= 0 || nb <= 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function round(n: number): number {
  return Math.round(n * 1000000) / 1000000;
}

async function loadEmbedder(): Promise<Embedder> {
  if (embedderPromise) return embedderPromise;
  embedderPromise = (async () => {
    const mod: any = await import("@huggingface/transformers");
    if (typeof mod?.env === "object") {
      // keep default cache behavior; do not force remote-only behavior.
      // callers handle unavailability by failing closed to Unknown.
      if ("allowLocalModels" in mod.env) mod.env.allowLocalModels = true;
    }
    const pipe = await mod.pipeline("feature-extraction", MODEL_ID);
    return async (text: string): Promise<number[]> => {
      const out = await pipe(text, { pooling: "mean", normalize: true });
      const data = Array.from((out?.data || out?.tolist?.()?.[0] || []) as ArrayLike<number>);
      if (!data.length) throw new Error("empty_embedding");
      return data.map((v) => Number(v));
    };
  })().catch((err) => {
    // allow retry on next call (transient startup/cache issues)
    embedderPromise = null;
    throw err;
  });
  return embedderPromise;
}

async function getLabelEmbeddings() {
  if (labelEmbeddingsPromise) return labelEmbeddingsPromise;
  labelEmbeddingsPromise = (async () => {
    const embed = await loadEmbedder();
    const out: Array<{ label: Exclude<BusinessDocLabel, "unknown">; embedding: number[] }> = [];
    for (const def of LABELS) {
      out.push({ label: def.label, embedding: await embed(def.description) });
    }
    return out;
  })().catch((err) => {
    labelEmbeddingsPromise = null;
    throw err;
  });
  return labelEmbeddingsPromise;
}

function unknown(reason: string, evidence?: Partial<BusinessClassificationEvidence>): BusinessClassificationResult {
  return {
    label: "unknown",
    confidenceScore: 0,
    confidenceBand: "unknown",
    model: MODEL_NAME,
    method: "embedding_cosine",
    topMatches: [],
    evidence: {
      chunksUsed: evidence?.chunksUsed ?? 0,
      chunkCount: evidence?.chunkCount ?? 0,
      aggregation: "mean_cosine_per_label_across_chunks",
      topMatches: evidence?.topMatches ?? [],
      chunkTopLabels: evidence?.chunkTopLabels ?? [],
    },
    fallbackReason: reason,
  };
}

export function businessClassificationUnavailable(reason = "model_unavailable"): BusinessClassificationResult {
  return unknown(reason);
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(String(text || ""), "utf8").digest("hex");
}

export async function classifyBusinessDocumentText(text: string): Promise<BusinessClassificationResult> {
  const normalized = normalizeText(text);
  if (!normalized || normalized.length < MIN_TEXT_CHARS) {
    return unknown("text_unavailable");
  }
  const chunks = chunkTextDeterministic(normalized);
  if (chunks.length === 0) return unknown("text_unavailable");

  let embed: Embedder;
  let labelEmbeddings: Array<{ label: Exclude<BusinessDocLabel, "unknown">; embedding: number[] }>;
  try {
    embed = await loadEmbedder();
    labelEmbeddings = await getLabelEmbeddings();
  } catch (e: any) {
    return unknown("model_unavailable");
  }

  try {
    const perLabelSums = new Map<Exclude<BusinessDocLabel, "unknown">, number>();
    for (const l of LABELS) perLabelSums.set(l.label, 0);
    const chunkTopLabels: Array<{ chunkIndex: number; label: Exclude<BusinessDocLabel, "unknown">; score: number }> = [];
    let used = 0;

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const emb = await embed(chunk);
      let bestLabel: Exclude<BusinessDocLabel, "unknown"> = LABELS[0].label;
      let bestScore = -1;
      for (const le of labelEmbeddings) {
        const score = cosineSimilarity(emb, le.embedding);
        perLabelSums.set(le.label, (perLabelSums.get(le.label) || 0) + score);
        if (score > bestScore) {
          bestScore = score;
          bestLabel = le.label;
        }
      }
      chunkTopLabels.push({ chunkIndex: i, label: bestLabel, score: round(bestScore) });
      used++;
    }

    if (used === 0) return unknown("text_unavailable");

    const topMatches = LABELS.map((l) => ({ label: l.label, score: round((perLabelSums.get(l.label) || 0) / used) }))
      .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
    const top = topMatches[0];
    const second = topMatches[1];
    const margin = top && second ? top.score - second.score : top?.score ?? 0;

    const evidence: BusinessClassificationEvidence = {
      chunksUsed: used,
      chunkCount: chunks.length,
      aggregation: "mean_cosine_per_label_across_chunks",
      topMatches,
      chunkTopLabels,
    };

    if (!top) return unknown("classification_unavailable", evidence);
    if (top.score < MIN_TOP_SCORE || margin < MIN_MARGIN) {
      return {
        label: "unknown",
        confidenceScore: round(top.score),
        confidenceBand: "unknown",
        model: MODEL_NAME,
        method: "embedding_cosine",
        topMatches,
        evidence,
        fallbackReason: top.score < MIN_TOP_SCORE ? "insufficient_confidence" : "ambiguous_margin",
      };
    }

    const band: "high" | "medium" | "low" = top.score >= 0.5 && margin >= 0.03 ? "high" : top.score >= 0.4 ? "medium" : "low";
    return {
      label: top.label,
      confidenceScore: round(top.score),
      confidenceBand: band,
      model: MODEL_NAME,
      method: "embedding_cosine",
      topMatches,
      evidence,
    };
  } catch (e: any) {
    return unknown("model_unavailable", { chunkCount: chunks.length, chunksUsed: 0, topMatches: [], chunkTopLabels: [] });
  }
}

export const __businessClassifierInternals = {
  MODEL_ID,
  MODEL_NAME,
  CHUNK_SIZE_CHARS,
  CHUNK_OVERLAP_CHARS,
  MAX_CHUNKS,
  MIN_TOP_SCORE,
  MIN_MARGIN,
  MIN_TEXT_CHARS,
  LABELS,
  normalizeText,
  chunkTextDeterministic,
  cosineSimilarity,
};
