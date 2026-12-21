// TN-1 self-check for lib/tax-intake.ts (no DB/server). Run from apps/api: pnpm exec tsx scripts/tax-intake-check.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extractNotice, isoDate } from "../src/lib/tax-intake.js";

const SAMPLE_142 = readFileSync(new URL("../../../payload_api/tax/sample_142_notice.txt", import.meta.url), "utf8");

const SAMPLE_GST73 = `FORM GST DRC-01
Reference No.: ZD2712260012345
Dated: 05 Dec 2026
GSTIN: 27AABCA1234K1Z5
Name of the taxpayer: ABC Technologies Pvt. Ltd.
Show cause notice under section 73 of the Central Goods and Services Tax Act, 2017
Tax period: 2023-24

(a) Input tax credit of ₹ 4,25,000 availed in GSTR-3B exceeds the credit available in GSTR-2B.
(b) Explain the difference between turnover in GSTR-1 and GSTR-3B.

You are directed to reply within 30 days from the date of this notice.
Proper Officer, State Tax`;

const today = new Date("2026-12-21T09:00:00Z");
let n = 0; const ok = (name: string, fn: () => void) => { fn(); n++; console.log(`PASS  ${name}`); };

ok("isoDate formats", () => {
  assert.equal(isoDate("12/12/2026"), "2026-12-12"); assert.equal(isoDate("05 Dec 2026"), "2026-12-05"); assert.equal(isoDate("December 5, 2026"), "2026-12-05");
  assert.equal(isoDate("2026-12-23"), "2026-12-23"); assert.equal(isoDate("31/02/2026"), null); assert.equal(isoDate("3rd January 2027"), "2027-01-03");
});
const a = extractNotice(SAMPLE_142, today);
ok("142(1): fields with line refs", () => {
  assert.equal(a.fields.din?.value, "ITBA/AST/S/142(1)/2026-27/1068824511"); assert.equal(a.fields.din?.line, 6);
  assert.equal(a.fields.pan?.value, "AABCA1234K"); assert.equal(a.fields.taxpayer?.value, "ABC Technologies Pvt. Ltd.");
  assert.equal(a.fields.section?.value, "142(1)"); assert.equal(a.fields.period?.value, "AY 2025-26");
  assert.equal(a.fields.noticeDate?.value, "2026-12-12"); assert.equal(a.fields.deadline?.value, "2026-12-23");
  assert.match(a.fields.authority?.value ?? "", /Assessing Officer|Income Tax Officer/); assert.match(a.fields.act?.value ?? "", /Income-tax Act, 1961/);
});
ok("142(1): classification", () => {
  assert.equal(a.dept, "Income Tax"); assert.equal(a.classification.template, "142(1)"); assert.equal(a.classification.category, "Information request");
  assert.equal(a.classification.daysLeft, 2); assert.equal(a.classification.urgency, "Critical");
});
ok("142(1): issues decomposed with amount, period, evidence", () => {
  assert.equal(a.issues.length, 3);
  assert.match(a.issues[0].ask, /cash deposits .* bank statements/); assert.equal(a.issues[0].amount, "18,40,000"); assert.equal(a.issues[0].line, 17);
  assert.ok(a.issues[0].expectedEvidence.includes("Bank statements")); assert.ok(a.issues[1].expectedEvidence.includes("Invoices"));
  assert.ok(a.issues[2].expectedEvidence.includes("Form 26AS")); assert.equal(a.issues[2].period, "AY 2025-26");
});
ok("142(1): clean notice has no flags", () => assert.deepEqual(a.flags, []));

const g = extractNotice(SAMPLE_GST73, today);
ok("GST 73: fields + 'within 30 days' deadline flagged for verification", () => {
  assert.equal(g.dept, "GST"); assert.equal(g.fields.gstin?.value, "27AABCA1234K1Z5"); assert.equal(g.fields.pan, undefined);
  assert.equal(g.fields.din?.value, "ZD2712260012345"); assert.equal(g.fields.section?.value, "73"); assert.equal(g.fields.period?.value, "FY 2023-24");
  assert.equal(g.fields.noticeDate?.value, "2026-12-05"); assert.equal(g.fields.deadline?.value, "2027-01-04");
  assert.ok(g.flags.some((f) => /notice date \+ 30 days/.test(f))); assert.equal(g.classification.template, "73");
  assert.equal(g.issues.length, 2); assert.equal(g.issues[0].amount, "4,25,000"); assert.ok(g.issues[0].expectedEvidence.includes("GSTR-2B"));
});
ok("risky notice: no DIN, two PANs, passed deadline, unknown section pack", () => {
  const r = extractNotice("Income-tax Act notice u/s 143(2) for AY 2024-25\nPAN AABCA1234K and AAACB5678L\nReply on or before 01/12/2026\n1. Produce books of account for audit", today);
  assert.ok(r.flags.some((f) => /No DIN/.test(f))); assert.ok(r.flags.some((f) => /More than one PAN/.test(f)));
  assert.ok(r.flags.some((f) => /already passed/.test(f))); assert.ok(r.flags.some((f) => /No rule pack for Income Tax section 143\(2\)/.test(f)));
  assert.equal(r.classification.template, null); assert.equal(r.classification.category, "Scrutiny assessment");
});
ok("empty text: everything flagged, nothing invented", () => {
  const r = extractNotice("hello", today);
  assert.deepEqual(r.fields, {}); assert.equal(r.issues.length, 0); assert.equal(r.dept, null); assert.ok(r.flags.length >= 5);
});
ok("extracted PDF markdown: page + line within the page", () => {
  const md = "<!-- source: file:f1#page=1 -->\n## Page 1\n\nNotice u/s 142(1) for AY 2025-26\nDIN: ITBA/AST/S/142(1)/2026-27/77\n\n<!-- source: file:f1#page=2 -->\n## Page 2\n\nPlease furnish on or before 23/12/2026:\n1. Explain cash deposits of Rs. 5,000 in bank";
  const r = extractNotice(md, today);
  assert.deepEqual([r.fields.din?.page, r.fields.din?.line], [1, 2]); assert.deepEqual([r.fields.deadline?.page, r.fields.deadline?.line], [2, 1]);
  assert.deepEqual([r.issues[0].page, r.issues[0].line], [2, 2]); assert.equal(r.fields.section?.value, "142(1)");
});
ok("markdown-wrapped notice reads the same (line refs kept)", () => {
  const m = extractNotice(SAMPLE_142.replace("DIN:", "**DIN:**").replace("GOVERNMENT OF INDIA", "# GOVERNMENT OF INDIA"), today);
  assert.equal(m.fields.din?.value, a.fields.din?.value); assert.equal(m.fields.din?.line, 6); assert.equal(m.issues.length, 3);
});
ok("WU-04: lists are specific to the question", () => {
  assert.deepEqual(a.issues[0].expectedEvidence, ["Bank statements", "Cash book", "Transaction explanations"]);
  assert.deepEqual(a.issues[1].expectedEvidence, ["Expense ledger", "Invoices", "Payment proofs"]);
  assert.deepEqual(g.issues[0].expectedEvidence, ["GSTR-2B", "GSTR-3B", "Purchase register", "Invoices"]);
});
console.log(`\n${n}/${n} PASS`);
