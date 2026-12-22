// @ts-nocheck
import { Activity, ArrowUpRight, Bell, Blocks, Book, Brain, BriefcaseBusiness, Check, CheckSquare, FileText, Globe, House, LayoutDashboard, Lightbulb, Menu, MessageCircle, MessagesSquare, Monitor, Orbit, Palette, Plus, Search, Settings2, Sparkles, Store, Trophy, Users, Workflow, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useStore } from './store';
import { useDevice } from './device';
import { Btn, Card, IconBtn, Sheet } from './ui';
import ChatScreen from './Chat';
import { ActivityScreen, CalendarScreen, ComputerScreen, FilesScreen, MailScreen } from './Screens';
import { AgentStatus, AppsScreen, GoalsScreen, IdeasScreen, MemoryScreen, TasksScreen } from './AgentScreens';
import PlaybooksScreen from './PlaybooksScreen';
import { BIZ_AREAS, BIZ_TITLES, BIZ_WORKFLOWS, BusinessScreen, SearchSheet, isBizSection } from './BusinessScreens';
import { Details } from './Details';
import type { Section } from './types';
import { api } from './api';

const personalTabs: { id: Section; label: string; icon: typeof Lightbulb }[] = [
  { id: 'ideas', label: 'Ideas', icon: Lightbulb },
  { id: 'goals', label: 'Goals', icon: Trophy },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'library', label: 'Library', icon: Book },
  { id: 'memory', label: 'Identity', icon: Brain },
];

const personalSectionIds = new Set<Section>(['ideas', 'goals', 'tasks', 'library', 'memory']);

function OneSphereScreen({ tab, onTab }: { tab: Section; onTab: (s: Section) => void }) {
  const active = personalSectionIds.has(tab) ? tab : 'ideas';
  return <div className="re-shell">
    <div className="re-mode-row">
      <button className="re-mode active" aria-pressed>Personal</button>
      <button className="re-mode" aria-pressed={false} onClick={() => onTab('biz-overview')}>Professional · Small Business</button>
    </div>
    <nav className="re-tabs" aria-label="Personal sections">{personalTabs.map(t => { const Icon = t.icon; return <button key={t.id} className={`re-tab ${active === t.id ? 'active' : ''}`} onClick={() => onTab(t.id)} aria-current={active === t.id ? 'page' : undefined}><Icon size={14} />{t.label}</button>; })}</nav>
    {active === 'ideas' && <IdeasScreen />}
    {active === 'goals' && <GoalsScreen />}
    {active === 'tasks' && <TasksScreen />}
    {active === 'library' && <FilesScreen />}
    {active === 'memory' && <MemoryScreen />}
  </div>;
}

// Titles and subtitles are the original app's wording.
const pages: Partial<Record<Section, { title: string; subtitle: string; Screen: ComponentType }>> = {
  activity: { title: 'Activity', subtitle: 'Plans, progress, decisions and results.', Screen: ActivityScreen },
  workflow: { title: 'Playbooks', subtitle: 'Repeat good work. Reusable workflows with visible versions, runs and execution evidence.', Screen: PlaybooksScreen },
  onesphere: { title: 'OneSphere', subtitle: 'Personal and business work in one place.', Screen: () => null },
  ideas: { title: 'Ideas', subtitle: 'Useful next steps, grounded in your world.', Screen: IdeasScreen },
  goals: { title: 'Goals', subtitle: 'Longer-term goals and things to keep an eye on.', Screen: GoalsScreen },
  tasks: { title: 'Tasks', subtitle: 'Tasks, progress, and related work.', Screen: TasksScreen },
  library: { title: 'Library', subtitle: 'Documents, files and saved artifacts.', Screen: FilesScreen },
  memory: { title: 'Identity', subtitle: 'Identity, personality and what your agent remembers.', Screen: MemoryScreen },
  apps: { title: 'Apps', subtitle: 'Connections, capabilities and what your agent remembers.', Screen: AppsScreen },
  computer: { title: 'Computer', subtitle: 'Live desktop and session history.', Screen: ComputerScreen },
  mail: { title: 'Mail', subtitle: 'The conversations behind your work.', Screen: MailScreen },
  calendar: { title: 'Calendar', subtitle: 'Time for what matters.', Screen: CalendarScreen },
  files: { title: 'Files', subtitle: 'Documents, forms and filled copies.', Screen: FilesScreen },
};

// Signed-out visitors go to the public landing page; local dev signs in on its own when the API allows it.
function SignInScreen() {
  const { toast } = useStore(); // carries a failed Google sign-in; the store has already cleaned the URL
  useEffect(() => {
    let dead = false;
    (async () => {
      const dev = await api.post<any>('/v1/auth/dev-session', {}).catch(() => null);
      if (dead) return;
      if (dev?.ok) { window.location.reload(); return; }
      const next = window.location.pathname + window.location.search + window.location.hash;
      window.location.replace(`${import.meta.env.BASE_URL}small-business-login.html?${new URLSearchParams({ next, ...(toast ? { auth_error: toast } : {}) })}`);
    })();
    return () => { dead = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="biz-signin" role="status">Opening your workspace…</div>;
}

export default function AppShell() {
  const { section, navigate, sendMessage, aiBusy, computerTab, agent, workspace, open, detail, toast, notify, threads, threadId, setThreadId, newThread, renameThread, archiveThread, deleteThread, theme, setTheme, setComputerTab, computeMode, setComputeMode, authRequired, shellReady, desktopWarmed, warmDesktop } = useStore();
  const device = useDevice();
  const [menuOpen, setMenuOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [themeAnchor, setThemeAnchor] = useState<'sidebar' | 'topbar' | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [sideChatsOpen, setSideChatsOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const prevCounts = useRef<{ activity: number; ideas: number } | null>(null);

  const openTheme = (anchor: 'sidebar' | 'topbar') => {
    setThemeAnchor(current => (themeOpen && current === anchor ? (setThemeOpen(false), null) : (setThemeOpen(true), anchor)));
  };
  const closeTheme = () => { setThemeOpen(false); setThemeAnchor(null); };

  const themes = [
    { id: 'paper', name: 'White paper', accent: '#111113', bg: '#ffffff' },
    { id: 'sand', name: 'Sand', accent: '#0f7a6c', bg: '#f7f5f0' },
    { id: 'transparent', name: 'Transparent', accent: '#0f7a6c', bg: 'rgba(255,255,255,0.45)' },
    { id: 'midnight', name: 'Midnight', accent: '#c9a55c', bg: '#121418' },
    { id: 'ocean', name: 'Ocean', accent: '#1f6feb', bg: '#f3f7fa' },
    { id: 'rose', name: 'Rose', accent: '#b45c5c', bg: '#fbf6f5' },
    { id: 'graphite', name: 'Graphite', accent: '#3d3d46', bg: '#f4f4f5' },
  ];

  // Live alerts other than approvals (those are already counted from actions): failures, open high findings, AI limit.
  const [alertCount, setAlertCount] = useState(0);
  useEffect(() => {
    let on = true;
    const load = () => api.get<{ items: any[] }>('/v1/alerts').then(r => { if (on) setAlertCount((r.items || []).filter(x => x.kind !== 'approval').length); }).catch(() => {});
    void load(); const t = setInterval(load, 60_000);
    return () => { on = false; clearInterval(t); };
  }, []);
  const pending = agent.notifications.filter(n => !n.read).length + workspace.actions.filter(a => a.status === 'awaiting_review').length + alertCount;
  const activityCount = workspace.actions.filter(a => a.status === 'awaiting_review').length;
  const ideasCount = agent.ideas.filter(i => i.status === 'new').length;
  useEffect(() => {
    // The first loaded counts are the baseline, so signing in lands on the overview; the open assistant is never interrupted.
    if (!shellReady) return;
    const prev = prevCounts.current;
    if (!prev || !device.isDesktop || assistantOpen) { prevCounts.current = { activity: activityCount, ideas: ideasCount }; return; }
    const next = activityCount > prev.activity ? 'activity' : ideasCount > prev.ideas ? 'ideas' : null;
    prevCounts.current = { activity: activityCount, ideas: ideasCount };
    if (next) {
      navigate(next);
      requestAnimationFrame(() => contentRef.current?.scrollTo({ top: contentRef.current.scrollHeight, behavior: 'smooth' }));
    }
  }, [activityCount, ideasCount, device.isDesktop, navigate, shellReady, assistantOpen]);

  const handleNav = (id: Section) => {
    if (id === 'chat') {
      setThreadId('main');
      navigate('chat');
      if (device.isDesktop) requestAnimationFrame(() => contentRef.current?.scrollTo({ top: contentRef.current.scrollHeight, behavior: 'smooth' }));
      return;
    }
    if (id === 'onesphere') { navigate('ideas'); return; }
    navigate(id);
  };
  // Same thread, tools and approvals as the Chat screen, shown over the current page.
  const askAssistant = (text?: string) => {
    if (section !== 'chat') setAssistantOpen(true);
    if (text && aiBusy) { notify('Your assistant is still replying. Try again in a moment.'); return; }
    if (text) sendMessage(text);
  };
  const newAssistantChat = async () => { const id = await newThread({ select: false }); if (id) setThreadId(id); };
  const openTool = (tool: 'computer' | 'browser') => {
    if (tool === 'computer') { warmDesktop(); setComputeMode('desktop'); setComputerTab('Desktop'); } else { setComputeMode('browser'); setComputerTab('Browser'); }
    navigate('computer');
  };
  useEffect(() => {
    if (!assistantOpen) return;
    if (section === 'chat') { setAssistantOpen(false); return; }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !detail) setAssistantOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [assistantOpen, section, detail]);
  const activeThreads = useMemo(() => threads.filter(t => !t.main && !t.archived), [threads]);
  const browserConnected = workspace.browsers.some((b: any) => b.mode !== 'desktop' && b.status !== 'closed' && b.status !== 'error');
  const modeReady = computeMode === 'desktop' ? true : browserConnected;
  const archived = useMemo(() => threads.filter(t => !t.main && t.archived), [threads]);
  const bizActive = isBizSection(section);
  const onesphereActive = section === 'onesphere' || personalSectionIds.has(section);
  const page = onesphereActive ? pages.onesphere : pages[section];
  const isActive = (id: Section) => section === id
    || (id === 'apps' && ['mail', 'calendar', 'connections'].includes(section))
    || (id === 'onesphere' && (onesphereActive || section === 'files'))
    || (id === 'biz-areas' && bizActive && !['biz-overview', 'biz-workflows', 'biz-clients', 'biz-documents'].includes(section));
  const openThread = (id: string) => { setThreadId(id); navigate('chat'); setMenuOpen(false); };
  const threadName = threadId === 'main' ? 'Main chat' : threads.find(t => t.id === threadId)?.name || 'Side chat';

  const navItem = (id: Section, label: string, Icon: typeof Bell, count?: number) => <button key={id} className={`proto-navitem ${isActive(id) ? 'active' : ''}`} aria-current={isActive(id) ? 'page' : undefined} onClick={() => handleNav(id)}><Icon size={17} />{label}{count !== undefined && <span className="proto-navcount">{count}</span>}</button>;

  if (authRequired && shellReady) return <SignInScreen />;

  return <div className="app-shell">
    <aside className="sidebar proto-sidebar" aria-label="Main navigation">
      <div className="proto-brand"><div className="proto-brandmark">h.</div><div className="proto-brandname">helm<span>ui</span></div></div>
      <button className="proto-workspace-switch" onClick={() => navigate('biz-overview')}>
        <span className="proto-ws-left"><span className="proto-ws-icon"><Store size={16} /></span><span><span className="proto-ws-title">Small Business</span><small>Professional workspace</small></span></span>
      </button>

      <nav className="proto-navgroup" aria-label="Workspace">
        <div className="proto-navlabel">Workspace</div>
        {navItem('biz-overview', 'Overview', LayoutDashboard)}
        {navItem('chat', 'Chat', MessagesSquare)}
        {navItem('biz-areas', 'Business areas', BriefcaseBusiness)}
        {navItem('biz-workflows', 'AI workflows', Sparkles, BIZ_WORKFLOWS.length)}
        {navItem('activity', 'Activity', Activity, activityCount || undefined)}
        {navItem('biz-clients', 'Clients', Users)}
        {navItem('biz-documents', 'Documents', FileText)}
        {navItem('onesphere', 'OneSphere', Orbit, ideasCount || undefined)}
        <button className="proto-navitem" onClick={() => setSideChatsOpen(o => !o)} aria-expanded={sideChatsOpen}>
          <MessageCircle size={17} />Side chats{activeThreads.length > 0 && <span className="proto-navcount">{activeThreads.length}</span>}
        </button>
        {sideChatsOpen && <div className="proto-subnav">
          <button className="proto-navitem" onClick={() => { void newThread(); }}><Plus size={14} />New side chat</button>
          {activeThreads.slice(0,6).map(t => <button key={t.id} className={`proto-navitem ${section==='chat' && threadId===t.id ? 'active' : ''}`} onClick={() => openThread(t.id)}><span className="truncate">{t.name || 'Untitled'}</span></button>)}
        </div>}
      </nav>

      <nav className="proto-navgroup" aria-label="Work tools">
        <div className="proto-navlabel">Work tools</div>
        <button className={`proto-navitem ${section === 'computer' && computerTab !== 'Browser' ? 'active' : ''}`} onPointerEnter={warmDesktop} onClick={() => openTool('computer')}><Monitor size={17} />Computer</button>
        <button className={`proto-navitem ${section === 'computer' && computerTab === 'Browser' ? 'active' : ''}`} onClick={() => openTool('browser')}><Globe size={17} />Browser{browserConnected && <span className="proto-navcount">Live</span>}</button>
        {navItem('apps', 'Apps & connectors', Blocks)}
        {navItem('workflow', 'Playbooks', Workflow)}
      </nav>

      <div className="proto-sidebar-bottom">
        <div className="proto-compute">
          <strong>Your AI workspace</strong>
          <small>Your assistant works in the {computeMode === 'desktop' ? 'computer' : 'browser'}{modeReady ? '' : ' and opens one when needed'}.</small>
          <div className="proto-compute-switch" role="group" aria-label="Compute mode">
            <button type="button" aria-pressed={computeMode === 'desktop'} onPointerEnter={warmDesktop} onClick={() => { warmDesktop(); setComputeMode('desktop'); }}>Computer</button>
            <button type="button" aria-pressed={computeMode === 'browser'} onClick={() => setComputeMode('browser')}>Browser</button>
          </div>
          <button className="biz-link" onClick={() => navigate('apps')}>Manage connections <ArrowUpRight size={13} /></button>
        </div>
        <button className="proto-profile" onClick={() => navigate('memory')} aria-label="Open settings and identity">
          <div className="proto-avatar">{(workspace.profile.name || 'Workspace Owner').split(/\s+/).filter(Boolean).slice(0,2).map(p=>p[0]).join('').toUpperCase()}</div>
          <div className="proto-profile-copy"><strong>{workspace.profile.name || 'Workspace owner'}</strong><small>Settings & identity</small></div>
          <span style={{marginLeft:'auto',color:'#9ba19c'}}>•••</span>
        </button>
      </div>
    </aside>

    <main className="main">
      <div className="main-inner">
        <header className="topbar">
          {!device.isDesktop && <button className="proto-iconbutton" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu size={16} /></button>}
          <div className="topbar-crumb">
            <span>{bizActive ? 'OneSphere' : (section === 'chat' ? 'Helm' : 'Workspace')}</span>
            <span className="topbar-crumb-sep">›</span>
            <strong>{bizActive ? BIZ_TITLES[section] : (section === 'chat' ? threadName : page?.title)}</strong>
          </div>
          <div className="topbar-actions">
            <button className="proto-iconbutton" title="Search" aria-label="Search your workspace" onClick={() => setSearchOpen(true)}><Search size={16} /></button>
            <button className="proto-iconbutton" title="Notifications" aria-label={`Notifications, ${pending} unread or pending`} onClick={() => open({ type: 'notifications' })}><Bell size={16} />{pending > 0 && <span className="badge-dot" />}</button>
            <button className="proto-iconbutton" title="Appearance" aria-label="Appearance" aria-expanded={themeOpen && themeAnchor === 'topbar'} onClick={() => openTheme('topbar')}><Palette size={16} /></button>
            <button className="biz-btn topbar-wide" onClick={() => navigate('memory')}><Settings2 size={14} /> Settings</button>
            <button className="biz-btn" aria-label="New task" onClick={() => open({ type: 'delegate' })}><Plus size={14} /><span className="topbar-label">New task</span></button>
            {section !== 'chat' && <button className="biz-btn primary topbar-wide" onClick={() => askAssistant()}><Sparkles size={14} /> Ask your assistant</button>}
          </div>
          {themeOpen && themeAnchor === 'topbar' && <div className="theme-popover" role="dialog" aria-label="Appearance">
            <div className="theme-popover-head"><div className="row" style={{gap:8}}><Palette size={16}/><span className="strong">Appearance</span></div><IconBtn icon={X} label="Close appearance" onClick={closeTheme} /></div>
            <div className="small muted" style={{marginBottom:12}}>Choose a premium color setting.</div>
            <div className="theme-grid">
              {themes.map(t => <button key={t.id} className={`theme-option ${theme===t.id ? 'active' : ''}`} onClick={() => { setTheme(t.id); notify(`${t.name} theme applied.`); }}>
                <span className="theme-swatch" style={{background:`linear-gradient(135deg, ${t.bg}, ${t.accent})`}}><span className="theme-dot" style={{background:t.accent}}/></span>
                <span className="theme-name">{t.name}</span>
                {theme===t.id && <Check size={14} />}
              </button>)}
            </div>
          </div>}
        </header>

        <div className="content" data-device={device.kind} ref={contentRef}>
          {section === 'chat' && <ChatScreen />}
          {bizActive && <div className="page-scroll" key={section}><AgentStatus /><BusinessScreen tab={section} onTab={navigate} onAsk={askAssistant} onTool={openTool} /></div>}
          {page && <div className="page-scroll" key={onesphereActive ? 'onesphere' : section}>
            {section !== 'workflow' && <div className="page-head"><h1 className="page-title">{page.title}</h1><p className="page-subtitle">{page.subtitle}</p></div>}
            <AgentStatus />
            {onesphereActive ? <OneSphereScreen tab={section} onTab={navigate} /> : (page.Screen ? <page.Screen /> : null)}
          </div>}
        </div>
      </div>

      <nav className="proto-mobilebar" aria-label="Main navigation">
        <button className={section === 'biz-overview' ? 'active' : ''} onClick={() => navigate('biz-overview')}><House size={18} />Home</button>
        <button className={bizActive && section !== 'biz-overview' ? 'active' : ''} onClick={() => navigate('biz-areas')}><BriefcaseBusiness size={18} />Work</button>
        <button className="ai-tab" onClick={() => askAssistant()}><Sparkles size={18} />Ask AI</button>
        <button className={section === 'activity' ? 'active' : ''} onClick={() => navigate('activity')}><Activity size={18} />Activity{activityCount > 0 && <span className="badge-dot" />}</button>
        <button onClick={() => setMenuOpen(true)}><Menu size={18} />Menu</button>
      </nav>
    </main>

    {toast && <div className="toast" role="status"><div className="toast-inner"><Check size={16} /><div className="grow">{toast}</div><button onClick={() => notify('')} aria-label="Dismiss notification"><X size={16} /></button></div></div>}

    {menuOpen && <Sheet title={agent.identity.name} subtitle={workspace.mode === 'sample' ? 'Your workspace' : workspace.profile.name} onClose={() => setMenuOpen(false)}>
      <div className="stack">
        <Card className="tint"><div className="strong" style={{ marginBottom: 4 }}>Main chat</div><div className="muted" style={{ marginBottom: 12 }}>Your ongoing conversation</div><Btn small primary onClick={() => openThread('main')}>Open main chat</Btn></Card>
        {([['Business areas', BIZ_AREAS.map(a => [a.id, a.title])],
          ['Work', [['biz-workflows', 'AI workflows'], ['workflow', 'Playbooks'], ['apps', 'Apps & connectors'], ['mail', 'Mail'], ['calendar', 'Calendar']]],
          ['OneSphere', personalTabs.map(t => [t.id, t.label])]] as [string, [Section, string][]][]).map(([title, items]) => <div key={title} className="stack tight">
          <div className="h3">{title}</div>
          <div className="row wrap" style={{gap:8}}>
            {title === 'Work' && <><Btn small onClick={() => { openTool('computer'); setMenuOpen(false); }}>Computer</Btn><Btn small onClick={() => { openTool('browser'); setMenuOpen(false); }}>Browser</Btn></>}
            {items.map(([id, label]) => <Btn key={id} small onClick={() => { navigate(id); setMenuOpen(false); }}>{label}</Btn>)}
          </div>
        </div>)}
        <Btn soft icon={Plus} onClick={() => { void newThread(); setMenuOpen(false); }}>New side chat</Btn>
        <div className="h3">Side chats</div>
        {activeThreads.map(t => <Card key={t.id} style={{ padding: 14 }}><div className="stack tight">
          <button style={{ border: 0, background: 'none', textAlign: 'left', fontWeight: threadId === t.id ? 700 : 500, padding: 0 }} onClick={() => openThread(t.id)}>{t.name || 'Untitled conversation'}</button>
          {renaming === t.id
            ? <div className="row"><input className="input" value={renameValue} onChange={e => setRenameValue(e.target.value)} /><Btn small primary onClick={() => { renameThread(t.id, renameValue || t.name); setRenaming(null); }}>Save</Btn></div>
            : <div className="row" style={{gap:6,flexWrap:'wrap'}}><Btn small onClick={() => { setRenaming(t.id); setRenameValue(t.name); }}>Rename</Btn><Btn small onClick={() => archiveThread(t.id, true)}>Archive</Btn><Btn small danger onClick={() => { if (confirm('Remove this conversation permanently?')) void deleteThread(t.id); }}>Remove</Btn></div>}
        </div></Card>)}
        {!activeThreads.length && <div className="muted">Keep a separate topic here. Your main chat is always available.</div>}
        {!!archived.length && <><div className="h3">Archived</div>{archived.slice(0, 30).map(t => <Card key={t.id} style={{ padding: 14 }}><div className="between" style={{gap:8}}><div className="truncate" style={{minWidth:0}}>{t.name || 'Untitled conversation'}</div><div className="row" style={{gap:6,flexWrap:'nowrap'}}><Btn small onClick={() => archiveThread(t.id, false)}>Restore</Btn><Btn small danger onClick={() => { if (confirm('Delete this chat permanently?')) void deleteThread(t.id); }}>Delete</Btn></div></div></Card>)}{archived.length > 30 && <div className="small muted">Showing 30 of {archived.length} archived chats.</div>}</>}
        <div className="divider" />
        <Btn small onClick={() => notify('Workspace refreshed.')}>Refresh workspace</Btn>
      </div>
    </Sheet>}

    {assistantOpen && section !== 'chat' && <div className="biz-chat-overlay" onClick={e => { if (e.target === e.currentTarget) setAssistantOpen(false); }}>
      <section className="biz-chat-panel" role="dialog" aria-modal="true" aria-label="AI assistant chat"><ChatScreen panel onClose={() => setAssistantOpen(false)} onNew={() => void newAssistantChat()} /></section>
    </div>}
    {searchOpen && <SearchSheet onClose={() => setSearchOpen(false)} onThread={openThread} />}

    {detail && <Details />}
  </div>;
}


