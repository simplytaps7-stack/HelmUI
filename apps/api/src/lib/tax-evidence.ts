// TN-2 (WU-04..06): which documents each issue needs, which uploaded files supply them, and how far each is verified.
import { requiredDocs } from "./tax-intake.js";

export type State = "Verified" | "Extracted, not verified" | "Incomplete" | "Conflicting" | "Missing" | "Not applicable";
export type Row = { doc: string; issue: string; availability: "Available" | "Partial" | "Missing"; verification: string; reason?: string; fileId?: string; fileName?: string; auto?: boolean };
export type Candidate = { id: string; name: string; text: string | null; readable: boolean; hash: string; createdAt: string; forNotice?: string; forDoc?: string };
export type CaseInfo = { id: string; client: string; period: string; pan?: string; gstin?: string; noticeFileId?: string | null; issues: { ask: string; amount?: string | null; expectedEvidence?: string[] }[]; evidence: Row[] };

const PAN = /\b[A-Z]{3}[PCHFATBLJG][A-Z]\d{4}[A-Z]\b/g, GSTIN = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g;
const RANK: Record<string, number> = { Verified: 0, "Extracted, not verified": 1, Incomplete: 2, Conflicting: 3 };

/** "AY 2025-26" -> the AY and its FY (2024-25) in short and long forms; "FY 2023-24" -> the FY and its AY. */
export function periodTokens(period: string) {
  const m = period.match(/(20\d{2})\s*-\s*(?:20)?\d{2}/); if (!m) return [];
  const y = +m[1], other = /^\s*AY/i.test(period) ? y - 1 : y + 1;
  return [y, other].flatMap((a) => [`${a}-${String(a + 1).slice(2)}`, `${a}-${a + 1}`]);
}
// Plurals are optional on words longer than 3 letters only, so "TDS" and "GST" stay whole.
const docRe = (doc: string) => new RegExp(doc.split(" / ").map((p) => p.trim().split(/\s+/).map((w) => { const e = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); return /^(&|and)$/i.test(w) ? "(?:&|and)" : w.length > 3 ? `${e.replace(/s$/i, "")}s?` : e; }).join("\\W*")).map((x) => `\\b${x}\\b`).join("|"), "i");

export function matchEvidence(c: CaseInfo, files: Candidate[]) {
  const tokens = periodTokens(c.period), ids = [c.pan, c.gstin].filter(Boolean) as string[];
  const nameKey = c.client.toLowerCase().replace(/\b(pvt|private|ltd|limited|llp|m\/s)\b\.?/g, "").replace(/[^a-z0-9 ]/g, " ").trim().split(/\s+/).slice(0, 2).join(" ");
  const duplicates: { fileName: string; sameAs: string }[] = [], irrelevant: { fileName: string; reason: string }[] = [];
  const seen = new Map<string, string>(), pool: (Candidate & { state: State; why: string[] })[] = [];

  for (const f of [...files].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (f.id === c.noticeFileId) continue;
    if (seen.has(f.hash)) { duplicates.push({ fileName: f.name, sameAs: seen.get(f.hash)! }); continue; }
    seen.set(f.hash, f.name);
    if (!f.readable || !f.text?.trim()) { pool.push({ ...f, state: "Incomplete", why: ["text not readable yet (still processing, or a scan that needs OCR)"] }); continue; }
    const t = f.text, why: string[] = [];
    const found = [...new Set([...(t.match(GSTIN) ?? []), ...(t.match(PAN) ?? [])])];
    const ours = found.filter((x) => ids.some((id) => x === id || x.includes(id) || id.includes(x)));
    const named = !!nameKey && t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").includes(nameKey);
    const foreign = found.filter((x) => !ours.includes(x) && !found.some((y) => y !== x && y.includes(x)));
    if (!ours.length && foreign.length && !named && f.forNotice !== c.id) { irrelevant.push({ fileName: f.name, reason: `belongs to another taxpayer (${foreign[0]})` }); continue; }
    // "2020-21", and date spans of a financial year such as "01.04.2020 to 31.03.2021" (read as 2020-21)
    const fyDates = [...t.matchAll(/\b\d{2}[.\/-]04[.\/-](20\d{2})\s*(?:to|-|–)\s*\d{2}[.\/-]03[.\/-](20\d{2})/gi)].map((m) => `${m[1]}-${m[2].slice(2)}`);
    const periods = [...new Set([...(t.match(/20\d{2}\s*-\s*(?:20)?\d{2}\b/g) ?? []).map((p) => p.replace(/\s+/g, "")), ...fyDates])];
    const inPeriod = periods.some((p) => tokens.includes(p));
    if (periods.length && !inPeriod && f.forNotice !== c.id) { irrelevant.push({ fileName: f.name, reason: `covers ${periods.slice(0, 2).join(", ")}, not ${c.period}` }); continue; }
    let state: State = "Verified";
    if (!ours.length && foreign.length) { state = "Conflicting"; why.push(`shows ${foreign[0]}, not the client's ${ids[0] ?? "PAN/GSTIN"}`); }
    else if (periods.length && !inPeriod) { state = "Conflicting"; why.push(`covers ${periods[0]}, not ${c.period}`); }
    else {
      if (!ours.length && !named) { state = "Extracted, not verified"; why.push("taxpayer not shown on the document"); }
      if (!inPeriod) { state = "Extracted, not verified"; why.push("period not stated on the document"); }
    }
    pool.push({ ...f, state, why });
  }

  const keep = new Map(c.evidence.filter((r) => r.auto && r.verification === "Not applicable").map((r) => [`${r.issue}|${r.doc}`, r]));
  const rows: Row[] = c.evidence.filter((r) => !r.auto);
  c.issues.forEach((iss, k) => {
    const issue = `Issue ${String(k + 1).padStart(2, "0")}`;
    for (const doc of iss.expectedEvidence?.length ? iss.expectedEvidence : requiredDocs(iss.ask)) {
      const na = keep.get(`${issue}|${doc}`); if (na) { rows.push(na); continue; }
      const re = docRe(doc);
      const hits = pool.filter((f) => (f.forNotice === c.id && f.forDoc === doc) || re.test(f.name) || re.test((f.text ?? "").slice(0, 400)))
        .sort((a, b) => RANK[a.state] - RANK[b.state] || b.createdAt.localeCompare(a.createdAt));
      const best = hits[0];
      if (!best) { rows.push({ doc, issue, availability: "Missing", verification: "Missing", reason: "no matching document in the client's files", auto: true }); continue; }
      const why = best.why.length ? [...best.why] : best.state === "Verified" ? ["right taxpayer and period"] : [];
      const amt = iss.amount?.replace(/,/g, "");
      if (amt && best.text && best.text.replace(/,/g, "").includes(amt)) why.push(`amount ₹${iss.amount} found`);
      if (hits.length > 1) why.push(`${hits.length - 1} other candidate(s)`);
      rows.push({ doc, issue, availability: best.state === "Verified" || best.state === "Extracted, not verified" ? "Available" : "Partial", verification: best.state,
        reason: why.join("; "), fileId: best.id, fileName: best.name, auto: true });
    }
  });
  const missing = rows.filter((r) => r.auto && ["Missing", "Incomplete", "Conflicting"].includes(r.verification));
  return { evidence: rows, report: { missing: missing.map((r) => ({ doc: r.doc, issue: r.issue, state: r.verification, reason: r.reason ?? "" })), duplicates, irrelevant } };
}

/** Plain request a CA can send the client (WU-05 step 10). */
export function requestMessage(client: string, ref: string, period: string, docs: { doc: string; issue: string }[]) {
  return [`Dear ${client},`, "", `To reply to the tax notice ${ref} (${period}) we need the following documents:`, ...docs.map((d, i) => `${i + 1}. ${d.doc} (${d.issue})`), "",
    "Please upload them using the secure link below. Make sure each document shows your name or PAN/GSTIN and the period it covers."].join("\n");
}
