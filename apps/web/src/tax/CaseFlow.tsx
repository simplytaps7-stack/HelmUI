// T-F3 / T-F4: a case's activity (people, Helm agent, workflows) and the workflows started from it.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { UiCardView } from '../GenerativeCards';
import type { Notice } from './rules';

type Ev = { at: string; actor: string; kind: 'person' | 'agent' | 'system'; text: string };
type Run = { id: string; status: string; createdAt: string; steps: { id: string; title?: string; status: string }[]; mine: boolean };
const LIVE = ['queued', 'running', 'waiting_approval'];
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const ICON = { person: '♙', agent: '✦', system: '•' } as const;

export function CaseActivity({ n, onNotice, toast }: { n: Notice; onNotice: (x: Notice) => void; toast: (m: string) => void }) {
  const [data, setData] = useState({ events: [] as Ev[], runs: [] as Run[] });
  const [show, setShow] = useState('all' as 'all' | 'person' | 'agent'); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { api.get<{ events: Ev[]; runs: Run[] }>(`/v1/tax/notices/${n.id}/activity`).then(setData).catch(() => {}); }, [n.id, n.timeline.length]);
  const addNote = async () => {
    if (!note.trim()) return; setBusy(true);
    try { onNotice((await api.post<{ notice: Notice }>(`/v1/tax/notices/${n.id}/activity`, { text: note.trim() })).notice); setNote(''); } catch (e: any) { toast(e?.message || String(e)); } finally { setBusy(false); }
  };
  const list = data.events.filter((e) => show === 'all' || e.kind === show || (show === 'person' && e.kind === 'system'));
  const count = (k: 'person' | 'agent') => data.events.filter((e) => e.kind === k).length;
  return <div className="tx-panel tx-issue" data-testid="case-activity">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><h4 style={{ margin: 0 }}>Case activity</h4>
      <div className="tx-tabs" role="tablist" style={{ margin: 0, border: 0 }}>{([['all', `All · ${data.events.length}`], ['person', `People · ${count('person')}`], ['agent', `Helm agent · ${count('agent')}`]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={show === k} className={show === k ? 'tx-active' : ''} onClick={() => setShow(k)}>{l}</button>)}</div></div>
    {data.runs.length > 0 && <div className="tx-evidence" style={{ marginTop: 10 }}>Workflows on this case: {data.runs.slice(0, 3).map((r) => `${r.status.replace('_', ' ')} (${r.steps.filter((s) => s.status === 'succeeded').length}/${r.steps.length} steps, ${when(r.createdAt)})`).join(' · ')}</div>}
    <form style={{ display: 'flex', gap: 8, margin: '12px 0' }} onSubmit={(e) => { e.preventDefault(); void addNote(); }}>
      <input className="tx-search" style={{ flex: 1, width: 'auto' }} aria-label="Add a note to this case" placeholder="Add a note for the team (who called, what the client said…)" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="tx-btn tx-primary" disabled={busy || !note.trim()}>Add note</button></form>
    <div className="tx-activity" style={{ padding: 0 }}>{list.map((e, k) => <div className="tx-activity-row" key={k}><div className="tx-activity-dot" title={e.kind}>{ICON[e.kind]}</div><div><b>{e.text}</b><small>{e.actor || 'Helm'} · {when(e.at)}</small></div></div>)}
      {!list.length && <small style={{ color: 'var(--muted)' }}>Nothing here yet.</small>}</div>
  </div>;
}

const NR_FACTS: Record<string, string> = {
  NR0: 'exception: … (only if the draft still fails a check when you approve)', NR2: '', NR3: '', NR4: 'exception: … (only if a check still fails)',
  NR5: 'task: what Helm should change (add re-verify to re-check evidence first)', NR6: 'ack: acknowledgement number from the portal, date: YYYY-MM-DD', NR7: 'outcome: Hearing scheduled, next date: YYYY-MM-DD, note: …',
};
type Pb = { id: string; name: string; description: string; code: string };
export function CaseWorkflow({ n, reload, toast }: { n: Notice; reload: () => void; toast: (m: string) => void }) {
  const [runs, setRuns] = useState([] as (Run & { playbookId?: string })[]); const [pbs, setPbs] = useState([] as Pb[]); const [busy, setBusy] = useState(false);
  const [code, setCode] = useState(''); const [text, setText] = useState('');
  const load = () => api.get<{ runs: Run[]; playbooks: Pb[] }>(`/v1/tax/notices/${n.id}/workflows`).then((r) => { setRuns(r.runs); setPbs(r.playbooks); }).catch(() => {});
  useEffect(() => { void load(); }, [n.id]);
  const submitted = /^(Submitted|Awaiting|Further|Hearing|Assessment|Demand|Relief|Appeal|Closed)/.test(n.status);
  const pick = code || (submitted ? 'NR7' : n.approval ? 'NR6' : n.draft ? 'NR4' : 'NR3'); // suggest the next workflow for where the case stands
  const pb = pbs.find((p) => p.code === pick);
  const live = runs.some((r) => LIVE.includes(r.status));
  useEffect(() => { if (!live) return; const t = setInterval(() => { void load(); reload(); }, 5000); return () => clearInterval(t); }, [live, n.id]); // the case fills in as steps finish
  const start = async () => {
    if (!pb) return; setBusy(true);
    try { await api.post(`/v1/tax/notices/${n.id}/workflows`, { playbookId: pb.id, ...(text.trim() ? { text: text.trim() } : {}) }); toast(`${pb.name} started — approve its CA step when it asks`); setText(''); await load(); reload(); }
    catch (e: any) { toast(e?.message || String(e)); } finally { setBusy(false); }
  };
  const nameOf = (r: { playbookId?: string }) => pbs.find((p) => p.id === r.playbookId)?.name || 'Notice workflow';
  return <div className="tx-issue-grid" data-testid="case-workflow">
    <div className="tx-panel tx-issue"><div className="tx-eyebrow">Notice → reply workflows</div><h4>{pb?.name ?? 'Workflows'}</h4>
      <select aria-label="Workflow" value={pick} onChange={(e) => { setCode(e.currentTarget.value); setText(''); }} style={{ width: '100%', margin: '4px 0 8px' }}>{pbs.map((p) => <option key={p.code} value={p.code} disabled={submitted && p.code !== 'NR7'}>{p.name.startsWith(p.code) ? p.name : `${p.code} ${p.name}`}</option>)}</select>
      {pb && <p>{pb.description} Every CA decision is an approval step: Helm stops and waits for you.</p>}
      {NR_FACTS[pick] && <input className="tx-search" style={{ width: '100%' }} aria-label="Facts for this workflow" placeholder={NR_FACTS[pick]} value={text} onChange={(e) => setText(e.target.value)} />}
      <div className="tx-actions" style={{ marginTop: 10 }}><button className="tx-btn tx-primary" disabled={busy || live || !pb || (pick === 'NR5' && !/task\s*:/i.test(text)) || (pick === 'NR6' && !/ack\s*:/i.test(text)) || (pick === 'NR7' && !/outcome\s*:/i.test(text))} onClick={() => void start()}>{live ? 'Workflow running…' : '▶ Start'}</button></div>
      <div className="tx-evidence" style={{ marginTop: 12 }}>From chat: run {pick} {n.ref || n.id}{NR_FACTS[pick] ? `, ${NR_FACTS[pick].split(' (')[0]}` : ''}</div></div>
    <div className="tx-panel tx-issue"><div className="tx-eyebrow">Runs on this case</div>
      {!runs.length && <p>No workflow has run on this case yet.</p>}
      {runs.slice(0, 5).map((r) => r.mine ? <div key={r.id} style={{ marginBottom: 10 }}><UiCardView card={{ kind: 'workflow_run', runId: r.id, title: nameOf(r) }} messageId={`case-${n.id}`} /></div>
        : <div key={r.id} className="tx-evidence" style={{ marginBottom: 8 }}>{nameOf(r)} · started by a colleague · {r.status.replace('_', ' ')} · {when(r.createdAt)}</div>)}
    </div>
  </div>;
}

// T-F7: where the reply cycle stands (intake → research → draft → CA review rounds → submission → follow-up).
export function CycleTimeline({ n }: { n: Notice }) {
  const d: any = n, auto = n.evidence.filter((e) => e.auto);
  const steps: [string, boolean, string?][] = [
    ['Notice read', true, n.intake ? 'extracted' : 'entered'],
    ['Evidence matched', auto.length > 0, auto.length ? `${auto.filter((e) => e.verification === 'Verified').length}/${auto.length} verified` : undefined],
    ['Investigated', !!d.findings?.length],
    ['Strategy validated', !!d.strategy?.validatedBy, d.strategy?.validatedBy],
    ['Draft ready', !!n.draft && !!d.draft?.validation?.ready, n.draft ? `v${d.draft.version ?? 1}` : undefined],
    ['CA review', !!n.approval, d.rounds ? `${d.rounds} return${d.rounds > 1 ? 's' : ''}` : undefined],
    ['Submitted', !!d.submission, d.submission?.ackNumber],
    ['Follow-up', !!d.followups?.length, d.followups?.length ? n.status : undefined],
  ];
  const at = steps.findIndex((s) => !s[1]);
  return <ol className="tx-cycle" aria-label="Reply cycle">{steps.map(([l, done, note], k) => <li key={l} className={done ? 'tx-done' : k === at ? 'tx-now' : ''}><span>{done ? '✓' : k + 1}</span><b>{l}</b>{note && <small>{note}</small>}</li>)}</ol>;
}

// T-F5: the CA reviews each point: the department's ask beside Helm's position, the evidence and the law.
export function ReviewBoard({ n }: { n: Notice }) {
  const d: any = n; const fnd = new Map((d.findings ?? []).map((f: any) => [f.issue, f])); const strat = new Map((d.strategy?.rows ?? []).map((s: any) => [s.issue, s]));
  const law = (d.legal ?? []) as any[];
  return <div className="tx-panel tx-issue" data-testid="review-board"><div className="tx-eyebrow">CA review · point by point</div><h4>Department's ask vs Helm's position</h4>
    {!d.findings?.length && <p>Run the investigation first — Helm's position per point comes from it.</p>}
    {n.issues.map((iss, k) => {
      const id = `Issue ${String(k + 1).padStart(2, '0')}`, f: any = fnd.get(id), s: any = strat.get(id);
      const need = n.evidence.filter((e) => e.issue === id && e.auto && ['Missing', 'Incomplete', 'Conflicting'].includes(e.verification)).map((e) => e.doc);
      return <div key={id} className="tx-review-row">
        <div><small className="tx-eyebrow">{id} · Department asks</small><p>{iss.ask}{iss.amount ? <b> (₹{iss.amount})</b> : null}</p></div>
        <div><small className="tx-eyebrow">Helm's position</small><p>{iss.status === 'Not applicable' ? 'Not applicable to the assessee.' : s ? <><b>{s.support}.</b> {s.approach}</> : '—'}</p>{f && iss.status !== 'Not applicable' && <small>{f.finding}</small>}</div>
        <div><small className="tx-eyebrow">Evidence</small><p>{iss.status === 'Not applicable' ? 'Not needed' : f ? `${f.supporting.length} supporting · ${f.contradicting.length} contradicting · ${f.missing.length} missing` : '—'}</p>{need.length > 0 && iss.status !== 'Not applicable' && <small style={{ color: 'var(--red)' }}>Still needed from the client: {need.join(', ')}</small>}</div>
      </div>;
    })}
    {law.length > 0 && <div className="tx-evidence" style={{ marginTop: 10 }}>Law: {law.map((l) => `${l.provision} (${l.status})`).join(' · ')} — unverified citations stay out of the reply until a CA verifies them on an official .gov.in / .nic.in page.</div>}
  </div>;
}
