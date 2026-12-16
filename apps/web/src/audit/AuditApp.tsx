// @ts-nocheck
// Audit Associate UI — React port of Docs design "AI_Audit_Associate_Design.html".
// Markup/classes follow the design 1:1 (classes prefixed `aa-`, see audit.css).
// Pages with a Helm backend are wired to the store; pages without one keep the design's sample rows.
// Revert to the previous UI: add ?ui=classic to the URL (see Root.tsx).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { api } from '../api';
import { CardView } from '../Chat';
import { AssistantMarkdown } from '../markdown';
import { Details } from '../Details';
import AppShell from '../App';
// Tools group: existing Helm screens embedded in the design shell (added on user request).
import { CalendarScreen, ComputerScreen, MailScreen } from '../Screens';
import { AppsScreen } from '../AgentScreens';
import PlaybooksScreen from '../PlaybooksScreen';
import './audit.css';

type Page = 'dashboard' | 'clients' | 'engagements' | 'assistant' | 'evidence' | 'investigations' | 'findings' | 'working' | 'reviews' | 'reports' | 'computer' | 'browser' | 'mail' | 'calendar' | 'workflows' | 'apps';

const I = {
  dashboard: <svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/></svg>,
  clients: <svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6m3-3h-6"/></svg>,
  engagements: <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>,
  assistant: <svg viewBox="0 0 24 24"><path d="M12 3a8 8 0 0 0-8 8v6a2 2 0 0 0 2 2h2v-7H5m14 0h-3v7h2a2 2 0 0 0 2-2v-6a8 8 0 0 0-8-8Z"/><path d="M9 21h6"/></svg>,
  evidence: <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg>,
  investigations: <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4M11 7v4l3 2"/></svg>,
  findings: <svg viewBox="0 0 24 24"><path d="M12 3 2.8 19a1.5 1.5 0 0 0 1.3 2.2h15.8a1.5 1.5 0 0 0 1.3-2.2L12 3Z"/><path d="M12 9v5m0 3h.01"/></svg>,
  working: <svg viewBox="0 0 24 24"><path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5"/></svg>,
  reviews: <svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="10"/></svg>,
  reports: <svg viewBox="0 0 24 24"><path d="M4 19V5m0 14h17M8 15l3-4 3 2 5-7"/></svg>,
  computer: <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>,
  browser: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>,
  mail: <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>,
  calendar: <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h3"/></svg>,
  workflows: <svg viewBox="0 0 24 24"><rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="15" y="15" width="6" height="6" rx="1.5"/><path d="M9 6h5a3 3 0 0 1 3 3v6"/></svg>,
  apps: <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M17.5 14v7M14 17.5h7"/></svg>,
  help: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.5 1.5c-1.1 1-2.1 1.2-2.1 3M12 17h.01"/></svg>,
  bell: <svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>,
  send: <svg viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/></svg>,
  stop: <svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>,
  search: <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>,
  doc: <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></svg>,
  cal: <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 10h18"/></svg>,
  warn: <svg viewBox="0 0 24 24"><path d="M12 3 2.8 19a1.5 1.5 0 0 0 1.3 2.2h15.8a1.5 1.5 0 0 0 1.3-2.2L12 3Z"/><path d="M12 9v5m0 3h.01"/></svg>,
  check: <svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="10"/></svg>,
};

const NAV: { id: Page; label: string; group?: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'clients', label: 'Clients' },
  { id: 'engagements', label: 'Engagements' },
  { id: 'assistant', label: 'AI Audit Assistant' },
  { id: 'evidence', label: 'Evidence Room', group: 'Audit operations' },
  { id: 'investigations', label: 'Investigations' },
  { id: 'findings', label: 'Findings' },
  { id: 'working', label: 'Working Papers' },
  { id: 'reviews', label: 'Reviews & Approvals' },
  { id: 'reports', label: 'Reports' },
  { id: 'computer', label: 'Computer', group: 'Tools' },
  { id: 'browser', label: 'Browser' },
  { id: 'mail', label: 'Mail' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'apps', label: 'Apps & Connectors' },
];
const TOOLS: Partial<Record<Page, { eyebrow: string; sub: string; Screen: any }>> = {
  computer: { eyebrow: 'Agent workspace', sub: 'Live desktop your AI associate works on. Take control at any time.', Screen: ComputerScreen },
  browser: { eyebrow: 'Agent workspace', sub: 'Browser sessions opened by you or your AI associate.', Screen: ComputerScreen },
  mail: { eyebrow: 'Connected tools', sub: 'Client correspondence from your connected mailbox.', Screen: MailScreen },
  calendar: { eyebrow: 'Connected tools', sub: 'Engagement meetings and compliance deadlines.', Screen: CalendarScreen },
  workflows: { eyebrow: 'Automation', sub: 'Repeatable audit workflows with human approval.', Screen: PlaybooksScreen },
  apps: { eyebrow: 'Connected tools', sub: 'Connect Gmail, Google Calendar and your computer.', Screen: AppsScreen },
};

// ---- Sample rows from the design (no Helm backend for these entities yet) ----
// Display labels/tones for audit record statuses (API values from /v1/audit).
const CLIENT_STATUS: Record<string, [string, string]> = { active: ['Active', 'green'], on_hold: ['On hold', 'amber'] };
const ENG_STATUS: Record<string, [string, string]> = { on_track: ['On track', 'green'], in_review: ['In review', 'amber'], in_progress: ['In progress', 'blue'], completed: ['Completed', 'green'] };
const FINDING_STATUS: Record<string, string> = { awaiting: 'Awaiting review', investigate: 'Investigate', accepted: 'Accepted' };

// Loads/saves audit records (Tax & Auditing WS-1 API).
// Static preview build (VITE_PREVIEW=1, no API reachable): design sample rows, edits kept in memory only.
const PREVIEW = import.meta.env.VITE_PREVIEW === '1';
const DEMO = (() => {
  const t = new Date().toISOString();
  const c = (id, name, industry, taxId, status = 'active') => ({ id, name, industry, taxId, status, engagements: 1, createdAt: t, updatedAt: t });
  const e = (id, clientId, clientName, name, type, period, assignedTo, progress, status) => ({ id, clientId, clientName, name, type, period, assignedTo, progress, status, createdAt: t, updatedAt: t });
  const f = (id, clientName, severity, title, description, meta) => ({ id, clientName, severity, title, description, meta, status: 'awaiting', source: 'ai', createdAt: t, updatedAt: t });
  return {
    clients: [c('c1', 'Riverview Steel Pvt. Ltd.', 'Manufacturing', 'AABCR4821K'), c('c2', 'Greenfield Pharma Ltd.', 'Pharmaceuticals', 'AAACG1902P'), c('c3', 'Atlas Trading Co.', 'Trading', 'ABKFA8831D'), c('c4', 'Meadow Projects LLP', 'Construction', 'AAYFM2910L'), c('c5', 'Bluepeak Logistics Pvt. Ltd.', 'Logistics', 'AAFCB7318Q', 'on_hold')],
    engagements: [e('e1', 'c1', 'Riverview Steel Pvt. Ltd.', 'Statutory Audit', 'Statutory', 'FY 2025–26', 'Arjun Mehta', 78, 'on_track'), e('e2', 'c2', 'Greenfield Pharma Ltd.', 'Statutory Audit', 'Statutory', 'FY 2025–26', 'Priya Shah', 54, 'in_review'), e('e3', 'c3', 'Atlas Trading Co.', 'Tax Audit', 'Tax audit', 'FY 2025–26', 'Arjun Mehta', 32, 'in_progress'), e('e4', 'c4', 'Meadow Projects LLP', 'Internal Audit', 'Internal', 'Q3 FY 2025–26', 'Neha Rao', 91, 'on_track')],
    findings: [f('f1', 'Riverview Steel', 'high', 'Possible duplicate invoice — INV-2025-184', 'Two purchase register entries appear to reference the same vendor invoice number and date. Confirm whether this is a duplicate posting or a valid split entry.', { vendor: 'Apex Industrial Supplies', amount: '84,500', evidence: 'Invoice PDF · Page 4' }), f('f2', 'Riverview Steel', 'med', 'Invoice amount mismatch — INV-2025-209', 'Register amount differs from the extracted invoice total. Tax treatment or a credit note may explain the variance; supporting evidence needs review.', { vendor: 'Metro Components', amount: '2,360', evidence: 'Register row 208 · Invoice PDF' }), f('f3', 'Riverview Steel', 'med', 'Supporting invoice not located', 'A purchase register entry has no matching invoice in the uploaded evidence set.', { amount: '31,200', evidence: 'Purchase register row 418' }), f('f4', 'Greenfield Pharma', 'low', 'Vendor GSTIN format requires verification', 'Extracted GSTIN does not match the expected format. Check the original invoice and vendor master before concluding.', { vendor: 'Sunrise Distributors', evidence: 'Invoice PDF · Page 11' })],
  };
})();

const ago_ = (m: number) => new Date(Date.now() - m * 60000).toISOString();
const DEMO_ACTIVITY = [
  { id: 'da1', title: 'Purchase verification completed', detail: 'AI Associate · Riverview Steel', date: ago_(12) },
  { id: 'da2', title: '2 findings need your review', detail: 'Greenfield Pharma · Purchase audit', date: ago_(60) },
  { id: 'da3', title: 'Bank statement uploaded', detail: 'Atlas Trading · Evidence Room', date: ago_(1500) },
  { id: 'da4', title: 'Working paper prepared', detail: 'Meadow Projects · AI Associate', date: ago_(1600) },
];
const df = (id, name, label, mb, status = 'succeeded') => ({ id, name, size: mb * 1048576, businessClassification: { label }, processing: { status }, url: '#', mimeType: '', pageCount: 1, createdAt: ago_(30), source: 'upload', fields: [] });
const DEMO_FILES = [df('df1', 'Purchase_Register_FY26.xlsx', 'Purchase register', 2.4), df('df2', 'Vendor_Invoices_Q1.pdf', 'Invoices', 8.1), df('df3', 'Bank_Statement_April.pdf', 'Bank statement', 1.2), df('df4', 'Sales_Register_FY26.csv', 'Sales register', 0.8), df('df5', 'GST_2B_May.pdf', 'GST records', 1.8, 'processing'), df('df6', 'General_Ledger.xlsx', 'Ledger', 3.2)];

function useAudit(toast: (m: string) => void) {
  const [clients, setClients] = useState<any[]>(PREVIEW ? DEMO.clients : []);
  const [engagements, setEngagements] = useState<any[]>(PREVIEW ? DEMO.engagements : []);
  const [findings, setFindings] = useState<any[]>(PREVIEW ? DEMO.findings : []);
  if (PREVIEW) {
    const t = () => new Date().toISOString(); const id = () => 'p' + Math.random().toString(36).slice(2, 9);
    const done = (m: string) => { toast(m + ' (preview — not saved)'); return Promise.resolve(true); };
    return {
      clients, engagements, findings, reload: async () => {},
      addClient: (b: any) => { setClients(x => [{ id: id(), industry: '', taxId: '', status: 'active', engagements: 0, createdAt: t(), updatedAt: t(), ...b, taxId: (b.taxId || '').toUpperCase() }, ...x]); return done('Client added'); },
      addEngagement: (b: any) => { setEngagements(x => [{ id: id(), type: 'Statutory', period: '', assignedTo: '', progress: 0, status: 'in_progress', createdAt: t(), updatedAt: t(), ...b, clientName: clients.find(c => c.id === b.clientId)?.name || '' }, ...x]); return done('Engagement created'); },
      setFindingStatus: (fid: string, status: string) => { setFindings(x => x.map(f => f.id === fid ? { ...f, status } : f)); return done(`Finding marked: ${FINDING_STATUS[status]}`); },
    };
  }
  const reload = async () => {
    try {
      const [c, e, f] = await Promise.all([api.get<any>('/v1/audit/clients'), api.get<any>('/v1/audit/engagements'), api.get<any>('/v1/audit/findings')]);
      setClients(c.clients || []); setEngagements(e.engagements || []); setFindings(f.findings || []);
    } catch { /* signed out or API down: pages show empty states */ }
  };
  useEffect(() => { void reload(); const t = setInterval(reload, 15000); return () => clearInterval(t); }, []);
  const call = async (fn: () => Promise<any>, ok: string) => { try { await fn(); await reload(); toast(ok); return true; } catch (e: any) { toast(e?.message || 'Could not save'); return false; } };
  return {
    clients, engagements, findings, reload,
    addClient: (b: any) => call(() => api.post('/v1/audit/clients', b), 'Client added'),
    addEngagement: (b: any) => call(() => api.post('/v1/audit/engagements', b), 'Engagement created'),
    setFindingStatus: (id: string, status: string) => call(() => api.patch(`/v1/audit/findings/${id}`, { status }), `Finding marked: ${FINDING_STATUS[status]}`),
  };
}

// Small inline form in the design's card style (Add client / New engagement).
const inputStyle = { width: '100%', border: '1px solid var(--line)', borderRadius: 9, padding: '9px 11px', background: '#fff', fontSize: 12 };
function InlineForm({ title, fields, submit, onCancel }: { title: string; fields: { name: string; label: string; required?: boolean; options?: [string, string][]; type?: string }[]; submit: (v: Record<string, string>) => Promise<boolean>; onCancel: () => void }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(f => [f.name, f.options?.[0]?.[0] ?? ''])));
  const [busy, setBusy] = useState(false);
  const ok = fields.every(f => !f.required || v[f.name]?.trim());
  return <form className="aa-card" style={{ padding: 18, marginBottom: 16 }} onSubmit={async e => { e.preventDefault(); if (!ok) return; setBusy(true); if (await submit(v)) onCancel(); setBusy(false); }}>
    <h3 style={{ margin: '0 0 12px', fontSize: 14 }}>{title}</h3>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
      {fields.map(f => <label key={f.name} style={{ fontSize: 11, color: 'var(--muted)', display: 'grid', gap: 5 }}>{f.label}{f.required ? ' *' : ''}
        {f.options ? <select style={inputStyle} value={v[f.name]} onChange={e => setV({ ...v, [f.name]: e.target.value })}>{f.options.map(([val, l]) => <option key={val} value={val}>{l}</option>)}</select>
          : <input style={inputStyle} type={f.type || 'text'} value={v[f.name]} onChange={e => setV({ ...v, [f.name]: e.target.value })} />}
      </label>)}
    </div>
    <div style={{ display: 'flex', gap: 8, marginTop: 14 }}><button className="aa-btn aa-primary aa-small" disabled={!ok || busy} type="submit">{busy ? 'Saving…' : 'Save'}</button><button className="aa-btn aa-small" type="button" onClick={onCancel}>Cancel</button></div>
  </form>;
}
const clean = (v: Record<string, string>) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== ''));

const WORKING_PAPERS = [
  ['Purchase verification summary', 'WP-PUR-001', 'Riverview Steel', 'AI Associate', 'Today, 10:42 AM', 'Draft · Review', 'amber'],
  ['Bank reconciliation', 'WP-BNK-003', 'Atlas Trading', 'Arjun Mehta', 'Yesterday', 'Reviewed', 'green'],
  ['Expense sample testing', 'WP-EXP-002', 'Meadow Projects', 'Neha Rao', '14 Dec 2026', 'Reviewed', 'green'],
];
const SUGGESTED_CHECKS = [
  ['Purchase register vs invoices', 'Verify the purchase register against uploaded invoices. Identify duplicate invoices, missing documents and amount mismatches.', true],
  ['Duplicate invoice detection', 'Check the purchase register for duplicate invoice numbers and missing supporting invoices.', true],
  ['Bank statement reconciliation', 'Reconcile the uploaded bank statement with the cash book and list unmatched items.', false],
  ['GST input credit comparison', 'Compare purchase register tax amounts with the available GST records and list mismatches.', false],
] as const;
const SUGGEST_TEXT = 'Check the purchase register for duplicate invoice numbers and missing supporting invoices.';

// ---- helpers ----
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]?.toUpperCase()).join('') || 'ME';
function ago(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso); const s = (Date.now() - d.getTime()) / 1000;
  if (isNaN(s)) return '';
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} minutes ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hour${s < 7200 ? '' : 's'} ago`;
  if (s < 172800) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
const fmtSize = (b: number) => b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
const ext = (name = '') => (name.includes('.') ? name.split('.').pop() : 'FILE').toUpperCase().slice(0, 4);
function fileCategory(f: any): 'Invoices' | 'Registers' | 'Banking' | 'Other' {
  const s = `${f.businessClassification?.label === 'unknown' ? '' : (f.businessClassification?.label || '')} ${f.documentType || ''} ${f.name || ''}`.toLowerCase();
  if (/invoice|receipt|bill/.test(s)) return 'Invoices';
  if (/register|ledger|journal/.test(s)) return 'Registers';
  if (/bank|statement|cheque|passbook/.test(s)) return 'Banking';
  return 'Other';
}
function fileStatus(f: any): [string, string] {
  const s = f.processing?.status;
  if (s === 'queued' || s === 'processing') return ['Processing', 'amber'];
  if (s === 'failed') return ['Failed', 'red'];
  if (s === 'unsupported') return ['Unsupported', 'amber'];
  return ['Ready', 'green'];
}
function taskStatus(t: any): [string, string, 'running' | 'review' | 'done'] {
  if (t.status === 'running' || t.status === 'queued' || t.status === 'scheduled') {
    const steps = t.plan || []; const pct = steps.length ? Math.round(100 * steps.filter(s => s.status === 'succeeded').length / steps.length) : 0;
    return [pct ? `Running · ${pct}%` : 'Running', 'blue', 'running'];
  }
  if (t.status === 'waiting_approval' || t.status === 'waiting_input') return ['Needs review', 'amber', 'review'];
  if (t.status === 'failed') return ['Failed', 'red', 'done'];
  if (t.status === 'cancelled') return ['Cancelled', 'amber', 'done'];
  if (t.status === 'paused') return ['Paused', 'amber', 'done'];
  return ['Completed', 'green', 'done'];
}
const TINTS = [undefined, { background: '#edf4fb', color: '#53769b' }, { background: '#f3effa', color: '#8068a6' }, { background: '#fff4e8', color: '#ad7742' }];

function Chips({ items, value, onChange }: { items: [string, string][]; value: string; onChange: (v: string) => void }) {
  return <>{items.map(([id, label]) => <span key={id} className={`aa-chip ${value === id ? 'aa-active' : ''}`} role="button" tabIndex={0} onClick={() => onChange(id)} onKeyDown={e => { if (e.key === 'Enter') onChange(id); }}>{label}</span>)}</>;
}
function SearchBox({ value, onChange, placeholder, icon }: { value: string; onChange: (v: string) => void; placeholder: string; icon?: boolean }) {
  return <div className="aa-search">{icon && I.search}<input placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} aria-label={placeholder} /></div>;
}
const has = (q: string, ...parts: any[]) => !q || parts.join(' ').toLowerCase().includes(q.toLowerCase());

export default function AuditApp() {
  const store = useStore() as any;
  const { workspace, agent, threads, threadId, setThreadId, newThread, sendMessage, clearThreadMessages, uploadChatFile, refreshFiles, decideAction, open, detail, toast: storeToast, notify, aiBusy, stopReply } = store;
  const [page, setPage] = useState<Page>('dashboard');
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastShow, setToastShow] = useState(false);
  const toastTimer = useRef<any>(null);
  const toast = (msg: string) => { setToastMsg(msg); setToastShow(true); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToastShow(false), 2600); };
  // Surface store notifications (uploads, approvals, errors) through the design's toast.
  useEffect(() => { if (storeToast) { toast(storeToast); notify(''); } }, [storeToast]);

  // Embedded classic screens call store.navigate(section); follow those links in this shell (skip the initial value).
  const SECTION_TO_PAGE: Record<string, Page> = { chat: 'assistant', mail: 'mail', calendar: 'calendar', computer: 'computer', files: 'evidence', library: 'evidence', apps: 'apps', connections: 'apps', workflow: 'workflows', activity: 'investigations' };
  const lastSection = useRef(store.section);
  useEffect(() => { if (store.section === lastSection.current) return; lastSection.current = store.section; const p = SECTION_TO_PAGE[store.section]; if (p) go(p); }, [store.section]);
  const go = (p: Page) => { if (p === 'computer') { store.setComputerTab?.('Desktop'); store.warmDesktop?.(); } if (p === 'browser') store.setComputerTab?.('Browser'); setPage(p); setMenuOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const userName = 'Arjun Mehta'; // design's display name (user asked not to show their account name)
  const firstName = userName.split(/\s+/)[0];
  const me = initials(userName);

  // ---- backend-derived data ----
  // Preview build shows the design's audit samples instead of the generic Helm demo workspace.
  const files = PREVIEW ? DEMO_FILES : (workspace.files || []);
  const tasks = PREVIEW ? [] : (agent.tasks || []);
  const pendingActions = (PREVIEW ? [] : (workspace.actions || [])).filter(a => a.status === 'awaiting_review');
  const succeeded = tasks.filter(t => t.status === 'succeeded').length;
  const runningOrReview = tasks.filter(t => taskStatus(t)[2] !== 'done').length;
  const unread = (agent.notifications || []).filter(n => !n.read).length;

  // Poll while documents are still being processed (same as the classic Files screen).
  const hasPending = files.some(f => f.processing?.status === 'queued' || f.processing?.status === 'processing');
  useEffect(() => {
    if (!hasPending) return;
    let n = 0; const t = setInterval(() => { if (++n > 40) return clearInterval(t); void refreshFiles?.().catch(() => {}); }, 3000);
    return () => clearInterval(t);
  }, [hasPending]);

  const audit = useAudit(toast);
  const openEngagements = audit.engagements.filter(e => e.status !== 'completed');
  const openFindings = audit.findings.filter(f => f.status !== 'accepted');
  const counts: Partial<Record<Page, string | number>> = {
    engagements: openEngagements.length || undefined,
    assistant: 'AI',
    investigations: runningOrReview || undefined,
    findings: openFindings.length || undefined,
    reviews: pendingActions.length || undefined,
  };
  const crumb = NAV.find(n => n.id === page)?.label;
  // Sign-in screen lives in the classic shell; reuse it rather than duplicating auth UI.
  if (store.authRequired && store.shellReady && !PREVIEW) return <AppShell />;

  return <div className="aa">
    <div className="aa-app">
      <aside className={`aa-sidebar ${menuOpen ? 'aa-open' : ''}`}>
        <div className="aa-brand"><div className="aa-brandmark">A</div><div className="aa-brandname">Audit Associate<span>AI audit workspace</span></div></div>
        <div className="aa-workspace-switch"><div className="aa-ws-icon">NF</div><div className="aa-ws-copy"><b>Northfield &amp; Co.</b><small>CA Firm workspace</small></div><span>⌄</span></div>
        <div className="aa-navlabel">Workspace</div>
        <nav className="aa-nav">
          {NAV.map(n => <div key={n.id} style={{ display: 'contents' }}>
            {n.group && <div className="aa-navlabel">{n.group}</div>}
            <button className={page === n.id ? 'aa-active' : ''} aria-current={page === n.id ? 'page' : undefined} onClick={() => go(n.id)}>{I[n.id]}{n.label}{counts[n.id] !== undefined && <span className="aa-count">{counts[n.id]}</span>}</button>
          </div>)}
        </nav>
        <div className="aa-side-bottom"><div className="aa-user-card" style={{ position: 'relative' }}>
          <div className="aa-avatar">{me}</div><div className="aa-user-meta"><b>{userName}</b><small>Audit Manager</small></div>
          <button aria-label="Account menu" aria-expanded={userMenu} onClick={() => setUserMenu(v => !v)} style={{ color: '#9fb5ae', background: 'none', border: 0, padding: 4 }}>•••</button>
          {userMenu && <div className="aa-card" style={{ position: 'absolute', bottom: '100%', right: 0, padding: 6, minWidth: 190, marginBottom: 6 }}>
            <button className="aa-link" style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px' }} onClick={() => { localStorage.setItem('helm:ui', 'classic'); location.reload(); }}>Switch to classic UI</button>
          </div>}
        </div></div>
      </aside>
      <main className="aa-main">
        <header className="aa-topbar">
          <button className="aa-iconbtn aa-mobile-menu" aria-label="Open menu" onClick={() => setMenuOpen(v => !v)}>☰</button>
          <div className="aa-crumb">Workspace <span style={{ padding: '0 7px', color: '#b1bbb6' }}>/</span><b>{crumb}</b></div>
          <div className="aa-top-spacer" />
          {PREVIEW && <span className="aa-status aa-amber" title="Static preview: not connected to the Helm backend">Preview · sample data</span>}
          <div className="aa-fy-pill">Financial year&nbsp; <b>2025–26</b>　⌄</div>
          <button className="aa-iconbtn" title="Help" aria-label="Help" onClick={() => toast('Help centre is not connected yet')}>{I.help}</button>
          <button className="aa-iconbtn" title="Notifications" aria-label={`Notifications, ${unread + pendingActions.length} pending`} onClick={() => open({ type: 'notifications' })}>{I.bell}{(unread + pendingActions.length) > 0 && <i className="aa-dot" />}</button>
        </header>
        <div className="aa-content">
          {page === 'dashboard' && <Dashboard audit={audit} go={go} firstName={firstName} files={files} tasks={tasks} succeeded={succeeded} pending={pendingActions.length} activity={PREVIEW ? DEMO_ACTIVITY : (workspace.activity || [])} />}
          {page === 'assistant' && <Assistant {...{ threads, threadId, setThreadId, newThread, sendMessage, clearThreadMessages, uploadChatFile, toast, go, me, aiBusy, stopReply, userName }} />}
          {page === 'clients' && <Clients audit={audit} />}
          {page === 'engagements' && <Engagements audit={audit} />}
          {page === 'evidence' && <Evidence files={files} uploadChatFile={uploadChatFile} open={open} toast={toast} />}
          {page === 'investigations' && <Investigations tasks={tasks} open={open} go={go} />}
          {page === 'findings' && <Findings audit={audit} toast={toast} />}
          {page === 'working' && <WorkingPapers toast={toast} />}
          {page === 'reviews' && <Reviews actions={pendingActions} decideAction={decideAction} open={open} toast={toast} />}
          {page === 'reports' && <Reports />}
          {TOOLS[page] && <ToolPage key={page} title={crumb} {...TOOLS[page]} />}
        </div>
      </main>
    </div>
    <div className={`aa-toast ${toastShow ? 'aa-show' : ''}`} role="status">{toastMsg}</div>
    {detail && <Details />}
  </div>;
}

// Existing Helm screen inside the design's page frame; `aa-legacy` keeps its classic styles.
function ToolPage({ title, eyebrow, sub, Screen }: any) {
  return <section className="aa-page aa-active"><PageHead eyebrow={eyebrow} title={title} sub={sub} /><div className="aa-legacy"><Screen /></div></section>;
}

function PageHead({ eyebrow, title, sub, children }: any) {
  return <div className="aa-page-head"><div><div className="aa-eyebrow">{eyebrow}</div><h1>{title}</h1><p>{sub}</p></div>{children}</div>;
}

// ---------------- Dashboard ----------------
function Dashboard({ audit, go, firstName, files, tasks, succeeded, pending, activity }: any) {
  const now = new Date();
  const hour = now.getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const failed = tasks.filter(t => t.status === 'failed').length;
  const dotStyles = [undefined, { background: '#dfa44c', boxShadow: '0 0 0 4px #fff4e5' }, { background: '#7796b4', boxShadow: '0 0 0 4px #edf4fb' }];
  return <section className="aa-page aa-active">
    <PageHead eyebrow={now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} title={`${greet}, ${firstName}`} sub="Here’s what’s happening across your audit workspace.">
      <button className="aa-btn aa-primary" onClick={() => go('assistant')}>✦ &nbsp;Start an AI audit check</button>
    </PageHead>
    <div className="aa-hero"><div className="aa-hero-copy"><div className="aa-eyebrow">Your AI audit associate</div><h2>Spend less time checking. More time reviewing.</h2><p>Delegate repetitive verification to your AI associate. Review every exception with its source evidence and keep professional judgement in your hands.</p><button className="aa-btn" onClick={() => go('assistant')}>Open AI assistant <span>→</span></button></div><div className="aa-hero-art"><img src={`${import.meta.env.BASE_URL}audit-hero.jpg`} alt="Auditor reviewing documents with clients" /></div></div>
    <div className="aa-grid aa-stats">
      <div className="aa-stat"><div className="aa-stat-top">Active engagements <span className="aa-stat-icon">{I.cal}</span></div><div className="aa-stat-value">{String(audit.engagements.filter(e => e.status !== 'completed').length).padStart(2, '0')}</div><div className="aa-stat-foot">{audit.engagements.filter(e => e.status === 'in_review').length} in review</div></div>
      <div className="aa-stat"><div className="aa-stat-top">Documents processed <span className="aa-stat-icon">{I.doc}</span></div><div className="aa-stat-value">{files.length.toLocaleString('en-IN')}</div><div className="aa-stat-foot">In your Evidence Room</div></div>
      <div className="aa-stat"><div className="aa-stat-top">Open findings <span className="aa-stat-icon" style={{ background: '#fff4e6', color: '#b37a2d' }}>{I.warn}</span></div><div className="aa-stat-value">{String(audit.findings.filter(f => f.status !== 'accepted').length).padStart(2, '0')}</div><div className="aa-stat-foot">{audit.findings.filter(f => f.status === 'awaiting').length} require your review</div></div>
      <div className="aa-stat"><div className="aa-stat-top">Checks completed <span className="aa-stat-icon">{I.check}</span></div><div className="aa-stat-value">{String(succeeded).padStart(2, '0')}</div><div className="aa-stat-foot">{failed ? <>{failed} failed</> : <span className="aa-positive">{succeeded} completed</span>}</div></div>
    </div>
    <div className="aa-grid aa-dash-grid">
      <div className="aa-card"><div className="aa-card-head"><div><h3>Recent engagements</h3><p>Track progress across active audit assignments</p></div><button className="aa-link" onClick={() => go('engagements')}>View all →</button></div><div className="aa-card-body">
        {audit.engagements.slice(0, 4).map((e, i) => { const [label, tone] = ENG_STATUS[e.status] || [e.status, 'blue']; return <div className="aa-engagement" key={e.id}><div className="aa-eng-icon" style={TINTS[i % 4]}>{initials(e.clientName)}</div><div className="aa-eng-main"><b>{e.clientName}</b><small>{e.name}{e.period ? ` · ${e.period}` : ''}</small></div><div className="aa-progress-wrap"><div className="aa-progress-meta"><span>Progress</span><b>{e.progress}%</b></div><div className="aa-progress"><span style={{ width: `${e.progress}%` }} /></div></div><span className={`aa-status aa-${tone}`}>{label}</span></div>; })}
        {!audit.engagements.length && <div className="aa-engagement"><div className="aa-eng-icon">＋</div><div className="aa-eng-main"><b>No engagements yet</b><small>Add a client, then create an engagement.</small></div><button className="aa-link" onClick={() => go('clients')}>Add client →</button></div>}
      </div></div>
      <div className="aa-card"><div className="aa-card-head"><div><h3>Recent activity</h3><p>Latest work from your team and AI</p></div><button className="aa-link" onClick={() => go('investigations')}>Activity log →</button></div><div className="aa-card-body">
        {activity.slice(0, 4).map((a, i) => <div className="aa-activity" key={a.id}><i className="aa-activity-dot" style={dotStyles[i % 3]} /><div><b>{a.title}</b><small>{a.detail}{a.detail ? <br /> : null}{ago(a.date)}</small></div></div>)}
        {!activity.length && <div className="aa-activity"><i className="aa-activity-dot" /><div><b>No activity yet</b><small>Checks run by your AI associate will appear here.</small></div></div>}
      </div></div>
    </div>
  </section>;
}

// ---------------- AI Audit Assistant (live chat backend) ----------------
function Assistant({ threads, threadId, setThreadId, newThread, sendMessage, clearThreadMessages, uploadChatFile, toast, go, me, aiBusy, stopReply, userName }: any) {
  const thread = threads.find(t => t.id === threadId) || threads[0];
  const [draft, setDraft] = useState('');
  const [attached, setAttached] = useState<{ id: string; name: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const msgs = (thread?.messages || []).filter(m => (m.role === 'user' || m.role === 'assistant') && (m.text || m.cards?.length || m.role === 'user') && m.id !== 'a-welcome');
  const last = msgs[msgs.length - 1];
  const thinking = aiBusy && (!last || last.role === 'user' || (!last.text && !last.cards?.length));
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs.length, last?.text, thinking]);

  const send = (text = draft) => {
    const v = text.trim(); if (!v) return;
    sendMessage(v, attached.map(a => a.id));
    setDraft(''); setAttached([]);
  };
  const onFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(list)) { const saved = await uploadChatFile(f); if (saved?.id) setAttached(a => [...a, { id: saved.id, name: saved.name }]); }
    } catch (e: any) { toast(e?.message || 'File upload failed'); }
    finally { setUploading(false); }
  };

  return <section className="aa-page aa-active">
    <PageHead eyebrow="AI-powered audit support" title="AI Audit Assistant" sub="Give an instruction. Your associate will check the records and show its evidence.">
      <button className="aa-btn" onClick={async () => { const id = await newThread({ name: 'Audit conversation' }); if (id) setThreadId(id); }}>＋ New conversation</button>
    </PageHead>
    <div className="aa-assistant-layout"><div className="aa-card aa-chat-card">
      <div className="aa-chat-head"><div className="aa-ai-avatar">✦</div><div><b>Audit Associate</b><small><span className="aa-online" />{aiBusy ? 'Working…' : 'Ready to assist'} · Riverview Steel Pvt. Ltd.</small></div><div className="aa-spacer" /><span className="aa-status aa-green">AI assistant active</span></div>
      <div className="aa-chat-context"><span className="aa-context-tag">Client: <b>Riverview Steel Pvt. Ltd.</b></span><span className="aa-context-tag">Engagement: <b>Statutory Audit</b></span><span className="aa-context-tag">FY: <b>2025–26</b></span></div>
      <div className="aa-messages" ref={listRef}>
        <div className="aa-msg"><div className="aa-mini-avatar">✦</div><div className="aa-bubble">Hello {userName.split(/\s+/)[0]}! I’m your AI Audit Associate. I can help verify transactions, compare supporting documents, identify exceptions and prepare working papers.<br /><br /><b>What would you like me to check today?</b><ul><li>Verify purchase transactions against invoices</li><li>Check bank entries against the cash book</li><li>Identify duplicate or missing supporting documents</li></ul></div></div>
        {msgs.map(m => <div key={m.id} className={`aa-msg ${m.role === 'user' ? 'aa-user' : ''}`}>
          <div className="aa-mini-avatar">{m.role === 'user' ? me : '✦'}</div>
          <div className="aa-bubble">
            {m.role === 'user' ? <span style={{ whiteSpace: 'pre-wrap' }}>{m.text}</span> : (m.text ? <AssistantMarkdown text={m.text} /> : null)}
            {(m.cards || []).map((c, i) => <div key={i} style={{ marginTop: 10 }}><CardView card={c} messageId={m.id} /></div>)}
          </div>
        </div>)}
        {thinking && <div className="aa-msg"><div className="aa-mini-avatar">✦</div><div className="aa-bubble">Working on it…</div></div>}
      </div>
      <div className="aa-chat-compose">
        <div className="aa-compose-tools">
          <button className="aa-tool-btn" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? 'Uploading…' : '＋ Attach file'}</button>
          <button className="aa-tool-btn" onClick={() => { setDraft(SUGGEST_TEXT); inputRef.current?.focus(); }}>✧ Suggest a check</button>
          <button className="aa-tool-btn" onClick={async () => { await clearThreadMessages(); toast('Chat cleared'); }}>Clear chat</button>
          {attached.map(a => <span key={a.id} className="aa-context-tag">{a.name} <button aria-label={`Remove ${a.name}`} onClick={() => setAttached(x => x.filter(y => y.id !== a.id))} style={{ border: 0, background: 'none', padding: 0, marginLeft: 4, color: 'inherit' }}>×</button></span>)}
        </div>
        <div className="aa-compose-box">
          <textarea ref={inputRef} placeholder="Ask your audit associate to check something…" rows={1} value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} aria-label="Message" />
          {aiBusy && !draft.trim()
            ? <button className="aa-send" aria-label="Stop reply" onClick={stopReply}>{I.stop}</button>
            : <button className="aa-send" aria-label="Send" onClick={() => send()}>{I.send}</button>}
        </div>
        <input type="file" ref={fileRef} hidden multiple onChange={e => { void onFiles(e.target.files); e.target.value = ''; }} />
      </div>
    </div>
    <aside className="aa-right-stack">
      <div className="aa-card aa-mini-card"><h3>Current audit context</h3><div className="aa-context-row"><span>Client</span><b>Riverview Steel Pvt. Ltd.</b></div><div className="aa-context-row"><span>Audit type</span><b>Statutory Audit</b></div><div className="aa-context-row"><span>Financial year</span><b>2025–26</b></div><div className="aa-context-row"><span>Prepared by</span><b>{userName}</b></div></div>
      <div className="aa-card aa-mini-card"><h3>Suggested audit checks</h3>
        {SUGGESTED_CHECKS.map(([label, prompt, done]) => <div className="aa-check-item" key={label} role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => { setDraft(prompt); inputRef.current?.focus(); }}><span className={`aa-check ${done ? '' : 'aa-pending'}`}>{done ? '✓' : '↗'}</span><span>{label}</span></div>)}
        <button className="aa-btn aa-soft aa-small" style={{ width: '100%', justifyContent: 'center', marginTop: 9 }} onClick={() => { send(SUGGESTED_CHECKS[0][1]); toast('Purchase check started'); }}>Run purchase check</button>
      </div>
      <div className="aa-card aa-mini-card"><h3>Important</h3><p style={{ fontSize: 10, lineHeight: 1.6, color: 'var(--muted)', margin: 0 }}>AI-generated checks are assistance, not an audit opinion. Verify source documents and exercise professional judgement before finalising any conclusion.</p></div>
    </aside></div>
  </section>;
}

// ---------------- Clients / Engagements (live: /v1/audit) ----------------
function Clients({ audit }: any) {
  const [q, setQ] = useState(''); const [f, setF] = useState('all'); const [adding, setAdding] = useState(false);
  const active = audit.clients.filter(c => c.status === 'active');
  const rows = (f === 'all' ? audit.clients : active).filter(c => has(q, c.name, c.industry, c.taxId));
  return <section className="aa-page aa-active">
    <PageHead eyebrow="Your firm’s portfolio" title="Clients" sub="Manage client records and access their audit engagements."><button className="aa-btn aa-primary" onClick={() => setAdding(true)}>＋ Add client</button></PageHead>
    {adding && <InlineForm title="Add client" onCancel={() => setAdding(false)} submit={v => audit.addClient(clean(v))} fields={[{ name: 'name', label: 'Client name', required: true }, { name: 'industry', label: 'Industry' }, { name: 'taxId', label: 'PAN / ID' }, { name: 'status', label: 'Status', options: [['active', 'Active'], ['on_hold', 'On hold']] }]} />}
    <div className="aa-toolbar"><SearchBox icon value={q} onChange={setQ} placeholder="Search clients…" /><div className="aa-spacer" /><Chips value={f} onChange={setF} items={[['all', `All clients · ${audit.clients.length}`], ['active', `Active · ${active.length}`]]} /></div>
    <div className="aa-card aa-table-wrap"><table><thead><tr><th>Client name</th><th>Industry</th><th>PAN / ID</th><th>Active engagements</th><th>Last activity</th><th>Status</th></tr></thead><tbody>
      {rows.map(c => { const [label, tone] = CLIENT_STATUS[c.status] || [c.status, 'amber']; return <tr key={c.id}><td><b>{c.name}</b></td><td>{c.industry || '—'}</td><td className="aa-mono">{c.taxId || '—'}</td><td>{c.engagements}</td><td>{ago(c.updatedAt)}</td><td><span className={`aa-status aa-${tone}`}>{label}</span></td></tr>; })}
      {!rows.length && <tr><td colSpan={6} style={{ color: 'var(--muted)' }}>{audit.clients.length ? 'No clients match this filter.' : 'No clients yet. Use “Add client” to create your first client.'}</td></tr>}
    </tbody></table></div>
  </section>;
}
function Engagements({ audit }: any) {
  const [q, setQ] = useState(''); const [f, setF] = useState('all'); const [adding, setAdding] = useState(false);
  const by = (s: string) => audit.engagements.filter(e => e.status === s).length;
  const rows = audit.engagements.filter(e => (f === 'all' || e.status === f) && has(q, e.clientName, e.name, e.assignedTo, e.type));
  return <section className="aa-page aa-active">
    <PageHead eyebrow="Audit assignments" title="Engagements" sub="Keep each audit assignment, period and its work in one place."><button className="aa-btn aa-primary" onClick={() => setAdding(true)}>＋ New engagement</button></PageHead>
    {adding && (audit.clients.length
      ? <InlineForm title="New engagement" onCancel={() => setAdding(false)} submit={v => audit.addEngagement({ ...clean(v), progress: 0 })} fields={[{ name: 'clientId', label: 'Client', required: true, options: audit.clients.map(c => [c.id, c.name]) }, { name: 'name', label: 'Engagement', required: true }, { name: 'type', label: 'Type', options: [['Statutory', 'Statutory'], ['Tax audit', 'Tax audit'], ['Internal', 'Internal'], ['GST audit', 'GST audit']] }, { name: 'period', label: 'Period' }, { name: 'assignedTo', label: 'Assigned to' }]} />
      : <div className="aa-card" style={{ padding: 18, marginBottom: 16, fontSize: 12 }}>Add a client first, then create an engagement for it. <button className="aa-link" onClick={() => setAdding(false)}>Close</button></div>)}
    <div className="aa-toolbar"><Chips value={f} onChange={setF} items={[['all', `All · ${audit.engagements.length}`], ['in_progress', `In progress · ${by('in_progress')}`], ['in_review', `In review · ${by('in_review')}`], ['completed', `Completed · ${by('completed')}`]]} /><div className="aa-spacer" /><SearchBox value={q} onChange={setQ} placeholder="Search engagements…" /></div>
    <div className="aa-card aa-table-wrap"><table><thead><tr><th>Client / engagement</th><th>Type</th><th>Period</th><th>Assigned to</th><th>Progress</th><th>Status</th></tr></thead><tbody>
      {rows.map(e => { const [label, tone] = ENG_STATUS[e.status] || [e.status, 'blue']; return <tr key={e.id}><td><b>{e.clientName}</b><br /><small style={{ color: '#87938f' }}>{e.name}</small></td><td>{e.type}</td><td>{e.period || '—'}</td><td>{e.assignedTo || '—'}</td><td>{e.progress}%</td><td><span className={`aa-status aa-${tone}`}>{label}</span></td></tr>; })}
      {!rows.length && <tr><td colSpan={6} style={{ color: 'var(--muted)' }}>{audit.engagements.length ? 'No engagements match this filter.' : 'No engagements yet.'}</td></tr>}
    </tbody></table></div>
  </section>;
}

// ---------------- Evidence Room (live files backend) ----------------
function Evidence({ files, uploadChatFile, open, toast }: any) {
  const [q, setQ] = useState(''); const [cat, setCat] = useState('all'); const [over, setOver] = useState(false); const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const counts = useMemo(() => { const c: any = { Invoices: 0, Registers: 0, Banking: 0, Other: 0 }; files.forEach(f => c[fileCategory(f)]++); return c; }, [files]);
  const rows = files.filter(f => (cat === 'all' || fileCategory(f) === cat) && has(q, f.name, f.businessClassification?.label, f.documentType));
  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true); let ok = 0;
    try { for (const f of Array.from(list)) { await uploadChatFile(f); ok++; } toast(`${ok} file(s) uploaded to the Evidence Room`); }
    catch (e: any) { toast(e?.message || 'Upload failed'); }
    finally { setBusy(false); }
  };
  return <section className="aa-page aa-active">
    <PageHead eyebrow="Audit documentation" title="Evidence Room" sub="Central place for source documents used in audit checks."><button className="aa-btn aa-primary" disabled={busy} onClick={() => inputRef.current?.click()}>{busy ? 'Uploading…' : '↑ Upload documents'}</button></PageHead>
    <div className="aa-card" style={{ padding: 18 }}>
      <div className="aa-file-drop" style={over ? { background: '#eff8f3' } : undefined} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files); }}>
        <div className="aa-upload-icon">↑</div><h3>Drop your audit documents here</h3><p>PDF, Excel, CSV, Word or image files · Keep original source files for traceability</p>
        <button className="aa-btn aa-soft aa-small" onClick={() => inputRef.current?.click()}>Browse files</button>
        <input type="file" ref={inputRef} multiple hidden accept=".pdf,.xlsx,.xls,.csv,.doc,.docx,.jpg,.jpeg,.png,.txt,.md,.json" onChange={e => { void upload(e.target.files); e.target.value = ''; }} />
      </div>
      <div className="aa-toolbar" style={{ margin: '18px 0 10px' }}>
        <Chips value={cat} onChange={setCat} items={[['all', `All documents · ${files.length}`], ['Invoices', `Invoices · ${counts.Invoices}`], ['Registers', `Registers · ${counts.Registers}`], ['Banking', `Banking · ${counts.Banking}`], ['Other', `Other · ${counts.Other}`]]} />
        <div className="aa-spacer" /><SearchBox value={q} onChange={setQ} placeholder="Search documents…" />
      </div>
      <div className="aa-grid aa-file-grid">
        {rows.map(f => { const [label, tone] = fileStatus(f); return <div className="aa-file-card" key={f.id} role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => open({ type: 'file', file: f })} onKeyDown={e => { if (e.key === 'Enter') open({ type: 'file', file: f }); }}>
          <div className="aa-file-icon">{ext(f.name)}</div><div className="aa-file-info"><b>{f.name}</b><small>{(f.businessClassification?.label && f.businessClassification.label !== 'unknown') ? f.businessClassification.label : fileCategory(f)} · {fmtSize(f.size)}</small></div><span className={`aa-status aa-${tone}`}>{label}</span>
        </div>; })}
      </div>
      {!rows.length && <p className="aa-empty-note" style={{ color: 'var(--muted)', fontSize: 12, textAlign: 'center' }}>{files.length ? 'No documents match this filter.' : 'No documents yet. Upload source documents to start.'}</p>}
    </div>
  </section>;
}

// ---------------- Investigations (live agent tasks) ----------------
function Investigations({ tasks, open, go }: any) {
  const [f, setF] = useState('all');
  const by = (k: string) => tasks.filter(t => taskStatus(t)[2] === k).length;
  const rows = tasks.filter(t => f === 'all' || taskStatus(t)[2] === f);
  return <section className="aa-page aa-active">
    <PageHead eyebrow="AI audit activity" title="Investigations" sub="Follow each AI-led check, its progress and the evidence reviewed."><button className="aa-btn aa-primary" onClick={() => go('assistant')}>＋ New investigation</button></PageHead>
    <div className="aa-toolbar"><Chips value={f} onChange={setF} items={[['all', `All · ${tasks.length}`], ['running', `Running · ${by('running')}`], ['done', `Completed · ${by('done')}`], ['review', `Needs review · ${by('review')}`]]} /></div>
    <div className="aa-card">
      {rows.map((t, i) => { const [label, tone] = taskStatus(t); return <div className="aa-finding" key={t.id} role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => open({ type: 'task', taskId: t.id })}>
        <div className="aa-eng-icon" style={TINTS[i % 4]}>✦</div>
        <div className="aa-finding-main"><h4>{t.title}</h4><p>{t.result || t.question || t.prompt}</p><div className="aa-finding-meta"><span>{(t.plan || []).length} steps</span><span>{(t.evidence || []).length} evidence items</span><span>{label === 'Completed' ? 'Completed' : 'Updated'} {ago(t.updatedAt).toLowerCase()}</span></div></div>
        <span className={`aa-status aa-${tone}`}>{label}</span>
      </div>; })}
      {!rows.length && <div className="aa-finding"><div className="aa-eng-icon">✦</div><div className="aa-finding-main"><h4>No investigations yet</h4><p>Ask the AI Audit Assistant to run a check — each run appears here with its progress and evidence.</p></div></div>}
    </div>
  </section>;
}

// ---------------- Findings (live: /v1/audit/findings; AI adds via record_audit_finding) ----------------
function Findings({ audit, toast }: any) {
  const [q, setQ] = useState(''); const [f, setF] = useState('all');
  const all = audit.findings;
  const metaParts = (x: any) => [x.clientName, x.meta?.vendor && `Vendor: ${x.meta.vendor}`, x.meta?.amount && `₹ ${x.meta.amount}`, x.meta?.evidence && `Evidence: ${x.meta.evidence}`, x.source === 'ai' && 'Flagged by AI'].filter(Boolean);
  const rows = all.filter(x => (f === 'all' || (f === 'awaiting' ? x.status === 'awaiting' : x.severity === f)) && has(q, x.title, x.description, ...metaParts(x)));
  const exportCsv = () => {
    const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [['Finding', 'Client', 'Severity', 'Vendor', 'Amount', 'Evidence', 'Status'], ...all.map(x => [x.title, x.clientName, x.severity, x.meta?.vendor, x.meta?.amount, x.meta?.evidence, FINDING_STATUS[x.status] || x.status])].map(r => r.map(esc).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'audit-findings.csv'; a.click(); URL.revokeObjectURL(a.href);
    toast('Findings CSV downloaded');
  };
  const awaiting = all.filter(x => x.status === 'awaiting').length;
  return <section className="aa-page aa-active">
    <PageHead eyebrow="Exceptions for professional review" title="Findings" sub="Every finding should be traceable to a transaction and its source evidence."><button className="aa-btn" onClick={exportCsv} disabled={!all.length}>↓ Export findings</button></PageHead>
    <div className="aa-grid aa-stats" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
      <div className="aa-stat"><div className="aa-stat-top">Total exceptions</div><div className="aa-stat-value">{all.length}</div><div className="aa-stat-foot">{all.filter(x => x.source === 'ai').length} flagged by AI</div></div>
      <div className="aa-stat"><div className="aa-stat-top">Awaiting review</div><div className="aa-stat-value" style={{ color: '#b37a2d' }}>{String(awaiting).padStart(2, '0')}</div><div className="aa-stat-foot">Require CA attention</div></div>
      <div className="aa-stat"><div className="aa-stat-top">Reviewed</div><div className="aa-stat-value" style={{ color: 'var(--teal)' }}>{String(all.length - awaiting).padStart(2, '0')}</div><div className="aa-stat-foot">Accepted or under investigation</div></div>
    </div>
    <div className="aa-toolbar"><Chips value={f} onChange={setF} items={[['all', 'All findings'], ['high', 'High priority'], ['med', 'Medium priority'], ['awaiting', 'Awaiting review']]} /><div className="aa-spacer" /><SearchBox value={q} onChange={setQ} placeholder="Search findings…" /></div>
    <div className="aa-card">
      {rows.map(x => <div className="aa-finding" key={x.id}><i className={`aa-severity aa-${x.severity}`} /><div className="aa-finding-main"><h4>{x.title}</h4>{x.description && <p>{x.description}</p>}<div className="aa-finding-meta">{metaParts(x).map(m => <span key={m}>{m}</span>)}</div></div>
        <div className="aa-finding-actions">{x.status !== 'awaiting' ? <span className={`aa-status ${x.status === 'accepted' ? 'aa-green' : 'aa-amber'}`}>{FINDING_STATUS[x.status]}</span> : <><button className="aa-review-btn" onClick={() => audit.setFindingStatus(x.id, 'investigate')}>Investigate</button><button className="aa-review-btn aa-accept" onClick={() => audit.setFindingStatus(x.id, 'accepted')}>Accept</button></>}</div></div>)}
      {!rows.length && <div className="aa-finding"><i className="aa-severity aa-low" /><div className="aa-finding-main"><h4>{all.length ? 'No findings match this filter' : 'No findings yet'}</h4><p>Ask the AI Audit Assistant to run a check — exceptions it flags appear here for your review.</p></div></div>}
    </div>
    <p style={{ fontSize: 10, color: 'var(--muted)', margin: '12px 2px' }}>AI flags are preliminary exceptions, not confirmed misstatements.</p>
  </section>;
}

// ---------------- Working Papers (sample data) ----------------
function WorkingPapers({ toast }: any) {
  return <section className="aa-page aa-active">
    <PageHead eyebrow="Audit documentation" title="Working Papers" sub="Prepare, review and organise evidence-linked audit documentation."><button className="aa-btn aa-primary" onClick={() => toast('Working papers are not connected to a backend yet.')}>＋ Create working paper</button></PageHead>
    <div className="aa-card aa-table-wrap"><table><thead><tr><th>Working paper</th><th>Client</th><th>Prepared by</th><th>Updated</th><th>Status</th><th></th></tr></thead><tbody>
      {WORKING_PAPERS.map(r => <tr key={r[1]}><td><b>{r[0]}</b><br /><small style={{ color: '#87938f' }}>{r[1]}</small></td><td>{r[2]}</td><td>{r[3]}</td><td>{r[4]}</td><td><span className={`aa-status aa-${r[6]}`}>{r[5]}</span></td><td><button className="aa-link" onClick={() => toast('Working paper preview is not connected yet')}>Open →</button></td></tr>)}
    </tbody></table></div>
  </section>;
}

// ---------------- Reviews & Approvals (live action approvals) ----------------
function Reviews({ actions, decideAction, open, toast }: any) {
  const decide = async (a: any, d: 'approve' | 'deny') => { try { await decideAction(a.id, d); toast(d === 'approve' ? 'Approved' : 'Declined'); } catch (e: any) { toast(e?.message || 'Could not record decision'); } };
  return <section className="aa-page aa-active">
    <PageHead eyebrow="Human-in-the-loop review" title="Reviews & Approvals" sub="Review AI-generated work before it becomes part of the audit file." />
    <div className="aa-card"><div className="aa-card-head"><div><h3>Pending your review</h3><p>AI work that needs professional judgement</p></div><span className="aa-status aa-amber">{actions.length} pending</span></div>
      {actions.map(a => <div className="aa-finding" key={a.id}><div className="aa-ai-avatar">✦</div><div className="aa-finding-main"><h4>{a.title}</h4><p>{a.summary || a.description || `Proposed ${a.kind} action awaiting your approval.`}</p><div className="aa-finding-meta"><span>Prepared by AI Associate</span><span>{a.kind}</span><span>{ago(a.createdAt)}</span></div></div>
        <div className="aa-finding-actions"><button className="aa-review-btn" onClick={() => open({ type: 'review', action: a })}>Review</button><button className="aa-review-btn aa-accept" onClick={() => decide(a, 'approve')}>Approve</button></div></div>)}
      {!actions.length && <div className="aa-finding"><div className="aa-ai-avatar">✦</div><div className="aa-finding-main"><h4>Nothing waiting for you</h4><p>When the AI associate prepares work that needs your sign-off, it will appear here.</p></div></div>}
    </div>
  </section>;
}

// ---------------- Reports (sample report) ----------------
function Reports() {
  const ref = useRef<HTMLDivElement>(null);
  const download = () => {
    const w = window.open('', '_blank'); if (!w) return;
    w.document.write('<html><head><title>Purchase Verification Summary</title><style>body{font:14px Arial;max-width:760px;margin:50px auto;line-height:1.7;color:#26332e}h1{font-size:22px}h3{margin-top:26px}small{color:#667}</style></head><body>' + (ref.current?.innerHTML || '') + '</body></html>');
    w.document.close(); w.print();
  };
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return <section className="aa-page aa-active">
    <PageHead eyebrow="Audit outputs" title="Reports" sub="Generate clear summaries from reviewed audit work and findings."><button className="aa-btn aa-primary" onClick={download}>↓ Download sample report</button></PageHead>
    <div className="aa-grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 260px', alignItems: 'start' }}>
      <div className="aa-report-preview" ref={ref}><div className="aa-eyebrow">Northfield &amp; Co. · Audit working document</div><h2>Purchase Verification Summary</h2><div className="aa-sub">Riverview Steel Pvt. Ltd. &nbsp;·&nbsp; Statutory Audit &nbsp;·&nbsp; FY 2025–26<br />Prepared: {today} &nbsp;·&nbsp; Status: Draft for CA review</div>
        <h4>1. Objective</h4><p>To compare purchase register entries with the invoice documents made available in the Evidence Room and identify items requiring further verification.</p>
        <h4>2. Scope of checks</h4><p>500 purchase register entries were considered. 486 invoice documents were available in the selected evidence set. Checks included invoice reference matching, duplicate reference detection and amount comparison.</p>
        <h4>3. Preliminary exceptions</h4><p>18 potential exceptions were identified for professional review. These include possible duplicate references, amount differences and entries for which matching invoice evidence was not located.</p>
        <h4>4. Review note</h4><p>Exceptions are preliminary AI-assisted observations. The audit team should inspect original records, obtain explanations where appropriate and document final conclusions.</p>
        <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12, marginTop: 20, fontSize: 9, color: '#84918b' }}>Prepared with AI assistance · Not a final audit opinion</div></div>
      <div className="aa-card aa-mini-card"><h3>Available reports</h3><div className="aa-check-item"><span className="aa-check">✓</span><span>Investigation summary</span></div><div className="aa-check-item"><span className="aa-check">✓</span><span>Exception / findings register</span></div><div className="aa-check-item"><span className="aa-check">✓</span><span>Working paper export</span></div><div className="aa-check-item"><span className="aa-check aa-pending">↗</span><span>Engagement status report</span></div><p style={{ fontSize: 10, lineHeight: 1.5, color: 'var(--muted)', marginTop: 13 }}>Export creates a printable HTML report. Connect a document-generation service for PDF or Excel output.</p></div>
    </div>
  </section>;
}
