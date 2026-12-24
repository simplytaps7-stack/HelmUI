import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppsScreen, GoalsScreen, IdeasScreen, MemoryScreen, TasksScreen } from '../AgentScreens';
import { api } from '../api';
import { Details } from '../Details';
import { CalendarScreen, ComputerScreen, FilesScreen, MailScreen } from '../Screens';
import { useStore } from '../store';
import { errText, fmt, fmtAt, Form, Head, initials, isOpen, Modal, useHash, type Any, type FormSpec } from './common';
import { VolContext, type Vol } from './context';
import { FeedbackDialog, GuideTour } from './Feedback';
import Home from './Home';
import { Activity, Assignments, Communication, Execution, Impact, newProjectForm, Overview, Projects, Recruitment, Resources, Verification, Volunteers } from './pages';
import { Chat, Settings, Workflows } from './Tools';
import './dashboard.css';

type Item = [id: string, icon: string, label: string, crumb: string];
const ORG: Item[] = [
  ['overview', '⌂', 'Overview', 'Community Operations · Overview'], ['projects', '▣', 'Projects', 'Projects · Planning'], ['volunteers', '♙', 'Volunteers', 'Volunteer Community'], ['recruitment', '✳', 'Recruitment', 'Recruitment · Discovery'], ['assignments', '⌘', 'Tasks & assignments', 'Tasks & Assignments'], ['resources', '▤', 'Resources & donations', 'Resources & Logistics'],
  ['communication', '✉', 'Communication', 'Communication Centre'], ['execution', '◷', 'Field execution', 'Field Execution'], ['verification', '✓', 'Verification', 'Completion Verification'], ['impact', '▥', 'Impact reports', 'Impact & Retention'],
];
const ME: Item = ['me', '♡', 'My volunteering', 'My Volunteering'], CHAT: Item = ['chat', '◉', 'Chat with Agent', 'Chat with Volunteer Agent'];
const AI: Item[] = [CHAT, ['activity', '⌁', 'Agent activity', 'Agent Activity'], ['workflows', '◇', 'Workflows', 'Reusable Workflows']];
// The agent's own workspace: the platform screens that already existed before this website.
const TOOLS: Item[] = [['computer', '▢', 'Browser & desktop', 'Browser & Desktop'], ['files', '▤', 'Files', 'Files'], ['mail', '✉', 'Mail', 'Mail'], ['calendar', '▦', 'Calendar', 'Calendar'], ['tasks', '☑', 'Agent tasks', 'Agent Tasks'], ['goals', '◎', 'Goals', 'Goals'], ['ideas', '✦', 'Ideas', 'Ideas'], ['memory', '❏', 'Memory', 'Memory'], ['apps', '⌗', 'Connected apps', 'Connected Apps']];
const SETTINGS: Item = ['settings', '⚙', 'Settings', 'Settings'];
const TOOL_SUB: Record<string, string> = { computer: 'Live browser sessions and the desktop the agent works on.', files: 'Uploads, documents and results.', mail: 'Your connected mailbox. Sending always needs approval.', calendar: 'Your connected calendar.', tasks: 'Work you delegated to the agent.', goals: 'Longer goals and their milestones.', ideas: 'Suggestions from the agent.', memory: 'What the agent remembers for you.', apps: 'Connect Gmail, Calendar and other services.' };
const PAGES: Record<string, () => Any> = {
  overview: Overview, projects: Projects, volunteers: Volunteers, recruitment: Recruitment, assignments: Assignments, resources: Resources, communication: Communication, execution: Execution, verification: Verification, impact: Impact, activity: Activity,
  me: Home, chat: Chat, workflows: Workflows, computer: ComputerScreen, files: FilesScreen, mail: MailScreen, calendar: CalendarScreen, tasks: TasksScreen, goals: GoalsScreen, ideas: IdeasScreen, memory: MemoryScreen, apps: () => <AppsScreen appsOnly />,
};

/** Notifications of the signed-in person, with optional alerts of the device (web push when the server has VAPID keys). */
function useNotifications(toast: (m: string) => void) {
  const [list, setList] = useState<Any[]>([]), seen = useRef<Set<string> | null>(null);
  const supported = typeof Notification !== 'undefined';
  const [on, setOn] = useState(() => supported && Notification.permission === 'granted' && localStorage.getItem('helm.desktopAlerts') === 'on');
  const load = useCallback(async () => {
    try {
      const rows = (await api.get<Any>('/v1/notifications')).notifications ?? [];
      if (seen.current && on) for (const n of rows.filter((x: Any) => !x.read && !seen.current!.has(x.id)).slice(0, 3)) new Notification(n.title, { body: n.body, tag: n.id });
      seen.current = new Set(rows.map((x: Any) => x.id)); setList(rows);
    } catch { /* the next poll tries again */ }
  }, [on]);
  useEffect(() => { void load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);
  const read = async (id?: string) => { try { if (id) await api.patch(`/v1/notifications/${id}/read`, {}); else await api.post('/v1/notifications/read-all', {}); setList((l) => l.map((n) => (!id || n.id === id ? { ...n, read: true } : n))); } catch (e) { toast(errText(e)); } };
  const toggle = async () => {
    if (!supported) return toast('This browser does not support desktop notifications.');
    if (on) {
      localStorage.setItem('helm.desktopAlerts', 'off'); setOn(false);
      try { const sub = await (await navigator.serviceWorker?.getRegistration('/sw.js'))?.pushManager.getSubscription(); if (sub) { await api.post('/v1/notifications/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); } } catch { /* the local switch is already off */ }
      return toast('Desktop alerts off.');
    }
    if ((Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()) !== 'granted') return toast('Desktop alerts are blocked in your browser settings.');
    localStorage.setItem('helm.desktopAlerts', 'on'); setOn(true);
    let background = false;
    try {
      const { publicKey } = await api.get<{ publicKey: string | null }>('/v1/notifications/push/key');
      if (publicKey && 'serviceWorker' in navigator && 'PushManager' in window) {
        const reg = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
        const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (publicKey.length % 4)) % 4)), (c) => c.charCodeAt(0));
        const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
        await api.post('/v1/notifications/push/subscribe', sub.toJSON()); background = true;
      }
    } catch { /* falls back to alerts while the app is open */ }
    toast(background ? 'Desktop alerts on, also while the app is closed.' : 'Desktop alerts on while the app is open.');
  };
  return { list, unread: list.filter((n) => !n.read).length, read, load, on, toggle };
}

export default function Dashboard() {
  const store = useStore() as Any, hash = useHash();
  const [me, setMe] = useState<Any>(null), [ws, setWs] = useState<Any>(null), [err, setErr] = useState('');
  const [orgId, setOrgId] = useState<string>(() => localStorage.getItem('vol.org') ?? ''), [pid, setPid] = useState(() => localStorage.getItem('vol.project') ?? '');
  const [spec, setSpec] = useState<FormSpec | null>(null), [panel, setPanel] = useState<{ title: string; body: Any } | null>(null);
  const [menu, setMenu] = useState(false), [bell, setBell] = useState(false), [feedback, setFeedback] = useState(false), [tour, setTour] = useState(-1);
  const toast = store.notify as (m: string) => void, bellData = useNotifications(toast);

  const reload = useCallback(async () => {
    try {
      const m = await api.get<Any>('/v1/vol/me'); let w: Any = null;
      if (m.memberships.length) { const id = m.memberships.some((x: Any) => x.orgId === orgId) ? orgId : m.memberships[0].orgId; w = await api.get<Any>(`/v1/vol/workspace?orgId=${encodeURIComponent(id)}`); }
      setMe(m); setWs(w); setErr('');
    } catch (e: Any) { if (e?.status === 401) return void store.refreshSession(); setErr(errText(e)); }
  }, [orgId]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = hash.replace(/^#\/app\/?/, '').split('?')[0], staff = Boolean(ws);
  const go = (p: string) => { window.location.hash = `#/app/${p}`; setMenu(false); };
  useEffect(() => { void reload(); const t = setInterval(reload, 30_000); return () => clearInterval(t); }, [reload]);
  useEffect(() => { window.scrollTo({ top: 0 }); if (me) void reload(); }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  const busy = useRef(false); useEffect(() => { if (busy.current && !store.aiBusy) void reload(); busy.current = store.aiBusy; }, [store.aiBusy]); // eslint-disable-line react-hooks/exhaustive-deps
  // An approval decided in the review sheet or the chat changes projects and messages: reload when an action changes state.
  const decided = store.workspace.actions.map((a: Any) => a.id + a.status).join();
  useEffect(() => { if (me) { void reload(); void bellData.load(); } }, [decided]); // eslint-disable-line react-hooks/exhaustive-deps

  const project = useMemo(() => ws && (ws.projects.find((p: Any) => p.id === pid) ?? ws.projects.find(isOpen) ?? ws.projects.find((p: Any) => p.status === 'draft') ?? ws.projects[0] ?? null), [ws, pid]);
  const save: Vol['act'] = async (fn, done) => { const r = await fn(); await reload(); if (done) toast(typeof done === 'function' ? done(r) : done); return r ?? true; };
  const act: Vol['act'] = async (fn, done) => { try { return await save(fn, done); } catch (e) { toast(errText(e)); void reload(); } };
  const setProject = (id: string) => { setPid(id); localStorage.setItem('vol.project', id); };
  const review = async (id?: string | null) => {
    if (!id) return toast('This approval is not available any more.');
    try { store.open({ type: 'review', action: (await api.get<Any>(`/v1/actions/${id}`)).action }); } catch (e: Any) { toast(e?.status === 404 ? 'This approval belongs to the person who requested it.' : errText(e)); }
  };
  const role = ws?.role, manage = ['admin', 'coordinator'].includes(role);
  const vol: Vol = { ws, me, manage, field: manage || role === 'leader', admin: role === 'admin', project, setProject, page: go, reload, act, save, form: setSpec, show: (title, body) => setPanel({ title, body }), review, ask: store.ask, toast,
    newProject: () => setSpec(newProjectForm(ws.organization.id, (r) => { toast(r.missing.length ? `Draft created. Still missing: ${r.missing.join(', ')}.` : 'Draft created.'); setProject(r.project.id); void reload(); go('projects'); })) };

  const mineToo = staff && (me?.profiles.length > 0 || me?.registrations.length > 0);
  // Volunteers get their page and the agent; the agent's computer, mailbox and files are for organisation staff.
  const groups: [string, Item[]][] = staff ? [['Workspace', ORG], ['AI operations', AI], ['Agent workspace', me?.computer ? TOOLS : TOOLS.filter(([x]) => x !== 'computer')], ['You', mineToo ? [ME, SETTINGS] : [SETTINGS]]] : [['Volunteering', [ME, CHAT]], ['You', [SETTINGS]]];
  const items = groups.flatMap(([, l]) => l), current = items.find(([id]) => id === page) ?? (staff && page === 'me' ? ME : items[0]);
  const tourEnd = `helm.tour.done.${staff ? 'staff' : 'volunteer'}`;
  useEffect(() => { if (me && !localStorage.getItem(tourEnd)) { const t = setTimeout(() => setTour(0), 900); return () => clearTimeout(t); } }, [Boolean(me), tourEnd]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me) return <div className="v-app" style={{ display: 'grid', placeItems: 'center', gridTemplateColumns: '1fr' }}><div style={{ textAlign: 'center' }}>{err ? <><p role="alert">{err}</p><button className="v-primary" onClick={() => void reload()}>Try again</button></> : 'Loading your workspace…'}</div></div>;
  const counts: Record<string, number> = ws ? { projects: ws.summary.activeProjects, volunteers: ws.summary.volunteers, activity: ws.summary.approvals, verification: ws.summary.review } : {};
  const name = store.workspace.profile.name, id = current[0], Page = PAGES[id], tool = TOOLS.some(([x]) => x === id);
  const nav = (list: Item[]) => list.map(([x, icon, label]) => <button key={x} className={`v-navitem ${x === id ? 'active' : ''}`} aria-current={x === id ? 'page' : undefined} data-page={x} onClick={() => go(x)}><span className="v-navicon" aria-hidden="true">{icon}</span>{label}{counts[x] > 0 && <span className="v-navcount">{counts[x]}</span>}</button>);
  const mobile: Item[] = staff ? [['overview', '⌂', 'Home', ''], ['projects', '▣', 'Projects', ''], ['volunteers', '♙', 'People', ''], ['chat', '◉', 'Agent', '']] : [['me', '⌂', 'Home', ''], ['chat', '◉', 'Agent', ''], ['settings', '⚙', 'Settings', '']];
  return <VolContext.Provider value={vol}>
    <div className="v-app">
      <aside className={`v-sidebar ${menu ? 'v-open' : ''}`}>
        <div className="v-brand"><div className="v-brandmark">V</div><div className="v-brandname">Volunteer <span>Agent</span></div><button className="v-iconbutton v-menu" style={{ marginLeft: 'auto' }} aria-label="Close menu" onClick={() => setMenu(false)}>×</button></div>
        {ws && <div className="v-workspace-switch"><div className="v-ws-left"><div className="v-ws-icon" aria-hidden="true">♧</div><div style={{ minWidth: 0 }}><div className="v-eyebrow">Workspace</div>{ws.organizations.length > 1
          ? <select className="v-ws-title v-ws-select" aria-label="Workspace" value={ws.organization.id} onChange={(e) => { localStorage.setItem('vol.org', e.target.value); setOrgId(e.target.value); setPid(''); }}>{ws.organizations.map((o: Any) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
          : <div className="v-ws-title">{ws.organization.name}</div>}</div></div></div>}
        {groups.map(([label, list]) => <nav className="v-navgroup" key={label} aria-label={label}><div className="v-navlabel">{label}</div>{nav(list)}</nav>)}
        <div className="v-sidebar-bottom">
          <div className="v-compute"><div><strong>{store.agent.identity?.name || 'Volunteer Agent'}</strong><small>Human approval enabled</small></div><div className="v-toggle" aria-hidden="true" /></div>
          <div className="v-profile"><div className="v-avatar" aria-hidden="true">{initials(name)}</div><div style={{ minWidth: 0 }}><strong>{name}</strong><small>{ws ? `${ws.organization.name} · ${role}` : 'Volunteer'}</small></div><button className="v-subtle-link" style={{ marginLeft: 'auto' }} onClick={() => void store.signOut()}>Sign out</button></div>
        </div>
      </aside>
      <main className="v-main">
        <header className="v-topbar"><div className="v-crumb"><button className="v-iconbutton v-menu" aria-label="Open menu" onClick={() => setMenu(true)}>☰</button><span className="v-crumb-root">Volunteer Agent</span><span className="v-crumb-root">›</span><strong>{current[3]}</strong></div>
          <div className="v-top-actions"><span className="v-datepill">{fmt(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
            <div style={{ position: 'relative' }}><button className="v-iconbutton" aria-label={`Notifications${bellData.unread ? `, ${bellData.unread} unread` : ''}`} aria-expanded={bell} onClick={() => setBell(!bell)}>♧{bellData.unread > 0 && <span className="v-dot">{bellData.unread}</span>}</button>
              {bell && <div className="v-card v-popover" role="dialog" aria-label="Notifications"><div className="v-section-head"><h3>Notifications</h3>{bellData.unread > 0 && <button className="v-subtle-link" onClick={() => void bellData.read()}>Mark all read</button>}</div>
                {bellData.list.slice(0, 20).map((n) => <button key={n.id} className="v-note" onClick={() => { if (!n.read) void bellData.read(n.id); if (n.actionId) { setBell(false); void review(n.actionId); } }}><strong style={{ fontWeight: n.read ? 600 : 800 }}>{!n.read && '● '}{n.title}</strong><p>{n.body}</p><time>{fmtAt(n.createdAt)}</time></button>)}{!bellData.list.length && <div className="v-empty-note">No notifications.</div>}</div>}</div>
            <button className="v-iconbutton" aria-label="Help: start the guided tour" onClick={() => setTour(0)}>?</button>
            {manage && <button className="v-primary" aria-label="Create project" onClick={vol.newProject}><span aria-hidden="true">＋</span><span className="v-long"> Create project</span></button>}</div></header>
        <div className="v-content">
          {err && <p role="alert" style={{ color: 'var(--danger)', fontSize: 11 }}>{err}</p>}
          {tool ? <><div className="v-page"><Head kicker="Agent workspace" title={current[2]} sub={TOOL_SUB[id]} /></div><div className="v-tool"><Page /></div></> : <div className="v-page" key={id}>{id === 'settings' ? <Settings alerts={bellData} /> : <Page />}</div>}
        </div>
      </main>
      <nav className="v-mobilebar" aria-label="Main">{mobile.map(([x, icon, label]) => <button key={x} className={x === id ? 'active' : ''} onClick={() => go(x)}><span aria-hidden="true">{icon}</span>{label}</button>)}</nav>
      {spec && <Modal title={spec.title} onClose={() => setSpec(null)}><Form spec={spec} onCancel={() => setSpec(null)} onDone={() => setSpec((s) => (s === spec ? null : s))} /></Modal>}
      {panel && <Modal title={panel.title} onClose={() => setPanel(null)}>{panel.body}</Modal>}
      <Details />
      <button className={`fb-launch ${id === 'chat' ? 'fb-quiet' : ''}`} onClick={() => setFeedback(true)}>Feedback</button>
      <FeedbackDialog open={feedback} onClose={() => setFeedback(false)} page={id} />
      {tour >= 0 && <GuideTour staff={staff} step={tour} setStep={setTour} go={go} onFeedback={() => setFeedback(true)} />}
      <div className="v-toast" role="status" aria-live="polite" style={{ opacity: store.toast ? 1 : 0 }}>{store.toast}</div>
    </div>
  </VolContext.Provider>;
}
