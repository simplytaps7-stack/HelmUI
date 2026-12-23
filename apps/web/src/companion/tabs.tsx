// @ts-nocheck
import { useEffect, useState } from 'react';
import { api } from '../api';
import { ErrorNotice, Field, Sheet } from '../ui';
import { LANGUAGES, canSpeak, speak } from './voice';

const C = '/v1/companion';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const clock = (t) => new Date(`2000-01-01T${t}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const dayWord = (d) => d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
export const tel = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;
export const errText = (e) => Object.values(e?.details?.fieldErrors || {}).flat()[0] || e?.message || 'Something went wrong. Please try again.';
export const sinceContact = (p) => { if (!p.lastContactAt) return ''; const n = Math.floor((Date.now() - Date.parse(p.lastContactAt)) / 86_400_000); return `last message ${n < 1 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`}`; };
const repeats = (r) => (r.days.length === 7 ? 'Every day' : r.days.length ? r.days.map((d) => DAYS[d]).join(', ') : r.dueAt ? dayWord(new Date(r.dueAt)) : 'Once');
const Empty = ({ children }) => <p className="hd-muted hd-pad">{children}</p>;
const Box = ({ title, action, children }) => <div className="hd-card hd-section">{title && <div className="hd-head"><h3>{title}</h3>{action}</div>}{children}</div>;
// Asks once more in place, so one wrong press never deletes anything.
function Remove({ what, onYes }) {
  const [sure, setSure] = useState(false);
  return sure ? <span className="hd-sure" role="group" aria-label={`Remove ${what}?`}>Sure? <button className="hd-danger" onClick={onYes}>Yes, remove</button><button className="hd-soft" onClick={() => setSure(false)}>No</button></span> : <button className="hd-soft" aria-label={`Remove ${what}`} onClick={() => setSure(true)}>Remove</button>;
}
const Toggle = ({ label, hint, on, onChange }) => <div className="hd-row"><div className="hd-grow"><strong>{label}</strong>{hint && <p>{hint}</p>}</div><button type="button" className={`hd-switch ${on ? 'hd-on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>{on ? 'On' : 'Off'}</button></div>;
const Select = ({ label, value, onChange, children }) => { const id = label.replace(/\s+/g, '-').toLowerCase(); return <div className="field"><label htmlFor={id}>{label}</label><select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>{children}</select></div>; };

export function DayRow({ item, act }) {
  const answer = (outcome, done) => void act(() => api.post(`${C}/reminders/${item.id}/respond`, { outcome }), done);
  return <div className={`hd-row hd-day ${item.state === 'done' ? 'hd-isdone' : ''}`}>
    <span className="hd-time">{item.source === 'calendar' && item.time === '00:00' ? 'All day' : clock(item.time)}</span>
    <div className="hd-grow"><strong>{item.title}</strong>{item.location && <p>{item.location}</p>}{item.state !== 'later' && <p>{{ done: 'Done', skipped: 'Skipped', due: 'Now', unanswered: 'No answer' }[item.state]}</p>}
      {item.source === 'reminder' && ['due', 'later'].includes(item.state) && <div className="hd-buttons"><button className="hd-primary" onClick={() => answer('done', 'Well done.')}>Done</button>{item.state === 'due' && <button className="hd-soft" onClick={() => answer('later', 'I will remind you again in 30 minutes.')}>In 30 min</button>}<button className="hd-soft" onClick={() => answer('skipped', 'Skipped for today.')}>Skip</button></div>}
    </div>
  </div>;
}

export function ReminderSheet({ value, act, onClose }) {
  const [f, setF] = useState(() => value ? { title: value.title, time: value.time, days: value.days, date: value.dueAt?.slice(0, 10) } : { title: '', time: '', days: [], date: new Date().toLocaleDateString('en-CA') });
  const [error, setError] = useState(''), set = (k, v) => setF({ ...f, [k]: v }), repeat = f.days.length === 7 ? 'daily' : f.days.length ? 'days' : 'once';
  const save = async (e) => { e.preventDefault(); const body = { title: f.title, time: f.time, days: f.days, ...(f.days.length ? {} : { date: f.date }) };
    try { await (value ? api.put(`${C}/reminders/${value.id}`, body) : api.post(`${C}/reminders`, body)); void act(async () => {}, 'Your reminder is saved.'); onClose(); } catch (err) { setError(errText(err)); } };
  return <Sheet title={value ? 'Change reminder' : 'Add a reminder'} onClose={onClose}><form className="hd-form" onSubmit={save}>
    <Field label="What should Helm remind you about?" value={f.title} required maxLength={200} placeholder="Take my tablets" onChange={(e) => set('title', e.target.value)} />
    <Field label="Time" type="time" value={f.time} required onChange={(e) => set('time', e.target.value)} />
    <Select label="How often" value={repeat} onChange={(v) => set('days', v === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : v === 'days' ? [new Date().getDay()] : [])}><option value="once">Once</option><option value="daily">Every day</option><option value="days">On some days</option></Select>
    {repeat === 'once' && <Field label="Date" type="date" value={f.date} required onChange={(e) => set('date', e.target.value)} />}
    {repeat === 'days' && <div className="hd-buttons" role="group" aria-label="Days">{DAYS.map((d, i) => <button type="button" key={d} className={f.days.includes(i) ? 'hd-primary' : 'hd-soft'} aria-pressed={f.days.includes(i)} onClick={() => set('days', f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i].sort())}>{d}</button>)}</div>}
    <ErrorNotice error={error} /><button className="hd-primary">Save reminder</button>
  </form></Sheet>;
}

export function UrgentSheet({ home, ask, onClose }) {
  const number = home?.profile.emergencyNumber || '112', who = (home?.people || []).filter((p) => p.emergency && p.type === 'person');
  return <Sheet title="Do you need urgent help?" onClose={onClose}><div className="hd-form">
    <a className="hd-danger hd-big" href={tel(number)}>Call {number} now</a>
    {who.filter((p) => p.phone).map((p) => <a key={p.id} className="hd-primary hd-big" href={tel(p.phone)}>Call {p.name}</a>)}
    {who.length > 0 ? <button className="hd-soft hd-big" onClick={() => { onClose(); ask('This is an emergency'); }}>Ask Helm to alert {who.map((p) => p.name).join(', ')}</button> : <p className="hd-muted">You have no emergency contacts yet. You can choose them in Family &amp; friends.</p>}
    <p className="hd-muted">Helm cannot call the emergency services by itself. The call is made from this phone or computer.</p>
  </div></Sheet>;
}

export function PeopleTab({ home, ask, navigate }) {
  const add = <button className="hd-link" onClick={() => navigate('oa-family')}>Add or change →</button>;
  return ['person', 'service'].map((type) => <Box key={type} title={type === 'person' ? 'Family and friends' : 'Services you use'} action={add}>
    {home.people.filter((p) => p.type === type).map((p) => <div key={p.id} className="hd-row"><span className="hd-avatar" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span><div className="hd-grow"><strong>{p.name}</strong><p>{[p.relation, p.phone || p.email, sinceContact(p)].filter(Boolean).join(' · ')}</p></div><div className="hd-buttons">{p.phone && <a className="hd-primary" href={tel(p.phone)}>Call</a>}{(p.phone || p.email) && <button className="hd-soft" onClick={() => ask(`Send a message to ${p.name}`)}>Message</button>}</div></div>)}
    {!home.people.some((p) => p.type === type) && <Empty>{type === 'person' ? 'No one here yet.' : 'Add your taxi, plumber or shop, and Helm can write to them for you.'}</Empty>}
  </Box>);
}

const ReminderRow = ({ r, act, setSheet }) => <div className="hd-row"><span className="hd-time">{clock(r.time)}</span><div className="hd-grow"><strong>{r.title}</strong><p>{repeats(r)}</p></div><div className="hd-buttons"><button className="hd-soft" aria-label={`Change ${r.title}`} onClick={() => setSheet(r)}>Change</button><Remove what={r.title} onYes={() => void act(() => api.delete(`${C}/reminders/${r.id}`), 'Reminder removed.')} /></div></div>;
const byTime = (a, b) => a.time.localeCompare(b.time);
export function RoutinesTab(tab) {
  const all = tab.home.reminders, add = <button className="hd-primary" onClick={() => tab.setSheet('reminder')}>＋ Add reminder</button>;
  return <><Box title="Every week" action={add}>{all.filter((r) => r.days.length).sort(byTime).map((r) => <ReminderRow key={r.id} r={r} {...tab} />)}{!all.some((r) => r.days.length) && <Empty>No routines yet. You can also say: "Remind me to take my tablets every day at 8".</Empty>}</Box>
    <Box title="Once">{all.filter((r) => !r.days.length).sort((a, b) => String(a.dueAt).localeCompare(String(b.dueAt))).map((r) => <ReminderRow key={r.id} r={r} {...tab} />)}{!all.some((r) => !r.days.length) && <Empty>Nothing here.</Empty>}</Box></>;
}
export function AppointmentsTab({ events, ...tab }) {
  const mine = tab.home.reminders.filter((r) => ['appointment', 'visit'].includes(r.category)), now = new Date().toISOString();
  const next = events.filter((e) => (e.end || e.start) >= now).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 20);
  return <><Box title="From your reminders" action={<button className="hd-primary" onClick={() => tab.setSheet('reminder')}>＋ Add</button>}>{mine.map((r) => <ReminderRow key={r.id} r={r} {...tab} />)}{!mine.length && <Empty>No appointments yet.</Empty>}</Box>
    <Box title="From your calendar" action={<button className="hd-link" onClick={() => tab.navigate('calendar')}>Open calendar →</button>}>{next.map((e) => <div key={e.id} className="hd-row"><div className="hd-grow"><strong>{e.title}</strong><p>{dayWord(new Date(e.start))}{e.allDay ? '' : `, ${new Date(e.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}{e.location ? ` · ${e.location}` : ''}</p></div></div>)}{!next.length && <Empty>Nothing coming up. Connect a calendar in Connected apps to see it here.</Empty>}</Box></>;
}
export function WellbeingTab(tab) {
  const mine = tab.home.reminders.filter((r) => ['medicine', 'meal', 'exercise'].includes(r.category)).sort(byTime);
  return <Box title="Your care reminders" action={<button className="hd-primary" onClick={() => tab.setSheet('reminder')}>＋ Add</button>}>
    {mine.map((r) => { const log = r.log.slice(-7), done = log.filter((l) => l.outcome === 'done').length; return <div key={r.id} className="hd-row"><span className="hd-time">{clock(r.time)}</span><div className="hd-grow"><strong>{r.title}</strong><p>{repeats(r)}{log.length ? ` · done ${done} of the last ${log.length} times` : ''}</p></div></div>; })}
    {!mine.length && <Empty>Add reminders for medicine, meals or a walk, and you will see here how it is going.</Empty>}
    <p className="hd-muted hd-pad">For questions about your health or medicine, please ask your doctor or pharmacist. <button className="hd-link" onClick={() => tab.ask('I would like someone to talk to')}>I'd like to talk</button></p>
  </Box>;
}

export function PlansTab({ home, ask }) {
  const [plans, setPlans] = useState(null), [error, setError] = useState('');
  useEffect(() => { api.get(`${C}/catalog`).then((r) => setPlans(r.workflows)).catch((e) => setError(errText(e))); }, []);
  return <><ErrorNotice error={error} /><div className="hd-plans">{(plans || []).map((w) => <article key={w.code} className="hd-card hd-section"><div className="hd-kicker">{w.code}</div><h3>{w.name}</h3><p>{w.description}</p><details><summary>What Helm does</summary><ol>{w.steps.filter((s) => !/nothing to send|a yes is needed/i.test(s)).map((s) => <li key={s}>{s}</li>)}</ol></details><button className={w.code === 'WF-10' ? 'hd-danger' : 'hd-primary'} onClick={() => ask(w.code === 'WF-10' ? 'This is an emergency' : `run ${w.code}`)}>Start</button></article>)}</div>
    <Box title="What Helm did">{home.cases.map((x) => <div key={x.id} className="hd-row"><div className="hd-grow"><strong>{x.title}</strong><p className="hd-pre">{x.say || 'Not finished.'}</p></div><small>{new Date(x.updatedAt).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></div>)}{!home.cases.length && <Empty>Nothing yet.</Empty>}</Box></>;
}

const NOBODY = { name: '', relation: '', phone: '', email: '', channel: '', type: 'person', updates: false, emergency: false };
function PersonForm({ value, act, onClose }) {
  const [f, setF] = useState(value), [error, setError] = useState(''), set = (k, v) => setF({ ...f, [k]: v });
  const save = async (e) => { e.preventDefault(); const { id, lastContactAt, ...body } = f; if (body.type === 'service') body.updates = body.emergency = false;
    try { await (id ? api.patch(`${C}/people/${id}`, body) : api.post(`${C}/people`, body)); void act(async () => {}, `${f.name} is saved.`); onClose(); } catch (err) { setError(errText(err)); } };
  return <Sheet title={value.id ? `Change ${value.name}` : 'Add a person or service'} onClose={onClose}><form className="hd-form" onSubmit={save}>
    <Select label="This is" value={f.type} onChange={(v) => set('type', v)}><option value="person">Family or friend</option><option value="service">A service, like a taxi or plumber</option></Select>
    <Field label="Name" required maxLength={100} value={f.name} onChange={(e) => set('name', e.target.value)} />
    <Field label={f.type === 'person' ? 'Who are they to you?' : 'What do they do?'} maxLength={60} placeholder={f.type === 'person' ? 'Daughter, neighbour…' : 'Taxi, plumber, grocery shop…'} value={f.relation} onChange={(e) => set('relation', e.target.value)} />
    <Field label="Phone number" type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
    <Field label="Email address" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />
    <Select label="Send messages by" value={f.channel} onChange={(v) => set('channel', v)}><option value="">Whatever works</option><option value="sms">Text message</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option></Select>
    {f.type === 'person' && <><Toggle label="May get daily updates" hint="Only how many planned things you finished. Never your conversations, and only when you say so." on={f.updates} onChange={(v) => set('updates', v)} /><Toggle label="Emergency contact" hint="Helm can alert them when you ask for urgent help." on={f.emergency} onChange={(v) => set('emergency', v)} /></>}
    <ErrorNotice error={error} /><button className="hd-primary">Save</button>
  </form></Sheet>;
}
function DailyUpdate({ home, act }) {
  const who = home.people.filter((p) => p.type === 'person' && p.updates).map((p) => p.name).join(', '), time = home.profile.familyUpdateTime;
  const save = (v) => void act(() => api.patch(`${C}/profile`, { familyUpdateTime: v }), v ? `Your update goes out every day at ${clock(v)}.` : 'Daily updates are off.');
  return <Box title="Daily update for your family">
    <Toggle label="Send it every day by itself" hint={who ? `To ${who}. It says only how many planned things you finished.` : 'First choose who: press Change next to a person and switch on "May get daily updates".'} on={Boolean(time)} onChange={(v) => save(v ? '19:00' : '')} />
    {time && <div className="hd-form"><Field label="Time" type="time" value={time} onChange={(e) => e.target.value && save(e.target.value)} /></div>}
  </Box>;
}
export function FamilyTab({ home, act }) {
  const [edit, setEdit] = useState(null);
  return <><Box title="People and services" action={<button className="hd-primary" onClick={() => setEdit(NOBODY)}>＋ Add</button>}>
    {home.people.map((p) => <div key={p.id} className="hd-row"><span className="hd-avatar" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span><div className="hd-grow"><strong>{p.name}</strong><p>{[p.relation, p.phone, p.email].filter(Boolean).join(' · ') || 'No phone or email yet'}</p><p>{p.updates && <span className="hd-pill hd-green">Daily updates</span>} {p.emergency && <span className="hd-pill hd-amber">Emergency contact</span>}</p></div><div className="hd-buttons"><button className="hd-soft" aria-label={`Change ${p.name}`} onClick={() => setEdit(p)}>Change</button><Remove what={p.name} onYes={() => void act(() => api.delete(`${C}/people/${p.id}`), `${p.name} was removed.`)} /></div></div>)}
    {!home.people.length && <Empty>Add the people you love, and the services you trust.</Empty>}
  </Box>
  <DailyUpdate home={home} act={act} />
  <p className="hd-muted hd-pad">Helm never shares your conversations. Nobody gets anything unless you say yes.</p>
  {edit && <PersonForm value={edit} act={act} onClose={() => setEdit(null)} />}</>;
}

export function NotesTab({ home, act }) {
  const [text, setText] = useState(''), [edit, setEdit] = useState(null);
  return <><Box title="Write a note"><form className="hd-form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => api.post(`${C}/notes`, { text }), 'Note saved.')) setText(''); }}><Field label="Your note" textarea rows={3} required maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} /><button className="hd-primary">Save note</button></form></Box>
    <Box title="Saved notes">{home.notes.map((n) => <div key={n.id} className="hd-row">{edit?.id === n.id
      ? <form className="hd-form hd-grow" onSubmit={async (e) => { e.preventDefault(); if (await act(() => api.put(`${C}/notes/${n.id}`, { text: edit.text }), 'Note saved.')) setEdit(null); }}><textarea className="input" aria-label="Change note" rows={3} required maxLength={4000} value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} /><div className="hd-buttons"><button className="hd-primary">Save</button><button type="button" className="hd-soft" onClick={() => setEdit(null)}>Cancel</button></div></form>
      : <><div className="hd-grow"><p className="hd-pre hd-note-text">{n.text}</p><small>{new Date(n.createdAt).toLocaleDateString([], { day: 'numeric', month: 'long' })}</small></div><div className="hd-buttons">{canSpeak && <button className="hd-soft" onClick={() => speak(n.text, home.profile)}>Read aloud</button>}<button className="hd-soft" onClick={() => setEdit(n)}>Change</button><Remove what="this note" onYes={() => void act(() => api.delete(`${C}/notes/${n.id}`), 'Note removed.')} /></div></>}</div>)}
    {!home.notes.length && <Empty>No notes yet. You can also say: "Note: the spare key is with Asha".</Empty>}</Box></>;
}

export function InformationTab({ home, act }) {
  const p = home.profile, [f, setF] = useState(p), set = (k, v) => setF({ ...f, [k]: v });
  const now = (patch, done = 'Saved.') => { setF({ ...f, ...patch }); void act(() => api.patch(`${C}/profile`, patch), done); };
  const zones = Intl.supportedValuesOf?.('timeZone') || [p.timezone];
  return <div className="hd-two">
    <Box title="About you"><form className="hd-form" onSubmit={(e) => { e.preventDefault(); void act(() => api.patch(`${C}/profile`, { name: f.name, city: f.city, language: f.language, timezone: f.timezone, likes: (Array.isArray(f.likes) ? f.likes : f.likes.split(',')).map((x) => x.trim()).filter(Boolean) }), 'Your information is saved.'); }}>
      <Field label="What should Helm call you?" maxLength={60} value={f.name} onChange={(e) => set('name', e.target.value)} />
      <Field label="Town or city" maxLength={80} value={f.city} onChange={(e) => set('city', e.target.value)} />
      <Field label="Things you enjoy" placeholder="Gardening, music" value={Array.isArray(f.likes) ? f.likes.join(', ') : f.likes} onChange={(e) => set('likes', e.target.value)} />
      <Select label="Language" value={f.language} onChange={(v) => set('language', v)}>{[...new Set([...Object.keys(LANGUAGES), p.language])].map((l) => <option key={l}>{l}</option>)}</Select>
      <Select label="Time zone" value={f.timezone} onChange={(v) => set('timezone', v)}>{[...new Set([p.timezone, ...zones])].map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</Select>
      <button className="hd-primary">Save</button><p className="hd-muted">Free conversation follows your language. Reminders and quick requests understand English for now.</p>
    </form></Box>
    <div className="hd-stack">
      <Box title="Reading and listening">
        <div className="hd-row"><div className="hd-grow"><strong>Text size</strong></div><div className="hd-buttons">{[['normal', 'Normal'], ['large', 'Large'], ['xlarge', 'Very large']].map(([v, l]) => <button key={v} className={p.textSize === v ? 'hd-primary' : 'hd-soft'} aria-pressed={p.textSize === v} onClick={() => now({ textSize: v })}>{l}</button>)}</div></div>
        <Toggle label="Read answers aloud" on={p.readAloud} onChange={(v) => now({ readAloud: v })} />
        <Toggle label="Speak slowly" on={p.speech === 'slow'} onChange={(v) => now({ speech: v ? 'slow' : 'normal' })} />
        <p className="hd-muted">Voice typing uses your browser's own speech service.</p>
      </Box>
      <Box title="Reminders"><Toggle label="Evening summary" hint="A short note at 8 in the evening, only for you." on={p.eveningSummary} onChange={(v) => now({ eveningSummary: v })} /></Box>
      <Box title="Urgent help">
        <form className="hd-form" onSubmit={(e) => { e.preventDefault(); now({ emergencyNumber: f.emergencyNumber }, 'Emergency number saved.'); }}><Field label="Emergency number where you live" type="tel" required value={f.emergencyNumber} onChange={(e) => set('emergencyNumber', e.target.value)} /><button className="hd-soft">Save number</button></form>
        <Toggle label="Alert my emergency contacts at once" hint="When you ask for urgent help, Helm writes to them without asking you again, and repeats it after 5 and 10 minutes if nobody answers." on={p.emergencyPreauth} onChange={(v) => now({ emergencyPreauth: v })} />
        <Toggle label="Show them where I am" hint="Only after you ask for urgent help, and only to the contacts who are alerted." on={p.shareLocation} onChange={(v) => { if (v) navigator.geolocation?.getCurrentPosition(() => {}, () => {}); now({ shareLocation: v }); }} />
        <p className="hd-muted">Helm cannot detect a fall or an illness. It acts only when you ask.</p>
      </Box>
    </div>
  </div>;
}
