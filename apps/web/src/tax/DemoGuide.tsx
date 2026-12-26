// Judge demo: the Section 142(1) workflow on the real MPS Infotecnics notice. Every button runs the existing playbooks (NR1 to NR7); statuses come from the live case.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { askHelm } from './Operations';
import { DEMO_DOCS, DEMO_NOTICE } from './demoNotice';

type Ev = { doc: string; verification: string; fileName?: string; reason?: string };
export type DemoCase = { id: string; ref: string; status: string; evidence?: Ev[] };
const DIN = 'ITBA/AST/F/142(1)/2026-27/1091283052';
export const demoCase = (list: (DemoCase & { din?: string })[]) => list.find((n) => n.din?.startsWith(DIN));

const TASK = 'request 10 needs the foreign customer ledger only; request 11 must state the payment position';
const EXCEPTION = 'documents not yet received from the client are listed as to be furnished';
const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

type Run = { code: string; title: string; stages: string; command?: (ref: string) => string; act?: 'docs'; ca: string; see: string };
const RUNS: Run[] = [
  { code: 'NR1', title: 'Read and register the notice', stages: '1, 2', command: () => `run NR1\n${DEMO_NOTICE.replace(/\n\s*\n\s*\n/g, '\n\n')}`, ca: 'Confirm taxpayer, notice and dates', see: '11 requests, PAN AAACV4805B, AY 2021-22. The due date, 3 Aug 2026, is flagged as passed.' },
  { code: 'NR2', title: 'Request the missing documents', stages: '3, 5', command: (r) => `run NR2 ${r}`, ca: 'Approve the document request', see: 'A client upload link. Helm shows the link; the CA sends it.' },
  { code: 'Docs', title: 'Submit the 13 sample documents and verify them', stages: '4, 6', act: 'docs', ca: 'None', see: '11 files usable. The other company\'s receipts and the FY 2025-26 accounts are rejected.' },
  { code: 'NR3', title: 'Investigate each request and draft the reply', stages: '7 to 15', command: (r) => `run NR3 ${r}`, ca: 'Approve the response strategy', see: 'A finding per request, then draft version 1. With a real AI model this takes minutes.' },
  { code: 'NR5', title: 'CA rejects the draft with a task', stages: '15', command: (r) => `run NR5 ${r} task: ${TASK}`, ca: 'Confirm the task', see: 'Draft version 2. Version 1 stays in the history.' },
  { code: 'NR4', title: 'CA approves the exact text', stages: '16', command: (r) => `run NR4 ${r} exception: ${EXCEPTION}`, ca: 'Approve the reply', see: 'Status Approved. Any later edit removes the approval.' },
  { code: 'NR6', title: 'Try to record a submission with no acknowledgement', stages: '16', command: (r) => `run NR6 ${r}`, ca: 'Approve, to see it still refused', see: 'The run fails and the case stays Approved.' },
  { code: 'NR6', title: 'Record the submission with an acknowledgement', stages: '16', command: (r) => `run NR6 ${r} ack: DEMO-ACK-142-1, date: ${day(0)}`, ca: 'Confirm the filing', see: 'Status Submitted. The number is a demo value; nothing is filed on the portal.' },
  { code: 'NR7', title: 'Record the department\'s next step', stages: '16', command: (r) => `run NR7 ${r} outcome: Hearing scheduled, next date: ${day(30)}, note: demo follow-up`, ca: 'Confirm the outcome', see: 'Status Hearing scheduled, with the next date as the deadline.' },
];

// What each request asks, the documents Helm lists for it (same names as REQUESTS_142 in the API), and the sample files submitted.
const REQUESTS: { ask: string; docs: string[]; files: string[] }[] = [
  { ask: 'Nature of business and income, FY 2020-21', docs: ['Business profile and nature of operations', 'Business-wise income summary'], files: ['Business profile and nature of operations FY 2020-21.txt'] },
  { ask: 'Computation of total income', docs: ['Computation of total income', 'Reconciliation with the filed ITR'], files: ['Computation of total income FY 2020-21.txt'] },
  { ask: 'All bank accounts, 01.04.2020 to 31.03.2021', docs: ['Bank account master list', 'Bank statements'], files: ['Bank statements FY 2020-21.txt'] },
  { ask: 'Final accounts for AY 2021-22 with annexures', docs: ['Final accounts', 'Balance sheet', 'Profit & loss account', 'Notes to accounts', 'Audit report'], files: ['Final accounts FY 2020-21.txt', 'Final accounts FY 2025-26.txt'] },
  { ask: 'Expense ledgers, TDS details, TDS return and challans', docs: ['Expense-wise ledger extracts', 'Trading and P&L schedules', 'TDS deduction summary', 'TDS returns', 'TDS challans'], files: ['Expense-wise ledger extracts FY 2020-21.txt', 'TDS deduction summary FY 2020-21.txt'] },
  { ask: 'Party-wise receipts with TDS u/s 194JB, 194C, 194J, 194JA', docs: ['Party-wise receipts statement', 'TDS certificates for each party'], files: ['Party-wise receipts statement FY 2020-21.txt', 'Party-wise receipts statement FY 2020-21 other company.txt'] },
  { ask: 'Unsecured loans, confirmations and lender ledgers', docs: ['Lender-wise loan statement', 'Lender confirmations', 'Lender PAN and creditworthiness evidence', 'Loan agreements', 'Lender ledger accounts'], files: [] },
  { ask: 'Sundry debtors and creditors with confirmations', docs: ['Debtors list', 'Creditors list', 'Party-wise ledger accounts (opening and closing)', 'Balance confirmations'], files: ['Debtors list FY 2020-21.txt'] },
  { ask: 'Foreign remittances, points i to vi', docs: ['Remittance details', 'Foreign remittance bank advices'], files: ['Foreign remittance bank advices FY 2020-21.txt'] },
  { ask: 'Foreign customer ledgers and bank statements', docs: ['Foreign customer ledger accounts', 'Bank statements highlighting foreign credits'], files: ['Foreign customer ledger accounts FY 2020-21.txt'] },
  { ask: 'SEBI penalty of Rs 10,00,00,000, points i to iii', docs: ['SEBI penalty order', 'Penalty payment proofs', 'Penalty and interest ledger', 'Contingent liability ledger', 'Penalty accounting entries'], files: ['SEBI penalty order FY 2020-21.txt'] },
];

const cell = { padding: 8, textAlign: 'left', verticalAlign: 'top', whiteSpace: 'normal' } as const;
const b64 = (t: string) => btoa(String.fromCharCode(...new TextEncoder().encode(t)));

export default function DemoGuide({ n, onLoadNotice, openCase, reload, toast }: { n?: DemoCase; onLoadNotice: () => void; openCase: (tab: string) => void; reload: () => Promise<unknown>; toast: (m: string) => void }) {
  const [cur, setCur] = useState(null as number | null); const [sect, setSect] = useState(''); const [chg, setChg] = useState('');
  const [busy, setBusy] = useState(''); const [rejected, setRejected] = useState([] as { fileName: string; reason: string }[]);
  useEffect(() => { const t = setInterval(() => void reload().catch(() => {}), 4000); return () => clearInterval(t); }, []); // playbooks run in the chat: keep the case and statuses current
  async function submitDocs() {
    if (!n) return;
    try {
      const names = Object.keys(DEMO_DOCS);
      const have = new Set(((await api.get('/v1/files')) as { files: { name: string }[] }).files.map((f) => f.name)); // pressing twice does not upload twice
      for (const [i, name] of names.entries()) { setBusy(`Submitting ${i + 1} of ${names.length}`); if (!have.has(name)) await api.post('/v1/files/upload', { name, mimeType: 'text/plain', contentBase64: b64(DEMO_DOCS[name]), folder: 'Tax notices' }); }
      setBusy('Verifying'); let last = '';
      for (let i = 0; i < 30; i++) { // files are read in the background: match until two rounds agree and nothing is still being read
        const r = (await api.post(`/v1/tax/notices/${n.id}/evidence/match`, {})) as { notice: DemoCase; report: { irrelevant: typeof rejected } };
        const ev = r.notice.evidence || [], now = JSON.stringify([ev.map((e) => [e.doc, e.verification]), r.report.irrelevant.length]); setRejected(r.report.irrelevant);
        if (now === last && ev.every((e) => e.verification !== 'Incomplete')) break;
        last = now; await new Promise((ok) => setTimeout(ok, 2000));
      }
      await reload(); toast('Sample documents submitted and verified');
    } catch (e: any) { toast(e?.message || String(e)); } finally { setBusy(''); }
  }
  const status = (doc: string) => n?.evidence?.find((e) => e.doc === doc)?.verification || 'Not checked yet';
  return (
    <section className="tx-page tx-active" aria-label="Judge demo guide">
      <div className="tx-pagehead"><div><div className="tx-eyebrow">Judge demo</div><h1>Section 142(1) notice, end to end</h1>
        <p>A real Income Tax notice to MPS Infotecnics Limited for AY 2021-22, with 11 requests. Run the playbooks below in order. The client documents are samples made for this demo, not the company's records.</p></div></div>
      <div className="tx-panel" style={{ padding: 14, marginBottom: 12 }}>
        {n ? <><b>Demo case {n.ref}</b> <span className="tx-pill">{n.status}</span> <button className="tx-btn" onClick={() => openCase('draft')}>Open the draft</button> <button className="tx-btn" onClick={() => openCase('evidence')}>Open the evidence</button> <button className="tx-btn" onClick={() => openCase('timeline')}>Open the activity log</button></>
          : <><b>No demo case yet.</b> Run NR1 below, or <button className="tx-btn" onClick={onLoadNotice} data-demo-notice="">load the notice in the form</button></>}
      </div>
      <h3>Playbooks, in order</h3>
      <div className="tx-panel" style={{ padding: 0, overflowX: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse', fontSize: 13 }} aria-label="Demo playbooks">
          <thead><tr>{['Run', 'Step', 'Playbook', 'Stages', 'What the CA does', 'What you should see'].map((h) => <th key={h} style={cell}>{h}</th>)}</tr></thead>
          <tbody>{RUNS.map((r, i) => { const first = r.code === 'NR1', off = !!busy || (first ? !!n : !n);
            return <tr key={i} style={{ borderTop: '1px solid #e5e0d6' }}>
              <td style={cell}><button className="tx-btn" disabled={off} aria-label={`Run step ${i + 1}: ${r.title}`} onClick={() => { if (r.act) return void submitDocs(); setCur(i); askHelm(r.command!(n?.ref || '')); }}>{r.act ? busy || 'Submit' : 'Run'}</button></td>
              <td style={cell}>{i + 1}</td><td style={cell}><b>{r.code}</b><br />{r.title}</td><td style={cell}>{r.stages}</td><td style={cell}>{r.ca}</td><td style={cell}>{r.see}</td>
            </tr>; })}</tbody>
        </table>
      </div>
      {cur !== null && <div className="tx-panel" style={{ padding: 14, marginTop: 12 }} role="region" aria-label="Next step">
        <b>Step {cur + 1} ({RUNS[cur].code}, {RUNS[cur].title}) is in the chat.</b>
        <p className="tx-sub" style={{ margin: '4px 0 10px' }}>Approve it in the chat first. Then choose what happens next:</p>
        {cur + 1 < RUNS.length ? <div className="tx-actions"><button className="tx-btn tx-primary" onClick={() => setCur(null)}>Accept and go to step {cur + 2}: {RUNS[cur + 1].title}</button></div>
          : <p>That was the last playbook step. The demo is complete.</p>}
        <div style={{ marginTop: 12, display: 'grid', gap: 8, maxWidth: 720 }}>
          <div><b>Send a section back with changes</b><div className="tx-actions" style={{ marginTop: 4 }}>
            <input className="tx-search" aria-label="Section to change" placeholder="Section, e.g. request 10" value={sect} onChange={(e) => setSect(e.target.value)} style={{ flex: 1 }} />
            <input className="tx-search" aria-label="Change to make" placeholder="What should change" value={chg} onChange={(e) => setChg(e.target.value)} style={{ flex: 2 }} />
            <button className="tx-btn" disabled={!n || !sect.trim() || !chg.trim()} onClick={() => { askHelm(`run NR5 ${n?.ref} task: ${sect.trim()}: ${chg.trim()}`); setSect(''); setChg(''); }}>Send back</button></div></div>
          <div><button className="tx-btn" onClick={() => askHelm(`For ${n?.ref || 'this notice'}, step ${cur + 1} (${RUNS[cur].title}): ask me what should change, one question at a time, and wait for my answer before running anything.`)}>Ask Helm what should change</button></div>
        </div>
      </div>}
      <div className="tx-actions" style={{ marginTop: 12 }} aria-label="Helm chat shortcuts">
        <span className="tx-sub">Ask Helm:</span>
        <button className="tx-btn" onClick={() => askHelm('Generate demo data')}>Generate demo data</button>
        <button className="tx-btn" onClick={() => askHelm('run NR0')}>run NR0</button>
        <button className="tx-btn" onClick={() => askHelm('Which notices are due this week?')}>Which notices are due this week?</button>
      </div>
      <h3>The 11 requests: documents asked for and samples submitted</h3>
      <div className="tx-panel" style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse', fontSize: 13 }} aria-label="Requested documents and examples">
          <thead><tr>{['#', 'What the notice asks', 'Documents requested, with live status', 'Sample submitted (open to read)'].map((h) => <th key={h} style={cell}>{h}</th>)}</tr></thead>
          <tbody>{REQUESTS.map((q, i) => <tr key={i} style={{ borderTop: '1px solid #e5e0d6' }}>
            <td style={cell}>{i + 1}</td><td style={cell}>{q.ask}</td>
            <td style={cell}>{q.docs.map((d) => <div key={d}>{d}: <b>{status(d)}</b></div>)}</td>
            <td style={cell}>{q.files.length ? q.files.map((f) => { const no = rejected.find((x) => x.fileName === f); return <details key={f}><summary>{f}{no ? ` (rejected: ${no.reason})` : ''}</summary><pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{DEMO_DOCS[f]}</pre></details>; }) : 'None, on purpose: the reply lists these as to be furnished'}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="tx-sub" style={{ marginTop: 10 }}>For the CA to check: request 11 quotes Note 22 of the A.Y. 2025-26 accounts, a different year from the notice. Helm does not flag this by itself. Helm also does not calculate income or build schedules without the client's figures.</p>
    </section>
  );
}
