// @ts-nocheck
import { Bell, Book, BookHeart, Brain, BriefcaseBusiness, Building2, CalendarCheck2, ChartColumnIncreasing, Check, CheckSquare, ClipboardList, FileStack, Grid2x2Plus, Handshake, Laptop, LayoutDashboard, Lightbulb, Megaphone, Menu, MessagesSquare, Monitor, Orbit, Palette, Plus, Trophy, Users, Workflow, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useStore } from './store';
import { api } from './api';
import { useDevice } from './device';
import { Btn, Card, IconBtn, Mascot, Sheet } from './ui';
import ChatScreen from './Chat';
import { ActivityScreen, CalendarScreen, ComputerScreen, FilesScreen, MailScreen } from './Screens';
import { AgentStatus, AppsScreen, GoalsScreen, IdeasScreen, MemoryScreen, TasksScreen } from './AgentScreens';
import PlaybooksScreen from './PlaybooksScreen';
import { Details } from './Details';
import type { Section } from './types';

const nav: { id: Section; label: string; icon: typeof MessagesSquare }[] = [
  { id: 'chat', label: 'Chat', icon: MessagesSquare },
  { id: 'activity', label: 'Activity', icon: LayoutDashboard },
  { id: 'workflow', label: 'Workflow', icon: Workflow },
  { id: 'onesphere', label: 'OneSphere', icon: Orbit },
  { id: 'apps', label: 'Apps / Connectors', icon: Grid2x2Plus },
  { id: 'computer', label: 'Computer', icon: Laptop },
];

function WorkflowScreen() {
  return <PlaybooksScreen />;
}

const personalTabs: { id: Section; label: string; icon: typeof Lightbulb }[] = [
  { id: 'ideas', label: 'Ideas', icon: Lightbulb },
  { id: 'goals', label: 'Goals', icon: Trophy },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'library', label: 'Library', icon: Book },
  { id: 'memory', label: 'Identity', icon: Brain },
];

const professionalTabs: { id: Section; label: string; icon: typeof Lightbulb }[] = [
  { id: 're-overview', label: 'Overview', icon: LayoutDashboard },
  { id: 're-leads', label: 'Leads & Clients', icon: Users },
  { id: 're-properties', label: 'Properties', icon: Building2 },
  { id: 're-deals', label: 'Deals & Sales', icon: Handshake },
  { id: 're-marketing', label: 'Marketing', icon: Megaphone },
  { id: 're-workflows', label: 'Workflows', icon: Workflow },
  { id: 're-calendar', label: 'Calendar & Visits', icon: CalendarCheck2 },
  { id: 're-team', label: 'Team & Partners', icon: BriefcaseBusiness },
  { id: 're-documents', label: 'Documents', icon: FileStack },
  { id: 're-reports', label: 'Reports & Finance', icon: ChartColumnIncreasing },
  { id: 'memory', label: 'Identity', icon: Brain },
];

const personalSectionIds = new Set<Section>(['ideas', 'goals', 'tasks', 'library', 'memory']);
const professionalSectionIds = new Set<Section>(['re-overview', 're-leads', 're-properties', 're-deals', 're-marketing', 're-workflows', 're-calendar', 're-team', 're-documents', 're-reports']);
const onesphereSectionIds = new Set<Section>(['onesphere', ...personalSectionIds, ...professionalSectionIds]);

function SectionPanel({ title, body, items }: { title: string; body: string; items: string[] }) {
  return <Card style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
    <div className="row" style={{ justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <div>
        <div style={{ fontWeight: 700, fontSize: 16 }}>{title}</div>
        <div className="muted" style={{ marginTop: 6 }}>{body}</div>
      </div>
      <div className="small" style={{ padding: '6px 10px', borderRadius: 999, background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 700, whiteSpace: 'nowrap' }}>In progress — building this workspace.</div>
    </div>
    <div style={{ display: 'grid', gap: 8 }}>
      {items.map(item => <div key={item} className="row" style={{ gap: 10, alignItems: 'flex-start' }}><span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--accent)', marginTop: 8, flex: '0 0 auto' }} /><div>{item}</div></div>)}
    </div>
  </Card>;
}

function ReOverviewScreen() {
  return <SectionPanel title="Overview" body="Business overview and priorities for your real estate workspace." items={[
    'New leads and active prospects',
    'Available properties',
    'Upcoming property visits',
    'Pending follow-ups',
    'Active deals',
    'AI-generated business insights',
    'Tasks requiring your attention',
  ]} />;
}
function ReLeadsScreen() {
  return <SectionPanel title="Leads & Clients" body="Manage buyers, sellers and prospects in one place." items={[
    'Capture leads from connected sources',
    'Understand buyer budgets and preferences',
    'Match buyers with properties',
    'Track communication history',
    'Prepare personalized follow-ups',
    'Identify leads that need attention',
  ]} />;
}
function RePropertiesScreen() {
  return <SectionPanel title="Properties" body="Track listings and inventory with the context your team needs." items={[
    'Property inventory and listings',
    'Location, pricing, size and amenities',
    'Owner and agent information',
    'Property photographs and documents',
    'Availability and listing status',
    'Buyer-property matching',
  ]} />;
}
function ReDealsScreen() {
  return <SectionPanel title="Deals & Sales" body="Track opportunities from negotiation to close." items={[
    'Deal pipeline',
    'Buyer and seller negotiations',
    'Offer preparation',
    'Deal status tracking',
    'Commission calculations',
    'Transaction follow-ups',
  ]} />;
}
function ReMarketingScreen() {
  return <SectionPanel title="Marketing" body="Create and manage property marketing with approval before publishing." items={[
    'Property listing descriptions',
    'Social media content',
    'Marketing campaigns',
    'Email and WhatsApp message drafts',
    'Lead-generation campaigns',
    'Campaign performance',
  ]} />;
}
function ReWorkflowsScreen() {
  return <SectionPanel title="Workflows" body="Reusable AI workflows that execute real work with approvals and control." items={[
    'New lead handling — capture, qualify and organize leads',
    'Buyer-property matching — find suitable properties',
    'Property listing — prepare content and publish after approval',
    'Follow-up automation — prepare and schedule follow-ups',
    'Property visit — coordinate availability and appointments',
    'Market research — collect and summarize market information',
    'Deal documentation — prepare document checklists and drafts',
    'Weekly business report — compile activity and sales performance',
  ]} />;
}
function ReCalendarScreen() {
  return <SectionPanel title="Calendar & Visits" body="Coordinate meetings and property visits." items={[
    'Property viewing appointments',
    'Client meetings',
    'Follow-up reminders',
    'Agent availability',
    'Appointment confirmations',
  ]} />;
}
function ReTeamScreen() {
  return <SectionPanel title="Team & Partners" body="Manage people, responsibilities and collaboration." items={[
    'Agents and employees',
    'Property owners',
    'Developers and brokers',
    'Assigned responsibilities',
    'Collaboration and approvals',
    'Role-based access',
  ]} />;
}
function ReDocumentsScreen() {
  return <SectionPanel title="Documents" body="Keep property and transaction documents organized and reviewable." items={[
    'Property documents',
    'Agreements and contracts',
    'Client documents',
    'Marketing assets',
    'Document extraction and summaries',
    'Expiry and missing-document alerts',
  ]} />;
}
function ReReportsScreen() {
  return <SectionPanel title="Reports & Finance" body="Understand performance across sales, marketing and operations." items={[
    'Lead conversion',
    'Sales pipeline',
    'Revenue and commission',
    'Marketing expenditure',
    'Agent performance',
    'Business expenses',
  ]} />;
}

function OneSphereScreen({ tab, onTab }: { tab: Section; onTab: (s: Section) => void }) {
  const mode: 'personal' | 'professional' = professionalSectionIds.has(tab) ? 'professional' : 'personal';
  const active = (onesphereSectionIds.has(tab) && tab !== 'onesphere') ? tab : 'ideas';
  const tabs = mode === 'professional' ? professionalTabs : personalTabs;
  return <div className="stack" style={{ gap: 16 }}>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      {([{ id: 'personal', label: 'Personal' }, { id: 'professional', label: 'Professional · Real Estate' }] as const).map(m => {
        const selected = mode === m.id;
        return <button key={m.id} onClick={() => onTab(m.id === 'personal' ? 'ideas' : 're-overview')} aria-pressed={selected} style={{ padding: '8px 14px', borderRadius: 999, border: `1px solid ${selected ? 'var(--accent)' : 'var(--line)'}`, background: selected ? 'var(--accent-soft)' : 'transparent', color: selected ? 'var(--accent)' : 'var(--muted)', cursor: 'pointer', fontWeight: 700 }}>
          {m.label}
        </button>;
      })}
    </div>
    {mode === 'professional' && <Card style={{ padding: 14, background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
      <div style={{ fontWeight: 700 }}>Real Estate AI Operations Workspace</div>
      <div className="small" style={{ marginTop: 4 }}>Manage leads, properties, deals and daily operations. AI executes work across connected apps with your approvals.</div>
    </Card>}
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      {tabs.map(t => {
        const Icon = t.icon;
        const selected = active === t.id;
        return <button key={t.id} className={`chip ${selected ? 'active' : ''}`} onClick={() => onTab(t.id)} aria-pressed={selected} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 999, border: `1px solid ${selected ? 'var(--accent)' : 'var(--line)'}`, background: selected ? 'var(--accent-soft)' : 'var(--surface)', color: selected ? 'var(--accent)' : 'var(--text)', cursor: 'pointer', fontWeight: 600 }}>
          <Icon size={15} />{t.label}
        </button>;
      })}
    </div>
    {active === 'ideas' && <IdeasScreen />}
    {active === 'goals' && <GoalsScreen />}
    {active === 'tasks' && <TasksScreen />}
    {active === 'library' && <FilesScreen />}
    {active === 'memory' && <MemoryScreen />}
    {active === 're-overview' && <ReOverviewScreen />}
    {active === 're-leads' && <ReLeadsScreen />}
    {active === 're-properties' && <RePropertiesScreen />}
    {active === 're-deals' && <ReDealsScreen />}
    {active === 're-marketing' && <ReMarketingScreen />}
    {active === 're-workflows' && <ReWorkflowsScreen />}
    {active === 're-calendar' && <ReCalendarScreen />}
    {active === 're-team' && <ReTeamScreen />}
    {active === 're-documents' && <ReDocumentsScreen />}
    {active === 're-reports' && <ReReportsScreen />}
  </div>;
}

// Titles and subtitles are the original app's wording.
const pages: Partial<Record<Section, { title: string; subtitle: string; Screen: ComponentType }>> = {
  activity: { title: 'Activity', subtitle: 'Plans, progress, decisions and results.', Screen: ActivityScreen },
  workflow: { title: 'Workflow', subtitle: 'Workflow features coming later.', Screen: WorkflowScreen },
  onesphere: { title: 'OneSphere', subtitle: 'Personal and real estate work in one place.', Screen: () => null },
  ideas: { title: 'Ideas', subtitle: 'Useful next steps, grounded in your world.', Screen: IdeasScreen },
  goals: { title: 'Goals', subtitle: 'Longer-term goals and things to keep an eye on.', Screen: GoalsScreen },
  tasks: { title: 'Tasks', subtitle: 'Tasks, progress, and related work.', Screen: TasksScreen },
  library: { title: 'Library', subtitle: 'Documents, files and saved artifacts.', Screen: FilesScreen },
  memory: { title: 'Identity', subtitle: 'Identity, personality and what your agent remembers.', Screen: MemoryScreen },
  're-overview': { title: 'Overview', subtitle: 'Business overview and priorities.', Screen: ReOverviewScreen },
  're-leads': { title: 'Leads & Clients', subtitle: 'Buyers, sellers and prospects.', Screen: ReLeadsScreen },
  're-properties': { title: 'Properties', subtitle: 'Listings and inventory.', Screen: RePropertiesScreen },
  're-deals': { title: 'Deals & Sales', subtitle: 'Opportunities and transactions.', Screen: ReDealsScreen },
  're-marketing': { title: 'Marketing', subtitle: 'Campaigns and lead generation.', Screen: ReMarketingScreen },
  're-workflows': { title: 'Workflows', subtitle: 'Automated business processes with approvals.', Screen: ReWorkflowsScreen },
  're-calendar': { title: 'Calendar & Visits', subtitle: 'Meetings and property visits.', Screen: ReCalendarScreen },
  're-team': { title: 'Team & Partners', subtitle: 'Agents, owners and collaborators.', Screen: ReTeamScreen },
  're-documents': { title: 'Documents', subtitle: 'Contracts and property files.', Screen: ReDocumentsScreen },
  're-reports': { title: 'Reports & Finance', subtitle: 'Revenue, pipeline and performance.', Screen: ReReportsScreen },
  apps: { title: 'Apps', subtitle: 'Connections, capabilities and what your agent remembers.', Screen: AppsScreen },
  computer: { title: 'Computer', subtitle: 'Live desktop and session history.', Screen: ComputerScreen },
  mail: { title: 'Mail', subtitle: 'The conversations behind your work.', Screen: MailScreen },
  calendar: { title: 'Calendar', subtitle: 'Time for what matters.', Screen: CalendarScreen },
  files: { title: 'Files', subtitle: 'Documents, forms and filled copies.', Screen: FilesScreen },
};

function SignInScreen() {
  const { toast } = useStore() as any;
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  useEffect(() => {
    let dead = false;
    (async () => {
      const dev = await api.post<any>('/v1/auth/dev-session', {}).catch(() => null);
      if (!dead && dev?.ok) window.location.replace(window.location.pathname + window.location.search + window.location.hash);
    })();
    return () => { dead = true; };
  }, []);
  return (
    <div style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:24,position:'relative',overflow:'hidden',background:'#efe7db'}}>
      <img src="/login-bg.jpg" alt="" aria-hidden style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'cover',filter:'saturate(0.85) contrast(0.96) brightness(0.92)'}} />
      <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg, rgba(24,20,16,.18), rgba(24,20,16,.38))'}} />
      <div style={{position:'relative',width:'min(460px, 100%)',padding:'28px 28px 24px',borderRadius:28,background:'rgba(255,250,242,.88)',backdropFilter:'blur(18px)',boxShadow:'0 24px 80px rgba(20,16,12,.22)',border:'1px solid rgba(255,255,255,.45)'}}>
        <div style={{display:'flex',alignItems:'center',gap:14,marginBottom:18}}>
          <Mascot size={56} variant="bunny" />
          <div>
            <div style={{fontSize:28,lineHeight:'32px',fontWeight:700,color:'#2b241d',letterSpacing:'-0.02em'}}>Helm</div>
            <div style={{fontSize:14,color:'#6b6258',marginTop:4}}>Your calm workspace for work that matters.</div>
          </div>
        </div>
        <div style={{fontSize:14,lineHeight:'22px',color:'#5f564d',marginBottom:22}}>Sign in to access your chats, tasks, mail, calendar, files, and connected tools.</div>
        {toast && <div style={{marginBottom:14,padding:'10px 12px',borderRadius:12,background:'rgba(180,35,24,.08)',color:'#8a2d24',fontSize:13,lineHeight:'18px',border:'1px solid rgba(180,35,24,.12)'}}>{toast}</div>}
        <button onClick={() => { window.location.href = '/v1/auth/google/start?next=' + next; }} style={{width:'100%',display:'flex',alignItems:'center',justifyContent:'center',gap:12,padding:'14px 18px',borderRadius:16,border:'1px solid #d8d1c7',background:'#fffdf9',color:'#2b241d',fontSize:15,fontWeight:600,cursor:'pointer',boxShadow:'0 2px 8px rgba(20,16,12,.06)'}}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62Z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.71H.96v2.33A9 9 0 0 0 9 18Z"/><path fill="#FBBC05" d="M3.97 10.71A5.41 5.41 0 0 1 3.69 9c0-.59.1-1.16.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3.01-2.33Z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3.01 2.33c.71-2.13 2.69-3.71 5.03-3.71Z"/></svg>
          Continue with Google
        </button>
        <div style={{marginTop:16,fontSize:12,lineHeight:'18px',color:'#7a7268',textAlign:'center'}}>Local dev auto-login: set ALLOW_DEV_SESSION=true (non-prod) and restart API.</div>
      </div>
    </div>
  );
}

export default function AppShell() {
  const { section, navigate, agent, workspace, open, detail, toast, notify, threads, threadId, setThreadId, newThread, renameThread, archiveThread, deleteThread, theme, setTheme, setComputerTab, computeMode, setComputeMode, authRequired, shellReady, desktopWarmed, warmDesktop } = useStore();
  const device = useDevice();
  const [menuOpen, setMenuOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [themeAnchor, setThemeAnchor] = useState<'sidebar' | 'topbar' | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [sideChatsOpen, setSideChatsOpen] = useState(true);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const prevCounts = useRef<{ activity: number; ideas: number }>({ activity: 0, ideas: 0 });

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
  const counts: Partial<Record<Section, number>> = {
    activity: activityCount,
    ideas: ideasCount,
    onesphere: ideasCount,
  };

  useEffect(() => {
    if (!device.isDesktop) { prevCounts.current = { activity: activityCount, ideas: ideasCount }; return; }
    const prev = prevCounts.current;
    const next = activityCount > prev.activity ? 'activity' : ideasCount > prev.ideas ? 'ideas' : null;
    prevCounts.current = { activity: activityCount, ideas: ideasCount };
    if (next) {
      navigate(next);
      requestAnimationFrame(() => contentRef.current?.scrollTo({ top: contentRef.current.scrollHeight, behavior: 'smooth' }));
    }
  }, [activityCount, ideasCount, device.isDesktop, navigate]);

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
  const activeTask = agent.tasks.find(t => t.status === 'waiting_approval' || t.status === 'waiting_input') || agent.tasks.find(t => t.status === 'running');
  const status = activeTask ? (activeTask.status === 'waiting_approval' ? `Ready to review - ${activeTask.title}` : activeTask.status === 'waiting_input' ? `Needs your input - ${activeTask.title}` : activeTask.title) : 'Here when you need me';
  const activeThreads = useMemo(() => threads.filter(t => !t.main && !t.archived), [threads]);
  const desktopConnected = workspace.browsers.some((b: any) => b.mode === 'desktop' && b.status !== 'closed' && b.status !== 'error');
  const browserConnected = workspace.browsers.some((b: any) => b.mode !== 'desktop' && b.status !== 'closed' && b.status !== 'error');
  const modeReady = computeMode === 'desktop' ? true : browserConnected;
  const modeLabel = computeMode === 'desktop' ? 'Computer ready' : 'Browser ready';
  const archived = useMemo(() => threads.filter(t => !t.main && t.archived), [threads]);
  const onesphereActive = onesphereSectionIds.has(section);
  const page = onesphereActive ? pages.onesphere : pages[section];
  const isActive = (id: Section) => section === id
    || (id === 'apps' && ['mail', 'calendar', 'connections'].includes(section))
    || (id === 'library' && section === 'files')
    || (id === 'onesphere' && onesphereActive);
  const openThread = (id: string) => { setThreadId(id); navigate('chat'); setMenuOpen(false); };
  const threadName = threadId === 'main' ? 'Main chat' : threads.find(t => t.id === threadId)?.name || 'Side chat';

  const bell = <IconBtn icon={Bell} label={`Notifications, ${pending} unread or pending`} onClick={() => open({ type: 'notifications' })}>{pending > 0 && <span className="badge-dot" />}</IconBtn>;
  const computeControls = <div className="compute-controls" style={{display:'flex',flexDirection:'column',gap:8,alignItems:'center',justifyContent:'center',width:'100%'}}>
    <button className="computer-pill" style={{justifyContent:'center',minHeight:34,padding:'6px 14px'}} onPointerDown={warmDesktop} onMouseEnter={warmDesktop} onFocus={warmDesktop} onClick={() => { warmDesktop(); setComputerTab('Desktop'); navigate('computer'); open({ type:'computer' }); }}><span className="row" style={{gap:8}}><Monitor size={14} />{modeLabel}</span><span className={`dot ${modeReady ? '' : 'off'}`} /></button>
    <div className="compute-switch" role="group" aria-label="Compute mode" style={{display:'inline-flex',gap:4,padding:3,borderRadius:999,background:'var(--surface-2)',border:'1px solid var(--line)'}}>
      <button type="button" className={`compute-switch-btn ${computeMode === 'desktop' ? 'active' : ''}`} style={{minHeight:28,padding:'4px 12px',border:0,borderRadius:999,background: computeMode === 'desktop' ? 'var(--surface)' : 'transparent',color: computeMode === 'desktop' ? 'var(--text)' : 'var(--muted)',fontSize:11,fontWeight:700,cursor:'pointer',boxShadow: computeMode === 'desktop' ? 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,.08))' : 'none'}} onPointerDown={warmDesktop} onMouseEnter={warmDesktop} onFocus={warmDesktop} onClick={() => { warmDesktop(); setComputeMode('desktop'); }}>Computer</button>
      <button type="button" className={`compute-switch-btn ${computeMode === 'browser' ? 'active' : ''}`} style={{minHeight:28,padding:'4px 12px',border:0,borderRadius:999,background: computeMode === 'browser' ? 'var(--surface)' : 'transparent',color: computeMode === 'browser' ? 'var(--text)' : 'var(--muted)',fontSize:11,fontWeight:700,cursor:'pointer',boxShadow: computeMode === 'browser' ? 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,.08))' : 'none'}} onClick={() => setComputeMode('browser')}>Browser</button>
    </div>
  </div>;

  if (authRequired && shellReady) return <SignInScreen />;

  return <div className="app-shell">
    {/* Sidebar on wide screens: the same destinations and side chats as the original menu */}
    <aside className="sidebar" aria-label="Main navigation">
      <button className="side-brand" onClick={() => navigate('memory')} aria-label={`Open ${agent.identity.name} identity`}>
        <Mascot size={46} variant={agent.identity.avatar || 'bunny'} busy={!!activeTask} />
        <div className="grow"><div className="agent-name">{agent.identity.name}</div><div className="agent-status">{status}</div></div>
      </button>
      <div className="row" style={{gap:6,padding:'0 8px 10px',flexDirection:'column',alignItems:'stretch'}}>
        {computeControls}
      </div>
      <button className="side-link" onClick={() => openTheme('sidebar')} aria-expanded={themeOpen && themeAnchor === 'sidebar'} style={{margin:'0 0 8px'}}><Palette size={19} strokeWidth={2} /><span>Appearance</span><span className="small" style={{marginLeft:'auto', textTransform:'capitalize'}}>{theme === 'paper' ? 'White' : theme}</span></button>
      {themeOpen && themeAnchor === 'sidebar' && <div className="theme-popover side" role="dialog" aria-label="Appearance">
        <div className="theme-popover-head"><span className="strong">Appearance</span><IconBtn icon={X} label="Close appearance" onClick={closeTheme} /></div>
        <div className="theme-grid">
          {themes.map(t => <button key={t.id} className={`theme-option ${theme===t.id ? 'active' : ''}`} onClick={() => { setTheme(t.id); notify(`${t.name} theme applied.`); }}>
            <span className="theme-swatch" style={{background:`linear-gradient(135deg, ${t.bg}, ${t.accent})`}}><span className="theme-dot" style={{background:t.accent}}/></span>
            <span className="theme-name">{t.name}</span>
            {theme===t.id && <Check size={14} />}
          </button>)}
        </div>
      </div>}
      <nav className="side-nav">{nav.map(item => {
        if (device.isDesktop && item.id === 'computer') {
          return <div key="sidechats" style={{ position: 'relative' }}>
            <button className={`side-link ${sideChatsOpen ? 'active' : ''}`} aria-expanded={sideChatsOpen} onClick={() => setSideChatsOpen(o => !o)}>
              <MessagesSquare size={19} strokeWidth={2} /><span>Side chats</span>{activeThreads.length > 0 && <span className="count">{activeThreads.length}</span>}
            </button>
            {sideChatsOpen && <div className="side-threads" style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, maxHeight: 320, overflowY: 'auto', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 14, boxShadow: 'var(--shadow-md, 0 8px 24px rgba(0,0,0,.12))', padding: 8, zIndex: 30, flex: 'none', minHeight: 0 }}>
              <div className="row" style={{ justifyContent: 'space-between', padding: '2px 4px 8px' }}><span className="small strong">Side chats</span><button aria-label="New side chat" title="New side chat" onClick={() => { void newThread(); }} style={{background:'none',border:0,padding:2,color:'inherit',cursor:'pointer'}}><Plus size={16} /></button></div>
              {activeThreads.map(t => <div key={t.id} className={`side-link side-thread ${section === 'chat' && threadId === t.id ? 'active' : ''}`} style={{display:'flex',alignItems:'center',gap:8,padding:'8px 8px',cursor:'pointer'}} onClick={() => { if (renaming !== t.id) openThread(t.id); }}>
                <MessagesSquare size={15} />
                {renaming === t.id
                  ? <input className="input" value={renameValue} onChange={e => setRenameValue(e.target.value)} onClick={e => e.stopPropagation()} onKeyDown={e=>{ if(e.key==='Enter'){ renameThread(t.id, renameValue || t.name); setRenaming(null); } if(e.key==='Escape') setRenaming(null); }} style={{flex:1,minWidth:0,padding:'4px 8px',height:30}} autoFocus />
                  : <span className="truncate" style={{display:'block',flex:1,minWidth:0,textAlign:'left'}}>{t.name || 'Untitled'}</span>}
                {renaming === t.id
                  ? <button aria-label="Save rename" title="Save" onClick={(e) => { e.stopPropagation(); renameThread(t.id, renameValue || t.name); setRenaming(null); }} style={{background:'none',border:0,padding:2,color:'inherit',cursor:'pointer'}}><Check size={14} /></button>
                  : <><button aria-label="Rename side chat" title="Rename" onClick={(e) => { e.stopPropagation(); setRenaming(t.id); setRenameValue(t.name); }} style={{background:'none',border:0,padding:2,color:'var(--muted)',cursor:'pointer',fontSize:11}}>Rename</button><button aria-label="Archive side chat" title="Archive" onClick={(e) => { e.stopPropagation(); archiveThread(t.id, true); }} style={{background:'none',border:0,padding:2,color:'var(--muted)',cursor:'pointer',fontSize:11}}>Archive</button><button aria-label="Remove side chat" title="Remove" onClick={(e) => { e.stopPropagation(); if (confirm('Remove this conversation permanently?')) void deleteThread(t.id); }} style={{background:'none',border:0,padding:2,color:'var(--danger,#b42318)',cursor:'pointer',fontSize:11}}>Remove</button></>}
              </div>)}
              {!activeThreads.length && <div className="small" style={{ padding: '8px 12px' }}>Keep a separate topic here.</div>}
            </div>}
          </div>;
        }
        return <button key={item.id} className={`side-link ${isActive(item.id) ? 'active' : ''}`} aria-current={isActive(item.id) ? 'page' : undefined} onClick={() => handleNav(item.id)}>
          <item.icon size={19} strokeWidth={2} /><span>{item.label}</span>{!!counts[item.id] && <span className="count">{counts[item.id]}</span>}
        </button>;
      })}</nav>
      {!device.isDesktop && <div style={{ position: 'relative' }}>
        {sideChatsOpen && <div className="side-threads" style={{ position: 'absolute', bottom: 'calc(100% + 6px)', left: 0, right: 0, maxHeight: 280, overflowY: 'auto', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 14, boxShadow: 'var(--shadow-md, 0 8px 24px rgba(0,0,0,.12))', padding: 6, zIndex: 30, flex: 'none', minHeight: 0 }}>
          {activeThreads.map(t => <button key={t.id} className={`side-link side-thread ${section === 'chat' && threadId === t.id ? 'active' : ''}`} onClick={() => openThread(t.id)}><MessagesSquare size={15} /><span className="truncate">{t.name || 'Untitled'}</span></button>)}
          {!activeThreads.length && <div className="small" style={{ padding: '8px 12px' }}>Keep a separate topic here.</div>}
        </div>}
        <div className="side-section">
          <button className="side-section-toggle" aria-expanded={sideChatsOpen} onClick={() => setSideChatsOpen(o => !o)} style={{background:'none',border:0,padding:0,color:'inherit',font:'inherit',fontWeight:700,cursor:'pointer'}}>Side chats</button>
          <span className="row" style={{gap:4}}>
            <button aria-label={sideChatsOpen ? 'Hide side chats' : 'Show side chats'} title={sideChatsOpen ? 'Hide side chats' : 'Show side chats'} onClick={() => setSideChatsOpen(o => !o)} style={{background:'none',border:0,padding:2,color:'inherit',cursor:'pointer',fontSize:12}}>{sideChatsOpen ? '-' : '-'}</button>
            <button aria-label="New side chat" title="New side chat" onClick={() => { setSideChatsOpen(true); void newThread(); }}><Plus size={16} /></button>
          </span>
        </div>
      </div>}
      <div className="side-foot"><div className="grow small">{workspace.profile.name}</div>{bell}</div>
    </aside>

    <main className="main">
      <div className="main-inner">
        <header className="topbar">
          {!device.isDesktop && <IconBtn icon={Menu} label="Open conversations and menu" onClick={() => setMenuOpen(true)} />}
          <button className="topbar-identity" onClick={() => navigate('memory')} aria-label={`Open ${agent.identity.name} identity`}>
            <Mascot size={40} variant={agent.identity.avatar || 'bunny'} busy={!!activeTask} />
            <div className="text"><div className="agent-name">{agent.identity.name}</div><div className="agent-status">{status}</div></div>
          </button>
          <div className="topbar-title">{section === 'chat' ? threadName : page?.title}</div>
          <div className="topbar-actions">
            {!device.isDesktop && bell}
          </div>
          {!device.isDesktop && <div className="topbar-subrow">{computeControls}</div>}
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
          {page && <div className="page-scroll" key={onesphereActive ? 'onesphere' : section}>
            <div className="page-head"><h1 className="page-title">{page.title}</h1><p className="page-subtitle">{page.subtitle}</p></div>
            <AgentStatus />
            {onesphereActive ? <OneSphereScreen tab={section} onTab={navigate} /> : (page.Screen ? <page.Screen /> : null)}
          </div>}
        </div>
      </div>

      <div className="nav-wrap"><nav className="nav" aria-label="Main navigation">{nav.map(item => <button key={item.id} className={isActive(item.id) ? 'active' : ''} aria-label={item.label} aria-current={isActive(item.id) ? 'page' : undefined} onClick={() => handleNav(item.id)}>
        <item.icon size={22} strokeWidth={2} /><span>{item.label}</span>{!!counts[item.id] && <span className="count-dot" />}
      </button>)}</nav></div>
    </main>

    {toast && <div className="toast" role="status"><div className="toast-inner"><Check size={16} /><div className="grow">{toast}</div><button onClick={() => notify('')} aria-label="Dismiss notification"><X size={16} /></button></div></div>}

    {menuOpen && <Sheet title={agent.identity.name} subtitle={workspace.mode === 'sample' ? 'Your workspace' : workspace.profile.name} onClose={() => setMenuOpen(false)}>
      <div className="stack">
        <Card className="tint"><div className="strong" style={{ marginBottom: 4 }}>Main chat</div><div className="muted" style={{ marginBottom: 12 }}>Your ongoing conversation</div><Btn small primary onClick={() => openThread('main')}>Open main chat</Btn></Card>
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

    {detail && <Details />}
  </div>;
}


