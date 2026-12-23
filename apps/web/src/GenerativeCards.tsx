// @ts-nocheck
import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { useStore } from './store';
import { Btn, Card, Field } from './ui';
import RunCard from './companion/RunCard';
import type { UiCard } from './types';

function clamp(n:number,min:number,max:number){ return Math.max(min, Math.min(max,n)); }

export function UiCardView({ card, messageId }: { card: UiCard; messageId: string }) {
  const { chooseOption, sendMessage, threadId, decideAction, open, workspace, navigate } = useStore();
  const [values, setValues] = useState<Record<string,string>>(card.kind==='form' ? (card.values||{}) : {});
  const [submitted, setSubmitted] = useState(false);

  if (card.kind === 'workflow_run') return (card as any).companion ? <RunCard runId={card.runId} title={card.title} /> : <WorkflowRunCard runId={card.runId} title={card.title} />;
  if (card.kind === 'text') return <Card style={{padding:16}}><div style={{whiteSpace:'pre-wrap'}}>{card.text}</div></Card>;

  if (card.kind === 'choice') {
    const selected = (card as any).selectedId;
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      <div style={{fontWeight:600}}>{card.title}</div>
      <div className="row" style={{gap:8,flexWrap:'wrap'}}>
        {card.options.map(o => <Btn key={o.id} small primary={!selected} disabled={!!selected} onClick={()=>void chooseOption(threadId,messageId,o.id)}>{o.label}</Btn>)}
      </div>
      {selected && <div className="small muted">Selected: {card.options.find(o=>o.id===selected)?.label || selected}</div>}
    </Card>;
  }

  if (card.kind === 'buttons') {
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      {card.title && <div style={{fontWeight:600}}>{card.title}</div>}
      <div className="row" style={{gap:8,flexWrap:'wrap'}}>
        {card.buttons.map(b => (b as any).href ? <a key={b.id} className={`btn ${b.variant==='primary' ? 'primary' : ''}`} style={{textDecoration:'none'}} href={(b as any).href} target={/^https?:/.test((b as any).href) ? '_blank' : undefined} rel="noreferrer">{b.label}</a>
          : <Btn key={b.id} small primary={b.variant==='primary'} danger={b.variant==='danger'} onClick={()=>{ if ((b as any).openSection) navigate((b as any).openSection); else sendMessage(b.prompt || b.label); }}>{b.label}</Btn>)}
      </div>
    </Card>;
  }

  if (card.kind === 'form') {
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      <div style={{fontWeight:600}}>{card.title}</div>
      {card.fields.map(f => <Field key={f.name} label={f.label} textarea={f.type==='textarea'} type={f.type==='textarea'?undefined:(f.type||'text')} value={values[f.name]||''} placeholder={f.placeholder} onChange={(e:any)=>setValues(v=>({...v,[f.name]:e.target.value}))} />)}
      <Btn primary small disabled={submitted} onClick={()=>{ setSubmitted(true); sendMessage(`Form submission: ${card.title}\n` + card.fields.map(f=>`- ${f.label}: ${values[f.name]||''}`).join('\n')); }}>{submitted ? 'Submitted' : (card.submitLabel||'Submit')}</Btn>
    </Card>;
  }

  if (card.kind === 'table') {
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      {card.title && <div style={{fontWeight:600}}>{card.title}</div>}
      <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}>
        <thead><tr>{card.columns.map(c=><th key={c} style={{textAlign:'left',padding:'6px 8px',borderBottom:'1px solid var(--line)'}}>{c}</th>)}</tr></thead>
        <tbody>{card.rows.map((r,i)=><tr key={i}>{r.map((cell,j)=><td key={j} style={{padding:'6px 8px',borderBottom:'1px solid var(--line-soft,var(--line))',overflowWrap:'anywhere'}}>{String(cell ?? '')}</td>)}</tr>)}</tbody>
      </table></div>
    </Card>;
  }

  if (card.kind === 'chart') {
    const max = Math.max(1,...card.values);
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      {card.title && <div style={{fontWeight:600}}>{card.title}</div>}
      <div style={{display:'flex',alignItems:'end',gap:8,height:160}}>
        {card.values.map((v,i)=><div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:6}}>
          <div className="small muted">{v}</div>
          <div style={{width:'100%',maxWidth:42,height:`${Math.round((v/max)*110)}px`,background:'var(--accent)',borderRadius:8,opacity:.85}} />
          <div className="small muted" style={{textAlign:'center',wordBreak:'break-word'}}>{card.labels[i]||''}</div>
        </div>)}
      </div>
    </Card>;
  }

  if (card.kind === 'progress') {
    const max = card.max || 100; const pct = clamp((card.value/max)*100,0,100);
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:8}}>
      <div className="between"><div style={{fontWeight:600}}>{card.title}</div><div className="small muted">{Math.round(pct)}%</div></div>
      <div style={{height:10,background:'var(--surface-2)',borderRadius:999,overflow:'hidden'}}><div style={{width:`${pct}%`,height:'100%',background:'var(--accent)'}} /></div>
      {(card.status||card.detail) && <div className="small muted">{[card.status, card.detail].filter(Boolean).join(' - ')}</div>}
    </Card>;
  }

  if (card.kind === 'task') {
    if (card.taskId) {
      const t = workspace?.tasks?.find?.((x:any)=>x.id===card.taskId); // fallback
    }
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:8}}>
      <div className="between"><div style={{fontWeight:600}}>{card.title || 'Task'}</div><span className="chip">{card.status || 'queued'}</span></div>
      {card.detail && <div className="muted">{card.detail}</div>}
      {card.taskId && <Btn small onClick={()=>open({type:'task', taskId: card.taskId})}>Open task</Btn>}
    </Card>;
  }

  if (card.kind === 'approval') {
    const action = card.actionId ? workspace.actions.find(a=>a.id===card.actionId) : undefined;
    const status = action?.status || card.status || 'awaiting_review';
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      <div className="between"><div style={{fontWeight:600}}>{card.title}</div><span className="chip">{status}</span></div>
      {card.detail && <div className="muted">{card.detail}</div>}
      {action?.status==='awaiting_review' && <div className="row" style={{gap:8,flexWrap:'wrap'}}><Btn small primary onClick={()=>void decideAction(action.id,'approve')}>Approve</Btn><Btn small danger onClick={()=>void decideAction(action.id,'deny')}>Deny</Btn><Btn small onClick={()=>open({type:'review', action})}>Review</Btn></div>}
      {!action && card.actionId && <div className="small muted">Action {card.actionId}</div>}
    </Card>;
  }

  if (card.kind === 'browser') {
    const b = card.browserId ? workspace.browsers.find(x=>x.id===card.browserId) : null;
    const shot = b ? `/v1/${b.mode==='desktop'?'computer':'browser'}/sessions/${encodeURIComponent(b.id)}/screenshot` : '';
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      <div className="between"><div style={{fontWeight:600}}>{card.title || b?.title || 'Browser session'}</div><span className="chip">{b?.status || 'ready'}</span></div>
      {shot && <img src={shot} alt="Browser preview" style={{width:'100%',borderRadius:12,border:'1px solid var(--line)',background:'#111',maxHeight:260,objectFit:'contain'}} />}
      <div className="small muted" style={{wordBreak:'break-all'}}>{card.url || b?.url || ''}</div>
      {b && <Btn small primary onClick={()=>open({type:'browser', browser:b})}>Open interactive view</Btn>}
    </Card>;
  }

  if (card.kind === 'file') {
    const f = card.fileId ? workspace.files.find(x=>x.id===card.fileId) : null;
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:8}}>
      <div style={{fontWeight:600}}>{card.name || f?.name || 'File'}</div>
      <div className="small muted">{card.mimeType || f?.mimeType || ''}</div>
      {(f?.url || card.url) && <a href={f?.url || card.url} target="_blank" rel="noreferrer" className="small">Open file</a>}
      {f && <Btn small onClick={()=>open({type:'file', file:f})}>Preview</Btn>}
    </Card>;
  }

  return null;
}

export const RUN_EVENTS = ['run.started','run.resumed','run.succeeded','run.failed','run.waiting_approval','step.started','step.resumed_after_restart','step.succeeded','step.failed','step.retry_scheduled','step.waiting_approval'];
const STEP_ICON: Record<string,string> = { succeeded:'✓', failed:'✕', running:'●', waiting_approval:'⏸', skipped:'–', cancelled:'–' };
// One-line result per step from the tool output (backend truth, never model text).
function stepSummary(st:any): string {
  if (st?.error) return String(st.error).slice(0,140);
  const o = st?.output?.output; if (!o || typeof o !== 'object') return '';
  if (o.lead && 'duplicate' in o) return o.duplicate ? `Existing lead: ${o.lead.name}` : `New lead: ${o.lead.name}`;
  if (typeof o.score === 'number') return `Score ${o.score} · ${o.priority}${o.stageChanged ? ` · ${o.stageChanged}` : ''}`;
  if (Array.isArray(o.matches)) return o.matches.length ? `${o.matches.length} match${o.matches.length>1?'es':''}: ${o.matches.map((m:any)=>m.title).join(', ')}` : 'No available match';
  if (o.status && Array.isArray(o.guardrails)) return `${o.channel || ''} ${o.status}${o.blockedBy?.length ? ` (${o.blockedBy.join(', ')})` : ''}`.trim();
  if (o.reason) return String(o.reason);
  if (o.nextAction) return `Next: ${o.nextAction}`;
  return '';
}
function WorkflowRunCard({ runId, title }: { runId: string; title: string }) {
  const [run, setRun] = useState<any>(null);
  useEffect(() => {
    let alive = true;
    const load = () => { api.get<any>(`/v1/workflow-runs/${runId}`).then((r)=>{ if (alive) setRun(r.run); }).catch(()=>{}); };
    load();
    const es = new EventSource(`/v1/workflow-runs/${runId}/events`);
    RUN_EVENTS.forEach((e)=>es.addEventListener(e, load));
    es.addEventListener('done', () => { load(); es.close(); });
    return () => { alive = false; es.close(); };
  }, [runId]);
  const steps = Array.isArray(run?.stepStates) ? run.stepStates : [];
  const done = steps.filter((s:any)=>['succeeded','skipped'].includes(s.status)).length;
  return <div data-testid="workflow-run-card"><Card style={{padding:14,display:'flex',flexDirection:'column',gap:8}}>
    <div className="between"><div style={{fontWeight:600}}>{title}</div><span className="chip">{run ? `${run.status} ${done}/${steps.length}` : 'loading'}</span></div>
    <ol aria-live="polite" style={{listStyle:'none',margin:0,padding:0,display:'flex',flexDirection:'column',gap:6}}>
      {steps.map((st:any)=>{ const sum = stepSummary(st); return <li key={st.id} style={{display:'flex',gap:8,alignItems:'baseline',fontSize:12}}>
        <span aria-hidden style={{width:14,textAlign:'center',color: st.status==='failed' ? 'var(--danger, #c33)' : st.status==='succeeded' ? 'var(--accent)' : 'var(--muted)'}}>{STEP_ICON[st.status] || '○'}</span>
        <span><b style={{fontWeight:600}}>{st.title || st.id}</b> <span className="muted">· {st.status}</span>{sum && <span style={{display:'block'}} className="small muted">{sum}</span>}</span>
      </li>; })}
    </ol>
    {run && <AskApproval steps={steps} reload={() => api.get<any>(`/v1/workflow-runs/${runId}`).then((r)=>setRun(r.run)).catch(()=>{})} />}
    {run?.error && <div className="small" style={{color:'var(--danger, #c33)'}}>{/denied/i.test(run.error) ? 'You declined. Nothing was sent to the client.' : run.error}</div>}
    {run && <LiveAudit runId={runId} run={run} steps={steps} />}
  </Card></div>;
}

// Ask step: show the exact draft and let the owner approve or decline before anything reaches the client.
function AskApproval({ steps, reload }: { steps: any[]; reload: () => void }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [value, setValue] = useState('');
  const waiting = steps.find((s:any)=>s.status==='waiting_approval');
  const actionId = waiting?.actionId || waiting?.output?.approvalActionId;
  if (!waiting || !actionId) return null;
  const draft = steps.find((s:any)=>s.id==='prepare')?.output?.output;
  const decide = async (d: 'approve'|'deny') => { setBusy(true); setErr(''); try { await api.post(`/v1/actions/${actionId}/${d}`, { idempotencyKey: `ask:${actionId}:${d}` }); reload(); } catch (e:any) { setErr(e?.message || 'Could not record your decision. Try again.'); } finally { setBusy(false); } };
  // Case workflows (N1-N36): show the last drafted message; a "[you]" step takes the official number instead of a plain approve.
  const at = steps.indexOf(waiting); const caseDraft = steps.slice(0, at).reverse().map((s:any)=>s.output?.output).find((o:any)=>o?.body && o?.to);
  const portal = String(waiting.title||'').startsWith('[you] ');
  const submit = async () => { setBusy(true); setErr(''); try { await api.post(`/v1/re/ops/portal/${actionId}`, { value: value.trim() }); setValue(''); reload(); } catch (e:any) { setErr(e?.message || 'Could not save. Try again.'); } finally { setBusy(false); } };
  if (portal) return <div data-testid="portal-step" role="group" aria-label="Your step on the official portal" style={{border:'1px solid #c9b6d3',background:'#faf6fc',borderRadius:10,padding:10,display:'flex',flexDirection:'column',gap:6}}>
    <b style={{fontSize:13}}>Your step: {String(waiting.title).slice(6)}</b>
    <div className="small muted">Helm cannot do this step on the government portal for you. Do it there, then enter the number or date here and the workflow continues.</div>
    <input className="search" aria-label="Number or date from the portal" placeholder="e.g. reference number" value={value} onChange={e=>setValue(e.target.value)} onKeyDown={e=>{ if (e.key==='Enter' && value.trim() && !busy) void submit(); }} />
    {err && <div className="small" role="alert" style={{color:'var(--danger, #c33)'}}>{err}</div>}
    <div className="row" style={{gap:8}}><Btn small primary disabled={busy || !value.trim()} onClick={()=>void submit()}>Save and continue</Btn><Btn small danger disabled={busy} onClick={()=>void decide('deny')}>Stop workflow</Btn></div>
  </div>;
  return <div data-testid="ask-approval" role="group" aria-label="Approval needed" style={{border:'1px solid #e5c58a',background:'#fffaf0',borderRadius:10,padding:10,display:'flex',flexDirection:'column',gap:6}}>
    <b style={{fontSize:13}}>{draft || caseDraft ? 'Your approval is needed before Helm messages the client' : `Your approval is needed: ${String(waiting.title||'').replace(/^Approve: /,'')}`}</b>
    {!draft && caseDraft && <div className="small"><span className="muted">To {String(caseDraft.to).startsWith('lead:') ? 'the client' : String(caseDraft.to).replace(/^email:/,'')}{caseDraft.queued>1?` · ${caseDraft.queued} messages queued`:''}</span><pre style={{whiteSpace:'pre-wrap',font:'inherit',margin:'6px 0 0',background:'#fff',border:'1px solid var(--line, #eee)',borderRadius:8,padding:8}}>{caseDraft.subject}{'\n\n'}{caseDraft.body}</pre></div>}
    {draft && <div className="small"><span className="muted">To {draft.lead} via {draft.channel}{draft.to ? ` (${draft.to})` : ''}</span><pre style={{whiteSpace:'pre-wrap',font:'inherit',margin:'6px 0 0',background:'#fff',border:'1px solid var(--line, #eee)',borderRadius:8,padding:8}}>{draft.preview}</pre></div>}
    <div className="small muted">Approve: Helm runs the automatic safety checks (consent, quiet hours, frequency) and sends. Decline: nothing is sent.</div>
    {err && <div className="small" role="alert" style={{color:'var(--danger, #c33)'}}>{err}</div>}
    <div className="row" style={{gap:8}}><Btn small primary disabled={busy} onClick={()=>void decide('approve')}>{draft || caseDraft ? 'Approve and send' : 'Approve'}</Btn><Btn small danger disabled={busy} onClick={()=>void decide('deny')}>Decline</Btn></div>
  </div>;
}

// lead_chat.md §11: behind-the-scenes view of the same run. Read-only; "done" only from backend evidence.
const AUDIT_TABS = ['Timeline','Tools','Models','Approvals','Safety','Audit','Self-improvement', 'Flow'] as const;
const hhmmss = (iso?: string) => iso ? new Date(iso).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit', second:'2-digit' }) : '';
function findGuardrails(v: any, out: any[] = [], depth = 0): any[] {
  if (!v || typeof v !== 'object' || depth > 4) return out;
  if (Array.isArray(v.guardrails)) out.push(...v.guardrails);
  for (const k of Object.keys(v)) if (k !== 'guardrails' && typeof v[k] === 'object') findGuardrails(v[k], out, depth + 1);
  return out;
}
// Flow view: the run as a live step diagram; the pointer glides to the step Helm is on (read-only, no clicks are replayed).
const FLOW_ROW = 28;
const flowColor = (st: string) => st === 'succeeded' ? '#4f7a5a' : st === 'failed' ? '#a3524f' : st === 'running' ? 'var(--accent, #6b4f7a)' : st === 'waiting_approval' ? '#b07a2a' : '#b9b0bc';
function RunFlow({ run, steps }: { run: any; steps: any[] }) {
  const nodes = [{ id: '_start', title: 'Start', status: 'succeeded' }, ...steps, { id: '_end', title: run?.status === 'failed' ? 'Stopped' : 'Done', status: ['succeeded', 'failed'].includes(run?.status) ? run.status : 'pending' }];
  let at = nodes.findIndex((n) => n.status === 'running' || n.status === 'waiting_approval');
  if (at < 0) at = Math.max(0, nodes.map((n) => n.status).lastIndexOf(nodes.some((n) => n.status === 'failed') ? 'failed' : 'succeeded'));
  return <div data-testid="run-flow" style={{position:'relative',padding:'4px 0 4px 26px'}}>
    <style>{`@keyframes helmFlowPulse{0%,100%{box-shadow:0 0 0 0 rgba(107,79,122,.45)}50%{box-shadow:0 0 0 5px rgba(107,79,122,0)}} .helm-flow-ptr{transition:transform .5s cubic-bezier(.3,.7,.2,1)} @media (prefers-reduced-motion: reduce){.helm-flow-ptr{transition:none}.helm-flow-dot{animation:none!important}}`}</style>
    <span aria-hidden className="helm-flow-ptr" style={{position:'absolute',left:2,top:4,fontSize:13,lineHeight:`${FLOW_ROW}px`,color:'var(--accent, #6b4f7a)',transform:`translateY(${at * FLOW_ROW}px)`}}>➤</span>
    <div style={{position:'absolute',left:33,top:4 + FLOW_ROW / 2,height:(nodes.length - 1) * FLOW_ROW,borderLeft:'2px solid #e3dbe4'}} />
    {nodes.map((n, i) => <div key={n.id} aria-current={i === at ? 'step' : undefined} style={{display:'flex',alignItems:'center',gap:10,height:FLOW_ROW,position:'relative'}}>
      <span className="helm-flow-dot" style={{width:12,height:12,borderRadius:99,background:flowColor(n.status),flex:'none',animation:n.status === 'running' ? 'helmFlowPulse 1.4s infinite' : undefined}} />
      <span className="small" style={{fontWeight:i === at ? 600 : 400}}>{n.title || n.id}</span><span className="small muted">{n.status === 'pending' ? '' : n.status.replace('_', ' ')}</span>
    </div>)}
  </div>;
}

export function LiveAudit({ runId, run, steps }: { runId: string; run: any; steps: any[] }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<(typeof AUDIT_TABS)[number]>('Timeline');
  const [audit, setAudit] = useState<any>(null);
  useEffect(() => { if (open) api.get<any>(`/v1/workflow-runs/${runId}/audit`).then((r) => setAudit(r.audit)).catch(() => {}); }, [open, runId, run?.status, run?.updatedAt]);
  const rows: string[][] = useMemo(() => {
    if (!audit) return [];
    const tl: any[] = audit.timeline || [];
    if (tab === 'Timeline') return tl.map((e) => [hhmmss(e.at), e.source === 'approval' ? 'Approval' : 'Helm orchestrator', `${e.event}${e.stepId ? ` · ${e.stepId}` : ''}`]);
    if (tab === 'Tools') return steps.map((st) => [st.tool || st.kind, st.status, stepSummary(st) || '-']);
    if (tab === 'Models') return [[`${audit.modelUsage?.llmCalls ?? 0} calls`, `${audit.modelUsage?.tokens ?? 0} tokens`, audit.modelUsage?.note || '']];
    if (tab === 'Approvals') return (audit.approvals || []).map((a: any) => [a.title, a.status, hhmmss(a.decidedAt)]);
    if (tab === 'Safety') return steps.flatMap((st) => findGuardrails(st.output).map((g: any) => [st.title || st.id, g.check, `${g.pass ? 'OK' : 'BLOCKED'} · ${g.detail || ''}`]));
    if (tab === 'Audit') return [['Run', `${audit.run?.id} · v${audit.run?.playbookVersion}`, `${audit.run?.trigger} · ${audit.run?.status}`], ...steps.map((st) => [st.title || st.id, st.idempotencyKey || '-', st.actionId || (st.output?.output?.actionId ?? '-')])];
    return tl.filter((e) => String(e.event).startsWith('harness2')).map((e) => [hhmmss(e.at), e.data?.outcome || e.event, e.data?.adoptedVersion ? `draft v${e.data.adoptedVersion} (needs review)` : `baseline ${e.data?.baseline?.score ?? '-'}`]);
  }, [audit, tab, steps]);
  const empty: Record<string, string> = { Approvals: 'No approval needed (policy lead.autonomy.v2: guardrails run automatically).', Safety: 'No send in this run, so no guardrail checks.', 'Self-improvement': 'No improvement activity for this run.' };
  return <details onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="live-audit">
    <summary className="small muted" style={{cursor:'pointer'}}>Live execution & audit</summary>
    <div role="tablist" aria-label="Execution views" style={{display:'flex',flexWrap:'wrap',gap:4,margin:'8px 0'}}>
      {AUDIT_TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className="chip" onClick={() => setTab(t)} style={{cursor:'pointer',fontSize:11,padding:'2px 8px',fontWeight: tab === t ? 600 : 400, outline: tab === t ? '1px solid var(--accent)' : 'none'}}>{t}</button>)}
    </div>
    <div role="tabpanel" aria-label={tab} style={{maxHeight:220,overflow:'auto'}}>
      {tab === 'Flow' ? <RunFlow run={run} steps={steps} /> : !audit ? <div className="small muted">Loading…</div> : rows.length ? <table className="small" style={{width:'100%',borderCollapse:'collapse'}}><tbody>
        {rows.map((r, i) => <tr key={i} style={{borderTop:'1px solid var(--line, #eee)'}}>{r.map((c, j) => <td key={j} style={{padding:'3px 6px',verticalAlign:'top',whiteSpace: j === 1 ? 'nowrap' : 'normal',overflowWrap:'anywhere'}}>{c}</td>)}</tr>)}
      </tbody></table> : <div className="small muted">{empty[tab] || 'Nothing yet.'}</div>}
    </div>
  </details>;
}
