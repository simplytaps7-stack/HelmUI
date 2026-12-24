// @ts-nocheck
import { useEffect, useMemo, useState } from "react";
import { useStore } from "../store";
import StudentDesign from './student/StudentDesign';
import { useAppRoute } from "./useRoute";
import { safeNext, workspacePath, type WorkspaceRole } from "./routes";
import { api } from "../api";
import { ActivityScreen, CalendarScreen, ComputerScreen, FilesScreen, MailScreen } from "../Screens";
import { AgentStatus, AppsScreen, GoalsScreen, IdeasScreen, MemoryScreen, TasksScreen } from "../AgentScreens";
import PlaybooksScreen from "../PlaybooksScreen";
import ChatScreen from "../Chat";
import { Details } from "../Details";
import { FeedbackDialog, GuideTour } from "./Feedback";
import { Bell, Book, BookOpen, Brain, CalendarDays, CheckSquare, ClipboardCheck, Clock3, FileText, FolderOpen, Globe, GraduationCap, Laptop, LayoutDashboard, LibraryBig, Lightbulb, ListTodo, MessageSquare, NotebookPen, Orbit, Presentation, Search, ShieldCheck, Trophy, Users, Workflow } from "lucide-react";
import TeacherDashboard from './teacher/TeacherDesign';

type Icon = typeof LayoutDashboard;
type NavItem = { id: string; label: string; icon: Icon; real?: string; placeholder?: { title: string; body: string; items: string[] } };

const teacherNav: NavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, real: "overview" },
  { id: "classes", label: "My Classes", icon: Presentation },
  { id: "students", label: "Students", icon: Users },
  { id: "timetable", label: "Timetable & Calendar", icon: CalendarDays },
  { id: "lessons", label: "Lesson Planning", icon: NotebookPen },
  { id: "assignments", label: "Assignments", icon: FileText },
  { id: "attendance", label: "Attendance", icon: CheckSquare },
  { id: "assessments", label: "Exams & Assessments", icon: GraduationCap },
  { id: "progress", label: "Student Progress", icon: Trophy },
  { id: "communication", label: "Communication", icon: MessageSquare },
  { id: "resources", label: "Teaching Resources", icon: LibraryBig },
  { id: "chat", label: "AI Teaching Assistant", icon: Brain, real: "chat" },
  { id: "computer", label: "Computer", icon: Laptop, real: "computer" },
  { id: "browser", label: "Browser", icon: Globe, real: "browser" },
  { id: "workflow", label: "Workflows", icon: Workflow, real: "workflow" },
  { id: "activity", label: "Activity", icon: Clock3, real: "activity" },
  { id: "apps", label: "Apps / Connectors", icon: ShieldCheck, real: "apps" },
  { id: "memory", label: "Memory / Identity", icon: Orbit, real: "memory" },
];

const studentNav: NavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, real: "overview" },
  { id: "study", label: "Study Planning", icon: Clock3, placeholder: { title: "Study Planning", body: "Plan your study blocks and weekly focus. This section follows the student workspace design; real planning can use Tasks/Goals when needed.", items: ["Weekly study plan", "Focus blocks", "Revision schedule"] } },
  { id: "learning", label: "Learning & Research", icon: Search, placeholder: { title: "Learning & Research", body: "Research workspace UI is available; dedicated source/citation storage is not added in this slice.", items: ["Research questions", "Source collection", "Use chat + files for real research workflows"] } },
  { id: "assignments", label: "Assignments & Projects", icon: ListTodo, placeholder: { title: "Assignments & Projects", body: "Assignment tracking is shown as a design placeholder until a student assignment backend exists.", items: ["Upcoming assignments", "Submission status", "Feedback and marks"] } },
  { id: "exams", label: "Examination Prep", icon: BookOpen, placeholder: { title: "Examination Preparation", body: "Exam prep plans are shown as a design placeholder. Use Goals/Tasks/Calendar for real planning.", items: ["Revision schedule", "Practice tracking", "Weak-area focus"] } },
  { id: "documents", label: "Academic Documents", icon: FolderOpen, real: "files" },
  { id: "scholarships", label: "Scholarships & Admissions", icon: GraduationCap, placeholder: { title: "Scholarships & Admissions", body: "Scholarship/admission tracking is not connected to an education backend.", items: ["Opportunity tracking", "Eligibility checklist", "Application documents"] } },
  { id: "applications", label: "Applications & Deadlines", icon: CalendarDays, placeholder: { title: "Applications & Deadlines", body: "Deadline tracking is a placeholder until a dedicated backend exists.", items: ["Upcoming deadlines", "Application status", "Reminders"] } },
  { id: "communication", label: "Communication", icon: MessageSquare, placeholder: { title: "Communication & Meetings", body: "Student messaging is a placeholder until a real messaging source is connected.", items: ["Teacher messages", "School announcements", "Meetings"] } },
  { id: "progress", label: "Progress Tracking", icon: Trophy, placeholder: { title: "Progress Tracking", body: "Academic progress analytics are a placeholder. Real task/goal progress remains available in Tasks and Goals.", items: ["Course progress", "Milestones", "Weekly review"] } },
  { id: "chat", label: "AI Assistant", icon: Brain, real: "chat" },
  { id: "computer", label: "Computer", icon: Laptop, real: "computer" },
  { id: "browser", label: "Browser", icon: Globe, real: "browser" },
];

function GoogleIcon() {
  return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.8-6.8C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6A14.4 14.4 0 0 1 9.8 24c0-1.6.2-3.1.7-4.6l-8-6.2A23.9 23.9 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>;
}

function Brand({ light=false }: { light?: boolean }) {
  return <div className="edu-brand"><div className="edu-brandmark" style={light?{background:"#d7eee4",color:"#155b4d"}:undefined}>h</div><div className="edu-brandname" style={light?{color:"#fff"}:undefined}>Helm<span style={light?{color:"#9fdac8"}:undefined}>UI</span><small style={light?{color:"#a7c5b9"}:undefined}>EDUCATION WORKSPACE</small></div></div>;
}

function Landing({ onSignIn, onTeacher, onStudent }: { onSignIn: ()=>void; onTeacher: ()=>void; onStudent: ()=>void }) {
  return <div className="edu-landing">
    <div className="edu-wrap">
      <header className="edu-topbar">
        <Brand />
        <nav className="edu-navlinks"><a href="#features">Features</a><a href="#workflow">How it works</a><a href="#about">About</a></nav>
        <button className="edu-cta" onClick={onSignIn}>Sign in <span>→</span></button>
      </header>
      <section className="edu-hero">
        <div>
          <div className="edu-pill"><span className="edu-dot" /> AI-powered education workspace</div>
          <h1>Empower every classroom with <em>intelligent teaching.</em></h1>
          <p>Plan lessons, support students, manage assignments and stay on top of your teaching day — with one calm workspace that brings everything together.</p>
          <div className="edu-hero-actions">
            <button className="edu-cta" onClick={onSignIn}>Sign in to workspace <span>→</span></button>
            <button className="edu-cta secondary" onClick={onTeacher}>I am a teacher</button>
            <button className="edu-cta secondary" onClick={onStudent}>I am a student</button>
          </div>
          <div className="edu-hero-note">Built for teachers, students, and the work that helps learning happen.</div>
        </div>
        <div className="edu-visual">
          <div className="edu-visual-card"><img src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=80" alt="Students and educator collaborating" /></div>
          <div className="edu-float one"><div className="mini-label">Your teaching day</div><strong>One clear plan.</strong><small>Classes · Tasks · Progress</small></div>
          <div className="edu-float two"><div className="edu-float-icon">✓</div><div><b style={{fontSize:11}}>Stay organised</b><br/><small>Keep every detail in view</small></div></div>
        </div>
      </section>
      <section className="edu-section" id="features">
        <div className="edu-section-head"><div className="edu-eyebrow">Made for educators</div><h2>Your classroom work, all in one place.</h2><p>Bring the everyday parts of teaching together, with AI assistance where it makes a real difference.</p></div>
        <div className="edu-features">
          {[["Lesson & Study Planning","Prepare lesson plans, organise topics, set teaching goals and structure your week."],["Student Progress","Follow student performance, identify learning gaps and understand progress over time."],["Assignments & Assessments","Create assignments, organise submissions, support marking and prepare feedback."],["Teaching Resources","Collect class materials, research sources, notes and reusable learning resources."],["Communication","Keep school messages, parent communication, meetings and follow-ups organised."],["Tasks & Reminders","Track academic deadlines, upcoming activities and the work that needs your attention."]].map(([t,d]) => <article key={t} className="edu-feature"><div className="edu-feature-icon">✦</div><h3>{t}</h3><p>{d}</p></article>)}
        </div>
      </section>
      <section className="edu-workflow" id="workflow">
        <div><div className="edu-eyebrow" style={{color:"#b8d8ca"}}>A calmer teaching routine</div><h2>From preparation to progress, stay in control.</h2><p>HelmUI helps connect the steps around teaching, so you can spend less energy switching between tools and more time supporting your students.</p></div>
        <div className="edu-steps">{[["Plan your classes","Build lessons, topics and weekly schedules."],["Organise learning","Keep materials, assignments and resources together."],["Support students","Review progress and identify where help is needed."],["Stay up to date","Manage reminders, communication and reports."]].map(([b,s],i)=><div key={b} className="edu-step"><span className="edu-step-num">0{i+1}</span><div><b>{b}</b><span>{s}</span></div></div>)}</div>
      </section>
      <section className="edu-bottom-cta" id="get-started"><div className="edu-eyebrow">Your educator workspace</div><h2 style={{font:"700 clamp(30px,4vw,48px)/1.12 'Plus Jakarta Sans',sans-serif",letterSpacing:"-2px",margin:"0 0 14px"}}>Make every teaching day<br/>feel more manageable.</h2><p>Sign in to your workspace and bring your planning, classroom tasks and student progress into one place.</p><button className="edu-cta" onClick={onSignIn}>Sign in <span>→</span></button></section>
      <footer className="edu-footer" id="about"><Brand /><span>© 2026 HelmUI Education. Built to support educators.</span><div className="edu-footlinks"><a href="#features">Features</a><a href="#workflow">How it works</a><a href="mailto:support@helmui.education">Contact</a></div></footer>
    </div>
  </div>;
}

function LoginPage({ routeRole, selectRoleMode=false, onPickRole, onConfirmRole, onBack }: { routeRole?: WorkspaceRole; selectRoleMode?: boolean; onPickRole:(r:WorkspaceRole)=>void; onConfirmRole?:(r:WorkspaceRole)=>void; onBack:()=>void }) {
  const { toast } = useStore() as any;
  const params = new URLSearchParams(window.location.search);
  const requestedNext = safeNext(params.get('next')) || '/';
  const [role, setRoleLocal] = useState<WorkspaceRole>(routeRole || 'teacher');
  useEffect(() => { if (routeRole) setRoleLocal(routeRole); }, [routeRole]);
  const roleLabel = role === 'teacher' ? 'Teacher' : 'Student';
  const next = routeRole
    ? (routeRole === 'teacher'
      ? (requestedNext.startsWith('/teacher') ? requestedNext : '/teacher/overview')
      : (requestedNext.startsWith('/student') ? requestedNext : '/student/overview'))
    : requestedNext;
  const startGoogle = () => { window.location.href = `/v1/auth/google/start?next=${encodeURIComponent(routeRole ? next : (next === '/' ? (role === 'teacher' ? '/teacher/overview' : '/student/overview') : next))}`; };
  const pick = (r: WorkspaceRole) => { setRoleLocal(r); onPickRole(r); };
  const chooseDedicated = !routeRole && !selectRoleMode;
  return <div className={`edu-auth-shell ${role === 'student' ? 'student' : ''}`}>
    <section className={`edu-auth-visual ${role === 'student' ? 'student' : ''}`}>
      {role === 'student' && <img className="edu-auth-fullimg" src="/education/student-login-hero.png" alt="" />}
      {role === 'student' && <div className="edu-auth-overlay" />}
      <div style={{position:'relative',zIndex:2,display:'flex',flexDirection:'column',justifyContent:'space-between',minHeight:'100%'}}>
        <Brand light={role==='student'} />
        <div className="edu-auth-copy">
          <div className="edu-pill" style={role==='student'?{background:'#ffffff1f',borderColor:'#ffffff55',color:'#f3fbf7'}:undefined}><span className="edu-dot" /> {role === 'teacher' ? 'Your teaching workspace' : 'Your campus, connected'}</div>
          <h1 style={role==='student'?{color:'#fff'}:undefined}>{role === 'teacher' ? <>Make every lesson<br/>a <em>little more meaningful.</em></> : <>Learn with clarity.<br/><em style={{color:'#d7efe6'}}>Grow with confidence.</em></>}</h1>
          <p style={role==='student'?{color:'#edf5f1'}:undefined}>{role === 'teacher' ? 'One thoughtful space for your classes, students, lesson plans and the everyday work that makes great teaching happen.' : 'One calm space for your studies, assignments, research and everything you’re working towards.'}</p>
        </div>
        <div className="edu-auth-foot" style={role==='student'?{color:'#e8f2ec'}:undefined}><span>Secure access powered by your existing Helm sign-in.</span><strong style={role==='student'?{color:'#fff'}:undefined}>{role === 'teacher' ? 'Teach · Inspire · Grow' : 'Plan · Learn · Progress'}</strong></div>
      </div>
      {role === 'teacher' && <div className="edu-auth-art"><img src="https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=900&q=80" alt="" /></div>}
    </section>
    <main className="edu-auth-side"><div className="edu-auth-wrap">
      <div style={{marginBottom:18}}><button className="edu-muted-link" onClick={onBack}>← Back to home</button></div>
      {selectRoleMode && <div className="edu-role-tabs" aria-label="Choose role">
        <button className={`edu-role-tab ${role==='teacher'?'active':''}`} onClick={()=>pick('teacher')}>Teacher</button>
        <button className={`edu-role-tab ${role==='student'?'active':''}`} onClick={()=>pick('student')}>Student</button>
      </div>}
      <div className="edu-welcome">
        <div className="label">{selectRoleMode ? 'Choose your workspace' : chooseDedicated ? 'Sign in' : role === 'teacher' ? 'Welcome back, educator' : 'WELCOME BACK'}</div>
        <h2>{selectRoleMode ? `Continue as ${roleLabel.toLowerCase()}` : chooseDedicated ? <>Choose your<br/>workspace.</> : role === 'teacher' ? <>Sign in to your<br/>teaching space.</> : <>Sign in to your<br/>student workspace.</>}</h2>
        <p>{selectRoleMode ? 'Select the correct workspace for this account. This choice is saved for the account and cannot be switched freely in-app.' : chooseDedicated ? 'Select Teacher or Student to continue to the correct sign-in page.' : role === 'teacher' ? 'Pick up where you left off and get ready for a great day of teaching.' : 'Pick up where you left off. Your study plans, notes and next steps are right where you need them.'}</p>
        {!chooseDedicated && <div className="edu-role-badge">{role === 'teacher' ? 'Teacher access · Staff workspace' : 'Student access · Learning workspace'}</div>}
      </div>
      {toast && <div className="edu-alert" role="alert">{toast}</div>}
      {chooseDedicated && <div style={{display:'grid',gap:12,marginTop:8}}>
        <button className="edu-submit" type="button" onClick={()=>onPickRole('teacher')}>Teacher sign in <span style={{marginLeft:8}}>→</span></button>
        <button className="edu-submit" type="button" style={{background:'#1f4e45'}} onClick={()=>onPickRole('student')}>Student sign in <span style={{marginLeft:8}}>→</span></button>
        <div className="edu-note">Teacher and student workspaces are separate. Choose the correct role.</div>
      </div>}
      {!selectRoleMode && !chooseDedicated && <><div className="edu-field"><label htmlFor="email">{role==='teacher' ? 'Work email' : 'Email address'}</label><input id="email" type="email" placeholder={role==='teacher' ? 'you@school.edu' : 'you@university.edu'} autoComplete="username" /></div>
      <div className="edu-field"><label htmlFor="password">Password</label><div className="edu-input-wrap"><input id="password" type="password" placeholder="Use Google sign-in below" autoComplete="current-password" disabled /><span className="edu-toggle-pass">Google OAuth</span></div></div>
      <div className="edu-form-row"><label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" defaultChecked /> {role==='teacher' ? 'Remember me' : 'Keep me signed in'}</label><span style={{color:'#8a958e'}}>{role==='teacher' ? 'Secure staff access' : 'Secure student access'}</span></div></>}
      {selectRoleMode && <button className="edu-submit" onClick={()=>onConfirmRole?.(role)}>Confirm {roleLabel} workspace <span style={{marginLeft:8}}>→</span></button>}
      {!selectRoleMode && !chooseDedicated && <button className="edu-submit" onClick={startGoogle}>{role==='teacher' ? 'Sign in to teacher workspace' : 'Sign in to workspace'} <span style={{marginLeft:8}}>→</span></button>}
      {!selectRoleMode && !chooseDedicated && <div className="edu-divider">{role==='teacher' ? 'OR CONTINUE WITH' : 'OR CONTINUE WITH EMAIL'}</div>}
      {!selectRoleMode && !chooseDedicated && <button className="edu-google" onClick={startGoogle}><GoogleIcon />{role==='teacher' ? 'Continue with Google Workspace' : 'Continue with Google'}</button>}
      {!selectRoleMode && !chooseDedicated && <div className="edu-note" style={{marginTop:10}}>Local dev: <button className="edu-muted-link" type="button" onClick={async()=>{try{const r=await fetch('/v1/auth/dev-session',{method:'POST',headers:{'content-type':'application/json'},credentials:'include',body:JSON.stringify(routeRole?{role:routeRole}:{})}); const d=await r.json().catch(()=>null); if(!r.ok){ toast?.(d?.error?.message || 'Could not start dev session.'); return; } window.location.href=(next && next.startsWith('/')?next:(routeRole?workspacePath(routeRole,'overview'):'/'));}catch(e:any){ toast?.(e?.message||'Could not start dev session.'); }}}>use dev session</button></div>}
      {!chooseDedicated && <div className="edu-note">{selectRoleMode ? 'Role is stored on your account for secure workspace access. Contact support if it was selected incorrectly.' : `This workspace uses your existing Google sign-in and Helm session security. Email/password sign-in is not enabled in this build. ${role==='teacher' ? 'Need help? Contact your school administrator.' : 'Need help? Contact support.'}`}</div>}
      <div className="edu-note" style={{marginTop:24}}>© 2026 HelmUI Education.</div>
    </div></main>
  </div>;
}

function Placeholder({ title, body, items }: { title:string; body:string; items:string[] }) {
  return <div className="edu-placeholder"><div className="edu-badge">Design preview · no fake persistence</div><h3>{title}</h3><p>{body}</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12,marginTop:18}}>{items.map(it => <div key={it} className="edu-panel" style={{padding:14}}><div style={{fontSize:12,fontWeight:700,color:'#29453b',marginBottom:4}}>{it}</div><div style={{fontSize:11,color:'#7a8781',lineHeight:1.7}}>Placeholder area. Real data/actions are not stored by a dedicated backend here.</div></div>)}</div></div>;
}

function OverviewTeacher({ onOpen }: { onOpen:(s:string)=>void }) {
  const { workspace, agent } = useStore() as any;
  const pending = workspace.actions?.filter((a:any)=>a.status==='awaiting_review').length || 0;
  const tasks = agent.tasks?.length || 0;
  return <div>
    <div className="edu-welcome"><div><div className="edu-eyebrow">WEDNESDAY · YOUR TEACHING DAY</div><h1>Good morning, Teacher</h1><p>Your classes are ready. Here’s what needs your attention today.</p></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="edu-pillbtn" onClick={()=>onOpen('activity')}>View activity</button><button className="edu-pillbtn primary" onClick={()=>onOpen('chat')}>✦ Ask AI Assistant</button></div></div>
    <div className="edu-stats">
      <div className="edu-stat"><div className="edu-stat-top">Active classes <span className="edu-stat-icon">▦</span></div><h2>06</h2><small>Design sample · connect class records later</small></div>
      <div className="edu-stat"><div className="edu-stat-top">Tasks in workspace <span className="edu-stat-icon">✓</span></div><h2>{tasks}</h2><small>Real tasks from your Helm workspace</small></div>
      <div className="edu-stat"><div className="edu-stat-top">Pending reviews <span className="edu-stat-icon">!</span></div><h2>{pending}</h2><small>Real approvals/actions awaiting review</small></div>
      <div className="edu-stat"><div className="edu-stat-top">Connected tools <span className="edu-stat-icon">◌</span></div><h2>{workspace.connections?.filter((c:any)=>c.status==='connected').length || 0}</h2><small>Real connected apps</small></div>
    </div>
    <div className="edu-grid-2">
      <div className="edu-panel"><div className="edu-panel-head"><div><h3>Today’s teaching schedule</h3><p>Design preview schedule. Real calendar events are available in Timetable & Calendar.</p></div><button className="edu-link" onClick={()=>onOpen('timetable')}>Open calendar ↗</button></div>
        <div className="edu-list">{[["08:30 AM","Biology · Grade 10A","Cell structure & functions","Completed"],["10:00 AM","Science · Grade 9B","Introduction to ecosystems","Up next"],["11:30 AM","Biology · Grade 10B","Human physiology","Upcoming"],["03:00 PM","Student support session","Learning support room","Upcoming"]].map(([t,a,b,s])=><div className="edu-row" key={t+a}><div className="edu-row-ico">◷</div><div style={{flex:1}}><strong>{a}</strong><small>{t} · {b}</small></div><span className={`edu-tag ${s==='Up next'?'gold':s==='Upcoming'?'blue':''}`}>{s}</span></div>)}</div>
      </div>
      <div className="edu-panel"><div className="edu-panel-head"><div><h3>Needs your attention</h3><p>Real workspace items where available.</p></div></div>
        <div className="edu-list">
          <div className="edu-row"><div className="edu-row-ico">✎</div><div style={{flex:1}}><strong>Review pending approvals</strong><small>{pending} action(s) waiting in Activity/Actions</small></div></div>
          <div className="edu-row"><div className="edu-row-ico">▣</div><div style={{flex:1}}><strong>Open Computer Workspace</strong><small>Use browser/desktop sessions for real work</small></div></div>
          <div className="edu-row"><div className="edu-row-ico">✉</div><div style={{flex:1}}><strong>Check communication</strong><small>Mail/calendar connectors available in Apps</small></div></div>
        </div>
      </div>
    </div>
  </div>;
}

function OverviewStudent({ onOpen }: { onOpen:(s:string)=>void }) {
  const { workspace } = useStore() as any;
  const name = (workspace?.profile?.name || 'there').split(/\s+/)[0];
  return <div>
    <div className="edu-student-hero">
      <div><div className="edu-eyebrow">GOOD MORNING · YOUR STUDY WORKSPACE</div><h1>Make every study session count.</h1><p>Your learning, assignments and academic goals — thoughtfully organised in one place.</p><div style={{display:'flex',gap:10,flexWrap:'wrap'}}><button className="edu-pillbtn primary" onClick={()=>onOpen('chat')}>✦ Ask your assistant</button><button className="edu-pillbtn" onClick={()=>onOpen('documents')}>＋ Add material</button></div></div>
      <div className="edu-hero-stats">
        <div className="edu-mini-stat"><div className="k">Focus time</div><div className="v">12.5 hrs</div><div className="s">This week’s study momentum</div></div>
        <div className="edu-mini-stat"><div className="k">Next chapter</div><div className="v" style={{fontSize:20,lineHeight:1.2}}>Your next chapter starts here.</div><div className="s">Keep goals visible and calm.</div></div>
        <div className="edu-mini-stat"><div className="k">Student</div><div className="v" style={{fontSize:22}}>{name}</div><div className="s">Personal learning workspace</div></div>
      </div>
    </div>
    <div className="edu-panel" style={{marginBottom:16}}><div className="edu-panel-head"><div><h3>Your academic toolkit</h3><p>Your learning, at a glance.</p></div></div>
      <div className="edu-cards">
        {[["Study Planning","Plan focused study sessions and weekly goals.","study"],["Learning & Research","Collect sources and turn reading into understanding.","learning"],["Assignments & Projects","Track what is due and keep work moving.","assignments"],["Examination Prep","Prepare with structure and less stress.","exams"],["Academic Documents","Keep notes, files and materials in one place.","documents"],["Scholarships & Admissions","Track opportunities and application steps.","scholarships"]].map(([t,d,id])=><article className="edu-card" key={t}><div className="edu-card-cover" style={{height:72}}><span>{t}</span></div><div className="edu-card-body"><h4>{t}</h4><p>{d}</p><div className="edu-card-meta"><span>Open section</span><button className="edu-link" onClick={()=>onOpen(id as string)}>Open →</button></div></div></article>)}
      </div>
    </div>
    <div className="edu-grid-2" style={{marginTop:16}}>
      <div className="edu-panel"><div className="edu-panel-head"><div><h3>Upcoming assignments</h3><p>Design preview — no fake persistence</p></div><button className="edu-link" onClick={()=>onOpen('assignments')}>All assignments</button></div>
        <div className="edu-list">{[["History essay draft","Due Friday · Humanities","Due soon"],["Math problem set","Due Monday · Mathematics","Upcoming"],["Research reading","Due next week · Science","Planned"]].map(([a,b,s])=><div className="edu-row" key={a as string}><div className="edu-row-ico">◎</div><div style={{flex:1,minWidth:0}}><strong>{a}</strong><small>{b}</small></div><span className={`edu-tag ${s==='Due soon'?'gold':s==='Planned'?'blue':''}`}>{s}</span></div>)}</div>
      </div>
      <div className="edu-panel"><div className="edu-panel-head"><div><h3>Today’s study plan</h3><p>Suggested focus blocks</p></div><button className="edu-link" onClick={()=>onOpen('study')}>Open planner</button></div>
        <div className="edu-list">{[["9:00 AM","Mathematics revision","1 hour"],["11:00 AM","Essay draft","45 min"],["2:00 PM","Research reading","1 hour"]].map(([a,b,c])=><div className="edu-row" key={a as string}><div className="edu-row-ico">◷</div><div style={{flex:1}}><strong>{b}</strong><small>{a}</small></div><span className="edu-tag blue">{c}</span></div>)}</div>
      </div>
    </div>
  </div>;
}

function RealBlock({ id }: { id:string }) {
  if (id === 'chat') return <ChatScreen />;
  if (id === 'activity') return <ActivityScreen />;
  if (id === 'workflow') return <PlaybooksScreen />;
  if (id === 'apps') return <AppsScreen />;
  if (id === 'computer') return <ComputerScreen />;
  if (id === 'files') return <FilesScreen />;
  if (id === 'calendar') return <CalendarScreen />;
  if (id === 'mail') return <MailScreen />;
  if (id === 'tasks') return <TasksScreen />;
  if (id === 'goals') return <GoalsScreen />;
  if (id === 'ideas') return <IdeasScreen />;
  if (id === 'memory') return <MemoryScreen />;
  return null;
}

export default function EducationApp() {
  const store = useStore() as any;
  const { route, navigate } = useAppRoute();
  const { shellReady, authRequired, role, roleLoading, setRole, logout, workspace, agent, refresh, open, detail } = store;
  const [menu, setMenu] = useState(false);
  const [tourStep, setTourStep] = useState(-1);
  const [fbOpen, setFbOpen] = useState(false);
  useEffect(() => { if (shellReady && !authRequired && role) { const k = 'helm.tour.done.' + role; if (!localStorage.getItem(k)) { const t = setTimeout(() => setTourStep(0), 900); return () => clearTimeout(t); } } }, [shellReady, authRequired, role]);

  useEffect(() => { if (route.name === 'landing' && !authRequired && shellReady && role) navigate(workspacePath(role, 'overview'), true); }, [route.name, authRequired, shellReady, role]);

  useEffect(() => {
    if (!shellReady) return;
    if (authRequired) {
      if (route.name === 'workspace') navigate('/login?next=' + encodeURIComponent(window.location.pathname), true);
      return;
    }
    if (!role) {
      if (route.name !== 'login') navigate('/login?selectRole=1&next=' + encodeURIComponent(window.location.pathname.startsWith('/teacher') || window.location.pathname.startsWith('/student') ? window.location.pathname : '/'), true);
      return;
    }
    if (route.name === 'landing' || route.name === 'login') { navigate(workspacePath(role, 'overview'), true); return; }
    if (route.name === 'workspace' && route.role !== role) { navigate(workspacePath(role, route.section || 'overview'), true); }
  }, [shellReady, authRequired, role, route.name, (route as any).role]);

  if (!shellReady) return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',background:'#f7f5f0',color:'#5f6d66',fontFamily:'DM Sans,sans-serif'}}>Loading HelmUI…</div>;

  if (route.name === 'landing') return <Landing onSignIn={()=>navigate('/login')} onTeacher={()=>navigate('/login/teacher')} onStudent={()=>navigate('/login/student')} />;

  if (route.name === 'login') {
    const rolePick: WorkspaceRole | undefined = route.role || (route.selectRole ? (route.next?.startsWith('/student') ? 'student' : 'teacher') : undefined);
    if (!authRequired && !role) {
      const choose = async (r: WorkspaceRole) => {
        try { await setRole(r); navigate(workspacePath(r, 'overview'), true); }
        catch (e: any) { store.notify(e?.message || 'Could not set workspace role.'); }
      };
      return <LoginPage routeRole={rolePick} selectRoleMode onPickRole={(r) => navigate(`/login?selectRole=1&next=${encodeURIComponent(route.next || workspacePath(r, 'overview'))}`)} onConfirmRole={(r) => { void choose(r); }} onBack={() => navigate('/')} />;
    }
    if (authRequired) {
      if (!rolePick) {
        return <LoginPage onPickRole={(r) => navigate(r === 'teacher' ? `/login/teacher?next=${encodeURIComponent(route.next && route.next !== '/' ? route.next : '/teacher/overview')}` : `/login/student?next=${encodeURIComponent(route.next && route.next !== '/' ? route.next : '/student/overview')}`)} onBack={() => navigate('/')} />;
      }
      return <LoginPage routeRole={rolePick} onPickRole={(r) => navigate(r === 'teacher' ? `/login/teacher?next=${encodeURIComponent(route.next && route.next !== '/' ? route.next : '/teacher/overview')}` : `/login/student?next=${encodeURIComponent(route.next && route.next !== '/' ? route.next : '/student/overview')}`)} onBack={() => navigate('/')} />;
    }
    return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',background:'#f7f5f0',fontFamily:'DM Sans,sans-serif',color:'#5f6d66'}}>Loading workspace...</div>;
  }
  const activeRole = role || route.role;
  const go = (id:string) => { if (activeRole) navigate(workspacePath(activeRole as WorkspaceRole, id)); setMenu(false); };
  const feedbackUI = activeRole ? <>
    <button className="fb-launch" onClick={()=>setFbOpen(true)} aria-label="Send feedback">✎ Feedback</button>
    <FeedbackDialog open={fbOpen} onClose={()=>setFbOpen(false)} page={route.name === 'workspace' ? ((route as any).section || 'overview') : route.name} defaultKind="testimonial" />
    {tourStep >= 0 && <GuideTour role={activeRole as WorkspaceRole} step={tourStep} setStep={setTourStep} go={(p)=>go(p)} onFeedback={()=>setFbOpen(true)} />}
  </> : null;
  if (activeRole === 'teacher') return <>{feedbackUI}<TeacherDashboard onGuide={()=>setTourStep(0)} onFeedback={()=>setFbOpen(true)} /></>;
  if (activeRole === 'student') return <>{feedbackUI}<StudentDesign onGuide={()=>setTourStep(0)} onFeedback={()=>setFbOpen(true)} /></>;
  const nav = studentNav;
  const section = route.section || 'overview';
  const item = nav.find(n => n.id === section) || nav[0];
  const title = item.label;
  const profileName = workspace?.profile?.name || 'Helm user';
  const initials = profileName.split(/\s+/).filter(Boolean).slice(0,2).map((p:string)=>p[0]).join('').toUpperCase() || 'H';
  const openShared = (s:string) => { go(s); };

  const content = (() => {
    if (item.real === 'overview') return activeRole === 'student' ? <OverviewStudent onOpen={openShared} /> : <OverviewTeacher onOpen={openShared} />;
    if (item.real) return <div><AgentStatus />{RealBlock({ id: item.real })}</div>;
    if (item.placeholder) return <Placeholder {...item.placeholder} />;
    return <Placeholder title={title} body="This section is not connected yet." items={["Placeholder"]} />;
  })();

  return <div className={`edu-app ${activeRole==='student' ? 'edu-student' : ''}`}>
    <aside className="edu-side">
      <div className="edu-side-brand"><div className="edu-side-mark">h</div><div><div className="edu-side-name">HelmUI</div><div className="edu-side-sub">Education workspace</div></div></div>
      <div className="edu-side-role"><div className="edu-row-ico" style={{background:'#d8eee5',color:'#176b5b'}}>✦</div><div><strong>{activeRole==='teacher' ? 'Teacher workspace' : 'Student workspace'}</strong><small>{activeRole==='teacher' ? 'Teaching and classroom tools' : 'Learning and study tools'}</small></div></div>
      <div className="edu-nav-label">{activeRole==='teacher' ? 'TEACHING WORKSPACE' : 'STUDENT WORKSPACE'}</div>
      <nav className="edu-snav">{nav.map(n => { const I = n.icon; return <button key={n.id} className={item.id===n.id?'active':''} onClick={()=>go(n.id)}><span className="ico"><I size={15}/></span>{n.label}</button>; })}</nav>
      <div className="edu-side-bottom">
        <div className="edu-nav-label">{activeRole==='teacher' ? 'ACCOUNT' : 'YOUR HELMUI'}</div>
        <nav className="edu-snav"><button onClick={()=>{ refresh(); }}><span className="ico">↻</span>Refresh</button><button onClick={()=>{ void logout(); navigate('/login', true); }}><span className="ico">←</span>Sign out</button></nav>
        <div className="edu-profile"><div className="edu-avatar">{initials}</div><div style={{minWidth:0}}><strong style={{display:'block',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{profileName}</strong><small>{activeRole==='teacher' ? 'Teacher' : 'Student'} · fixed role</small></div></div>
      </div>
    </aside>
    <main className="edu-main">
      <div className="edu-mobile-top"><div style={{display:'flex',alignItems:'center',gap:8,fontWeight:800,color:'#23483d'}}><div className="edu-side-mark" style={{width:30,height:30,fontSize:18}}>h</div>HelmUI</div><button className="edu-pillbtn" onClick={()=>open({type:'notifications'})}><Bell size={14}/></button></div>
      <div className="edu-mobile-nav">{nav.slice(0,8).map(n => <button key={n.id} className={item.id===n.id?'active':''} onClick={()=>go(n.id)}>{n.label}</button>)}</div>
      <header className="edu-top">
        <div className="edu-crumb">OneSphere <span style={{padding:'0 8px',color:'#b6c0b9'}}>/</span><b>{activeRole==='teacher' ? `Education / Teacher / ${title}` : `Education & Students / ${title}`}</b></div>
        <div className="edu-top-actions">
          <button className="edu-pillbtn" onClick={()=>go('computer')}>▣ Computer</button>
          <button className="edu-pillbtn" onClick={()=>go('chat')}>✦ Ask Helm</button>
          <button className="edu-pillbtn" onClick={()=>open({type:'notifications'})}><Bell size={14}/></button>
          <button className="edu-pillbtn" onClick={()=>{ void logout(); navigate('/login', true); }}>Sign out</button>
        </div>
      </header>
      <div className="edu-page">{content}</div>
    </main>
    {detail && <Details />}
  </div>;
}





