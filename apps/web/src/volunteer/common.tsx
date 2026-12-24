import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

// Shared pieces of the Volunteer Agent screens: photos, dates, status labels and one form dialog.
export type Any = any;
const PHOTO = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=85`;
const BY_CATEGORY: Record<string, string> = {
  Environment: '1531206715517-5c0ba140b2b8', Education: '1488521787991-ed7bbaae773c', 'Food support': '1593113598332-cd288d649433', Healthcare: '1542810634-71277d95dcbb',
  'Disaster relief': '1469571486292-0ba58a3f068b', 'Animal welfare': '1594708767771-a7502209ff51', Community: '1529156069898-49953e39b3ac',
};
export const CATEGORIES = [...Object.keys(BY_CATEGORY), 'Other'];
export const photoOf = (category: string, w = 700) => PHOTO(BY_CATEGORY[category] || '1511632765486-a01980e01a18', w);

export const fmt = (d: Any, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => (d ? new Date(d).toLocaleString('en-GB', o) : 'Date not set');
export const fmtAt = (d: Any) => fmt(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
export const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((100 * a) / b)) : 0);
export const hours = (minutes: number) => Math.round(minutes / 6) / 10;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const isOpen = (p: Any) => ['published', 'in_progress'].includes(p.status);

const LABEL: Record<string, [string, string]> = {
  draft: ['Draft', ''], awaiting_approval: ['Awaiting approval', 'amber'], published: ['Recruiting', 'green'], in_progress: ['In progress', 'violet'], completed: ['Completed', 'green'], cancelled: ['Cancelled', 'red'],
  not_started: ['Pending', ''], assigned: ['Assigned', 'violet'], blocked: ['Blocked', 'amber'], reported_complete: ['Reported · not verified', 'amber'], verified: ['Verified', 'green'],
  registered: ['Awaiting confirmation', 'amber'], confirmed: ['Confirmed', 'green'], waitlisted: ['Waiting list', ''], declined: ['Declined', 'red'], withdrawn: ['Withdrawn', 'red'],
  suggested: ['Suggested', 'violet'], proposed: ['Pending', 'amber'], accepted: ['Accepted', 'green'], removed: ['Removed', ''],
  needed: ['Needed', 'amber'], requested: ['Requested', 'amber'], promised: ['Promised', 'violet'], received: ['Ready', 'green'],
  submitted: ['Needs review', 'amber'], clarification: ['Clarification needed', 'red'], open: ['Open', 'amber'], resolved: ['Resolved', 'green'],
  scheduled: ['Scheduled', 'violet'], sending: ['Sending', 'violet'], sent: ['Sent', 'green'], partly_sent: ['Partly sent', 'amber'], not_configured: ['Channel not connected', 'amber'], outcome_unknown: ['Delivery not confirmed', 'red'], failed: ['Failed', 'red'],
  unverified: ['Not verified', 'amber'], pending: ['Verification pending', 'amber'], rejected: ['Verification declined', 'red'], active: ['Active', 'green'], inactive: ['Inactive', ''],
};
export const statusText = (s: string) => LABEL[s]?.[0] ?? s.replace(/_/g, ' ');
export const Pill = ({ s, tone, children }: { s?: string; tone?: string; children?: ReactNode }) => <span className={`v-pill ${tone ?? LABEL[s ?? '']?.[1] ?? ''}`}>{children ?? statusText(s ?? '')}</span>;
export const Progress = ({ value, label }: { value: number; label: string }) => <div className="v-progress" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${value}%` }} /></div>;
export const Stat = ({ label, value, foot, icon }: { label: string; value: ReactNode; foot: ReactNode; icon?: string }) => (
  <div className="v-card v-stat">
    {icon ? <div className="v-stat-top"><span className="v-stat-label">{label}</span><span className="v-stat-icon" aria-hidden="true">{icon}</span></div> : <div className="v-stat-label">{label}</div>}
    <div className="v-stat-value">{value}</div><div className="v-stat-foot">{foot}</div>
  </div>
);
export const Head = ({ kicker, title, sub, children }: { kicker: string; title: string; sub: string; children?: ReactNode }) => (
  <div className="v-pagehead"><div><div className="v-kicker">{kicker}</div><h1>{title}</h1><div className="v-subtitle">{sub}</div></div>{children}</div>
);
export const Section = ({ title, aside, children, style }: { title: ReactNode; aside?: ReactNode; children: ReactNode; style?: Any }) => (
  <div className="v-card v-section-card" style={style}><div className="v-section-head"><h3>{title}</h3>{aside}</div>{children}</div>
);
export const Row = ({ icon = '◇', title, text, time, pill, action }: { icon?: string; title: ReactNode; text?: ReactNode; time?: ReactNode; pill?: ReactNode; action?: ReactNode }) => (
  <div className="v-activity-row"><div className="v-activity-icon" aria-hidden="true">{icon}</div><div style={{ flex: 1, minWidth: 0 }}><strong>{title}</strong>{text && <p>{text}</p>}{time && <time>{time}</time>}{pill}</div>{action}</div>
);
export const TaskRow = ({ icon, title, small, right, children }: { icon?: ReactNode; title: ReactNode; small?: ReactNode; right?: ReactNode; children?: ReactNode }) => (
  <div className="v-task-row">{icon}<div className="v-task-main"><strong>{title}</strong>{small && <small>{small}</small>}{children}</div>{right}</div>
);
const TINT = [['#efe4d7', '#775d49'], ['#e3e9f3', '#52617c'], ['#f2e3e7', '#8b5364'], ['#e8e5d6', '#6e6845'], ['#e6dff0', '#6b5682']];
export const Avatar = ({ name }: { name: string }) => { const [background, color] = TINT[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TINT.length]; return <div className="v-mini-avatar" style={{ background, color }} aria-hidden="true">{initials(name)}</div>; };
export const Person = ({ name }: { name: string }) => <div className="v-person"><Avatar name={name} /><strong>{name}</strong></div>;
export const Empty = ({ children }: { children: ReactNode }) => <div className="v-empty-note">{children}</div>;
export const Photo = ({ category, alt = '', w, style, tag = true }: { category: string; alt?: string; w?: number; style?: Any; tag?: boolean }) => <div className="v-photo" style={style}><img src={photoOf(category, w)} alt={alt} loading="lazy" />{tag && <span className="v-photo-tag">{category}</span>}</div>;

// ---------- one dialog for every form ----------
export type Field = { n: string; l: string; t?: 'text' | 'textarea' | 'number' | 'date' | 'datetime-local' | 'select' | 'checkbox' | 'list' | 'email' | 'tel' | 'file'; o?: [string, string][]; full?: boolean; req?: boolean; ph?: string; min?: number };
export type FormSpec = { title: string; intro?: ReactNode; fields: Field[]; initial?: Any; submit: string; extra?: ReactNode; onSubmit: (values: Any, button?: string) => Promise<unknown> | void };
const pad = (n: number) => String(n).padStart(2, '0');
const toLocal = (iso: Any) => { if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function formValues(fields: Field[], raw: Any, initial: Any = {}) {
  const out: Any = {};
  for (const f of fields) {
    const v = raw[f.n];
    if (f.t === 'number') { if (v !== '' && v != null) out[f.n] = Number(v); }
    else if (f.t === 'datetime-local') { if (v) out[f.n] = new Date(v).toISOString(); else if (initial[f.n]) out[f.n] = null; }
    else if (f.t === 'list') out[f.n] = [...new Set(String(v ?? '').split(',').map((x) => x.trim()).filter(Boolean))];
    else if (f.t === 'checkbox') out[f.n] = Boolean(v);
    else if (f.t === 'select' || f.t === 'file') { if (v) out[f.n] = v; }
    else if (v || initial[f.n]) out[f.n] = String(v ?? '').trim();
  }
  return out;
}
export function Form({ spec, onDone, onCancel }: { spec: FormSpec; onDone?: () => void; onCancel?: () => void }) {
  const [v, setV] = useState<Any>(() => Object.fromEntries(spec.fields.map((f) => { const x = spec.initial?.[f.n]; return [f.n, f.t === 'datetime-local' ? toLocal(x) : f.t === 'list' ? (x ?? []).join(', ') : f.t === 'checkbox' ? Boolean(x) : x ?? (f.t === 'select' && f.req ? f.o?.[0]?.[0] ?? '' : '')]; })));
  const uid = useId(), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const submit = async (e: Any) => {
    e.preventDefault(); if (busy) return; setBusy(true); setErr('');
    try { await spec.onSubmit(formValues(spec.fields, v, spec.initial), e.nativeEvent?.submitter?.value); onDone?.(); } catch (x: Any) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return <form onSubmit={submit}>
    {spec.intro && <p style={{ fontSize: 11, color: 'var(--muted)', margin: '0 0 14px' }}>{spec.intro}</p>}
    <div className="v-form-grid">{spec.fields.map((f) => {
      const id = `${uid}-${f.n}`, common = { id, required: f.req, placeholder: f.ph }, set = (x: Any) => setV((o: Any) => ({ ...o, [f.n]: x }));
      if (f.t === 'checkbox') return <label key={f.n} className="v-check" style={{ gridColumn: f.full ? '1/-1' : undefined }}><input type="checkbox" checked={v[f.n]} onChange={(e) => set(e.target.checked)} /> {f.l}</label>;
      return <div key={f.n} className={`v-field ${f.full ? 'v-full' : ''}`}><label htmlFor={id}>{f.l.toUpperCase()}</label>
        {f.t === 'textarea' ? <textarea {...common} value={v[f.n]} onChange={(e) => set(e.target.value)} />
          : f.t === 'select' ? <select id={id} required={f.req} value={v[f.n]} onChange={(e) => set(e.target.value)}>{!f.req && <option value="">{f.ph ?? '—'}</option>}{f.o!.map(([x, l]) => <option key={x} value={x}>{l}</option>)}</select>
          : f.t === 'file' ? <input id={id} type="file" required={f.req} onChange={(e) => set(e.target.files?.[0])} />
          : <input {...common} type={!f.t || f.t === 'list' ? 'text' : f.t} min={f.min} value={v[f.n]} onChange={(e) => set(e.target.value)} />}
      </div>;
    })}</div>
    {err && <p role="alert" style={{ color: 'var(--danger)', fontSize: 11, margin: '12px 0 0' }}>{err}</p>}
    <div className="v-action-row">{onCancel && <button type="button" className="v-secondary" onClick={onCancel}>Cancel</button>}<button type="submit" className={spec.extra ? 'v-secondary' : 'v-primary'} disabled={busy}>{busy ? 'Please wait…' : spec.submit}</button>{spec.extra}</div>
  </form>;
}
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input,select,textarea,button:not([aria-label="Close"])')?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key); return () => { window.removeEventListener('keydown', key); before?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="v-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="v-card v-section-card" style={{ width: 'min(560px,100%)', maxHeight: '90vh', overflow: 'auto' }}>
    <div className="v-section-head"><h3>{title}</h3><button type="button" className="v-iconbutton" aria-label="Close" onClick={onClose}>×</button></div>{children}
  </div></div>;
}
// Validation errors from the API name the field; show the first one in words instead of "Request validation failed".
export function errText(e: Any): string {
  const d = e?.details, i = Array.isArray(d) ? d[0] : d?.issues?.[0] ?? (d?.fieldErrors && Object.entries(d.fieldErrors).map(([path, m]: Any) => ({ path: [path], message: m[0] }))[0]);
  return i?.message ? `${i.path?.length ? `${i.path.join('.')}: ` : ''}${i.message}` : e?.message || 'Something went wrong. Please try again.';
}
export async function copy(text: string) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }
export const go = (hash: string) => { window.location.hash = hash; };
export function useHash() {
  const [h, setH] = useState(window.location.hash);
  useEffect(() => { const on = () => setH(window.location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  return h;
}
