// @ts-nocheck
// The signed-in shell: sidebar, header tools, pages, and the floating agent.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Bell, BookMarked, BookOpen, CalendarDays, ClipboardList, FileText, FolderOpen, Globe2, History, LayoutDashboard, Maximize2, Menu, MessageSquarePlus, PenLine, Plug, Search, Settings, Sparkles, Workflow, X } from 'lucide-react';
import { api } from '../api';
import ChatScreen from '../Chat';
import { Details } from '../Details';
import { AgentPage, ActivityPage, AppsPage, BrowserPage, SettingsPage, WorkflowsPage } from './System';
import { DashboardPage, UpdatesPage } from './Desk';
import { MatterPage, MattersPage } from './Matters';
import { HistoryPage } from './History';
import { LibraryPage, SourcePage } from './Library';
import { ResearchPage } from './Research';
import { EvidencePage } from './Evidence';
import { DraftingPage } from './Drafting';
import { CalendarPage } from './Calendar';
import { FeedbackDialog } from './Feedback';
import { LegalCtx, PageSheet, fmtWhen, useApp, useRoute, type PageRef } from './kit';
import { Mark } from './Site';
import './legal.css';

const NAV: [string, [string, string, any][]][] = [
  ['Workspace', [['dashboard', 'Dashboard', LayoutDashboard], ['agent', 'AI Agent', Sparkles], ['activity', 'Activity', Activity], ['workflows', 'Workflows', Workflow], ['browser', 'Browser & Computer', Globe2]]],
  ['Legal practice', [['matters', 'My Cases', FolderOpen], ['history', 'Case History', History], ['library', 'Legal Library', BookOpen], ['journals', 'Journals', BookMarked], ['research', 'Legal Research', Search], ['evidence', 'Documents & Evidence', ClipboardList], ['drafting', 'Drafting', PenLine], ['calendar', 'Court Calendar', CalendarDays], ['updates', 'Updates', FileText]]],
  ['Account', [['apps', 'Connected Apps', Plug], ['settings', 'Settings', Settings]]],
];
const PAGES: Record<string, any> = { dashboard: DashboardPage, activity: ActivityPage, workflows: WorkflowsPage, browser: BrowserPage, matters: MattersPage, matter: MatterPage, history: HistoryPage, library: LibraryPage, journals: () => <LibraryPage journals />, source: SourcePage, research: ResearchPage, evidence: EvidencePage, drafting: DraftingPage, calendar: CalendarPage, updates: UpdatesPage, apps: AppsPage };
const PARENT: Record<string, string> = { matter: 'matters', source: 'library' };
// Screens the agent can open by name (open_screen tool, chat buttons).
const SCREENS: Record<string, string> = { today: 'dashboard', activity: 'activity', tasks: 'activity', workflow: 'workflows', library: 'library', files: 'evidence', calendar: 'calendar', computer: 'browser', apps: 'apps', connections: 'apps', memory: 'settings' };

function useNotifications(notify: (m: string) => void) {
  const [list, setList] = useState<any[]>([]); const seen = useRef<Set<string> | null>(null);
  const [on, setOn] = useState(() => typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem('helm.desktopAlerts') === 'on');
  useEffect(() => {
    let stop = false; const load = async () => { try { const r = await api.get<any>('/v1/notifications'); if (stop) return; const next = r.notifications || [];
      if (seen.current && on) for (const n of next.filter((x: any) => !x.read && !seen.current!.has(x.id)).slice(0, 3)) new Notification(n.title, { body: n.body, tag: n.id });
      seen.current = new Set(next.map((x: any) => x.id)); setList(next); } catch { /* the next poll tries again */ } };
    void load(); const t = setInterval(load, 30_000); return () => { stop = true; clearInterval(t); };
  }, [on]);
  const read = async (id?: string) => { try { if (id) await api.patch(`/v1/notifications/${id}/read`, {}); else await api.post('/v1/notifications/read-all', {}); setList((l) => l.map((n) => !id || n.id === id ? { ...n, read: true } : n)); } catch (e: any) { notify(e.message); } };
  const toggle = async () => {
    if (typeof Notification === 'undefined') return notify('This browser does not support notifications.');
    if (on) { localStorage.setItem('helm.desktopAlerts', 'off'); setOn(false);
      try { const sub = await (await navigator.serviceWorker?.getRegistration('/sw.js'))?.pushManager.getSubscription(); if (sub) { await api.post('/v1/notifications/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); } } catch { /* already gone */ }
      return notify('Alerts are off.'); }
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission(); if (p !== 'granted') return notify('Alerts are blocked in your browser settings.');
    localStorage.setItem('helm.desktopAlerts', 'on'); setOn(true); let background = false; // background push needs VAPID keys on the server
    try { const { publicKey } = await api.get<any>('/v1/notifications/push/key'); if (publicKey && 'serviceWorker' in navigator && 'PushManager' in window) { const reg = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - publicKey.length % 4) % 4)), (c) => c.charCodeAt(0)); const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); await api.post('/v1/notifications/push/subscribe', sub.toJSON()); background = true; } } catch { /* in-page alerts still work */ }
    notify(background ? 'Alerts are on, also while HelmUI is closed.' : 'Alerts are on while HelmUI is open.');
  };
  return { list, unread: list.filter((n) => !n.read).length, read, on, toggle };
}

function Bells({ n, go }: { n: any; go: any }) {
  const [open, setOpen] = useState(false); const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const off = (e: any) => { if (e.key === 'Escape' || (e.type === 'mousedown' && !box.current?.contains(e.target))) setOpen(false); }; window.addEventListener('mousedown', off); window.addEventListener('keydown', off); return () => { window.removeEventListener('mousedown', off); window.removeEventListener('keydown', off); }; }, [open]);
  const pick = (x: any) => { void n.read(x.id); setOpen(false); const m = x.metadata || {}; if (m.page || m.matterId) go({ page: m.page || 'matter', matterId: m.matterId }); };
  return <div className="lg-bell" ref={box}><button type="button" className="lg-icon" aria-label={`Notifications${n.unread ? `, ${n.unread} unread` : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}><Bell size={18} />{n.unread > 0 && <em>{n.unread > 9 ? '9+' : n.unread}</em>}</button>
    {open && <div className="lg-pop"><div className="lg-card-head"><h3>Notifications</h3>{n.unread > 0 && <button type="button" className="lg-link" onClick={() => n.read()}>Mark all read</button>}</div>{n.list.slice(0, 15).map((x: any) => <button type="button" key={x.id} className={x.read ? '' : 'new'} onClick={() => pick(x)}><b>{x.title}</b><span>{x.body}</span><small>{fmtWhen(x.createdAt)}</small></button>)}{!n.list.length && <p className="lg-muted">Nothing yet.</p>}</div>}</div>;
}

/** Floating agent: the same chat as the AI Agent page, on every other page, aware of the matter on screen. */
function Dock({ matter, full }: { matter: any; full: () => void }) {
  const [open, setOpen] = useState(false); const { aiBusy } = useApp();
  const [size, setSize] = useState(() => { try { const v = JSON.parse(localStorage.getItem('helm.aiDock.size') || ''); return { w: Math.min(1400, Math.max(360, +v.w || 480)), h: Math.min(1100, Math.max(420, +v.h || 720)) }; } catch { return { w: 480, h: 720 }; } });
  useEffect(() => { try { localStorage.setItem('helm.aiDock.size', JSON.stringify(size)); } catch { /* private mode */ } }, [size]);
  const drag = (e: any) => { e.preventDefault(); const { clientX: x, clientY: y } = e; const from = size; const move = (m: PointerEvent) => setSize({ w: Math.min(window.innerWidth - 24, Math.max(360, from.w + x - m.clientX)), h: Math.min(window.innerHeight - 110, Math.max(420, from.h + y - m.clientY)) }); const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); }; window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); };
  return <>{open && <div className="lg-dock desktop-console-chat-inner" role="dialog" aria-label="AI agent" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }} style={{ width: `min(${size.w}px, calc(100vw - 24px))`, height: `min(${size.h}px, calc(100dvh - 110px))` }}>
    <div className="lg-dock-grip" title="Drag to resize" onPointerDown={drag} /><div className="lg-dock-tools"><button type="button" className="lg-icon" aria-label="Open the full agent page" onClick={() => { setOpen(false); full(); }}><Maximize2 size={15} /></button><button type="button" className="lg-icon" aria-label="Close the agent" onClick={() => setOpen(false)}><X size={17} /></button></div><ChatScreen matter={matter} /></div>}
    <button type="button" className={`lg-fab ${open ? 'open' : ''}`} aria-expanded={open} aria-label={open ? 'Close the agent' : 'Ask the AI agent'} onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <><Sparkles size={18} /> {aiBusy ? 'Working…' : 'Ask agent'}</>}</button></>;
}

export default function Workspace() {
  const store = useApp(); const [route, go] = useRoute(); const [menu, setMenu] = useState(false); const [ref, setRef] = useState<PageRef | null>(null); const [fb, setFb] = useState(false); const [matter, setMatter] = useState<any>(null);
  const page = route.page && (PAGES[route.page] || ['agent', 'settings'].includes(route.page)) ? route.page : 'dashboard'; const Page = PAGES[page];
  const { toast, notify } = store; const n = useNotifications(notify); const main = useRef<HTMLElement>(null); const openPage = useCallback((p: PageRef) => setRef(p), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => notify(''), 5000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { setMenu(false); document.title = `${NAV.flatMap(([, x]) => x).find(([k]) => k === (PARENT[page] || page))?.[1] || 'Dashboard'} · HelmUI`; }, [page]);
  useEffect(() => { const to = SCREENS[store.section]; if (to) { go({ page: to }); store.navigate('chat'); } }, [store.section]);
  useEffect(() => { let live = true; setMatter(null); if (route.matterId) api.get<any>(`/v1/legal/matters/${route.matterId}`).then((r) => { if (live) setMatter({ id: r.matter.id, title: r.matter.title }); }, () => {}); return () => { live = false; }; }, [route.matterId]);
  const name = store.workspace.profile.name || 'Your account';
  return <LegalCtx.Provider value={{ route, go, notify, openPage }}><div className="lg">
    <a className="lg-skip" href="#lg-main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to content</a>
    <div className="lg-mobile"><button type="button" className="lg-icon" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={20} /></button><b className="lg-brand">HelmUI</b><Bells n={n} go={go} /></div>
    {menu && <div className="lg-shade" onClick={() => setMenu(false)} />}
    <aside className={menu ? 'open' : ''}><button type="button" className="lg-brand" onClick={() => go({ page: 'dashboard' })}><Mark />HelmUI<small>Legal workspace</small></button>
      <nav aria-label="Workspace">{NAV.map(([g, items]) => <div key={g}><h2>{g}</h2>{items.map(([k, t, Icon]) => <button type="button" key={k} aria-current={(PARENT[page] || page) === k ? 'page' : undefined} onClick={() => { go({ page: k }); setMenu(false); }}><Icon size={16} aria-hidden="true" />{t}</button>)}</div>)}</nav>
      <button type="button" className="lg-profile" onClick={() => go({ page: 'settings' })}><span>{name.split(/\s+/).map((x: string) => x[0]).join('').slice(0, 2).toUpperCase()}</span><b>{name}<small>{store.workspace.profile.email}</small></b></button></aside>
    <main id="lg-main" ref={main} tabIndex={-1}><div className="lg-top"><Bells n={n} go={go} /><button type="button" className="lg-icon" aria-label="Send feedback" title="Send feedback" onClick={() => setFb(true)}><MessageSquarePlus size={18} /></button></div>
      {store.shellError && <div className="lg-notice bad" role="alert">{store.shellError}</div>}
      {page === 'agent' ? <AgentPage matter={matter} /> : page === 'settings' ? <SettingsPage alerts={n} /> : <Page key={page} />}</main>
    {page !== 'agent' && <Dock matter={matter} full={() => go({ page: 'agent', matterId: route.matterId })} />}
    {ref && <PageSheet at={ref} onClose={() => setRef(null)} />}<Details /><FeedbackDialog open={fb} onClose={() => setFb(false)} page={page} defaultKind="idea" />
    {toast && <div className="lg-toast" role="status">{toast}<button type="button" aria-label="Dismiss" onClick={() => notify('')}>×</button></div>}</div></LegalCtx.Provider>;
}
