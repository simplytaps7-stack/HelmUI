import { useState } from 'react';
import { useStore } from '../../store';
import { useAppRoute } from '../useRoute';
import { workspacePath } from '../routes';
import ChatScreen from '../../Chat';
import { ComputerScreen } from '../../Screens';
import { AgentStatus } from '../../AgentScreens';
import './student-design.css';

function ChatSlot() { return <div style={{height:'100%',minHeight:320}}><ChatScreen /></div>; }

export default function StudentDesign({ onGuide, onFeedback }: { onGuide?: () => void; onFeedback?: () => void } = {}) {
  const store = useStore() as any;
  const { navigate, route } = useAppRoute();
  const { logout, workspace } = store;
  const [chatOpen, setChatOpen] = useState(false);
  const [section, setSection] = useState('overview');
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const toggleChat = () => setChatOpen(v => !v);
  const openChat = () => setChatOpen(true);
  const closeChat = () => setChatOpen(false);
  const routeSection = route.name === 'workspace' && route.role === 'student' ? (route.section || 'overview') : 'overview';
  const showReal = routeSection === 'computer' || routeSection === 'browser' || routeSection === 'chat';
  const go = (id: string) => {
    if (id === 'assistant' || id === 'chat') { openChat(); return; }
    if (id === 'computer') { navigate(workspacePath('student', 'computer')); return; }
    if (id === 'browser') { navigate(workspacePath('student', 'browser')); return; }
    if (showReal) { navigate(workspacePath('student', 'overview')); setTimeout(() => { setSection(id); document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'}); }, 50); return; }
    setSection(id);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  if (showReal) {
    return <div className="student-design"><div className="app"><aside className="sidebar"><div className="brand"><div className="brand-mark">h</div><div><div className="brand-name">HelmUI</div><div className="brand-sub">Your personal AI workspace</div></div></div><div className="side-bottom" style={{marginTop:16}}><button className="btn" onClick={()=>navigate(workspacePath('student','overview'))}>← Back to overview</button><button className="btn" style={{marginTop:8}} onClick={()=>{ void logout(); navigate('/login', true); }}>Sign out</button></div></aside><main className="main"><div style={{padding:'28px 38px',height: routeSection==='chat' ? 'calc(100dvh - 40px)' : undefined, display:'flex', flexDirection:'column', minHeight:0}}><AgentStatus />{routeSection==='chat' ? <div className="panel" style={{padding:0, overflow:'hidden', flex:1, minHeight:420, display:'flex', flexDirection:'column'}}><ChatScreen embedded /></div> : <div className="panel" style={{padding:16}}><ComputerScreen /></div>}</div></main></div></div>;
  }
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
    <button type="button" role="menuitem" onClick={() => { void logout(); navigate('/login', true); }} style={{width:'100%',border:0,background:'transparent',padding:'10px 10px',borderRadius:8,textAlign:'left',font:'600 12px/1.3 DM Sans, sans-serif',color:'#8a4a43',cursor:'pointer'}}>Sign out</button>
  </div>}
 </div>
 <div className="nav-label">WORKSPACE</div><nav className="nav">
  <button className={section==="overview"?"active":""} data-target="overview" onClick={() => go("overview")}><span className="nav-ico">⌂</span>Overview</button><button className={section==="study"?"active":""} data-target="study" onClick={() => go("study")}><span className="nav-ico">◷</span>Study Planning</button><button className={section==="learning"?"active":""} data-target="learning" onClick={() => go("learning")}><span className="nav-ico">⌕</span>Learning & Research</button><button className={section==="assignments"?"active":""} data-target="assignments" onClick={() => go("assignments")}><span className="nav-ico">▤</span>Assignments & Projects<span className="nav-count">3</span></button><button className={section==="exams"?"active":""} data-target="exams" onClick={() => go("exams")}><span className="nav-ico">✎</span>Examination Prep</button><button className={section==="documents"?"active":""} data-target="documents" onClick={() => go("documents")}><span className="nav-ico">▧</span>Academic Documents</button><button className={section==="scholarships"?"active":""} data-target="scholarships" onClick={() => go("scholarships")}><span className="nav-ico">♧</span>Scholarships & Admissions</button><button className={section==="deadlines"?"active":""} data-target="deadlines" onClick={() => go("deadlines")}><span className="nav-ico">◷</span>Applications & Deadlines</button><button className={section==="communication"?"active":""} data-target="communication" onClick={() => go("communication")}><span className="nav-ico">✉</span>Communication</button><button className={section==="progress"?"active":""} data-target="progress" onClick={() => go("progress")}><span className="nav-ico">▥</span>Progress Tracking</button>
 </nav>
 <div className="side-bottom"><div className="nav-label">YOUR HELMUI</div><nav className="nav"><button className={section==="assistant"?"active":""} data-target="assistant" onClick={toggleChat}><span className="nav-ico">{chatOpen ? "×" : "✧"}</span>AI Assistant</button><button className={section==="computer"?"active":""} data-target="computer" onClick={() => go("computer")}><span className="nav-ico">▣</span>Computer</button><button className={section==="browser"?"active":""} data-target="browser" onClick={() => go("browser")}><span className="nav-ico">◎</span>Browser</button></nav><div className="upgrade"><strong>Make room to grow</strong><p>Connect your tools and let your assistant handle the busywork.</p><button>Explore connections ↗</button></div><div className="profile" onClick={() => { void logout(); navigate("/login", true); }} style={{cursor:'pointer'}}><div className="avatar">S</div><div><strong>Student account</strong><small>Personal workspace</small></div><span className="dots">•••</span></div></div>
</aside>
<main className="main" id="overview">
 <div className="mobile-top"><div className="mobile-brand"><div className="brand-mark">h</div>HelmUI <span style={{fontWeight:'500', color:'#7d8780', fontSize:'11px'}}>/ Education</span></div><button className="icon-btn">♧</button></div>
 <header className="topbar"><div className="crumb">OneSphere <span style={{padding:'0 7px', color:'#b4bbb5'}}>/</span><b>Education & Students</b></div><div className="top-actions"><button className="compute" onClick={()=>go("computer")}>▣ Computer <span className="live-dot"></span></button><button className="compute" onClick={()=>go("browser")}>◎ Browser</button><button className="icon-btn">♧</button><button className="icon-btn">⚙</button></div></header>
 <div className="page-head"><div><div className="eyebrow">YOUR LEARNING SPACE</div><h1>Make every study session count.</h1><p>Your learning, assignments and academic goals — thoughtfully organised in one place.</p></div><div className="head-actions"><button className="btn">＋ Add material</button><button className="btn primary" onClick={toggleChat}>{chatOpen ? '× Close assistant' : '✦ Ask your assistant'}</button></div></div>
 <section className="hero">
  <div className="hero-photo"><img src="/education/student/d4aef5f025ee.png" alt="Three university students collaborating in a bright library" /><div className="hero-copy"><div className="hero-kicker">A little more focus. A lot more possibility.</div><h2>Your next chapter<br />starts here.</h2><p>Plan your week, stay ahead of deadlines and turn big academic goals into small, achievable steps.</p><button className="hero-cta" onClick={()=>go("study")}>Explore your study space&nbsp; ↗</button></div></div>
  <div className="hero-side"><div className="mini-card"><div className="mini-top"><span className="mini-label">THIS WEEK'S LEARNING</span><div className="mini-icon">◷</div></div><div><h3>12.5 <small style={{fontSize:'12px', color:'#89928c', fontWeight:'600'}}>hrs</small></h3><p>Study time planned this week</p><div className="progress"><span style={{width:'68%'}}></span></div><p style={{marginTop:'7px'}}>68% of your weekly goal</p></div></div><div className="mini-card"><div className="mini-top"><span className="mini-label">YOUR STUDY WEEK</span><div className="mini-icon">▦</div></div><div><div style={{fontSize:'12px', fontWeight:'800', marginTop:'8px'}}>A good week to make progress.</div><div className="week"><div className="day">M<b>16</b></div><div className="day">T<b>17</b></div><div className="day today">W<b>18</b></div><div className="day">T<b>19</b></div><div className="day">F<b>20</b></div><div className="day">S<b>21</b></div><div className="day">S<b>22</b></div></div></div></div></div>
 </section>
 <div className="section-head"><div><h2>Your academic toolkit</h2><p>Everything you need to move your learning forward.</p></div><button className="text-link" data-target="all" onClick={() => go("all")}>View all sections ↗</button></div>
 <section className="feature-grid" id="all">
  <article className="feature" id="study"><div className="feature-img"><img src="https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=700&q=85" alt="Study planner and notes" /><span className="tag">PLAN YOUR WEEK</span></div><div className="feature-body"><div className="feature-title"><span>◷</span><h3>Study Planning</h3></div><p>Build a realistic study routine around your subjects, goals and available time.</p><div className="feature-foot"><span>Schedules · Study goals</span><b>Open →</b></div></div></article>
  <article className="feature" id="learning"><div className="feature-img"><img src="https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=700&q=85" alt="Library research shelves" /><span className="tag">DISCOVER MORE</span></div><div className="feature-body"><div className="feature-title"><span>⌕</span><h3>Learning & Research</h3></div><p>Explore topics, gather credible sources and organise your research findings.</p><div className="feature-foot"><span>Sources · Notes</span><b>Open →</b></div></div></article>
  <article className="feature" id="assignments"><div className="feature-img"><img src="https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=700&q=85" alt="Student working on laptop" /><span className="tag">STAY ON TRACK</span></div><div className="feature-body"><div className="feature-title"><span>▤</span><h3>Assignments & Projects</h3></div><p>Break coursework into manageable tasks and keep every submission moving.</p><div className="feature-foot"><span>Tasks · Projects</span><b>Open →</b></div></div></article>
  <article className="feature" id="exams"><div className="feature-img"><img src="https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=700&q=85" alt="Books and study notes" /><span className="tag">PREPARE WITH CONFIDENCE</span></div><div className="feature-body"><div className="feature-title"><span>✎</span><h3>Examination Preparation</h3></div><p>Turn your syllabus into a revision plan, practice questions and topic reviews.</p><div className="feature-foot"><span>Revision · Practice</span><b>Open →</b></div></div></article>
  <article className="feature" id="documents"><div className="feature-img"><img src="https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=700&q=85" alt="Academic notes and documents" /><span className="tag">KEEP IT TOGETHER</span></div><div className="feature-body"><div className="feature-title"><span>▧</span><h3>Academic Documents</h3></div><p>Keep lecture notes, certificates, transcripts and study files organised.</p><div className="feature-foot"><span>Files · Notes</span><b>Open →</b></div></div></article>
  <article className="feature" id="scholarships"><div className="feature-img"><img src="https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=700&q=85" alt="University campus students" /><span className="tag">FIND YOUR NEXT STEP</span></div><div className="feature-body"><div className="feature-title"><span>♧</span><h3>Scholarships & Admissions</h3></div><p>Explore opportunities, understand eligibility and prepare application materials.</p><div className="feature-foot"><span>Scholarships · Universities</span><b>Open →</b></div></div></article>
  <article className="feature" id="deadlines"><div className="feature-img"><img src="https://images.unsplash.com/photo-1506784983877-45594efa4cbe?auto=format&fit=crop&w=700&q=85" alt="Calendar and planning desk" /><span className="tag">NEVER MISS A DATE</span></div><div className="feature-body"><div className="feature-title"><span>◷</span><h3>Applications & Deadlines</h3></div><p>Bring important dates, requirements and follow-ups into one clear timeline.</p><div className="feature-foot"><span>Calendar · Reminders</span><b>Open →</b></div></div></article>
  <article className="feature" id="communication"><div className="feature-img"><img src="https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=700&q=85" alt="Students communicating in a group" /><span className="tag">STAY CONNECTED</span></div><div className="feature-body"><div className="feature-title"><span>✉</span><h3>Communication & Meetings</h3></div><p>Keep academic conversations, meeting notes and follow-up actions together.</p><div className="feature-foot"><span>Email · Meetings</span><b>Open →</b></div></div></article>
 </section>
 <div className="section-head" id="progress"><div><h2>Your learning, at a glance</h2><p>A calm overview of what's moving and what needs attention.</p></div><button className="text-link" data-target="progress" onClick={() => go("progress")}>View progress ↗</button></div>
 <section className="content-grid">
  <div className="panel"><div className="panel-head"><div><h3 id="deadlines-panel">Upcoming assignments</h3><p>Keep an eye on the next few milestones.</p></div><button className="view-all" data-target="assignments" onClick={() => go("assignments")}>All assignments ↗</button></div>
   <div className="assignment"><div className="subject-mark sm-teal">∑</div><div className="assignment-copy"><strong>Mathematics — Problem set 04</strong><small>Calculus · 6 questions remaining</small></div><span className="due soon">Due tomorrow</span></div>
   <div className="assignment"><div className="subject-mark sm-gold">▤</div><div className="assignment-copy"><strong>Research essay — First draft</strong><small>Social Sciences · Outline completed</small></div><span className="due">In 3 days</span></div>
   <div className="assignment"><div className="subject-mark sm-rose">⚗</div><div className="assignment-copy"><strong>Chemistry lab report</strong><small>Science · Add results and references</small></div><span className="due">In 5 days</span></div>
  </div>
  <div className="panel"><div className="panel-head"><div><h3>Today's study plan</h3><p>A focused start, one session at a time.</p></div><button className="view-all" data-target="study" onClick={() => go("study")}>Open planner ↗</button></div>
   <div className="study-card"><div className="study-top"><strong>Mathematics · Integration</strong><span>UP NEXT</span></div><p>Review lecture notes and complete practice problems.</p><div className="study-meta"><span>10:00 – 11:00 AM</span><b>60 min</b></div><div className="progress"><span style={{width:'0%'}}></span></div></div>
   <div className="scholarship"><div className="scholarship-art">✦</div><div><strong>Keep an eye on new opportunities</strong><p>Collect scholarship requirements and application dates in one place.</p><button className={section==="scholarships"?"active":""} data-target="scholarships" onClick={() => go("scholarships")}>Explore scholarships →</button></div></div>
  </div>
 </section>
 <section className="lower-grid">
  <div className="dark-panel"><div className="eyebrow">A LITTLE HELP GOES A LONG WAY</div><h3>Big goals.<br />Smaller next steps.</h3><p>Let your AI assistant organise your study plan, find sources and help you stay ahead.</p><button>Meet your study assistant ↗</button></div>
  <div className="stat-panel"><h3>Learning progress</h3><div className="stat-line"><span>Course modules</span><b>7 of 10</b></div><div className="thin-progress"><span style={{width:'70%'}}></span></div><div className="stat-line"><span>Weekly study goal</span><b>68%</b></div><div className="thin-progress"><span style={{width:'68%'}}></span></div><div className="stat-line"><span>Assignments completed</span><b>8 of 12</b></div><div className="thin-progress"><span style={{width:'66%'}}></span></div><p style={{fontSize:'9px', color:'#929a94', margin:'13px 0 0'}}>Illustrative sample progress · Connect your learning data to personalise this view.</p></div>
  <div className="stat-panel"><div className="panel-head" style={{marginBottom:'8px'}}><h3>Recently added</h3><button className="view-all" data-target="documents" onClick={() => go("documents")}>Library ↗</button></div><div className="document-row"><div className="file-ico">PDF</div><div><strong>Lecture notes — Week 06</strong><small>Mathematics · PDF</small></div><em>Ready</em></div><div className="document-row"><div className="file-ico" style={{background:'#e9f0f8', color:'#56769b'}}>DOC</div><div><strong>Research outline</strong><small>Social Sciences · DOCX</small></div><em>Ready</em></div><div className="document-row"><div className="file-ico" style={{background:'#f5f0df', color:'#a18343'}}>PDF</div><div><strong>Course syllabus</strong><small>Chemistry · PDF</small></div><em>Ready</em></div></div>
 </section>
 <div style={{padding:'26px 2px 0', color:'#9aa19c', fontSize:'9px', display:'flex', justifyContent:'space-between'}}><span>HelmUI · Education & Students</span><span>Designed for focused learning</span></div>
</main>
<nav className="bottom-nav"><button className={section==="overview"?"active":""} data-target="overview" onClick={() => go("overview")}><span>⌂</span>Home</button><button className={section==="study"?"active":""} data-target="study" onClick={() => go("study")}><span>◷</span>Study</button><button className={section==="assignments"?"active":""} data-target="assignments" onClick={() => go("assignments")}><span>▤</span>Tasks</button><button className={section==="documents"?"active":""} data-target="documents" onClick={() => go("documents")}><span>▧</span>Library</button><button className={section==="assistant"?"active":""} data-target="assistant" onClick={toggleChat}><span>{chatOpen ? '×' : '✦'}</span>Assistant</button></nav>
<button className="assistant-launch" onClick={toggleChat} aria-label={chatOpen ? 'Close AI assistant' : 'Open AI assistant'} aria-expanded={chatOpen}><span className="spark">{chatOpen ? '×' : '✦'}</span> {chatOpen ? 'Close assistant' : 'Ask your student assistant'}</button>
<aside className={chatOpen ? 'chat-panel open' : 'chat-panel'} id="chatPanel" aria-label="AI Student Assistant">
 <div className="chat-head"><div className="bot-avatar">✦</div><div className="chat-head-copy"><strong>AI Student Assistant</strong><small>Live chat · shared Helm assistant</small></div><button aria-label="Close assistant" onClick={closeChat}>×</button></div>
 <div className="chat-context">YOUR WORKSPACE <b>· Education & Students</b></div>
 <div style={{flex:1,minHeight:0,overflow:'hidden',display:'flex',flexDirection:'column'}} className="edu-chat-slot">
   <div style={{padding:'10px 12px',borderBottom:'1px solid #e7ece8',display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,background:'#fff'}}>
     <span style={{fontSize:10,color:'#738078'}}>Use real chat for messages and tool actions.</span>
     <button type="button" className="link" style={{fontSize:10,border:0,background:'transparent',cursor:'pointer'}} onClick={()=>{ closeChat(); navigate(workspacePath('student','chat')); }}>Open full chat ↗</button>
   </div>
   <div style={{flex:1,minHeight:0,overflow:'hidden',display:'flex',flexDirection:'column'}}><ChatScreen embedded /></div>
 </div>
</aside>
<div className="toast" id="toast"></div>
</div>


    </div>
  );
}

