// @ts-nocheck
import { Bell, Book, BookHeart, Brain, BriefcaseBusiness, Building2, CalendarCheck2, ChartColumnIncreasing, Check, CheckSquare, ClipboardList, FileStack, Grid2x2Plus, Handshake, Laptop, LayoutDashboard, Lightbulb, Megaphone, Menu, MessagesSquare, Monitor, Orbit, Palette, Plus, Trophy, Users, Workflow, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useStore } from './store';
import { useDevice } from './device';
import { Btn, Card, IconBtn, Mascot, Sheet } from './ui';
import ChatScreen from './Chat';
import { ActivityScreen, CalendarScreen, ComputerScreen, FilesScreen, MailScreen } from './Screens';
import { AgentStatus, AppsScreen, GoalsScreen, IdeasScreen, MemoryScreen, TasksScreen } from './AgentScreens';
import PlaybooksScreen from './PlaybooksScreen';
import { Details } from './Details';
import type { Section } from './types';
import { api } from './api';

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
  return <div className="re-proto">
    <div className="re-card section-card re-section-panel">
      <div className="re-panel-head">
        <div>
          <div className="eyebrow">Workspace section</div>
          <h2 className="re-panel-title">{title}</h2>
          <p className="re-panel-body">{body}</p>
        </div>
        <div className="pill amber">Design concept · implementation status follows source specification</div>
      </div>
      <div className="re-panel-grid" style={{marginTop:25, gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))', gap:12}}>
        <div className="re-card stat"><div className="stat-label">Workspace area</div><div className="stat-value" style={{fontSize:19}}>Organize</div><div className="stat-foot">Structured information and actions</div></div>
        <div className="re-card stat"><div className="stat-label">Next step</div><div className="stat-value" style={{fontSize:19}}>Review</div><div className="stat-foot">Keep decisions visible and auditable</div></div>
        <div className="re-card stat"><div className="stat-label">Experience</div><div className="stat-value" style={{fontSize:19}}>Consistent</div><div className="stat-foot">Shared components and design tokens</div></div>
      </div>
    </div>
  </div>;
}

// Leads & Clients: live data from /v1/re/leads (shared by Overview and the Leads screen).
type ReLead = { id: string; name: string; email: string; phone: string; interest: string; budget: string; source: string; stage: string; notes: string; nextFollowUpAt: string | null; lastActivityAt: string };
type ReLeadStats = { total: number; active: number; stages: Record<string, number> };
const LEAD_STAGES: [string, string, string][] = [['new','New',''],['qualified','Qualified','green'],['follow_up','Follow-up','amber'],['viewing','Viewing','violet'],['negotiation','Negotiation','amber'],['won','Won','green'],['lost','Lost','red']];
const stageMeta = (s: string) => LEAD_STAGES.find((x) => x[0] === s) || [s, s, ''];
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';
function relDay(iso: string) { const d = new Date(iso); const days = Math.floor((Date.now() - d.getTime()) / 86400000); return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
function useReLeads() {
  const [leads, setLeads] = useState<ReLead[]>([]); const [stats, setStats] = useState<ReLeadStats | null>(null); const [error, setError] = useState('');
  const load = () => api.get<{ leads: ReLead[]; stats: ReLeadStats }>('/v1/re/leads').then((r) => { setLeads(r.leads); setStats(r.stats); setError(''); }).catch((e) => setError(e?.message || 'Could not load leads'));
  useEffect(() => { load(); }, []);
  return { leads, stats, error, load };
}
function LeadRows({ leads, onStage }: { leads: ReLead[]; onStage?: (l: ReLead, stage: string) => void }) {
  return <table className="lead-table"><thead><tr><th>Client</th><th>Interested in</th><th>Stage</th><th>Last activity</th></tr></thead><tbody>
    {leads.map((l) => { const [, label, tone] = stageMeta(l.stage); return <tr key={l.id}>
      <td><div className="lead-person"><div className="mini-avatar">{initials(l.name)}</div><div><strong>{l.name}</strong>{(l.phone || l.email) && <div className="lead-sub">{l.phone || l.email}</div>}</div></div></td>
      <td>{l.interest || '—'}{l.budget && <div className="lead-sub">{l.budget}</div>}</td>
      <td>{onStage ? <select className={`lead-stage pill ${tone}`} aria-label={`Stage for ${l.name}`} value={l.stage} onChange={(e) => onStage(l, e.target.value)}>{LEAD_STAGES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select> : <span className={`pill ${tone}`}>{label}</span>}</td>
      <td>{relDay(l.lastActivityAt)}</td></tr>; })}
  </tbody></table>;
}

// shortcut: sample listings (no properties backend yet), replace with an API list when Properties persistence lands.
const RE_PROPERTIES = [
  { id: 'p1', tag: 'For sale', price: '₹1.85 Cr', area: 'Whitefield · Bengaluru', beds: 3, baths: 2, sqft: '2,140', status: 'Active listing', tone: 'green', img: 'photo-1600585154340-be6161a56a0c' },
  { id: 'p2', tag: 'For rent', price: '₹65,000/mo', area: 'Indiranagar · Bengaluru', beds: 2, baths: 2, sqft: '1,420', status: 'Available', tone: 'green', img: 'photo-1600607687920-4e2a09cf159d' },
  { id: 'p3', tag: 'New', price: '₹2.4 Cr', area: 'Sarjapur Road · Bengaluru', beds: 4, baths: 3, sqft: '2,680', status: 'Needs review', tone: 'violet', img: 'photo-1600566753086-00f18fb6b3ea' },
  { id: 'p4', tag: 'For sale', price: '₹95 L', area: 'HSR Layout · Bengaluru', beds: 2, baths: 2, sqft: '1,180', status: 'Offer received', tone: 'amber', img: 'photo-1600047509807-ba8f99d2cdde' },
  { id: 'p5', tag: 'For rent', price: '₹1.2 L/mo', area: 'Koramangala · Bengaluru', beds: 3, baths: 3, sqft: '1,950', status: 'Available', tone: 'green', img: 'photo-1600573472550-8090b5e0745e' },
  { id: 'p6', tag: 'For sale', price: '₹3.1 Cr', area: 'Hebbal · Bengaluru', beds: 4, baths: 4, sqft: '3,200', status: 'Visit booked', tone: 'violet', img: 'photo-1605276374104-dee2a0ed3cd6' },
];
type ReProperty = typeof RE_PROPERTIES[number];

function PropertyCard({ p }: { p: ReProperty }) {
  const [saved, setSaved] = useState(false);
  const [broken, setBroken] = useState(false);
  return <article className="re-card property">
    <div className="property-photo">
      {broken ? <div className="photo-fallback" aria-hidden>⌂</div> : <img src={`https://images.unsplash.com/${p.img}?auto=format&fit=crop&w=700&q=80`} alt={`${p.area} property`} loading="lazy" onError={() => setBroken(true)} />}
      <span className="photo-tag">{p.tag}</span>
      <button className="photo-heart" aria-label={saved ? 'Remove from saved' : 'Save property'} aria-pressed={saved} onClick={() => setSaved(!saved)}>{saved ? '♥' : '♡'}</button>
    </div>
    <div className="property-body"><div className="property-price">{p.price}</div><div className="property-address">{p.area}</div>
      <div className="property-meta"><span>⌂ {p.beds} beds</span><span>▱ {p.baths} baths</span><span>▧ {p.sqft} sq.ft.</span></div>
      <div className="property-foot"><span className={`pill ${p.tone}`}>{p.status}</span><span className="subtle-link">Details →</span></div></div>
  </article>;
}

function ReOverviewScreen({ onTab, onOpenActivity }: { onTab: (s: Section) => void; onOpenActivity: () => void }) {
  const { leads, stats } = useReLeads();
  return <div className="re-proto">
    <div className="grid stats">
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">Active properties</span><span className="stat-icon">⌂</span></div><div className="stat-value">24</div><div className="stat-foot"><span className="up">↗ 8.2%</span> from last month</div></div>
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">Active leads</span><span className="stat-icon">♙</span></div><div className="stat-value">{stats ? stats.active : '—'}</div><div className="stat-foot">{stats ? `${stats.total} total · ${stats.stages.follow_up || 0} need follow-up` : 'Loading leads…'}</div></div>
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">Deals in progress</span><span className="stat-icon">◇</span></div><div className="stat-value">12</div><div className="stat-foot">4 require follow-up</div></div>
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">Visits scheduled</span><span className="stat-icon">▣</span></div><div className="stat-value">9</div><div className="stat-foot">Next visit today, 2:30 PM</div></div>
    </div>
    <div className="grid columns">
      <div className="grid" style={{gap:16}}>
        <div className="hero-card"><div className="hero-image" /><div className="hero-copy"><div className="eyebrow">Your real-estate workspace</div><h2>Make every property move count.</h2><p>Bring listings, clients, visits and day-to-day operations into one considered workspace.</p><button onClick={() => onTab('re-properties')}>Explore properties&nbsp; →</button></div></div>
        <div className="re-card section-card"><div className="section-head"><h3>Properties to keep an eye on</h3><button className="subtle-link" onClick={() => onTab('re-properties')}>View all properties →</button></div>
          <div className="grid property-grid">
            {RE_PROPERTIES.slice(0, 3).map((p) => <PropertyCard key={p.id} p={p} />)}
          </div>
        </div>
        <div className="re-card section-card"><div className="section-head"><h3>Recent leads & clients</h3><button className="subtle-link" onClick={() => onTab('re-leads')}>Open lead list →</button></div>
          {leads.length ? <LeadRows leads={leads.slice(0, 3)} /> : <div className="re-prop-empty">No leads yet. <button className="subtle-link" onClick={() => onTab('re-leads')}>Add your first lead →</button></div>}
        </div>
      </div>
      <div className="grid" style={{alignContent:'start',gap:16}}>
        <div className="re-card section-card"><div className="section-head"><h3>Today at a glance</h3><span className="pill">Tuesday</span></div>
          <div className="activity-list">
            <div className="activity-row"><div className="activity-icon">▣</div><div><strong>Property visit · Ananya Rao</strong><p>Whitefield residence · 2:30 PM</p><time>Upcoming</time></div></div>
            <div className="activity-row"><div className="activity-icon">✉</div><div><strong>Follow up with Siddharth</strong><p>Send the updated property shortlist</p><time>11:00 AM · Due</time></div></div>
            <div className="activity-row"><div className="activity-icon">◇</div><div><strong>Review offer · Sarjapur villa</strong><p>Offer documents are ready for review</p><time>Waiting for review</time></div></div>
          </div>
        </div>
        <div className="re-card section-card"><div className="section-head"><h3>Agent activity</h3><button className="subtle-link" onClick={onOpenActivity}>Activity →</button></div>
          <div className="activity-list">
            <div className="activity-row"><div className="activity-icon">✳</div><div><strong>Listing summary prepared</strong><p>Property research assistant</p><span className="pill green">Completed</span></div></div>
            <div className="activity-row"><div className="activity-icon">⌁</div><div><strong>Client email drafted</strong><p>Waiting for your approval</p><span className="pill amber">Needs review</span></div></div>
            <div className="activity-row"><div className="activity-icon">⌘</div><div><strong>Market comparison running</strong><p>Comparable properties · Whitefield</p><span className="pill violet">In progress</span></div></div>
          </div>
        </div>
        <div className="re-card section-card follow-card"><div className="eyebrow" style={{color:'#80639a'}}>A thoughtful next step</div><h3>Keep good work moving.</h3><p>Three items are ready for your attention. Review them before moving on.</p><button className="primary-btn" style={{background:'#75598c'}} onClick={onOpenActivity}>Review activity →</button></div>
      </div>
    </div>
  </div>;
}
function ReLeadsScreen() {
  const { leads, stats, error, load } = useReLeads();
  const blank = { name: '', phone: '', email: '', interest: '', budget: '', source: 'manual', stage: 'new' };
  const [form, setForm] = useState(blank); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const [q, setQ] = useState(''); const [stage, setStage] = useState('all');
  const list = leads.filter((l) => (stage === 'all' || l.stage === stage) && `${l.name} ${l.interest} ${l.phone} ${l.email}`.toLowerCase().includes(q.trim().toLowerCase()));
  const add = async (e: any) => { e.preventDefault(); if (!form.name.trim()) return; setBusy(true); setMsg('');
    try { await api.post('/v1/re/leads', form); setForm(blank); setOpen(false); await load(); } catch (err: any) { setMsg(err?.message || 'Could not save lead'); } finally { setBusy(false); } };
  const changeStage = async (l: ReLead, next: string) => { try { await api.patch(`/v1/re/leads/${l.id}`, { stage: next }); await load(); } catch (err: any) { setMsg(err?.message || 'Could not update stage'); } };
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });
  return <div className="re-proto">
    <div className="grid stats">
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">Active leads</span><span className="stat-icon">♙</span></div><div className="stat-value">{stats?.active ?? '—'}</div><div className="stat-foot">{stats?.total ?? 0} total</div></div>
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">Need follow-up</span><span className="stat-icon">✉</span></div><div className="stat-value">{stats?.stages.follow_up ?? 0}</div><div className="stat-foot">Waiting on your reply</div></div>
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">Viewings</span><span className="stat-icon">▣</span></div><div className="stat-value">{stats?.stages.viewing ?? 0}</div><div className="stat-foot">Clients visiting properties</div></div>
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">Won</span><span className="stat-icon">◇</span></div><div className="stat-value">{stats?.stages.won ?? 0}</div><div className="stat-foot">Converted to clients</div></div>
    </div>
    <div className="re-card section-card">
      <div className="section-head"><h3>Leads & clients</h3><button className="primary-btn" onClick={() => setOpen(!open)}>{open ? 'Close' : '＋ Add lead'}</button></div>
      {open && <form className="re-lead-form" onSubmit={add}>
        <input required placeholder="Full name *" aria-label="Full name" value={form.name} onChange={set('name')} />
        <input placeholder="Phone" aria-label="Phone" value={form.phone} onChange={set('phone')} />
        <input type="email" placeholder="Email" aria-label="Email" value={form.email} onChange={set('email')} />
        <input placeholder="Interested in (e.g. 3 BHK · Whitefield)" aria-label="Interested in" value={form.interest} onChange={set('interest')} />
        <input placeholder="Budget (e.g. ₹1.5 Cr)" aria-label="Budget" value={form.budget} onChange={set('budget')} />
        <select aria-label="Source" value={form.source} onChange={set('source')}>{['manual', 'website', 'referral', 'portal', 'walk-in', 'social'].map((v) => <option key={v} value={v}>{v}</option>)}</select>
        <select aria-label="Stage" value={form.stage} onChange={set('stage')}>{LEAD_STAGES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        <button className="primary-btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save lead'}</button>
      </form>}
      <div className="re-prop-toolbar">
        <div className="re-prop-filters" role="tablist" aria-label="Filter by stage">{[['all', 'All'], ...LEAD_STAGES.map(([v, t]) => [v, t])].map(([v, t]) => <button key={v} role="tab" aria-selected={stage === v} className={`tab ${stage === v ? 'active' : ''}`} onClick={() => setStage(v)}>{t}{v !== 'all' && stats ? ` · ${stats.stages[v] || 0}` : ''}</button>)}</div>
        <input className="re-prop-search" type="search" placeholder="Search name, phone or interest" aria-label="Search leads" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {(error || msg) && <div className="pill red" role="alert" style={{marginBottom:12}}>{error || msg}</div>}
      {list.length ? <LeadRows leads={list} onStage={changeStage} /> : <div className="re-prop-empty">{leads.length ? 'No leads match this filter.' : 'No leads yet. Add your first lead to start tracking follow-ups.'}</div>}
    </div>
  </div>;
}
function RePropertiesScreen() {
  const [filter, setFilter] = useState('All');
  const [q, setQ] = useState('');
  const filters = ['All', 'For sale', 'For rent', 'New'];
  const list = RE_PROPERTIES.filter((p) => (filter === 'All' || p.tag === filter) && `${p.area} ${p.price} ${p.status}`.toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="re-proto">
    <div className="grid stats">
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">Listed properties</span><span className="stat-icon">⌂</span></div><div className="stat-value">{RE_PROPERTIES.length}</div><div className="stat-foot">Sample inventory</div></div>
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">For sale</span><span className="stat-icon">◇</span></div><div className="stat-value">{RE_PROPERTIES.filter((p) => p.tag === 'For sale').length}</div><div className="stat-foot">Active sale listings</div></div>
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">For rent</span><span className="stat-icon">▣</span></div><div className="stat-value">{RE_PROPERTIES.filter((p) => p.tag === 'For rent').length}</div><div className="stat-foot">Rental listings</div></div>
      <div className="re-card stat"><div className="stat-top"><span className="stat-label">Needs review</span><span className="stat-icon">✳</span></div><div className="stat-value">{RE_PROPERTIES.filter((p) => p.tone !== 'green').length}</div><div className="stat-foot">Offers, visits or new listings</div></div>
    </div>
    <div className="re-card section-card">
      <div className="re-prop-toolbar">
        <div className="re-prop-filters" role="tablist" aria-label="Filter properties">{filters.map((f) => <button key={f} role="tab" aria-selected={filter === f} className={`tab ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>{f}</button>)}</div>
        <input className="re-prop-search" type="search" placeholder="Search area, price or status" aria-label="Search properties" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {list.length ? <div className="grid property-grid">{list.map((p) => <PropertyCard key={p.id} p={p} />)}</div>
        : <div className="re-prop-empty">No properties match “{q || filter}”.</div>}
    </div>
  </div>;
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
  const { navigate } = useStore();
  return <SectionPanel title="Workflows" body="Reusable AI workflows that execute real work with approvals and control." items={[
    'New lead handling — capture, qualify and organize leads',
    'Buyer-property matching — find suitable properties',
    'Property listing — prepare content and publish after approval',
    'Follow-up automation — prepare and schedule follow-ups',
    'Property visit — coordinate availability and appointments',
    'Market research — collect and summarize market information',
    'Deal documentation — prepare document checklists and drafts',
    'Weekly business report — compile activity and sales performance',
  ]}>
    <div className="row" style={{gap:10, flexWrap:'wrap'}}>
      <button className="proto-primary" onClick={() => navigate('workflow')}>Open Workflow workspace →</button>
      <button className="subtle-link" onClick={() => navigate('tasks')}>View tasks</button>
    </div>
  </SectionPanel>;
}
function ReCalendarScreen() {
  const { workspace, open } = useStore();
  const events = (workspace.events || []).slice().sort((a:any,b:any)=>String(a.start||'').localeCompare(String(b.start||''))).slice(0, 8);
  const fmt = (d?: string) => { if (!d) return ''; const dt = new Date(d); return Number.isNaN(dt.getTime()) ? d : dt.toLocaleString([], { weekday:'short', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' }); };
  return <SectionPanel title="Calendar & Visits" body="Coordinate meetings and property visits." items={[
    'Property viewing appointments',
    'Client meetings',
    'Follow-up reminders',
    'Agent availability',
    'Appointment confirmations',
  ]}>
    <div className="re-card" style={{padding:0, overflow:'hidden'}}>
      <div className="section-head" style={{padding:'16px 20px', margin:0, borderBottom:'1px solid var(--line)'}}><h3 style={{margin:0,fontSize:14,fontWeight:800}}>Upcoming from calendar</h3><span className="pill">{events.length} items</span></div>
      {events.length ? <div className="activity-list" style={{padding:'0 20px'}}>
        {events.map((e:any) => <button key={e.id} className="activity-row" onClick={() => open({type:'event', event:e})} style={{width:'100%',textAlign:'left',background:'none',border:0,borderBottom:'1px solid var(--line)',cursor:'pointer'}}><div className="activity-icon">▣</div><div style={{flex:1}}><strong>{e.title || 'Untitled event'}</strong><p>{e.location || e.description || 'Calendar event'}</p><time>{fmt(e.start)}</time></div></button>)}
      </div> : <div className="muted" style={{padding:20}}>No calendar events synced yet.</div>}
    </div>
  </SectionPanel>;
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
  const { workspace, open, navigate } = useStore();
  const files = (workspace.files || []).slice(0, 8);
  return <SectionPanel title="Documents" body="Keep property and transaction documents organized and reviewable." items={[
    'Property documents',
    'Agreements and contracts',
    'Client documents',
    'Marketing assets',
    'Document extraction and summaries',
    'Expiry and missing-document alerts',
  ]}>
    <div className="re-card" style={{padding:0, overflow:'hidden'}}>
      <div className="section-head" style={{padding:'16px 20px', margin:0, borderBottom:'1px solid var(--line)'}}><h3 style={{margin:0,fontSize:14,fontWeight:800}}>Recent files</h3><button className="subtle-link" onClick={() => navigate('library')}>Open Library →</button></div>
      {files.length ? <div style={{padding:'0 20px'}}>
        {files.map((f:any) => <button key={f.id} className="activity-row" onClick={() => open({type:'file', file:f})} style={{width:'100%',textAlign:'left',background:'none',border:0,borderBottom:'1px solid var(--line)',cursor:'pointer'}}><div className="activity-icon">▤</div><div style={{flex:1,minWidth:0}}><strong style={{display:'block'}}>{f.name}</strong><p>{f.source || f.mimeType || 'Document'}{f.size ? ` · ${Math.max(1, Math.round(f.size/1024))} KB` : ''}</p></div><span className="pill">{String(f.processing?.status || 'ready').replace(/_/g,' ')}</span></button>)}
      </div> : <div className="muted" style={{padding:20}}>No files yet. Upload from Library to see them here.</div>}
    </div>
  </SectionPanel>;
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

function OneSphereScreen({ tab, onTab, onOpenActivity }: { tab: Section; onTab: (s: Section) => void; onOpenActivity: () => void }) {
  const mode: 'personal' | 'professional' = professionalSectionIds.has(tab) ? 'professional' : 'personal';
  const active = (onesphereSectionIds.has(tab) && tab !== 'onesphere') ? tab : 'ideas';
  const tabs = mode === 'professional' ? professionalTabs : personalTabs;
  const proLabels: Partial<Record<Section, string>> = { 're-overview': 'Overview', 're-leads': 'Leads & Clients', 're-properties': 'Properties', 're-deals': 'Deals & Sales', 're-marketing': 'Marketing', 're-workflows': 'Workflows', 're-calendar': 'Calendar & Visits', 're-team': 'Team & Partners', 're-documents': 'Documents', 're-reports': 'Reports & Finance' };
  const activeLabel = proLabels[active as Section];
  return <div className="re-shell">
    <div className="re-mode-row">
      {([{ id: 'personal', label: 'Personal' }, { id: 'professional', label: 'Professional · Real Estate' }] as const).map(m => {
        const selected = mode === m.id;
        return <button key={m.id} className={`re-mode ${selected ? 'active' : ''}`} onClick={() => onTab(m.id === 'personal' ? 'ideas' : 're-overview')} aria-pressed={selected}>{m.label}</button>;
      })}
    </div>
    {mode === 'professional' ? <>
      <div className="re-pagehead">
        <div>
          <div className="kicker">Professional workspace</div>
          <h1 className="re-h1">{active === 're-overview' ? 'A clearer view of your business.' : `${activeLabel}.`}</h1>
          <div className="re-subtitle">{active === 're-overview' ? 'Your real-estate activity, properties and client work in one place.' : (pages[active as Section]?.subtitle || '')}</div>
        </div>
        <div className="re-datepill">⌑ &nbsp; Last 30 days &nbsp;⌄</div>
      </div>
      <div className="re-tabs" aria-label="Real estate sections">
        {tabs.filter(t => t.id !== 'memory').map(t => <button key={t.id} className={`re-tab ${active === t.id ? 'active' : ''}`} onClick={() => onTab(t.id)} aria-pressed={active === t.id}>{t.label}</button>)}
      </div>
    </> : <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
      {tabs.map(t => { const Icon = t.icon; const selected = active === t.id; return <button key={t.id} className={`chip ${selected ? 'active' : ''}`} onClick={() => onTab(t.id)} aria-pressed={selected} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 999, border: `1px solid ${selected ? 'var(--accent)' : 'var(--line)'}`, background: selected ? 'var(--accent-soft)' : 'var(--surface)', color: selected ? 'var(--accent)' : 'var(--text)', cursor: 'pointer', fontWeight: 600 }}><Icon size={15} />{t.label}</button>; })}
    </div>}
    {active === 'ideas' && <IdeasScreen />}
    {active === 'goals' && <GoalsScreen />}
    {active === 'tasks' && <TasksScreen />}
    {active === 'library' && <FilesScreen />}
    {active === 'memory' && <MemoryScreen />}
    {active === 're-overview' && <ReOverviewScreen onTab={onTab} onOpenActivity={onOpenActivity} />}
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
  workflow: { title: 'Playbooks', subtitle: 'Repeat good work. Reusable workflows with visible versions, runs and execution evidence.', Screen: WorkflowScreen },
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
            <div style={{fontSize:24,lineHeight:'28px',fontWeight:700,color:'#2b241d',letterSpacing:'-0.02em'}}>Helm</div>
            <div style={{fontSize:14,color:'#6b6258',marginTop:4}}>Your calm workspace for work that matters.</div>
          </div>
        </div>
        <div style={{fontSize:14,lineHeight:'22px',color:'#5f564d',marginBottom:22}}>Sign in to access your chats, tasks, mail, calendar, files, and connected tools.</div>
        {toast && <div style={{marginBottom:14,padding:'10px 12px',borderRadius:12,background:'rgba(180,35,24,.08)',color:'#8a2d24',fontSize:13,lineHeight:'18px',border:'1px solid rgba(180,35,24,.12)'}}>{toast}</div>}
        <button onClick={() => { window.location.href = '/v1/auth/google/start?next=' + next; }} style={{width:'100%',display:'flex',alignItems:'center',justifyContent:'center',gap:12,padding:'14px 18px',borderRadius:16,border:'1px solid #d8d1c7',background:'#fffdf9',color:'#2b241d',fontSize:15,fontWeight:600,cursor:'pointer',boxShadow:'0 2px 8px rgba(20,16,12,.06)'}}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62Z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.71H.96v2.33A9 9 0 0 0 9 18Z"/><path fill="#FBBC05" d="M3.97 10.71A5.41 5.41 0 0 1 3.69 9c0-.59.1-1.16.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3.01-2.33Z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3.01 2.33c.71-2.13 2.69-3.71 5.03-3.71Z"/></svg>
          Continue with Google
        </button>
        <div style={{marginTop:14,fontSize:11,lineHeight:'17px',color:'#7a7268',textAlign:'center'}}>Local dev auto-login: set ALLOW_DEV_SESSION=true (non-prod) and restart API.</div>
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

  const pending = agent.notifications.filter(n => !n.read).length + workspace.actions.filter(a => a.status === 'awaiting_review').length;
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
    <aside className="sidebar proto-sidebar" aria-label="Main navigation">
      <div className="proto-brand"><div className="proto-brandmark">h</div><div className="proto-brandname">helm<span>ui</span></div></div>
      <button className="proto-workspace-switch" onClick={() => navigate('re-overview')}>
        <div className="proto-ws-left"><div className="proto-ws-icon">⌂</div><div><div className="proto-eyebrow">Workspace</div><div className="proto-ws-title">Professional · Real Estate</div></div></div><span style={{color:'var(--muted)'}}>⌄</span>
      </button>

      <div className="proto-navgroup">
        <div className="proto-navlabel">Main workspace</div>
        {[
          { id: 'chat' as Section, label: 'Chat', icon: '◉', count: 0 },
          { id: 'activity' as Section, label: 'Activity', icon: '◷', count: activityCount },
          { id: 'workflow' as Section, label: 'Workflow', icon: '⌘', count: 0 },
          { id: 'onesphere' as Section, label: 'OneSphere', icon: '⌂', count: 0 },
          { id: 'apps' as Section, label: 'Apps / Connectors', icon: '▢', count: 0 },
          { id: 'computer' as Section, label: 'Computer', icon: '▣', count: 0 },
        ].map(item => {
          const active = isActive(item.id) || (item.id === 'onesphere' && onesphereActive);
          return <button key={item.id} className={`proto-navitem ${active ? 'active' : ''}`} data-page={item.id} onClick={() => handleNav(item.id)}>
            <span className="proto-navicon">{item.icon}</span>{item.label}{item.count > 0 && <span className="proto-navcount">{item.count}</span>}
          </button>;
        })}
        <button className={`proto-navitem ${sideChatsOpen ? 'active' : ''}`} onClick={() => setSideChatsOpen(o => !o)} aria-expanded={sideChatsOpen} style={{marginTop:2}}>
          <span className="proto-navicon">◎</span>Side chats{activeThreads.length > 0 && <span className="proto-navcount">{activeThreads.length}</span>}
        </button>
        {sideChatsOpen && <div style={{padding:'4px 0 2px 10px', display:'flex', flexDirection:'column', gap:2}}>
          <button className="proto-navitem" onClick={() => { void newThread(); }} style={{fontSize:12,padding:'7px 10px'}}><span className="proto-navicon">＋</span>New side chat</button>
          {activeThreads.slice(0,6).map(t => <button key={t.id} className={`proto-navitem ${section==='chat' && threadId===t.id ? 'active' : ''}`} onClick={() => openThread(t.id)} style={{fontSize:12,padding:'7px 10px'}}><span className="proto-navicon">·</span><span className="truncate" style={{textAlign:'left'}}>{t.name || 'Untitled'}</span></button>)}
        </div>}
      </div>

      <div className="proto-navgroup">
        <div className="proto-navlabel">Professional · Real Estate</div>
        {[
          { id: 're-overview' as Section, label: 'Overview', icon: '▦' },
          { id: 're-leads' as Section, label: 'Leads & Clients', icon: '♙' },
          { id: 're-properties' as Section, label: 'Properties', icon: '⌂' },
          { id: 're-deals' as Section, label: 'Deals & Sales', icon: '◇' },
          { id: 're-marketing' as Section, label: 'Marketing', icon: '✳' },
          { id: 're-workflows' as Section, label: 'Workflows', icon: '⌘' },
          { id: 're-calendar' as Section, label: 'Calendar & Visits', icon: '▣' },
          { id: 're-team' as Section, label: 'Team & Partners', icon: '♧' },
          { id: 're-documents' as Section, label: 'Documents', icon: '▤' },
          { id: 're-reports' as Section, label: 'Reports & Finance', icon: '▥' },
        ].map(item => {
          const active = section === item.id;
          return <button key={item.id} className={`proto-navitem sub ${active ? 'active' : ''}`} data-tab={item.label} onClick={() => navigate(item.id)}>
            <span className="proto-navicon">{item.icon}</span>{item.label}
          </button>;
        })}
      </div>

      <div className="proto-sidebar-bottom">
        <div className="proto-compute">
          <div><strong>Computer mode</strong><small>{computeMode === 'desktop' ? 'Desktop' : 'Browser'} · {modeReady ? 'Ready' : 'Offline'}</small></div>
          <button className={`proto-toggle ${modeReady ? 'on' : ''}`} aria-label="Toggle compute mode" onClick={() => { warmDesktop(); setComputeMode(computeMode === 'desktop' ? 'browser' : 'desktop'); }}><span className="proto-toggle-knob" /></button>
        </div>
        <button className="proto-profile" onClick={() => navigate('memory')} aria-label="Open settings and identity">
          <div className="proto-avatar">{(workspace.profile.name || 'T K').split(/\s+/).filter(Boolean).slice(0,2).map(p=>p[0]).join('').toUpperCase()}</div>
          <div className="proto-profile-copy"><strong>Personal workspace</strong><small>Settings & identity</small></div>
          <span style={{marginLeft:'auto',color:'#9ba19c'}}>•••</span>
        </button>
      </div>
    </aside>

    <main className="main">
      <div className="main-inner">
        <header className="topbar">
          {!device.isDesktop && <button className="proto-iconbutton" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu size={16} /></button>}
          <div className="topbar-crumb">
            <span>{onesphereActive && professionalSectionIds.has(section) ? 'OneSphere' : (section === 'chat' ? 'Helm' : 'Workspace')}</span>
            <span className="topbar-crumb-sep">›</span>
            <strong>{onesphereActive && professionalSectionIds.has(section) ? `Real Estate · ${pages[section]?.title || 'Overview'}` : (section === 'chat' ? threadName : page?.title)}</strong>
          </div>
          <div className="topbar-actions">
            <span className="topbar-datepill">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            <button className="proto-iconbutton" title="Notifications" aria-label={`Notifications, ${pending} unread or pending`} onClick={() => open({ type: 'notifications' })}><Bell size={16} />{pending > 0 && <span className="badge-dot" />}</button>
            <button className="proto-iconbutton" title="Theme" aria-label="Appearance" aria-expanded={themeOpen && themeAnchor === 'topbar'} onClick={() => openTheme('topbar')}><Palette size={16} /></button>
            <button className="proto-primary" onClick={() => open({ type: 'delegate' })}>＋ New task</button>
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
          {page && <div className={`page-scroll ${onesphereActive && professionalSectionIds.has(section) ? 'page-scroll-re' : ''}`} key={onesphereActive ? 'onesphere' : section}>
            {! (onesphereActive && professionalSectionIds.has(section)) && !['workflow'].includes(section) && <div className="page-head"><h1 className="page-title">{page.title}</h1><p className="page-subtitle">{page.subtitle}</p></div>}
            <AgentStatus />
            {onesphereActive ? <OneSphereScreen tab={section} onTab={navigate} onOpenActivity={() => navigate('activity')} /> : (page.Screen ? <page.Screen /> : null)}
          </div>}
        </div>
      </div>

      <nav className="proto-mobilebar" aria-label="Main navigation">
        {[
          { id: 'chat' as Section, icon: '◉', label: 'Chat' },
          { id: 'activity' as Section, icon: '◷', label: 'Activity' },
          { id: 'workflow' as Section, icon: '⌘', label: 'Workflow' },
          { id: 'onesphere' as Section, icon: '⌂', label: 'Workspace' },
        ].map(item => <button key={item.id} data-mobile={item.id} className={isActive(item.id) || (item.id === 'onesphere' && onesphereActive) ? 'active' : ''} aria-current={isActive(item.id) ? 'page' : undefined} onClick={() => handleNav(item.id)}>
          <span>{item.icon}</span>{item.label}
        </button>)}
      </nav>
    </main>

    {toast && <div className="toast" role="status"><div className="toast-inner"><Check size={16} /><div className="grow">{toast}</div><button onClick={() => notify('')} aria-label="Dismiss notification"><X size={16} /></button></div></div>}

    {menuOpen && <Sheet title={agent.identity.name} subtitle={workspace.mode === 'sample' ? 'Your workspace' : workspace.profile.name} onClose={() => setMenuOpen(false)}>
      <div className="stack">
        <Card className="tint"><div className="strong" style={{ marginBottom: 4 }}>Main chat</div><div className="muted" style={{ marginBottom: 12 }}>Your ongoing conversation</div><Btn small primary onClick={() => openThread('main')}>Open main chat</Btn></Card>
        <div className="row" style={{gap:8, flexWrap:'wrap'}}>
          <Btn small ghost onClick={() => { navigate('apps'); setMenuOpen(false); }}>Apps</Btn>
          <Btn small ghost onClick={() => { navigate('computer'); setMenuOpen(false); }}>Computer</Btn>
          <Btn small ghost onClick={() => { navigate('library'); setMenuOpen(false); }}>Library</Btn>
          <Btn small ghost onClick={() => { navigate('memory'); setMenuOpen(false); }}>Identity</Btn>
        </div>
        <div className="h3">Real Estate</div>
        <div className="row" style={{gap:8, flexWrap:'wrap'}}>
          {professionalTabs.filter(t => t.id !== 'memory').map(t => <Btn key={t.id} small ghost onClick={() => { navigate(t.id); setMenuOpen(false); }}>{t.label}</Btn>)}
        </div>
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


