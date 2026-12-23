// @ts-nocheck
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import ChatScreen from '../Chat';
import { Details } from '../Details';
import PlaybooksScreen from '../PlaybooksScreen';
import { ActivityScreen, CalendarScreen, ComputerScreen, FilesScreen, MailScreen } from '../Screens';
import { AppsScreen, GoalsScreen, IdeasScreen, MemoryScreen, TasksScreen } from '../AgentScreens';
import { FeedbackDialog } from '../real-estate/Feedback';
import { AppointmentsTab, FamilyTab, InformationTab, NotesTab, PeopleTab, PlansTab, ReminderSheet, RoutinesTab, UrgentSheet, WellbeingTab, dayWord, errText, tel } from './tabs';
import Settings from './Settings';
import { useNotifications } from './useNotifications';
import '../real-estate/real-estate-workspace.css'; // FeedbackDialog is styled there, scoped to .re21
import './dashboard-html.css';
import './dashboard.css';

const LiveVoice = lazy(() => import('./LiveVoice')); // keeps the LiveKit client out of the first load

// Dashboard. Design: Docs/older-adult/helm-premium-senior-dashboard.html, as React components, with real data in place of its samples.
const MAIN = [['chat', '◉', 'Chat'], ['activity', '◷', 'Activity'], ['workflow', '⌘', 'Workflow'], ['oa-day', '⌂', 'My Helm']];
const TABS = [['oa-day', '▦', 'My day'], ['oa-people', '♙', 'My people'], ['oa-routines', '⌂', 'My routines'], ['oa-appointments', '◇', 'Appointments'], ['oa-wellbeing', '✳', 'Wellbeing'], ['oa-plans', '⌘', 'Helpful plans'], ['calendar', '▣', 'Calendar'], ['oa-family', '♧', 'Family & friends'], ['oa-notes', '▤', 'My notes'], ['oa-info', '▥', 'My information']];
const MORE = [['oa-voice', '◉', 'Live voice call'], ['mail', '✉', 'Email'], ['files', '▤', 'Files'], ['computer', '▭', 'Browser & computer'], ['apps', '⌗', 'Connected apps'], ['tasks', '☑', 'Tasks'], ['goals', '◎', 'Goals'], ['ideas', '✧', 'Ideas'], ['memory', '◍', 'What Helm remembers'], ['oa-settings', '⚙', 'Settings']];
const HEAD = {
  chat: ['Your friendly companion', 'What would you like help with?', 'Ask Helm a question, make a plan or get help with something on your mind.', 'Chat with Helm'],
  activity: ['Your plans and reminders', 'A little help, right on time.', 'See what’s coming up, what Helm has helped with and what needs your attention.', 'Reminders & activity'],
  workflow: ['Everyday helpers', 'Simple routines that make life easier.', 'Helpful step-by-step plans you can use whenever you need them.', 'Helpful plans'],
  'oa-day': ['Your personal space', 'A clearer view of your day.', 'Your plans, people and everyday reminders, all in one calm place.'],
  'oa-people': ['Your personal space', 'My people.', 'Keep family, friends and important contacts close at hand.'],
  'oa-routines': ['Your personal space', 'My routines.', 'Simple everyday routines and reminders, organized in one place.'],
  'oa-appointments': ['Your personal space', 'Appointments.', 'See upcoming appointments and the details you may need.'],
  'oa-wellbeing': ['Your personal space', 'Wellbeing.', 'Gentle ideas for movement, connection and feeling your best.'],
  'oa-plans': ['Your personal space', 'Helpful plans.', 'Easy step-by-step guides for everyday activities.'],
  calendar: ['Your personal space', 'Calendar.', 'Keep important dates and plans easy to see.'],
  'oa-family': ['Your personal space', 'Family & friends.', 'Stay connected with the people who matter to you.'],
  'oa-notes': ['Your personal space', 'My notes.', 'Keep useful notes and information together.'],
  'oa-info': ['Your personal space', 'My information.', 'Find your saved information in a clear, simple view.'],
  'oa-voice': ['Live voice call', 'Just talk.', 'A spoken conversation with Helm.'],
  mail: ['Email', 'Your messages.', 'Read and answer. Nothing is sent without your OK.'], files: ['Files', 'Your papers and photos.', 'Documents you saved or shared with Helm.'],
  computer: ['Browser & computer', 'Helm at the keyboard.', 'Watch what Helm does on a screen, and take over any time.'], apps: ['Connected apps', 'Everything, in conversation.', 'The services Helm may use for you.'],
  tasks: ['Tasks', 'Work in progress.', 'Longer jobs Helm is doing for you.'], goals: ['Goals', 'Something to look forward to.', 'Plans with more than one step.'], ideas: ['Ideas', 'A few suggestions.', 'Things Helm noticed that may help.'],
  memory: ['What Helm remembers', 'Your choice, always.', 'See it, change it, or remove it.'], 'oa-settings': ['Settings', 'Your settings.', 'Alerts, assistant and starting fresh.'],
};
// Screens shared with the rest of Helm.
const CLASSIC = { calendar: <CalendarScreen />, mail: <MailScreen />, files: <FilesScreen />, apps: <AppsScreen />, tasks: <TasksScreen />, goals: <GoalsScreen />, ideas: <IdeasScreen />, memory: <MemoryScreen />, computer: <ComputerScreen /> };
const PHOTO = {
  person: 'photo-1511632765486-a01980e01a18', routine: 'photo-1506126613408-eca07ce68773', list: 'photo-1517842645767-c639042777db',
};
const photo = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=700&q=85`;

export default function Dashboard() {
  const store = useStore(), { section, navigate, ask, aiBusy, workspace, theme, setTheme, toast, notify, detail } = store;
  const [home, setHome] = useState(null), [failed, setFailed] = useState('');
  const [sheet, setSheet] = useState(null); // 'reminder' | 'urgent' | a reminder being changed
  const [bell, setBell] = useState(false), [feedback, setFeedback] = useState(false), [more, setMore] = useState(false), [menu, setMenu] = useState(''), [books, setBooks] = useState(false); // menu: 'spaces' | 'me'
  const alerts = useNotifications(notify);
  const load = async () => { try { setHome(await api.get(`/v1/companion/home?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')}`)); setFailed(''); } catch (e) { setFailed(errText(e)); } };
  useEffect(() => { document.title = 'Helm — Your everyday companion'; if (new URLSearchParams(window.location.search).has('page')) window.history.replaceState(null, '', '/'); }, []);
  const alarm = home?.alert;
  useEffect(() => { const t = setInterval(load, alarm?.state === 'open' ? 10_000 : 60_000); return () => clearInterval(t); }, [alarm?.state]);
  // Only while an alert is open, and only when the person allowed it in My information.
  useEffect(() => { if (alarm?.state === 'open' && !alarm.located && home.profile.shareLocation) navigator.geolocation?.getCurrentPosition((g) => void api.post(`/v1/companion/alerts/${alarm.id}/location`, { lat: g.coords.latitude, lng: g.coords.longitude }).catch(() => {}), () => {}, { enableHighAccuracy: true, timeout: 20_000 }); }, [alarm?.id, alarm?.state]);
  useEffect(() => { if (!aiBusy) void load(); }, [aiBusy, section]); // chat and the other tabs change this data
  useEffect(() => { setMore(false); setBell(false); setMenu(''); }, [section]);
  /** Runs a change, reloads, and says what went wrong in plain words. Returns true when it worked. */
  const act = async (fn, done) => { try { await fn(); await load(); if (done) notify(done); return true; } catch (e) { notify(errText(e)); return false; } };

  const p = home?.profile, page = HEAD[section] ? section : 'oa-day', [kicker, title, sub] = HEAD[page];
  const personal = TABS.some(([id]) => id === page), waiting = workspace.actions.filter((a) => a.status === 'awaiting_review').length;
  const name = p?.name || workspace.profile?.name || 'My Helm', tab = { home, act, ask, setSheet, navigate, notify };
  const space = personal ? TABS.find(([id]) => id === page)[2] : '', extra = MORE.find(([id]) => id === page);
  const crumb = space ? `Everyday Life · ${space}` : HEAD[page][3] || extra?.[2] || '';
  const Item = ({ to, icon, label, on = page === to, count = 0 }) => <button className={`ho-navitem ${on ? 'ho-active' : ''}`} aria-current={page === to ? 'page' : undefined} onClick={() => navigate(to)}><span className="ho-navicon" aria-hidden="true">{icon}</span>{label}{count > 0 && <span className="ho-navcount" aria-label={`${count} need your OK`}>{count}</span>}</button>;

  return <div className="ho hd" data-size={p?.textSize || 'normal'}>
    <a className="hd-skip" href="#hd-content">Skip to main content</a>
    <div className="ho-app">
    <aside className={`ho-sidebar ${more ? 'ho-open' : ''}`} aria-label="Helm menu">
      <div className="ho-brand"><div className="ho-brandmark" aria-hidden="true">h</div><div className="ho-brandname">helm<span>ui</span></div></div>
      <div className="ho-menu">
        <button className="ho-workspace-switch" aria-expanded={menu === 'spaces'} onClick={() => setMenu(menu === 'spaces' ? '' : 'spaces')}><div className="ho-ws-left"><div className="ho-ws-icon" aria-hidden="true">{extra?.[1] || '⌂'}</div><div><div className="ho-eyebrow">Workspace</div><div className="ho-ws-title">{extra?.[2] || 'Personal · Everyday Life'}</div></div></div><span aria-hidden="true">⌄</span></button>
        {menu === 'spaces' && <div className="ho-menu-list"><Item to="oa-day" icon="⌂" label="Personal · Everyday Life" on={personal} />{MORE.map(([id, icon, label]) => <Item key={id} to={id} icon={icon} label={label} />)}</div>}
      </div>
      <div className="ho-navgroup"><div className="ho-navlabel">Main workspace</div>{MAIN.map(([id, icon, label]) => <Item key={id} to={id} icon={icon} label={label} on={id === 'oa-day' ? personal : page === id} count={id === 'activity' ? waiting : 0} />)}</div>
      <div className="ho-navgroup"><div className="ho-navlabel">Personal · Everyday Life</div>{TABS.map(([id, icon, label]) => <Item key={id} to={id} icon={icon} label={label} />)}</div>
      <div className="ho-sidebar-bottom">
        <button className="ho-compute" role="switch" aria-checked={alerts.desktop} aria-label="Helm helper: alerts on this device" onClick={() => void alerts.toggleDesktop()}><span><strong>Helm helper</strong><small>{alerts.desktop ? 'Ready to help' : 'Alerts are off here'}</small></span><span className={`ho-toggle ${alerts.desktop ? 'ho-on' : ''}`} /></button>
        <div className="ho-menu">
          {menu === 'me' && <div className="ho-menu-list ho-up"><Item to="oa-info" icon="▥" label="My information" /><Item to="oa-settings" icon="⚙" label="Settings" /><button className="ho-navitem" onClick={() => { setMenu(''); setFeedback(true); }}><span className="ho-navicon" aria-hidden="true">✎</span>Send feedback</button><button className="ho-navitem" onClick={() => void store.signOut()}><span className="ho-navicon" aria-hidden="true">↩</span>Sign out</button></div>}
          <button className="ho-profile" aria-expanded={menu === 'me'} onClick={() => setMenu(menu === 'me' ? '' : 'me')}><span className="ho-avatar" aria-hidden="true">{initials(name)}</span><span><strong>{name === 'My Helm' ? 'My Helm space' : name}</strong><small>Your settings</small></span><span style={{ marginLeft: 'auto', color: '#9ba19c' }} aria-hidden="true">•••</span></button>
        </div>
      </div>
    </aside>
    <main className="ho-main">
      <header className="ho-topbar">
        <div className="ho-crumb"><span>My Helm</span><span aria-hidden="true">›</span><strong>{crumb}</strong></div>
        <div className="ho-top-actions">
          <button className="ho-iconbutton ho-only-small" aria-label="All pages" aria-expanded={more} onClick={() => setMore(!more)}>☰</button>
          <span className="ho-datepill">{dayWord(new Date())}</span>
          <button className="ho-urgent" onClick={() => setSheet('urgent')}>I need help</button>
          <div className="hd-bell">
            <button className="ho-iconbutton" title="Notifications" aria-label={`Notifications, ${alerts.unread} new`} aria-expanded={bell} onClick={() => setBell(!bell)}>♧{alerts.unread > 0 && <span className="ho-navcount ho-new">{alerts.unread}</span>}</button>
            {bell && <div className="hd-pop" role="dialog" aria-label="Notifications">
              <div className="hd-head"><h3>Notifications</h3>{alerts.unread > 0 && <button className="hd-link" onClick={() => void alerts.read()}>Mark all as read</button>}</div>
              {alerts.list.slice(0, 12).map((n) => <button key={n.id} className={`hd-note ${n.read ? '' : 'hd-new'}`} onClick={() => { void alerts.read(n.id); if (n.metadata?.kind?.startsWith('oa_')) navigate('oa-day'); }}><strong>{n.title}</strong><span>{n.body}</span></button>)}
              {!alerts.list.length && <p className="hd-muted">Nothing new. Reminders will show here.</p>}
            </div>}
          </div>
          <button className="ho-iconbutton ho-wide" title="Theme" aria-label={theme === 'midnight' ? 'Use light colours' : 'Use dark colours'} onClick={() => setTheme(theme === 'midnight' ? 'sand' : 'midnight')}>◐</button>
          <button className="ho-primary" onClick={() => setSheet('reminder')}>＋ Add reminder</button>
        </div>
      </header>
      <div className="ho-content" id="hd-content" tabIndex={-1}>
        <div className="ho-pagehead"><div><div className="ho-kicker">{kicker}</div><h1>{title}</h1><div className="ho-subtitle">{sub}</div></div>
          {page === 'oa-day' && <button className="ho-datepill" onClick={() => navigate('calendar')}>⌑ &nbsp; This week &nbsp;⌄</button>}
          {page === 'activity' && <button className="ho-primary" onClick={() => setSheet('reminder')}>＋ Add a reminder</button>}
          {page === 'workflow' && <button className="ho-primary" onClick={() => setBooks(true)}>＋ Create a routine</button>}</div>
        {failed && <div className="hd-error" role="alert">{failed} <button className="hd-link" onClick={() => void load()}>Try again</button></div>}
        {alarm && <div className={`hd-alert ${alarm.state === 'answered' ? 'hd-answered' : ''}`} role="alert"><div className="hd-grow"><strong>{alarm.state === 'answered' ? `${alarm.by} has answered and is helping you.` : alarm.state === 'open' ? `I alerted ${alarm.contacts.join(', ')}. Waiting for an answer.` : 'Nobody has answered yet.'}</strong><p>{alarm.state === 'open' ? `If nobody answers, ${alarm.round < 3 ? 'I will alert them again' : 'I will tell you'} at ${new Date(alarm.nextAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. ` : ''}In danger? Call {p.emergencyNumber} now.</p></div><a className="hd-danger" href={tel(p.emergencyNumber)}>Call {p.emergencyNumber}</a><button className="hd-soft" onClick={() => void act(() => api.post(`/v1/companion/alerts/${alarm.id}/ok`, {}), "I'm glad. The alerts have stopped.")}>I'm OK now</button></div>}
        {personal && <div className="ho-realestate-tabs ho-tabs">{TABS.map(([id, , label]) => <button key={id} className={`ho-tab ${page === id ? 'ho-active' : ''}`} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>{label}</button>)}</div>}
        {!home && !['chat', ...Object.keys(CLASSIC)].includes(page) && !failed && <p className="hd-muted" role="status">Getting your day ready…</p>}
        <div className="ho-page">
        {home && page === 'oa-day' && <MyDay {...tab} workspace={workspace} waiting={waiting} />}
        {home && page === 'oa-people' && <PeopleTab {...tab} />}
        {home && page === 'oa-routines' && <RoutinesTab {...tab} />}
        {home && page === 'oa-appointments' && <AppointmentsTab {...tab} events={workspace.events} />}
        {home && page === 'oa-wellbeing' && <WellbeingTab {...tab} />}
        {home && page === 'oa-plans' && <PlansTab {...tab} />}
        {home && page === 'oa-family' && <FamilyTab {...tab} />}
        {home && page === 'oa-notes' && <NotesTab {...tab} />}
        {home && page === 'oa-info' && <InformationTab {...tab} />}
        {home && page === 'activity' && <Activity home={home} store={store} />}
        {page === 'workflow' && (books ? <><button className="hd-link" onClick={() => setBooks(false)}>← Back to the plans</button><PlaybooksScreen /></> : <Workflows />)}
        {page === 'oa-voice' && <Suspense fallback={<p className="hd-muted">Loading…</p>}><LiveVoice notify={notify} /></Suspense>}
        {page === 'oa-settings' && <Settings alerts={alerts} />}
        {page === 'chat' && <ChatScreen companion={p} />}
        {CLASSIC[page]}
        </div>
      </div>
    </main>
    </div>
    <nav className="ho-mobilebar" aria-label="Main">
      {[['chat', '◉', 'Chat'], ['activity', '◷', 'Activity'], ['workflow', '⌘', 'Workflow'], ['oa-day', '⌂', 'Workspace']].map(([id, icon, label]) => <button key={id} className={(id === 'oa-day' ? personal : page === id) ? 'ho-active' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => { setMore(false); navigate(id); }}><span aria-hidden="true">{icon}</span>{label}</button>)}
    </nav>
    {sheet === 'urgent' && <UrgentSheet home={home} ask={ask} onClose={() => setSheet(null)} />}
    {sheet && sheet !== 'urgent' && <ReminderSheet value={sheet === 'reminder' ? null : sheet} act={act} onClose={() => setSheet(null)} />}
    {detail && <Details />}
    <div className="re21 hd-feedback"><FeedbackDialog open={feedback} onClose={() => setFeedback(false)} page={page} /></div>
    {toast && <div className="hd-toast" role="status">{toast}</div>}
  </div>;
}

const initials = (name) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const clock = (t) => new Date(`2000-01-01T${t}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const Pill = ({ tone = '', children }) => <span className={`ho-pill ${tone && `ho-${tone}`}`}>{children}</span>;
const Section = ({ title, end, children }) => <div className="ho-card ho-section-card"><div className="ho-section-head"><h3>{title}</h3>{end}</div>{children}</div>;
const Link = ({ onClick, children }) => <button className="ho-subtle-link" onClick={onClick}>{children}</button>;
const Stat = ({ label, icon, value, children, onClick }) => <button className="ho-card ho-stat" onClick={onClick}><span className="ho-stat-top"><span className="ho-stat-label">{label}</span>{icon && <span className="ho-stat-icon" aria-hidden="true">{icon}</span>}</span><span className="ho-stat-value">{value}</span><span className="ho-stat-foot">{children}</span></button>;
const Row = ({ icon, title, text, children, end, done }) => <div className={`ho-activity-row ${done ? 'ho-isdone' : ''}`}><div className="ho-activity-icon" aria-hidden="true">{icon}</div><div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}><strong>{title}</strong>{text && <p>{text}</p>}{children}</div>{end}</div>;
const ICON = { medicine: '◇', meal: '☼', exercise: '✳', appointment: '▣', visit: '▣', call: '✉' };
const FACES = [{}, { background: '#e3e9f3', color: '#52617c' }, { background: '#f2e3e7', color: '#8b5364' }];
const daysSince = (at) => at ? (Date.now() - Date.parse(at)) / 86_400_000 : Infinity;
const inTouch = (at) => { const n = Math.floor(daysSince(at)); return !at ? 'Not yet' : n < 1 ? 'Today' : n < 2 ? 'Yesterday' : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' }); };
const caseState = (x, actions) => actions.some((a) => a.status === 'awaiting_review' && a.data?.workflowRunId === x.runId) && x.status === 'working' ? ['amber', 'Needs your OK'] : x.status === 'done' ? ['green', 'Completed'] : x.status === 'cancelled' ? ['', 'Not finished'] : ['violet', 'In progress'];

function MyDay({ home, act, ask, setSheet, navigate, workspace, waiting }) {
  const { today, tomorrow, people, profile, cases, reminders } = home, items = today.items, open = items.filter((i) => ['due', 'later'].includes(i.state)), done = items.filter((i) => i.state === 'done').length;
  const friends = people.filter((x) => x.type === 'person'), quiet = [...friends].sort((a, b) => String(a.lastContactAt || '').localeCompare(String(b.lastContactAt || '')))[0], due = friends.filter((x) => daysSince(x.lastContactAt) > 7).length;
  const soon = items.concat(tomorrow.items).filter((i) => ['appointment', 'visit'].includes(i.category) && i.state !== 'done'), next = open.find((i) => i.source === 'reminder');
  const answer = (i, outcome, said) => void act(() => api.post(`/v1/companion/reminders/${i.id}/respond`, { outcome }), said), shop = profile.shopping;
  const cards = [
    quiet ? { pic: 'person', alt: 'Family spending time together', tag: 'Connection', title: `Call ${quiet.name}`, text: `${quiet.relation ? `Your ${quiet.relation}` : 'Someone you know'} · A little catch-up`, meta: ['♡ Family', `◷ ${quiet.lastContactAt ? `Last message ${inTouch(quiet.lastContactAt).toLowerCase()}` : 'No message yet'}`], pill: ['green', 'Suggested today'], link: quiet.phone ? <a className="ho-subtle-link" href={tel(quiet.phone)}>Call →</a> : <Link onClick={() => ask(`Send a message to ${quiet.name}`)}>Write →</Link> }
      : { pic: 'person', alt: 'Family spending time together', tag: 'Connection', title: 'Add someone you love', text: 'So you can call or write in one press', meta: ['♡ Family'], pill: ['violet', 'Not started'], link: <Link onClick={() => navigate('oa-family')}>Add →</Link> },
    next ? { pic: 'routine', alt: 'A peaceful green park', tag: 'Your routine', title: next.title, text: 'Take it at your pace', meta: [`◷ ${clock(next.time)}`], pill: ['green', 'On your routine'], link: <Link onClick={() => answer(next, 'done', 'Well done.')}>Done →</Link> }
      : { pic: 'routine', alt: 'A peaceful green park', tag: 'Wellbeing', title: 'A little fresh air', text: 'An afternoon walk · Take it at your pace', meta: ['☼ Outdoors'], pill: ['violet', 'An idea'], link: <Link onClick={() => setSheet('reminder')}>Add →</Link> },
    { pic: 'list', alt: 'A notebook and pen', tag: 'Everyday', title: 'Pick up groceries', text: shop.length ? 'Your shopping list is ready to check' : 'Your shopping list is empty', meta: [`▤ ${shop.length} item${shop.length === 1 ? '' : 's'}`, '◷ Whenever suits you'], pill: ['violet', shop.length ? 'Ready' : 'Not started'], link: <Link onClick={() => ask(shop.length ? "What's on my shopping list?" : 'I need groceries')}>{shop.length ? 'View list →' : 'Start →'}</Link> },
  ];
  return <>
    <div className="ho-grid ho-stats">
      <Stat label="Today’s reminders" icon="⌂" value={items.length} onClick={() => navigate('oa-routines')}>{items.length ? <><span className="ho-up">✓ {done} done</span> · {open.length} to go</> : 'Nothing planned yet'}</Stat>
      <Stat label="People to connect with" icon="♙" value={friends.length} onClick={() => navigate('oa-people')}>{!friends.length ? 'Add someone you love' : due ? `${due} would love to hear from you` : <span className="ho-up">All in touch this week</span>}</Stat>
      <Stat label="Upcoming appointments" icon="◇" value={soon.length} onClick={() => navigate('oa-appointments')}>{soon[0] ? `Next: ${soon[0].title}, ${clock(soon[0].time)}` : 'None today or tomorrow'}</Stat>
      <Stat label="Helpful tasks" icon="▣" value={cases.length} onClick={() => navigate('activity')}>{waiting ? `${waiting} need your OK` : 'Nothing is waiting for you'}</Stat>
    </div>
    <div className="ho-grid ho-columns">
      <div className="ho-stack" style={{ minWidth: 0 }}>
        <div className="ho-card ho-hero-card"><div className="ho-hero-image" /><div className="ho-hero-copy"><div className="ho-eyebrow">Your Helm space</div><h2>Make room for what matters.</h2><p>Stay connected, remember the little things and get friendly help with everyday tasks.</p><button onClick={() => navigate('oa-routines')}>See today’s plan&nbsp; →</button></div></div>
        <Section title="My routines to keep an eye on" end={<Link onClick={() => navigate('oa-routines')}>View all reminders →</Link>}>
          <div className="ho-grid ho-property-grid">{cards.map((x) => <article key={x.pic} className="ho-card ho-property"><div className="ho-property-photo"><img src={photo(PHOTO[x.pic])} alt={x.alt} /><span className="ho-photo-tag">{x.tag}</span></div><div className="ho-property-body"><div className="ho-property-price">{x.title}</div><div className="ho-property-address">{x.text}</div><div className="ho-property-meta">{x.meta.map((m) => <span key={m}>{m}</span>)}</div><div className="ho-property-foot"><Pill tone={x.pill[0]}>{x.pill[1]}</Pill>{x.link}</div></div></article>)}</div>
        </Section>
        <Section title="Your people" end={<Link onClick={() => navigate('oa-people')}>View people →</Link>}>
          {friends.length ? <div className="ho-table-wrap"><table className="ho-lead-table"><thead><tr><th>Person</th><th>A little context</th><th>Connection</th><th>Last in touch</th></tr></thead><tbody>
            {friends.slice(0, 5).map((x, i) => { const n = daysSince(x.lastContactAt); return <tr key={x.id}><td><div className="ho-lead-person"><div className="ho-mini-avatar" style={FACES[i % 3]} aria-hidden="true">{initials(x.name)}</div><strong>{x.name}</strong></div></td><td>{[x.relation && x.relation[0].toUpperCase() + x.relation.slice(1), x.emergency && 'Emergency contact'].filter(Boolean).join(' · ') || 'Friend'}</td><td><Pill tone={n < 3 ? 'green' : n > 7 ? 'amber' : 'violet'}>{n < 3 ? 'Close' : n > 7 ? 'Call soon' : 'Connected'}</Pill></td><td>{inTouch(x.lastContactAt)}</td></tr>; })}
          </tbody></table></div> : <p className="hd-muted">No one here yet. <Link onClick={() => navigate('oa-family')}>Add your family and friends →</Link></p>}
        </Section>
      </div>
      <div className="ho-stack" style={{ minWidth: 0 }}>
        <Section title="Your day at a glance" end={<Pill>{new Date().toLocaleDateString([], { weekday: 'long' })}</Pill>}>
          <div className="ho-activity-list">{items.map((i) => <Row key={i.id + i.at} icon={ICON[i.category] || '⌂'} title={i.title} done={i.state === 'done'} text={[i.location, i.source === 'calendar' && i.time === '00:00' ? 'All day' : clock(i.time)].filter(Boolean).join(' · ')}>
            <time>{{ done: 'Done', skipped: 'Skipped', due: 'Due now', later: 'Upcoming', unanswered: 'No answer' }[i.state]}</time>
            {i.source === 'reminder' && ['due', 'later'].includes(i.state) && <div className="ho-acts"><Link onClick={() => answer(i, 'done', 'Well done.')}>Done</Link>{i.state === 'due' && <Link onClick={() => answer(i, 'later', 'I will remind you again in 30 minutes.')}>In 30 min</Link>}<Link onClick={() => answer(i, 'skipped', 'Skipped for today.')}>Skip</Link></div>}
          </Row>)}</div>
          {!items.length && <p className="hd-muted">{reminders.length ? 'Nothing planned today. Enjoy it.' : 'Nothing planned yet.'} <Link onClick={() => setSheet('reminder')}>Add a reminder →</Link></p>}
          {today.clashes.map((c) => <p key={c} className="hd-warn">Please note: {c}.</p>)}
        </Section>
        <Section title="Helm’s helpful activity" end={<Link onClick={() => navigate('activity')}>Activity →</Link>}>
          <div className="ho-activity-list">{cases.slice(0, 3).map((x) => { const [tone, word] = caseState(x, workspace.actions); return <Row key={x.id} icon="✳" title={x.title} text={(x.say || 'Helm is on it.').slice(0, 90)}><Pill tone={tone}>{word}</Pill></Row>; })}</div>
          {!cases.length && <p className="hd-muted">When Helm helps you with something, you will see it here.</p>}
        </Section>
        <div className="ho-card ho-section-card ho-gentle"><div className="ho-eyebrow" style={{ color: '#80639a' }}>A gentle next step</div><h3 style={{ fontFamily: "'DM Serif Display',serif", fontSize: 23, fontWeight: 400, lineHeight: 1.1, margin: '8px 0' }}>One step at a time.</h3>
          <p style={{ fontSize: 11, color: '#6e6474', margin: '11px 0' }}>{!profile.onboardedAt ? 'Tell Helm your name and what you enjoy. It asks before it remembers anything.' : open.length ? 'You have a few things coming up. Take your time — Helm is here to help.' : 'Nothing is waiting for you. Helm is here if you need anything.'}</p>
          <button className="ho-primary" style={{ background: '#75598c' }} onClick={() => (profile.onboardedAt ? navigate('activity') : ask('Get to know me'))}>{profile.onboardedAt ? 'See today’s plan →' : 'Get to know each other →'}</button></div>
      </div>
    </div>
  </>;
}

function Activity({ home, store }) {
  const [all, setAll] = useState(false), { workspace: w, agent, open } = store, review = w.actions.filter((a) => a.status === 'awaiting_review'), busy = (agent.tasks || []).filter((t) => ['queued', 'running', 'scheduled', 'waiting_input'].includes(t.status));
  const cases = home.cases.filter((x) => caseState(x, w.actions)[1] !== 'Needs your OK'), working = cases.filter((x) => caseState(x, w.actions)[0] === 'violet').length, items = home.today.items, isToday = (at) => new Date(at).toDateString() === new Date().toDateString();
  return <>
    <div className="ho-grid ho-stats">
      <Stat label="In progress" value={busy.length + working}>Helm is helping with these</Stat><Stat label="Needs your OK" value={review.length}>Helm is waiting for your approval</Stat>
      <Stat label="Done today" value={items.filter((i) => i.state === 'done').length + cases.filter((x) => x.status === 'done' && isToday(x.updatedAt)).length}>Things you’ve finished</Stat><Stat label="Coming up" value={items.filter((i) => ['due', 'later'].includes(i.state)).length}>Ready when you are</Stat>
    </div>
    <Section title="Recent activity" end={review.length > 0 && <Pill tone="amber">{review.length} need review</Pill>}>
      <div className="ho-activity-list">
        {review.map((a) => <Row key={a.id} icon="✉" title={a.title} text="It will not be sent until you approve." end={<button className="ho-primary" onClick={() => open({ type: 'review', action: a })}>Review</button>}><Pill tone="amber">Coming up for approval</Pill></Row>)}
        {busy.slice(0, 5).map((t) => <Row key={t.id} icon="⌂" title={t.title} text={(t.result || t.prompt || '').slice(0, 140)} end={<Link onClick={() => open({ type: 'task', taskId: t.id })}>Open →</Link>}><Pill tone="violet">In progress</Pill></Row>)}
        {cases.slice(0, 8).map((x) => { const [tone, word] = caseState(x, w.actions); return <Row key={x.id} icon="▤" title={x.title} text={(x.say || 'Helm is on it.').slice(0, 180)}><Pill tone={tone}>{word}</Pill></Row>; })}
      </div>
      {!review.length && !busy.length && !cases.length && <p className="hd-muted">Nothing here yet. When Helm helps you with something, you will see it here.</p>}
      <Link onClick={() => setAll(!all)}>{all ? 'Show less' : 'See everything Helm did →'}</Link>
    </Section>
    {all && <div style={{ marginTop: 16 }}><ActivityScreen /></div>}
  </>;
}

function Workflows() {
  const [plans, setPlans] = useState([]), [shown, setShown] = useState(''), [error, setError] = useState('');
  useEffect(() => { api.get('/v1/companion/catalog').then((r) => setPlans(r.workflows)).catch((e) => setError(errText(e))); }, []);
  return <>{error && <div className="hd-error" role="alert">{error}</div>}<div className="ho-grid ho-two" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', alignItems: 'start' }}>{plans.map((w) => <Section key={w.code} title={w.name} end={<Pill tone="green">Ready</Pill>}><p style={{ color: 'var(--muted)', fontSize: 11 }}>{w.description}</p><div style={{ display: 'flex', gap: 8, marginTop: 18 }}><Pill>{w.steps.length} steps</Pill><Pill>{w.code}</Pill></div>{shown === w.code && <ol style={{ fontSize: 12, margin: '14px 0 0', paddingLeft: 20 }}>{w.steps.map((x) => <li key={x}>{x}</li>)}</ol>}<button className="ho-primary" style={{ marginTop: 18 }} aria-expanded={shown === w.code} onClick={() => setShown(shown === w.code ? '' : w.code)}>{shown === w.code ? 'Close playbook' : 'View playbook'}</button></Section>)}</div></>;
}
