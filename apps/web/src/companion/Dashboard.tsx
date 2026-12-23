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
import { Bell, Moon, Sun } from 'lucide-react';
import { AppointmentsTab, FamilyTab, InformationTab, NotesTab, PeopleTab, PlansTab, ReminderSheet, RoutinesTab, UrgentSheet, WellbeingTab, DayRow, dayWord, errText, tel, sinceContact } from './tabs';
import Settings from './Settings';
import { useNotifications } from './useNotifications';
import '../real-estate/real-estate-workspace.css'; // FeedbackDialog is styled there, scoped to .re21
import './dashboard.css';

const LiveVoice = lazy(() => import('./LiveVoice')); // keeps the LiveKit client out of the first load

// Dashboard. Design: Docs/older-adult/helm-premium-senior-dashboard.html, with real data in place of its samples and larger text.
const MAIN = [['chat', '◉', 'Chat'], ['activity', '◷', 'Activity'], ['workflow', '⌘', 'Workflow'], ['oa-day', '⌂', 'My Helm']];
const TABS = [['oa-day', '▦', 'My day'], ['oa-people', '♙', 'My people'], ['oa-routines', '⌂', 'My routines'], ['oa-appointments', '◇', 'Appointments'], ['oa-wellbeing', '✳', 'Wellbeing'], ['oa-plans', '⌘', 'Helpful plans'], ['calendar', '▣', 'Calendar'], ['oa-family', '♧', 'Family & friends'], ['oa-notes', '▤', 'My notes'], ['oa-info', '▥', 'My information']];
const MORE = [['oa-voice', '◉', 'Live voice call'], ['mail', '✉', 'Email'], ['files', '▤', 'Files'], ['computer', '▭', 'Browser & computer'], ['apps', '⌗', 'Connected apps'], ['tasks', '☑', 'Tasks'], ['goals', '◎', 'Goals'], ['ideas', '✧', 'Ideas'], ['memory', '◍', 'What Helm remembers'], ['oa-settings', '⚙', 'Settings']];
const HEAD = {
  chat: ['Your friendly companion', 'What would you like help with?', 'Ask Helm a question, make a plan or get help with something on your mind.'],
  activity: ['Your plans and reminders', 'A little help, right on time.', 'What Helm has helped with, and what needs your OK.'],
  workflow: ['How Helm works', 'Every step, in the open.', 'The step-by-step plans behind Helm, and each time one ran.'],
  'oa-day': ['Your personal space', 'A clearer view of your day.', 'Your plans, people and everyday reminders, all in one calm place.'],
  'oa-people': ['Your people', 'Close to the ones you love.', 'Call or write to someone in one press.'],
  'oa-routines': ['Your routines', 'The small things that make a day yours.', 'Everything Helm reminds you about.'],
  'oa-appointments': ['Appointments', 'Nothing to keep in your head.', 'Visits and appointments, from your reminders and your calendar.'],
  'oa-wellbeing': ['Wellbeing', 'Taking care, at your pace.', 'Your own reminders for medicine, meals and movement. Helm does not give medical advice.'],
  'oa-plans': ['Helpful plans', 'Ten ways Helm can help.', 'Press start, or just say what you need. Helm asks before anything is sent.'],
  calendar: ['Calendar', 'Your week, in one place.', 'Events from your connected calendar.'],
  'oa-family': ['Family & friends', 'You decide who knows what.', 'Phone numbers, and what each person is allowed to receive.'],
  'oa-notes': ['My notes', 'Safe in one place.', 'Little things worth writing down.'],
  'oa-info': ['My information', 'Helm, the way you like it.', 'Your name, language, text size and safety choices.'],
  'oa-voice': ['Live voice call', 'Just talk.', 'A spoken conversation with Helm.'],
  mail: ['Email', 'Your messages.', 'Read and answer. Nothing is sent without your OK.'], files: ['Files', 'Your papers and photos.', 'Documents you saved or shared with Helm.'],
  computer: ['Browser & computer', 'Helm at the keyboard.', 'Watch what Helm does on a screen, and take over any time.'], apps: ['Connected apps', 'Everything, in conversation.', 'The services Helm may use for you.'],
  tasks: ['Tasks', 'Work in progress.', 'Longer jobs Helm is doing for you.'], goals: ['Goals', 'Something to look forward to.', 'Plans with more than one step.'], ideas: ['Ideas', 'A few suggestions.', 'Things Helm noticed that may help.'],
  memory: ['What Helm remembers', 'Your choice, always.', 'See it, change it, or remove it.'], 'oa-settings': ['Settings', 'Your settings.', 'Alerts, assistant and starting fresh.'],
};
// Screens shared with the rest of Helm, shown larger here. The computer is left out: its pointer needs true size.
const CLASSIC = { activity: <ActivityScreen />, workflow: <PlaybooksScreen />, calendar: <CalendarScreen />, mail: <MailScreen />, files: <FilesScreen />, apps: <AppsScreen />, tasks: <TasksScreen />, goals: <GoalsScreen />, ideas: <IdeasScreen />, memory: <MemoryScreen /> };
const PHOTO = {
  person: 'photo-1511632765486-a01980e01a18', routine: 'photo-1506126613408-eca07ce68773', list: 'photo-1517842645767-c639042777db',
};
const photo = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=700&q=85`;

export default function Dashboard() {
  const store = useStore(), { section, navigate, ask, aiBusy, workspace, theme, setTheme, toast, notify, detail } = store;
  const [home, setHome] = useState(null), [failed, setFailed] = useState('');
  const [sheet, setSheet] = useState(null); // 'reminder' | 'urgent' | a reminder being changed
  const [bell, setBell] = useState(false), [feedback, setFeedback] = useState(false), [more, setMore] = useState(false);
  const alerts = useNotifications(notify);
  const load = async () => { try { setHome(await api.get(`/v1/companion/home?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')}`)); setFailed(''); } catch (e) { setFailed(errText(e)); } };
  useEffect(() => { document.title = 'Helm — Your everyday companion'; if (new URLSearchParams(window.location.search).has('page')) window.history.replaceState(null, '', '/'); }, []);
  const alarm = home?.alert;
  useEffect(() => { const t = setInterval(load, alarm?.state === 'open' ? 10_000 : 60_000); return () => clearInterval(t); }, [alarm?.state]);
  // Only while an alert is open, and only when the person allowed it in My information.
  useEffect(() => { if (alarm?.state === 'open' && !alarm.located && home.profile.shareLocation) navigator.geolocation?.getCurrentPosition((g) => void api.post(`/v1/companion/alerts/${alarm.id}/location`, { lat: g.coords.latitude, lng: g.coords.longitude }).catch(() => {}), () => {}, { enableHighAccuracy: true, timeout: 20_000 }); }, [alarm?.id, alarm?.state]);
  useEffect(() => { if (!aiBusy) void load(); }, [aiBusy, section]); // chat and the other tabs change this data
  useEffect(() => { setMore(false); setBell(false); }, [section]);
  /** Runs a change, reloads, and says what went wrong in plain words. Returns true when it worked. */
  const act = async (fn, done) => { try { await fn(); await load(); if (done) notify(done); return true; } catch (e) { notify(errText(e)); return false; } };

  const p = home?.profile, page = HEAD[section] ? section : 'oa-day', [kicker, title, sub] = HEAD[page];
  const personal = TABS.some(([id]) => id === page), waiting = workspace.actions.filter((a) => a.status === 'awaiting_review').length;
  const name = p?.name || workspace.profile?.name || 'My Helm', tab = { home, act, ask, setSheet, navigate, notify };
  const item = ([id, icon, label], cls = '') => <button key={id + label} className={`hd-nav ${cls} ${(cls === 'hd-main-nav' && id === 'oa-day' ? personal : page === id) ? 'hd-active' : ''}`} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}><span className="hd-nav-icon" aria-hidden="true">{icon}</span>{label}{cls === 'hd-main-nav' && id === 'activity' && waiting > 0 && <span className="hd-count" aria-label={`${waiting} need your OK`}>{waiting}</span>}</button>;
  const nav = <>
    <div className="hd-navgroup"><div className="hd-navlabel">Main</div>{MAIN.map((n) => item(n, 'hd-main-nav'))}</div>
    <div className="hd-navgroup"><div className="hd-navlabel">Everyday life</div>{TABS.map((n) => item(n))}</div>
    <div className="hd-navgroup"><div className="hd-navlabel">More from Helm</div>{MORE.map((n) => item(n))}<button className="hd-nav" onClick={() => setFeedback(true)}><span className="hd-nav-icon" aria-hidden="true">✎</span>Send feedback</button><button className="hd-nav" onClick={() => void store.signOut()}><span className="hd-nav-icon" aria-hidden="true">↩</span>Sign out</button></div>
  </>;

  return <div className="hd" data-size={p?.textSize || 'normal'}>
    <a className="hd-skip" href="#hd-content">Skip to main content</a>
    <aside className="hd-side" aria-label="Helm menu">
      <div className="hd-brand"><span className="hd-mark" aria-hidden="true">h</span>helm</div>
      <nav className="hd-scroll">{nav}</nav>
      <button className="hd-profile" onClick={() => navigate('oa-info')}><span className="hd-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span><span><strong>{name}</strong><small>My information</small></span></button>
    </aside>
    <div className="hd-body">
      <header className="hd-top">
        <div className="hd-crumb"><span className="hd-mark hd-only-small" aria-hidden="true">h</span><strong>{dayWord(new Date())}</strong></div>
        <div className="hd-actions">
          <button className="hd-urgent" onClick={() => setSheet('urgent')}>I need help</button>
          <div className="hd-bell">
            <button className="hd-icon" aria-label={`Notifications, ${alerts.unread} new`} aria-expanded={bell} onClick={() => setBell(!bell)}><Bell size={20} aria-hidden="true" />{alerts.unread > 0 && <span className="hd-count">{alerts.unread}</span>}</button>
            {bell && <div className="hd-pop" role="dialog" aria-label="Notifications">
              <div className="hd-head"><h3>Notifications</h3>{alerts.unread > 0 && <button className="hd-link" onClick={() => void alerts.read()}>Mark all as read</button>}</div>
              {alerts.list.slice(0, 12).map((n) => <button key={n.id} className={`hd-note ${n.read ? '' : 'hd-new'}`} onClick={() => { void alerts.read(n.id); if (n.metadata?.kind?.startsWith('oa_')) navigate('oa-day'); }}><strong>{n.title}</strong><span>{n.body}</span></button>)}
              {!alerts.list.length && <p className="hd-muted">Nothing new. Reminders will show here.</p>}
              <button className="hd-link" onClick={() => void alerts.toggleDesktop()}>{alerts.desktop ? 'Turn off alerts on this device' : 'Turn on alerts on this device'}</button>
            </div>}
          </div>
          <button className="hd-icon hd-wide" aria-label={theme === 'midnight' ? 'Use light colours' : 'Use dark colours'} onClick={() => setTheme(theme === 'midnight' ? 'sand' : 'midnight')}>{theme === 'midnight' ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}</button>
          <button className="hd-primary" onClick={() => setSheet('reminder')}>＋ Add reminder</button>
        </div>
      </header>
      <main className={`hd-content ${page === 'chat' || page === 'workflow' ? 'hd-full' : ''}`} id="hd-content" tabIndex={-1}>
        <div className="hd-pagehead"><div className="hd-kicker">{kicker}</div><h1>{page === 'oa-day' && name !== 'My Helm' ? `Hello, ${name}.` : title}</h1><p>{sub}</p></div>
        {failed && <div className="hd-error" role="alert">{failed} <button className="hd-link" onClick={() => void load()}>Try again</button></div>}
        {alarm && <div className={`hd-alert ${alarm.state === 'answered' ? 'hd-answered' : ''}`} role="alert"><div className="hd-grow"><strong>{alarm.state === 'answered' ? `${alarm.by} has answered and is helping you.` : alarm.state === 'open' ? `I alerted ${alarm.contacts.join(', ')}. Waiting for an answer.` : 'Nobody has answered yet.'}</strong><p>{alarm.state === 'open' ? `If nobody answers, ${alarm.round < 3 ? 'I will alert them again' : 'I will tell you'} at ${new Date(alarm.nextAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. ` : ''}In danger? Call {p.emergencyNumber} now.</p></div><a className="hd-danger" href={tel(p.emergencyNumber)}>Call {p.emergencyNumber}</a><button className="hd-soft" onClick={() => void act(() => api.post(`/v1/companion/alerts/${alarm.id}/ok`, {}), "I'm glad. The alerts have stopped.")}>I'm OK now</button></div>}
        {personal && <div className="hd-tabs">{TABS.map(([id, , label]) => <button key={id} className={page === id ? 'hd-active' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>{label}</button>)}</div>}
        {!home && page.startsWith('oa-') && !failed && <p className="hd-muted" role="status">Getting your day ready…</p>}
        {home && page === 'oa-day' && <MyDay {...tab} workspace={workspace} waiting={waiting} />}
        {home && page === 'oa-people' && <PeopleTab {...tab} />}
        {home && page === 'oa-routines' && <RoutinesTab {...tab} />}
        {home && page === 'oa-appointments' && <AppointmentsTab {...tab} events={workspace.events} />}
        {home && page === 'oa-wellbeing' && <WellbeingTab {...tab} />}
        {home && page === 'oa-plans' && <PlansTab {...tab} />}
        {home && page === 'oa-family' && <FamilyTab {...tab} />}
        {home && page === 'oa-notes' && <NotesTab {...tab} />}
        {home && page === 'oa-info' && <InformationTab {...tab} />}
        {page === 'oa-voice' && <Suspense fallback={<p className="hd-muted">Loading…</p>}><LiveVoice notify={notify} /></Suspense>}
        {page === 'oa-settings' && <Settings alerts={alerts} />}
        {page === 'chat' && <ChatScreen companion={p} />}
        {CLASSIC[page] && <div className="hd-classic">{CLASSIC[page]}</div>}
        {page === 'computer' && <ComputerScreen />}
      </main>
    </div>
    <nav className="hd-mobile" aria-label="Main">
      {[['oa-day', '⌂', 'My day'], ['chat', '◉', 'Chat'], ['oa-people', '♙', 'People'], ['activity', '◷', 'Activity']].map(([id, icon, label]) => <button key={id} className={page === id && !more ? 'hd-active' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => { setMore(false); navigate(id); }}><span aria-hidden="true">{icon}</span>{label}</button>)}
      <button className={more ? 'hd-active' : ''} aria-expanded={more} onClick={() => setMore(!more)}><span aria-hidden="true">☰</span>More</button>
    </nav>
    {more && <div className="hd-drawer" role="dialog" aria-label="All pages">{nav}</div>}
    {sheet === 'urgent' && <UrgentSheet home={home} ask={ask} onClose={() => setSheet(null)} />}
    {sheet && sheet !== 'urgent' && <ReminderSheet value={sheet === 'reminder' ? null : sheet} act={act} onClose={() => setSheet(null)} />}
    {detail && <Details />}
    <div className="re21 hd-feedback"><FeedbackDialog open={feedback} onClose={() => setFeedback(false)} page={page} /></div>
    {toast && <div className="hd-toast" role="status">{toast}</div>}
  </div>;
}

function MyDay({ home, act, ask, setSheet, navigate, workspace, waiting }) {
  const { today, tomorrow, people, profile, cases } = home, items = today.items, open = items.filter((i) => ['due', 'later'].includes(i.state));
  const friends = people.filter((x) => x.type === 'person'), quiet = [...friends].sort((a, b) => String(a.lastContactAt || '').localeCompare(String(b.lastContactAt || '')))[0];
  const soon = items.concat(tomorrow.items).filter((i) => ['appointment', 'visit'].includes(i.category) && i.state !== 'done'), next = open.find((i) => i.source === 'reminder');
  const now = new Date().getTime();
  const stats = [
    ["Today's reminders", '⌂', items.length, items.length ? `${items.filter((i) => i.state === 'done').length} done, ${open.length} to go` : 'Nothing planned', 'oa-routines'],
    ['People to connect with', '♙', friends.length, quiet ? `Perhaps ${quiet.name} today` : 'Add someone you love', 'oa-people'],
    ['Appointments', '◇', soon.length, soon.length ? 'Today and tomorrow' : 'None today or tomorrow', 'oa-appointments'],
    ['Needs your OK', '▣', waiting, waiting ? 'Helm is waiting for you' : 'Nothing is waiting', 'activity'],
  ];
  const cards = [
    quiet ? ['person', 'Connection', `Say hello to ${quiet.name}`, [quiet.relation, sinceContact(quiet)].filter(Boolean).join(' · '), quiet.phone ? <a className="hd-primary" href={tel(quiet.phone)}>Call</a> : <button className="hd-primary" onClick={() => ask(`Send a message to ${quiet.name}`)}>Write</button>]
      : ['person', 'Connection', 'Add someone you love', 'So you can call them in one press', <button className="hd-primary" onClick={() => navigate('oa-family')}>Add a person</button>],
    next ? ['routine', 'Your routine', next.title, clock(next.time), <button className="hd-primary" onClick={() => void act(() => api.post(`/v1/companion/reminders/${next.id}/respond`, { outcome: 'done' }), 'Well done.')}>Done</button>]
      : ['routine', 'Your routine', items.length ? 'All done for today' : 'A little fresh air?', items.length ? 'Enjoy the rest of your day' : 'Helm can remind you', <button className="hd-primary" onClick={() => setSheet('reminder')}>Add reminder</button>],
    ['list', 'Everyday', 'Shopping list', profile.shopping.length ? profile.shopping.slice(0, 4).join(', ') : 'Your list is empty', <button className="hd-primary" onClick={() => ask(profile.shopping.length ? "What's on my shopping list?" : 'I need groceries')}>{profile.shopping.length ? 'Read it to me' : 'Start a list'}</button>],
  ];
  return <>
    {!profile.onboardedAt && <div className="hd-card hd-welcome"><div><h3>Let's get to know each other</h3><p>Tell Helm your name, your language and what you enjoy. It asks before it remembers anything.</p></div><button className="hd-primary" onClick={() => ask('Get to know me')}>Start</button></div>}
    <div className="hd-stats">{stats.map(([label, icon, value, foot, to]) => <button key={label} className="hd-card hd-stat" onClick={() => navigate(to)}><span className="hd-between"><span className="hd-stat-label">{label}</span><span className="hd-stat-icon" aria-hidden="true">{icon}</span></span><span className="hd-value">{value}</span><span className="hd-muted">{foot}</span></button>)}</div>
    <div className="hd-columns">
      <div className="hd-stack">
        <div className="hd-card hd-hero"><div className="hd-hero-copy"><div className="hd-eyebrow">Your Helm space</div><h2>Make room for what matters.</h2><p>Stay connected, remember the little things and get friendly help with everyday tasks.</p><button onClick={() => ask('What is my plan for today?')}>Tell me today's plan →</button></div></div>
        <div className="hd-photos">{cards.map(([kind, tag, title, sub, button]) => <article key={kind} className="hd-card hd-photo"><div className="hd-pic"><img src={photo(PHOTO[kind])} alt="" loading="lazy" /><span>{tag}</span></div><div className="hd-photo-body"><h3>{title}</h3><p>{sub}</p>{button}</div></article>)}</div>
        <div className="hd-card hd-section"><div className="hd-head"><h3>Your people</h3><button className="hd-link" onClick={() => navigate('oa-people')}>See everyone →</button></div>
          {friends.slice(0, 4).map((x) => <div key={x.id} className="hd-row"><span className="hd-avatar" aria-hidden="true">{x.name.slice(0, 1).toUpperCase()}</span><div className="hd-grow"><strong>{x.name}</strong><p>{[x.relation, sinceContact(x)].filter(Boolean).join(' · ')}</p></div>{x.phone && <a className="hd-soft" href={tel(x.phone)} aria-label={`Call ${x.name}`}>Call</a>}</div>)}
          {!friends.length && <p className="hd-muted">No one here yet. <button className="hd-link" onClick={() => navigate('oa-family')}>Add your family and friends</button></p>}
        </div>
      </div>
      <div className="hd-stack">
        <div className="hd-card hd-section"><div className="hd-head"><h3>Your day at a glance</h3><span className="hd-pill">{new Date().toLocaleDateString([], { weekday: 'long' })}</span></div>
          {items.map((i) => <DayRow key={i.id + i.at} item={i} act={act} />)}
          {!items.length && <p className="hd-muted">Nothing planned today. Enjoy it.</p>}
          {today.clashes.map((c) => <p key={c} className="hd-warn">Please note: {c}.</p>)}
        </div>
        <div className="hd-card hd-section"><div className="hd-head"><h3>Helm's helpful activity</h3><button className="hd-link" onClick={() => navigate('activity')}>Activity →</button></div>
          {cases.slice(0, 4).map((x) => <div key={x.id} className="hd-row"><div className="hd-grow"><strong>{x.title}</strong><p>{(x.say || 'Helm is on it.').slice(0, 130)}</p></div><Status item={x} actions={workspace.actions} /></div>)}
          {!cases.length && <p className="hd-muted">When Helm helps you with something, you will see it here.</p>}
        </div>
        <div className="hd-card hd-section hd-gentle"><div className="hd-eyebrow">A gentle next step</div><h3>One step at a time.</h3><p>{next ? `${Date.parse(next.at) <= now ? 'Now' : 'Next'}: ${next.title}, ${clock(next.time)}.` : 'Nothing is waiting for you.'} Helm is here to help.</p><button className="hd-primary" onClick={() => navigate('chat')}>Talk to Helm →</button></div>
      </div>
    </div>
  </>;
}
const clock = (t) => new Date(`2000-01-01T${t}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function Status({ item, actions }) {
  const ask = item.status === 'working' && actions.some((a) => a.status === 'awaiting_review' && a.data?.workflowRunId === item.runId);
  return <span className={`hd-pill ${ask ? 'hd-amber' : item.status === 'done' ? 'hd-green' : ''}`}>{ask ? 'Needs your OK' : item.status === 'done' ? 'Finished' : 'Not finished'}</span>;
}
