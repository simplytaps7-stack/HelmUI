// CA desk screens: Reports & Export, Tax Computation, Advance Tax, Tax Verification, and the notice explanation on a case. Data from /v1/tax/desk.
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Notice } from './rules';

type Toast = (m: string) => void;
type Open = (id: string) => void;
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const err = (e: any) => String(e?.message || e);
const Head = ({ tag, title, text, children }: { tag: string; title: string; text: string; children?: any }) => <div className="tx-pagehead"><div><div className="tx-eyebrow">{tag}</div><h1>{title}</h1><p>{text}</p></div>{children && <div className="tx-actions">{children}</div>}</div>;

function CaseList({ title, list, open, empty }: { title: string; list: any[]; open: Open; empty: string }) {
  return <section className="tx-panel tx-issue"><h4>{title} ({list.length})</h4>{list.length ? <ul className="tx-desk-list">{list.map((x) => <li key={x.id}><button className="tx-textlink" onClick={() => open(x.id)}>{x.ref} · {x.client}</button><small>due {x.deadline} · {x.status} · {x.assignedCA || 'unassigned'}</small></li>)}</ul> : <p>{empty}</p>}</section>;
}
export function ReportsPage({ toast, open, role }: { toast: Toast; open: Open; role: string }) {
  const [r, setR] = useState(null as any); const [dg, setDg] = useState(null as any); const [fail, setFail] = useState('');
  useEffect(() => { api.get<any>('/v1/tax/desk/reports').then((x) => setR(x.report), (e) => setFail(err(e))); api.get<any>('/v1/tax/desk/digest').then(setDg, () => {}); }, []);
  const freq = (frequency: string) => api.put('/v1/tax/desk/digest', { frequency }).then(() => { setDg({ ...dg, frequency }); toast(frequency === 'off' ? 'Digest turned off' : `Digest will arrive in Alerts ${frequency === 'daily' ? 'every day' : 'every Monday'}`); }, (e) => toast(err(e)));
  const email = () => api.post('/v1/tax/desk/digest/email', {}).then(() => toast('Email prepared, not sent — approve it in Activity & History'), (e) => toast(err(e)));
  const stat = (l: string, v: any, s: string) => <div className="tx-stat" key={l}><div className="tx-stat-top">{l}</div><strong>{v}</strong><small>{s}</small></div>;
  return <section className="tx-page tx-active" data-testid="tax-reports">
    <Head tag="Practice intelligence" title="Reports & Export" text="Where every case stands, who is carrying the work and what is late."><a className="tx-btn" href="/v1/tax/desk/export/register.csv" download>↓ Notice register (CSV)</a>{role !== 'associate' && <a className="tx-btn" href="/v1/tax/desk/export/audit.csv" download>↓ Audit trail (CSV)</a>}</Head>
    {fail && <p role="alert">Could not load the report: {fail}</p>}{!r && !fail && <p>Loading…</p>}
    {r && <><div className="tx-stats">{stat('Open cases', r.open, `${r.total} in total`)}{stat('Overdue', r.overdue.length, 'Not approved in time')}{stat('Due in 7 days', r.dueThisWeek.length, 'Not yet approved')}{stat('Waiting for approval', r.waitingApproval.length, 'Needs a CA')}{stat('Submitted', r.submitted, `${r.onTime} by the deadline`)}{stat('Days to submit', r.avgDaysToSubmit ?? '—', 'Average from registration')}</div>
      <div className="tx-desk-grid">
        <section className="tx-panel tx-issue"><h4>Workload</h4><div className="tx-table-wrap"><table><thead><tr><th>Person</th><th>Open</th><th>Overdue</th><th>For approval</th><th>Approved or later</th></tr></thead><tbody>{r.workload.map((w: any) => <tr key={w.name}><td>{w.name}</td><td>{w.open}</td><td>{w.overdue}</td><td>{w.waitingApproval}</td><td>{w.done}</td></tr>)}{!r.workload.length && <tr><td colSpan={5}>No cases yet.</td></tr>}</tbody></table></div></section>
        <section className="tx-panel tx-issue"><h4>Cases by status</h4>{r.byStatus.map((x: any) => <div className="tx-bar" key={x.name}><span>{x.name}</span><i style={{ width: `${Math.max(3, (100 * x.count) / r.total)}%` }} /><b>{x.count}</b></div>)}{!r.byStatus.length && <p>No cases yet.</p>}</section>
        <CaseList title="Overdue" list={r.overdue} open={open} empty="Nothing is overdue." /><CaseList title="Due in 7 days" list={r.dueThisWeek} open={open} empty="Nothing is due this week." /><CaseList title="Waiting for approval" list={r.waitingApproval} open={open} empty="No draft is waiting." />
        {dg && <section className="tx-panel tx-issue"><h4>Your digest</h4><label style={{ fontSize: 12 }}>Send me a summary in Alerts <select value={dg.frequency} onChange={(e) => void freq(e.target.value)} aria-label="Digest frequency"><option value="off">Never</option><option value="daily">Every day</option><option value="weekly">Every Monday</option></select></label><pre className="tx-digest">{dg.preview.title}{'\n\n'}{dg.preview.body}</pre><button className="tx-btn" onClick={() => void email()}>Prepare an email to me</button><p className="tx-sub">The email is sent only after you approve it, and needs Gmail connected.</p></section>}
      </div></>}
  </section>;
}

const PAYERS: [string, string][] = [['individual_new', 'Individual — new regime'], ['individual_old', 'Individual below 60 — old regime'], ['firm', 'Firm / LLP (30%)'], ['company_22', 'Company — 22% option'], ['company_25', 'Company — 25%'], ['company_30', 'Company — 30%']];
const read = (f: HTMLFormElement, keys: string[]) => Object.fromEntries(keys.map((k) => [k, Number(String(new FormData(f).get(k) || '').replace(/[,\s₹]/g, ''))] as const).filter(([, v]) => v)) as Record<string, number>;
const Amount = ({ name, label }: { name: string; label: string }) => <label>{label}<input name={name} inputMode="decimal" pattern="[0-9,\s₹.]*" title="Digits only" placeholder="0" /></label>;
export function ComputationPage({ toast }: { toast: Toast }) {
  const [payer, setPayer] = useState('individual_new'); const [r, setR] = useState(null as any); const person = payer.startsWith('individual');
  const rows: [string, number][] = r ? [['Standard deduction', -r.standardDeduction], ['Deductions', -r.deductions], ['Taxable income', r.taxable], ['Tax at slab / flat rate', r.tax], ['Rebate (87A)', -r.rebate], ['Surcharge after marginal relief', r.surcharge], ['Health & education cess 4%', r.cess]] : [];
  return <section className="tx-page tx-active" data-testid="tax-compute"><Head tag="Tax workspace" title="Tax Computation" text="A quick estimate for FY 2025-26 (AY 2026-27). A CA confirms it before use." />
    <div className="tx-desk-grid"><form className="tx-panel tx-issue tx-form" onSubmit={(e) => { e.preventDefault(); api.post<any>('/v1/tax/desk/compute', { payer, ...read(e.currentTarget, ['salary', 'business', 'other', 'deductions', 'tds', 'advancePaid']) }).then((x) => setR(x.result), (x) => toast(err(x))); }}>
      <label className="tx-wide">Taxpayer<select value={payer} onChange={(e) => { setPayer(e.target.value); setR(null); }}>{PAYERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      {person && <Amount name="salary" label="Salary (before standard deduction)" />}<Amount name="business" label="Business / profession profit" /><Amount name="other" label="Other income" />{!['individual_new', 'company_22'].includes(payer) && <Amount name="deductions" label="Deductions" />}<Amount name="tds" label="TDS / TCS" /><Amount name="advancePaid" label="Advance tax paid" />
      <button className="tx-btn tx-primary tx-wide">Compute</button></form>
      <section className="tx-panel tx-issue" aria-live="polite"><h4>Result</h4>{r ? <><table className="tx-calc"><tbody>{rows.filter(([l, v]) => v || l === 'Taxable income').map(([l, v]) => <tr key={l}><td>{l}</td><td>{v < 0 ? `− ${inr(-v)}` : inr(v)}</td></tr>)}<tr className="tx-total"><td>Total tax</td><td>{inr(r.total)}</td></tr><tr><td>Already paid</td><td>{inr(r.paid)}</td></tr><tr className="tx-total"><td>{r.balance < 0 ? 'Refund' : 'Balance to pay'}</td><td>{inr(Math.abs(r.balance))}</td></tr></tbody></table>{r.notes.map((x: string) => <p className="tx-sub" key={x}>{x}</p>)}</> : <p>Enter the income and press Compute.</p>}</section></div></section>;
}
export function AdvancePage({ toast }: { toast: Toast }) {
  const [r, setR] = useState(null as any); const [paid, setPaid] = useState([] as { date: string; amount: string }[]);
  const set = (k: number, p: any) => setPaid(paid.map((x, i) => (i === k ? { ...x, ...p } : x)));
  return <section className="tx-page tx-active" data-testid="tax-advance"><Head tag="Tax workspace" title="Advance Tax" text="Instalments for FY 2025-26 on the tax left after TDS." />
    <div className="tx-desk-grid"><form className="tx-panel tx-issue tx-form" onSubmit={(e) => { e.preventDefault(); const v = read(e.currentTarget, ['estimatedTax', 'tds']); api.post<any>('/v1/tax/desk/advance', { estimatedTax: 0, ...v, presumptive: new FormData(e.currentTarget).get('presumptive') === 'on', paid: paid.filter((p) => p.date && p.amount).map((p) => ({ date: p.date, amount: Number(p.amount) })) }).then((x) => setR(x.result), (x) => toast(err(x))); }}>
      <Amount name="estimatedTax" label="Estimated tax for the year" /><Amount name="tds" label="Expected TDS / TCS" /><label className="tx-wide" style={{ display: 'block' }}><input type="checkbox" name="presumptive" style={{ width: 'auto' }} /> Presumptive taxation (44AD / 44ADA)</label>
      {paid.map((p, k) => <div className="tx-wide" key={k} style={{ display: 'flex', gap: 6 }}><input type="date" aria-label={`Payment ${k + 1} date`} value={p.date} onChange={(e) => set(k, { date: e.target.value })} /><input type="number" min={0} aria-label={`Payment ${k + 1} amount`} placeholder="Amount" value={p.amount} onChange={(e) => set(k, { amount: e.target.value })} /><button type="button" className="tx-btn" aria-label={`Remove payment ${k + 1}`} onClick={() => setPaid(paid.filter((_, i) => i !== k))}>✕</button></div>)}
      <button type="button" className="tx-btn" onClick={() => setPaid([...paid, { date: '', amount: '' }])}>＋ Payment made</button><button className="tx-btn tx-primary">Show schedule</button></form>
      <section className="tx-panel tx-issue" aria-live="polite"><h4>Schedule</h4>{!r ? <p>Enter the estimated tax.</p> : <>{r.applies && <div className="tx-table-wrap"><table><thead><tr><th>Due by</th><th>Share</th><th>Total due by then</th><th>Paid by then</th><th>Gap</th></tr></thead><tbody>{r.instalments.map((x: any) => <tr key={x.due}><td>{x.due}</td><td>{x.pct}%</td><td>{inr(x.cumulative)}</td><td>{inr(x.paidBy)}</td><td className={x.state === 'short' ? 'tx-deadline' : ''}>{x.short ? inr(x.short) : '✓'}</td></tr>)}</tbody></table></div>}<p>Tax after TDS {inr(r.net)} · still to pay {inr(r.remaining)}</p><p className="tx-sub">{r.note}</p></>}</section></div></section>;
}
export function VerificationPage({ toast, notices, open }: { toast: Toast; notices: Notice[]; open: (id: string, tab: 'evidence' | 'reconcile' | 'legal') => void }) {
  const [r, setR] = useState(null as any);
  const todo = notices.filter((n) => !n.submission && !n.approval).flatMap((n) => [
    [n.evidence.filter((e) => ['Extracted, not verified', 'Incomplete', 'Conflicting'].includes(e.verification)).length, 'document(s) to verify', 'evidence'],
    [n.reconcile.filter((x) => x.issue && x.result !== 'Matched' && !x.explanation).length, 'reconciliation(s) unexplained', 'reconcile'],
    [(n.legal || []).filter((x: any) => x.status !== 'Verified').length, 'legal reference(s) unverified', 'legal'],
  ].filter(([k]) => k).map(([k, what, tab]) => ({ n, k, what, tab: tab as any })));
  return <section className="tx-page tx-active" data-testid="tax-verify"><Head tag="Tax workspace" title="Tax Verification" text="Check identity numbers and see what still needs a professional's eye." />
    <div className="tx-desk-grid"><form className="tx-panel tx-issue tx-form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); api.post<any>('/v1/tax/desk/ids', Object.fromEntries([...f.entries()].filter(([, v]) => String(v).trim()))).then(setR, (x) => toast(err(x))); }}>
      <label>PAN<input name="pan" maxLength={10} /></label><label>TAN<input name="tan" maxLength={10} /></label><label className="tx-wide">GSTIN<input name="gstin" maxLength={15} /></label><button className="tx-btn tx-primary tx-wide">Check</button>
      {r && <div className="tx-wide" aria-live="polite"><ul className="tx-rules">{r.checks.map((x: any) => <li key={x.id} className={x.ok ? 'tx-ok' : 'tx-bad'}><span>{x.ok ? '✓' : '✕'}</span><div><b>{x.id} {x.value}</b><small>{x.detail}</small></div></li>)}</ul>{!r.checks.length && <p>Enter at least one number.</p>}<p className="tx-sub">{r.note}</p></div>}</form>
      <section className="tx-panel tx-issue"><h4>Waiting for verification ({todo.length})</h4>{todo.length ? <ul className="tx-desk-list">{todo.slice(0, 50).map((x) => <li key={x.n.id + x.tab}><button className="tx-textlink" onClick={() => open(x.n.id, x.tab)}>{x.n.ref || x.n.id} · {x.n.client}</button><small>{x.k as number} {x.what}</small></li>)}</ul> : <p>Nothing is waiting.</p>}</section></div></section>;
}

/** CA-2: plain and professional explanation of the notice, provisional until a CA accepts it. */
export function Brief({ n, role, act, busy }: { n: Notice; role: string; act: (p: string, b?: any) => Promise<any>; busy: string }) {
  const b = n.brief; const [simple, setSimple] = useState(''), [pro, setPro] = useState('');
  useEffect(() => { setSimple(b?.simple || ''); setPro(b?.professional || ''); }, [n.id, b?.at, b?.acceptedAt]);
  const clean = b?.acceptedBy && simple === b.simple && pro === b.professional;
  return <div className="tx-panel tx-issue" style={{ gridColumn: '1 / -1' }} data-testid="brief"><div className="tx-panel-row"><h4>Notice explained</h4><button className="tx-btn" disabled={busy === 'explain'} onClick={() => void act('explain')}>{busy === 'explain' ? 'Reading…' : b ? '↻ Explain again' : '✦ Explain this notice'}</button></div>
    {!b ? <p>Helm writes a plain explanation for the client and a professional brief for you, with exact references from the notice.</p> : <>
      <label className="tx-brief">In plain words (shown to the client once accepted)<textarea rows={4} value={simple} readOnly={role === 'associate'} onChange={(e) => setSimple(e.target.value)} /></label>
      <label className="tx-brief">Professional brief<textarea rows={4} value={pro} readOnly={role === 'associate'} onChange={(e) => setPro(e.target.value)} /></label>
      {b.refs.length > 0 && <ul className="tx-desk-list">{b.refs.map((x: any, k: number) => <li key={k}><span>{x.ask}{x.amount && ` — ₹${x.amount}`}</span><small>{x.where}</small></li>)}</ul>}
      <div className="tx-evidence">{b.source} · {b.acceptedBy ? `accepted by ${b.acceptedBy}` : 'provisional — not accepted by a CA yet'}</div>
      {role !== 'associate' && !clean && <button className="tx-btn tx-primary" style={{ marginTop: 10 }} disabled={!simple.trim() || !pro.trim()} onClick={() => void act('explain/accept', { simple, professional: pro })}>Accept explanation</button>}</>}
  </div>;
}

/** CA-5: what the client sent or asked per requested document; reply, or reject a file with the reason. */
export function LinkDocs({ noticeId, link, toast, onChange }: { noticeId: string; link: any; toast: Toast; onChange: () => void }) {
  const [t, setT] = useState({} as Record<number, string>); const closed = link.revoked || new Date(link.expiresAt) < new Date();
  const send = (k: number, action: string) => api.post(`/v1/tax/notices/${noticeId}/requests/${link.id}/docs/${k}`, { action, text: (t[k] || '').trim() }).then(() => { setT({ ...t, [k]: '' }); toast(action === 'reject' ? 'Rejected — the client sees the reason on the link' : 'Reply added to the link'); onChange(); }, (e) => toast(err(e)));
  return <ul className="tx-desk-list" data-testid="link-docs">{link.docs.map((d: any, k: number) => <li key={k}><span><b>{d.doc}</b> ({d.issue})</span><small>{d.rejected ? `replacement asked: ${d.rejected.reason}` : d.unavailable ? 'client does not have it' : d.received ? `${d.received} file(s) received` : 'waiting'}</small>
    {d.thread.map((m: any, i: number) => <small key={i}><b>{m.from === 'ca' ? m.name || 'CA' : 'Client'}:</b> {m.text}</small>)}
    {!closed && (d.received > 0 || d.thread.length > 0) && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><input aria-label={`Message about ${d.doc}`} placeholder="Reply, or why it is rejected" value={t[k] || ''} onChange={(e) => setT({ ...t, [k]: e.target.value })} style={{ flex: 1, minWidth: 160 }} /><button className="tx-btn" disabled={!t[k]?.trim()} onClick={() => void send(k, 'reply')}>Reply</button>{d.received > 0 && !d.rejected && <button className="tx-btn" disabled={!t[k]?.trim()} onClick={() => void send(k, 'reject')}>Reject file</button>}</div>}</li>)}</ul>;
}

export const TAX_TOUR = [
  { page: 'dashboard', target: '.tx-hero', title: 'Welcome to HelmUI', text: 'Every tax notice, from receipt to an approved reply, in one place. Six short steps; skip anytime.' },
  { page: 'dashboard', target: '[data-tour="new"]', title: '1 · Register a notice', text: 'Upload or paste a notice. Helm reads it and you confirm the client, authenticity and dates.' },
  { page: 'catalog', target: '.tx-wf-grid', title: '2 · Workflows', text: 'Open a card, press "Generate demo data" if you have no case yet, then "Run now".' },
  { page: 'ai', target: '.re-chat-composer', title: '3 · AI assistant', text: 'Ask in plain words or type "run NR0". Switch to Browser or Computer to research with Helm.' },
  { page: 'approvals', target: '.tx-page.tx-active h1', title: '4 · You approve', text: 'Helm drafts and checks. Nothing is final or sent until a CA approves the exact version.' },
  { page: 'reports', target: '.tx-page.tx-active h1', title: '5 · Reports', text: 'Overdue work, workload and exports. Turn on a daily or weekly digest here.' },
  { page: '', target: '.fb-launch', title: '6 · Tell us what you think', text: 'Press Feedback on any screen: a testimonial, an issue or an idea, with a screenshot if you like.', feedback: true },
];
