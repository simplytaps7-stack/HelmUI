import { useEffect, useState } from 'react';
import { useStore } from '../../store';
import { useAppRoute } from '../useRoute';
import { workspacePath } from '../routes';
import ChatScreen from '../../Chat';
import { ComputerScreen } from '../../Screens';
import { Details } from '../../Details';
import { EduSettings, LiveRoom, PhoneMenu, refreshEdu, SHARED, Toast, useSharedNavigation, useEdu, ZoneHint } from '../edu';
import * as V from './TeacherViews';
import './teacher-design.css';

function ComputerSlot() { return <ComputerScreen />; }
function BrowserSlot() {
  const { setComputerTab } = useStore() as any;
  // Show real browser session UI (shared module) inside the design frame.
  return <div><div style={{marginBottom:10}}><button className="btn" onClick={()=>setComputerTab('Browser')}>Browser sessions</button> <button className="btn" onClick={()=>setComputerTab('Desktop')}>Desktop</button></div><ComputerScreen /></div>;
}

const PAGES: [string, string][] = [['overview','Overview'],['classes','My Classes'],['students','Students'],['timetable','Timetable'],['lessons','Lesson Planning'],['assignments','Assignments'],['attendance','Attendance'],['assessments','Exams'],['progress','Student Progress'],['communication','Communication'],['resources','Resources'],['workflow','Workflows'],['activity','Activity'],['connections','Connections'],['computer','Computer'],['browser','Browser']];
export default function TeacherDesign() {
  const store = useStore() as any;
  const { route, navigate } = useAppRoute();
  const { logout, workspace, agent, open, sendMessage } = store;
  const view = route.name === 'workspace' && route.role === 'teacher' ? (route.section || 'overview') : 'overview';
  const [settings, setSettings] = useState(false);
  const [voice, setVoice] = useState(false);
  const live = useEdu('/live').data;
  const waiting = (useEdu('/analytics').data?.classes ?? []).reduce((n: number, c: any) => n + c.waitingReview, 0);
  const unread = (agent?.notifications ?? []).filter((n: any) => !n.read).length;
  useEffect(() => { refreshEdu(); }, [workspace.actions]); // an approval or a chat run can change what the pages show
  const go = (id: string) => navigate(workspacePath('teacher', id));
  const [chatOpen, setChatOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const toggleChat = () => setChatOpen(v => !v);
  const openChat = () => setChatOpen(true);
  const closeChat = () => setChatOpen(false);
  const ask = (text: string) => { if (view !== 'chat') openChat(); sendMessage(text); };
  const p = { go, ask };
  useSharedNavigation(go, { apps: 'connections', connections: 'connections', files: 'resources' });
  const Shared = SHARED[view];
  const name = workspace?.profile?.name || 'Teacher';
  const initials = name.split(/\s+/).filter(Boolean).slice(0,2).map((p:string)=>p[0]).join('').toUpperCase() || 'T';
  return (
    <div className="teacher-design">

<div className="app">
<aside className="sidebar">
 <div className="brand"><div className="brand-mark">h</div><div><div className="brand-name">HelmUI</div><div className="brand-sub">Education workspace</div></div></div>
 <div style={{position:'relative'}}>
  <button type="button" className="switcher" onClick={()=>setWorkspaceMenuOpen(v=>!v)} aria-expanded={workspaceMenuOpen} aria-haspopup="menu" style={{width:'100%',textAlign:'left',cursor:'pointer'}}>
    <div className="switch-icon">✦</div><div><strong>Teacher workspace</strong><small>Personal teaching space</small></div><span className="chev">{workspaceMenuOpen ? '⌃' : '⌄'}</span>
  </button>
  {workspaceMenuOpen && <div role="menu" style={{position:'absolute',top:'calc(100% + 8px)',left:0,right:0,background:'#fff',border:'1px solid #dbe7e1',borderRadius:12,boxShadow:'0 10px 24px rgba(16,40,34,.10)',padding:8,zIndex:30}}>
    <button type="button" role="menuitem" onClick={() => { setWorkspaceMenuOpen(false); setSettings(true); }} style={{width:'100%',border:0,background:'transparent',padding:'10px 10px',borderRadius:8,textAlign:'left',font:'600 12px/1.3 DM Sans, sans-serif',color:'#2f4a40',cursor:'pointer'}}>Settings</button>
    <button type="button" role="menuitem" onClick={() => { void logout(); navigate('/login', true); }} style={{width:'100%',border:0,background:'transparent',padding:'10px 10px',borderRadius:8,textAlign:'left',font:'600 12px/1.3 DM Sans, sans-serif',color:'#8a4a43',cursor:'pointer'}}>Sign out</button>
  </div>}
 </div>
 <div className="nav-label">TEACHING WORKSPACE</div>
 <nav className="nav" id="sideNav">
  <button className={view==='overview' ? 'active' : ''} data-view="overview" onClick={() => go("overview")}><span className="ico">⌂</span>Overview</button>
  <button className={view==="classes" ? "active" : ""} data-view="classes" onClick={() => go("classes")}><span className="ico">▦</span>My Classes</button>
  <button className={view==="students" ? "active" : ""} data-view="students" onClick={() => go("students")}><span className="ico">♙</span>Students</button>
  <button className={view==="timetable" ? "active" : ""} data-view="timetable" onClick={() => go("timetable")}><span className="ico">◷</span>Timetable & Calendar</button>
  <button className={view==="lessons" ? "active" : ""} data-view="lessons" onClick={() => go("lessons")}><span className="ico">▤</span>Lesson Planning</button>
  <button className={view==="assignments" ? "active" : ""} data-view="assignments" onClick={() => go("assignments")}><span className="ico">✎</span>Assignments{waiting > 0 && <span className="count">{waiting}</span>}</button>
  <button className={view==="attendance" ? "active" : ""} data-view="attendance" onClick={() => go("attendance")}><span className="ico">✓</span>Attendance</button>
  <button className={view==="assessments" ? "active" : ""} data-view="assessments" onClick={() => go("assessments")}><span className="ico">▧</span>Exams & Assessments</button>
  <button className={view==="progress" ? "active" : ""} data-view="progress" onClick={() => go("progress")}><span className="ico">▥</span>Student Progress</button>
  <button className={view==="communication" ? "active" : ""} data-view="communication" onClick={() => go("communication")}><span className="ico">✉</span>Communication</button>
  <button className={view==="resources" ? "active" : ""} data-view="resources" onClick={() => go("resources")}><span className="ico">▣</span>Teaching Resources</button>
 </nav>
 <div className="side-bottom"><div className="nav-label">YOUR HELMUI TOOLS</div>
  <nav className="nav"><button data-view="assistant" onClick={openChat}><span className="ico">✧</span>AI Teaching Assistant</button><button className={view==="computer" ? "active" : ""} data-view="computer" onClick={() => go("computer")}><span className="ico">▣</span>Computer</button><button className={view==="browser" ? "active" : ""} data-view="browser" onClick={() => go("browser")}><span className="ico">◎</span>Browser</button></nav>
  <div className="upgrade"><b>Let AI handle the busywork</b><p>Plan, prepare and organise your teaching day with your connected tools.</p><button onClick={() => go('connections')}>Explore connections ↗</button></div>
  <div className="profile" onClick={() => { void logout(); navigate("/login", true); }} style={{cursor:'pointer'}} title="Sign out"><div className="avatar">{initials}</div><div><strong>{name}</strong><small>Teacher workspace</small></div><span className="dots">•••</span></div>
 </div>
</aside>
<main className="main">
 <div className="mobile-top"><div className="mobile-brand"><div className="brand-mark">h</div>HelmUI <small>/ Teacher</small></div><PhoneMenu pages={PAGES} view={view} go={go} onSettings={() => setSettings(true)} onSignOut={() => { void logout(); navigate('/login', true); }} /><button className="icon-btn" onClick={() => open({ type: 'notifications' })} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>♧{unread > 0 && <span className="badge-dot" />}</button></div>
 <header className="topbar"><div className="crumb">OneSphere <span style={{padding:'0 8px', color:'#b6c0b9'}}>/</span><b>Education / Teacher Workspace</b></div><div className="top-actions"><button className="pill-btn" onClick={()=>go('computer')}>▣ Computer <span className="dot"></span></button><button className="pill-btn" onClick={()=>go('browser')}>◎ Browser</button><button className="icon-btn" onClick={toggleChat} title="AI Teaching Assistant" aria-label="AI Teaching Assistant">{chatOpen ? '×' : '✧'}</button><button className="icon-btn" onClick={() => open({ type: 'notifications' })} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>♧{unread > 0 && <span className="badge-dot" />}</button><button className="icon-btn" onClick={() => setSettings(true)} aria-label="Settings">⚙</button></div></header>
 <div className="page">
  <ZoneHint />
  <section className="view active" id={`view-${view}`}>
   {view==='overview' && <V.Overview {...p} name={name} openChat={openChat} />}
   {view==='classes' && <V.Classes {...p} />}
   {view==='students' && <V.Students {...p} />}
   {view==='timetable' && <V.Timetable {...p} />}
   {view==='lessons' && <V.Lessons {...p} />}
   {view==='assignments' && <V.Assignments {...p} />}
   {view==='attendance' && <V.Attendance {...p} />}
   {view==='assessments' && <V.Assessments {...p} />}
   {view==='progress' && <V.Progress {...p} />}
   {view==='communication' && <V.Communication {...p} />}
   {view==='resources' && <V.Resources {...p} />}
   {view==='activity' && <V.Activity />}
   {view==='connections' && <V.Connections />}
   {Shared && <Shared />}
  </section>
  <section className={view==='chat' ? 'view active' : 'view'} id="view-chat">
   <div className="view-head" style={{marginBottom:12}}><div><div className="eyebrow">HELMUI MODULE</div><h1>AI Agent Chat</h1><p>Real shared Helm AI chat (history/memory preserved). This is the live module.</p></div></div>
   <div className="panel" style={{padding:0, overflow:'hidden', height:'calc(100dvh - 210px)', minHeight:420, display:'flex', flexDirection:'column'}}>
     <div style={{flex:1,minHeight:0,overflow:'hidden',display:'flex',flexDirection:'column'}}><ChatScreen embedded /></div>
   </div>
  </section>
  <section className={view==='computer' ? 'view active' : 'view'} id="view-computer">
   <div className="view-head"><div><div className="eyebrow">HELMUI MODULE</div><h1>Computer</h1><p>Real shared Computer Workspace (sandboxed sessions). Actions here are live.</p></div></div>
   <div className="panel" style={{padding:16}}><ComputerSlot /></div>
  </section>
  <section className={view==='browser' ? 'view active' : 'view'} id="view-browser">
   <div className="view-head"><div><div className="eyebrow">HELMUI MODULE</div><h1>Browser</h1><p>Real shared Browser Workspace sessions. Actions here are live.</p></div></div>
   <div className="panel" style={{padding:16}}><BrowserSlot /></div>
  </section>
 </div>
</main>
</div>
<button className="assistant-launch" onClick={toggleChat} aria-label={chatOpen ? 'Close AI assistant' : 'Open AI assistant'} aria-expanded={chatOpen}><span className="spark">{chatOpen ? '×' : '✦'}</span> {chatOpen ? 'Close assistant' : 'Ask your teaching assistant'}</button>
<aside className={chatOpen ? 'chat-panel open' : 'chat-panel'} id="chatPanel" aria-label="AI Teaching Assistant">
 <div className="chat-head"><div className="bot-avatar">✦</div><div className="chat-head-copy"><strong>AI Teaching Assistant</strong><small>Live chat · shared Helm assistant</small></div>{live?.voiceAssistant && <button className="talk" aria-label="Talk to the assistant" title="Talk to the assistant" onClick={() => setVoice(true)}>🎙</button>}<button aria-label="Close assistant" onClick={closeChat}>×</button></div>
 <div className="chat-context">YOUR WORKSPACE <b>· Education / Teacher</b></div>
 <div style={{flex:1,minHeight:0,overflow:'hidden',display:'flex',flexDirection:'column'}} className="edu-chat-slot">
   <div style={{padding:'10px 12px',borderBottom:'1px solid #e7ece8',display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,background:'#fff'}}>
     <span style={{fontSize:10,color:'#738078'}}>Use real chat for messages and tool actions.</span>
     <button type="button" className="link" style={{fontSize:10,border:0,background:'transparent',cursor:'pointer'}} onClick={()=>{ closeChat(); navigate(workspacePath('teacher','chat')); }}>Open full chat ↗</button>
   </div>
   <div style={{flex:1,minHeight:0,overflow:'hidden',display:'flex',flexDirection:'column'}}><ChatScreen embedded /></div>
 </div>
</aside>
<div className="bottom-nav">
 <button className={view==='overview'?'active':''} data-mobile="overview" onClick={()=>go('overview')}><span>⌂</span>Home</button>
 <button className={view==='classes'?'active':''} data-mobile="classes" onClick={()=>go('classes')}><span>▦</span>Classes</button>
 <button className={view==='assignments'?'active':''} data-mobile="assignments" onClick={()=>go('assignments')}><span>✎</span>Work</button>
 <button data-mobile="ai" onClick={toggleChat}><span>{chatOpen ? '×' : '✦'}</span>AI</button>
 <button className={view==='students'?'active':''} data-mobile="students" onClick={()=>go('students')}><span>♙</span>Students</button>
</div>
<Toast />
<Details />
{settings && <EduSettings teacher onClose={() => setSettings(false)} />}
{voice && <LiveRoom path="/v1/edu/live/assistant" title="Voice assistant" subtitle="You are talking to an AI. The text of the call is saved in your activity." onClose={() => setVoice(false)} />}


    </div>
  );
}
