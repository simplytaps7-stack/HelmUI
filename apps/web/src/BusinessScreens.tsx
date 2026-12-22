// @ts-nocheck
import { Activity, ArrowRight, ArrowUpRight, BriefcaseBusiness, Building2, CalendarClock, ChartColumnIncreasing, CircleCheck, Clock3, FileChartColumn, FileSearch, FileText, FileWarning, Filter, Globe, Handshake, ListChecks, ListTodo, Mail, MessagesSquare, Monitor, Plug, Plus, Receipt, Search, ShieldCheck, Sparkles, Sunrise, Truck, UserPlus, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useStore } from './store';
import { api } from './api';
import { Btn, ErrorNotice, Sheet } from './ui';
import { playbookKey, statusLabel } from './utils';
import type { Section } from './types';

// Content follows Docs/small_business/small_business_professionals_workspace.md.
// `approval` is the index of the step where a person must review before anything leaves the workspace.
type BizWorkflow = { id: string; name: string; area: Section; icon: any; desc: string; steps: string[]; approval?: number };
export const BIZ_WORKFLOWS: BizWorkflow[] = [
  { id: 'onboarding', name: 'Client onboarding', area: 'biz-clients', icon: UserPlus, desc: 'Turn a new request into a client record, checklist and approved welcome pack.', approval: 4, steps: ['Receive the new client request', 'Extract client details and service needs', 'Create or update the client record', 'Prepare the checklist, documents and agreement', 'Human review and approval', 'Send the approved pack to the client', 'Track missing information and completion'] },
  { id: 'follow-up', name: 'Client follow-up', area: 'biz-clients', icon: MessagesSquare, desc: 'Find pending conversations and prepare timely, context-aware follow-ups.', approval: 3, steps: ['Identify clients needing follow-up', 'Retrieve earlier conversations and open requests', 'Prepare a contextual follow-up message', 'Human review and approval', 'Send or schedule the message and record it', 'Create a follow-up task if there is no response'] },
  { id: 'lead-capture', name: 'Lead capture & qualification', area: 'biz-sales', icon: Filter, desc: 'Collect new leads, remove duplicates and rank them by service, budget and urgency.', approval: 5, steps: ['Capture leads from connected channels', 'Extract contact details and requirements', 'Check for duplicates', 'Categorize by service, budget and urgency', 'Prepare a personalized response', 'Human review and approval', 'Schedule the next follow-up'] },
  { id: 'proposal', name: 'Sales proposal', area: 'biz-sales', icon: FileChartColumn, desc: 'Collect requirements, estimate project costs and prepare a proposal for review.', approval: 5, steps: ['Gather customer requirements', 'Retrieve service details and pricing', 'Draft the proposal', 'Calculate the estimated project cost', 'Check for missing information', 'Human review and approval', 'Send the approved proposal and track the answer'] },
  { id: 'invoice', name: 'Invoice creation & tracking', area: 'biz-finance', icon: Receipt, desc: 'Prepare invoices from completed work, verify the numbers and follow payment status.', approval: 4, steps: ['Retrieve completed work or billable tasks', 'Collect customer and billing details', 'Prepare the invoice from the template', 'Verify amounts, taxes and due dates', 'Human review and approval', 'Send the invoice', 'Track payment and prepare reminders'] },
  { id: 'meeting', name: 'Meeting management', area: 'biz-meetings', icon: CalendarClock, desc: 'Find a time, prepare the agenda and turn the notes into follow-up tasks.', approval: 3, steps: ['Receive the meeting request', 'Check calendar availability', 'Suggest suitable time slots', 'Human review and approval', 'Send the invitation', 'Prepare an agenda', 'Record notes and create follow-up tasks'] },
  { id: 'inbox', name: 'Email & WhatsApp management', area: 'biz-meetings', icon: Mail, desc: 'Sort incoming messages, surface what is urgent and draft replies for your approval.', approval: 4, steps: ['Review connected communication channels', 'Classify incoming messages', 'Identify urgent requests, leads and tasks', 'Draft replies with business context', 'Human review and approval', 'Send approved responses', 'Record conversations and open actions'] },
  { id: 'tasks', name: 'Business task management', area: 'biz-team', icon: ListTodo, desc: 'Capture tasks with an owner, deadline and priority, then follow progress.', steps: ['Capture tasks from chat or connected apps', 'Extract task, owner, deadline and priority', 'Check for duplicates', 'Create the tasks', 'Track progress and flag overdue work', 'Prepare a completion summary'] },
  { id: 'vendor', name: 'Vendor & supplier management', area: 'biz-operations', icon: Truck, desc: 'Compare quotations, flag gaps and prepare a recommendation before you buy.', approval: 5, steps: ['Capture vendor information', 'Store quotations and supplier documents', 'Compare quotations against requirements', 'Flag missing information or price differences', 'Prepare a recommendation', 'Human review and approval', 'Send the approved purchase request', 'Track delivery and outstanding payments'] },
  { id: 'daily', name: 'Daily business summary', area: 'biz-operations', icon: Sunrise, desc: 'Start the day with meetings, tasks, leads and overdue work in one short summary.', steps: ['Gather today’s meetings, tasks and leads', 'Check outstanding invoices and payments', 'Identify pending client responses', 'Identify overdue work', 'Produce a concise summary'] },
  { id: 'contracts', name: 'Document & contract management', area: 'biz-documents', icon: FileSearch, desc: 'File new documents, extract key terms and watch expiry and renewal dates.', steps: ['Receive the document', 'Extract contents and metadata', 'Categorize and store it', 'Track expiry dates and renewals', 'Flag missing signatures or information', 'Notify the owner'] },
  { id: 'performance', name: 'Business performance report', area: 'biz-reports', icon: ChartColumnIncreasing, desc: 'Combine sales, lead, invoice and task data into a report you can check and share.', approval: 5, steps: ['Pull sales, lead, invoice and task data', 'Validate the period and data completeness', 'Calculate the configured metrics', 'Compare with prior periods', 'Flag unusual changes and draft the report', 'Human review and approval', 'Distribute the approved report'] },
];

type BizArea = { id: Section; tag: string; title: string; desc: string; foot: string; icon: any; img: string; prompts: string[] };
export const BIZ_AREAS: BizArea[] = [
  { id: 'biz-operations', tag: 'Operations', title: 'Business Operations', desc: 'Coordinate the daily work that keeps your business running.', foot: 'Processes & administration', icon: Building2, img: 'photo-1497366754035-f200968a6e72', prompts: ['Summarize my priorities for today', 'Show pending approvals and what needs my review', 'Compare supplier quotations for me'] },
  { id: 'biz-clients', tag: 'Clients', title: 'Clients & Customers', desc: 'Onboard clients, organize records and nurture relationships.', foot: 'Relationships & service', icon: Users, img: 'photo-1556761175-b413da4baf72', prompts: ['Help me onboard a new client', 'Which clients need a follow-up?', 'Draft a welcome message for a new client'] },
  { id: 'biz-sales', tag: 'Sales', title: 'Sales & Follow-ups', desc: 'Capture leads, prepare proposals and keep opportunities moving.', foot: 'Leads & proposals', icon: Handshake, img: 'photo-1551836022-d5d88e9218df', prompts: ['Prepare a sales proposal', 'Prepare a follow-up plan for today', 'Help me qualify a new lead'] },
  { id: 'biz-finance', tag: 'Finance', title: 'Finance & Invoicing', desc: 'Prepare invoices, verify details and track payment status.', foot: 'Billing & payments', icon: Receipt, img: 'photo-1554224155-6726b3ff858f', prompts: ['Help me review outstanding invoices', 'Prepare an invoice for completed work', 'Draft a polite payment reminder'] },
  { id: 'biz-documents', tag: 'Documents', title: 'Documents & Contracts', desc: 'Organize agreements, extract details and monitor renewals.', foot: 'Files & agreements', icon: FileText, img: 'photo-1450101499163-c8848c66ca85', prompts: ['Summarize my most recent document', 'Which contracts need renewal soon?', 'Draft a simple service agreement'] },
  { id: 'biz-team', tag: 'Team', title: 'Team & Tasks', desc: 'Assign work, follow progress and surface overdue tasks.', foot: 'People & delivery', icon: ListChecks, img: 'photo-1521737711867-e3b97375f902', prompts: ['List my open tasks', 'Turn my notes into tasks with deadlines', 'Prepare a weekly team update'] },
  { id: 'biz-meetings', tag: 'Communication', title: 'Meetings & Communication', desc: 'Bring email, WhatsApp and meeting follow-through together.', foot: 'Messages & meetings', icon: CalendarClock, img: 'photo-1516321318423-f06f85e504b3', prompts: ['Prepare an agenda for my next meeting', 'Find urgent messages in my inbox', 'Help me schedule a client meeting'] },
  { id: 'biz-reports', tag: 'Insights', title: 'Reporting & Admin', desc: 'Review business activity and prepare clear performance reports.', foot: 'Summaries & insights', icon: ChartColumnIncreasing, img: 'photo-1460925895917-afdab827c52f', prompts: ['Prepare a weekly business report', 'Compare this week with last week', 'What changed in my business today?'] },
];

export const BIZ_TITLES: Partial<Record<Section, string>> = {
  'biz-overview': 'Small Businesses & Professionals', 'biz-areas': 'Business areas', 'biz-workflows': 'AI workflows',
  ...Object.fromEntries(BIZ_AREAS.map((a) => [a.id, a.title])),
};
export const isBizSection = (s: Section) => s in BIZ_TITLES;

const OPEN_TASK = new Set(['queued', 'running', 'waiting_approval', 'waiting_input', 'scheduled', 'paused']);
const when = (iso?: string) => { const d = new Date(iso || ''); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); };

/* ---------- Clients: live data from the existing leads API ---------- */
// Stage values are the stored ones in re_leads; only the wording is small-business.
type Lead = { id: string; name: string; email: string; phone: string; interest: string; budget: string; source: string; stage: string; lastActivityAt: string };
type LeadStats = { total: number; active: number; stages: Record<string, number> };
const LEAD_STAGES: [string, string, string][] = [['new', 'New', ''], ['qualified', 'Qualified', 'green'], ['follow_up', 'Follow-up', 'amber'], ['viewing', 'Meeting', 'violet'], ['negotiation', 'Proposal', 'amber'], ['won', 'Won', 'green'], ['lost', 'Lost', 'red']];
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';
function relDay(iso: string) { const d = new Date(iso); const days = Math.floor((Date.now() - d.getTime()) / 86400000); return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }

function useLeads() {
  const [leads, setLeads] = useState<Lead[]>([]); const [stats, setStats] = useState<LeadStats | null>(null); const [error, setError] = useState('');
  const load = () => api.get<{ leads: Lead[]; stats: LeadStats }>('/v1/re/leads').then((r) => { setLeads(r.leads); setStats(r.stats); setError(''); }).catch((e) => setError(e?.message || 'Could not load clients'));
  const changeStage = async (l: Lead, stage: string) => { try { await api.patch(`/v1/re/leads/${l.id}`, { stage }); await load(); } catch (e: any) { setError(e?.message || 'Could not update stage'); } };
  useEffect(() => { load(); }, []);
  return { leads, stats, error, load, changeStage };
}

function StageSelect({ lead, onStage }: { lead: Lead; onStage: (l: Lead, stage: string) => void }) {
  const tone = LEAD_STAGES.find((s) => s[0] === lead.stage)?.[2] || '';
  return <select className={`lead-stage pill ${tone}`} aria-label={`Stage for ${lead.name}`} value={lead.stage} onChange={(e) => onStage(lead, e.target.value)}>{LEAD_STAGES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
}

function ClientsPanel() {
  const { leads, stats, error, load, changeStage } = useLeads();
  const blank = { name: '', phone: '', email: '', interest: '', budget: '', source: 'manual', stage: 'new' };
  const [form, setForm] = useState(blank); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const [q, setQ] = useState(''); const [stage, setStage] = useState('all');
  const list = leads.filter((l) => (stage === 'all' || l.stage === stage) && `${l.name} ${l.interest} ${l.phone} ${l.email}`.toLowerCase().includes(q.trim().toLowerCase()));
  const add = async (e: any) => { e.preventDefault(); if (!form.name.trim()) return; setBusy(true); setMsg('');
    try { await api.post('/v1/re/leads', form); setForm(blank); setOpen(false); await load(); } catch (err: any) { setMsg(err?.message || 'Could not save client'); } finally { setBusy(false); } };
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });
  return <>
    <Stats items={[['Active', stats?.active, `${stats?.total ?? 0} total`], ['Need follow-up', stats?.stages.follow_up, 'Waiting on your reply'], ['Meetings', stats?.stages.viewing, 'In conversation'], ['Won', stats?.stages.won, 'Now customers']]} />
    <Panel title="Leads & clients" action={<button className="biz-btn primary" onClick={() => setOpen(!open)}>{open ? 'Close' : <><Plus size={14} /> Add client</>}</button>}>
      {open && <form className="re-lead-form" onSubmit={add}>
        <input required placeholder="Full name or company *" aria-label="Full name" value={form.name} onChange={set('name')} />
        <input placeholder="Phone" aria-label="Phone" value={form.phone} onChange={set('phone')} />
        <input type="email" placeholder="Email" aria-label="Email" value={form.email} onChange={set('email')} />
        <input placeholder="Service needed" aria-label="Service needed" value={form.interest} onChange={set('interest')} />
        <input placeholder="Budget" aria-label="Budget" value={form.budget} onChange={set('budget')} />
        <select aria-label="Source" value={form.source} onChange={set('source')}>{['manual', 'website', 'referral', 'email', 'whatsapp', 'walk-in', 'social'].map((v) => <option key={v} value={v}>{v}</option>)}</select>
        <select aria-label="Stage" value={form.stage} onChange={set('stage')}>{LEAD_STAGES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        <button className="biz-btn primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save client'}</button>
      </form>}
      <div className="re-prop-toolbar">
        <div className="re-prop-filters" role="group" aria-label="Filter by stage">{[['all', 'All'], ...LEAD_STAGES].map(([v, t]) => <button key={v} aria-pressed={stage === v} className={`re-tab ${stage === v ? 'active' : ''}`} onClick={() => setStage(v)}>{t}{v !== 'all' && stats ? ` · ${stats.stages[v] || 0}` : ''}</button>)}</div>
        <input className="re-prop-search" type="search" placeholder="Search name, phone or service" aria-label="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ErrorNotice error={error || msg} />
      {list.length ? <table className="lead-table"><thead><tr><th>Client</th><th>Service</th><th>Stage</th><th>Last activity</th></tr></thead><tbody>
        {list.map((l) => <tr key={l.id}>
          <td><div className="lead-person"><div className="mini-avatar">{initials(l.name)}</div><div><strong>{l.name}</strong>{(l.phone || l.email) && <div className="lead-sub">{l.phone || l.email}</div>}</div></div></td>
          <td>{l.interest || '—'}{l.budget && <div className="lead-sub">{l.budget}</div>}</td>
          <td><StageSelect lead={l} onStage={changeStage} /></td>
          <td>{relDay(l.lastActivityAt)}</td></tr>)}
      </tbody></table> : <div className="re-prop-empty">{leads.length ? 'No clients match this filter.' : 'No clients yet. Add your first one to start tracking follow-ups.'}</div>}
    </Panel>
  </>;
}

function SalesPanel({ onTab }: { onTab: (s: Section) => void }) {
  const { leads, error, changeStage } = useLeads();
  return <Panel title="Sales pipeline" action={<button className="biz-link" onClick={() => onTab('biz-clients')}>Manage clients <ArrowRight size={13} /></button>}>
    <ErrorNotice error={error} />
    <div className="biz-pipeline">{LEAD_STAGES.filter(([v]) => v !== 'lost').map(([v, label]) => { const items = leads.filter((l) => l.stage === v); return <section key={v} className="biz-pipe-col" aria-label={label}>
      <header>{label}<span>{items.length}</span></header>
      {items.map((l) => <div key={l.id} className="biz-pipe-card"><strong>{l.name}</strong><small>{[l.interest, l.budget].filter(Boolean).join(' · ') || 'No details yet'}</small><StageSelect lead={l} onStage={changeStage} /></div>)}
    </section>; })}</div>
  </Panel>;
}

/* ---------- Client messages: WhatsApp, SMS, Telegram, calls and CRM ---------- */
export const CHANNEL_NAME: Record<string, string> = { whatsapp: 'WhatsApp', sms: 'SMS', telegram: 'Telegram', call: 'Phone call', crm: 'CRM update' };
type ClientMessage = { id: string; direction: 'in' | 'out'; channel: string; leadId: string; client: string; body: string; status: string; at: string };
type ChannelsInfo = { enabled: boolean; channels: Record<string, boolean>; messages: ClientMessage[] };

function MessagesPanel() {
  const { workspace, open } = useStore();
  const [info, setInfo] = useState<ChannelsInfo | null>(null); const [error, setError] = useState(''); const [to, setTo] = useState<Partial<ClientMessage> | null>(null);
  const load = () => api.get<ChannelsInfo>('/v1/channels').then((r) => { setInfo(r); setError(''); }).catch((e) => setError(e?.message || 'Could not load messages'));
  // Reload when an approval is decided, and every 15s so replies appear while the page is open.
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t); }, [workspace.actions]);
  const openMessage = (m: ClientMessage) => { const a = workspace.actions.find((x) => x.id === m.id); if (m.direction === 'in') setTo(m); else if (a) open({ type: 'review', action: a }); };
  return <Panel title="Client messages" action={<button className="biz-btn primary" onClick={() => setTo({})}><Plus size={14} /> New message</button>}>
    <ErrorNotice error={error} />
    <Rows icon={MessagesSquare} rows={(info?.messages || []).slice(0, 8).map((m) => ({ id: m.id, title: `${m.direction === 'in' ? 'From' : 'To'} ${m.client} · ${CHANNEL_NAME[m.channel]}`, detail: m.body, meta: m.direction === 'in' ? when(m.at) : statusLabel(m.status), onClick: () => openMessage(m) }))} empty="WhatsApp, SMS and Telegram messages with your clients appear here." />
    {to && info && <ContactSheet info={info} start={to} onClose={() => setTo(null)} />}
  </Panel>;
}

function ContactSheet({ info, start, onClose }: { info: ChannelsInfo; start: Partial<ClientMessage>; onClose: () => void }) {
  const { open, workspace, notify, refreshActions } = useStore();
  const { leads, error: leadsError } = useLeads();
  const ready = Object.keys(CHANNEL_NAME).filter((k) => info.channels[k]);
  const [client, setClient] = useState(start.leadId || ''); const [via, setVia] = useState(ready.includes(start.channel || '') ? start.channel! : ready[0] || '');
  const [body, setBody] = useState(''); const [ring, setRing] = useState(() => localStorage.getItem('helm.ringPhone') || ''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const thread = info.messages.filter((m) => m.leadId === client).slice(0, 5).reverse();
  const isMessage = via !== 'call' && via !== 'crm';
  const submit = async (e: any) => { e.preventDefault(); setBusy(true); setError('');
    try {
      const { action } = await api.post<any>('/v1/channels/contact', { client, via, ...(isMessage ? { body } : {}), ...(via === 'call' ? { ring } : {}) });
      if (via === 'call') localStorage.setItem('helm.ringPhone', ring);
      await refreshActions(); const full = await api.get<any>(`/v1/actions/${action.id}`); onClose(); open({ type: 'review', action: full.action });
    } catch (err: any) { setError(err?.message || 'Could not prepare it'); setBusy(false); } };
  const copyLink = async () => { setError(''); try { const { url } = await api.get<any>(`/v1/channels/telegram-link/${client}`); if (!url) throw new Error('Add TELEGRAM_BOT_USERNAME to the API settings first.'); await navigator.clipboard.writeText(url); notify('Telegram link copied. Send it to your client.'); } catch (err: any) { setError(err?.message || 'Could not copy the link'); } };
  if (!ready.length) return <Sheet title="Client messages" subtitle="No channel is connected yet." onClose={onClose}><p className="muted">{info.enabled ? 'Add your WhatsApp, Twilio, Telegram or CRM keys to the API settings, then restart Helm.' : 'Set CHANNELS_OWNER_EMAIL to your sign-in email in the API settings, add your WhatsApp, Twilio, Telegram or CRM keys, then restart Helm.'}</p></Sheet>;
  return <Sheet title={start.leadId ? `Reply to ${start.client}` : 'Contact a client'} subtitle="You approve it on the next screen before anything is sent." onClose={onClose}>
    <form className="stack" onSubmit={submit}>
      <div className="field"><label htmlFor="contact-client">Client</label><select className="input" id="contact-client" required value={client} onChange={(e) => setClient(e.target.value)}><option value="">Choose a client</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.name}{l.phone ? ` · ${l.phone}` : ''}</option>)}</select></div>
      <div className="field"><label htmlFor="contact-via">Channel</label><select className="input" id="contact-via" value={via} onChange={(e) => setVia(e.target.value)}>{ready.map((k) => <option key={k} value={k}>{CHANNEL_NAME[k]}</option>)}</select></div>
      {thread.map((m) => <div key={m.id} className="small"><strong>{m.direction === 'in' ? m.client : 'You'}:</strong> {m.body} <span className="muted">· {when(m.at)}</span></div>)}
      {isMessage && <div className="field"><label htmlFor="contact-body">Message</label><textarea className="input" id="contact-body" required rows={4} maxLength={via === 'sms' ? 1600 : 4096} value={body} onChange={(e) => setBody(e.target.value)} /></div>}
      {via === 'call' && <div className="field"><label htmlFor="contact-ring">Your phone (rings first)</label><input className="input" id="contact-ring" required type="tel" placeholder="+971501234567" value={ring} onChange={(e) => setRing(e.target.value)} /></div>}
      {via === 'crm' && <p className="muted">Sends this client’s name, contact details, service and stage to your CRM.</p>}
      <ErrorNotice error={error || leadsError} />
      <div className="row wrap"><button className="biz-btn primary" type="submit" disabled={busy}><ShieldCheck size={14} /> Review and approve</button>{via === 'telegram' && client && <button className="biz-btn" type="button" onClick={copyLink}>Copy Telegram link</button>}</div>
    </form>
  </Sheet>;
}

/* ---------- Building blocks ---------- */
function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="re-card biz-panel"><div className="biz-panel-head"><h3>{title}</h3>{action}</div>{children}</section>;
}
function Stats({ items }: { items: [string, number | undefined, string][] }) {
  return <div className="biz-stats">{items.map(([label, value, foot]) => <div key={label} className="re-card biz-stat"><span>{label}</span><b>{value ?? '—'}</b><small>{foot}</small></div>)}</div>;
}
type Row = { id: string; title: string; detail?: string; meta?: string; onClick?: () => void };
function Rows({ icon: Icon, rows, empty }: { icon: any; rows: Row[]; empty: string }) {
  if (!rows.length) return <div className="re-prop-empty">{empty}</div>;
  return <div className="biz-rows">{rows.map((r) => <button key={r.id} className="biz-row" onClick={r.onClick} disabled={!r.onClick}><span className="biz-row-icon"><Icon size={16} /></span><span className="biz-row-copy"><strong>{r.title}</strong>{r.detail && <small>{r.detail}</small>}</span>{r.meta && <span className="pill">{r.meta}</span>}</button>)}</div>;
}
function Head({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return <div className="biz-head"><div><h2>{title}</h2><p>{text}</p></div>{action}</div>;
}
function AreaImage({ area }: { area: BizArea }) {
  const [broken, setBroken] = useState(false); const Icon = area.icon;
  return <div className="biz-cat-image"><span className="biz-cat-number">{String(BIZ_AREAS.indexOf(area) + 1).padStart(2, '0')} / {area.tag.toUpperCase()}</span>
    {broken ? <Icon size={34} strokeWidth={1.4} aria-hidden /> : <img src={`https://images.unsplash.com/${area.img}?auto=format&fit=crop&w=900&q=85`} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />}</div>;
}
function AreaGrid({ onTab }: { onTab: (s: Section) => void }) {
  return <div className="biz-cat-grid">{BIZ_AREAS.map((a) => <button key={a.id} className="biz-cat" onClick={() => onTab(a.id)}>
    <AreaImage area={a} />
    <span className="biz-cat-body"><span className="biz-cat-title">{a.title}<ArrowUpRight size={14} /></span><span className="biz-cat-desc">{a.desc}</span><span className="biz-cat-foot"><span>{a.foot}</span><b>Explore</b></span></span>
  </button>)}</div>;
}
function WorkflowGrid({ items, onView }: { items: BizWorkflow[]; onView: (w: BizWorkflow) => void }) {
  return <div className="biz-wf-grid">{items.map((w) => <article key={w.id} className="biz-wf">
    <div className="biz-wf-top"><span className="biz-wf-icon"><w.icon size={18} /></span><span className="pill green">Ready to set up</span></div>
    <h3>{w.name}</h3><p>{w.desc}</p>
    <div className="biz-wf-bottom"><small>{w.steps.length} steps · {BIZ_AREAS.find((a) => a.id === w.area)!.tag}</small><button className="biz-link" aria-label={`View workflow ${w.name}`} onClick={() => onView(w)}>View workflow <ArrowUpRight size={13} /></button></div>
  </article>)}</div>;
}
function StepList({ w }: { w: BizWorkflow }) {
  return <ol className="biz-steps">{w.steps.map((s, i) => <li key={s} className={i === w.approval ? 'approval' : ''}><span>{String(i + 1).padStart(2, '0')}</span><strong>{s}</strong></li>)}</ol>;
}

// Steps become tasks and the review step becomes the runner's approval gate, so the saved playbook runs as is
// and each step can be swapped for a browser, desktop or mail action in the builder.
export function workflowToPlaybook(w: BizWorkflow) {
  return { name: w.name, description: w.desc, steps: w.steps.map((title, i) => ({
    id: `step_${i + 1}`, title, dependsOn: i ? [`step_${i}`] : [],
    ...(i === w.approval ? { kind: 'approval', inputs: { reason: `Review before continuing: ${w.name}` } } : { kind: 'api', inputs: { tool: 'create_task', input: { title: `${w.name}: ${title}` } } }),
  })) };
}
function WorkflowSheet({ w, onClose, onAsk }: { w: BizWorkflow; onClose: () => void; onAsk: (t: string) => void }) {
  const { navigate, notify } = useStore();
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const save = async () => { setBusy(true); setError('');
    try {
      const draft = workflowToPlaybook(w); const { playbooks } = await api.get<any>('/v1/playbooks');
      const exists = playbooks.some((p: any) => playbookKey(p.name, p.latest?.steps) === playbookKey(draft.name, draft.steps));
      if (!exists) await api.post('/v1/playbooks', draft);
      notify(exists ? `${w.name} is already in Playbooks.` : `${w.name} saved to Playbooks.`); onClose(); navigate('workflow'); } catch (e: any) { setError(e?.message || 'Could not save the playbook'); setBusy(false); } };
  return <Sheet title={w.name} subtitle={w.desc} onClose={onClose}>
    <StepList w={w} />
    <p className="muted" style={{ margin: '14px 0' }}>{w.approval === undefined ? 'This workflow stays inside your workspace.' : 'Nothing is sent outside your workspace until you approve it.'}</p>
    <ErrorNotice error={error} />
    <div className="row wrap"><Btn primary icon={Sparkles} onClick={() => { onClose(); onAsk(`Help me run the "${w.name}" workflow for my business. Steps: ${w.steps.join('; ')}. Ask me for any missing details first${w.approval === undefined ? '' : ', and get my approval before anything is sent externally'}.`); }}>Run with assistant</Btn><Btn disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save as playbook'}</Btn></div>
  </Sheet>;
}

/* ---------- Screens ---------- */
type ScreenProps = { onTab: (s: Section) => void; onAsk: (text?: string) => void; onTool: (tool: 'computer' | 'browser') => void };

function Overview({ onTab, onAsk, onTool, onView }: ScreenProps & { onView: (w: BizWorkflow) => void }) {
  const { workspace, agent } = useStore();
  const featured = BIZ_WORKFLOWS[0];
  const approvals = workspace.actions.filter((a) => a.status === 'awaiting_review').length;
  const openTasks = agent.tasks.filter((t) => OPEN_TASK.has(t.status)).length;
  const connected = workspace.connections.filter((c) => c.status === 'connected').length;
  return <>
    <div className="biz-hero">
      <div className="biz-hero-copy">
        <div className="biz-eyebrow">Your business, moving smoothly</div>
        <h1>Less busywork.<br />More room to grow.</h1>
        <p>Bring your clients, operations and everyday tools together. Your AI assistant helps keep work moving, with you in control.</p>
        <div className="row wrap"><button className="biz-btn primary" onClick={() => onAsk()}><Sparkles size={14} /> Start with AI</button><button className="biz-btn" onClick={() => onTab('biz-workflows')}>Explore workflows <ArrowUpRight size={13} /></button></div>
        <div className="biz-hero-art" aria-hidden><div className="biz-art-window"><i /><i /><i /><div className="biz-art-chart">{[36, 62, 48, 85, 68, 100].map((h) => <span key={h} style={{ height: `${h}%` }} />)}</div></div></div>
      </div>
      <div className="biz-hero-side">
        <div><div className="biz-eyebrow">Meet your AI assistant</div><h2>A capable partner for the work behind your business.</h2><p>Research, prepare, organize and take action across connected apps, while keeping important decisions with you.</p></div>
        <div className="biz-hero-foot"><span>Human approval stays in control</span><button className="biz-btn" onClick={() => onAsk()}>Talk to assistant <ArrowUpRight size={13} /></button></div>
      </div>
    </div>

    <section className="biz-section"><Head title="Your work tools" text="Use your computer and browser as part of the same AI-assisted workspace." />
      <div className="biz-tools">
        <button className="biz-tool" onClick={() => onTool('computer')}><span className="biz-tool-icon"><Monitor size={21} /></span><span className="biz-row-copy"><strong>Computer</strong><small>Work with desktop apps, files and live sessions.</small></span><ArrowUpRight size={16} /></button>
        <button className="biz-tool" onClick={() => onTool('browser')}><span className="biz-tool-icon"><Globe size={21} /></span><span className="biz-row-copy"><strong>Browser</strong><small>Navigate websites, research and complete web tasks.</small></span><ArrowUpRight size={16} /></button>
      </div>
    </section>

    <section className="biz-section"><Head title="Everything your business needs" text="Eight focused areas to keep everyday work organized." action={<button className="biz-link" onClick={() => onTab('biz-areas')}>All business areas <ArrowRight size={13} /></button>} /><AreaGrid onTab={onTab} /></section>

    <section className="biz-section"><Head title="AI workflows" text="Repeatable processes your assistant can prepare and run across connected apps." action={<button className="biz-link" onClick={() => onTab('biz-workflows')}>Browse all {BIZ_WORKFLOWS.length} <ArrowRight size={13} /></button>} />
      <WorkflowGrid items={[BIZ_WORKFLOWS[0], BIZ_WORKFLOWS[1], BIZ_WORKFLOWS[3]]} onView={onView} /></section>

    <section className="biz-section"><Head title="Featured workflow" text="A practical example of AI assistance with human approval built in." />
      <div className="biz-featured"><div className="biz-featured-copy"><div className="biz-eyebrow">Client management</div><h3>From first enquiry<br />to a welcomed client.</h3><p>Your assistant gathers the details, prepares the onboarding work and keeps track of what’s missing. You review before anything is sent externally.</p><button className="biz-btn primary" onClick={() => onView(featured)}>Explore this workflow <ArrowUpRight size={13} /></button><div className="biz-featured-meta"><span><ListChecks size={13} /> {featured.steps.length} clear steps</span><span><ShieldCheck size={13} /> Approval required</span></div></div><StepList w={featured} /></div>
    </section>

    <section className="biz-section"><Head title="Keep work moving" text="Useful places to pick up where you left off." action={<button className="biz-link" onClick={() => onTab('activity')}>Open activity <ArrowRight size={13} /></button>} />
      <div className="biz-strip">
        <button className="biz-tool" onClick={() => onTab('activity')}><span className="biz-row-icon"><Clock3 size={16} /></span><span className="biz-row-copy"><strong>Pending approvals</strong><small>{approvals ? `${approvals} waiting for your review` : 'Nothing waiting'}</small></span></button>
        <button className="biz-tool" onClick={() => onTab('tasks')}><span className="biz-row-icon"><ListTodo size={16} /></span><span className="biz-row-copy"><strong>Tasks & follow-ups</strong><small>{openTasks ? `${openTasks} open` : 'No open tasks'}</small></span></button>
        <button className="biz-tool" onClick={() => onTab('apps')}><span className="biz-row-icon"><Plug size={16} /></span><span className="biz-row-copy"><strong>Connected apps</strong><small>{connected ? `${connected} connected` : 'Connect your first app'}</small></span></button>
      </div>
    </section>
  </>;
}

function AreaLive({ id, onTab }: { id: Section; onTab: (s: Section) => void }) {
  const { workspace: w, agent, open } = useStore();
  const link = (label: string, s: Section) => <button className="biz-link" onClick={() => onTab(s)}>{label} <ArrowRight size={13} /></button>;
  const fileRow = (f: any): Row => ({ id: f.id, title: f.name, detail: (f.businessClassification?.label && f.businessClassification.label !== 'unknown' ? f.businessClassification.label : f.source || f.mimeType || 'Document').replace(/_/g, ' '), meta: String(f.processing?.status || 'ready').replace(/_/g, ' '), onClick: () => open({ type: 'file', file: f }) });
  const openTasks = agent.tasks.filter((t) => OPEN_TASK.has(t.status));
  const approvals = w.actions.filter((a) => a.status === 'awaiting_review');
  if (id === 'biz-clients') return <ClientsPanel />;
  if (id === 'biz-sales') return <SalesPanel onTab={onTab} />;
  if (id === 'biz-operations') return <>
    <Panel title="Waiting for your approval" action={link('Open activity', 'activity')}><Rows icon={ShieldCheck} rows={approvals.map((a) => ({ id: a.id, title: a.title, detail: a.kind, meta: 'Review', onClick: () => open({ type: 'review', action: a }) }))} empty="Nothing is waiting for approval." /></Panel>
    <Panel title="Recent activity"><Rows icon={Activity} rows={w.activity.slice(0, 6).map((a) => ({ id: a.id, title: a.title, detail: a.detail, meta: when(a.date) }))} empty="Activity from you and your assistant appears here." /></Panel>
  </>;
  if (id === 'biz-finance') { const docs = w.files.filter((f) => !['', 'unknown'].includes(f.businessClassification?.label || '')); return <Panel title="Invoices & financial documents" action={link('Upload in Library', 'library')}><Rows icon={Receipt} rows={docs.map(fileRow)} empty="Upload an invoice, bank statement or ledger in Library. Helm recognizes it and lists it here." /></Panel>; }
  if (id === 'biz-documents') return <Panel title="Recent documents" action={link('Open Library', 'library')}><Rows icon={FileText} rows={w.files.slice(0, 8).map(fileRow)} empty="No documents yet. Upload contracts and files in Library." /></Panel>;
  if (id === 'biz-team') return <Panel title="Open tasks" action={<button className="biz-btn primary" onClick={() => open({ type: 'delegate' })}><Plus size={14} /> New task</button>}><Rows icon={ListTodo} rows={openTasks.slice(0, 10).map((t) => ({ id: t.id, title: t.title, detail: when(t.updatedAt), meta: statusLabel(t.status), onClick: () => open({ type: 'task', taskId: t.id }) }))} empty="No open tasks. Create one or ask your assistant to plan the work." /></Panel>;
  if (id === 'biz-meetings') { const now = Date.now(); const events = w.events.filter((e) => new Date(e.end || e.start).getTime() >= now).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 6); return <>
    <Panel title="Upcoming meetings" action={link('Open calendar', 'calendar')}><Rows icon={CalendarClock} rows={events.map((e) => ({ id: e.id, title: e.title || 'Untitled event', detail: e.location || e.description, meta: when(e.start), onClick: () => open({ type: 'event', event: e }) }))} empty="No upcoming meetings. Connect Google Calendar in Apps to sync them." /></Panel>
    <MessagesPanel />
    <Panel title="Latest messages" action={link('Open mail', 'mail')}><Rows icon={Mail} rows={w.mail.slice(0, 6).map((m) => ({ id: m.id, title: m.subject || '(no subject)', detail: m.sender || m.from, meta: m.unread ? 'Unread' : when(m.date), onClick: () => open({ type: 'mail', mail: m }) }))} empty="No messages yet. Connect Gmail in Apps to sync your inbox." /></Panel>
  </>; }
  return <ReportsPanel openTasks={openTasks.length} doneTasks={agent.tasks.filter((t) => t.status === 'succeeded').length} approvals={approvals.length} files={w.files} />;
}
function ReportsPanel({ openTasks, doneTasks, approvals, files }: any) {
  const { leads, stats, error } = useLeads();
  const closed = (stats?.stages.won || 0) + (stats?.stages.lost || 0);
  return <><ErrorNotice error={error} />
    <Stats items={[['Active clients & leads', stats?.active, `${leads.length} on record`], ['Won', stats?.stages.won, closed ? `${Math.round(((stats?.stages.won || 0) / closed) * 100)}% of closed leads` : 'No closed leads yet'], ['Open tasks', openTasks, `${doneTasks} completed`], ['Documents', files.length, `${approvals} approvals waiting`]]} />
    <Panel title="Pipeline by stage"><div className="biz-bars">{LEAD_STAGES.map(([v, label]) => { const n = stats?.stages[v] || 0; return <div key={v}><span>{label}</span><i><b style={{ width: `${leads.length ? (n / leads.length) * 100 : 0}%` }} /></i><em>{n}</em></div>; })}</div></Panel>
  </>;
}

function AreaScreen({ area, onTab, onAsk, onView }: ScreenProps & { area: BizArea; onView: (w: BizWorkflow) => void }) {
  return <>
    <Head title={area.title} text={area.desc} action={<button className="biz-btn primary" onClick={() => onAsk()}><Sparkles size={14} /> Ask your assistant</button>} />
    <nav className="re-tabs" aria-label="Business areas">{BIZ_AREAS.map((a) => <button key={a.id} className={`re-tab ${a.id === area.id ? 'active' : ''}`} aria-current={a.id === area.id ? 'page' : undefined} onClick={() => onTab(a.id)}>{a.title}</button>)}</nav>
    <div className="biz-live"><AreaLive id={area.id} onTab={onTab} /></div>
    <section className="biz-section"><Head title="Ask your assistant" text="Start with a common request." /><div className="biz-prompts">{area.prompts.map((p) => <button key={p} onClick={() => onAsk(p)}><Sparkles size={14} />{p}<ArrowUpRight size={13} /></button>)}</div></section>
    <section className="biz-section"><Head title="Workflows for this area" text="Set one up as a playbook or run it with your assistant." /><WorkflowGrid items={BIZ_WORKFLOWS.filter((w) => w.area === area.id)} onView={onView} /></section>
  </>;
}

export function BusinessScreen({ tab, ...props }: ScreenProps & { tab: Section }) {
  const [viewing, setViewing] = useState<BizWorkflow | null>(null);
  const area = BIZ_AREAS.find((a) => a.id === tab);
  return <div className="re-shell re-proto biz">
    {tab === 'biz-overview' && <Overview {...props} onView={setViewing} />}
    {tab === 'biz-areas' && <><Head title="Everything your business needs" text="Eight focused areas to keep everyday work organized." /><AreaGrid onTab={props.onTab} /></>}
    {tab === 'biz-workflows' && <><Head title="AI workflows" text="Repeatable processes your assistant can prepare and run across connected apps." action={<button className="biz-btn" onClick={() => props.onTab('workflow')}><BriefcaseBusiness size={14} /> Open Playbooks</button>} /><WorkflowGrid items={BIZ_WORKFLOWS} onView={setViewing} /></>}
    {area && <AreaScreen key={area.id} area={area} {...props} onView={setViewing} />}
    {viewing && <WorkflowSheet w={viewing} onClose={() => setViewing(null)} onAsk={props.onAsk} />}
  </div>;
}

/* ---------- Workspace search (existing GET /v1/search) ---------- */
export function SearchSheet({ onClose, onThread }: { onClose: () => void; onThread: (id: string) => void }) {
  const { workspace, open, navigate } = useStore();
  const [q, setQ] = useState(''); const [res, setRes] = useState<any>(null); const [error, setError] = useState('');
  useEffect(() => {
    const text = q.trim(); if (!text) { setRes(null); setError(''); return; }
    let stale = false;
    const t = setTimeout(() => { api.get<any>(`/v1/search?q=${encodeURIComponent(text)}`).then((r) => { if (!stale) { setRes(r.results); setError(''); } }).catch((e) => { if (!stale) setError(e?.message || 'Search failed'); }); }, 250);
    return () => { stale = true; clearTimeout(t); };
  }, [q]);
  const rows = useMemo<Row[]>(() => {
    if (!res) return [];
    const go = (fn: () => void) => () => { onClose(); fn(); };
    const openOr = (type: 'file' | 'mail', list: any[], id: string, fallback: Section) => go(() => { const hit = list.find((x) => x.id === id); if (hit) open({ type, [type]: hit } as any); else navigate(fallback); });
    return [
      ...res.tasks.map((t) => ({ id: t.id, title: t.title, meta: 'Task', onClick: go(() => open({ type: 'task', taskId: t.id })) })),
      ...res.files.map((f) => ({ id: f.id, title: f.name, detail: f.folder, meta: 'File', onClick: openOr('file', workspace.files, f.id, 'library') })),
      ...res.mail.map((m) => ({ id: m.id, title: m.subject, detail: m.from, meta: 'Mail', onClick: openOr('mail', workspace.mail, m.id, 'mail') })),
      ...res.messages.map((m) => ({ id: m.id, title: m.text, detail: m.threadName, meta: 'Chat', onClick: go(() => onThread(m.threadId)) })),
      ...res.goals.map((g) => ({ id: g.id, title: g.title, meta: 'Goal', onClick: go(() => navigate('goals')) })),
      ...res.ideas.map((i) => ({ id: i.id, title: i.title, meta: 'Idea', onClick: go(() => navigate('ideas')) })),
      ...res.activity.map((a) => ({ id: a.id, title: a.title, detail: a.detail, meta: 'Activity', onClick: go(() => navigate('activity')) })),
    ];
  }, [res]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Sheet title="Search your workspace" subtitle="Tasks, files, mail, chats, goals and activity" onClose={onClose}>
    <input className="input" type="search" autoFocus aria-label="Search your workspace" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
    <ErrorNotice error={error} />
    {res && <div className="biz" style={{ marginTop: 12 }}><Rows icon={Search} rows={rows} empty={`Nothing found for “${q.trim()}”.`} /></div>}
  </Sheet>;
}
