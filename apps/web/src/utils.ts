// @ts-nocheck
export const colors = {
  canvas: 'var(--bg)', card: 'var(--surface)', text: 'var(--text)', muted: 'var(--muted)', line: 'var(--line)', blue: 'var(--accent-tint)', blueDark: 'var(--accent)', sky: 'var(--accent-soft)', green: 'var(--success-soft)', lavender: 'var(--violet-soft)', orange: 'var(--warm-soft)', danger: 'var(--danger)',
};
export const uid = (p = 'id') => `${p}-${Math.random().toString(36).slice(2, 10)}`;
export const nowIso = () => new Date().toISOString();
export function fmtDate(value: string, opts?: Intl.DateTimeFormatOptions) {
  const d = new Date(value); return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-US', opts || { month: 'short', day: 'numeric' });
}
export function fmtTime(value: string, timeZone?: string) {
  const d = new Date(value); return Number.isNaN(d.getTime()) ? value : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
}
export function fmtDateTime(value: string) { return `${fmtDate(value, { year: 'numeric', month: 'short', day: 'numeric' })} - ${fmtTime(value)}`; }
export function cleanText(value: unknown) {
  if (typeof value === 'string') {
    const v = value.trim();
    if (!v || v === '[object Object]') return '';
    return v;
  }
  if (value == null) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(cleanText).filter(Boolean).join(' ').trim();
  if (typeof value === 'object') {
    const o = value as any;
    for (const k of ['text','body','plain','content','message','snippet','preview','value']) {
      const s = cleanText(o[k]);
      if (s) return s;
    }
    return '';
  }
  return '';
}
export function relativeDate(value: string) {
  const t = Date.parse(value); if (!Number.isFinite(t)) return value; const diff = Date.now() - t; if (diff < -60000) return fmtDate(value); const e = Math.max(0, diff);
  if (e < 60000) return 'Just now'; if (e < 3600000) return `${Math.floor(e / 60000)}m ago`; if (e < 86400000) return `${Math.floor(e / 3600000)}h ago`; return fmtDate(value);
}
export function resultSummary(value?: string) { return !value ? '' : /^Saved to (?:sample|local) sent mail/.test(value) ? 'Reply saved in your local Sent mail.' : value; }
export function statusLabel(value: string) { return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()); }
export function browserSite(value: string) { try { return new URL(value).hostname.replace(/^www\./, '') || 'Browser'; } catch { return 'Browser'; } }
export function browserAddress(value: string) {
  const input = value.trim();
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(input) ? input : `https://${input}`);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || /\s/.test(input)) throw new Error();
    return url.href;
  } catch {
    throw new Error('Enter a website address, like example.com or https://news.ycombinator.com.');
  }
}
export function localDateTime(value: string, timeZone: string) {
  const d = new Date(value); if (Number.isNaN(d.getTime())) return { date: value.slice(0, 10), time: value.slice(11, 16) };
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const p = (n: Intl.DateTimeFormatPartTypes) => parts.find((x) => x.type === n)?.value || '';
  return { date: `${p('year')}-${p('month')}-${p('day')}`, time: `${p('hour')}:${p('minute')}` };
}
export function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max, n)); }

// Playbooks: the same playbook is shown once. Same = same name (ignoring the "(auto draft)" / "(from run)" ending) and same steps.
const sorted = (v: any): any => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
const COPY_ENDING = /( \((auto draft|from run)\))+$/i;
export function playbookKey(name: string, steps: any[] = []) {
  return JSON.stringify([name.trim().replace(COPY_ENDING, '').toLowerCase(), ...steps.map((s) => [s.kind, s.title, sorted(s.inputs || {}), s.dependsOn || [], !!s.requiresApproval, s.successCriteria || '', s.errorPolicy || 'fail'])]);
}
const keyOf = (p: any) => playbookKey(p.name, p.latest?.steps);
/** Keeps the most useful copy. A scheduled copy is never hidden, because it runs on its own. */
export function uniquePlaybooks<T>(list: T[]): T[] {
  const rank = (p: any) => (p.metadata?.schedule ? 4 : 0) + (p.latest?.status === 'published' ? 2 : 0) + (COPY_ENDING.test(p.name) ? 0 : 1);
  const best = new Map<string, any>();
  for (const p of list as any[]) { const kept = best.get(keyOf(p)); if (!kept || rank(p) > rank(kept)) best.set(keyOf(p), p); }
  return list.filter((p: any) => best.get(keyOf(p)) === p || p.metadata?.schedule);
}
export const playbookCopies = <T,>(all: T[], one: T): T[] => all.filter((p: any) => p !== one && p.id !== (one as any).id && keyOf(p) === keyOf(one) && !p.metadata?.schedule);
