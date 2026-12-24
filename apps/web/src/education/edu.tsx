import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { ErrorNotice, Sheet } from '../ui';
import { GoalsScreen, IdeasScreen, MemoryScreen, TasksScreen } from '../AgentScreens';
import { CalendarScreen, MailScreen } from '../Screens';
import PlaybooksScreen from '../PlaybooksScreen';

// Shared by the teacher and student workspaces: loading /v1/edu data, forms in the house Sheet, live audio rooms.
export type Any = any;
const changed = new EventTarget();
export const refreshEdu = () => changed.dispatchEvent(new Event('edu'));

/** Loads data for a key, again after every change made here and when the tab gets focus. A null key loads nothing. */
export function useLoad(key: string | null, load: () => Promise<Any>) {
  const [s, set] = useState({ data: null, error: '' } as Any); const fn = useRef(load); fn.current = load;
  useEffect(() => {
    set({ data: null, error: '' }); if (key === null) return;
    let live = true; const run = () => { fn.current().then((data) => { if (live) set({ data, error: '' }); }).catch((e) => { if (live) set((x: Any) => ({ ...x, error: e?.message || 'Could not load this.' })); }); };
    run(); changed.addEventListener('edu', run); window.addEventListener('focus', run);
    return () => { live = false; changed.removeEventListener('edu', run); window.removeEventListener('focus', run); };
  }, [key]);
  return s;
}
export const useEdu = (path: string | null) => useLoad(path, () => api.get(`/v1/edu${path}`));
export const problem = (e: Any) => { const d = e?.details; const first = d?.fieldErrors && Object.entries(d.fieldErrors)[0] as Any; return first ? `${first[0]}: ${first[1][0]}` : d?.formErrors?.[0] || e?.message || 'Something went wrong.'; };
/** Runs a change, says how it went, and reloads what is on screen. */
export function useAct() {
  const { notify, refresh } = useStore() as Any;
  return async (fn: () => Promise<Any>, done?: string | ((r: Any) => string)) => {
    try { const r = await fn(); refreshEdu(); refresh(); if (done) notify(typeof done === 'function' ? done(r) : done); return r ?? true; }
    catch (e) { notify(problem(e)); return null; }
  };
}
export const runTool = async (name: string, input: Any = {}) => (await api.post<Any>(`/v1/agent/tools/${name}/execute`, { input })).output;

export const day = (d: string | Date | null, o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => (d ? new Date(d).toLocaleDateString(undefined, o) : '—');
export const clock = (d: string | Date) => new Date(d).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
export const dayClock = (d: string | null) => (d ? `${day(d)}, ${clock(d)}` : 'No date');
export const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
export const pct = (n: number | null | undefined) => (n == null ? '—' : `${n}%`);
export const iso = (v: string) => (v ? new Date(v).toISOString() : null);
export const localInput = (d: string | Date | null) => { if (!d) return ''; const x = new Date(d); return new Date(x.getTime() - x.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
export function downloadCsv(name: string, rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; }; // a leading ' stops spreadsheets from running names as formulas
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function Note({ error, empty, children }: { error?: string; empty?: boolean; children?: Any }) { return error ? <div className="empty-note" role="alert">{error}</div> : empty ? <div className="empty-note">{children}</div> : null; }

export type FieldDef = { name: string; label: string; type?: string; options?: [string, string][]; value?: string | number | null; required?: boolean; placeholder?: string; min?: number; max?: number; multiple?: boolean; rows?: number };
export function Fields({ fields }: { fields: FieldDef[] }) {
  return <>{fields.map(({ name, label, type = 'text', options, value, rows = 4, multiple, ...f }) => <div className="field" key={name}><label htmlFor={`f-${name}`}>{label}</label>
    {options ? <select id={`f-${name}`} name={name} className="input" defaultValue={multiple ? undefined : value ?? ''} multiple={multiple} size={multiple ? Math.min(6, options.length || 1) : undefined} required={f.required}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      : type === 'textarea' ? <textarea id={`f-${name}`} name={name} className="input" rows={rows} defaultValue={value ?? ''} required={f.required} placeholder={f.placeholder} />
        : <input id={`f-${name}`} name={name} type={type} className="input" defaultValue={value ?? ''} {...f} />}</div>)}</>;
}
/** A form in a sheet. `onSave` gets the values; throwing keeps the sheet open and shows why, returning a text shows it afterwards. */
export function FormSheet({ title, subtitle, fields, submit = 'Save', onSave, onClose, children, extra }: { title: string; subtitle?: string; fields: FieldDef[]; submit?: string; onSave: (v: Record<string, string>, all: FormData) => Promise<Any>; onClose: () => void; children?: Any; extra?: Any }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const { refresh, notify } = useStore() as Any;
  const send = async (e: Any) => {
    e.preventDefault(); const all = new FormData(e.currentTarget); setBusy(true); setError('');
    try { const r = await onSave(Object.fromEntries([...all].map(([k, v]) => [k, String(v)])), all); refreshEdu(); refresh(); notify(typeof r === 'string' ? r : 'Saved.'); onClose(); } catch (x) { setError(problem(x)); setBusy(false); }
  };
  return <Sheet title={title} subtitle={subtitle} onClose={onClose}><form className="stack" onSubmit={send}><Fields fields={fields} />{children}<ErrorNotice error={error} /><div className="row" style={{ flexWrap: 'wrap' }}><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : submit}</button><button type="button" className="btn" onClick={onClose}>Cancel</button>{extra}</div></form></Sheet>;
}

/** Audio room: a class session or the voice assistant. `path` returns { url, token }. */
export function LiveRoom({ path, title, subtitle, onClose }: { path: string; title: string; subtitle: string; onClose: () => void }) {
  const [state, setState] = useState('Connecting…'); const [error, setError] = useState(''); const [mic, setMic] = useState(false); const [people, setPeople] = useState([] as Any[]); const [silent, setSilent] = useState(false);
  const room = useRef(null as Any); const box = useRef(null as Any);
  useEffect(() => {
    let gone = false;
    (async () => {
      const { Room, RoomEvent } = await import('livekit-client'); if (gone) return;
      const j = await api.post<Any>(path); if (gone) return;
      const r = new Room(); room.current = r;
      const sync = () => { if (gone) return; setPeople([r.localParticipant, ...r.remoteParticipants.values()].map((p, i) => ({ id: p.identity, name: i ? p.name || 'Assistant' : 'You', speaking: p.isSpeaking }))); setMic(r.localParticipant.isMicrophoneEnabled); };
      for (const e of [RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.ActiveSpeakersChanged, RoomEvent.LocalTrackPublished, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted]) r.on(e as Any, sync);
      r.on(RoomEvent.TrackSubscribed, (t) => { box.current?.append(t.attach()); }); r.on(RoomEvent.TrackUnsubscribed, (t) => { t.detach().forEach((x) => x.remove()); });
      r.on(RoomEvent.AudioPlaybackStatusChanged, () => setSilent(!r.canPlaybackAudio)); r.on(RoomEvent.Disconnected, () => { if (!gone) setState('Call ended'); });
      await r.connect(j.url, j.token); if (gone) { void r.disconnect(); return; }
      setState('Connected'); sync(); await r.localParticipant.setMicrophoneEnabled(true).catch(() => setError('Your microphone is off or blocked. You can still listen.')); sync();
    })().catch((e) => { if (!gone) { setState('Not connected'); setError(problem(e)); } });
    return () => { gone = true; void room.current?.disconnect(); };
  }, [path]);
  const alone = state === 'Connected' && people.length < 2 && path.endsWith('/assistant');
  useEffect(() => { if (!alone) return; const t = setTimeout(() => setError('The assistant did not join. It may be busy or not running. Leave and try again in a minute.'), 12_000); return () => { clearTimeout(t); setError(''); }; }, [alone]);
  const live = state === 'Connected';
  return <Sheet title={title} subtitle={subtitle} onClose={onClose}><div className="stack">
    <div role="status">{state}</div><ErrorNotice error={error} />
    {people.map((p) => <div className="task" key={p.id}><div className="mini-avatar">{initials(p.name)}</div><div><strong>{p.name}</strong><small>{p.speaking ? 'Speaking' : 'In the room'}</small></div></div>)}
    <div className="row" style={{ flexWrap: 'wrap' }}>{silent && <button className="btn primary" onClick={() => void room.current?.startAudio()}>Turn sound on</button>}{live && <button className="btn" onClick={() => void room.current?.localParticipant.setMicrophoneEnabled(!mic).catch(() => setError('Your microphone is off or blocked.'))}>{mic ? 'Mute' : 'Unmute'}</button>}<button className="btn" onClick={onClose}>Leave</button></div>
    <div ref={box} hidden />
  </div></Sheet>;
}

// ---------- personal records: plans, research, exams, applications ----------
export const KIND: Record<string, string> = { assignment: 'Assignment', exam: 'Exam', scholarship: 'Scholarship', application: 'Application', project: 'Project', goal: 'Goal', study_plan: 'Study plan', research: 'Research', lesson_plan: 'Lesson plan', progress_report: 'Report', note: 'Note' };
const itemText = (x: Any): string => (typeof x === 'string' ? x : x?.title || x?.name || x?.file || '');
export function RecordSheet({ record: r, onClose }: { record: Any; onClose: () => void }) {
  const act = useAct(); const [data, setData] = useState(r.data || {}); const steps: Any[] = data.steps || [];
  const save = async (next: Any) => { const old = data; setData(next); if (!(await act(() => api.patch(`/v1/edu/records/${r.id}`, { data: next })))) setData(old); };
  const status = async (s: string) => { if (await act(() => api.patch(`/v1/edu/records/${r.id}`, { status: s }))) onClose(); };
  return <FormSheet title={r.title} subtitle={`${KIND[r.kind] ?? r.kind}${r.dueAt ? ` · due ${dayClock(r.dueAt)}` : ''}`} onClose={onClose}
    fields={[{ name: 'title', label: 'Title', value: r.title, required: true }, { name: 'dueAt', label: 'Date', type: 'datetime-local', value: localInput(r.dueAt) }, { name: 'text', label: r.kind === 'research' || r.kind === 'lesson_plan' ? 'Text' : 'Notes', type: 'textarea', rows: data.text ? 14 : 3, value: data.text || '' }]}
    onSave={(v) => api.patch(`/v1/edu/records/${r.id}`, { title: v.title, dueAt: iso(v.dueAt), data: { ...data, text: v.text } })}
    extra={<>{r.status === 'open' ? <button type="button" className="btn" onClick={() => void status('done')}>Mark as done</button> : <button type="button" className="btn" onClick={() => void status('open')}>Open again</button>}<button type="button" className="btn" onClick={() => void status('archived')}>Archive</button></>}>
    {steps.length > 0 && <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="label">Steps</legend>{steps.map((s, i) => <label key={i} style={{ display: 'flex', gap: 8, padding: '5px 0' }}><input type="checkbox" checked={!!s.done} onChange={() => void save({ ...data, steps: steps.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })} />{s.title}</label>)}</fieldset>}
    {[['Plan', data.plan], ['Schedule', data.schedule]].map(([t, list]) => Array.isArray(list) && list.length > 0 && <div key={t as string}><div className="label">{t as string}</div>{list.map((x: Any, i: number) => <div key={i} style={{ padding: '4px 0' }}><b>{x.date ? day(`${x.date}T12:00`, { weekday: 'short', month: 'short', day: 'numeric' }) : ''}</b> {Array.isArray(x.tasks) ? x.tasks.join(', ') || 'Free' : x.step || itemText(x)}</div>)}</div>)}
    {Array.isArray(data.sources) && data.sources.length > 0 && <div><div className="label">Sources</div>{data.sources.map((s: Any, i: number) => <div key={i}>[{i + 1}] {itemText(s)}</div>)}</div>}
  </FormSheet>;
}
export function Records({ kinds, empty, limit = 100 }: { kinds: string[]; empty: string; limit?: number }) {
  const { data, error } = useLoad(kinds.join(), async () => (await Promise.all(kinds.map((k) => api.get<Any>(`/v1/edu/records?kind=${k}`)))).flatMap((r) => r.records)); const [open, setOpen] = useState(null as Any);
  const rows = (data || []).filter((r: Any) => r.status !== 'archived').sort((a: Any, b: Any) => Number(a.status === 'done') - Number(b.status === 'done') || (a.dueAt || '9').localeCompare(b.dueAt || '9')).slice(0, limit);
  return <><Note error={error} empty={!!data && !rows.length}>{empty}</Note>{rows.map((r: Any) => { const s = r.data?.steps || []; return <button type="button" className="task row-btn" key={r.id} onClick={() => setOpen(r)}><div className="task-ico">▤</div><div><strong>{r.title}</strong><small>{KIND[r.kind] ?? r.kind}{r.dueAt ? ` · ${dayClock(r.dueAt)}` : ''}{s.length ? ` · ${s.filter((x: Any) => x.done).length} of ${s.length} steps` : ''}</small></div><span className={`status ${r.status === 'done' ? '' : r.dueAt && new Date(r.dueAt) < new Date() ? 'late' : 'pending'}`}>{r.status === 'done' ? 'Done' : r.dueAt && new Date(r.dueAt) < new Date() ? 'Overdue' : 'Open'}</span></button>; })}{open && <RecordSheet record={open} onClose={() => setOpen(null)} />}</>;
}
export function AddRecord({ kinds, onClose }: { kinds: string[]; onClose: () => void }) {
  return <FormSheet title="Add" onClose={onClose} fields={[{ name: 'kind', label: 'Type', options: kinds.map((k) => [k, KIND[k]]), value: kinds[0] }, { name: 'title', label: 'Title', required: true }, { name: 'dueAt', label: 'Date', type: 'datetime-local' }, { name: 'text', label: 'Notes', type: 'textarea' }]}
    onSave={async (v) => { if (['study_plan', 'note', 'lesson_plan'].includes(v.kind)) return api.post('/v1/edu/records', { kind: v.kind, title: v.title, dueAt: iso(v.dueAt), data: { text: v.text } });
      const { record } = await runTool('edu_record_add', { kind: v.kind, title: v.title, text: v.title, ...(v.dueAt ? { dueAt: iso(v.dueAt) } : {}) }); // adds the usual steps for this type
      if (v.text) await api.patch(`/v1/edu/records/${record.id}`, { data: { ...(await api.get<Any>(`/v1/edu/records?kind=${v.kind}`)).records.find((r: Any) => r.id === record.id)?.data, text: v.text } }); }} />;
}
/** Reminder and message settings, plus the time zone the server plans with. */
export function EduSettings({ teacher, onClose }: { teacher?: boolean; onClose: () => void }) {
  const { data, error } = useEdu('/settings'); const s = data?.settings; const n = (name: string, label: string, min: number, max: number): FieldDef => ({ name, label, type: 'number', value: s?.[name], min, max, required: true });
  if (!s) return <Sheet title="Settings" onClose={onClose}><Note error={error} empty>Loading…</Note></Sheet>;
  const nums = [n('sessionReminderMinutes', 'Remind me before a session (minutes)', 5, 1440), ...(teacher ? [n('attendanceGraceMinutes', 'Ask for attendance after (minutes)', 0, 1440), n('maxMessagesPer24h', 'Most messages per student in 24 hours', 1, 20), n('attendanceRiskPct', 'Attendance needs support below (%)', 1, 100), n('averageRiskPct', 'Average needs support below (%)', 1, 100), n('missingWorkRisk', 'Missing assignments that need support', 1, 50), n('reviewBacklogDays', 'Work is waiting too long after (days)', 1, 60)] : [])];
  return <FormSheet title="Settings" onClose={onClose} fields={[{ name: 'timezone', label: 'Time zone', value: s.timezone, required: true }, { name: 'remindersEnabled', label: 'Reminders', options: [['true', 'On'], ['false', 'Off']], value: String(s.remindersEnabled) }, { name: 'paused', label: 'All automation', options: [['false', 'Running'], ['true', 'Paused']], value: String(s.paused) }, ...nums]}
    onSave={(v) => api.patch('/v1/edu/settings', { timezone: v.timezone, remindersEnabled: v.remindersEnabled === 'true', paused: v.paused === 'true', ...Object.fromEntries(nums.map((f) => [f.name, Number(v[f.name])])) })} />;
}
/** Dates are shown in the browser's time zone; the server plans in the saved one. Offer to make them the same. */
export function ZoneHint() {
  const { data } = useEdu('/settings'); const act = useAct(); const here = Intl.DateTimeFormat().resolvedOptions().timeZone; const saved = data?.settings?.timezone;
  return saved && saved !== here ? <div className="zone-hint" role="status">Class times are planned in {saved}, but you are in {here}. <button className="btn" onClick={() => void act(() => api.patch('/v1/edu/settings', { timezone: here }), `Time zone set to ${here}.`)}>Use {here}</button></div> : null;
}
/** Shared Helm screens, reached from links in the chat and the review sheets. */
export const SHARED: Record<string, Any> = { workflow: PlaybooksScreen, mail: MailScreen, calendar: CalendarScreen, tasks: TasksScreen, goals: GoalsScreen, ideas: IdeasScreen, memory: MemoryScreen };
/** The shared screens move with store.navigate(); this turns that into a page of the workspace. */
export function useSharedNavigation(go: (id: string) => void, alias: Record<string, string>) {
  const fn = useRef(go); fn.current = go;
  useEffect(() => { const on = (e: Any) => { if (e.detail !== 'chat') fn.current(alias[e.detail] ?? e.detail); }; window.addEventListener('helm:navigate', on); return () => window.removeEventListener('helm:navigate', on); }, []);
}
/** All pages on a phone, where the sidebar is hidden. */
export function PhoneMenu({ pages, view, go, onSettings, onSignOut }: { pages: [string, string][]; view: string; go: (id: string) => void; onSettings: () => void; onSignOut: () => void }) {
  return <select className="phone-menu" aria-label="Go to page" value={pages.some(([id]) => id === view) ? view : ''} onChange={(e) => { const v = e.target.value; if (v === '!settings') onSettings(); else if (v === '!out') onSignOut(); else go(v); }}><option value="" disabled>Menu</option>{pages.map(([id, t]) => <option key={id} value={id}>{t}</option>)}<option value="!settings">Settings</option><option value="!out">Sign out</option></select>;
}
export function Toast() { const { toast } = useStore() as Any; return <div className={`toast${toast ? ' show' : ''}`} role="status">{toast}</div>; }
