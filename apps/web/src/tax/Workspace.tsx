// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { api } from '../api';
import ChatScreen from '../Chat';
import { ActivityScreen, ComputerScreen, FilesScreen } from '../Screens';
import { AppsScreen, GoalsScreen, IdeasScreen, MemoryScreen, TasksScreen } from '../AgentScreens';
import PlaybooksScreen from '../PlaybooksScreen';
import { Details } from '../Details';
import { UiCardView } from '../GenerativeCards';
import { STATUSES, OPEN, PRIORITIES, DEPARTMENTS, daysLeft, fmtDate, ago, initials, nextCaseId, withEvent, approvalState, noticeStats, casePrompt } from './notice';
import './workspace.css';

const NAV = [
  { group: 'Workspace', items: [
    { id: 'tax-overview', ico: '⌂', label: 'Overview' },
    { id: 'tax-notices', ico: '▣', label: 'Notice & Response', count: true },
    { id: 'tax-clients', ico: '♙', label: 'Clients' },
    { id: 'library', ico: '▤', label: 'Documents' },
    { id: 'tax-approvals', ico: '◉', label: 'Review & Approval' },
  ] },
  { group: 'Assistant', items: [
    { id: 'chat', ico: '✦', label: 'AI assistant' },
    { id: 'tax-research', ico: '◎', label: 'Browser & research' },
    { id: 'computer', ico: '▢', label: 'Computer' },
    { id: 'activity', ico: '◷', label: 'Activity' },
    { id: 'workflow', ico: '⌘', label: 'Workflows' },
    { id: 'ideas', ico: '✳', label: 'OneSphere' },
    { id: 'apps', ico: '⊞', label: 'Apps & connectors' },
    { id: 'settings', ico: '⚙', label: 'Settings & identity' },
  ] },
];
const ONESPHERE = ['ideas', 'goals', 'tasks'];
const TITLES = { 'tax-overview': 'Notice & Response', 'tax-notices': 'Notice register', 'tax-case': 'Notice investigation', 'tax-clients': 'Clients', library: 'Documents', files: 'Documents', 'tax-approvals': 'Review & Approval', chat: 'AI assistant', 'tax-research': 'Browser & research', computer: 'Computer', activity: 'Activity', workflow: 'Workflows', ideas: 'OneSphere', goals: 'OneSphere', tasks: 'OneSphere', apps: 'Apps & connectors', mail: 'Apps & connectors', calendar: 'Apps & connectors', connections: 'Apps & connectors', memory: 'Settings & identity', settings: 'Settings & identity' };
const TABS = [['overview', 'Overview'], ['issues', 'Issues & questions'], ['evidence', 'Documents & evidence'], ['reconcile', 'Reconciliation'], ['legal', 'Legal research'], ['draft', 'Response draft'], ['approval', 'Review & approval'], ['timeline', 'Activity timeline']];

function Head({ eyebrow, title, sub, children }) {
  return <div className="pagehead"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="actions">{children}</div>}</div>;
}
function Pill({ p }) { return <span className={'pill ' + String(p || 'Normal').toLowerCase()}>{p || 'Normal'}</span>; }
function Empty({ title, sub, children }) { return <div className="tx-empty"><b>{title}</b><small>{sub}</small>{children}</div>; }

export default function TaxWorkspace() {
  const store = useStore() as any;
  const { workspace, section, navigate, open, detail, notify, toast, sendMessage, refreshFiles, aiBusy } = store;
  const [caseId, setCaseId] = useState<string | null>(null);
  const [tab, setTab] = useState('overview');
  const [side, setSide] = useState(false);
  const [modal, setModal] = useState(false);
  const [dock, setDock] = useState(false);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState(''); const [prio, setPrio] = useState(''); const [stat, setStat] = useState('');
  const page = section === 'files' ? 'library' : section;
  useEffect(() => { if (!TITLES[section]) navigate('tax-overview'); }, [section]); // eslint-disable-line react-hooks/exhaustive-deps

  const notices = useMemo(() => (workspace.files || []).filter((f: any) => f.notice).map((f: any) => ({ ...f.notice, fileId: f.id, file: f }))
    .sort((a: any, b: any) => String(a.deadline || '9').localeCompare(String(b.deadline || '9'))), [workspace.files]);
  const current = notices.find((n: any) => n.fileId === caseId);
  const stats = noticeStats(notices);
  const filtered = notices.filter((n: any) => (!dept || n.department === dept) && (!prio || n.priority === prio) && (!stat || n.status === stat)
    && (!q || [n.client, n.caseId, n.section, n.department, n.status].join(' ').toLowerCase().includes(q.toLowerCase())));
  const me = workspace.profile?.name || 'Tax professional';

  const go = (id: string) => { navigate(id); setSide(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const openCase = (n: any, t = 'overview') => { setCaseId(n.fileId); setTab(t); go('tax-case'); };
  // Whole-record replace on the notice's file; every change is appended to its timeline.
  const saveNotice = async (n: any, patch: any, event?: string) => {
    const { fileId, file, ...rec } = n;
    const next = withEvent({ ...rec, ...patch }, me, event);
    try { await api.patch(`/v1/files/${encodeURIComponent(fileId)}`, { notice: next }); await refreshFiles(); }
    catch (e: any) { notify(e?.message || 'Could not save the notice.'); throw e; }
  };
  const askAssistant = (text: string, fileIds: string[] = []) => { sendMessage(text, fileIds); setDock(true); };
  const ask = (n: any, kind: string) => askAssistant(casePrompt(n, kind), [n.fileId, ...(n.evidence || []).map((e: any) => e.fileId)]);

  const urgent = notices.filter((n: any) => OPEN.includes(n.status) && daysLeft(n.deadline) <= 3).length;
  const events = notices.flatMap((n: any) => (n.timeline || []).map((e: any) => ({ ...e, client: n.client, n }))).sort((a: any, b: any) => String(b.at).localeCompare(String(a.at))).slice(0, 6);
  const upcoming = notices.filter((n: any) => OPEN.includes(n.status) && n.deadline).slice(0, 4);

  const register = (compact = false) => (
    <section className="panel">
      <div className="panel-head"><div><h3>Notice register</h3><p>Track every case from receipt to resolution</p></div>{compact && <button className="textlink" onClick={() => go('tax-notices')}>Open register →</button>}</div>
      <div className="table-tools">
        <select className="filter" aria-label="Department" value={dept} onChange={e => setDept(e.target.value)}><option value="">All departments</option>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select>
        <select className="filter" aria-label="Priority" value={prio} onChange={e => setPrio(e.target.value)}><option value="">All priorities</option>{PRIORITIES.map(d => <option key={d}>{d}</option>)}</select>
        <select className="filter" aria-label="Status" value={stat} onChange={e => setStat(e.target.value)}><option value="">All statuses</option>{STATUSES.map(d => <option key={d}>{d}</option>)}</select>
      </div>
      {filtered.length ? <div className="table-wrap"><table><thead><tr><th>Client / Case ID</th><th>Department</th><th>Section</th><th>Deadline</th><th>Priority</th><th>Status</th></tr></thead><tbody>
        {(compact ? filtered.slice(0, 6) : filtered).map((n: any) => <tr key={n.fileId} tabIndex={0} onClick={() => openCase(n)} onKeyDown={e => e.key === 'Enter' && openCase(n)} style={{ cursor: 'pointer' }}>
          <td><div className="client"><div className="clientmark">{initials(n.client)}</div><div><b>{n.client || 'Unassigned client'}</b><small>{n.caseId}</small></div></div></td>
          <td>{n.department}</td><td>{n.section || '—'}</td><td className={OPEN.includes(n.status) && daysLeft(n.deadline) <= 3 ? 'deadline' : ''}>{fmtDate(n.deadline)}</td><td><Pill p={n.priority} /></td><td className="status">{n.status}</td>
        </tr>)}
      </tbody></table></div> : <Empty title={notices.length ? 'No notices match these filters' : 'No notices registered yet'} sub={notices.length ? 'Clear a filter or the search box.' : 'Upload the original notice to begin a case.'}>{!notices.length && <button className="btn primary" onClick={() => setModal(true)}>＋ New notice</button>}</Empty>}
    </section>
  );

  const content = () => {
    if (page === 'tax-overview') return <>
      <Head eyebrow="Your case command centre" title="Notice & Response" sub="Stay ahead of every notice. Investigate with evidence. Respond with confidence.">
        <button className="btn" onClick={() => exportCsv(notices)}>↓ &nbsp;Export register</button><button className="btn primary" onClick={() => setModal(true)}>＋ &nbsp;New notice</button>
      </Head>
      <div className="hero"><div className="hero-copy"><div className="hero-tag">Clarity at every stage</div><h2>Every notice deserves a well-founded response.</h2><p>Bring client records, financial evidence and verified legal research together in one controlled workspace.</p><button className="hero-btn" onClick={() => current || notices[0] ? openCase(current || notices[0]) : setModal(true)}>{notices.length ? 'Explore investigation workspace' : 'Register your first notice'} &nbsp;→</button></div><div className="hero-art"><img src="/tax/consult.webp" alt="Consultant reviewing documents with clients" /><img src="/tax/law.jpg" alt="Tax law books and income tax return" /></div></div>
      <div className="stats">{[
        ['Total notices', stats.total, '▣', 'Across all clients'], ['Action required', stats.open, '↗', 'Open cases'], ['Urgent', stats.urgent, '!', 'Deadline within 3 days'],
        ['Drafting', stats.drafting, '✎', 'Investigation & drafting'], ['Pending approval', stats.pending, '◉', 'Awaiting CA review'], ['Submitted', stats.submitted, '✓', 'Submitted or closed'],
      ].map(([l, v, i, s]) => <div className="stat" key={l}><div className="stat-top">{l} <span className="stat-icon" style={i === '!' ? { background: '#fff0ed', color: '#b84c47' } : undefined}>{i}</span></div><strong>{String(v).padStart(2, '0')}</strong><small>{s}</small></div>)}</div>
      <div className="grid-main">{register(true)}
        <div className="rightcol">
          <section className="panel"><div className="panel-head"><div><h3>Upcoming deadlines</h3><p>Prioritise what needs attention next</p></div></div><div className="deadline-list">
            {upcoming.map((n: any) => { const d = daysLeft(n.deadline); const dt = new Date(n.deadline); return <div className="deadline-item" key={n.fileId} onClick={() => openCase(n)} style={{ cursor: 'pointer' }}><div className="datebox"><b>{Number.isNaN(dt.getTime()) ? '—' : dt.getDate()}</b><small>{Number.isNaN(dt.getTime()) ? '' : dt.toLocaleString('en-GB', { month: 'short' })}</small></div><div className="detail"><b>{n.client}</b><small>{n.department} · {n.section}</small></div><span className="days" style={d > 3 ? { color: '#a66b22' } : undefined}>{d < 0 ? `${-d}d overdue` : `${d} day${d === 1 ? '' : 's'}`}</span></div>; })}
            {!upcoming.length && <div className="deadline-item"><div className="detail"><b>No open deadlines</b><small>Deadlines from registered notices appear here.</small></div></div>}
          </div></section>
          <section className="panel"><div className="panel-head"><div><h3>Workspace activity</h3><p>Recent case events</p></div><button className="textlink" onClick={() => go('activity')}>View all</button></div><div className="activity">
            {events.map((e: any, i: number) => <div className="activity-row" key={i} onClick={() => openCase(e.n, 'timeline')} style={{ cursor: 'pointer' }}><div className="activity-dot">✓</div><div><b>{e.text}</b><small>{e.client} · {ago(e.at)}</small></div></div>)}
            {!events.length && <div className="activity-row"><div><b>No case activity yet</b><small>Every case action is recorded here.</small></div></div>}
          </div></section>
        </div>
      </div>
      <div className="bottom-note"><span>✦</span><span><strong>Evidence-first by design.</strong> Helm distinguishes verified facts, unverified extractions, client explanations and AI inferences. Final legal and factual decisions remain with the authorised tax professional.</span></div>
    </>;

    if (page === 'tax-notices') return <><Head eyebrow="Every notice, one register" title="Notice register" sub={`${stats.total} notices · ${stats.open} open · ${urgent} urgent`}><button className="btn" onClick={() => exportCsv(notices)}>↓ Export CSV</button><button className="btn primary" onClick={() => setModal(true)}>＋ New notice</button></Head>{register()}</>;

    if (page === 'tax-case') return current ? <CaseView n={current} tab={tab} setTab={setTab} save={saveNotice} ask={ask} back={() => go('tax-notices')} files={workspace.files || []} me={me} open={open} /> : <Empty title="Choose a notice" sub="Open a case from the notice register."><button className="btn primary" onClick={() => go('tax-notices')}>Open register</button></Empty>;

    if (page === 'tax-clients') {
      const clients = Object.values(notices.reduce((m: any, n: any) => { const k = n.client || 'Unassigned client'; (m[k] ||= { name: k, list: [] }).list.push(n); return m; }, {}));
      return <><Head eyebrow="Client portfolio" title="Clients" sub="Every client with a registered notice, and what is still open." />
        {clients.length ? <section className="panel"><div className="table-wrap"><table><thead><tr><th>Client</th><th>Notices</th><th>Open</th><th>Next deadline</th><th>Departments</th></tr></thead><tbody>
          {clients.map((c: any) => { const open_ = c.list.filter((n: any) => OPEN.includes(n.status)); return <tr key={c.name} style={{ cursor: 'pointer' }} onClick={() => { setQ(c.name === 'Unassigned client' ? '' : c.name); go('tax-notices'); }}><td><div className="client"><div className="clientmark">{initials(c.name)}</div><div><b>{c.name}</b></div></div></td><td>{c.list.length}</td><td>{open_.length}</td><td>{fmtDate(open_[0]?.deadline)}</td><td>{[...new Set(c.list.map((n: any) => n.department))].join(', ')}</td></tr>; })}
        </tbody></table></div></section> : <Empty title="No clients yet" sub="Clients appear when you register a notice for them."><button className="btn primary" onClick={() => setModal(true)}>＋ New notice</button></Empty>}</>;
    }

    if (page === 'tax-approvals') {
      const pending = notices.filter((n: any) => n.status === 'Pending approval');
      return <><Head eyebrow="Professional oversight" title="Review & Approval" sub="Review evidence, legal references and draft versions before authorising a response." />
        {pending.length ? <section className="panel"><div className="table-wrap"><table><thead><tr><th>Client / Case</th><th>Section</th><th>Deadline</th><th>Draft</th><th>Open items</th><th /></tr></thead><tbody>
          {pending.map((n: any) => <tr key={n.fileId}><td><div className="client"><div className="clientmark">{initials(n.client)}</div><div><b>{n.client}</b><small>{n.caseId}</small></div></div></td><td>{n.section}</td><td className="deadline">{fmtDate(n.deadline)}</td><td>v{n.draft?.version || 0}</td><td>{(n.issues || []).filter((i: any) => i.status !== 'Resolved').length} issues</td><td><button className="btn primary" onClick={() => openCase(n, 'approval')}>Review →</button></td></tr>)}
        </tbody></table></div></section> : <Empty title="Nothing awaiting review" sub="Cases move here when a draft is sent for CA approval." />}</>;
    }

    if (page === 'tax-research') return <Research store={store} askAssistant={askAssistant} />;
    if (page === 'chat') return <div className="tx-chat"><ChatScreen embedded /></div>;
    if (ONESPHERE.includes(page)) return <><Head eyebrow="Ideas, goals and tasks" title="OneSphere" sub="What the assistant is tracking for you, in one place." /><div className="tabs">{ONESPHERE.map(t => <button key={t} className={page === t ? 'active' : ''} onClick={() => navigate(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div><div className="tx-embed">{page === 'ideas' ? <IdeasScreen /> : page === 'goals' ? <GoalsScreen /> : <TasksScreen />}</div></>;
    if (page === 'settings' || page === 'memory') return <><Head eyebrow="Your workspace" title="Settings & identity" sub="Assistant identity, memory, compute mode and account." />
      <div className="issue-grid" style={{ marginBottom: 16 }}>
        <div className="panel issue"><div className="eyebrow">Assistant compute</div><h4>Where the assistant works</h4><p>Browser runs research in a remote browser; Computer uses the full desktop session.</p><div className="row-gap">{['browser', 'desktop'].map(m => <button key={m} className={'btn' + (store.computeMode === m ? ' primary' : '')} onClick={() => store.setComputeMode(m)}>{m === 'browser' ? 'Browser' : 'Computer'}</button>)}</div></div>
        <div className="panel issue"><div className="eyebrow">Account</div><h4>{me}</h4><p>{workspace.profile?.email || ''}</p><button className="btn" onClick={() => store.signOut()}>Sign out</button></div>
      </div><div className="tx-embed"><MemoryScreen /></div></>;
    const reused = { library: [FilesScreen, 'Client records', 'Documents', 'Notices, evidence, returns and statements — every file the workspace holds.'], computer: [ComputerScreen, 'Assistant computer', 'Computer', 'The live desktop and session history the assistant works in.'], activity: [ActivityScreen, 'Plans, progress, decisions', 'Activity', 'What the assistant did, is doing, and needs you to review.'], workflow: [PlaybooksScreen, 'Repeat good work', 'Workflows', 'Reusable notice workflows with versions, runs and execution evidence.'], apps: [AppsScreen, 'Connections', 'Apps & connectors', 'Mail, calendar and tools the assistant can use.'] }[['mail', 'calendar', 'connections'].includes(page) ? 'apps' : page];
    if (reused) { const [S, e, t, s] = reused; return <><Head eyebrow={e} title={t} sub={s} /><div className="tx-embed"><S /></div></>; }
    return null;
  };

  return (
    <div className="txw">
      <div className="app">
        <aside className={'tx-side' + (side ? ' open' : '')} aria-label="Main navigation">
          <div className="brand"><div className="brandmark">H</div><div className="brandname">helm<small>TAX CONSULTANT</small></div></div>
          {NAV.map(g => <div key={g.group} style={{ marginBottom: 16 }}><div className="workspace-label">{g.group}</div><nav className="tx-nav">
            {g.items.map(it => { const active = page === it.id || (it.id === 'tax-notices' && page === 'tax-case') || (it.id === 'ideas' && ONESPHERE.includes(page)) || (it.id === 'settings' && page === 'memory') || (it.id === 'apps' && ['mail', 'calendar', 'connections'].includes(page));
              return <button key={it.id} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined} onClick={() => go(it.id)}><span className="ico">{it.ico}</span>{it.label}{it.count && stats.open > 0 && <span className="count">{stats.open}</span>}</button>; })}
          </nav></div>)}
          <div className="side-bottom"><div className="help-card"><b>Need a hand with a case?</b><p>Ask the assistant about evidence, deadlines and your next best action.</p><button onClick={() => setDock(true)}>Ask the assistant ✦</button></div>
            <button className="profile" onClick={() => go('settings')}><div className="tx-avatar">{initials(me)}</div><div><b>{me}</b><small>Settings & identity</small></div></button></div>
        </aside>
        {side && <div className="tx-scrim" onClick={() => setSide(false)} />}
        <main>
          <header className="tx-top">
            <div className="crumb"><button className="tx-menu" aria-label="Open menu" onClick={() => setSide(true)}>☰</button>Helm Workspace <span style={{ padding: '0 8px', color: '#c1c9c3' }}>/</span> <strong>{TITLES[page] || 'Workspace'}</strong></div>
            <div className="top-actions">
              <input className="tx-search" aria-label="Search notices and clients" placeholder="⌕  Search notices, clients..." value={q} onChange={e => { setQ(e.target.value); if (!['tax-overview', 'tax-notices'].includes(page)) go('tax-notices'); }} />
              <button className="iconbtn" title="Notifications" aria-label="Notifications" onClick={() => open({ type: 'notifications' })}>♧{(store.agent?.notifications || []).some((n: any) => !n.read) && <i className="dot" />}</button>
              <button className="iconbtn" title="Settings" aria-label="Settings" onClick={() => go('settings')}>⚙</button>
              <div className="tx-avatar" style={{ width: 32, height: 32, fontSize: 11 }}>{initials(me)}</div>
            </div>
          </header>
          <div className="tx-content"><section className="page active" key={page}>{content()}</section></div>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">{[['tax-overview', '▣', 'Notices'], ['tax-case', '⌕', 'Investigate'], ['chat', '✦', 'Assistant'], ['tax-approvals', '◉', 'Approval']].map(([id, i, l]) => <button key={id} className={page === id ? 'active' : ''} onClick={() => go(id)}><span>{i}</span>{l}</button>)}<button onClick={() => setSide(true)}><span>☰</span>More</button></nav>

      {modal && <NewNotice close={() => setModal(false)} notices={notices} store={store} me={me} onDone={(n: any) => { setModal(false); setCaseId(n.fileId); setTab('overview'); go('tax-case'); }} />}
      {page !== 'chat' && <AssistantDock open={dock} setOpen={setDock} store={store} aiBusy={aiBusy} goFull={() => { setDock(false); go('chat'); }} />}
      {toast && <div className="tx-toast" role="status" onClick={() => notify('')}>{toast}</div>}
      {detail && <Details />}
    </div>
  );
}

function exportCsv(notices: any[]) {
  const cols = ['caseId', 'client', 'department', 'section', 'ay', 'deadline', 'priority', 'status'];
  const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const blob = new Blob([[cols.join(','), ...notices.map(n => cols.map(c => esc(n[c])).join(','))].join('\n')], { type: 'text/csv' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `notice-register-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click(); URL.revokeObjectURL(a.href);
}

function NewNotice({ close, notices, store, me, onDone }) {
  const [file, setFile] = useState<File | null>(null);
  const [f, setF] = useState({ client: '', department: 'Income Tax', section: '', ay: '', deadline: '', priority: 'Normal', receivedAt: new Date().toISOString().slice(0, 10) });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    if (!file) return setErr('Choose the notice file first.');
    if (!f.client.trim()) return setErr('Client name is required.');
    setBusy(true); setErr('');
    try {
      const up = await store.uploadChatFile(file);
      const notice = withEvent({ ...f, client: f.client.trim(), caseId: nextCaseId(notices), status: 'New', assignee: me, issues: [], evidence: [], recon: [], legal: [], draft: { text: '', version: 0 }, timeline: [] }, me, `Notice registered (${file.name})`);
      await api.patch(`/v1/files/${encodeURIComponent(up.id)}`, { folder: 'Notices', notice });
      await store.refreshFiles();
      onDone({ fileId: up.id });
    } catch (e: any) { setErr(e?.message || 'Upload failed.'); } finally { setBusy(false); }
  };
  return <div className="overlay show" onClick={e => e.target === e.currentTarget && close()}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="nn-title">
    <h3 id="nn-title">Register a new notice</h3><p>Upload the original notice to begin extraction and case registration.</p>
    <label className="drop">＋<br /><b style={{ fontSize: 12 }}>{file ? file.name : 'Choose a notice file'}</b><br /><small style={{ fontSize: 10 }}>PDF, scanned PDF or image</small><br /><input type="file" accept=".pdf,image/*" onChange={e => setFile(e.target.files?.[0] || null)} /></label>
    <div className="tx-form">
      <label>Client<input value={f.client} onChange={set('client')} placeholder="e.g. ABC Technologies Pvt. Ltd." /></label>
      <label>Department<select value={f.department} onChange={set('department')}>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select></label>
      <label>Section<input value={f.section} onChange={set('section')} placeholder="e.g. 142(1)" /></label>
      <label>Assessment year<input value={f.ay} onChange={set('ay')} placeholder="e.g. 2025–26" /></label>
      <label>Received<input type="date" value={f.receivedAt} onChange={set('receivedAt')} /></label>
      <label>Response deadline<input type="date" value={f.deadline} onChange={set('deadline')} /></label>
      <label>Priority<select value={f.priority} onChange={set('priority')}>{PRIORITIES.map(d => <option key={d}>{d}</option>)}</select></label>
    </div>
    {err && <p role="alert" style={{ color: '#b84c47', margin: '10px 0 0' }}>{err}</p>}
    <div className="modal-actions"><button className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={busy} onClick={submit}>{busy ? 'Uploading…' : 'Continue →'}</button></div>
  </div></div>;
}

function CaseView({ n, tab, setTab, save, ask, back, files, me, open }) {
  const d = daysLeft(n.deadline);
  const issues = n.issues || [], evidence = n.evidence || [], recon = n.recon || [], legal = n.legal || [];
  const [draft, setDraft] = useState(n.draft?.text || '');
  useEffect(() => setDraft(n.draft?.text || ''), [n.fileId, n.draft?.version]);
  const [row, setRow] = useState<any>({});
  const ap = approvalState(n);
  const coverage = issues.length ? Math.round(100 * issues.filter((i: any) => evidence.some((e: any) => e.issueId === i.id)).length / issues.length) : 0;
  const add = (key: string, item: any, text: string) => { setRow({}); return save(n, { [key]: [...(n[key] || []), { id: `${key}-${Date.now()}`, ...item }] }, text); };
  const upd = (key: string, id: string, patch: any, text?: string) => save(n, { [key]: (n[key] || []).map((x: any) => x.id === id ? { ...x, ...patch } : x) }, text);
  const del = (key: string, id: string) => save(n, { [key]: (n[key] || []).filter((x: any) => x.id !== id) }, `Removed a ${key} entry`);
  const AskBtn = ({ kind, label }) => <button className="btn" onClick={() => ask(n, kind)}>✦ {label}</button>;
  const blocking = issues.filter((i: any) => i.status !== 'Resolved').length;

  const body = {
    overview: <div className="issue-grid">
      <div className="panel issue"><div className="eyebrow">Notice understanding</div><h4>What the department is asking</h4><p>{n.summary || 'No summary recorded yet. Ask the assistant to read the original notice, then confirm the summary against the source.'}</p>
        <textarea className="tx-input" rows={4} defaultValue={n.summary || ''} key={n.summary} placeholder="Verified summary of the notice…" onBlur={e => e.target.value !== (n.summary || '') && save(n, { summary: e.target.value }, 'Notice summary updated')} />
        <div className="row-gap"><AskBtn kind="summary" label="Read notice with assistant" /><button className="btn" onClick={() => open({ type: 'file', file: n.file })}>Open original</button></div></div>
      <div className="panel issue"><div className="eyebrow">Case details</div><h4>Register fields</h4>
        <div className="tx-form">
          {[['client', 'Client'], ['section', 'Section'], ['ay', 'Assessment year'], ['assignee', 'Assigned CA']].map(([k, l]) => <label key={k}>{l}<input defaultValue={n[k] || ''} key={n[k]} onBlur={e => e.target.value !== (n[k] || '') && save(n, { [k]: e.target.value }, `${l} updated`)} /></label>)}
          <label>Deadline<input type="date" value={n.deadline || ''} onChange={e => save(n, { deadline: e.target.value }, 'Deadline updated')} /></label>
          <label>Priority<select value={n.priority} onChange={e => save(n, { priority: e.target.value }, `Priority set to ${e.target.value}`)}>{PRIORITIES.map(p => <option key={p}>{p}</option>)}</select></label>
          <label>Department<select value={n.department} onChange={e => save(n, { department: e.target.value }, 'Department updated')}>{DEPARTMENTS.map(p => <option key={p}>{p}</option>)}</select></label>
          <label>Status<select value={n.status} onChange={e => save(n, { status: e.target.value }, `Status set to ${e.target.value}`)}>{STATUSES.map(p => <option key={p}>{p}</option>)}</select></label>
        </div></div>
      <div className="panel issue"><div className="eyebrow">Investigation status</div><h4>Evidence coverage</h4><p>{issues.length} issues · {evidence.length} evidence links · {blocking} unresolved. No unsupported amount should be treated as explained.</p><div className="evidence">{coverage}% of issues have linked evidence · human verification required</div></div>
      <div className="panel issue"><div className="eyebrow">Professional control</div><h4>Approval remains with the CA</h4><p>The assistant can prepare the investigation, research and draft. Unresolved issues block final-ready status unless the reviewer records an exception.</p><div className="evidence">No automatic submission</div></div>
    </div>,
    issues: <div className="panel tx-pad"><div className="panel-head tx-flat"><div><h3>Issue register</h3><p>Each question the department raised, and what it needs.</p></div><AskBtn kind="issues" label="Extract issues with assistant" /></div>
      <table><thead><tr><th>#</th><th>Department request</th><th>Required action</th><th>Status</th><th /></tr></thead><tbody>
        {issues.map((i: any, x: number) => <tr key={i.id}><td>{String(x + 1).padStart(2, '0')}</td><td className="wrap">{i.request}</td><td className="wrap">{i.action}</td><td><select className="filter" value={i.status} onChange={e => upd('issues', i.id, { status: e.target.value }, `Issue ${x + 1} → ${e.target.value}`)}>{['Not started', 'In progress', 'Evidence gap', 'Resolved'].map(s => <option key={s}>{s}</option>)}</select></td><td><button className="textlink" onClick={() => del('issues', i.id)}>Remove</button></td></tr>)}
        <tr><td>＋</td><td><input className="tx-input" placeholder="Department request" value={row.request || ''} onChange={e => setRow({ ...row, request: e.target.value })} /></td><td><input className="tx-input" placeholder="Required action" value={row.action || ''} onChange={e => setRow({ ...row, action: e.target.value })} /></td><td colSpan={2}><button className="btn primary" disabled={!row.request?.trim()} onClick={() => add('issues', { request: row.request.trim(), action: row.action || '', status: 'Not started' }, 'Issue added')}>Add issue</button></td></tr>
      </tbody></table></div>,
    evidence: <div className="panel tx-pad"><div className="panel-head tx-flat"><div><h3>Evidence register</h3><p>Evidence is linked to a specific issue and keeps its source document.</p></div><AskBtn kind="evidence" label="Find evidence with assistant" /></div>
      <table><thead><tr><th>Document</th><th>Related issue</th><th>Verification</th><th /></tr></thead><tbody>
        {evidence.map((e: any) => { const f = files.find((x: any) => x.id === e.fileId); return <tr key={e.id}><td><button className="textlink" onClick={() => f && open({ type: 'file', file: f })}>{f?.name || 'Missing file'}</button></td><td>{issues.findIndex((i: any) => i.id === e.issueId) + 1 || '—'}</td><td><select className="filter" value={e.verification} onChange={ev => upd('evidence', e.id, { verification: ev.target.value }, `Evidence marked ${ev.target.value}`)}>{['Extracted', 'Needs review', 'Verified', 'Conflicting'].map(s => <option key={s}>{s}</option>)}</select></td><td><button className="textlink" onClick={() => del('evidence', e.id)}>Unlink</button></td></tr>; })}
        <tr><td><select className="filter" value={row.fileId || ''} onChange={e => setRow({ ...row, fileId: e.target.value })}><option value="">Link a workspace document…</option>{files.filter((f: any) => f.id !== n.fileId).map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></td>
          <td><select className="filter" value={row.issueId || ''} onChange={e => setRow({ ...row, issueId: e.target.value })}><option value="">General</option>{issues.map((i: any, x: number) => <option key={i.id} value={i.id}>{x + 1}. {String(i.request).slice(0, 40)}</option>)}</select></td>
          <td colSpan={2}><button className="btn primary" disabled={!row.fileId} onClick={() => add('evidence', { fileId: row.fileId, issueId: row.issueId || '', verification: 'Needs review' }, 'Evidence linked')}>Link evidence</button></td></tr>
      </tbody></table><p className="tx-note">Upload new client records in Documents, then link them here.</p></div>,
    reconcile: <div className="panel tx-pad"><div className="panel-head tx-flat"><div><h3>Financial reconciliation</h3><p>Compare returns, books and statements. Figures are as entered — verify against source.</p></div><AskBtn kind="reconcile" label="Reconcile with assistant" /></div>
      <table><thead><tr><th>Particular</th><th>Amount</th><th>Investigation result</th><th /></tr></thead><tbody>
        {recon.map((r: any) => <tr key={r.id}><td>{r.particular}</td><td>{r.amount}</td><td className="wrap">{r.result}</td><td><button className="textlink" onClick={() => del('recon', r.id)}>Remove</button></td></tr>)}
        <tr><td><input className="tx-input" placeholder="e.g. Expense ledger" value={row.particular || ''} onChange={e => setRow({ ...row, particular: e.target.value })} /></td><td><input className="tx-input" placeholder="₹18,50,000" value={row.amount || ''} onChange={e => setRow({ ...row, amount: e.target.value })} /></td><td><input className="tx-input" placeholder="Result" value={row.result || ''} onChange={e => setRow({ ...row, result: e.target.value })} /></td><td><button className="btn primary" disabled={!row.particular?.trim()} onClick={() => add('recon', { particular: row.particular.trim(), amount: row.amount || '', result: row.result || '' }, 'Reconciliation line added')}>Add</button></td></tr>
      </tbody></table></div>,
    legal: <div className="panel tx-pad"><div className="panel-head tx-flat"><div><h3>Legal research</h3><p>No citation is treated as verified until checked against its official source.</p></div><AskBtn kind="legal" label="Research with assistant (browser)" /></div>
      <table><thead><tr><th>Reference</th><th>Proposition</th><th>Source</th><th>Verified</th><th /></tr></thead><tbody>
        {legal.map((l: any) => <tr key={l.id}><td>{l.ref}</td><td className="wrap">{l.proposition}</td><td className="wrap">{l.source ? <a className="textlink" href={l.source} target="_blank" rel="noreferrer noopener">Source ↗</a> : '—'}</td><td><input type="checkbox" aria-label="Verified" checked={!!l.verified} disabled={!l.source} title={l.source ? '' : 'Add an official source first'} onChange={e => upd('legal', l.id, { verified: e.target.checked }, `${l.ref} ${e.target.checked ? 'verified' : 'unverified'}`)} /></td><td><button className="textlink" onClick={() => del('legal', l.id)}>Remove</button></td></tr>)}
        <tr><td><input className="tx-input" placeholder="Sec 37(1)" value={row.ref || ''} onChange={e => setRow({ ...row, ref: e.target.value })} /></td><td><input className="tx-input" placeholder="Proposition" value={row.proposition || ''} onChange={e => setRow({ ...row, proposition: e.target.value })} /></td><td><input className="tx-input" placeholder="https://official source" value={row.source || ''} onChange={e => setRow({ ...row, source: e.target.value })} /></td><td colSpan={2}><button className="btn primary" disabled={!row.ref?.trim() || (row.source && !/^https?:\/\//.test(row.source))} onClick={() => add('legal', { ref: row.ref.trim(), proposition: row.proposition || '', source: row.source || '', verified: false }, 'Legal reference added')}>Add</button></td></tr>
      </tbody></table></div>,
    draft: <div className="panel tx-pad"><div className="panel-head tx-flat"><div><h3>Response draft · v{n.draft?.version || 0} · {n.status === 'Submitted' ? 'Final' : 'Not final'}</h3><p>Point-wise answers with evidence and annexure references. Keep unresolved gaps visibly flagged.</p></div><AskBtn kind="draft" label="Draft with assistant" /></div>
      <textarea className="tx-input tx-draft" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Paste or write the point-wise response here…" />
      <div className="row-gap"><button className="btn primary" disabled={draft === (n.draft?.text || '')} onClick={() => save(n, { draft: { text: draft, version: (n.draft?.version || 0) + 1, updatedAt: new Date().toISOString(), by: me }, ...(['Pending approval', 'Approved'].includes(n.status) ? { status: 'Drafting' } : {}) }, `Draft saved as v${(n.draft?.version || 0) + 1}`)}>Save version</button>
        <button className="btn" disabled={!n.draft?.text} onClick={() => save(n, { status: 'Pending approval' }, 'Sent for CA approval')}>Send for approval</button>
        <button className="btn" disabled={!n.draft?.text} onClick={() => { const b = new Blob([n.draft.text], { type: 'text/plain' }); const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: `${n.caseId}-response-v${n.draft.version}.txt` }); a.click(); URL.revokeObjectURL(a.href); }}>↓ Download</button></div>
      {blocking > 0 && <div className="evidence" style={{ marginTop: 12 }}>Final-ready status is blocked: {blocking} unresolved issue{blocking === 1 ? '' : 's'}.</div>}</div>,
    approval: <div className="panel issue"><h4>Approval controls</h4><p>Approve, request changes or reject. Any draft change after approval invalidates the earlier approval.</p>
      <div className="evidence" style={{ marginBottom: 12 }}>{ap.label}</div>
      <textarea className="tx-input" rows={3} placeholder="Reviewer note / exception (required to approve with open issues)" value={row.note || ''} onChange={e => setRow({ ...row, note: e.target.value })} />
      <div className="row-gap">
        <button className="btn primary" disabled={!n.draft?.text || (blocking > 0 && !row.note?.trim())} onClick={() => { const note = row.note || ''; setRow({}); save(n, { approval: { decision: 'Approved', by: me, at: new Date().toISOString(), version: n.draft.version, note, exception: blocking > 0 }, status: 'Approved' }, `Approved v${n.draft.version}${blocking ? ' with recorded exception' : ''}`); }}>{blocking ? 'Approve with exception' : 'Approve'}</button>
        <button className="btn" onClick={() => { const note = row.note || ''; setRow({}); save(n, { approval: { decision: 'Changes requested', by: me, at: new Date().toISOString(), version: n.draft?.version || 0, note }, status: 'Drafting' }, 'Changes requested'); }}>Request changes</button>
        <button className="btn" onClick={() => { const note = row.note || ''; setRow({}); save(n, { approval: { decision: 'Rejected', by: me, at: new Date().toISOString(), version: n.draft?.version || 0, note }, status: 'Investigation' }, 'Draft rejected'); }}>Reject</button>
        <button className="btn" disabled={!ap.valid} title={ap.valid ? '' : 'Needs a valid approval of the current draft'} onClick={() => save(n, { status: 'Submitted', submittedAt: new Date().toISOString() }, 'Marked as submitted (manual filing)')}>Mark submitted</button>
      </div><p className="tx-note">Helm never files on your behalf. Submit on the department portal, then mark it here and attach the acknowledgement as evidence.</p></div>,
    timeline: <div className="panel tx-pad"><h3 style={{ font: '700 14px Manrope' }}>Case activity timeline</h3><div className="activity">{[...(n.timeline || [])].reverse().map((e: any, i: number) => <div className="activity-row" key={i}><div className="activity-dot">•</div><div><b>{e.text}</b><small>{e.actor} · {new Date(e.at).toLocaleString('en-GB')}</small></div></div>)}</div></div>,
  };

  return <>
    <Head eyebrow={`Notice investigation · ${n.caseId}`} title={n.client || 'Unassigned client'} sub={`${n.department} · Notice under Section ${n.section || '—'} · AY ${n.ay || '—'}`}>
      <button className="btn" onClick={back}>← Back to register</button><button className="btn primary" onClick={() => { if (n.status === 'New') save(n, { status: 'Investigation' }, 'Investigation started'); ask(n, 'investigate'); }}>▶ Start investigation</button>
    </Head>
    <div className="case-hero"><div><Pill p={n.priority} /><h3 style={{ font: '800 17px Manrope', margin: '10px 0 4px' }}>{n.file?.name}</h3><div style={{ fontSize: 11, color: '#8b978f' }}>Notice received {fmtDate(n.receivedAt)} · Internal case reference {n.caseId}</div>
      <div className="case-meta"><span>Response deadline<b>{fmtDate(n.deadline)}</b></span><span>Assigned CA<b>{n.assignee || '—'}</b></span><span>Case status<b>{n.status}</b></span><span>Evidence coverage<b>{coverage}% · preliminary</b></span></div></div>
      <div style={{ textAlign: 'right' }}><div style={{ fontSize: 10, color: '#8b978f' }}>TIME REMAINING</div><div style={{ font: '800 27px Manrope', color: d <= 3 ? '#b84c47' : '#176b5b' }}>{Number.isFinite(d) ? (d < 0 ? `${-d}d overdue` : `${String(d).padStart(2, '0')} days`) : '—'}</div><div style={{ fontSize: 10, color: '#8b978f' }}>Deadline requires verification</div></div></div>
    <div className="tabs" role="tablist">{TABS.map(([id, l]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => { setTab(id); setRow({}); }}>{l}</button>)}</div>
    {body[tab]}
  </>;
}

function Research({ store, askAssistant }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const sessions = (store.workspace.browsers || []).filter((b: any) => b.status !== 'closed');
  const start = async (mode: 'browser' | 'desktop') => {
    const t = q.trim(); setBusy(true);
    try { const url = !t ? 'https://www.incometax.gov.in' : /^https?:\/\//.test(t) ? t : `https://www.google.com/search?q=${encodeURIComponent(t)}`; const b = await store.createBrowser(url, mode); if (b?.status !== 'error') store.open({ type: 'browser', browser: b }); }
    finally { setBusy(false); }
  };
  return <><Head eyebrow="Research beyond the workspace" title="Browser & research" sub="Look up provisions, circulars, case law and portal status in a live browser — or let the assistant do it." />
    <div className="panel tx-pad" style={{ marginBottom: 16 }}><h3 style={{ font: '700 16px Manrope', margin: '0 0 12px' }}>What should we look into?</h3>
      <div className="row-gap"><input className="tx-input" style={{ flex: 1, minWidth: 220 }} placeholder="Search a section, circular, judgment or paste a URL…" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && start('browser')} />
        <button className="btn primary" disabled={busy} onClick={() => start('browser')}>Open in browser ↗</button><button className="btn" disabled={busy} onClick={() => start('desktop')}>Open on computer</button>
        <button className="btn" disabled={!q.trim()} onClick={() => askAssistant(`Research this for a tax notice response, using official sources only (statute, CBDT/CBIC circulars, reported judgments). Cite each source URL and say what is unverified: ${q.trim()}`)}>✦ Ask assistant</button></div></div>
    <section className="panel"><div className="panel-head"><div><h3>Browser & computer sessions</h3><p>Live and recent sessions the assistant or you started</p></div></div>
      {sessions.length ? <div className="table-wrap"><table><thead><tr><th>Session</th><th>Mode</th><th>Status</th><th /></tr></thead><tbody>{sessions.map((b: any) => <tr key={b.id}><td className="wrap">{b.title || b.url}</td><td>{b.mode === 'desktop' ? 'Computer' : 'Browser'}</td><td>{b.status}</td><td><button className="textlink" onClick={() => store.open({ type: 'browser', browser: b })}>Open</button> <button className="textlink" onClick={() => store.closeBrowser(b.id)}>Close</button></td></tr>)}</tbody></table></div> : <Empty title="No sessions yet" sub="Start one above." />}
    </section></>;
}

function AssistantDock({ open, setOpen, store, aiBusy, goFull }) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const thread = (store.threads || []).find((t: any) => t.id === store.threadId) || (store.threads || [])[0];
  const msgs = (thread?.messages || []).filter((m: any) => (m.role === 'user' || m.role === 'assistant') && (m.text || m.cards?.length)).slice(-14);
  const last = msgs[msgs.length - 1];
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs.length, String(last?.text || '').length, open]);
  const send = (t = text) => { const v = t.trim(); if (!v || aiBusy) return; setText(''); store.sendMessage(v); };
  return <>
    <button className={'tx-fab' + (open ? ' open' : '')} onClick={() => setOpen(!open)} aria-label={open ? 'Close assistant' : 'Open assistant'}>{open ? '×' : '✦'}{!open && <span>Ask Helm</span>}</button>
    {open && <div className="tx-dock" role="dialog" aria-label="Helm assistant">
      <div className="tx-dock-head"><div><b>Helm assistant</b><small>{thread?.name || 'Main chat'} · {store.computeMode === 'desktop' ? 'Computer' : 'Browser'} mode</small></div>
        <div className="row-gap">{['browser', 'desktop'].map(m => <button key={m} className={'mini' + (store.computeMode === m ? ' on' : '')} aria-pressed={store.computeMode === m} onClick={() => store.setComputeMode(m)}>{m === 'browser' ? 'Browser' : 'Computer'}</button>)}<button className="mini" title="Open full assistant" onClick={goFull}>↗</button><button className="mini" title="Close" onClick={() => setOpen(false)}>×</button></div></div>
      <div className="tx-dock-body" ref={box} aria-live="polite">
        {!msgs.length && <div className="msg ai">Ask about a notice, evidence, a section, or have me draft a reply. Case buttons send the notice and its evidence along.</div>}
        {msgs.map((m: any, i: number) => <div key={m.id || i}><div className={'msg ' + (m.role === 'user' ? 'me' : 'ai')}>{String(m.text || '').trim() || (aiBusy ? 'Thinking…' : '')}</div>{(m.cards || []).filter((c: any) => c?.type === 'ui').map((c: any, j: number) => <UiCardView key={j} card={c.card} messageId={m.id} />)}</div>)}
        {aiBusy && <div className="msg ai">Thinking…</div>}
      </div>
      <div className="tx-dock-suggest">{['What is due this week?', 'Explain section 142(1)', 'Draft a client document request'].map(s => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>
      <div className="tx-dock-compose"><textarea rows={2} placeholder="Ask the assistant…" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />{aiBusy ? <button onClick={store.stopReply} aria-label="Stop">■</button> : <button onClick={() => send()} disabled={!text.trim()} aria-label="Send">↑</button>}</div>
    </div>}
  </>;
}
