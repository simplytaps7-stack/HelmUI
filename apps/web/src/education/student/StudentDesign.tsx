import { useEffect, useState } from 'react';
import { useStore } from '../../store';
import { useAppRoute } from '../useRoute';
import { workspacePath } from '../routes';
import ChatScreen from '../../Chat';
import { ComputerScreen } from '../../Screens';
import { AgentStatus } from '../../AgentScreens';
import { Details } from '../../Details';
import { day, EduSettings, initials, LiveRoom, PhoneMenu, refreshEdu, SHARED, Toast, useSharedNavigation, useEdu, ZoneHint } from '../edu';
import { isOpen, isToday, planDays, ProgressPanel, Section, TodayClasses, WorkRow, WorkSheet } from './StudentViews';
import './student-design.css';

const PAGES: [string, string][] = [['overview','Overview'],['study','Study Planning'],['learning','Research'],['assignments','Assignments'],['exams','Exam Prep'],['documents','Documents'],['scholarships','Scholarships'],['deadlines','Deadlines'],['communication','Communication'],['progress','Progress'],['workflow','Workflows'],['connections','Connections'],['computer','Computer'],['browser','Browser']];
export default function StudentDesign() {
  const store = useStore() as any;
  const { navigate, route } = useAppRoute();
  const { logout, workspace, agent, open, sendMessage } = store;
  const [chatOpen, setChatOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [voice, setVoice] = useState(false);
  const [work, setWork] = useState(null as string | null);
  const toggleChat = () => setChatOpen(v => !v);
  const closeChat = () => setChatOpen(false);
  const section = route.name === 'workspace' && route.role === 'student' ? (route.section || 'overview') : 'overview';
  const home = section === 'overview';
  const go = (id: string) => { navigate(workspacePath('student', id)); window.scrollTo(0, 0); };
  const ask = (text: string) => { if (section !== 'chat') setChatOpen(true); sendMessage(text); };
  useSharedNavigation(go, { apps: 'connections', files: 'documents' });
  const Shared = SHARED[section];
  const live = useEdu('/live').data;
  const mine = useEdu('/my/assignments');
  const todo = (mine.data?.assignments ?? []).filter(isOpen);
  const progress = useEdu(home ? '/progress' : null).data;
  const plan = planDays(useEdu(home ? '/records?kind=study_plan' : null).data?.records ?? []);
  const planned = plan?.flatMap((d: any) => d.tasks).length ?? 0;
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + i); return d; });
  const files = [...(workspace.files ?? [])].slice(0, 3);
  const name = workspace?.profile?.name || 'Student';
  const unread = (agent?.notifications ?? []).filter((n: any) => !n.read).length;
  useEffect(() => { refreshEdu(); }, [workspace.actions]);
  const bell = <button className="icon-btn" onClick={() => open({ type: 'notifications' })} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>♧{unread > 0 && <span className="badge-dot" />}</button>;
  return (
    <div className="student-design">

<div className="app">
<aside className="sidebar">
 <div className="brand"><div className="brand-mark">h</div><div><div className="brand-name">HelmUI</div><div className="brand-sub">Your personal AI workspace</div></div></div>
 <div style={{position:'relative'}}>
  <button type="button" className="workspace-switch" onClick={()=>setWorkspaceMenuOpen(v=>!v)} aria-expanded={workspaceMenuOpen} aria-haspopup="menu" style={{width:'100%',textAlign:'left',cursor:'pointer',background:'#fff'}}>
    <div className="switch-icon">✦</div><div className="switch-copy"><strong>Education & Students</strong><small>Personal workspace</small></div><span>{workspaceMenuOpen ? '⌃' : '⌄'}</span>
  </button>
  {workspaceMenuOpen && <div role="menu" style={{position:'absolute',top:'calc(100% + 8px)',left:0,right:0,background:'#fff',border:'1px solid #dbe7e1',borderRadius:12,boxShadow:'0 10px 24px rgba(16,40,34,.10)',padding:8,zIndex:30}}>
    <button type="button" role="menuitem" onClick={() => { setWorkspaceMenuOpen(false); setSettings(true); }} style={{width:'100%',border:0,background:'transparent',padding:'10px 10px',borderRadius:8,textAlign:'left',font:'600 12px/1.3 DM Sans, sans-serif',color:'#2f4a40',cursor:'pointer'}}>Settings</button>
    <button type="button" role="menuitem" onClick={() => { void logout(); navigate('/login', true); }} style={{width:'100%',border:0,background:'transparent',padding:'10px 10px',borderRadius:8,textAlign:'left',font:'600 12px/1.3 DM Sans, sans-serif',color:'#8a4a43',cursor:'pointer'}}>Sign out</button>
  </div>}
 </div>
 <div className="nav-label">WORKSPACE</div><nav className="nav">
  <button className={section==="overview"?"active":""} data-target="overview" onClick={() => go("overview")}><span className="nav-ico">⌂</span>Overview</button><button className={section==="study"?"active":""} data-target="study" onClick={() => go("study")}><span className="nav-ico">◷</span>Study Planning</button><button className={section==="learning"?"active":""} data-target="learning" onClick={() => go("learning")}><span className="nav-ico">⌕</span>Learning & Research</button><button className={section==="assignments"?"active":""} data-target="assignments" onClick={() => go("assignments")}><span className="nav-ico">▤</span>Assignments & Projects{todo.length > 0 && <span className="nav-count">{todo.length}</span>}</button><button className={section==="exams"?"active":""} data-target="exams" onClick={() => go("exams")}><span className="nav-ico">✎</span>Examination Prep</button><button className={section==="documents"?"active":""} data-target="documents" onClick={() => go("documents")}><span className="nav-ico">▧</span>Academic Documents</button><button className={section==="scholarships"?"active":""} data-target="scholarships" onClick={() => go("scholarships")}><span className="nav-ico">♧</span>Scholarships & Admissions</button><button className={section==="deadlines"?"active":""} data-target="deadlines" onClick={() => go("deadlines")}><span className="nav-ico">◷</span>Applications & Deadlines</button><button className={section==="communication"?"active":""} data-target="communication" onClick={() => go("communication")}><span className="nav-ico">✉</span>Communication</button><button className={section==="progress"?"active":""} data-target="progress" onClick={() => go("progress")}><span className="nav-ico">▥</span>Progress Tracking</button>
 </nav>
 <div className="side-bottom"><div className="nav-label">YOUR HELMUI</div><nav className="nav"><button className={section==="assistant"?"active":""} data-target="assistant" onClick={toggleChat}><span className="nav-ico">{chatOpen ? "×" : "✧"}</span>AI Assistant</button><button className={section==="computer"?"active":""} data-target="computer" onClick={() => go("computer")}><span className="nav-ico">▣</span>Computer</button><button className={section==="browser"?"active":""} data-target="browser" onClick={() => go("browser")}><span className="nav-ico">◎</span>Browser</button></nav><div className="upgrade"><strong>Make room to grow</strong><p>Connect your tools and let your assistant handle the busywork.</p><button onClick={() => go("connections")}>Explore connections ↗</button></div><div className="profile" onClick={() => { void logout(); navigate("/login", true); }} style={{cursor:'pointer'}} title="Sign out"><div className="avatar">{initials(name)}</div><div><strong>{name}</strong><small>Personal workspace</small></div><span className="dots">•••</span></div></div>
</aside>
<main className="main" >
 <div className="mobile-top"><div className="mobile-brand"><div className="brand-mark">h</div>HelmUI <span style={{fontWeight:'500', color:'#7d8780', fontSize:'11px'}}>/ Education</span></div><PhoneMenu pages={PAGES} view={section} go={go} onSettings={() => setSettings(true)} onSignOut={() => { void logout(); navigate('/login', true); }} />{bell}</div>
 <header className="topbar"><div className="crumb">OneSphere <span style={{padding:'0 7px', color:'#b4bbb5'}}>/</span><b>Education & Students</b></div><div className="top-actions"><button className="compute" onClick={()=>go("computer")}>▣ Computer <span className="live-dot"></span></button><button className="compute" onClick={()=>go("browser")}>◎ Browser</button>{bell}<button className="icon-btn" onClick={() => setSettings(true)} aria-label="Settings">⚙</button></div></header>
 <ZoneHint />
 {section==='chat' && <div className="panel" style={{padding:0, overflow:'hidden', height:'calc(100dvh - 140px)', minHeight:420, display:'flex', flexDirection:'column'}}><ChatScreen embedded /></div>}
 {(section==='computer' || section==='browser') && <><AgentStatus /><div className="panel" style={{padding:16}}><ComputerScreen /></div></>}
 {!home && !Shared && !['chat','computer','browser'].includes(section) && <Section key={section} id={section} go={go} ask={ask} />}
 {Shared && <Shared />}
 {home && <><div className="page-head"><div><div className="eyebrow">YOUR LEARNING SPACE</div><h1>Make every study session count.</h1><p>Your learning, assignments and academic goals — thoughtfully organised in one place.</p></div><div className="head-actions"><button className="btn" onClick={() => go("documents")}>＋ Add material</button><button className="btn primary" onClick={toggleChat}>{chatOpen ? '× Close assistant' : '✦ Ask your assistant'}</button></div></div>
 <section className="hero">
  <div className="hero-photo"><img src="/education/student/d4aef5f025ee.png" alt="Three university students collaborating in a bright library" /><div className="hero-copy"><div className="hero-kicker">A little more focus. A lot more possibility.</div><h2>Your next chapter<br />starts here.</h2><p>Plan your week, stay ahead of deadlines and turn big academic goals into small, achievable steps.</p><button className="hero-cta" onClick={()=>go("study")}>Explore your study space&nbsp; ↗</button></div></div>
  <div className="hero-side"><div className="mini-card"><div className="mini-top"><span className="mini-label">THIS WEEK'S LEARNING</span><div className="mini-icon">◷</div></div><div><h3>{todo.length} <small style={{fontSize:'12px', color:'#6f7a73', fontWeight:'600'}}>to hand in</small></h3><p>{planned ? `${planned} in your study plan` : 'No study plan yet'}</p><div className="progress"><span style={{width:`${progress?.assignments ? Math.round(100*progress.handedIn/progress.assignments) : 0}%`}}></span></div><p style={{marginTop:'7px'}}>{progress ? `${progress.handedIn} of ${progress.assignments} assignments handed in` : 'Loading…'}</p></div></div><div className="mini-card"><div className="mini-top"><span className="mini-label">YOUR STUDY WEEK</span><div className="mini-icon">▦</div></div><div><div style={{fontSize:'12px', fontWeight:'800', marginTop:'8px'}}>A good week to make progress.</div><div className="week">{week.map((d) => <div key={+d} className={d.toDateString() === new Date().toDateString() ? 'day today' : 'day'}>{day(d, { weekday: 'narrow' })}<b>{d.getDate()}</b></div>)}</div></div></div></div>
 </section>
 <div className="section-head"><div><h2>Your academic toolkit</h2><p>Everything you need to move your learning forward.</p></div><button className="text-link" onClick={() => document.getElementById("all")?.scrollIntoView({ behavior: "smooth" })}>View all sections ↗</button></div>
 <section className="feature-grid" id="all">
  <article className="feature"><div className="feature-img"><img src="https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=700&q=85" alt="Study planner and notes" /><span className="tag">PLAN YOUR WEEK</span></div><div className="feature-body"><div className="feature-title"><span>◷</span><h3>Study Planning</h3></div><p>Build a realistic study routine around your subjects, goals and available time.</p><div className="feature-foot"><span>Schedules · Study goals</span><button type="button" className="open-link" onClick={() => go("study")}>Open →</button></div></div></article>
  <article className="feature"><div className="feature-img"><img src="https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=700&q=85" alt="Library research shelves" /><span className="tag">DISCOVER MORE</span></div><div className="feature-body"><div className="feature-title"><span>⌕</span><h3>Learning & Research</h3></div><p>Explore topics, gather credible sources and organise your research findings.</p><div className="feature-foot"><span>Sources · Notes</span><button type="button" className="open-link" onClick={() => go("learning")}>Open →</button></div></div></article>
  <article className="feature"><div className="feature-img"><img src="https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=700&q=85" alt="Student working on laptop" /><span className="tag">STAY ON TRACK</span></div><div className="feature-body"><div className="feature-title"><span>▤</span><h3>Assignments & Projects</h3></div><p>Break coursework into manageable tasks and keep every submission moving.</p><div className="feature-foot"><span>Tasks · Projects</span><button type="button" className="open-link" onClick={() => go("assignments")}>Open →</button></div></div></article>
  <article className="feature"><div className="feature-img"><img src="https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=700&q=85" alt="Books and study notes" /><span className="tag">PREPARE WITH CONFIDENCE</span></div><div className="feature-body"><div className="feature-title"><span>✎</span><h3>Examination Preparation</h3></div><p>Turn your syllabus into a revision plan, practice questions and topic reviews.</p><div className="feature-foot"><span>Revision · Practice</span><button type="button" className="open-link" onClick={() => go("exams")}>Open →</button></div></div></article>
  <article className="feature"><div className="feature-img"><img src="https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=700&q=85" alt="Academic notes and documents" /><span className="tag">KEEP IT TOGETHER</span></div><div className="feature-body"><div className="feature-title"><span>▧</span><h3>Academic Documents</h3></div><p>Keep lecture notes, certificates, transcripts and study files organised.</p><div className="feature-foot"><span>Files · Notes</span><button type="button" className="open-link" onClick={() => go("documents")}>Open →</button></div></div></article>
  <article className="feature"><div className="feature-img"><img src="https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=700&q=85" alt="University campus students" /><span className="tag">FIND YOUR NEXT STEP</span></div><div className="feature-body"><div className="feature-title"><span>♧</span><h3>Scholarships & Admissions</h3></div><p>Explore opportunities, understand eligibility and prepare application materials.</p><div className="feature-foot"><span>Scholarships · Universities</span><button type="button" className="open-link" onClick={() => go("scholarships")}>Open →</button></div></div></article>
  <article className="feature"><div className="feature-img"><img src="https://images.unsplash.com/photo-1506784983877-45594efa4cbe?auto=format&fit=crop&w=700&q=85" alt="Calendar and planning desk" /><span className="tag">NEVER MISS A DATE</span></div><div className="feature-body"><div className="feature-title"><span>◷</span><h3>Applications & Deadlines</h3></div><p>Bring important dates, requirements and follow-ups into one clear timeline.</p><div className="feature-foot"><span>Calendar · Reminders</span><button type="button" className="open-link" onClick={() => go("deadlines")}>Open →</button></div></div></article>
  <article className="feature"><div className="feature-img"><img src="https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=700&q=85" alt="Students communicating in a group" /><span className="tag">STAY CONNECTED</span></div><div className="feature-body"><div className="feature-title"><span>✉</span><h3>Communication & Meetings</h3></div><p>Keep academic conversations, meeting notes and follow-up actions together.</p><div className="feature-foot"><span>Email · Meetings</span><button type="button" className="open-link" onClick={() => go("communication")}>Open →</button></div></div></article>
 </section>
 <div className="section-head" id="progress"><div><h2>Your learning, at a glance</h2><p>A calm overview of what's moving and what needs attention.</p></div><button className="text-link" onClick={() => go("progress")}>View progress ↗</button></div>
 <section className="content-grid">
  <div className="panel"><div className="panel-head"><div><h3 id="deadlines-panel">Upcoming assignments</h3><p>Keep an eye on the next few milestones.</p></div><button className="view-all" data-target="assignments" onClick={() => go("assignments")}>All assignments ↗</button></div>
   {todo.slice(0, 4).map((w: any, i: number) => <WorkRow key={w.submissionId} w={w} i={i} onOpen={() => setWork(w.submissionId)} />)}
   {!todo.length && <div className="empty-note">{mine.error || (mine.data ? "Nothing to hand in right now." : "Loading…")}</div>}
  </div>
  <div className="panel"><div className="panel-head"><div><h3>Today's study plan</h3><p>A focused start, one session at a time.</p></div><button className="view-all" data-target="study" onClick={() => go("study")}>Open planner ↗</button></div>
   <TodayClasses />
   {plan?.filter((d: any) => isToday(d.date)).map((d: any) => <div className="study-card" key={d.date}><div className="study-top"><strong>Planned for today</strong></div><p>{d.tasks.join(', ') || 'Nothing planned. Enjoy your day.'}</p></div>)}
   <div className="scholarship"><div className="scholarship-art">✦</div><div><strong>Keep an eye on new opportunities</strong><p>Collect scholarship requirements and application dates in one place.</p><button className="open-link" onClick={() => go("scholarships")}>Explore scholarships →</button></div></div>
  </div>
 </section>
 <section className="lower-grid">
  <div className="dark-panel"><div className="eyebrow">A LITTLE HELP GOES A LONG WAY</div><h3>Big goals.<br />Smaller next steps.</h3><p>Let your AI assistant organise your study plan, find sources and help you stay ahead.</p><button onClick={() => setChatOpen(true)}>Meet your study assistant ↗</button></div>
  <ProgressPanel p={progress} />
  <div className="stat-panel"><div className="panel-head" style={{marginBottom:'8px'}}><h3>Recently added</h3><button className="view-all" data-target="documents" onClick={() => go("documents")}>Library ↗</button></div>{files.map((f: any) => <button type="button" className="document-row row-btn" key={f.id} onClick={() => open({ type: 'file', file: f, fileId: f.id })}><div className="file-ico">{(f.name.split('.').pop() || 'FILE').slice(0, 4).toUpperCase()}</div><div><strong>{f.name}</strong><small>{f.folder || 'Unsorted'}</small></div></button>)}{!files.length && <div className="empty-note">No files yet. Add your notes in the library.</div>}</div>
 </section>
 <div style={{padding:'26px 2px 0', color:'#9aa19c', fontSize:'9px', display:'flex', justifyContent:'space-between'}}><span>HelmUI · Education & Students</span><span>Designed for focused learning</span></div></>}
</main>
<nav className="bottom-nav"><button className={section==="overview"?"active":""} data-target="overview" onClick={() => go("overview")}><span>⌂</span>Home</button><button className={section==="study"?"active":""} data-target="study" onClick={() => go("study")}><span>◷</span>Study</button><button className={section==="assignments"?"active":""} data-target="assignments" onClick={() => go("assignments")}><span>▤</span>Tasks</button><button className={section==="documents"?"active":""} data-target="documents" onClick={() => go("documents")}><span>▧</span>Library</button><button className={section==="assistant"?"active":""} data-target="assistant" onClick={toggleChat}><span>{chatOpen ? '×' : '✦'}</span>Assistant</button></nav>
<button className="assistant-launch" onClick={toggleChat} aria-label={chatOpen ? 'Close AI assistant' : 'Open AI assistant'} aria-expanded={chatOpen}><span className="spark">{chatOpen ? '×' : '✦'}</span> {chatOpen ? 'Close assistant' : 'Ask your student assistant'}</button>
<aside className={chatOpen ? 'chat-panel open' : 'chat-panel'} id="chatPanel" aria-label="AI Student Assistant">
 <div className="chat-head"><div className="bot-avatar">✦</div><div className="chat-head-copy"><strong>AI Student Assistant</strong><small>Live chat · shared Helm assistant</small></div>{live?.voiceAssistant && <button className="talk" aria-label="Talk to the assistant" title="Talk to the assistant" onClick={() => setVoice(true)}>🎙</button>}<button aria-label="Close assistant" onClick={closeChat}>×</button></div>
 <div className="chat-context">YOUR WORKSPACE <b>· Education & Students</b></div>
 <div style={{flex:1,minHeight:0,overflow:'hidden',display:'flex',flexDirection:'column'}} className="edu-chat-slot">
   <div style={{padding:'10px 12px',borderBottom:'1px solid #e7ece8',display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,background:'#fff'}}>
     <span style={{fontSize:10,color:'#738078'}}>Use real chat for messages and tool actions.</span>
     <button type="button" className="link" style={{fontSize:10,border:0,background:'transparent',cursor:'pointer'}} onClick={()=>{ closeChat(); navigate(workspacePath('student','chat')); }}>Open full chat ↗</button>
   </div>
   <div style={{flex:1,minHeight:0,overflow:'hidden',display:'flex',flexDirection:'column'}}><ChatScreen embedded /></div>
 </div>
</aside>
<Toast />
<Details />
{work && <WorkSheet id={work} ask={ask} onClose={() => setWork(null)} />}
{settings && <EduSettings onClose={() => setSettings(false)} />}
{voice && <LiveRoom path="/v1/edu/live/assistant" title="Voice assistant" subtitle="You are talking to an AI. The text of the call is saved in your activity." onClose={() => setVoice(false)} />}
</div>


    </div>
  );
}
