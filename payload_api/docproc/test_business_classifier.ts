// Labelled self-check for apps/api/src/lib/business-document-classifier.ts.
// Run: pnpm --filter @helm/api exec tsx ../../payload_api/docproc/test_business_classifier.ts
import assert from "node:assert/strict";
import { classifyBusinessDocumentText, businessClassificationUnavailable } from "../../apps/api/src/lib/business-document-classifier.ts";

const cases: [string, string, string][] = [
  ["invoice", "invoice", "TAX INVOICE\n\nInvoice Number: INV-2026-0091\n\nTotal Amount Due: 1050.00 AED"],
  ["invoice", "invoice (table)", "Invoice No 44 Bill To Acme Ltd Item Description Qty Unit Price Amount Subtotal 900 VAT 5% Total 945 Payment Terms Net 30"],
  ["bank_statement", "bank statement", "Statement of Account. Account Number 123456. Statement Period 01-11-2026 to 30-11-2026. Opening Balance 10,000. Date Narration Debit Credit Balance. NEFT transfer. Closing Balance 9,000"],
  ["gst_return", "GSTR-3B", "GSTR-3B Return Period Nov 2026 GSTIN 29ABCDE1234F1Z5 Outward taxable supplies Input Tax Credit IGST CGST SGST Cess Tax liability ARN"],
  ["itr", "ITR acknowledgement", "INDIAN INCOME TAX RETURN ACKNOWLEDGEMENT ITR-1 Assessment Year 2026-27 PAN ABCDE1234F Gross Total Income Deductions under Chapter VI-A 80C Total Income Tax Payable Refund TDS"],
  ["balance_sheet", "balance sheet", "Balance Sheet as at 31 March 2026. Equity and Liabilities: Share Capital, Reserves and Surplus, Borrowings, Trade Payables. Assets: Property Plant and Equipment, Inventories, Trade Receivables, Cash and Cash Equivalents. Total Assets"],
  ["ledger", "general ledger", "General Ledger - Account Head: Office Expenses. Date Particulars Voucher Type Voucher No Debit Credit Balance. Opening Balance b/f. Journal entry. Carried forward"],
  ["audit_report", "auditor's report", "INDEPENDENT AUDITOR'S REPORT. Opinion: the financial statements give a true and fair view. Basis for Opinion: we conducted our audit in accordance with Standards on Auditing. Key Audit Matters. Chartered Accountants UDIN"],
  ["unknown", "unrelated text", "The quick brown fox jumps over the lazy dog while the band plays a song in the park."],
];

async function main() {
  let pass = 0;
  for (const [want, name, text] of cases) {
    const r = await classifyBusinessDocumentText(text);
    assert.equal(r.label, want, `${name}: got ${r.label} ${JSON.stringify(r.topMatches)}`);
    if (want !== "unknown") assert.ok(r.evidence.length > 0, `${name}: expected evidence terms`);
    pass++; console.log(`PASS ${name} -> ${r.label} (${r.confidenceScore}, ${r.confidenceBand})`);
  }
  const empty = await classifyBusinessDocumentText("   ");
  assert.equal(empty.label, "unknown"); assert.equal(empty.fallbackReason, "text_unavailable");
  pass++; console.log("PASS empty text fails closed");
  const long = await classifyBusinessDocumentText("lorem ipsum ".repeat(1000) + " Bank Statement Opening Balance Closing Balance Debit Credit Account Number");
  assert.equal(long.label, "bank_statement", "evidence past the first chunk is not truncated away");
  pass++; console.log("PASS long document is chunked, not truncated");
  assert.equal(businessClassificationUnavailable("model_unavailable").label, "unknown");
  pass++; console.log("PASS unavailable helper");
  console.log(`\n${pass} PASS`);
}
main().catch(e => { console.error(e); process.exit(1); });
