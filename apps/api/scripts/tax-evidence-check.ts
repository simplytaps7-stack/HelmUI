// TN-2 self-check for lib/tax-evidence.ts (no DB/server). Run from apps/api: pnpm exec tsx scripts/tax-evidence-check.ts
import assert from "node:assert/strict";
import { matchEvidence, periodTokens, requestMessage, type Candidate } from "../src/lib/tax-evidence.js";

let n = 0; const ok = (name: string, fn: () => void) => { fn(); n++; console.log(`PASS  ${name}`); };
const c = { id: "txn_1", client: "ABC Technologies Pvt. Ltd.", period: "AY 2025-26", pan: "AABCA1234K", noticeFileId: "file_notice",
  issues: [{ ask: "Explain cash deposits of Rs. 18,40,000 in bank", amount: "18,40,000", expectedEvidence: ["Bank statements", "Cash book"] }, { ask: "Furnish purchase invoices for expenditure" }],
  evidence: [{ doc: "Original notice (n.txt)", issue: "All", availability: "Available" as const, verification: "Uploaded" }] };
const f = (id: string, name: string, text: string | null, extra: Partial<Candidate> = {}): Candidate => ({ id, name, text, readable: text !== null, hash: id, createdAt: `2026-12-1${id.length % 9}T00:00:00Z`, ...extra });
const files = [
  f("file_notice", "notice.txt", "Notice u/s 142(1) PAN AABCA1234K AY 2025-26"),
  f("b1", "HDFC bank statement Apr24-Mar25.pdf", "Statement of account\nABC Technologies Pvt Ltd PAN AABCA1234K\nFY 2024-25\nCash deposit 18,40,000"),
  f("b2", "bank statement other client.pdf", "Statement\nPAN AAACB5678L XYZ Traders FY 2024-25"),
  f("b3", "Bank statement 2021.pdf", "ABC Technologies AABCA1234K FY 2020-21"),
  f("b4", "copy of HDFC bank statement.pdf", "x", { hash: "b1" }),
  f("cb", "Cash book.xlsx", null),
  f("inv", "Purchase invoices.pdf", "Tax invoice to ABC Technologies Pvt Ltd"),
  f("led", "Expense ledger.pdf", "Ledger PAN AABCA1235Z FY 2024-25 ABC Technologies"),
  f("pp", "IMG_2041.jpg", "Payment voucher ABC Technologies FY 2024-25", { forNotice: "txn_1", forDoc: "Payment proofs" }),
];
const r = matchEvidence(c, files);
const row = (issue: string, doc: string) => r.evidence.find((x) => x.issue === issue && x.doc === doc)!;
ok("period tokens: AY <-> FY", () => assert.deepEqual(periodTokens("AY 2025-26"), ["2025-26", "2025-2026", "2024-25", "2024-2025"]));
ok("Verified: right taxpayer + period, amount found", () => { const x = row("Issue 01", "Bank statements"); assert.equal(x.verification, "Verified"); assert.equal(x.fileId, "b1"); assert.match(x.reason!, /amount ₹18,40,000 found/); assert.equal(x.availability, "Available"); });
ok("other client's and wrong-year files are irrelevant, not attached", () => { assert.ok(r.report.irrelevant.some((i) => /another taxpayer \(AAACB5678L\)/.test(i.reason))); assert.ok(r.report.irrelevant.some((i) => /2020-21/.test(i.reason))); });
ok("duplicate detected", () => assert.deepEqual(r.report.duplicates, [{ fileName: "copy of HDFC bank statement.pdf", sameAs: "HDFC bank statement Apr24-Mar25.pdf" }]));
ok("unreadable file -> Incomplete (Partial)", () => { const x = row("Issue 01", "Cash book"); assert.equal(x.verification, "Incomplete"); assert.equal(x.availability, "Partial"); });
ok("no period on document -> Extracted, not verified", () => { const x = row("Issue 02", "Invoices"); assert.equal(x.verification, "Extracted, not verified"); assert.match(x.reason!, /period not stated/); });
ok("client's name but another PAN -> Conflicting", () => { const x = row("Issue 02", "Expense ledger"); assert.equal(x.verification, "Conflicting"); assert.match(x.reason!, /AABCA1235Z/); });
ok("client upload counts for its requested doc", () => assert.equal(row("Issue 02", "Payment proofs").fileId, "pp"));
ok("WU-04 list from the question when TN-1 gave none", () => assert.deepEqual(r.evidence.filter((x) => x.issue === "Issue 02").map((x) => x.doc), ["Expense ledger", "Invoices", "Payment proofs"]));
ok("manual rows kept, notice file never used as evidence", () => { assert.equal(r.evidence[0].doc, "Original notice (n.txt)"); assert.ok(!r.evidence.some((x) => x.fileId === "file_notice")); });
ok("missing report lists Incomplete + Conflicting", () => assert.deepEqual(r.report.missing.map((m) => m.doc).sort(), ["Cash book", "Expense ledger"]));
ok("Not applicable set by the CA survives a re-run", () => {
  const again = matchEvidence({ ...c, evidence: r.evidence.map((x) => x.doc === "Cash book" ? { ...x, verification: "Not applicable", availability: "Available" as const, reason: "CA: no cash book kept" } : x) }, files);
  assert.equal(again.evidence.find((x) => x.doc === "Cash book")!.verification, "Not applicable"); assert.ok(!again.report.missing.some((m) => m.doc === "Cash book"));
});
ok("nothing uploaded -> every doc Missing", () => { const e = matchEvidence(c, []); assert.ok(e.evidence.filter((x) => x.auto).every((x) => x.verification === "Missing")); assert.equal(e.report.missing.length, 5); });
ok("request message lists the documents", () => assert.match(requestMessage("ABC", "NTC-1", "AY 2025-26", [{ doc: "Cash book", issue: "Issue 01" }]), /1\. Cash book \(Issue 01\)/));
console.log(`\n${n}/${n} PASS`);
