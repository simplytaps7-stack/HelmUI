// Tax operations screens (TC1-TC8): Clients, Compliance calendar, Tax audits. Data from /v1/tc; work runs as playbooks.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { UiCardView } from '../GenerativeCards';

type Case = { id: string; kind: string; title: string; status: string; clientId: string | null; dueAt: string | null; updatedAt: string; fields: Record<string, string>; missing: string[]; numbers: Record<string, string>; computed: Record<string, any>; queued: number; sent: number };
type Run = { id: string; status: string; createdAt: string; name: string };
type Portal = { id: string; runId: string; field: string; label: string; title: string };
type Toast = (m: string) => void;
const LIVE = ['queued', 'running', 'waiting_approval'];
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const left = (iso: string) => { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((new Date(`${iso.slice(0, 10)}T00:00:00`).getTime() - t.getTime()) / 86400000); };
const plain = (t: string) => t.replace(/^\w+: /, '');

// TC playbooks + their recent runs, and the [you] steps waiting for an official number.
function useOps(toast: Toast) {
  const [pbs, setPbs] = useState({} as Record<string, { id: string; name: string }>);
  const [runs, setRuns] = useState([] as Run[]); const [portals, setPortals] = useState([] as Portal[]);
  const loadRuns = async (map: Record<string, { id: string; name: string }> = pbs) => {
    const all = (await Promise.all(Object.values(map).map((p) => api.get<{ runs: any[] }>(`/v1/playbooks/${p.id}/runs`).then((r) => r.runs.map((x) => ({ id: x.id, status: x.status, createdAt: x.createdAt, name: p.name }))).catch(() => [] as Run[])))).flat();
    setRuns(all.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8));
    const acts = (await api.get<{ actions: any[] }>('/v1/actions?status=awaiting_review').catch(() => ({ actions: [] }))).actions;
    setPortals(acts.filter((a) => a.kind === 'workflow.approval' && a.data?.stepInputs?.portalField).map((a) => ({ id: a.id, runId: String(a.data.workflowRunId), field: a.data.stepInputs.portalField, label: a.data.stepInputs.portalLabel || a.data.stepInputs.portalField, title: a.data.stepTitle || a.title })));
  };
  useEffect(() => { void api.get<{ playbooks: any[] }>('/v1/playbooks').then((r) => { const m: Record<string, { id: string; name: string }> = {}; for (const p of r.playbooks) { const c = p.name.match(/^(TC\d)\s/)?.[1]; if (c) m[c] = { id: p.id, name: p.name }; } setPbs(m); void loadRuns(m); }).catch(() => {}); }, []);
  const live = runs.some((r) => LIVE.includes(r.status));
  useEffect(() => { if (!live) return; const t = setInterval(() => void loadRuns(), 5000); return () => clearInterval(t); }, [live, pbs]);
  const start = async (code: string, prompt: string) => {
    const p = pbs[code]; if (!p) { toast('Workflows are still loading — try again in a moment'); return; }
    try { await api.post(`/v1/playbooks/${p.id}/runs`, { input: { prompt } }); toast(`${p.name} started`); await loadRuns(); } catch (e: any) { toast(e?.message || String(e)); }
  };
  return { pbs, runs, portals, start, reload: loadRuns };
}

function Runs({ ops, toast, codes, onChange }: { ops: ReturnType<typeof useOps>; toast: Toast; codes: string[]; onChange?: () => void }) {
  const [val, setVal] = useState({} as Record<string, string>);
  const list = ops.runs.filter((r) => codes.some((c) => r.name.startsWith(`${c} `))).slice(0, 4);
  useEffect(() => { onChange?.(); }, [list.map((r) => r.status).join()]);
  const submit = async (p: Portal) => {
    try { await api.post(`/v1/tc/portal/${p.id}`, { value: (val[p.id] || '').trim() }); toast(`${p.label} recorded — the workflow continues`); await ops.reload(); onChange?.(); } catch (e: any) { toast(e?.message || String(e)); }
  };
  if (!list.length) return <p className="tx-sub">No workflow has run here yet.</p>;
  return <>{list.map((r) => { const p = ops.portals.find((x) => x.runId === r.id); return <div key={r.id} style={{ marginBottom: 10 }}>
    {p ? <form className="tx-panel tx-issue" data-testid="portal-step" onSubmit={(e) => { e.preventDefault(); void submit(p); }}><div className="tx-eyebrow">{r.name} · your step</div><h4>{p.title.replace(/^\[you\]\s*/, '')}</h4>
      <p className="tx-sub">Helm cannot get this number for you. Enter it exactly as the portal shows it; entering it approves this step.</p>
      <div style={{ display: 'flex', gap: 8 }}><input className="tx-search" style={{ flex: 1, width: 'auto' }} aria-label={p.label} placeholder={p.field === 'udin' ? 'UDIN — 18 characters, e.g. 26123456ABCDEFGHIJ' : p.label} value={val[p.id] || ''} onChange={(e) => setVal({ ...val, [p.id]: e.target.value })} />
        <button className="tx-btn tx-primary" disabled={!(val[p.id] || '').trim()}>Record {p.label}</button></div></form>
      : <UiCardView card={{ kind: 'workflow_run', runId: r.id, title: r.name } as any} messageId={`tc-${r.id}`} />}
  </div>; })}</>;
}

const ACTIONS: [string, string, string][] = [
  ['TC1', 'Onboard', 'email: accounts@client.example'], ['TC2', 'Compliance calendar', 'gst: monthly, tds: yes, audit: yes, fy: 2026-27'],
  ['TC3', 'Tax audit', 'turnover: 4.5 crore, cash_pct: 3'], ['TC4', 'Request documents', ''], ['TC6', 'Filing acknowledgement', 'return_type: ITR-6'], ['TC7', 'Fee invoice', 'fee: 25000, firm_state: 27'],
];
export function ClientsPage({ toast }: { toast: Toast }) {
  const ops = useOps(toast);
  const [clients, setClients] = useState([] as Case[]); const [cases, setCases] = useState([] as Case[]);
  const [text, setText] = useState(''); const [pick, setPick] = useState(null as null | { c: Case; code: string; extra: string });
  const load = () => Promise.all([api.get<{ clients: Case[] }>('/v1/tc/clients'), api.get<{ cases: Case[] }>('/v1/tc/cases')]).then(([a, b]) => { setClients(a.clients); setCases(b.cases); }).catch((e) => toast(e?.message || String(e)));
  useEffect(() => { void load(); }, []);
  const add = async () => { try { await api.post('/v1/tc/clients', { text }); setText(''); toast('Client saved'); await load(); } catch (e: any) { toast(e?.message || String(e)); } };
  const run = async () => { if (!pick) return; await ops.start(pick.code, `run ${pick.code} for ${pick.c.title}${pick.extra.trim() ? `, ${pick.extra.trim()}` : ''}`); setPick(null); };
  return <section className="tx-page tx-active" data-testid="tc-clients">
    <div className="tx-pagehead"><div><div className="tx-eyebrow">Firm operations</div><h1>Clients</h1><p>Every client with PAN and GSTIN checked. Start onboarding, the compliance calendar, a tax audit, a document request, a filing or an invoice — Helm prepares it, you approve before anything is sent.</p></div></div>
    <div className="tx-grid-main">
      <section className="tx-panel"><div className="tx-panel-head"><div><h3>Client register</h3><p>{clients.length} client{clients.length === 1 ? '' : 's'} shared with your firm</p></div></div>
        <div className="tx-table-wrap"><table><thead><tr><th>Client</th><th>PAN · GSTIN</th><th>Type</th><th>Open work</th><th></th></tr></thead><tbody>
          {clients.map((c) => { const mine = cases.filter((x) => x.clientId === c.id && !['closed', 'filed'].includes(x.status)); const chk = c.computed.client_check; return <tr key={c.id}>
            <td><div className="tx-client"><div className="tx-clientmark">{c.title.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</div><div><b>{c.title}</b><small>{c.fields.email || 'no email yet'}</small></div></div></td>
            <td>{c.fields.pan || '—'}<div className="tx-sub" style={{ fontSize: 10 }}>{c.fields.gstin || 'no GSTIN'}</div></td>
            <td>{chk ? <span className="tx-pill" style={chk.ok ? { background: 'var(--mint)', color: 'var(--green)' } : { background: '#fff0ed', color: 'var(--red)' }}>{chk.ok ? chk.entityType : 'Check PAN / GSTIN'}</span> : <span className="tx-sub">not checked</span>}</td>
            <td>{mine.length ? mine.map((x) => `${x.kind}${x.kind === 'audit' ? ` (${x.status})` : ''}`).join(', ') : '—'}</td>
            <td><select aria-label={`Start work for ${c.title}`} value="" onChange={(e) => { const a = ACTIONS.find((x) => x[0] === e.currentTarget.value); if (a) setPick({ c, code: a[0], extra: a[2] }); }}><option value="">Start…</option>{ACTIONS.map(([k, l]) => <option key={k} value={k}>{k} · {l}</option>)}</select></td>
          </tr>; })}
          {!clients.length && <tr><td colSpan={5} className="tx-sub">No clients yet — add the first one on the right.</td></tr>}
        </tbody></table></div></section>
      <div>
        <section className="tx-panel tx-issue"><div className="tx-eyebrow">Add client</div><h4>New client</h4>
          <textarea className="tx-note" aria-label="New client details" placeholder="client: Spice Route Restaurants Pvt Ltd, GSTIN: 27AABCS1234K1Z5, email: accounts@spiceroute.example" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="tx-btn tx-primary" disabled={text.trim().length < 3} onClick={() => void add()}>Save client</button>
          <p className="tx-sub" style={{ marginTop: 8 }}>The PAN is read from the GSTIN when only the GSTIN is given. The same PAN never makes a second client.</p></section>
        {pick && <section className="tx-panel tx-issue" style={{ marginTop: 14 }} data-testid="tc-start"><div className="tx-eyebrow">{pick.code} · {pick.c.title}</div><h4>{ops.pbs[pick.code]?.name.replace(/^TC\d\s/, '') || pick.code}</h4>
          <p className="tx-sub">Facts for this run (key: value, comma separated). Leave out anything you don't know — missing items become tasks.</p>
          <input className="tx-search" style={{ width: '100%' }} aria-label="Facts for this run" value={pick.extra} onChange={(e) => setPick({ ...pick, extra: e.target.value })} />
          <div className="tx-actions" style={{ marginTop: 10 }}><button className="tx-btn tx-primary" onClick={() => void run()}>▶ Start</button><button className="tx-btn" onClick={() => setPick(null)}>Cancel</button></div></section>}
        <section className="tx-panel tx-issue" style={{ marginTop: 14 }}><div className="tx-eyebrow">Recent client workflows</div><Runs ops={ops} toast={toast} codes={['TC1', 'TC2', 'TC3', 'TC4', 'TC6', 'TC7']} onChange={() => void load()} /></section>
      </div>
    </div>
  </section>;
}

const SETTING_LABELS: [string, string][] = [['gstr1Day', 'GSTR-1 day (monthly)'], ['gstr3bDay', 'GSTR-3B day (monthly)'], ['gstr1QuarterlyDay', 'GSTR-1 day (QRMP)'], ['gstr3bQuarterlyDay', 'GSTR-3B day (QRMP)'], ['tdsDepositDay', 'TDS deposit day'], ['reminderDaysBefore', 'Remind days before'], ['deadlineScanDays', 'Deadline scan window (days)'], ['auditTurnoverLakh', '44AB limit (₹ lakh)'], ['auditTurnoverLowCashLakh', '44AB limit, cash ≤ limit (₹ lakh)'], ['auditCashPct', 'Cash share limit %'], ['auditProfessionLakh', 'Profession limit (₹ lakh)'], ['feeGstPct', 'GST on fees %']];
export function CompliancePage({ toast }: { toast: Toast }) {
  const ops = useOps(toast);
  const [cases, setCases] = useState([] as Case[]); const [show, setShow] = useState('30' as '30' | 'all' | 'past');
  const [settings, setSettings] = useState(null as null | Record<string, number>); const [edit, setEdit] = useState(false);
  const load = () => api.get<{ cases: Case[] }>('/v1/tc/cases?kind=compliance').then((r) => setCases(r.cases)).catch((e) => toast(e?.message || String(e)));
  useEffect(() => { void load(); void api.get<{ settings: Record<string, number> }>('/v1/tc/settings').then((r) => setSettings(r.settings)).catch(() => {}); }, []);
  const items = cases.flatMap((c) => ((c.computed.compliance_calendar?.items ?? []) as { due: string; item: string }[]).map((x) => ({ ...x, client: plain(c.title), d: left(x.due) }))).sort((a, b) => a.due.localeCompare(b.due));
  const rows = items.filter((x) => show === 'all' || (show === 'past' ? x.d < 0 : x.d >= 0 && x.d <= 30));
  const months = [...new Set(rows.map((x) => x.due.slice(0, 7)))] as string[];
  const save = async () => { try { const r = await api.put<{ settings: Record<string, number> }>('/v1/tc/settings', settings!); setSettings(r.settings); setEdit(false); toast('Settings saved — rebuild a calendar to apply them'); } catch (e: any) { toast(e?.message || String(e)); } };
  return <section className="tx-page tx-active" data-testid="tc-compliance">
    <div className="tx-pagehead"><div><div className="tx-eyebrow">Firm operations</div><h1>Compliance calendar</h1><p>GST, TDS, advance tax, tax audit and ITR due dates for every client, with a reminder before each. Build a client's calendar from Clients → Start → TC2.</p></div>
      <div className="tx-actions"><button className="tx-btn" onClick={() => void ops.start('TC8', 'run TC8 Staff workload')}>TC8 · Staff workload</button><button className="tx-btn tx-primary" onClick={() => void ops.start('TC5', 'run TC5 Deadline scan')}>TC5 · Scan deadlines</button></div></div>
    <div className="tx-stats" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>{([['Due in 7 days', items.filter((x) => x.d >= 0 && x.d <= 7).length], ['Due in 30 days', items.filter((x) => x.d >= 0 && x.d <= 30).length], ['Clients with a calendar', cases.length], ['Past due dates', items.filter((x) => x.d < 0).length]] as [string, number][]).map(([l, v]) => <div className="tx-stat" key={l}><div className="tx-stat-top">{l}</div><strong>{String(v).padStart(2, '0')}</strong><small>{l === 'Past due dates' ? 'check these were filed' : 'from built calendars'}</small></div>)}</div>
    <div className="tx-grid-main">
      <section className="tx-panel"><div className="tx-panel-head"><div><h3>Due dates</h3><p>Confirm extensions notified by CBDT / CBIC before relying on a date</p></div>
        <div className="tx-tabs" role="tablist" style={{ margin: 0, border: 0 }}>{([['30', 'Next 30 days'], ['past', 'Past'], ['all', 'All']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={show === k} className={show === k ? 'tx-active' : ''} onClick={() => setShow(k)}>{l}</button>)}</div></div>
        {months.map((m) => <div key={m}><div className="tx-eyebrow" style={{ padding: '12px 18px 4px' }}>{new Date(`${m}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</div>
          <div className="tx-deadline-list">{rows.filter((x) => x.due.startsWith(m)).map((x, k) => <div className="tx-deadline-item" key={k}><div className="tx-datebox"><b>{+x.due.slice(8, 10)}</b><small>{day(x.due).slice(3, 6)}</small></div><div className="tx-detail"><b>{x.item}</b><small>{x.client}</small></div><span className="tx-pill" style={x.d < 0 ? { background: '#f1f0ec', color: '#5f6861' } : x.d <= 7 ? { background: '#fff0ed', color: 'var(--red)' } : { background: 'var(--mint)', color: 'var(--green)' }}>{x.d < 0 ? `${-x.d}d ago` : x.d === 0 ? 'today' : `${x.d}d`}</span></div>)}</div></div>)}
        {!rows.length && <p className="tx-sub" style={{ padding: 18 }}>{cases.length ? 'Nothing in this window.' : 'No calendars yet — open Clients and start TC2 Compliance calendar for a client.'}</p>}
      </section>
      <div>
        <section className="tx-panel tx-issue"><div className="tx-eyebrow">Scans</div><Runs ops={ops} toast={toast} codes={['TC5', 'TC8', 'TC2']} onChange={() => void load()} /></section>
        <section className="tx-panel tx-issue" style={{ marginTop: 14 }} data-testid="tc-settings"><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h4 style={{ margin: 0 }}>Due dates &amp; limits</h4><button className="tx-textlink" onClick={() => setEdit(!edit)}>{edit ? 'Cancel' : 'Edit'}</button></div>
          {settings && <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px 10px', fontSize: 12, marginTop: 10 }}>{SETTING_LABELS.map(([k, l]) => <label key={k} style={{ display: 'contents' }}><span>{l}</span>{edit ? <input type="number" min={0} style={{ width: 80 }} aria-label={l} value={settings[k]} onChange={(e) => setSettings({ ...settings, [k]: Number(e.currentTarget.value) })} /> : <b>{settings[k]}</b>}</label>)}</div>}
          {edit && <button className="tx-btn tx-primary" style={{ marginTop: 10 }} onClick={() => void save()}>Save settings</button>}
          <p className="tx-sub" style={{ marginTop: 8 }}>Only a CA can change these.</p></section>
      </div>
    </div>
  </section>;
}

const STAGES = ['planning', 'fieldwork', 'review', 'signed', 'filed'];
export function AuditsPage({ toast }: { toast: Toast }) {
  const ops = useOps(toast);
  const [audits, setAudits] = useState([] as Case[]);
  const load = () => api.get<{ audits: Case[] }>('/v1/tc/audits').then((r) => setAudits(r.audits)).catch((e) => toast(e?.message || String(e)));
  useEffect(() => { void load(); }, []);
  const move = async (a: Case, stage: string) => { try { await api.patch(`/v1/tc/audits/${a.id}`, { stage }); toast(`${plain(a.title)} → ${stage}`); await load(); } catch (e: any) { toast(e?.message || String(e)); } };
  return <section className="tx-page tx-active" data-testid="tc-audits">
    <div className="tx-pagehead"><div><div className="tx-eyebrow">Firm operations</div><h1>Tax audits</h1><p>Section 44AB applicability, the Form 3CD checklist and the engagement email (after your approval). An audit is marked signed only once you enter its UDIN. Start one from Clients → Start → TC3.</p></div></div>
    <section className="tx-panel tx-issue" style={{ marginBottom: 14 }}><div className="tx-eyebrow">Audit workflows</div><Runs ops={ops} toast={toast} codes={['TC3']} onChange={() => void load()} /></section>
    <div className="tx-board" data-testid="audit-board">{STAGES.map((s) => <div key={s} className="tx-col"><div className="tx-col-head">{s[0].toUpperCase() + s.slice(1)} <span className="tx-count">{audits.filter((a) => a.status === s).length}</span></div>
      {audits.filter((a) => a.status === s).map((a) => { const ap = a.computed.audit_applicability; return <div key={a.id} className="tx-panel tx-card">
        <b>{plain(a.title)}</b>
        <small>{ap ? (ap.applies === true ? '44AB applies' : ap.applies === false ? '44AB does not apply' : 'Turnover needed') : 'Not checked yet'}{ap?.turnover ? ` · ${ap.turnover}` : ''}</small>
        {ap?.reason && <p className="tx-sub" style={{ fontSize: 10, margin: '6px 0' }}>{ap.reason}</p>}
        {a.numbers.udin && <small>UDIN {a.numbers.udin}</small>}
        {a.missing.length > 0 && <small style={{ color: 'var(--red)' }}>Missing: {a.missing.join(', ')}</small>}
        <select aria-label={`Stage of ${plain(a.title)}`} value={a.status} onChange={(e) => void move(a, e.currentTarget.value)} style={{ marginTop: 8 }}>{STAGES.map((x) => <option key={x}>{x}</option>)}</select>
      </div>; })}</div>)}</div>
    {!audits.length && <p className="tx-sub">No audits yet.</p>}
  </section>;
}

// Workflows page (same pattern as the real estate workspace): cards → step sheet → Run now sends "run <code> …" to the Helm chat,
// which starts the playbook there; its CA approval steps appear as Approve/Decline in the chat.
type Wf = { code: string; name: string; description: string; group: string; steps: { title: string; approval: boolean }[] };
const HINT: Record<string, string> = {
  NR1: 'Paste the full notice text', NR0: 'Notice reference, e.g. NTC-2026-0148', NR2: 'Notice reference', NR3: 'Notice reference', NR4: 'Notice reference (add "exception: …" only if a check still fails)',
  NR5: 'Notice reference, task: what Helm should change', NR6: 'Notice reference, ack: acknowledgement number, date: YYYY-MM-DD', NR7: 'Notice reference, outcome: Hearing scheduled, next date: YYYY-MM-DD',
};
export const askHelm = (text: string) => window.dispatchEvent(new CustomEvent('helm:ask', { detail: text })); // GlobalDock opens and sends it
export function WorkflowsPage({ toast }: { toast: Toast }) {
  const [wfs, setWfs] = useState([] as Wf[]); const [group, setGroup] = useState('All'); const [open, setOpen] = useState(null as Wf | null); const [input, setInput] = useState('');
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  // Opening a workflow fills in a ready-to-run example from your own cases (demo values marked "demo"); edit it or run it as is.
  const example = async (w: Wf) => { setNote('Loading an example…'); try { const r = await api.get<{ text: string | null; note: string }>(`/v1/tc/workflows/${w.code}/example`); setInput(r.text ? r.text.replace(/^run\s+(?:NR|TC)\d+[ \t]*\n?/i, '') : ''); setNote(r.note); } catch (e: any) { setNote(e?.message || String(e)); } };
  const demo = async () => { setBusy(true); try { const r = await api.post<{ notice: { ref: string; client: string }; client: string }>('/v1/tc/demo', {}); toast(`Demo data: notice ${r.notice.ref} (${r.notice.client}) and client ${r.client}`); if (open) await example(open); } catch (e: any) { toast(e?.message || String(e)); } finally { setBusy(false); } };
  useEffect(() => { api.get<{ workflows: Wf[] }>('/v1/tc/workflows').then((r) => setWfs(r.workflows)).catch(() => setWfs([])); }, []);
  const groups = ['All', ...Array.from(new Set(wfs.map((w) => w.group)))] as string[];
  const hint = (w: Wf) => HINT[w.code] || 'Client name, then details as "key: value", e.g. Spice Route Restaurants Pvt Ltd, turnover: 12 crore';
  const run = (text: string) => { setOpen(null); askHelm(text); };
  return <section className="tx-page tx-active" data-testid="tax-workflows">
    <div className="tx-pagehead"><div><div className="tx-eyebrow">Notice → reply and firm operations</div><h1>Workflows</h1><p>Reusable workflows that run as playbooks in the chat. Helm does the groundwork and stops at every CA approval step. Open one to get a filled example; no cases yet? Generate demo data.</p></div><div className="tx-actions"><button className="tx-btn" disabled={busy} onClick={() => void demo()}>{busy ? 'Generating…' : '✦ Generate demo data'}</button></div></div>
    <div className="tx-wf-filters" role="tablist" aria-label="Workflow groups">{groups.map((g) => <button key={g} role="tab" aria-selected={group === g} className={'tx-wf-chip' + (group === g ? ' on' : '')} onClick={() => setGroup(g)}>{g} <small>{g === 'All' ? wfs.length : wfs.filter((w) => w.group === g).length}</small></button>)}</div>
    {!wfs.length && <div className="tx-panel" style={{ padding: 16 }}>Loading workflows…</div>}
    <div className="tx-wf-grid">{wfs.filter((w) => group === 'All' || w.group === group).map((w) => <div className="tx-panel tx-wf-card" key={w.code}>
      <div className="tx-wf-top"><span className="tx-wf-code">{w.code}</span><span className="tx-pill">READY</span></div>
      <h4>{w.name.replace(/^(NR|TC)\d+\s/, '')}</h4><p>{w.description}</p>
      <div className="tx-wf-foot"><small>{w.steps.length} steps · {w.group}{w.steps.some((x) => x.approval) ? ' · approval' : ''}</small><button className="tx-link" aria-label={`View workflow ${w.name}`} onClick={() => { setOpen(w); setInput(''); void example(w); }}>View workflow ↗</button></div>
    </div>)}</div>
    {open && <div className="tx-wf-overlay" onClick={() => setOpen(null)}><div className="tx-wf-sheet" role="dialog" aria-modal="true" aria-label={open.name} onClick={(e) => e.stopPropagation()}>
      <div className="tx-wf-top"><span className="tx-wf-code">{open.code} · {open.group}</span><button className="tx-btn" aria-label="Close" onClick={() => setOpen(null)}>✕</button></div>
      <h3 style={{ margin: '8px 0 6px' }}>{open.name.replace(/^(NR|TC)\d+\s/, '')}</h3><p className="tx-sub" style={{ marginTop: 0 }}>{open.description}</p>
      <ol className="tx-wf-steps">{open.steps.map((x, i) => <li key={i} className={x.approval ? 'approval' : ''}><span>{String(i + 1).padStart(2, '0')}</span><strong>{x.title}</strong>{x.approval && <em>CA approval</em>}</li>)}</ol>
      <p className="tx-sub">Nothing is saved, sent or recorded past an approval step until you approve it in the chat.</p>
      {open.code === 'NR1' ? <textarea className="tx-search" rows={6} style={{ width: '100%', resize: 'vertical' }} placeholder={hint(open)} aria-label="Details for this workflow" value={input} onChange={(e) => setInput(e.target.value)} />
        : <input className="tx-search" style={{ width: '100%' }} placeholder={hint(open)} aria-label="Details for this workflow" value={input} onChange={(e) => setInput(e.target.value)} />}
      {note && <p className="tx-sub" data-testid="wf-example-note" style={{ margin: '6px 0 0' }}>{note}</p>}
      <div className="tx-actions" style={{ marginTop: 12 }}>
        <button className="tx-btn" onClick={() => void example(open)}>↺ Fill example</button>
        {!input.trim() && <button className="tx-btn" disabled={busy} onClick={() => void demo()}>✦ Generate demo data</button>}
        <button className="tx-btn tx-primary" disabled={!input.trim() && !['TC5', 'TC8'].includes(open.code)} onClick={() => run(`run ${open.code}${open.code === 'NR1' ? '\n' : ' '}${input.trim()}`)}>Run now</button>
        <button className="tx-btn" onClick={() => run(`Help me run the "${open.name}" workflow${input.trim() ? ` for ${input.trim()}` : ''}. Steps: ${open.steps.map((x) => x.title).join('; ')}. Ask me for anything missing first and get my approval before anything is saved or sent.`)}>Run with assistant</button>
      </div>
      <p className="tx-sub" style={{ marginTop: 10 }}>Already saved in Playbooks. From chat you can also type: run {open.code} …</p>
    </div></div>}
  </section>;
}
