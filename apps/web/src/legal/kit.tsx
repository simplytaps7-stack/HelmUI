// @ts-nocheck
// Shared pieces of the legal workspace: routing, data loading, forms, status labels, page reader.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ExternalLink, FileUp } from 'lucide-react';
import { api, ApiClientError } from '../api';
import { useStore } from '../store';
import { Sheet } from '../ui';

// ---------------------------------------------------------------- routing: ?page=matter&matterId=…&tab=…
export type Route = Record<string, string>;
export const readRoute = (): Route => Object.fromEntries(new URLSearchParams(window.location.search));
export function useRoute(): [Route, (r: Route, replace?: boolean) => void] {
  const [route, set] = useState<Route>(readRoute);
  useEffect(() => { const on = () => set(readRoute()); window.addEventListener('popstate', on); return () => window.removeEventListener('popstate', on); }, []);
  const go = useCallback((r: Route, replace = false) => {
    const clean = Object.fromEntries(Object.entries(r).filter(([, v]) => v)); const qs = new URLSearchParams(clean).toString();
    window.history[replace ? 'replaceState' : 'pushState']({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`); set(clean);
    if (!replace) window.scrollTo({ top: 0 });
  }, []);
  return [route, go];
}
type Ctx = { route: Route; go: (r: Route, replace?: boolean) => void; notify: (m: string) => void; openPage: (p: PageRef) => void };
export const LegalCtx = createContext<Ctx>(null as any);
export const useLegal = () => useContext(LegalCtx);

// ---------------------------------------------------------------- data
export const errText = (e: any) => e?.message || 'Something went wrong. Please try again.';
/** Loads a path; keeps polling while poll(data) is true (documents being read). */
export function useLoad<T = any>(path: string | null, poll?: (d: T) => boolean) {
  const [state, setState] = useState<{ data?: T; error?: string; path?: string | null }>({}); const [tick, setTick] = useState(0);
  const pollRef = useRef(poll); pollRef.current = poll;
  useEffect(() => {
    if (!path) return; let live = true; let timer: any;
    api.get<T>(path).then((data) => { if (!live) return; setState({ data, path }); if (pollRef.current?.(data)) timer = setTimeout(() => setTick((n) => n + 1), 2000); },
      (e) => { if (live) setState((s) => ({ data: s.path === path ? s.data : undefined, error: errText(e), path })); });
    return () => { live = false; clearTimeout(timer); };
  }, [path, tick]);
  const fresh = state.path === path; // never show one matter's data under another
  return { data: fresh ? state.data : undefined, error: fresh ? state.error : undefined, reload: () => setTick((n) => n + 1) };
}
export type Loaded<T = any> = ReturnType<typeof useLoad<T>>;
export function Load({ of, children }: { of: Loaded; children: (d: any) => any }) {
  if (of.data !== undefined) return <>{of.error && <Notice tone="bad">{of.error}</Notice>}{children(of.data)}</>;
  if (of.error) return <Notice tone="bad" action="Try again" onAction={of.reload}>{of.error}</Notice>;
  return <div className="lg-loading" role="status" aria-label="Loading"><i /><i /><i /></div>;
}
/** Runs an action once at a time; errors become a message instead of vanishing. */
export function useAct() {
  const { notify } = useLegal(); const [busy, setBusy] = useState('');
  const act = async (key: string, fn: () => Promise<any>, done?: string | ((r: any) => string | void)) => {
    if (busy) return; setBusy(key);
    try { const r = await fn(); const msg = typeof done === 'function' ? done(r) : done; if (msg) notify(msg); return r ?? true; }
    catch (e) { notify(errText(e)); } finally { setBusy(''); }
  };
  return { busy, act };
}

// ---------------------------------------------------------------- text helpers
export const fmtDay = (d?: string | null) => d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'No date';
export const fmtWhen = (d?: string | null) => d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
export const label = (s?: string | null) => { const t = String(s || '').replace(/[_-]/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const TONE: Record<string, string> = { good: 'ready verified active approved open applied followed affirmed admitted done succeeded', warn: 'partial proposed unverified draft review queued processing on_hold alleged new privileged not_checked explained distinguished hearing', bad: 'failed rejected disputed overruled reversed doubted overdue superseded' };
const NAMES: Record<string, string> = { ready: 'Read', partial: 'Partly read', queued: 'Waiting', processing: 'Reading…', not_checked: 'Treatment not checked', review: 'In review', open: 'Confirmed', proposed: 'Needs review' };
export function Tag({ s, children }: { s?: string; children?: any }) {
  const tone = Object.keys(TONE).find((k) => TONE[k].split(' ').includes(String(s))) || '';
  return <span className={`lg-tag ${tone}`}>{children ?? NAMES[String(s)] ?? label(s)}</span>;
}

// ---------------------------------------------------------------- layout pieces
export function PageHead({ eyebrow, title, sub, children }: { eyebrow: string; title: any; sub?: any; children?: any }) {
  return <header className="lg-head"><div><div className="lg-eyebrow">{eyebrow}</div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="lg-actions">{children}</div>}</header>;
}
export function Panel({ title, actions, children, className = '' }: { title?: any; actions?: any; children: any; className?: string }) {
  return <section className={`lg-card ${className}`}>{(title || actions) && <div className="lg-card-head"><h2>{title}</h2>{actions && <div className="lg-actions">{actions}</div>}</div>}{children}</section>;
}
export const B = ({ kind = 'secondary', busy, children, ...p }: any) => <button type="button" className={`lg-btn ${kind}`} disabled={busy || p.disabled} {...p}>{children}</button>;
export function Empty({ title, children, action, onAction }: { title: string; children?: any; action?: string; onAction?: () => void }) {
  return <div className="lg-empty"><b>{title}</b>{children && <p>{children}</p>}{action && <B kind="primary" onClick={onAction}>{action}</B>}</div>;
}
export function Notice({ tone = '', children, action, onAction }: { tone?: string; children: any; action?: string; onAction?: () => void }) {
  return <div className={`lg-notice ${tone}`} role={tone === 'bad' ? 'alert' : 'status'}><span>{children}</span>{action && <button type="button" className="lg-link" onClick={onAction}>{action}</button>}</div>;
}
export function Tabs({ tabs, value, onChange, name }: { tabs: [string, string, number?][]; value: string; onChange: (v: string) => void; name: string }) {
  return <div className="lg-tabs" role="group" aria-label={name}>{tabs.map(([k, t, n]) => <button type="button" key={k} aria-pressed={value === k} onClick={() => onChange(k)}>{t}{n ? <em>{n}</em> : null}</button>)}</div>;
}
export function Item({ icon, title, sub, children, onClick }: { icon?: any; title: any; sub?: any; children?: any; onClick?: () => void }) {
  return <div className="lg-item">{icon && <span className="lg-ico" aria-hidden="true">{icon}</span>}<div className="lg-item-main">{onClick ? <button type="button" className="lg-item-title" onClick={onClick}>{title}</button> : <b>{title}</b>}{sub && <p>{sub}</p>}</div>{children && <div className="lg-item-side">{children}</div>}</div>;
}
export const Quote = ({ children, from, onOpen }: { children: any; from?: string; onOpen?: () => void }) => <blockquote className="lg-quote">{children}{from && <footer>{onOpen ? <button type="button" className="lg-link" onClick={onOpen}>{from}</button> : from}</footer>}</blockquote>;

// ---------------------------------------------------------------- forms: one field list, one submit
export type FieldDef = { name: string; label: string; type?: string; options?: [string, string][]; required?: boolean; placeholder?: string; hint?: string; half?: boolean; rows?: number };
export function Form({ fields, initial = {}, submit, onSubmit, onCancel, children }: { fields: FieldDef[]; initial?: any; submit: string; onSubmit: (v: any) => Promise<any>; onCancel?: () => void; children?: any }) {
  const [v, setV] = useState<any>(() => Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? (f.type === 'checkbox' ? false : f.options && f.required ? f.options[0]?.[0] ?? '' : '')])));
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const send = async (e: any) => {
    e.preventDefault(); if (busy) return; setErr(''); setBusy(true);
    try { await onSubmit(v); } catch (x: any) { const d = x instanceof ApiClientError && x.details; const first = d && (d.fieldErrors ? Object.entries(d.fieldErrors).map(([k, m]: any) => `${label(k)}: ${m?.[0]}`)[0] : Array.isArray(d) ? d[0]?.message : ''); setErr(first || errText(x)); } finally { setBusy(false); }
  };
  return <form className="lg-form" onSubmit={send}>
    {fields.map((f) => { const p = { value: v[f.name], required: f.required, placeholder: f.placeholder, onChange: (e: any) => setV({ ...v, [f.name]: e.target.value }) };
      if (f.type === 'checkbox') return <label key={f.name} className="lg-check"><input type="checkbox" checked={!!v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.checked })} /> {f.label}</label>;
      return <label key={f.name} className={f.half ? 'half' : ''}><span>{f.label}{f.required ? '' : <i> (optional)</i>}</span>
        {f.options ? <select {...p}>{!f.required && <option value="">Not set</option>}{f.options.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select> : f.type === 'textarea' ? <textarea rows={f.rows || 3} {...p} /> : <input type={f.type || 'text'} {...p} />}
        {f.hint && <small>{f.hint}</small>}</label>; })}
    {children}
    {err && <Notice tone="bad">{err}</Notice>}
    <div className="lg-actions">{onCancel && <B onClick={onCancel}>Cancel</B>}<button className="lg-btn primary" disabled={busy}>{busy ? 'Saving…' : submit}</button></div>
  </form>;
}
/** Blank text means "not given", so the API keeps its own defaults. */
export const given = (v: any) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== undefined && x !== null));
/** For edits: blank clears the field (dates clear to null). */
export const edited = (v: any, dates: string[] = []) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' && dates.includes(k) ? null : x]));
export const Modal = ({ title, sub, onClose, wide, children }: any) => <Sheet title={title} subtitle={sub} onClose={onClose} wide={wide}>{children}</Sheet>;
export function Confirm({ title, children, yes, onYes, onClose }: { title: string; children: any; yes: string; onYes: () => Promise<any>; onClose: () => void }) {
  const { busy, act } = useAct();
  return <Modal title={title} onClose={onClose}><p>{children}</p><div className="lg-actions"><B onClick={onClose}>Keep it</B><B kind="danger" busy={!!busy} onClick={async () => { if (await act('yes', onYes)) onClose(); }}>{yes}</B></div></Modal>;
}

// ---------------------------------------------------------------- files
export async function uploadFile(file: File): Promise<{ id: string; name: string }> {
  const res = await fetch(`/v1/legal/files?name=${encodeURIComponent(file.name)}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message || (res.status === 413 ? 'This file is too large for the server.' : `Upload failed (${res.status})`));
  return data.file;
}
export function DropZone({ onFiles, busy, multiple, children }: { onFiles: (f: File[]) => void; busy?: string; multiple?: boolean; children?: any }) {
  const [over, setOver] = useState(false); const take = (l: FileList | null) => { const f = [...(l || [])]; if (f.length && !busy) onFiles(multiple ? f : f.slice(0, 1)); };
  return <label className={`lg-drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}>
    <FileUp size={20} aria-hidden="true" /><b>{busy || children || 'Drop files here, or choose them'}</b><small>PDF, Word (.docx), text, or a JPG/PNG scan, up to 100 MB each</small>
    <input type="file" multiple={multiple} disabled={!!busy} accept=".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg" onChange={(e) => { take(e.target.files); e.target.value = ''; }} /></label>;
}

// ---------------------------------------------------------------- page reader: the words behind every quote
export type PageRef = { sourceId?: string; documentId?: string; page: number; quote?: string };
export const canOpen = (r: any) => !!(r?.page && (r.sourceId || r.documentId));
function Marked({ text, quote }: { text: string; quote?: string }) {
  const words = String(quote || '').replace(/^[…\s.]+|[…\s.]+$/g, '').split(/\s+/).filter(Boolean).slice(0, 60);
  if (words.length) { const m = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'i').exec(text); if (m) return <>{text.slice(0, m.index)}<mark ref={(el) => el?.scrollIntoView({ block: 'center' })}>{m[0]}</mark>{text.slice(m.index + m[0].length)}</>; }
  return <>{text}</>;
}
export function PageReader({ at, onPage }: { at: PageRef; onPage: (n: number) => void }) {
  const base = at.sourceId ? `/v1/legal/sources/${at.sourceId}` : `/v1/legal/documents/${at.documentId}`; const load = useLoad(`${base}/pages/${at.page}`);
  const [view, setView] = useState('text'); const [jump, setJump] = useState('');
  return <Load of={load}>{(p) => <div className="lg-reader">
    <div className="lg-reader-bar"><B disabled={p.page <= 1} onClick={() => onPage(p.page - 1)}>← Previous</B>
      <form onSubmit={(e) => { e.preventDefault(); const n = Number(jump); if (n >= 1 && n <= p.pageCount) onPage(n); setJump(''); }}><label>Page <input aria-label="Go to page" inputMode="numeric" value={jump} placeholder={String(p.page)} onChange={(e) => setJump(e.target.value)} /></label> of {p.pageCount}</form>
      <B disabled={p.page >= p.pageCount} onClick={() => onPage(p.page + 1)}>Next →</B>
      {p.fileUrl && <><Tabs name="Page view" tabs={[['text', 'Text'], ['original', 'Original']]} value={view} onChange={setView} /><a className="lg-link" href={p.fileUrl} target="_blank" rel="noreferrer">Open file <ExternalLink size={12} aria-hidden="true" /></a></>}</div>
    {view === 'original' && p.fileUrl ? <iframe key={p.fileUrl} title={`${p.title}, page ${p.page}`} src={p.fileUrl} /> : <div className="lg-page-text" tabIndex={0}>{p.text ? <Marked text={p.text} quote={at.quote} /> : <i>No text was found on this page.</i>}</div>}
    {p.method === 'ocr' && <small className="lg-muted">Read from a scan (OCR). Compare it with the original before quoting.</small>}
  </div>}</Load>;
}
export function PageSheet({ at, onClose }: { at: PageRef; onClose: () => void }) {
  const [page, setPage] = useState(at.page); const { go } = useLegal();
  return <Modal title="Source page" sub="The exact page behind this statement" onClose={onClose} wide><PageReader at={{ ...at, page, quote: page === at.page ? at.quote : undefined }} onPage={setPage} />
    {at.sourceId && <button type="button" className="lg-link" onClick={() => { onClose(); go({ page: 'source', sourceId: at.sourceId!, p: String(page) }); }}>Open in Legal Library</button>}</Modal>;
}

/** Chooses the matter for pages that work on one matter at a time. */
export function MatterPick({ value, onChange, all }: { value?: string; onChange: (id: string) => void; all?: string }) {
  const m = useLoad('/v1/legal/matters');
  return <Load of={m}>{(d) => d.matters.length ? <select className="lg-select" aria-label="Matter" value={value || ''} onChange={(e) => onChange(e.target.value)}><option value="">{all || 'Choose a matter'}</option>{d.matters.map((x: any) => <option key={x.id} value={x.id}>{x.title}</option>)}</select> : <span className="lg-muted">No matters yet</span>}</Load>;
}
export function useMatterOptions(): [string, string][] { const m = useLoad('/v1/legal/matters'); return (m.data?.matters || []).map((x: any) => [x.id, x.title]); }
export const useApp = () => useStore() as any;
