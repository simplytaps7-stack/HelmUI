// Judge demo guide: the 16 stages of the Section 142(1) information-request workflow, on the real MPS Infotecnics notice.
import { DEMO_NOTICE } from './demoNotice';

type Stage = { n: number; title: string; does: string; where: string; tab?: string; page?: string; loadNotice?: boolean; see: string };

const STAGES: Stage[] = [
  { n: 1, title: 'Notice intake and registration', does: 'Helm reads the notice (DIN, PAN, assessment year, section, deadline) and asks the CA to confirm the taxpayer, the notice and the dates before the case is registered.', where: 'Load the demo notice, then press Read notice and Register', loadNotice: true, see: 'DIN ITBA/AST/F/142(1)/2026-27/1091283052, PAN AAACV4805B, AY 2021-22, deadline 3 Aug 2026 flagged as already passed.' },
  { n: 2, title: 'Interpretation and the 11 requests', does: 'Every numbered request is extracted with its own points: 9 has i to vi, 11 has i to iii and a, b.', where: 'Case screen, Issues & questions', page: 'case', tab: 'issues', see: 'Exactly 11 requests, in the notice order. The cover letter lines are not counted as requests.' },
  { n: 3, title: 'Documents needed for each request', does: 'Each request is mapped to the documents the Assessing Officer expects (for example the SEBI penalty order and payment proof for request 11).', where: 'Case screen, Documents & evidence', page: 'case', tab: 'evidence', see: 'A document list per request, with the request it serves.' },
  { n: 4, title: 'Client documents retrieved', does: 'Files the client has already sent are matched to a request by name and content, and checked against the company PAN and the period.', where: 'Documents & evidence (uploaded files are matched automatically)', page: 'case', tab: 'evidence', see: 'Bank statements and final accounts for FY 2020-21 matched and verified (sample files).' },
  { n: 5, title: 'Missing documents and client requests', does: 'Helm lists what is still missing and creates a secure upload link for the client. The link is shown to the CA; Helm does not send it.', where: 'Documents & evidence, Upload links', page: 'case', tab: 'evidence', see: 'Upload link created and marked as not sent.' },
  { n: 6, title: 'Evidence verification', does: 'Each file is marked Verified, Extracted (not verified), Incomplete, Conflicting or Missing. A file of another company is never used.', where: 'Documents & evidence', page: 'case', tab: 'evidence', see: 'A party-wise receipts file with another company PAN is flagged, not used.' },
  { n: 7, title: 'Business and income (Q1 and Q2)', does: 'Helm checks the business note and the total income computation against the filed return.', where: 'Issues & questions, Reconciliation', page: 'case', tab: 'issues', see: 'Missing items listed as to be furnished; nothing assumed.' },
  { n: 8, title: 'Financial statements and expenses (Q4 and Q5)', does: 'Helm checks the final accounts, the expense ledgers and the TDS details.', where: 'Issues & questions', page: 'case', tab: 'issues', see: 'Documents needed for each expense head and TDS return.' },
  { n: 9, title: 'Bank accounts and transactions (Q3)', does: 'The reconciliation tab sets the figures in the notice against the figures in the records. The CA explains any difference; Helm does not treat an unmatched item as income.', where: 'Reconciliation', page: 'case', tab: 'reconcile', see: 'Differences shown for the CA to explain.' },
  { n: 10, title: 'Party-wise receipts (Q6)', does: 'Receipts are grouped by the party that paid, with the TDS sections (194JB, 194C, 194J, 194JA).', where: 'Documents & evidence', page: 'case', tab: 'evidence', see: 'Receipts file of another company flagged as conflicting.' },
  { n: 11, title: 'Unsecured loans (Q7)', does: 'Lender confirmations, PAN, creditworthiness and ledgers are requested for each loan, including loans repaid in the year.', where: 'Documents & evidence', page: 'case', tab: 'evidence', see: 'Lender confirmations and ledgers listed as missing until received.' },
  { n: 12, title: 'Debtors and creditors (Q8)', does: 'Debtor and creditor lists, party ledgers and balance confirmations are requested.', where: 'Issues & questions', page: 'case', tab: 'issues', see: 'Lists requested; balances are not assumed.' },
  { n: 13, title: 'Foreign remittances (Q9 and Q10)', does: 'Each remittance needs remitter name, address, PAN or TIN, country, purpose, date, amount and the receiving account. Q10 needs the foreign customer ledgers.', where: 'Issues & questions', page: 'case', tab: 'issues', see: 'Q9 points i to vi and Q10 ledgers each listed.' },
  { n: 14, title: 'SEBI penalty (Q11)', does: 'The request asks for the SEBI order, the payment proof, the penalty and interest ledger, and whether the liability crystallised. Documents for it are listed per request.', where: 'Issues & questions', page: 'case', tab: 'issues', see: 'Documents listed. The notice quotes Note 22 from A.Y. 2025-26, not the notice year: the CA must check it (Helm does not flag this automatically yet).' },
  { n: 15, title: 'Point-wise reply and annexures', does: 'Helm drafts the covering letter and the answer to each request, cites only the annexures that exist, and runs the rule checks. A CA rejection goes back to Helm with a task, and Helm writes a new version.', where: 'Response draft', page: 'case', tab: 'draft', see: 'Version 1, then version 2 after the CA task. Letter names the DIN and taxpayer.' },
  { n: 16, title: 'Validation, CA approval and submission', does: 'The CA approves the exact text. Any change after approval removes the approval. A submission is recorded only with the acknowledgement number from the e-Proceedings portal.', where: 'Review & approval, then Submission & follow-up', page: 'case', tab: 'approval', see: 'Submission refused without an acknowledgement; recorded with one; follow-up date set.' },
];

export default function DemoGuide(props: { hasCase: boolean; caseRef?: string; onLoadNotice: () => void; openCase: (tab: string) => void; openPage: (p: string) => void }) {
  const { hasCase, caseRef, onLoadNotice, openCase, openPage } = props;
  return (
    <section className="tx-page tx-active" aria-label="Judge demo guide">
      <div className="tx-pagehead"><div><div className="tx-eyebrow">Judge demo</div><h1>Section 142(1) notice, end to end</h1>
        <p>One real Income Tax notice to MPS Infotecnics Limited (AY 2021-22) with 11 information requests. Follow the 16 stages in order. The client documents are sample files for testing, and the reply is never filed without the CA's approval.</p></div></div>
      <div className="tx-panel" style={{ padding: 14, marginBottom: 12 }}>
        <b>Start here</b>
        <ol style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          <li>Press <b>Load the demo notice</b>. Helm reads the notice; confirm the three checks and register the case.</li>
          <li>Go through stages 2 to 16. Each button opens the screen for that stage.</li>
        </ol>
        <div style={{ marginTop: 10 }}><button className="tx-btn tx-primary" onClick={onLoadNotice} data-demo-notice="">Load the demo notice</button>
          {' '}<span className="tx-sub">{hasCase ? `Open case: ${caseRef}` : 'No case yet: load the notice first (stage 1).'}</span></div>
        <small className="tx-sub" style={{ display: 'block', marginTop: 8 }}>Known limits: the notice's due date (3 Aug 2026) has passed, so Helm flags it and an adjournment is needed. The AI reply can take a few minutes. Sample documents are labelled SAMPLE.</small>
      </div>
      <div className="tx-panel" style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: 980, borderCollapse: 'collapse', fontSize: 13 }} aria-label="16 stages">
          <thead><tr><th style={{ textAlign: 'left', padding: 8 }}>#</th><th style={{ textAlign: 'left', padding: 8 }}>Stage</th><th style={{ textAlign: 'left', padding: 8 }}>What Helm does</th><th style={{ textAlign: 'left', padding: 8 }}>Go to</th><th style={{ textAlign: 'left', padding: 8 }}>What you should see</th></tr></thead>
          <tbody>{STAGES.map((s) => (
            <tr key={s.n} style={{ borderTop: '1px solid #e5e0d6', verticalAlign: 'top' }}>
              <td style={{ padding: 8 }}>{s.n}</td><td style={{ padding: 8 }}><b>{s.title}</b></td><td style={{ padding: 8 }}>{s.does}</td>
              <td style={{ padding: 8 }}>{s.loadNotice ? <button className="tx-btn" onClick={onLoadNotice}>{s.where}</button> : hasCase && s.page ? <button className="tx-btn" onClick={() => openCase(s.tab || 'overview')}>{s.where}</button> : <span className="tx-sub">{s.where}</span>}</td>
              <td style={{ padding: 8 }}>{s.see}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <p className="tx-sub" style={{ marginTop: 10 }}>Demo files for testing: {DEMO_NOTICE.length.toLocaleString('en-IN')} characters of notice text. Stages 7 to 14 are handled by the same investigation as the other requests, grouped by request; the CA reviews every answer.</p>
      <button className="tx-textlink" onClick={() => openPage('dashboard')}>← Back to Notice & Response</button>
    </section>
  );
}
