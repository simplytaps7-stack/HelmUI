import type { Notice } from './rules';

const ev = (doc: string, issue: string, availability: 'Available' | 'Partial' | 'Missing', verification: string) => ({ doc, issue, availability, verification });

// Sample cases from the approved design; replaced by registered notices once the tax API exists.
export const SEED: Notice[] = [
  {
    id: 'NTC-2026-0148', client: 'ABC Technologies Pvt. Ltd.', dept: 'Income Tax', section: '142(1)', title: 'Information request — business expenses & bank transactions',
    received: '12 Dec 2026', deadline: '2026-12-23', priority: 'Critical', status: 'Investigation', din: 'ITBA/AST/S/142(1)/2026-27/1068824511', period: 'AY 2025-26', assignedCA: 'Arjun Sharma',
    issues: [
      { ask: 'Explain bank deposits', action: 'Deposits are business receipts from customers, traced to sales invoices and the bank statement', status: 'In progress' },
      { ask: 'Verify business expenses', action: 'Expenses are supported by the expense ledger and vendor invoices', status: 'Evidence gap' },
      { ask: 'Income reconciliation', action: 'Income in the return is reconciled with AIS and the books of account', status: 'Not started' },
    ],
    evidence: [ev('Bank statement · Apr–Mar', 'Issue 01', 'Available', 'Needs review'), ev('Expense ledger', 'Issue 02', 'Available', 'Extracted'), ev('Vendor invoices', 'Issue 02', 'Partial', '2 missing')],
    reconcile: [{ particular: 'Expense ledger', amount: '₹18,50,000', result: 'Source ledger identified' }, { particular: 'Bank payments', amount: '₹16,00,000', result: 'Matching in progress' }, { particular: 'Invoices available', amount: '₹14,00,000', result: 'Partial support' }],
    timeline: [{ at: '2026-12-21T09:52:00Z', text: 'Notice extraction completed' }, { at: '2026-12-12T10:00:00Z', text: 'Notice uploaded' }],
  },
  {
    id: 'NTC-2026-0142', client: 'Mehta & Kumar LLP', dept: 'GST', section: '73', title: 'Show cause notice — short payment of tax on outward supplies',
    received: '08 Dec 2026', deadline: '2026-12-26', priority: 'High', status: 'Evidence review', din: 'ZD2712260098765', period: 'FY 2022-23', assignedCA: 'Arjun Sharma',
    issues: [
      { ask: 'Difference between GSTR-1 and GSTR-3B', action: 'The difference arises from credit notes reported in GSTR-1 in the following period', status: 'In progress' },
      { ask: 'Excess input tax credit compared with GSTR-2B', action: 'Credit claimed relates to invoices uploaded late by suppliers and now reflected in GSTR-2B', status: 'Evidence gap' },
    ],
    evidence: [ev('GSTR-1 and GSTR-3B returns', 'Issue 01', 'Available', 'Verified'), ev('Credit note register', 'Issue 01', 'Available', 'Extracted'), ev('Supplier confirmations', 'Issue 02', 'Missing', 'Requested')],
    reconcile: [{ particular: 'Tax as per GSTR-1', amount: '₹42,10,000', result: 'Matched to books' }, { particular: 'Tax as per GSTR-3B', amount: '₹39,85,000', result: 'Credit notes explain ₹2,25,000' }],
    timeline: [{ at: '2026-12-21T09:36:00Z', text: '3 evidence gaps identified' }],
  },
  {
    id: 'NTC-2026-0139', client: 'Shreeji Papers', dept: 'Income Tax', section: '143(1)(a)', title: 'Proposed adjustment — TDS credit mismatch',
    received: '05 Dec 2026', deadline: '2026-12-28', priority: 'High', status: 'Drafting', din: 'CPC/2526/A1/543219876', period: 'AY 2025-26', assignedCA: 'Arjun Sharma',
    issues: [{ ask: 'Mismatch in TDS credit claimed', action: 'TDS claimed matches the deductor entries; the difference is a deductor filing correction', status: 'In progress' }],
    evidence: [ev('Form 26AS', 'Issue 01', 'Available', 'Verified'), ev('TDS certificates (Form 16A)', 'Issue 01', 'Available', 'Verified')],
    reconcile: [{ particular: 'TDS as per return', amount: '₹3,40,000', result: 'Claimed' }, { particular: 'TDS as per 26AS', amount: '₹3,40,000', result: 'Matches after correction' }],
    timeline: [{ at: '2026-12-21T09:00:00Z', text: 'Response draft updated' }],
  },
  {
    id: 'NTC-2026-0134', client: 'Northstar Retail Pvt. Ltd.', dept: 'GST', section: '16', title: 'Input tax credit eligibility query',
    received: '02 Dec 2026', deadline: '2027-01-04', priority: 'Normal', status: 'Pending documents', period: 'FY 2023-24', assignedCA: 'Arjun Sharma',
    issues: [{ ask: 'Eligibility of input tax credit on purchases', action: 'Credit relates to tax invoices held, goods received and suppliers paid within 180 days', status: 'Evidence gap' }],
    evidence: [ev('Purchase register', 'Issue 01', 'Available', 'Extracted'), ev('GSTR-2B statements', 'Issue 01', 'Available', 'Verified'), ev('Payment proofs to suppliers', 'Issue 01', 'Partial', 'Partly matched')],
    reconcile: [{ particular: 'ITC as per GSTR-3B', amount: '₹8,60,000', result: 'Claimed' }, { particular: 'ITC as per GSTR-2B', amount: '₹8,60,000', result: 'Matches' }],
    timeline: [{ at: '2026-12-20T12:00:00Z', text: 'Notice registered — DIN not yet captured' }],
  },
  {
    id: 'NTC-2026-0128', client: 'Vardhan Realty', dept: 'Income Tax', section: '148A(b)', title: 'Show cause before reopening — property sale consideration',
    received: '28 Nov 2026', deadline: '2027-01-08', priority: 'Normal', status: 'Investigation', din: 'ITBA/AST/F/148A(b)/2026-27/1067711230', period: 'AY 2021-22', assignedCA: 'Arjun Sharma',
    issues: [{ ask: 'Sale consideration of immovable property', action: 'The sale was reported in the return as capital gains, with stamp duty value applied under Section 50C', status: 'In progress' }],
    evidence: [ev('Sale deed', 'Issue 01', 'Available', 'Verified'), ev('Return of income and computation', 'Issue 01', 'Available', 'Verified')],
    reconcile: [{ particular: 'Sale consideration in deed', amount: '₹1,20,00,000', result: 'Reported in return' }],
    timeline: [{ at: '2026-12-19T08:00:00Z', text: 'Notice registered' }],
  },
];
