import assert from "node:assert/strict";
import { classifyBusinessDocumentText, chunkTextDeterministic, __businessClassifierInternals as I } from "../../apps/api/src/lib/business-document-classifier.ts";

type Sample = { name: string; expected: string; text: string; kind: "realistic"|"confusable"|"ambiguous"|"unrelated"|"same_type_other_format"|"long" };

const samples: Sample[] = [
  { name:"invoice_realistic", expected:"invoice", kind:"realistic", text:`TAX INVOICE
Invoice Number: INV-2026-001
Invoice Date: 2026-12-01
Due Date: 2026-12-31
Seller: Acme Supplies LLC
Buyer: Blue Nile Trading
Item  Description              Qty  Unit Price  Amount
1     Consulting services       2    500.00     1000.00
Subtotal 1000.00
GST/VAT 5% 50.00
Total Amount Due 1050.00
Payment terms: Net 30 days.` },
  { name:"bank_statement_realistic", expected:"bank_statement", kind:"realistic", text:`BANK ACCOUNT STATEMENT
Bank Name: Example Bank
Account Holder: John Smith
Account Number: 123456789
Statement Period: 01-Nov-2026 to 30-Nov-2026
Opening Balance: 10,000.00
Date       Description           Debit     Credit    Balance
2026-11-02 Salary credit                   5000.00   15000.00
2026-11-05 ATM withdrawal        200.00              14800.00
2026-11-10 Utility payment       150.00              14650.00
Closing Balance: 14,650.00` },
  { name:"gst_return_realistic", expected:"gst_return", kind:"realistic", text:`GST RETURN FILING SUMMARY
Form: GSTR-3B
GSTIN: 27ABCDE1234F1Z5
Tax Period: November 2026
Outward taxable supplies: 200,000.00
Inward supplies liable to reverse charge: 0.00
Input Tax Credit (ITC) available: IGST 5,000 CGST 4,000 SGST 4,000
Tax liability: IGST 8,000 CGST 6,000 SGST 6,000
Net tax payable: 7,000
Return filed electronically.` },
  { name:"itr_realistic", expected:"itr", kind:"realistic", text:`INCOME TAX RETURN
ITR Form: ITR-2
Assessment Year: 2026-27
PAN: ABCDE1234F
Taxpayer Name: Jane Doe
Income from salary: 1,200,000
Income from house property: 0
Income from capital gains: 50,000
Deductions under Chapter VI-A: 150,000
Total taxable income: 1,100,000
Tax payable: 142,500
Refund claimed: 0
Verification: I hereby verify that the information given in this return is correct.` },
  { name:"balance_sheet_realistic", expected:"balance_sheet", kind:"realistic", text:`BALANCE SHEET (Statement of Financial Position)
As at 31 March 2026
Assets
Current assets: Cash 50,000 Accounts receivable 30,000 Inventory 20,000 Total current assets 100,000
Non-current assets: Property plant and equipment 200,000
Total Assets 300,000
Liabilities
Current liabilities: Accounts payable 40,000
Long term liabilities: Bank loan 100,000
Total Liabilities 140,000
Shareholders Equity: Share capital 100,000 Retained earnings 60,000 Total Equity 160,000
Total Liabilities and Equity 300,000` },
  { name:"ledger_realistic", expected:"ledger", kind:"realistic", text:`GENERAL LEDGER ACCOUNT
Account Name: Accounts Receivable
Account Code: 1200
Date       Particulars         Voucher No   Debit     Credit    Balance
2026-11-01 Opening balance                            0.00      10000.00 Dr
2026-11-05 Sales invoice 1001   V-101       5000.00             15000.00 Dr
2026-11-10 Cash received        V-155                 3000.00   12000.00 Dr
2026-11-30 Closing balance                            12000.00 Dr` },
  { name:"audit_report_realistic", expected:"audit_report", kind:"realistic", text:`INDEPENDENT AUDITOR'S REPORT
To the Members of XYZ Limited
Opinion
We have audited the financial statements of XYZ Limited, which comprise the balance sheet and statement of profit and loss. In our opinion, the accompanying financial statements give a true and fair view.
Basis for Opinion
We conducted our audit in accordance with Standards on Auditing. We are independent of the entity.
Responsibilities of Management
Management is responsible for preparation of the financial statements.
Auditor's Responsibilities
Our objectives are to obtain reasonable assurance whether the financial statements are free from material misstatement.
Signed,
ABC & Associates, Chartered Accountants` },

  // confusable / similar
  { name:"invoice_vs_ledger_confusable", expected:"invoice", kind:"confusable", text:`Invoice INV-88 Date 2026-12-10 Customer: Delta Co. Description: Office chairs Qty 10 Unit price 200 Amount 2000 Tax 100 Total due 2100. Please pay by due date.` },
  { name:"balance_sheet_vs_audit_confusable", expected:"balance_sheet", kind:"confusable", text:`Statement of Financial Position as at December 31, 2026. Current assets 50000, fixed assets 150000, total assets 200000. Current liabilities 30000, long term debt 70000, equity 100000. Total liabilities and equity 200000.` },

  // same type across formats (content same meaning)
  { name:"invoice_as_json_text", expected:"invoice", kind:"same_type_other_format", text:`{"document":"invoice","invoice_number":"INV-55","date":"2026-12-01","seller":"A Corp","buyer":"B Corp","items":[{"description":"Service","qty":1,"unit_price":300,"amount":300}],"subtotal":300,"tax":15,"total_amount_due":315,"payment_terms":"Due on receipt"}` },
  { name:"bank_statement_as_markdown", expected:"bank_statement", kind:"same_type_other_format", text:`# Account Statement
Account holder: Sam Lee
Account number: 998877
Opening balance: 2000
| Date | Description | Debit | Credit | Balance |
| 2026-12-01 | Deposit | | 500 | 2500 |
| 2026-12-02 | Card purchase | 100 | | 2400 |
Closing balance: 2400` },
  { name:"ledger_as_txt", expected:"ledger", kind:"same_type_other_format", text:`Ledger Account: Cash
Date  Particulars  Voucher  Debit  Credit  Balance
2026-12-01 Opening balance - - 1000
2026-12-02 Sales V1 500 - 1500
2026-12-03 Rent V2 - 200 1300
Closing balance 1300` },

  // ambiguous / multi-document
  { name:"ambiguous_invoice_and_statement_mix", expected:"unknown", kind:"ambiguous", text:`Invoice 123 total due 500. Account statement opening balance 1000 closing balance 800 debit credit transaction date. Please see attached ledger and audit report notes.` },

  // unrelated
  { name:"unrelated_recipe", expected:"unknown", kind:"unrelated", text:`Chocolate cake recipe. Preheat oven to 180C. Mix flour, sugar, eggs and butter. Bake for 30 minutes. Serve with strawberries.` },
  { name:"unrelated_meeting_notes", expected:"unknown", kind:"unrelated", text:`Meeting notes: We discussed project timeline, vacation plans, and office painting. Action item: buy coffee.` },
];

async function main() {
  const results: any[] = [];
  let pass = 0; let fail = 0;
  for (const s of samples) {
    const r = await classifyBusinessDocumentText(s.text);
    const ok = r.label === s.expected;
    results.push({ name: s.name, kind: s.kind, expected: s.expected, got: r.label, score: r.confidenceScore, reason: r.fallbackReason, top: r.topMatches.slice(0,3), chunks: r.evidence.chunksUsed + "/" + r.evidence.chunkCount, ok });
    if (ok) pass++; else fail++;
    console.log(`${ok ? "PASS" : "FAIL"} ${s.name} expected=${s.expected} got=${r.label} score=${r.confidenceScore} reason=${r.fallbackReason || ""} top=${r.topMatches.slice(0,2).map(x=>x.label+":"+x.score).join(",")}`);
  }

  // long-document chunking evidence (no silent truncation)
  const longInvoice = ("Invoice number INV-LONG Total amount due 999. Line item service qty 1 price 999 subtotal 999 tax 0. ".repeat(200)) + "\nPayment terms net 30. Seller A. Buyer B.";
  const chunks = chunkTextDeterministic(longInvoice);
  const longRes = await classifyBusinessDocumentText(longInvoice);
  const chunkOk = chunks.length > 1 && longRes.evidence.chunkCount > 1 && longRes.evidence.chunksUsed > 1;
  console.log(`${chunkOk ? "PASS" : "FAIL"} long_document_chunking chunks=${chunks.length} used=${longRes.evidence.chunksUsed}/${longRes.evidence.chunkCount} label=${longRes.label}`);
  if (chunkOk) pass++; else fail++;

  // empty text / model unavailable simulation path
  const empty = await classifyBusinessDocumentText("   ");
  const emptyOk = empty.label === "unknown" && empty.fallbackReason === "text_unavailable";
  console.log(`${emptyOk ? "PASS" : "FAIL"} empty_text_unknown reason=${empty.fallbackReason}`);
  if (emptyOk) pass++; else fail++;

  // score distributions summary
  const byLabel = new Map<string, number[]>();
  for (const r of results) { const arr = byLabel.get(r.expected) || []; arr.push(r.score); byLabel.set(r.expected, arr); }
  const summary = [...byLabel.entries()].map(([k,v]) => ({ label:k, n:v.length, min:Math.min(...v), max:Math.max(...v), avg:+(v.reduce((a,b)=>a+b,0)/v.length).toFixed(4) }));
  console.log("SUMMARY " + JSON.stringify(summary));
  console.log(`TOTAL pass=${pass} fail=${fail}`);
  if (fail > 0) process.exit(1);
}
main().catch(e => { console.error(e); process.exit(1); });
