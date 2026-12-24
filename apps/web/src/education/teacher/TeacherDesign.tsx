import { useState } from 'react';
import { useStore } from '../../store';
import { useAppRoute } from '../useRoute';
import { workspacePath } from '../routes';
import ChatScreen from '../../Chat';
import { ComputerScreen } from '../../Screens';
import './teacher-design.css';

function ChatSlot() { return <div style={{height:'100%',minHeight:320}}><ChatScreen /></div>; }
function ComputerSlot() { return <ComputerScreen />; }
function BrowserSlot() {
  const { setComputerTab } = useStore() as any;
  // Show real browser session UI (shared module) inside the design frame.
  return <div><div style={{marginBottom:10}}><button className="btn" onClick={()=>setComputerTab('Browser')}>Browser sessions</button> <button className="btn" onClick={()=>setComputerTab('Desktop')}>Desktop</button></div><ComputerScreen /></div>;
}

export default function TeacherDesign({ onGuide, onFeedback }: { onGuide?: () => void; onFeedback?: () => void } = {}) {
  const store = useStore() as any;
  const { route, navigate } = useAppRoute();
  const { logout, workspace, refresh, open } = store;
  const view = route.name === 'workspace' && route.role === 'teacher' ? (route.section || 'overview') : 'overview';
  const go = (id: string) => navigate(workspacePath('teacher', id));
  const [chatOpen, setChatOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const toggleChat = () => setChatOpen(v => !v);
  const openChat = () => setChatOpen(true);
  const closeChat = () => setChatOpen(false);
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
  <button className={view==="assignments" ? "active" : ""} data-view="assignments" onClick={() => go("assignments")}><span className="ico">✎</span>Assignments <span className="count">8</span></button>
  <button className={view==="attendance" ? "active" : ""} data-view="attendance" onClick={() => go("attendance")}><span className="ico">✓</span>Attendance</button>
  <button className={view==="assessments" ? "active" : ""} data-view="assessments" onClick={() => go("assessments")}><span className="ico">▧</span>Exams & Assessments</button>
  <button className={view==="progress" ? "active" : ""} data-view="progress" onClick={() => go("progress")}><span className="ico">▥</span>Student Progress</button>
  <button className={view==="communication" ? "active" : ""} data-view="communication" onClick={() => go("communication")}><span className="ico">✉</span>Communication</button>
  <button className={view==="resources" ? "active" : ""} data-view="resources" onClick={() => go("resources")}><span className="ico">▣</span>Teaching Resources</button>
 </nav>
 <div className="side-bottom"><div className="nav-label">YOUR HELMUI TOOLS</div>
  <nav className="nav"><button data-view="assistant" onClick={openChat}><span className="ico">✧</span>AI Teaching Assistant</button><button className={view==="computer" ? "active" : ""} data-view="computer" onClick={() => go("computer")}><span className="ico">▣</span>Computer</button><button className={view==="browser" ? "active" : ""} data-view="browser" onClick={() => go("browser")}><span className="ico">◎</span>Browser</button></nav>
  <div className="upgrade"><b>Let AI handle the busywork</b><p>Plan, prepare and organise your teaching day with your connected tools.</p><button>Explore connections ↗</button></div>
  <div className="profile" onClick={() => { void logout(); navigate("/login", true); }} style={{cursor:'pointer'}} title="Sign out"><div className="avatar">{initials}</div><div><strong>{name}</strong><small>Teacher workspace</small></div><span className="dots">•••</span></div>
 </div>
</aside>
<main className="main">
 <div className="mobile-top"><div className="mobile-brand"><div className="brand-mark">h</div>HelmUI <small>/ Teacher</small></div><button className="icon-btn">♧</button></div>
 <header className="topbar"><div className="crumb">OneSphere <span style={{padding:'0 8px', color:'#b6c0b9'}}>/</span><b>Education / Teacher Workspace</b></div><div className="top-actions"><button className="pill-btn" onClick={()=>go('computer')}>▣ Computer <span className="dot"></span></button><button className="pill-btn" onClick={()=>go('browser')}>◎ Browser</button><button className="icon-btn" onClick={toggleChat} title="AI Teaching Assistant">{chatOpen ? '×' : '✧'}</button></div></header>
 <div className="page">
  <section className={view==='overview' ? 'view active' : 'view'} id="view-overview">
   <div className="welcome"><div><div className="eyebrow">WEDNESDAY · YOUR TEACHING DAY</div><h1>Good morning, {(name.split(/\s+/)[0] || 'Teacher')} <span style={{fontSize:'23px'}}>☀</span></h1><p>Your classes are ready. Here’s what needs your attention today.</p></div><div className="date-actions"><button className="btn">▦ &nbsp; Dec 17, 2026</button><button className="btn primary">✦ &nbsp; Ask AI Assistant</button></div></div>
   <div className="grid stats">
    <div className="stat"><div className="stat-top">Active classes <span className="stat-icon">▦</span></div><h2>06</h2><small><span className="up">↑ 2</span> compared to last term</small></div>
    <div className="stat"><div className="stat-top">Total students <span className="stat-icon">♙</span></div><h2>184</h2><small>Across all your classes</small></div>
    <div className="stat"><div className="stat-top">Pending reviews <span className="stat-icon">✎</span></div><h2>28</h2><small><span style={{color:'#c18a3d', fontWeight:'700'}}>8 due today</span> · assignments</small></div>
    <div className="stat"><div className="stat-top">Attendance today <span className="stat-icon">✓</span></div><h2>94.6%</h2><small><span className="up">↑ 1.8%</span> weekly average</small></div>
   </div>
   <div className="grid dash-grid">
    <div className="panel"><div className="panel-head"><div><h3>Today’s teaching schedule</h3><p>Your classes and activities for Wednesday</p></div><a className="link" href="#timetable">Full timetable ↗</a></div>
     <div className="schedule-list">
      <div className="schedule-row"><div className="time">08:30 AM</div><div className="bar"></div><div className="lesson"><strong>Biology · Grade 10A</strong><small>Cell structure & functions · Room 204</small></div><span className="tag">Completed</span></div>
      <div className="schedule-row"><div className="time">10:00 AM</div><div className="bar gold"></div><div className="lesson"><strong>Science · Grade 9B</strong><small>Introduction to ecosystems · Lab 02</small></div><span className="tag gold">Up next</span></div>
      <div className="schedule-row"><div className="time">11:30 AM</div><div className="bar blue"></div><div className="lesson"><strong>Biology · Grade 10B</strong><small>Cell structure & functions · Room 208</small></div><span className="tag blue">Upcoming</span></div>
      <div className="schedule-row"><div className="time">01:30 PM</div><div className="bar rose"></div><div className="lesson"><strong>Teacher planning hour</strong><small>Prepare next week’s lesson plan · Staff room</small></div><span className="tag">Personal</span></div>
      <div className="schedule-row"><div className="time">03:00 PM</div><div className="bar"></div><div className="lesson"><strong>Student support session</strong><small>Grade 10 · Learning support room</small></div><span className="tag">Upcoming</span></div>
     </div>
    </div>
    <div className="right-stack">
     <div className="panel"><div className="panel-head"><div><h3>Needs your attention</h3><p>A short list to keep you on track</p></div><span className="count">8 new</span></div>
      <div className="task"><div className="task-ico">✎</div><div><strong>Review assignment submissions</strong><small>Biology · Grade 10A · 12 submissions</small></div><span className="due">Today</span></div>
      <div className="task"><div className="task-ico" style={{background:'#eef2fa', color:'#617ca7'}}>✓</div><div><strong>Complete attendance</strong><small>Science · Grade 9B</small></div><span className="due">10 AM</span></div>
      <div className="task"><div className="task-ico" style={{background:'#f9ecea', color:'#b9685f'}}>✉</div><div><strong>Parent messages</strong><small>3 conversations need a reply</small></div><span className="due">3 new</span></div>
      <div className="task"><div className="task-ico" style={{background:'#edf4fa', color:'#6482a4'}}>▤</div><div><strong>Publish lesson materials</strong><small>Grade 10B · Tomorrow’s class</small></div><span className="due">Tomorrow</span></div>
     </div>
     <div className="panel"><div className="panel-head"><div><h3>Weekly teaching goals</h3><p>Your progress this week</p></div><span className="link">4 of 6</span></div>
      <div className="progress-wrap"><div className="progress-label"><span>Lesson plans completed</span><b>5 / 6</b></div><div className="progress"><i style={{width:'83%'}}></i></div></div>
      <div className="progress-wrap"><div className="progress-label"><span>Assignments reviewed</span><b>32 / 40</b></div><div className="progress"><i style={{width:'80%'}}></i></div></div>
      <div className="progress-wrap"><div className="progress-label"><span>Student feedback</span><b>18 / 20</b></div><div className="progress"><i style={{width:'90%'}}></i></div></div>
     </div>
    </div>
   </div>
   <div className="section"><div className="section-title"><div><h2>Your classes</h2><p>Quick access to the classrooms you teach</p></div><a className="link" href="#classes">View all classes ↗</a></div>
    <div className="grid class-grid">
     <article className="class-card"><div className="class-cover"><span className="class-code">BIOLOGY · 10A</span><strong>10A</strong></div><div className="class-body"><h4>Biology — Grade 10A</h4><p>Cell biology · 32 students</p><div className="class-meta"><span>Next: Thu, 8:30 AM</span><div className="student-stack"><span>A</span><span>M</span><span>J</span></div></div></div></article>
     <article className="class-card"><div className="class-cover blue"><span className="class-code">SCIENCE · 09B</span><strong>09B</strong></div><div className="class-body"><h4>General Science — Grade 9B</h4><p>Environmental science · 29 students</p><div className="class-meta"><span>Next: Today, 10 AM</span><div className="student-stack"><span>R</span><span>S</span><span>K</span></div></div></div></article>
     <article className="class-card"><div className="class-cover gold"><span className="class-code">BIOLOGY · 10B</span><strong>10B</strong></div><div className="class-body"><h4>Biology — Grade 10B</h4><p>Human physiology · 31 students</p><div className="class-meta"><span>Next: Today, 11:30 AM</span><div className="student-stack"><span>P</span><span>T</span><span>N</span></div></div></div></article>
    </div>
   </div>
   <div className="section"><div className="section-title"><div><h2>Recent classroom activity</h2><p>Latest updates from your teaching workspace</p></div><a className="link" href="#communication">Open activity ↗</a></div>
    <div className="activity">
     <div className="activity-item"><div className="bubble">↗</div><div><strong>12 new assignment submissions</strong><small>Biology · Grade 10A · 18 minutes ago</small></div><em>New</em></div>
     <div className="activity-item"><div className="bubble">✧</div><div><strong>AI lesson outline is ready</strong><small>Photosynthesis · Draft generated · 1 hour ago</small></div><em>Review</em></div>
     <div className="activity-item"><div className="bubble">✉</div><div><strong>New parent message</strong><small>Regarding Maya’s learning progress · 2 hours ago</small></div><em>Reply</em></div>
     <div className="activity-item"><div className="bubble">✓</div><div><strong>Class attendance completed</strong><small>Biology · Grade 10A · 8:52 AM</small></div><em>Done</em></div>
    </div>
   </div>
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
  <section className={view==='classes' ? 'view active' : 'view'} id="view-classes">
   <div className="view-head"><div><div className="eyebrow">YOUR CLASSROOMS</div><h1>My Classes</h1><p>Manage classrooms, course content and class activities.</p></div><div className="toolbar"><button className="btn">Import class</button><button className="btn primary">＋ Create class</button></div></div>
   <div className="grid class-grid">
    <article className="class-card"><div className="class-cover"><span className="class-code">BIOLOGY · 10A</span><strong>10A</strong></div><div className="class-body"><h4>Biology — Grade 10A</h4><p>Cell biology · Academic year 2026–27</p><div className="class-meta"><span>32 students · 4 lessons/week</span><a className="link">Open class →</a></div></div></article>
    <article className="class-card"><div className="class-cover blue"><span className="class-code">SCIENCE · 09B</span><strong>09B</strong></div><div className="class-body"><h4>General Science — Grade 9B</h4><p>Environmental science · Academic year 2026–27</p><div className="class-meta"><span>29 students · 3 lessons/week</span><a className="link">Open class →</a></div></div></article>
    <article className="class-card"><div className="class-cover gold"><span className="class-code">BIOLOGY · 10B</span><strong>10B</strong></div><div className="class-body"><h4>Biology — Grade 10B</h4><p>Human physiology · Academic year 2026–27</p><div className="class-meta"><span>31 students · 4 lessons/week</span><a className="link">Open class →</a></div></div></article>
    <article className="class-card"><div className="class-cover blue"><span className="class-code">SCIENCE · 08A</span><strong>08A</strong></div><div className="class-body"><h4>General Science — Grade 8A</h4><p>Foundations of science</p><div className="class-meta"><span>30 students · 3 lessons/week</span><a className="link">Open class →</a></div></div></article>
    <article className="class-card"><div className="class-cover"><span className="class-code">BIOLOGY · 09A</span><strong>09A</strong></div><div className="class-body"><h4>Biology — Grade 9A</h4><p>Living systems and diversity</p><div className="class-meta"><span>32 students · 3 lessons/week</span><a className="link">Open class →</a></div></div></article>
    <article className="class-card"><div className="class-cover gold"><span className="class-code">SCIENCE · 08B</span><strong>08B</strong></div><div className="class-body"><h4>General Science — Grade 8B</h4><p>Earth and physical science</p><div className="class-meta"><span>30 students · 3 lessons/week</span><a className="link">Open class →</a></div></div></article>
   </div>
  </section>

  <section className={view==='students' ? 'view active' : 'view'} id="view-students">
   <div className="view-head"><div><div className="eyebrow">LEARNER DIRECTORY</div><h1>Students</h1><p>Find learners, review individual profiles and support needs.</p></div><div className="toolbar"><button className="btn">↓ Export list</button><button className="btn primary">＋ Add student</button></div></div>
   <div className="toolbar" style={{marginBottom:'13px'}}><input className="search" placeholder="Search student name or ID…" /><select className="search" style={{minWidth:'140px'}}><option>All classes</option><option>Grade 10A</option><option>Grade 9B</option></select><select className="search" style={{minWidth:'140px'}}><option>All students</option><option>Needs support</option><option>On track</option></select></div>
   <div className="table-wrap"><table id="studentsTable"><thead><tr><th>Student</th><th>Class</th><th>Attendance</th><th>Average score</th><th>Learning status</th><th>Action</th></tr></thead><tbody>
    <tr><td><div className="person"><div className="mini-avatar">MP</div><div><strong>Maya Patel</strong><br /><span style={{color:'#98a39c'}}>STU-1024</span></div></div></td><td>Biology 10A</td><td>96%</td><td>92%</td><td><span className="status">Excellent</span></td><td><a className="link">View profile</a></td></tr>
    <tr><td><div className="person"><div className="mini-avatar">JL</div><div><strong>Jacob Lee</strong><br /><span style={{color:'#98a39c'}}>STU-1025</span></div></div></td><td>Biology 10A</td><td>91%</td><td>78%</td><td><span className="status">On track</span></td><td><a className="link">View profile</a></td></tr>
    <tr><td><div className="person"><div className="mini-avatar">AS</div><div><strong>Aisha Singh</strong><br /><span style={{color:'#98a39c'}}>STU-1031</span></div></div></td><td>Science 9B</td><td>84%</td><td>64%</td><td><span className="status pending">Needs support</span></td><td><a className="link">View profile</a></td></tr>
    <tr><td><div className="person"><div className="mini-avatar">OW</div><div><strong>Oliver White</strong><br /><span style={{color:'#98a39c'}}>STU-1034</span></div></div></td><td>Biology 10B</td><td>98%</td><td>88%</td><td><span className="status">Excellent</span></td><td><a className="link">View profile</a></td></tr>
    <tr><td><div className="person"><div className="mini-avatar">NR</div><div><strong>Noah Rao</strong><br /><span style={{color:'#98a39c'}}>STU-1040</span></div></div></td><td>Science 9B</td><td>72%</td><td>58%</td><td><span className="status late">Intervention</span></td><td><a className="link">View profile</a></td></tr>
   </tbody></table></div>
  </section>

  <section className={view==='timetable' ? 'view active' : 'view'} id="view-timetable">
   <div className="view-head"><div><div className="eyebrow">PLAN YOUR WEEK</div><h1>Timetable & Calendar</h1><p>View your teaching schedule, meetings and important academic dates.</p></div><div className="toolbar"><button className="btn">↗ Sync calendar</button><button className="btn primary">＋ Add event</button></div></div>
   <div className="panel"><div className="panel-head"><div><h3>Week of December 14–20, 2026</h3><p>Weekly teaching schedule · Local school time</p></div><div className="toolbar"><button className="btn">←</button><button className="btn">Today</button><button className="btn">→</button></div></div>
    <div className="calendar">
     <div className="day"><div className="day-head">MON · 14</div><div className="event">08:30 Biology 10A</div><div className="event blue">10:00 Science 9B</div><div className="event gold">13:30 Planning</div></div>
     <div className="day"><div className="day-head">TUE · 15</div><div className="event blue">09:00 Science 8A</div><div className="event">11:30 Biology 10B</div><div className="event gold">14:00 Staff meeting</div></div>
     <div className="day"><div className="day-head">WED · 16</div><div className="event">08:30 Biology 10A</div><div className="event blue">10:00 Science 9B</div><div className="event">11:30 Biology 10B</div></div>
     <div className="day" style={{borderColor:'#8bbba7', background:'#f8fcfa'}}><div className="day-head" style={{color:'#176b5b', fontWeight:'800'}}>THU · 17 · TODAY</div><div className="event">08:30 Biology 10A</div><div className="event blue">10:00 Science 9B</div><div className="event">11:30 Biology 10B</div><div className="event gold">15:00 Support</div></div>
     <div className="day"><div className="day-head">FRI · 18</div><div className="event blue">09:00 Science 8B</div><div className="event">11:00 Biology 9A</div></div>
     <div className="day"><div className="day-head">SAT · 19</div><div className="event gold">10:00 Lesson prep</div></div>
     <div className="day"><div className="day-head">SUN · 20</div></div>
    </div>
   </div>
  </section>

  <section className={view==='lessons' ? 'view active' : 'view'} id="view-lessons">
   <div className="view-head"><div><div className="eyebrow">TEACH WITH INTENTION</div><h1>Lesson Planning</h1><p>Create structured lessons, learning objectives and classroom activities.</p></div><div className="toolbar"><button className="btn">Lesson library</button><button className="btn primary">✧ Generate with AI</button></div></div>
   <div className="grid split"><div className="panel"><div className="panel-head"><div><h3>Upcoming lesson plans</h3><p>Plan, edit and prepare your next sessions</p></div><a className="link">View all</a></div>
    <div className="task"><div className="task-ico">▤</div><div><strong>Photosynthesis and energy conversion</strong><small>Biology 10A · Tomorrow · 45 minutes</small></div><span className="status">Ready</span></div>
    <div className="task"><div className="task-ico">▤</div><div><strong>Food chains and ecosystems</strong><small>Science 9B · Friday · 40 minutes</small></div><span className="status pending">Draft</span></div>
    <div className="task"><div className="task-ico">▤</div><div><strong>Human respiratory system</strong><small>Biology 10B · Monday · 45 minutes</small></div><span className="status">Ready</span></div>
   </div><div className="panel"><div className="panel-head"><div><h3>AI lesson planner</h3><p>Turn a topic into a teachable plan</p></div><span className="tag">AI powered</span></div><p style={{fontSize:'11px', color:'#718078'}}>Build a lesson with objectives, activities, materials and a quick understanding check.</p><label style={{fontSize:'10px', color:'#6d7e74'}}>Lesson topic</label><input className="search" style={{width:'100%', margin:'6px 0 10px'}} placeholder="e.g. Photosynthesis" /><label style={{fontSize:'10px', color:'#6d7e74'}}>Class</label><select className="search" style={{width:'100%', margin:'6px 0 13px'}}><option>Biology · Grade 10A</option><option>Science · Grade 9B</option></select><button className="btn primary" style={{width:'100%'}}>✧ Create lesson with AI</button></div></div>
   <div className="section panel"><div className="panel-head"><div><h3>Lesson plan structure</h3><p>Every lesson has a clear teaching flow</p></div></div><div className="grid class-grid"><div><span className="tag">01 · INTRODUCE</span><h4 style={{fontSize:'12px'}}>Learning objectives</h4><p style={{fontSize:'10px', color:'#829087'}}>What students should know or be able to do.</p></div><div><span className="tag blue">02 · TEACH</span><h4 style={{fontSize:'12px'}}>Content & activities</h4><p style={{fontSize:'10px', color:'#829087'}}>Explanations, examples, discussion and practice.</p></div><div><span className="tag gold">03 · CHECK</span><h4 style={{fontSize:'12px'}}>Assessment & reflection</h4><p style={{fontSize:'10px', color:'#829087'}}>Questions, exit tickets and next steps.</p></div></div></div>
  </section>

  <section className={view==='assignments' ? 'view active' : 'view'} id="view-assignments">
   <div className="view-head"><div><div className="eyebrow">CLASSWORK & FEEDBACK</div><h1>Assignments</h1><p>Create work, collect submissions and review student learning.</p></div><div className="toolbar"><button className="btn">Templates</button><button className="btn primary">＋ Create assignment</button></div></div>
   <div className="grid stats"><div className="stat"><div className="stat-top">Active assignments</div><h2>12</h2><small>Across all classes</small></div><div className="stat"><div className="stat-top">To review</div><h2>28</h2><small>8 submitted today</small></div><div className="stat"><div className="stat-top">Reviewed this week</div><h2>64</h2><small><span className="up">↑ 12%</span> from last week</small></div><div className="stat"><div className="stat-top">Average score</div><h2>82%</h2><small>Across recent submissions</small></div></div>
   <div className="panel"><div className="panel-head"><div><h3>Assignment submissions</h3><p>Review student work and provide feedback</p></div><button className="btn">Filter ⌄</button></div><div className="tabs"><button className="active">All</button><button>Needs review</button><button>Reviewed</button><button>Drafts</button></div>
    <div className="table-wrap" style={{boxShadow:'none'}}><table><thead><tr><th>Assignment</th><th>Class</th><th>Submitted</th><th>Due date</th><th>Progress</th><th>Action</th></tr></thead><tbody>
     <tr><td><strong>Cell structure worksheet</strong><br /><span style={{color:'#95a198'}}>Biology · Chapter 3</span></td><td>Grade 10A</td><td>28 / 32</td><td>Dec 17</td><td><span className="status pending">12 to review</span></td><td><a className="link">Review →</a></td></tr>
     <tr><td><strong>Ecosystem observation report</strong><br /><span style={{color:'#95a198'}}>Science · Project</span></td><td>Grade 9B</td><td>25 / 29</td><td>Dec 18</td><td><span className="status pending">8 to review</span></td><td><a className="link">Review →</a></td></tr>
     <tr><td><strong>Human body quiz</strong><br /><span style={{color:'#95a198'}}>Biology · Quiz</span></td><td>Grade 10B</td><td>31 / 31</td><td>Dec 15</td><td><span className="status">Reviewed</span></td><td><a className="link">View feedback</a></td></tr>
    </tbody></table></div>
   </div>
   <div className="section panel"><div className="panel-head"><div><h3>AI grading support</h3><p>Speed up feedback while keeping the teacher in control.</p></div><span className="tag">Teacher approval required</span></div><div className="grid class-grid"><div><b style={{fontSize:'11px'}}>Review rubric alignment</b><p style={{fontSize:'10px', color:'#829087'}}>Compare work against your rubric and learning objectives.</p></div><div><b style={{fontSize:'11px'}}>Draft personalised feedback</b><p style={{fontSize:'10px', color:'#829087'}}>Generate constructive comments for each learner.</p></div><div><b style={{fontSize:'11px'}}>Spot common misconceptions</b><p style={{fontSize:'10px', color:'#829087'}}>Identify class-wide gaps to address in your next lesson.</p></div></div></div>
  </section>

  <section className={view==='attendance' ? 'view active' : 'view'} id="view-attendance">
   <div className="view-head"><div><div className="eyebrow">DAILY CLASS RECORDS</div><h1>Attendance</h1><p>Record attendance, review patterns and follow up on absences.</p></div><div className="toolbar"><button className="btn">↓ Export report</button><button className="btn primary">Save attendance</button></div></div>
   <div className="grid stats"><div className="stat"><div className="stat-top">Present today</div><h2>174</h2><small>Of 184 students</small></div><div className="stat"><div className="stat-top">Absent</div><h2>07</h2><small>Across your classes</small></div><div className="stat"><div className="stat-top">Late arrivals</div><h2>03</h2><small>Needs follow-up</small></div><div className="stat"><div className="stat-top">Average attendance</div><h2>94.6%</h2><small>This week</small></div></div>
   <div className="panel"><div className="panel-head"><div><h3>Mark class attendance</h3><p>Thursday, December 17, 2026</p></div><select className="search"><option>Biology · Grade 10A</option><option>Science · Grade 9B</option><option>Biology · Grade 10B</option></select></div><div className="tabs"><button className="active">All students · 32</button><button>Absent · 2</button><button>Late · 1</button></div>
    <div className="table-wrap" style={{boxShadow:'none'}}><table><thead><tr><th>Student</th><th>Student ID</th><th>Attendance status</th><th>Note</th></tr></thead><tbody>
     <tr><td><div className="person"><div className="mini-avatar">MP</div><strong>Maya Patel</strong></div></td><td>STU-1024</td><td><select className="search" style={{minWidth:'110px', padding:'6px'}}><option>Present</option><option>Absent</option><option>Late</option><option>Excused</option></select></td><td>—</td></tr>
     <tr><td><div className="person"><div className="mini-avatar">JL</div><strong>Jacob Lee</strong></div></td><td>STU-1025</td><td><select className="search" style={{minWidth:'110px', padding:'6px'}}><option>Present</option><option>Absent</option><option>Late</option><option>Excused</option></select></td><td>—</td></tr>
     <tr><td><div className="person"><div className="mini-avatar">AS</div><strong>Aisha Singh</strong></div></td><td>STU-1031</td><td><select className="search" style={{minWidth:'110px', padding:'6px'}}><option>Present</option><option>Absent</option><option>Late</option><option>Excused</option></select></td><td>—</td></tr>
     <tr><td><div className="person"><div className="mini-avatar">OW</div><strong>Oliver White</strong></div></td><td>STU-1034</td><td><select className="search" style={{minWidth:'110px', padding:'6px'}}><option>Present</option><option>Absent</option><option>Late</option><option>Excused</option></select></td><td>—</td></tr>
    </tbody></table></div>
   </div>
  </section>

  <section className={view==='assessments' ? 'view active' : 'view'} id="view-assessments">
   <div className="view-head"><div><div className="eyebrow">MEASURE LEARNING</div><h1>Exams & Assessments</h1><p>Prepare tests, build question sets and review assessment outcomes.</p></div><div className="toolbar"><button className="btn">Question bank</button><button className="btn primary">＋ Create assessment</button></div></div>
   <div className="grid split"><div className="panel"><div className="panel-head"><div><h3>Upcoming assessments</h3><p>Scheduled tests and classroom evaluations</p></div><a className="link">View all</a></div>
    <div className="task"><div className="task-ico">✎</div><div><strong>Cell Biology — Chapter Test</strong><small>Grade 10A · Dec 19 · 30 marks</small></div><span className="status pending">Draft</span></div>
    <div className="task"><div className="task-ico">✎</div><div><strong>Ecosystems — Unit Quiz</strong><small>Grade 9B · Dec 21 · 20 marks</small></div><span className="status">Published</span></div>
    <div className="task"><div className="task-ico">✎</div><div><strong>Human Physiology — Review</strong><small>Grade 10B · Dec 23 · 40 marks</small></div><span className="status">Published</span></div>
   </div><div className="panel"><div className="panel-head"><div><h3>Assessment insights</h3><p>Latest class performance</p></div></div><div style={{display:'flex', justifyContent:'space-between', margin:'15px 0'}}><span style={{fontSize:'10px', color:'#78877e'}}>Biology 10A average</span><b style={{fontSize:'19px', color:'#246e5b'}}>82%</b></div><div className="progress"><i style={{width:'82%'}}></i></div><div className="progress-wrap"><div className="progress-label"><span>Above target</span><b>68%</b></div><div className="progress"><i style={{width:'68%'}}></i></div></div><div className="progress-wrap"><div className="progress-label"><span>Needs revision</span><b>18%</b></div><div className="progress"><i style={{width:'18%', background:'#e1b35f'}}></i></div></div></div></div>
  </section>

  <section className={view==='progress' ? 'view active' : 'view'} id="view-progress">
   <div className="view-head"><div><div className="eyebrow">SUPPORT EVERY LEARNER</div><h1>Student Progress</h1><p>Understand academic growth, participation and learning needs.</p></div><div className="toolbar"><button className="btn">↓ Export report</button><button className="btn primary">✧ Ask AI to analyse</button></div></div>
   <div className="grid stats"><div className="stat"><div className="stat-top">Class average</div><h2>82.4%</h2><small><span className="up">↑ 4.2%</span> this term</small></div><div className="stat"><div className="stat-top">On track</div><h2>146</h2><small>79% of your students</small></div><div className="stat"><div className="stat-top">Need support</div><h2>23</h2><small>Personalised follow-up</small></div><div className="stat"><div className="stat-top">Improving</div><h2>68%</h2><small>Compared to last assessment</small></div></div>
   <div className="grid split"><div className="panel"><div className="panel-head"><div><h3>Learning progress by class</h3><p>Average assessment performance</p></div></div>
    <div className="progress-wrap"><div className="progress-label"><span>Biology · Grade 10A</span><b>86%</b></div><div className="progress"><i style={{width:'86%'}}></i></div></div><div className="progress-wrap"><div className="progress-label"><span>Science · Grade 9B</span><b>74%</b></div><div className="progress"><i style={{width:'74%'}}></i></div></div><div className="progress-wrap"><div className="progress-label"><span>Biology · Grade 10B</span><b>89%</b></div><div className="progress"><i style={{width:'89%'}}></i></div></div><div className="progress-wrap"><div className="progress-label"><span>Science · Grade 8A</span><b>81%</b></div><div className="progress"><i style={{width:'81%'}}></i></div></div>
   </div><div className="panel"><div className="panel-head"><div><h3>Suggested teacher follow-ups</h3><p>Use insights as a starting point for your review</p></div><span className="tag">AI insights</span></div><div className="task"><div className="task-ico">◎</div><div><strong>Revisit ecosystems vocabulary</strong><small>Grade 9B · Several learners missed related questions.</small></div></div><div className="task"><div className="task-ico">♙</div><div><strong>Check in with Noah Rao</strong><small>Attendance and recent scores have declined.</small></div></div><div className="task"><div className="task-ico">✧</div><div><strong>Extend learning for high performers</strong><small>Biology 10B · Consider an enrichment activity.</small></div></div></div></div>
  </section>

  <section className={view==='communication' ? 'view active' : 'view'} id="view-communication">
   <div className="view-head"><div><div className="eyebrow">STAY CONNECTED</div><h1>Communication</h1><p>Coordinate with students, parents and school staff.</p></div><div className="toolbar"><button className="btn">Templates</button><button className="btn primary">＋ New message</button></div></div>
   <div className="grid split"><div className="panel"><div className="panel-head"><div><h3>Recent conversations</h3><p>Messages that may need your attention</p></div><a className="link">Open inbox ↗</a></div>
    <div className="task"><div className="mini-avatar">MP</div><div><strong>Priya Patel · Parent of Maya</strong><small>Could you share Maya’s latest progress?</small></div><span className="count">New</span></div>
    <div className="task"><div className="mini-avatar">JL</div><div><strong>Jacob Lee · Student</strong><small>I have a question about the assignment rubric.</small></div><span className="status pending">Reply</span></div>
    <div className="task"><div className="mini-avatar">SC</div><div><strong>Science Department</strong><small>Updated schedule for next week’s lab sessions.</small></div><span className="status">Read</span></div>
   </div><div className="panel"><div className="panel-head"><div><h3>Announcements</h3><p>Share updates with your classes</p></div></div><div className="task"><div className="task-ico">📣</div><div><strong>Lab safety reminder</strong><small>Sent to Grade 9B · Yesterday</small></div></div><div className="task"><div className="task-ico">📣</div><div><strong>Chapter 3 revision resources</strong><small>Sent to Grade 10A · Dec 14</small></div></div><button className="btn soft" style={{width:'100%', marginTop:'8px'}}>＋ Create announcement</button></div></div>
  </section>

  <section className={view==='resources' ? 'view active' : 'view'} id="view-resources">
   <div className="view-head"><div><div className="eyebrow">YOUR TEACHING LIBRARY</div><h1>Teaching Resources</h1><p>Organise worksheets, presentations, reading material and classroom assets.</p></div><div className="toolbar"><button className="btn">↑ Upload</button><button className="btn primary">✧ Create with AI</button></div></div>
   <div className="grid class-grid">
    <div className="panel"><div className="task-ico">▤</div><h3 style={{fontSize:'12px'}}>Lesson presentations</h3><p style={{fontSize:'10px', color:'#89968e'}}>Slides and visual explanations for your lessons.</p><a className="link">Browse 24 files →</a></div>
    <div className="panel"><div className="task-ico" style={{background:'#eef2fa', color:'#617ca7'}}>▧</div><h3 style={{fontSize:'12px'}}>Worksheets & handouts</h3><p style={{fontSize:'10px', color:'#89968e'}}>Printable activities and classroom practice.</p><a className="link">Browse 38 files →</a></div>
    <div className="panel"><div className="task-ico" style={{background:'#fff4df', color:'#a47b36'}}>▣</div><h3 style={{fontSize:'12px'}}>Reading & reference</h3><p style={{fontSize:'10px', color:'#89968e'}}>Articles, textbooks and trusted references.</p><a className="link">Browse 16 files →</a></div>
   </div>
  </section>

  <section className={view==='computer' ? 'view active' : 'view'} id="view-computer">
   <div className="view-head"><div><div className="eyebrow">HELMUI TOOLS</div><h1>Computer Workspace</h1><p>Use a dedicated computer environment for teaching tasks and file workflows.</p></div><span className="tag">Workspace preview</span></div>
   <div className="panel" style={{minHeight:'330px', display:'grid', placeItems:'center', textAlign:'center'}}><div><div style={{fontSize:'38px', color:'#8bb8a5'}}>▣</div><h2 style={{fontSize:'18px'}}>Your computer workspace</h2><p style={{maxWidth:'440px', color:'#849188', fontSize:'11px'}}>Open a secure computer session to work with documents, spreadsheets, presentations and teaching materials. Your AI assistant can help organise multi-step tasks.</p><button className="btn primary">Launch computer session ↗</button></div></div>
  </section>
  <section className={view==='browser' ? 'view active' : 'view'} id="view-browser">
   <div className="view-head"><div><div className="eyebrow">HELMUI TOOLS</div><h1>Browser Workspace</h1><p>Research trusted teaching material and manage web-based academic workflows.</p></div><span className="tag">Workspace preview</span></div>
   <div className="panel"><div style={{display:'flex', gap:'8px', marginBottom:'15px'}}><input className="search" style={{flex:'1'}} placeholder="Search or enter a website address…" /><button className="btn primary">Go</button></div><div style={{minHeight:'260px', background:'#f8faf8', border:'1px dashed #d8e3dc', borderRadius:'10px', display:'grid', placeItems:'center', textAlign:'center'}}><div><div style={{fontSize:'34px', color:'#8bb8a5'}}>◎</div><b style={{fontSize:'12px'}}>A focused space for teaching research</b><p style={{fontSize:'10px', color:'#89968e'}}>Open websites, compare resources and collect useful references.</p></div></div></div>
  </section>
 </div>
</main>
</div>
<button className="assistant-launch" onClick={toggleChat} aria-label={chatOpen ? 'Close AI assistant' : 'Open AI assistant'} aria-expanded={chatOpen}><span className="spark">{chatOpen ? '×' : '✦'}</span> {chatOpen ? 'Close assistant' : 'Ask your teaching assistant'}</button>
<aside className={chatOpen ? 'chat-panel open' : 'chat-panel'} id="chatPanel" aria-label="AI Teaching Assistant">
 <div className="chat-head"><div className="bot-avatar">✦</div><div className="chat-head-copy"><strong>AI Teaching Assistant</strong><small>Live chat · shared Helm assistant</small></div><button aria-label="Close assistant" onClick={closeChat}>×</button></div>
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
<div className="toast" id="toast"></div>


    </div>
  );
}

