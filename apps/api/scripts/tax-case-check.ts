// TN-3..5 self-check for lib/tax-case.ts (no DB/server). Run from apps/api: pnpm exec tsx scripts/tax-case-check.ts
import assert from "node:assert/strict";
import { asks, saysPeriod, annexures, changed, checkRules, investigate, legalResearch, officialSource, reconcile, settleRecon, templateDraft, validateDraft, type Case } from "../src/lib/tax-case.js";

let n = 0; const ok = (name: string, fn: () => void) => { fn(); n++; console.log(`PASS  ${name}`); };
const ev = (issue: string, doc: string, verification: string, extra = {}) => ({ issue, doc, verification, availability: verification === "Missing" ? "Missing" : verification === "Verified" ? "Available" : "Partial", auto: true, ...extra });
const c: Case = { client: "ABC Technologies Pvt. Ltd.", dept: "Income Tax", section: "142(1)", period: "AY 2025-26", din: "ITBA/AST/S/142(1)/2025-26/1000123456", assignedCA: "R. Mehta", received: "2026-12-01",
  intake: { fields: { pan: { value: "AABCA1234K" } } },
  issues: [{ ask: "Explain cash deposits in bank account", action: "", status: "Open", amount: "18,40,000" }, { ask: "Furnish details of expenses claimed", action: "", status: "Open" }, { ask: "Explain why addition should not be made", action: "", status: "Open" }],
  evidence: [ev("Issue 01", "Bank statements", "Verified", { fileId: "b1", fileName: "hdfc.pdf", reason: "PAN, period, amount ₹18,40,000 found" }), ev("Issue 01", "Cash book", "Missing"),
    ev("Issue 02", "Expense ledger", "Conflicting", { fileId: "l1", fileName: "ledger.pdf", reason: "another PAN" }), ev("Issue 03", "Explanation note", "Verified", { fileId: "x1", fileName: "note.pdf" })],
  reconcile: [] };
const inv = investigate(c);
ok("investigate: partial / CA decision / legal interpretation", () => assert.deepEqual(inv.findings.map((f) => f.support), ["Partially supported", "Requires CA decision", "Requires legal interpretation"]));
ok("investigate: traced amount and CA questions", () => { assert.match(inv.findings[0].difference, /traced/); assert.ok(inv.findings[0].caQuestions.some((q) => /Cash book/.test(q))); assert.ok(inv.findings[1].caQuestions[0].startsWith("Which record")); });
ok("investigate: no evidence rows -> taxpayer clarification", () => assert.equal(investigate({ ...c, evidence: [] }).findings[0].support, "Requires taxpayer clarification"));
const rec = reconcile(c);
ok("reconcile: bank row matched, expense row needs figures", () => { assert.equal(rec.find((r) => r.issue === "Issue 01")!.result, "Matched"); assert.equal(rec.find((r) => r.issue === "Issue 02")!.result, "Needs figures"); });
ok("settleRecon: CA amount B gives a difference", () => assert.equal(settleRecon({ ...rec[0], amountB: "18,00,000" }).result, "Unmatched — ₹40,000"));
ok("reconcile keeps CA explanation", () => assert.equal(reconcile({ ...c, reconcile: [{ ...rec[0], explanation: "Sales receipts" }] })[0].explanation, "Sales receipts"));
const legal = legalResearch(c);
ok("legal: library citation always Unverified", () => { assert.equal(legal[0].provision, "Section 142(1)"); assert.equal(legal[0].status, "Unverified"); });
ok("legal: FY 2026-27 period warns about the 2025 Act", () => assert.match(legalResearch({ ...c, period: "AY 2027-28" })[0].note!, /Income-tax Act, 2025/));
ok("legal: verified item kept, not duplicated", () => { const l = legalResearch({ ...c, legal: [{ ...legal[0], status: "Verified" }] }); assert.equal(l.length, 1); assert.equal(l[0].status, "Verified"); });
ok("officialSource only https .gov.in/.nic.in", () => { assert.ok(officialSource("https://www.indiacode.nic.in/x")); assert.ok(!officialSource("http://incometax.gov.in")); assert.ok(!officialSource("https://gov.in.evil.com")); });
const cc: Case = { ...c, reconcile: rec, findings: inv.findings, strategy: { rows: inv.strategy, validatedBy: "R. Mehta" }, legal: [{ ...legal[0], status: "Verified" }] };
const ann = annexures(cc);
ok("annexures: verified files lettered + working paper; conflicting file excluded", () => { assert.deepEqual(ann.map((a) => a.letter), ["A", "B", "C"]); assert.ok(ann[2].generated); assert.ok(!ann.some((a) => a.fileId === "l1")); });
const text = templateDraft(cc, ann);
ok("template passes rule pack", () => assert.deepEqual(checkRules(text, cc).filter((x) => !x.ok), []));
const v = validateDraft(text, cc, ann);
ok("template passes validation", () => assert.deepEqual(v.checks.filter((x) => !x.ok && x.blocking), []));
ok("validation: invented amount blocked", () => assert.ok(!validateDraft(text + "\nRs. 99,999 received.", cc, ann).checks.find((x) => x.id === "amounts")!.ok));
ok("validation: unknown annexure and unverified citation blocked", () => {
  const w = validateDraft(text + "\nSee Annexure Q.\nSection 142(1) of the Income-tax Act, 1961: x", { ...cc, legal: [legal[0]] }, ann);
  assert.ok(!w.checks.find((x) => x.id === "annexures-exist")!.ok); assert.ok(!w.checks.find((x) => x.id === "citations-verified")!.ok); assert.ok(!w.ready); });
ok("validation: missing doc claimed as enclosed blocked", () => { for (const t of ["\nCash book is enclosed.", "\nSee Annexure A (Cash book)."]) assert.ok(!validateDraft(text + t, cc, ann).checks.find((x) => x.id === "no-false-enclosure")!.ok, t); });
ok("validation: strategy not validated blocks", () => assert.ok(!validateDraft(text, { ...cc, strategy: { rows: inv.strategy } }, ann).ready));
ok("changed counts lines", () => assert.deepEqual(changed("a\nb", "a\nc\nd"), { added: 2, removed: 1 }));
ok("working paper does not claim the client's reconciliation statement", () => {
  const c2: Case = { ...cc, evidence: [...cc.evidence, ev("Issue 01", "Reconciliation statement", "Missing")] };
  const t2 = templateDraft(c2, annexures(c2)); assert.ok(!/Annexure [A-Z] \(Reconciliation statement\)/.test(t2)); assert.ok(validateDraft(t2, c2, annexures(c2)).ready); });
ok("period written out in words is accepted", () => { assert.ok(saysPeriod("for the Assessment Year  2025-26", "AY 2025-26")); assert.ok(!saysPeriod("for AY 2024-25", "AY 2025-26")); });
ok("question re-typed with curly quotes still counts", () => assert.ok(asks('1. Furnish invoices for “Professional   charges”.', 'Furnish invoices for "Professional charges"')));
ok("words ending in rs are not amounts", () => assert.ok(validateDraft(text + "\nAnswers 1 and 2 follow.", cc, ann).checks.find((x) => x.id === "amounts")!.ok));
ok("unexplained reconciliation difference blocks; explanation clears it", () => {
  const diff = { ...rec[0], amountB: "18,00,000", difference: "40,000", result: "Unmatched — ₹40,000", explanation: "" };
  const c3: Case = { ...cc, reconcile: [diff, ...rec.slice(1)] }, t3 = templateDraft(c3, annexures(c3));
  assert.ok(!validateDraft(t3, c3, annexures(c3)).checks.find((x) => x.id === "recon-explained")!.ok);
  const c4: Case = { ...cc, reconcile: [{ ...diff, explanation: "Opening cash balance deposited" }, ...rec.slice(1)] };
  assert.ok(validateDraft(templateDraft(c4, annexures(c4)), c4, annexures(c4)).checks.find((x) => x.id === "recon-explained")!.ok); });
console.log(`\n${n}/${n} passed`);
