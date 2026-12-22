// @ts-nocheck
import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowRight, Bell, CalendarDays, CheckCheck, ChevronRight, CircleDollarSign, CreditCard, FileText, Globe2, Grid2x2Plus, Heart, Lightbulb, Mail, Monitor, Plus, RefreshCw, ScrollText, Settings2, Shield, ShieldCheck, SlidersHorizontal, Square, Target, Trash2, UserPlus, Users, X } from 'lucide-react';
import { useStore } from './store';
import { getPointerSettings, runPointer, setPointerSettings } from './agentPointer';
import { api, type TaskDto, type TaskEventDto } from './api';
import { Btn, Card, CheckRow, Chip, Empty, ErrorNotice, Field, LinkRow, SectionHeading, Sheet } from './ui';
import { fmtDate, fmtTime, relativeDate, statusLabel } from './utils';
import type { AgentTask, Goal, Idea, Monitor as MonitorType } from './types';

export function AgentStatus() {
  const { agent, open } = useStore();
  const task = agent.tasks.find(t => t.status === 'waiting_approval' || t.status === 'waiting_input') || agent.tasks.find(t => t.status === 'running');
  if (!task) return null;
  return <div className="agent-banner"><span className="pulse" /><div className="grow"><div className="strong truncate">{task.title}</div><div className="small truncate">{statusLabel(task.status)}{task.question ? ` - ${task.question}` : ''}</div></div><Btn small ghost onClick={()=>open({type:'task',taskId:task.id})}>View</Btn></div>;
}

function TaskCard({ task, compact, onOpen }: { task: AgentTask; compact?: boolean; onOpen?: () => void }) {
  const { open } = useStore();
  return <Card style={{padding:16, display:'flex', flexDirection:'column', gap:8}}><div className="between"><div style={{fontWeight:600,fontSize:13}}>{task.title}</div><Chip tint={task.status==='succeeded'?'var(--success-soft)':task.status==='failed'?'var(--danger-soft)':'var(--accent-soft)'}>{statusLabel(task.status)}</Chip></div><div className="muted" style={{fontSize:12}}>{task.result || task.prompt}</div><Btn small icon={ArrowRight} onClick={()=>{ onOpen?.(); open({type:'task',taskId:task.id}); }}>View task</Btn></Card>;
}

function EvidenceList({ items }: { items: { id: string; kind: string; title: string; excerpt: string; url?: string }[] }) {
  return <div style={{display:'flex',flexDirection:'column',gap:8}}>{items.map(e => <div key={e.id} style={{padding:'10px 12px',borderRadius:10,background:'var(--bg)',border:'1px solid var(--line)'}}><div className="small" style={{fontSize:10}}>{statusLabel(e.kind)}</div><div style={{fontWeight:600,fontSize:12,marginTop:2}}>{e.title}</div><div className="small" style={{marginTop:4,lineHeight:'18px',display:'-webkit-box',WebkitLineClamp:3,WebkitBoxOrient:'vertical',overflow:'hidden'}}>{e.excerpt}</div>{e.url && <a href={e.url} target="_blank" rel="noreferrer" style={{fontSize:11,color:'var(--accent)'}}>{e.url}</a>}</div>)}</div>;
}

export function TaskDetail({ taskId }: { taskId: string }) {
  const { agent, close } = useStore();
  const local = agent.tasks.find(t => t.id === taskId);
  const [task, setTask] = useState<AgentTask | undefined>(local);
  const [events, setEvents] = useState<TaskEventDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [inputText, setInputText] = useState('');
  const [busy, setBusy] = useState<'input'|'cancel'|null>(null);
  const [actionError, setActionError] = useState('');

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [tRes, eRes] = await Promise.all([
        api.get<{ task: TaskDto }>(`/v1/tasks/${taskId}`),
        api.get<{ events: TaskEventDto[] }>(`/v1/tasks/${taskId}/events`).catch(() => ({ events: [] as TaskEventDto[] })),
      ]);
      const dto = tRes.task;
      setTask({
        id: dto.id, title: dto.title, prompt: dto.prompt, kind: dto.kind as any, status: dto.status as any,
        goalId: dto.goalId, milestoneId: dto.milestoneId, plan: (dto.plan || []) as any, evidence: (dto.evidence || []) as any,
        input: dto.input || {}, state: dto.state || {}, createdAt: dto.createdAt, updatedAt: dto.updatedAt, nextRunAt: dto.nextRunAt,
        actionId: dto.actionId, result: dto.result, error: dto.error, question: dto.question, suggestions: dto.suggestions || [], artifactIds: dto.artifactIds || [],
      } as any);
      setEvents(eRes.events || []);
    } catch (e: any) { setError(e?.message || 'Failed to load task'); }
    finally { if (!silent) setLoading(false); }
  };

  useEffect(() => { void load(); }, [taskId]);

  const current = task || local;
  if (!current && loading) return <Sheet title="Loading task" onClose={close}><div className="muted">Loading task details</div></Sheet>;
  if (!current) return <Sheet title="Task unavailable" onClose={close}><div className="muted">This task is no longer available.</div><ErrorNotice error={error} /></Sheet>;
  const artifacts = agent.artifacts.filter(a => a.taskId === current.id);
  const terminal = ['succeeded','failed','cancelled'].includes(String(current.status));
  const canInput = !terminal;
  const canCancel = !['succeeded','failed','cancelled'].includes(String(current.status));

  const submitInput = async () => {
    const value = inputText.trim(); if (!value) return;
    setBusy('input'); setActionError('');
    try {
      await api.post(`/v1/tasks/${taskId}/input`, { input: { message: value } });
      setInputText('');
      await load(true);
    } catch (e: any) { setActionError(e?.message || 'Failed to send input'); }
    finally { setBusy(null); }
  };
  const cancelTask = async () => {
    setBusy('cancel'); setActionError('');
    try { await api.post(`/v1/tasks/${taskId}/cancel`, {}); await load(true); }
    catch (e: any) { setActionError(e?.message || 'Failed to cancel task'); }
    finally { setBusy(null); }
  };

  return <Sheet title={current.title} subtitle={statusLabel(current.status)} onClose={close} wide>
    <div className="stack">
      <ErrorNotice error={error} />
      <ErrorNotice error={actionError} />
      <Card style={{display:'flex',flexDirection:'column',gap:10}}>
        <div className="between" style={{gap:10,flexWrap:'wrap'}}>
          <div className="row" style={{gap:8,flexWrap:'wrap'}}><Chip tint={terminal ? (current.status==='succeeded'?'var(--success-soft)':'var(--danger-soft)') : 'var(--accent-soft)'}>{statusLabel(current.status)}</Chip><div className="small">Updated {fmtDate(current.updatedAt || current.createdAt)} - {fmtTime(current.updatedAt || current.createdAt)}</div></div>
          <div className="row" style={{gap:8,flexWrap:'wrap'}}><Btn small onClick={()=>void load(true)} disabled={loading || !!busy}>Refresh</Btn>{canCancel && <Btn small danger onClick={()=>void cancelTask()} disabled={busy==='cancel'}>{busy==='cancel'?'Cancelling':'Cancel task'}</Btn>}</div>
        </div>
        <div><div className="small">Prompt</div><div style={{marginTop:6}}>{current.prompt}</div></div>
        {current.result && <div><div className="small">Result</div><div style={{marginTop:6}}>{current.result}</div></div>}
        {current.error && <div><div className="small">Error</div><div style={{marginTop:6,color:'var(--danger)'}}>{String(current.error)}</div></div>}
        {current.question && <div><div className="small">Question</div><div style={{marginTop:6}}>{current.question}</div></div>}
      </Card>

      {(canInput || !!current.question) && <Card style={{display:'flex',flexDirection:'column',gap:10}}>
        <SectionHeading title="Send input" />
        <div className="muted">Send guidance or an answer. Input is saved to the task and recorded in events.</div>
        <Field label="Input" textarea value={inputText} onChange={(e:any)=>setInputText(e.target.value)} placeholder={current.question || 'Provide input for this task'} />
        <div className="row" style={{gap:8,flexWrap:'wrap'}}><Btn primary small disabled={!inputText.trim() || busy==='input' || !canInput} onClick={()=>void submitInput()}>{busy==='input'?'Sending':'Send input'}</Btn>{terminal && <div className="small">Task is {statusLabel(current.status)} and cannot accept input.</div>}</div>
      </Card>}

      <Card><SectionHeading title="Plan" />{(current.plan || []).map((s: any) => <div key={s.id} className="between" style={{padding:'10px 0',borderTop:'1px solid var(--line)'}}><div><div>{s.title}</div>{s.detail && <div className="small">{s.detail}</div>}</div><Chip>{statusLabel(s.status)}</Chip></div>)}{!(current.plan || []).length && <div className="muted">No plan steps recorded.</div>}</Card>
      <Card><SectionHeading title="Events" />{events.map(ev => <div key={ev.id} style={{padding:'10px 0',borderTop:'1px solid var(--line)'}}><div className="between"><div style={{fontWeight:500}}>{ev.title}</div><Chip>{statusLabel(ev.kind)}</Chip></div>{ev.detail && <div className="muted">{ev.detail}</div>}<div className="small">{fmtDate(ev.date)} - {fmtTime(ev.date)}</div></div>)}{!events.length && <div className="muted">{loading ? 'Loading events' : 'No events recorded.'}</div>}</Card>
      {!!artifacts.length && <Card><SectionHeading title="Artifacts" />{artifacts.map(a => <div key={a.id} style={{padding:'12px 0',borderTop:'1px solid var(--line)'}}><div style={{fontWeight:600}}>{a.title}</div><div className="muted">{a.summary}</div></div>)}</Card>}
      {!!current.evidence?.length && <Card><SectionHeading title="Sources" /><EvidenceList items={current.evidence} /></Card>}
    </div>
  </Sheet>;
}

/** Push alerts that arrive with Helm closed. Hidden when the browser or the server cannot send them. */
function PushSettingsCard() {
  const { notify } = useStore();
  const [key, setKey] = useState<string | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const current = async () => (await navigator.serviceWorker.getRegistration('/sw.js'))?.pushManager.getSubscription();
  useEffect(() => {
    if (!('serviceWorker' in navigator && 'PushManager' in window)) return;
    api.get<{ publicKey: string | null }>('/v1/notifications/push/key').then(async (r) => { setKey(r.publicKey); setOn(!!(await current())); }).catch(() => {});
  }, []);
  if (!key) return null;
  const toggle = async () => {
    setBusy(true);
    try {
      if (on) {
        const sub = await current();
        if (sub) { await api.post('/v1/notifications/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
        setOn(false);
      } else {
        if (await Notification.requestPermission() !== 'granted') { notify('Notifications are blocked for this site. Allow them in your browser settings.'); return; }
        await navigator.serviceWorker.register('/sw.js');
        const reg = await navigator.serviceWorker.ready;
        const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
        const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
        await api.post('/v1/notifications/push/subscribe', sub.toJSON());
        setOn(true);
      }
    } catch (e: any) { notify(e?.message || 'Could not change push alerts.'); }
    finally { setBusy(false); }
  };
  return <Card style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <SectionHeading title="Push alerts" />
    <label className="row" style={{ gap: 8, alignItems: 'center' }}><input type="checkbox" checked={on} disabled={busy} onChange={() => void toggle()} /> Alert me on this device, even when Helm is closed</label>
  </Card>;
}

/** P1: lets the user see and tune the pointer the AI uses to operate the app. */
function PointerSettingsCard() {
  const { navigate, notify } = useStore();
  const [p, setP] = useState(getPointerSettings());
  const save = (next: typeof p) => { setP(next); setPointerSettings(next); };
  return <Card style={{display:'flex',flexDirection:'column',gap:12}}>
    <SectionHeading title="AI pointer" />
    <div className="muted">When you ask in chat ("open my files", "click Upload"), Helm moves a pointer and operates the app for you, on every screen and on mobile. It never presses Approve, Deny, Send, Delete or Sign out. Press Esc to stop it.</div>
    <label className="row" style={{gap:8,alignItems:'center'}}><input type="checkbox" checked={p.enabled} onChange={e=>save({ ...p, enabled: e.target.checked })} /> Show the moving pointer (off: steps still run, without animation)</label>
    <div className="field"><label>Pointer speed</label><div className="row" style={{gap:8}}>{(['slow','normal','fast'] as const).map(sp => <Btn key={sp} small primary={p.speed===sp} disabled={!p.enabled} onClick={()=>save({ ...p, speed: sp })}>{sp[0].toUpperCase()+sp.slice(1)}</Btn>)}</div></div>
    <div><Btn small onClick={()=>void runPointer([{ action: 'point', target: 'Try it' }], { navigate, notify })}>Try it</Btn></div>
  </Card>;
}

export function NotificationsSheet() {
  const { agent, close, markNotificationRead, open } = useStore();
  const [alerts, setAlerts] = useState<any[]>([]);
  useEffect(() => { api.get<{ items: any[] }>('/v1/alerts').then(r => setAlerts(r.items || [])).catch(() => setAlerts([])); }, []);
  return <Sheet title="Notifications" subtitle="Results and decisions that need your attention." onClose={close}>
    {alerts.length > 0 && <div className="stack" style={{ marginBottom: 12 }}><div className="small muted">Live alerts</div>{alerts.map(a => <Card key={a.id} style={{ display:'flex', flexDirection:'column', gap:4, borderLeft: `3px solid ${a.kind === 'failed' ? 'var(--danger, #c0392b)' : a.kind === 'approval' ? 'var(--accent)' : a.kind === 'limit' ? '#c98a1a' : 'var(--line, #ddd)'}` }}><div style={{ fontWeight:600 }}>{a.title}</div>{a.detail && <div className="small muted">{a.detail}</div>}<div className="small muted">{relativeDate(a.at)}</div></Card>)}</div>}
    <div className="stack">{agent.notifications.map(n => <Card key={n.id} style={{background:n.read?'var(--surface)':'var(--accent-soft)', display:'flex', flexDirection:'column', gap:8}}><div className="between"><div style={{fontWeight:600,fontSize:13}}>{n.title}</div>{!n.read && <Chip>New</Chip>}</div><div className="muted">{n.body}</div><div className="small">{fmtDate(n.createdAt)} - {fmtTime(n.createdAt)}</div><Btn small onClick={()=>{ markNotificationRead(n.id); if(n.taskId) open({type:'task',taskId:n.taskId}); }}>{n.taskId ? 'View task' : n.read ? 'Read' : 'Mark read'}</Btn></Card>)}
    {!agent.notifications.length && <Empty icon={Bell} title="You're all caught up" detail="Results, meaningful changes and requests for your input will appear here." />}</div>
  </Sheet>;
}

export function IdeasScreen() {
  const { agent, refreshIdeas, acceptIdea, dismissIdea } = useStore() as any;
  const ideas = (agent.ideas || []).filter((i:any) => i.status === 'new');
  return <div className="stack"><div className="between"><div className="small">Inspired by your connected apps</div><Btn small icon={RefreshCw} onClick={()=>void refreshIdeas()}>Find ideas</Btn></div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:12}}>{ideas.map((idea:any) => <Card key={idea.id} style={{display:'flex',flexDirection:'column',gap:10,padding:14}}><div className="row" style={{gap:8,alignItems:'flex-start'}}><div style={{fontSize:16,color:'var(--muted)',lineHeight:1,marginTop:2}}>'</div><div style={{minWidth:0}}><div style={{fontWeight:600,fontSize:13,lineHeight:'20px'}}>{idea.title}</div><div className="small" style={{marginTop:4}}>{idea.reason}</div></div></div><EvidenceList items={(idea.evidence || []).slice(0,2)} /><div className="row" style={{flexWrap:'wrap',gap:8,marginTop:'auto'}}><Btn primary small onClick={()=>void acceptIdea(idea.id)}>Start this</Btn><Btn small onClick={()=>void dismissIdea(idea.id)}>Dismiss</Btn></div></Card>)}</div>
    {!ideas.length && <Empty icon={Lightbulb} title="Room for a good idea" detail="Find ideas from the sources you have granted access to. Each suggestion includes its evidence." />}
  </div>;
}

export function GoalsScreen() {
  const { agent, open, createGoal, toggleMilestone, setGoalStatus, createMonitor, monitorAction } = useStore();
  const [goalOpen, setGoalOpen] = useState(false);
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [title, setTitle] = useState(''); const [desc, setDesc] = useState(''); const [milestones, setMilestones] = useState(''); const [cat, setCat] = useState('Personal');
  const [mTitle, setMTitle] = useState(''); const [mUrl, setMUrl] = useState(''); const [mCond, setMCond] = useState<MonitorType['condition']>('change'); const [mVal, setMVal] = useState(''); const [mInterval, setMInterval] = useState('15');
  return <div className="stack">
    <div><div className="between" style={{marginBottom:8}}><div className="row" style={{gap:10}}><div style={{width:16,height:16,borderRadius:8,border:'5px solid var(--success-soft)',background:'var(--success)'}}/><div style={{fontWeight:600,fontSize:13,color:'var(--success)'}}>Tracking</div></div><Btn small icon={Plus} onClick={()=>setMonitorOpen(true)}>Track</Btn></div>
      {agent.monitors.map(m => <Card key={m.id} style={{marginBottom:8,display:'flex',flexDirection:'column',gap:8}}><div className="between"><div style={{fontWeight:600,fontSize:13}}>{m.title}</div><Chip>{statusLabel(m.status)}</Chip></div><div className="muted">{m.url}</div><div className="small">Every {m.intervalMinutes} min - {m.checks} checks - Next {fmtDate(m.nextCheckAt)} {fmtTime(m.nextCheckAt)}</div><div className="row" style={{flexWrap:'wrap'}}><Btn small onClick={()=>monitorAction(m.id, m.status==='active'?'pause':'resume')}>{m.status==='active'?'Pause':'Resume'}</Btn><Btn small onClick={()=>monitorAction(m.id,'check')}>Check now</Btn><Btn small danger onClick={()=>monitorAction(m.id,'stop')}>Stop</Btn></div></Card>)}
      {!agent.monitors.length && <div className="muted">Ticket prices, a reservation, a page youre watching.</div>}
    </div>
    <div className="divider" />
    <div><div className="row" style={{gap:10,marginBottom:8}}><div style={{width:16,height:16,borderRadius:8,border:'5px solid var(--accent-tint)',background:'var(--accent)'}}/><div style={{fontWeight:600,fontSize:13,color:'var(--accent)'}}>Goals</div></div>
      {agent.goals.map(g => <Card key={g.id} style={{marginBottom:8,display:'flex',flexDirection:'column',gap:10}}><div className="between"><div style={{fontWeight:600,fontSize:13}}>{g.title}</div><Chip tint={g.status==='completed'?'var(--success-soft)':'var(--accent-soft)'}>{statusLabel(g.status)}</Chip></div><div className="muted">{g.description}</div>{g.milestones.map(m => <CheckRow key={m.id} label={m.title} checked={m.done} onChange={()=>toggleMilestone(g.id,m.id)} />)}<div className="row" style={{flexWrap:'wrap'}}><Btn small onClick={()=>setGoalStatus(g.id, g.status==='active'?'paused':'active')}>{g.status==='active'?'Pause':'Resume'}</Btn>{g.status!=='completed' && <Btn small onClick={()=>setGoalStatus(g.id,'completed')}>Complete</Btn>}</div></Card>)}
      {!agent.goals.length && <div className="muted">Big plans start with one small step.</div>}
    </div>
    <div className="divider" />
    <div style={{fontWeight:600,fontSize:13}}>Create a goal</div>
    {[{name:'Health',icon:Heart},{name:'Relationships',icon:Users},{name:'Finances',icon:CircleDollarSign},{name:'Something else',icon:Target}].map(item => <button key={item.name} className="row" style={{width:'100%',padding:'8px 0',border:0,background:'none',textAlign:'left'}} onClick={()=>{ setCat(item.name); setGoalOpen(true); }}><item.icon size={23} color="var(--muted)"/><span style={{flex:1,color:'var(--muted)'}}>{item.name}</span><Plus size={18} color="var(--muted)"/></button>)}

    {goalOpen && <Sheet title="Create a goal" onClose={()=>setGoalOpen(false)}><Field label="Your goal" value={title} onChange={(e:any)=>setTitle(e.target.value)} placeholder="Build a three-month emergency fund" /><Field label="What does success look like?" textarea value={desc} onChange={(e:any)=>setDesc(e.target.value)} /><Field label="Milestones (one per line)" textarea value={milestones} onChange={(e:any)=>setMilestones(e.target.value)} /><Btn primary disabled={!title.trim()} onClick={async ()=>{ await createGoal({ title, description:desc, category:cat, milestones: milestones.split('\n').map(s=>s.trim()).filter(Boolean) }); setTitle(''); setDesc(''); setMilestones(''); setGoalOpen(false); }}>Create goal</Btn></Sheet>}
    {monitorOpen && <Sheet title="Track something" onClose={()=>setMonitorOpen(false)}><Field label="What are you watching?" value={mTitle} onChange={(e:any)=>setMTitle(e.target.value)} /><Field label="Public page URL" value={mUrl} onChange={(e:any)=>setMUrl(e.target.value)} placeholder="https://example.com" /><div className="row" style={{gap:8,flexWrap:'wrap',marginBottom:16}}>{(['change','contains','price_below'] as const).map(c => <Btn key={c} small primary={mCond===c} onClick={()=>setMCond(c)}>{c==='change'?'Page changes':c==='contains'?'Text appears':'Price drops below'}</Btn>)}</div>{mCond!=='change' && <Field label={mCond==='contains'?'Text to look for':'Target price'} value={mVal} onChange={(e:any)=>setMVal(e.target.value)} />}<Field label="Check every (minutes)" value={mInterval} onChange={(e:any)=>setMInterval(e.target.value)} /><Btn primary disabled={!mTitle.trim() || !mUrl.trim()} onClick={()=>{ createMonitor({ title:mTitle, url:mUrl, condition:mCond, value:mVal, intervalMinutes:Number(mInterval)||15 }); setMTitle(''); setMUrl(''); setMVal(''); setMInterval('15'); setMonitorOpen(false); }}>Start tracking</Btn></Sheet>}
  </div>;
}

export function TasksScreen() {
  const { agent, workspace, open, deleteTask, notify } = useStore() as any;
  const [selected, setSelected] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const tasks = [...(agent.tasks || [])].sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  const active = tasks.find(t => t.id === selected) || tasks[0] || null;
  const artifacts = (agent.artifacts || []).filter(a => a.taskId === active?.id);
  const files = (workspace.files || []).filter((f: any) => active?.artifactIds?.includes(f.id) || artifacts.some(a => (a as any).fileId === f.id || a.id === f.id));
  const relatedActions = (workspace.actions || []).filter((a: any) => a.id === active?.actionId || (active as any)?.actionId === a.id);
  const relatedNotifications = (agent.notifications || []).filter(n => n.taskId === active?.id);
  const removeTask = async (id: string) => {
    if (!window.confirm('Delete this task? This cannot be undone.')) return;
    setBusyId(id);
    try { await deleteTask(id); if (selected === id) setSelected(null); }
    catch (e:any) { notify?.(e?.message || 'Failed to delete task.'); }
    finally { setBusyId(null); }
  };

  return <div className="stack">
    <div className="between" style={{ gap: 10, flexWrap: 'wrap' }}>
      <div className="small">Tasks and their related assets in one place.</div>
      <Btn small primary icon={Plus} onClick={() => open({ type: 'delegate' })}>Delegate task</Btn>
    </div>
    {!tasks.length && <Empty icon={CheckCheck} title="No tasks yet" detail="Tasks you delegate or run will appear here, along with their related assets." />}

    {tasks.length > 0 && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, alignItems: 'start' }}>
      <Card style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        <SectionHeading title="Tasks" />
        {tasks.map(t => {
          const isActive = active?.id === t.id;
          const count = (agent.artifacts || []).filter(a => a.taskId === t.id).length + ((workspace.files || []).filter((f: any) => t.artifactIds?.includes(f.id)).length);
          return <div key={t.id} onClick={() => setSelected(t.id)} role="button" tabIndex={0} onKeyDown={(e)=>{ if(e.key==='Enter'||e.key===' ') setSelected(t.id); }} style={{ width: '100%', textAlign: 'left', padding: '12px 0', border: 0, borderTop: '1px solid var(--line)', background: 'none', display: 'flex', gap: 12, alignItems: 'center', cursor: 'pointer' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: isActive ? 700 : 500, color: 'var(--text)', fontSize: 13 }}>{t.title}</div>
              <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.result || t.prompt}</div>
              <div className="small">{fmtDate(t.updatedAt || t.createdAt)}{count > 0 ? ` · ${count} asset${count === 1 ? '' : 's'}` : ''}</div>
            </div>
            <Chip tint={['succeeded'].includes(t.status) ? 'var(--success-soft)' : ['failed', 'cancelled'].includes(t.status) ? 'var(--danger-soft)' : ['waiting_approval', 'waiting_input'].includes(t.status) ? 'var(--violet-soft)' : 'var(--accent-soft)'}>{statusLabel(t.status)}</Chip>
            <button className="chip" title="Delete task" disabled={busyId===t.id} onClick={(e)=>{ e.stopPropagation(); void removeTask(t.id); }} style={{cursor:'pointer',border:'1px solid #f1d2d2',background:'#fff7f7',color:'#a33'}}><Trash2 size={12}/></button>
          </div>;
        })}
      </Card>

      <div className="stack" style={{ gap: 16 }}>
        {active && <Card style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{active.title}</div>
            <Chip tint={['succeeded'].includes(active.status) ? 'var(--success-soft)' : ['failed', 'cancelled'].includes(active.status) ? 'var(--danger-soft)' : 'var(--accent-soft)'}>{statusLabel(active.status)}</Chip>
          </div>
          <div className="muted">{active.prompt}</div>
          {active.result && <div><div className="small" style={{ fontWeight: 600 }}>Result</div><div style={{ marginTop: 4 }}>{active.result}</div></div>}
          {active.error && <div><div className="small" style={{ fontWeight: 600 }}>Error</div><div style={{ marginTop: 4, color: 'var(--danger,#b42318)' }}>{String(active.error)}</div></div>}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Btn small primary icon={ArrowRight} onClick={() => open({ type: 'task', taskId: active.id })}>Open task</Btn>
            {active.actionId && <Btn small onClick={() => { const a = (workspace.actions || []).find((x: any) => x.id === active.actionId); if (a) open({ type: 'review', action: a as any }); }}>Open review</Btn>}
            <Btn small danger icon={Trash2} disabled={busyId===active.id} onClick={()=>void removeTask(active.id)}>Delete task</Btn>
          </div>
        </Card>}

        {active && <Card style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <SectionHeading title="Related assets" />
          {artifacts.map(a => <div key={a.id} style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
            <div style={{ fontWeight: 500, fontSize: 13 }}>{a.title}</div>
            <div className="muted">{a.summary || statusLabel(a.kind)}</div>
            <div className="small">{statusLabel(a.kind)} · {fmtDate(a.createdAt)}</div>
          </div>)}
          {files.map((f: any) => <button key={f.id} onClick={() => open({ type: 'file', file: f })} style={{ width: '100%', textAlign: 'left', padding: '10px 0', border: 0, borderTop: '1px solid var(--line)', background: 'none', display: 'flex', gap: 10, alignItems: 'center', cursor: 'pointer' }}>
            <FileText size={16} color="var(--accent)" />
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 500, fontSize: 13 }}>{f.name}</div><div className="small">{f.source || 'File'} · {fmtDate(f.createdAt)}</div></div>
            <ChevronRight size={14} color="var(--muted)" />
          </button>)}
          {relatedActions.map((a: any) => <button key={a.id} onClick={() => open({ type: 'review', action: a })} style={{ width: '100%', textAlign: 'left', padding: '10px 0', border: 0, borderTop: '1px solid var(--line)', background: 'none', display: 'flex', gap: 10, alignItems: 'center', cursor: 'pointer' }}>
            <ShieldCheck size={16} color="var(--accent)" />
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 500, fontSize: 13 }}>{a.title}</div><div className="small">Action · {statusLabel(a.status)}</div></div>
            <ChevronRight size={14} color="var(--muted)" />
          </button>)}
          {relatedNotifications.map(n => <div key={n.id} style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
            <div style={{ fontWeight: 500, fontSize: 13 }}>{n.title}</div>
            <div className="small">{n.body}</div>
          </div>)}
          {!artifacts.length && !files.length && !relatedActions.length && !relatedNotifications.length && <div className="muted">No related assets for this task yet.</div>}
        </Card>}
      </div>
    </div>}
  </div>;
}

export function MemoryScreen() {
  const { agent, workspace, addMemory, updateMemory, forgetMemory, saveIdentity, signOut } = useStore();
  const [memory, setMemory] = useState('');
  const [name, setName] = useState(agent.identity.name);
  const [tone, setTone] = useState(agent.identity.tone);
  const [avatar, setAvatar] = useState(agent.identity.avatar || 'bunny');
  const [pov, setPov] = useState(agent.identity.pov || '');
  const [imageUrl, setImageUrl] = useState('');
  const [showChatUpdates, setShowChatUpdates] = useState(agent.identity.showChatUpdates !== false);
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    setName(agent.identity.name); setTone(agent.identity.tone); setAvatar(agent.identity.avatar || 'bunny'); setPov(agent.identity.pov || ''); setShowChatUpdates(agent.identity.showChatUpdates !== false);
  }, [agent.identity.name, agent.identity.tone, agent.identity.avatar, agent.identity.pov, agent.identity.showChatUpdates]);
  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPreview(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview]);

  async function pickAvatarFile(file?: File | null) {
    if (!file) return;
    const isHeic = /\.(heic|heif)$/i.test(file.name) || /image\/hei(c|f)/i.test(file.type);
    if (!file.type.startsWith('image/') && !/\.(heic|heif|jpg|jpeg|png|webp|gif|bmp|tif|tiff|avif)$/i.test(file.name)) return;
    let source: Blob = file;
    const loadImage = (blob: Blob) => new Promise<HTMLImageElement>((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const el = new Image();
      el.onload = () => { URL.revokeObjectURL(url); resolve(el); };
      el.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image load failed')); };
      el.src = url;
    });
    let img: HTMLImageElement;
    try {
      img = await loadImage(source);
    } catch (err) {
      if (!isHeic) throw err;
      // HEIC/HEIF may not decode natively (common on Windows/Chrome); convert then retry.
      const mod: any = await import(/* @vite-ignore */ 'https://esm.sh/heic2any@0.0.4');
      const converted = await mod.default({ blob: file, toType: 'image/jpeg', quality: 0.92 });
      source = Array.isArray(converted) ? converted[0] : converted;
      img = await loadImage(source);
    }
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const scale = Math.max(size / img.width, size / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    const x = (size - w) / 2;
    const y = (size - h) / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, x, y, w, h);
    setAvatar(canvas.toDataURL('image/jpeg', 0.9));
  }

  return <div className="stack">
    {preview && <div onClick={() => setPreview(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.82)', zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, cursor: 'zoom-out' }}>
      <button aria-label="Close image" onClick={() => setPreview(null)} style={{ position: 'absolute', top: 16, right: 16, width: 40, height: 40, borderRadius: 999, border: 0, background: 'rgba(255,255,255,.14)', color: '#fff', fontSize: 22, cursor: 'pointer' }}>×</button>
      <img src={preview} alt="Avatar preview" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 'min(92vw, 720px)', maxHeight: '88vh', width: 'auto', height: 'auto', borderRadius: 16, objectFit: 'contain', boxShadow: '0 20px 60px rgba(0,0,0,.45)', cursor: 'default' }} />
    </div>}
    <Card style={{display:'flex',flexDirection:'column',gap:12}}>
      <SectionHeading title="Identity" />
      <div className="muted">How your agent appears.</div>
      {(() => {
        const presets = [
          { id: 'bunny', label: 'Bunny', src: `${import.meta.env.BASE_URL}avatar-bunny.jpg` },
          { id: 'man', label: 'Man', src: `${import.meta.env.BASE_URL}avatar-man.jpg` },
          { id: 'woman', label: 'Woman', src: `${import.meta.env.BASE_URL}avatar-woman.webp` },
        ] as const;
        const presetIds = new Set(presets.map(p => p.id));
        const legacy: Record<string,string> = { sky: presets[0].src, sand: presets[1].src, lilac: presets[2].src };
        const currentSrc = legacy[avatar] || (presetIds.has(avatar as any) ? presets.find(p=>p.id===avatar)!.src : avatar);
        const isCustom = !presetIds.has(avatar as any) && !legacy[avatar];
        return <>
          <div className="row" style={{justifyContent:'center',gap:16,flexWrap:'wrap',alignItems:'flex-end'}}>
            <button type="button" onClick={() => { if (isCustom) setPreview(avatar); }} style={{display:'flex',flexDirection:'column',alignItems:'center',gap:8,border:0,background:'none',padding:0,cursor:isCustom ? 'zoom-in' : 'default'}}>
              <img src={currentSrc} alt="Current avatar" style={{width:72,height:72,borderRadius:'50%',objectFit:'cover',border:'1px solid var(--line)'}} />
              <div className="small">{isCustom ? 'Current (tap to view)' : 'Current'}</div>
            </button>
            {presets.map(p => <button key={p.id} onClick={()=>setAvatar(p.id)} style={{padding:6,borderRadius:18,border:avatar===p.id?'2px solid var(--accent)':'2px solid transparent',background:'var(--bg)',cursor:'pointer',display:'flex',flexDirection:'column',alignItems:'center',gap:6}}>
              <img src={p.src} alt={p.label} style={{width:62,height:62,borderRadius:'50%',objectFit:'cover'}}/>
              <span className="small">{p.label}</span>
            </button>)}
          </div>
          <div className="row" style={{gap:8,flexWrap:'wrap'}}>
            <input ref={fileRef} type="file" accept="image/*" style={{display:'none'}} onChange={(e)=>{ void pickAvatarFile(e.target.files?.[0]); e.currentTarget.value=''; }} />
            <Btn small onClick={()=>fileRef.current?.click()}>Upload image</Btn>
            {isCustom && <Btn small onClick={()=>setAvatar('bunny')}>Use default</Btn>}
          </div>
        </>;
      })()}
      <Field label="Image URL" value={imageUrl} onChange={(e:any)=>setImageUrl(e.target.value)} placeholder="https://example.com/image.png or data:image/..." />
      <div className="row" style={{gap:8,flexWrap:'wrap'}}>
        <Btn small onClick={()=>{ const v=imageUrl.trim(); if(v.startsWith('https://')||v.startsWith('http://')||v.startsWith('data:image/')) { setAvatar(v); setImageUrl(''); } }}>Import from URL</Btn>
      </div>
      <Field label="Name" value={name} onChange={(e:any)=>setName(e.target.value)} />
      <Field label="Personality / point of view" textarea value={pov} onChange={(e:any)=>setPov(e.target.value)} placeholder="How your agent should think, speak, and approach tasks across chats" />
    </Card>
    <Card style={{display:'flex',flexDirection:'column',gap:12}}>
      <SectionHeading title="Personality" />
      <div className="muted">How your agent communicates.</div>
      <div className="row" style={{gap:8,flexWrap:'wrap'}}>{(['warm','concise','thoughtful'] as const).map(t => <Btn key={t} small primary={tone===t} onClick={()=>setTone(t)}>{statusLabel(t)}</Btn>)}</div>
      <CheckRow label="Show background updates in chat" checked={showChatUpdates} onChange={()=>setShowChatUpdates(!showChatUpdates)} />
      <Btn onClick={()=>saveIdentity({ name, tone, avatar, pov, showChatUpdates })}>Save</Btn>
    </Card>
    <Card style={{display:'flex',flexDirection:'column',gap:12}}>
      <SectionHeading title="Memory" />
      <div className="muted">Context you can inspect, correct or forget.</div>
      {agent.memories.map(m => <div key={m.id} style={{paddingBottom:16,borderBottom:'1px solid var(--line)'}}><div>{m.text}</div><div className="small">{m.source} - {fmtDate(m.createdAt)}</div><div className="row" style={{marginTop:8}}><Btn small onClick={()=>{ const t=prompt('Edit memory', m.text); if(t) updateMemory(m.id,t); }}>Edit</Btn><Btn small danger onClick={()=>forgetMemory(m.id)}>Forget</Btn></div></div>)}
      <Field label="Remember something about me" value={memory} onChange={(e:any)=>setMemory(e.target.value)} placeholder="I prefer morning meetings" />
      <Btn disabled={!memory.trim()} onClick={()=>{ addMemory(memory.trim()); setMemory(''); }}>Remember</Btn>
    </Card>
    <Card><div className="between"><span>Signed in as {workspace.profile.email || workspace.profile.name}</span><Btn small onClick={() => void signOut()}>Sign out</Btn></div></Card>
  </div>;
}

type OrgSettings = {
  orgName: string; workspaceSlug: string; autonomy: 'L1' | 'L2' | 'L3' | 'L4';
  approvalEmail: boolean; approvalCalendar: boolean; approvalPayments: boolean; approvalExternal: boolean; approvalFileWrites: boolean;
  members: { id: string; name: string; email: string; role: 'Owner' | 'Admin' | 'Member' }[];
  mandatory2fa: boolean; ssoEnabled: boolean; auditAllActions: boolean; ipAllowlist: string; recoveryEmail: string;
};
const ORG_SETTINGS_KEY = 'helm:orgSettings:v1';
const defaultOrgSettings = (profile: { name: string; email: string }): OrgSettings => ({
  orgName: 'Helm Workspace', workspaceSlug: 'helm-workspace', autonomy: 'L2',
  approvalEmail: true, approvalCalendar: true, approvalPayments: true, approvalExternal: true, approvalFileWrites: false,
  members: [{ id: 'me', name: profile.name || 'User', email: profile.email || '', role: 'Owner' }],
  mandatory2fa: false, ssoEnabled: false, auditAllActions: true, ipAllowlist: '', recoveryEmail: profile.email || '',
});
const loadOrgSettings = (profile: { name: string; email: string }, prefs?: any): OrgSettings => {
  const fromPrefs = prefs?.orgSettings && typeof prefs.orgSettings === 'object' ? prefs.orgSettings : null;
  if (fromPrefs) return { ...defaultOrgSettings(profile), ...(fromPrefs as Partial<OrgSettings>) };
  return defaultOrgSettings(profile);
};
const slugOk = (s: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const autonomyMeta: Record<OrgSettings['autonomy'], { label: string; boundary: string }> = {
  L1: { label: 'L1 — Suggest only', boundary: 'Agent can suggest actions and drafts. No tool execution or external side effects without explicit human action per step.' },
  L2: { label: 'L2 — Approve sensitive actions', boundary: 'Agent can read/search/plan. Sensitive actions (email, calendar, payments, external writes) require human approval before execution.' },
  L3: { label: 'L3 — Auto-run low risk', boundary: 'Agent may auto-run low-risk read/organize tasks. Sensitive/external side effects still require approval policies below.' },
  L4: { label: 'L4 — Broad autonomy (guardrailed)', boundary: 'Agent may execute within configured policy boundaries. Sensitive actions still require approval when policy marks them required; all actions audited.' },
};
function hashAudit(input: string) {
  let h = 2166136261; for (let i = 0; i < input.length; i++) { h ^= input.charCodeAt(i); h = Math.imul(h, 16777619); } return 'h' + (h >>> 0).toString(16).padStart(8, '0');
}

const CONNECTION_ICON: Record<string, any> = { 'google-gmail': Mail, 'google-calendar': CalendarDays, computer: Monitor };
const CONNECTION_COLOR: Record<string, string> = { 'google-gmail': '#ea5b4d', 'google-calendar': '#4285f4', computer: '#1987cf' };

export function AppsScreen() {
  const { workspace, agent, navigate, open, notify } = useStore();
  const [tab, setTab] = useState<'apps' | 'settings'>('apps');
  const [settingsTab, setSettingsTab] = useState<'general' | 'members' | 'security' | 'billing' | 'audit'>('general');
  const [query, setQuery] = useState('');
  const [settings, setSettings] = useState<OrgSettings>(() => loadOrgSettings(workspace.profile, (workspace as any).preferences));
  const [draft, setDraft] = useState<OrgSettings>(() => loadOrgSettings(workspace.profile, (workspace as any).preferences));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'Admin' | 'Member'>('Member');
  const [auditQuery, setAuditQuery] = useState('');
  const [auditStatus, setAuditStatus] = useState('all');
  const [auditKind, setAuditKind] = useState('all');
  const [catalog, setCatalog] = useState<ConnectionCatalogItemDto[]>([]);
  const [connectionsLoading, setConnectionsLoading] = useState(false);
  const [busyProvider, setBusyProvider] = useState<string | null>(null);

  useEffect(() => { const loaded = loadOrgSettings(workspace.profile, (workspace as any).preferences); setSettings(loaded); setDraft(loaded); }, [workspace.profile.email, workspace.profile.name, (workspace as any).preferences]);

  const loadConnections = async (q = query) => {
    setConnectionsLoading(true);
    try {
      const res = await api.get<{ items: ConnectionCatalogItemDto[] }>(`/v1/connections/catalog${q.trim() ? `?query=${encodeURIComponent(q.trim())}` : ''}`);
      setCatalog(Array.isArray(res.items) ? res.items : []);
    } catch (err: any) {
      console.error(err);
      notify(`Connections unavailable: ${err?.message || 'request failed'}`);
      setCatalog([]);
    } finally { setConnectionsLoading(false); }
  };

  useEffect(() => { if (tab === 'apps') void loadConnections(query); }, [tab]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('connected');
    const status = params.get('status');
    if (connected) {
      notify(status === 'connected' ? `${connected} connected.` : `${connected} connection ${status || 'updated'}.`);
      params.delete('connected'); params.delete('status');
      const url = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', url);
      void loadConnections('');
    }
  }, []);

  const rows = catalog.filter(r => r.name.toLowerCase().includes(query.toLowerCase()) || r.provider.toLowerCase().includes(query.toLowerCase()));

  const connectProvider = async (provider: string) => {
    setBusyProvider(provider);
    try {
      const res = await api.post<{ redirectUrl?: string | null; connection?: any }>(`/v1/connections/${encodeURIComponent(provider)}/start`, {});
      if (res?.redirectUrl) { window.location.href = res.redirectUrl; return; }
      notify(`${provider} connection updated.`);
      await loadConnections(query);
    } catch (err: any) {
      console.error(err);
      notify(`Connect failed: ${err?.message || 'request failed'}`);
    } finally { setBusyProvider(null); }
  };

  const disconnectProvider = async (item: ConnectionCatalogItemDto) => {
    if (!item.connection?.id) return;
    setBusyProvider(item.provider);
    try {
      await api.delete(`/v1/connections/${encodeURIComponent(item.connection.id)}`);
      notify(`${item.name} disconnected.`);
      await loadConnections(query);
    } catch (err: any) {
      console.error(err);
      notify(`Disconnect failed: ${err?.message || 'request failed'}`);
    } finally { setBusyProvider(null); }
  };

  const saveSettings = async () => {
    const e: Record<string, string> = {};
    if (!draft.orgName.trim()) e.orgName = 'Organization name is required.';
    if (!draft.workspaceSlug.trim()) e.workspaceSlug = 'Workspace slug is required.';
    else if (!slugOk(draft.workspaceSlug.trim())) e.workspaceSlug = 'Use lowercase letters, numbers, and hyphens only.';
    if (draft.recoveryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.recoveryEmail)) e.recoveryEmail = 'Enter a valid recovery email.';
    if (draft.ipAllowlist.trim()) {
      const bad = draft.ipAllowlist.split(/[\n,]+/).map(s => s.trim()).filter(Boolean).find(v => !/^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$|^[a-fA-F0-9:]+(\/\d{1,3})?$/.test(v));
      if (bad) e.ipAllowlist = `Invalid IP/CIDR: ${bad}`;
    }
    setErrors(e);
    if (Object.keys(e).length) return;
    const next = { ...draft, orgName: draft.orgName.trim(), workspaceSlug: draft.workspaceSlug.trim(), recoveryEmail: draft.recoveryEmail.trim(), ipAllowlist: draft.ipAllowlist.trim() };
    try {
      await api.patch('/v1/me/preferences', { orgSettings: next });
      setSettings(next); setDraft(next); notify('Settings saved.');
    } catch { notify('Could not save settings.'); }
  };

  const inviteMember = () => {
    const email = inviteEmail.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setErrors(p => ({ ...p, invite: 'Enter a valid email to invite.' })); return; }
    setErrors(p => ({ ...p, invite: '' }));
    notify('Invite not sent. Members/invite backend is not implemented yet.');
  };

  const auditRows = (workspace.activity || []).map((a: any) => {
    const action = (workspace.actions || []).find((x: any) => x.id === a.actionId);
    const task = (agent.tasks || []).find((x: any) => x.id === a.taskId);
    const approval = action?.status || (a.status === 'approval' ? 'awaiting_review' : a.status === 'needs_approval' ? 'awaiting_review' : 'n/a');
    const execution = action ? (action.status === 'succeeded' ? 'executed' : action.status === 'awaiting_review' ? 'suggested / pending approval' : action.status === 'denied' ? 'blocked by user' : action.status) : (task ? `task ${task.status}` : 'recorded');
    const result = action?.result || task?.result || a.detail || '';
    const failure = action?.error || task?.error || (String(a.status).includes('fail') ? a.detail : '');
    return {
      id: a.id, ts: a.date, agent: agent.identity?.name || 'Helm', task: task?.title || action?.title || a.title,
      steps: a.detail || task?.prompt || '', approval, execution, result, failure, status: a.status || 'info', kind: action ? 'action' : task ? 'task' : 'activity',
    };
  });
  const filteredAudit = auditRows.filter(r => {
    const q = auditQuery.trim().toLowerCase();
    if (auditStatus !== 'all' && String(r.status).toLowerCase() !== auditStatus && String(r.approval).toLowerCase() !== auditStatus) return false;
    if (auditKind !== 'all' && r.kind !== auditKind) return false;
    if (!q) return true;
    return [r.id, r.agent, r.task, r.steps, r.approval, r.execution, r.result, r.failure, r.status].join(' ').toLowerCase().includes(q);
  });

  return <div className="stack">
    <div className="row" style={{gap:8, flexWrap:'wrap'}}>
      <Btn small primary={tab==='apps'} onClick={()=>setTab('apps')} icon={Grid2x2Plus}>Apps</Btn>
      <Btn small primary={tab==='settings'} onClick={()=>setTab('settings')} icon={Settings2}>Settings</Btn>
    </div>

    {tab === 'apps' && <>
      <div className="row" style={{gap:8, alignItems:'flex-end'}}>
        <div style={{flex:1}}><Field label="Search apps" value={query} onChange={(e:any)=>{ setQuery(e.target.value); }} placeholder="Search connectors" /></div>
        <Btn small onClick={()=>void loadConnections(query)} disabled={connectionsLoading}>{connectionsLoading ? 'Loading...' : 'Refresh'}</Btn>
      </div>
      <div style={{display:'flex',flexDirection:'column',gap:8}}>
        <div className="small" style={{marginLeft:12}}>Apps & connectors</div>
        <div style={{padding:'0 14px',borderRadius:16,background:'var(--surface-2)'}}>
          {rows.map((r,i)=>{
            const Icon = CONNECTION_ICON[r.provider] || Grid2x2Plus;
            const color = CONNECTION_COLOR[r.provider] || '#1987cf';
            const connected = Boolean(r.connected || r.connection?.status === 'connected');
            const pending = r.connection?.status === 'pending' || busyProvider === r.provider;
            const canConnect = r.kind === 'connector';
            return <div key={r.provider} style={{width:'100%',display:'flex',alignItems:'center',gap:12,minHeight:52,padding:'10px 0',borderBottom:i<rows.length-1?'1px solid var(--line)':'none'}}>
              <div style={{width:28,height:28,borderRadius:7,background:'var(--surface)',display:'flex',alignItems:'center',justifyContent:'center',flex:'none'}}><Icon size={17} color={color}/></div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12,fontWeight:600,color:'var(--text)',lineHeight:'18px'}}>{r.name}</div>
                <div className="small" style={{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{r.connection?.accountLabel || r.description || (r.provider === 'computer' ? 'Local runtime' : 'Not connected')}</div>
                {r.connection?.lastError && <div className="small" style={{color:'var(--danger, #b42318)'}}>{String(r.connection.lastError)}</div>}
              </div>
              {connected ? <Chip tone="accent">Connected</Chip> : r.connection?.status === 'pending' ? <Chip>Pending</Chip> : <Chip>Not connected</Chip>}
              {canConnect ? (connected
                ? <Btn small onClick={()=>void disconnectProvider(r)} disabled={pending}>Disconnect</Btn>
                : <Btn small primary onClick={()=>void connectProvider(r.provider)} disabled={pending || !r.configured}>{pending ? 'Connecting...' : 'Connect'}</Btn>
              ) : <Btn small onClick={()=>navigate('computer')}>Open</Btn>}
            </div>;
          })}
          {!rows.length && <div style={{padding:'14px 0'}} className="small">{connectionsLoading ? 'Loading connectors...' : 'No apps match this search.'}</div>}
        </div>
        <div className="small" style={{marginLeft:12}}>Composio connector layer: Helm owns connection records, status, and approval/audit boundaries. Gmail/Calendar data APIs come in Steps 7/8.</div>
      </div>
      <div style={{fontWeight:600,fontSize:12,color:'var(--muted)'}}>On your computer</div>
      <Card style={{padding:'2px 16px', background:'var(--surface-2)'}}><LinkRow icon={Mail} title="Mail" detail="Read messages and prepare replies" onClick={()=>navigate('mail')} /><LinkRow icon={CalendarDays} title="Calendar" detail="Events and reviewed invitations" onClick={()=>navigate('calendar')} /><LinkRow icon={Monitor} title="Computer" detail="Live desktop and session history" onClick={()=>navigate('computer')} /><LinkRow icon={FileText} title="Files" detail="PDFs, forms and filled copies" onClick={()=>navigate('files')} /></Card>
    </>}

    {tab === 'settings' && <>
      <div className="row" style={{gap:8, flexWrap:'wrap'}}>
        {[['general','General',SlidersHorizontal],['members','Members',Users],['security','Security',Shield],['billing','Billing',CreditCard],['audit','Audit Log',ScrollText]].map(([id,label,Icon]:any) => (
          <button key={id} onClick={()=>setSettingsTab(id)} style={{display:'inline-flex',alignItems:'center',gap:8,padding:'8px 12px',borderRadius:999,border:'1px solid var(--line)',background:settingsTab===id?'var(--surface-2)':'transparent',color:'var(--text)',cursor:'pointer',font:'inherit'}}><Icon size={14}/>{label}</button>
        ))}
      </div>

      {settingsTab === 'general' && <Card style={{display:'flex',flexDirection:'column',gap:14}}>
        <SectionHeading title="General" />
        <div className="muted">Workspace identity and agent autonomy boundaries.</div>
        <Field label="Organization name" value={draft.orgName} onChange={(e:any)=>setDraft(d=>({...d,orgName:e.target.value}))} placeholder="Helm Workspace" />
        {errors.orgName && <div className="small" style={{color:'var(--danger,#b42318)'}}>{errors.orgName}</div>}
        <Field label="Workspace slug" value={draft.workspaceSlug} onChange={(e:any)=>setDraft(d=>({...d,workspaceSlug:e.target.value}))} placeholder="helm-workspace" />
        {errors.workspaceSlug && <div className="small" style={{color:'var(--danger,#b42318)'}}>{errors.workspaceSlug}</div>}
        <div className="field"><label>Autonomy level</label><div className="row" style={{gap:8,flexWrap:'wrap'}}>{(['L1','L2','L3','L4'] as const).map(level => <Btn key={level} small primary={draft.autonomy===level} onClick={()=>setDraft(d=>({...d,autonomy:level}))}>{level}</Btn>)}</div><div className="small" style={{marginTop:8}}>{autonomyMeta[draft.autonomy].label}</div><div className="muted" style={{marginTop:4}}>{autonomyMeta[draft.autonomy].boundary}</div></div>
        <div style={{paddingTop:8,borderTop:'1px solid var(--line)'}}>
          <div style={{fontWeight:600,fontSize:13,marginBottom:8}}>Human approval policies (sensitive actions)</div>
          <div className="small" style={{marginBottom:8}}>Suggested actions are drafts/plans. Approved actions execute only after explicit approval. Automatically executed actions are limited by autonomy/policy (backend enforcement not implemented).</div>
          <CheckRow label="Require approval before sending email" checked={draft.approvalEmail} onChange={()=>setDraft(d=>({...d,approvalEmail:!d.approvalEmail}))} />
          <CheckRow label="Require approval before calendar changes" checked={draft.approvalCalendar} onChange={()=>setDraft(d=>({...d,approvalCalendar:!d.approvalCalendar}))} />
          <CheckRow label="Require approval before payments/purchases" checked={draft.approvalPayments} onChange={()=>setDraft(d=>({...d,approvalPayments:!d.approvalPayments}))} />
          <CheckRow label="Require approval before external/shared side effects" checked={draft.approvalExternal} onChange={()=>setDraft(d=>({...d,approvalExternal:!d.approvalExternal}))} />
          <CheckRow label="Require approval before file writes/deletes" checked={draft.approvalFileWrites} onChange={()=>setDraft(d=>({...d,approvalFileWrites:!d.approvalFileWrites}))} />
        </div>
        <div className="row" style={{gap:8,flexWrap:'wrap',alignItems:'center'}}>
          <Btn primary onClick={saveSettings}>Save changes</Btn>
          <span className="small">Saved locally in this browser. Server-side settings backend not implemented.</span>
        </div>
      </Card>}
      {settingsTab === 'general' && <><PointerSettingsCard /><PushSettingsCard /></>}

      {settingsTab === 'members' && <Card style={{display:'flex',flexDirection:'column',gap:14}}>
        <SectionHeading title="Members" />
        <div className="muted">Manage workspace access and roles.</div>
        <div style={{display:'flex',flexDirection:'column',gap:0,border:'1px solid var(--line)',borderRadius:16,overflow:'hidden'}}>
          {(draft.members || []).map((m, i) => <div key={m.id} style={{display:'flex',gap:12,alignItems:'center',padding:'12px 14px',borderBottom:i < draft.members.length-1 ? '1px solid var(--line)' : 'none',flexWrap:'wrap'}}>
            <div style={{width:32,height:32,borderRadius:999,background:'var(--surface-2)',display:'flex',alignItems:'center',justifyContent:'center'}}><Users size={16} color="var(--muted)"/></div>
            <div style={{flex:1,minWidth:160}}><div style={{fontWeight:500}}>{m.name}</div><div className="small">{m.email || 'No email'}</div></div>
            <Chip>{m.role}</Chip>
          </div>)}
        </div>
        <div style={{paddingTop:8,borderTop:'1px solid var(--line)',display:'flex',flexDirection:'column',gap:10}}>
          <div style={{fontWeight:600,fontSize:13}}>Invite member</div>
          <Field label="Email" value={inviteEmail} onChange={(e:any)=>setInviteEmail(e.target.value)} placeholder="person@company.com" />
          <div className="field"><label>Role</label><div className="row" style={{gap:8}}>{(['Admin','Member'] as const).map(r => <Btn key={r} small primary={inviteRole===r} onClick={()=>setInviteRole(r)}>{r}</Btn>)}</div></div>
          {errors.invite && <div className="small" style={{color:'var(--danger,#b42318)'}}>{errors.invite}</div>}
          <div className="row" style={{gap:8,flexWrap:'wrap',alignItems:'center'}}><Btn onClick={inviteMember} icon={UserPlus}>Invite member</Btn><span className="small">Backend not implemented: invite is not sent.</span></div>
        </div>
        <div style={{paddingTop:8,borderTop:'1px solid var(--line)'}}>
          <div style={{fontWeight:600,fontSize:13,marginBottom:8}}>Role-based permissions</div>
          <div style={{display:'grid',gridTemplateColumns:'minmax(140px,1.6fr) repeat(3,minmax(70px,1fr))',gap:'8px 10px',alignItems:'center'}} className="small">
            <div style={{fontWeight:600}}>Permission</div><div style={{fontWeight:600}}>Owner</div><div style={{fontWeight:600}}>Admin</div><div style={{fontWeight:600}}>Member</div>
            {[['Manage workspace settings','Yes','Yes','No'],['Manage members & roles','Yes','Yes','No'],['Manage billing','Yes','No','No'],['Configure security policies','Yes','Yes','No'],['View audit log','Yes','Yes','Limited'],['Run/use agent','Yes','Yes','Yes']].map(([perm,o,a,m]) => <div key={String(perm)} style={{display:'contents'}}><div>{perm}</div><div>{o}</div><div>{a}</div><div>{m}</div></div>)}
          </div>
          <div className="small" style={{marginTop:8}}>Permission enforcement backend not implemented; shown as policy design.</div>
        </div>
      </Card>}

      {settingsTab === 'security' && <Card style={{display:'flex',flexDirection:'column',gap:14}}>
        <SectionHeading title="Security" />
        <div className="muted">Authentication, audit, and access controls.</div>
        <CheckRow label="Mandatory 2FA for members" checked={draft.mandatory2fa} onChange={()=>setDraft(d=>({...d,mandatory2fa:!d.mandatory2fa}))} />
        <CheckRow label="Enable SSO (SAML/OIDC)" checked={draft.ssoEnabled} onChange={()=>setDraft(d=>({...d,ssoEnabled:!d.ssoEnabled}))} />
        <CheckRow label="Audit all agent actions" checked={draft.auditAllActions} onChange={()=>setDraft(d=>({...d,auditAllActions:!d.auditAllActions}))} />
        <Field label="IP allowlist (one IP/CIDR per line)" textarea value={draft.ipAllowlist} onChange={(e:any)=>setDraft(d=>({...d,ipAllowlist:e.target.value}))} placeholder={"203.0.113.10\n203.0.113.0/24"} />
        {errors.ipAllowlist && <div className="small" style={{color:'var(--danger,#b42318)'}}>{errors.ipAllowlist}</div>}
        <Field label="Recovery email" value={draft.recoveryEmail} onChange={(e:any)=>setDraft(d=>({...d,recoveryEmail:e.target.value}))} placeholder="admin@company.com" />
        {errors.recoveryEmail && <div className="small" style={{color:'var(--danger,#b42318)'}}>{errors.recoveryEmail}</div>}
        <div style={{paddingTop:8,borderTop:'1px solid var(--line)'}}>
          <div style={{fontWeight:600,marginBottom:8}}>Active sessions</div>
          <div style={{padding:'12px 14px',border:'1px solid var(--line)',borderRadius:14,background:'var(--surface-2)'}}>
            <div className="row" style={{justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><div><div style={{fontWeight:500}}>Current session</div><div className="small">This device · signed in as {workspace.profile.email || 'current user'}</div></div><Chip tone="accent">Active</Chip></div>
          </div>
          <div className="small" style={{marginTop:8}}>Session listing/revocation backend not implemented.</div>
        </div>
        <div style={{paddingTop:8,borderTop:'1px solid var(--line)'}}>
          <div style={{fontWeight:600,marginBottom:8}}>Recovery options</div>
          <div className="muted">Recovery email is saved in local settings draft. Account recovery/2FA recovery backend not implemented.</div>
        </div>
        <div className="row" style={{gap:8,flexWrap:'wrap',alignItems:'center'}}>
          <Btn primary onClick={saveSettings}>Save changes</Btn>
          <span className="small">Local draft only. 2FA/SSO/IP allowlist/session enforcement backend not implemented.</span>
        </div>
      </Card>}

      {settingsTab === 'billing' && <Card style={{display:'flex',flexDirection:'column',gap:14}}>
        <SectionHeading title="Billing" />
        <div className="muted">Usage, model costs, and execution consumption.</div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:10}}>
          {[{label:'Usage tracking',value:'Unavailable',detail:'Backend metering not implemented.'},{label:'API / model costs',value:'Unavailable',detail:'Cost ledger backend not implemented.'},{label:'Execution consumption',value:`${(agent.tasks||[]).length} local task records`,detail:'Local task count only; not billing-grade.'}].map(item => <div key={item.label} style={{padding:'14px',border:'1px solid var(--line)',borderRadius:16,background:'var(--surface-2)'}}><div className="small">{item.label}</div><div style={{fontWeight:700,fontSize:16,marginTop:4}}>{item.value}</div><div className="small" style={{marginTop:6}}>{item.detail}</div></div>)}
        </div>
        <div style={{padding:'12px 14px',border:'1px solid var(--line)',borderRadius:14}}>
          <div style={{fontWeight:600,marginBottom:6}}>What will appear here when connected</div>
          <div className="small">Token/model usage by run, API cost by provider/model, execution time/compute consumption, limits/alerts, and invoice/export history. Billing backend not implemented.</div>
        </div>
      </Card>}

      {settingsTab === 'audit' && <Card style={{display:'flex',flexDirection:'column',gap:14}}>
        <SectionHeading title="Audit Log" />
        <div className="muted">Tracks agent actions from available backend activity/action/task records. Server-side tamper-resistant append-only ledger is not implemented; integrity hash below is client-computed for visibility.</div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:10}}>
          <Field label="Search" value={auditQuery} onChange={(e:any)=>setAuditQuery(e.target.value)} placeholder="Search agent, task, status, detail" />
          <div className="field"><label>Status filter</label><select className="input" value={auditStatus} onChange={(e:any)=>setAuditStatus(e.target.value)}><option value="all">All statuses</option><option value="awaiting_review">Awaiting review</option><option value="succeeded">Succeeded</option><option value="failed">Failed</option><option value="denied">Denied</option><option value="running">Running</option><option value="needs_approval">Needs approval</option></select></div>
          <div className="field"><label>Type filter</label><select className="input" value={auditKind} onChange={(e:any)=>setAuditKind(e.target.value)}><option value="all">All types</option><option value="action">Actions</option><option value="task">Tasks</option><option value="activity">Activity</option></select></div>
        </div>
        <div className="row" style={{gap:8,flexWrap:'wrap'}}>
          <Chip>Suggested: {auditRows.filter(r=>String(r.approval)==='awaiting_review' || String(r.execution).includes('suggested')).length}</Chip>
          <Chip tone="accent">Approved/Executed: {auditRows.filter(r=>['succeeded','executed'].includes(String(r.approval)) || String(r.execution).includes('executed')).length}</Chip>
          <Chip>Auto/Other: {auditRows.filter(r=>!['awaiting_review'].includes(String(r.approval)) && !['succeeded','executed'].includes(String(r.approval))).length}</Chip>
        </div>
        {!filteredAudit.length && <Empty icon={ScrollText} title="No audit records" detail="No matching activity records were found for the current filters." />}
        <div style={{display:'flex',flexDirection:'column',gap:10}}>
          {filteredAudit.map((r) => {
            const integrity = hashAudit([r.id,r.ts,r.agent,r.task,r.approval,r.execution,r.result,r.failure].join('|'));
            const approvalTone = (r.approval === 'succeeded' || r.approval === 'approved') ? 'accent' : undefined;
            const approvalLabel = r.approval === 'n/a' ? `status: ${r.status}` : `approval: ${r.approval}`;
            return <div key={r.id} style={{padding:'12px 14px',border:'1px solid var(--line)',borderRadius:16,background:'var(--surface-2)'}}>
              <div className="row" style={{justifyContent:'space-between',gap:8,flexWrap:'wrap',alignItems:'flex-start'}}>
                <div style={{minWidth:0,flex:1}}>
                  <div style={{fontWeight:600}}>{r.task}</div>
                  <div className="small">{fmtDate(r.ts)} · {new Date(r.ts).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})} · agent: {r.agent} · {r.kind}</div>
                </div>
                <div className="row" style={{gap:6,flexWrap:'wrap'}}>
                  <Chip tone={approvalTone as any}>{approvalLabel}</Chip>
                  <Chip>{r.execution}</Chip>
                </div>
              </div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:10,marginTop:10}}>
                <div><div className="small" style={{fontWeight:600}}>Execution steps / detail</div><div className="small">{r.steps || '—'}</div></div>
                <div><div className="small" style={{fontWeight:600}}>Result</div><div className="small">{r.result || '—'}</div></div>
                <div><div className="small" style={{fontWeight:600}}>Failure details</div><div className="small" style={{color:r.failure?'var(--danger,#b42318)':'inherit'}}>{r.failure || '—'}</div></div>
                <div><div className="small" style={{fontWeight:600}}>Integrity</div><div className="small" title="Client-computed integrity indicator; server-side tamper-resistant ledger not implemented.">{integrity} · record {r.id}</div></div>
              </div>
            </div>;
          })}
        </div>
      </Card>}
    </>}
  </div>;
}


