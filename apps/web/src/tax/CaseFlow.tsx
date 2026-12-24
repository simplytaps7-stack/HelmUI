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

export function CaseWorkflow({ n, reload, toast }: { n: Notice; reload: () => void; toast: (m: string) => void }) {
  const [runs, setRuns] = useState([] as Run[]); const [busy, setBusy] = useState(false);
  const load = () => api.get<{ runs: Run[] }>(`/v1/tax/notices/${n.id}/workflows`).then((r) => setRuns(r.runs)).catch(() => {});
  useEffect(() => { void load(); }, [n.id]);
  const live = runs.some((r) => LIVE.includes(r.status));
  useEffect(() => { if (!live) return; const t = setInterval(() => { void load(); reload(); }, 5000); return () => clearInterval(t); }, [live, n.id]); // the case fills in as steps finish
  const start = async () => {
    setBusy(true);
    try { await api.post(`/v1/tax/notices/${n.id}/workflows`, {}); toast('Workflow started — Helm finds evidence and investigates, then waits for your approval'); await load(); reload(); }
    catch (e: any) { toast(e?.message || String(e)); } finally { setBusy(false); }
  };
  return <div className="tx-issue-grid" data-testid="case-workflow">
    <div className="tx-panel tx-issue"><div className="tx-eyebrow">Workflow</div><h4>Tax notice reply</h4>
      <p>Helm runs the case for you: find and verify evidence → investigate every issue → <b>you approve</b> the evidence, findings and strategy → Helm records the validation → AI draft with the rule check. Approve &amp; lock and submission stay with you.</p>
      <button className="tx-btn tx-primary" disabled={busy || live} onClick={() => void start()}>{live ? 'Workflow running…' : '▶ Start workflow on this case'}</button>
      <div className="tx-evidence" style={{ marginTop: 12 }}>You can also start it from chat: run Tax notice reply {n.ref || n.id}</div></div>
    <div className="tx-panel tx-issue"><div className="tx-eyebrow">Runs on this case</div>
      {!runs.length && <p>No workflow has run on this case yet.</p>}
      {runs.slice(0, 5).map((r) => r.mine ? <div key={r.id} style={{ marginBottom: 10 }}><UiCardView card={{ kind: 'workflow_run', runId: r.id, title: 'Tax notice reply' }} messageId={`case-${n.id}`} /></div>
        : <div key={r.id} className="tx-evidence" style={{ marginBottom: 8 }}>Started by a colleague · {r.status.replace('_', ' ')} · {when(r.createdAt)}</div>)}
    </div>
  </div>;
}
