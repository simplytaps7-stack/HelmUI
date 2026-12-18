import { useState } from 'react';
import { useStore } from '../../store';
import { useAppRoute } from '../useRoute';
import { workspacePath, type WorkspaceRole } from '../routes';
import { CalendarScreen, FilesScreen, MailScreen } from '../../Screens';
import { AgentStatus, AppsScreen, MemoryScreen } from '../../AgentScreens';
import PlaybooksScreen from '../../PlaybooksScreen';
import ChatScreen from '../../Chat';
import { Details } from '../../Details';
import { ActivityScreen, ComputerScreen } from '../../Screens';

const NAV = [
  { id: 'overview', label: 'Overview', icon: '⌂' },
  { id: 'classes', label: 'My Classes', icon: '▦' },
  { id: 'students', label: 'Students', icon: '◌' },
  { id: 'timetable', label: 'Timetable & Calendar', icon: '◷' },
  { id: 'lessons', label: 'Lesson Planning', icon: '✎' },
  { id: 'assignments', label: 'Assignments', icon: '▤', count: 8 },
  { id: 'attendance', label: 'Attendance', icon: '☑' },
  { id: 'assessments', label: 'Exams & Assessments', icon: '◈' },
  { id: 'progress', label: 'Student Progress', icon: '↗' },
  { id: 'communication', label: 'Communication', icon: '✉' },
  { id: 'resources', label: 'Teaching Resources', icon: '▣' },
] as const;

const TOOLS = [
  { id: 'chat', label: 'AI Teaching Assistant', icon: '✦' },
  { id: 'computer', label: 'Computer', icon: '▣' },
  { id: 'browser', label: 'Browser', icon: '◎' },
] as const;

function Stat({ icon, label, value, note, noteClass = '' }: { icon: string; label: string; value: string; note: string; noteClass?: string }) {
  return <div className="td-stat"><div className="td-stat-top"><span className="td-stat-label">{label}</span><span className="td-stat-icon">{icon}</span></div><div className="td-stat-value">{value}</div><div className={`td-stat-foot ${noteClass}`}>{note}</div></div>;
}
function Panel({ title, sub, right, children }: { title: string; sub?: string; right?: any; children: any }) {
  return <div className="td-panel"><div className="td-panel-head"><div><h3>{title}</h3>{sub ? <p>{sub}</p> : null}</div>{right}</div>{children}</div>;
}

function Overview({ go }: { go: (id: string) => void }) {
  return <div className="td-view active">
    <div className="td-welcome"><div><div className="td-eyebrow">WEDNESDAY · YOUR TEACHING DAY</div><h1>Good morning, Teacher</h1><p>Your classes are ready. Here’s what needs your attention today.</p></div><div className="td-date-actions"><span className="td-btn">◷ &nbsp;Dec 17, 2026</span><button className="td-btn primary" onClick={() => go('chat')}>✦ &nbsp;Ask AI Assistant</button></div></div>
    <div className="td-grid td-stats">
      <Stat icon="▦" label="Active classes" value="06" note={<><span className="td-up">↑ 2</span> compared to last term</> as any} />
      <Stat icon="◌" label="Total students" value="184" note="Across all your classes" />
      <Stat icon="✎" label="Pending reviews" value="28" note={<><b style={{color:'#d26a5b'}}>8 due today</b> · assignments</> as any} />
      <Stat icon="◔" label="Attendance today" value="94.6%" note={<><span className="td-up">↑ 1.8%</span> weekly average</> as any} />
    </div>
    <div className="td-grid td-dash-grid">
      <Panel title="Today’s teaching schedule" sub="Your classes and activities for Wednesday" right={<button className="td-link" onClick={() => go('timetable')}>Full timetable ↗</button>}>
        <div className="td-schedule-list">
          {[['08:30 AM','Biology · Grade 10A','Cell structure & functions · Room 204','Completed',''],['10:00 AM','Science · Grade 9B','Introduction to ecosystems · Lab 02','Up next','gold'],['11:30 AM','Biology · Grade 10B','Cell structure & functions · Room 208','Upcoming','blue'],['01:30 PM','Teacher planning hour','Prepare next week’s lesson plan · Staff room','Personal',''],['03:00 PM','Student support session','Grade 10 · Learning support room','Upcoming','blue']].map(([t,a,b,s,c]) => <div className="td-schedule-row" key={String(t)+String(a)}><div className="td-time">{t}</div><div className={`td-bar ${c}`}></div><div className="td-lesson"><strong>{a}</strong><small>{b}</small></div><span className={`td-tag ${c}`}>{s}</span></div>)}
        </div>
      </Panel>
      <div className="td-right-stack">
        <Panel title="Needs your attention" sub="A short list to keep you on track" right={<span className="td-link">8 new</span>}>
          <div className="td-task"><div className="td-task-ico">✎</div><div><strong>Review assignment submissions</strong><small>Biology · Grade 10A · 12 submissions</small></div><span className="td-due">Today</span></div>
          <div className="td-task"><div className="td-task-ico">◷</div><div><strong>Complete attendance</strong><small>Science · Grade 9B</small></div><span className="td-due">10 AM</span></div>
          <div className="td-task"><div className="td-task-ico">✉</div><div><strong>Parent messages</strong><small>3 conversations need a reply</small></div><span className="td-due">3 new</span></div>
          <div className="td-task"><div className="td-task-ico">▤</div><div><strong>Publish lesson materials</strong><small>Grade 10B · Tomorrow’s class</small></div><span className="td-due">Tomorrow</span></div>
        </Panel>
        <Panel title="Weekly teaching goals" sub="Your progress this week" right={<span className="td-link">4 of 6</span>}>
          <div className="td-progress-wrap"><div className="td-progress-label"><span>Lesson plans completed</span><span>5 / 6</span></div><div className="td-progress"><i style={{width:'83%'}}></i></div></div>
          <div className="td-progress-wrap"><div className="td-progress-label"><span>Assignments reviewed</span><span>32 / 40</span></div><div className="td-progress"><i style={{width:'80%',background:'#e8bd70'}}></i></div></div>
          <div className="td-progress-wrap"><div className="td-progress-label"><span>Student feedback</span><span>18 / 20</span></div><div className="td-progress"><i style={{width:'90%',background:'#8abfa8'}}></i></div></div>
        </Panel>
      </div>
    </div>
    <div className="td-section"><div className="td-section-title"><div><h2>Your classes</h2><p>Quick access to the classrooms you teach</p></div><button className="td-link" onClick={() => go('classes')}>View all classes ↗</button></div>
      <div className="td-grid td-class-grid">
        {[['BIOLOGY · 10A','10A','Biology · Grade 10A','Cell biology · 32 students','Next: Thu, 8:30 AM',''],['SCIENCE · 09B','09B','General Science · Grade 9B','Environmental science · 29 students','Next: Today, 10 AM','blue'],['BIOLOGY · 10B','10B','Biology · Grade 10B','Human physiology · 31 students','Next: Today, 11:30 AM','gold']].map(([ey,code,name,meta,next,kind]) => <div className={`td-class-card ${kind}`} key={String(code)}><div className={`td-class-cover ${kind}`}><div><div className="td-class-code">{ey}</div><strong>{code}</strong></div><div className="td-student-stack"><span>A</span><span>M</span><span>+29</span></div></div><div className="td-class-body"><h4>{name}</h4><p>{meta}</p><div className="td-class-meta"><span>{next}</span><button className="td-link" onClick={() => go('classes')}>Open</button></div></div></div>)}
      </div>
    </div>
    <div className="td-section"><Panel title="Recent classroom activity" sub="Latest updates from your teaching workspace" right={<button className="td-link" onClick={() => go('activity')}>Open activity ↗</button>}>
      <div className="td-activity">
        {[['📝','12 new assignment submissions','Biology · Grade 10A · 18 minutes ago','New'],['✦','AI lesson outline is ready','Ecosystems · Science 9B · 35 minutes ago','AI'],['✅','Attendance saved','Science · Grade 9B · Today, 10:05 AM','Saved'],['💬','New parent message received','Parent of Maya Patel · 1 hour ago','Reply']].map(([ic,a,b,c]) => <div className="td-activity-item" key={String(a)}><div className="td-bubble">{ic}</div><div><strong>{a}</strong><small>{b}</small></div><em>{c}</em></div>)}
      </div>
    </Panel></div>
  </div>;
}

function Classes({ go }: { go:(id:string)=>void }) {
  const cards = [
    ['BIOLOGY · 10A','10A','Biology · Grade 10A','Cell biology · Academic year 2026–27','32 students · 4 lessons/week',''],
    ['SCIENCE · 09B','09B','General Science · Grade 9B','Environmental science · Academic year 2026–27','29 students · 3 lessons/week','blue'],
    ['BIOLOGY · 10B','10B','Biology · Grade 10B','Human physiology · Academic year 2026–27','31 students · 4 lessons/week','gold'],
    ['SCIENCE · 08A','08A','General Science · Grade 8A','Foundations of science · Academic year 2026–27','30 students · 3 lessons/week',''],
    ['BIOLOGY · 09A','09A','Biology · Grade 9A','Living systems and diversity · Academic year 2026–27','32 students · 3 lessons/week','blue'],
    ['SCIENCE · 08B','08B','General Science · Grade 8B','Earth and physical science · Academic year 2026–27','30 students · 3 lessons/week','gold'],
  ];
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">YOUR CLASSROOMS</div><h1>My Classes</h1><p>Manage classrooms, course content and class activities.</p></div><div className="td-toolbar"><button className="td-btn">Import class</button><button className="td-btn primary">＋ Create class</button></div></div>
    <div className="td-preview">Design preview. Class records are not connected to a dedicated backend in this slice; no fake persistence.</div>
    <div className="td-grid td-class-grid">{cards.map(([ey,code,name,meta,foot,kind])=> <div className={`td-class-card ${kind}`} key={String(code)}><div className={`td-class-cover ${kind}`}><div><div className="td-class-code">{ey}</div><strong>{code}</strong></div><div className="td-student-stack"><span>A</span><span>M</span><span>+29</span></div></div><div className="td-class-body"><h4>{name}</h4><p>{meta}</p><div className="td-class-meta"><span>{foot}</span><button className="td-link" onClick={()=>go('students')}>Open class →</button></div></div></div>)}</div>
  </div>;
}

function Students() {
  const rows = [
    ['MP','Maya Patel','STU-1024','Biology 10A','96%','92%','Excellent',''],
    ['JL','Jacob Lee','STU-1025','Biology 10A','91%','78%','On track',''],
    ['AS','Aisha Singh','STU-1031','Science 9B','84%','74%','Needs support','pending'],
    ['NR','Noah Rivera','STU-1038','Science 9B','98%','88%','Excellent',''],
    ['ET','Emma Thompson','STU-1042','Biology 10B','73%','69%','Needs support','late'],
  ];
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">LEARNER DIRECTORY</div><h1>Students</h1><p>Find learners, review individual profiles and support needs.</p></div><div className="td-toolbar"><button className="td-btn">↓ Export list</button><button className="td-btn primary">＋ Add student</button></div></div>
    <div className="td-preview">Design preview. Student records are not connected to a dedicated backend in this slice.</div>
    <div className="td-tabs"><button className="active">All classes</button><button>Grade 10A</button><button>Grade 9B</button><button>All students</button><button>Needs support</button><button>On track</button></div>
    <div className="td-table-wrap"><table className="td-table"><thead><tr><th>Student</th><th>Class</th><th>Attendance</th><th>Average score</th><th>Learning status</th><th>Action</th></tr></thead><tbody>
      {rows.map(([ini,name,id,cls,att,avg,status,kind])=> <tr key={String(id)}><td><div className="td-person"><div className="td-mini-avatar">{ini}</div><div><strong>{name}</strong><div style={{fontSize:9,color:'#93a09a'}}>{id}</div></div></div></td><td>{cls}</td><td>{att}</td><td>{avg}</td><td><span className={`td-status ${kind}`}>{status}</span></td><td><button className="td-link">View profile</button></td></tr>)}
    </tbody></table></div>
  </div>;
}

function Timetable() {
  const days = [['MON · 14',['08:30 Biology 10A','10:00 Science 9B','13:30 Planning']],['TUE · 15',['09:00 Science 8A','11:30 Biology 10B','14:00 Staff meeting']],['WED · 16',['10:00 Science 9B','11:30 Biology 10B']],['THU · 17 · TODAY',['08:30 Biology 10A','15:00 Support']],['FRI · 18',['09:00 Science 8B','11:00 Biology 9A']],['SAT · 19',['10:00 Lesson prep']],['SUN · 20',[]]];
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">PLAN YOUR WEEK</div><h1>Timetable & Calendar</h1><p>View your teaching schedule, meetings and important academic dates.</p></div><div className="td-toolbar"><button className="td-btn">↻ Sync calendar</button><button className="td-btn primary">＋ Add event</button></div></div>
    <Panel title="Week of December 14–20, 2026" sub="Weekly teaching schedule · Local school time" right={<button className="td-btn">Today</button>}>
      <div className="td-calendar">{days.map(([d,ev])=> <div className="td-day" key={String(d)}><div className="td-day-head">{d as string}</div>{(ev as string[]).length ? (ev as string[]).map((e,i)=><div key={e} className={`td-event ${i===1?'gold':i===2?'blue':''}`}>{e}</div>) : <div style={{fontSize:9,color:'#a6b1aa',paddingTop:8}}>No classes</div>}</div>)}</div>
    </Panel>
    <div style={{marginTop:16}} className="td-preview">For real connected calendar events, use the shared Calendar module from Apps/Calendar when connected. This view keeps the teacher timetable design visible.</div>
  </div>;
}

function Lessons() {
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">TEACH WITH INTENTION</div><h1>Lesson Planning</h1><p>Create structured lessons, learning objectives and classroom activities.</p></div><div className="td-toolbar"><button className="td-btn">Lesson library</button><button className="td-btn primary">✦ Generate with AI</button></div></div>
    <div className="td-preview">Design preview. Lesson plans are not persisted by a dedicated backend in this slice; use Chat/Files/Workflows for real assisted preparation.</div>
    <div className="td-split">
      <Panel title="Upcoming lesson plans" sub="Plan, edit and prepare your next sessions" right={<button className="td-link">View all</button>}>
        {[['Photosynthesis and energy conversion','Biology 10A · Tomorrow · 45 minutes','Ready',''],['Food chains and ecosystems','Science 9B · Friday · 40 minutes','Draft','pending'],['Human respiratory system','Biology 10B · Monday · 45 minutes','Ready','']].map(([a,b,s,k])=> <div className="td-task" key={String(a)}><div className="td-task-ico">✎</div><div style={{flex:1}}><strong>{a}</strong><small>{b}</small></div><span className={`td-status ${k}`}>{s}</span></div>)}
      </Panel>
      <Panel title="AI lesson planner" sub="Turn a topic into a teachable plan" right={<span className="td-tag">AI powered</span>}>
        <p style={{fontSize:11,color:'#6f7d76',marginTop:0}}>Build a lesson with objectives, activities, materials and a quick understanding check.</p>
        <div style={{display:'grid',gap:10}}>
          <label style={{fontSize:10,color:'#60706a'}}>Lesson topic<input className="td-search" style={{width:'100%',marginTop:6}} placeholder="e.g. Photosynthesis" /></label>
          <label style={{fontSize:10,color:'#60706a'}}>Class<select className="td-search" style={{width:'100%',marginTop:6}}><option>Biology · Grade 10A</option><option>Science · Grade 9B</option></select></label>
          <button className="td-btn primary" style={{justifySelf:'start'}}>＋ Create lesson with AI</button>
        </div>
      </Panel>
    </div>
    <div style={{marginTop:16}}>
      <Panel title="Lesson plan structure" sub="Every lesson has a clear teaching flow">
        <div className="td-grid" style={{gridTemplateColumns:'repeat(3,minmax(0,1fr))'}}>
          {[['01 · INTRODUCE','Learning objectives','What students should know or be able to do.'],['02 · TEACH','Content & activities','Explanations, examples, discussion and practice.'],['03 · CHECK','Assessment & reflection','Quick checks, exit tickets and next steps.']].map(([a,b,c])=> <div key={a} className="td-panel" style={{boxShadow:'none',background:'#fafcfb'}}><div className="td-eyebrow">{a}</div><h3 style={{margin:'8px 0 4px',fontSize:13,color:'#29453b'}}>{b}</h3><p style={{margin:0,fontSize:11,color:'#7a8781'}}>{c}</p></div>)}
        </div>
      </Panel>
    </div>
  </div>;
}

function Assignments() {
  const rows = [
    ['Cell structure worksheet','Biology · Chapter 3','Grade 10A','28 / 32','Dec 17','Needs review','pending'],
    ['Ecosystems research task','Science · Unit 2','Grade 9B','29 / 29','Dec 16','Reviewed',''],
    ['Lab report: plant cells','Biology · Practical','Grade 10B','24 / 31','Dec 18','Needs review','pending'],
    ['Human body systems quiz','Biology · Chapter 4','Grade 10A','32 / 32','Dec 15','Reviewed',''],
  ];
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">CLASSWORK & FEEDBACK</div><h1>Assignments</h1><p>Create work, collect submissions and review student learning.</p></div><div className="td-toolbar"><button className="td-btn">Templates</button><button className="td-btn primary">＋ Create assignment</button></div></div>
    <div className="td-grid td-stats">
      <Stat icon="▤" label="Active assignments" value="12" note="Across all classes" />
      <Stat icon="!" label="To review" value="28" note={<><b style={{color:'#d26a5b'}}>8 submitted today</b></> as any} />
      <Stat icon="✓" label="Reviewed this week" value="64" note={<><span className="td-up">↑ 12%</span> from last week</> as any} />
      <Stat icon="◔" label="Average score" value="82%" note="Across recent submissions" />
    </div>
    <Panel title="Assignment submissions" sub="Review student work and provide feedback" right={<button className="td-btn">Filter ▾</button>}>
      <div className="td-tabs"><button className="active">All</button><button>Needs review</button><button>Reviewed</button><button>Drafts</button></div>
      <div className="td-table-wrap"><table className="td-table"><thead><tr><th>Assignment</th><th>Class</th><th>Submitted</th><th>Due date</th><th>Progress</th><th>Action</th></tr></thead><tbody>
        {rows.map(([a,sub,cls,submitted,due,st,k])=> <tr key={String(a)}><td><strong>{a}</strong><div style={{fontSize:9,color:'#93a09a'}}>{sub}</div></td><td>{cls}</td><td>{submitted}</td><td>{due}</td><td><span className={`td-status ${k}`}>{st}</span></td><td><button className="td-link">Review</button></td></tr>)}
      </tbody></table></div>
    </Panel>
  </div>;
}

function Attendance() {
  const rows = [
    ['MP','Maya Patel','Present',''],['JL','Jacob Lee','Present',''],['AS','Aisha Singh','Late','pending'],['NR','Noah Rivera','Present',''],['ET','Emma Thompson','Absent','late'],['KW','Kevin Wong','Present',''],
  ];
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">DAILY CLASS RECORDS</div><h1>Attendance</h1><p>Record attendance, review patterns and follow up on absences.</p></div><div className="td-toolbar"><button className="td-btn">↓ Export report</button><button className="td-btn primary">Save attendance</button></div></div>
    <div className="td-grid td-stats">
      <Stat icon="✓" label="Present today" value="174" note="Of 184 students" />
      <Stat icon="!" label="Absent" value="07" note="Across your classes" />
      <Stat icon="◷" label="Late arrivals" value="03" note="Needs follow-up" />
      <Stat icon="◔" label="Average attendance" value="94.6%" note={<><span className="td-up">This week</span></> as any} />
    </div>
    <Panel title="Mark class attendance" sub="Thursday, December 17, 2026" right={<div className="td-toolbar"><select className="td-search"><option>Biology · Grade 10A</option><option>Science · Grade 9B</option><option>Biology · Grade 10B</option></select></div>}>
      <div className="td-tabs"><button className="active">All students · 32</button><button>Present</button><button>Absent · 2</button><button>Late · 1</button></div>
      <div className="td-table-wrap"><table className="td-table"><thead><tr><th>Student</th><th>Status</th><th>Note</th><th>Action</th></tr></thead><tbody>
        {rows.map(([ini,name,st,k])=> <tr key={String(name)}><td><div className="td-person"><div className="td-mini-avatar">{ini}</div><strong>{name}</strong></div></td><td><span className={`td-status ${k}`}>{st}</span></td><td style={{color:'#93a09a'}}>{st==='Absent'?'Parent notified':st==='Late'?'Arrived 10 min late':'—'}</td><td><button className="td-link">Update</button></td></tr>)}
      </tbody></table></div>
    </Panel>
  </div>;
}

function Assessments() {
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">MEASURE LEARNING</div><h1>Exams & Assessments</h1><p>Prepare tests, build question sets and review assessment outcomes.</p></div><div className="td-toolbar"><button className="td-btn">Question bank</button><button className="td-btn primary">＋ Create assessment</button></div></div>
    <div className="td-split">
      <Panel title="Upcoming assessments" sub="Scheduled tests and classroom evaluations" right={<button className="td-link">View all</button>}>
        {[['Cell Biology · Chapter Test','Grade 10A · Dec 19 · 30 marks','Draft','pending'],['Ecosystems · Unit Quiz','Grade 9B · Dec 21 · 20 marks','Published',''],['Human Physiology · Review','Grade 10B · Dec 23 · 40 marks','Draft','pending']].map(([a,b,s,k])=> <div className="td-task" key={String(a)}><div className="td-task-ico">◈</div><div style={{flex:1}}><strong>{a}</strong><small>{b}</small></div><span className={`td-status ${k}`}>{s}</span></div>)}
      </Panel>
      <Panel title="Assessment insights" sub="Latest class performance">
        {[['Biology 10A average','82%','Above target','#55a78a'],['Science 9B average','74%','Steady progress','#e8bd70'],['Biology 10B average','68%','Needs revision','#d99d98']].map(([a,v,n,c])=> <div key={String(a)} className="td-progress-wrap"><div className="td-progress-label"><span>{a}</span><span>{v}</span></div><div className="td-progress"><i style={{width:String(v),background:String(c)}}></i></div><div style={{fontSize:9,color:'#8a9690',marginTop:4}}>{n}</div></div>)}
      </Panel>
    </div>
  </div>;
}

function ProgressView() {
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">SUPPORT EVERY LEARNER</div><h1>Student Progress</h1><p>Understand academic growth, participation and learning needs.</p></div><div className="td-toolbar"><button className="td-btn">↓ Export report</button><button className="td-btn primary">✦ Ask AI to analyse</button></div></div>
    <div className="td-grid td-stats">
      <Stat icon="↗" label="Class average" value="82.4%" note={<><span className="td-up">↑ 4.2%</span> this term</> as any} />
      <Stat icon="✓" label="On track" value="146" note="79% of your students" />
      <Stat icon="!" label="Need support" value="23" note="Personalised follow-up" />
      <Stat icon="◔" label="Improving" value="68%" note="Compared to last assessment" />
    </div>
    <Panel title="Learning progress by class" sub="Average assessment performance">
      {[['Biology · Grade 10A','86%'],['Science · Grade 9B','74%'],['Biology · Grade 10B','79%'],['Science · Grade 8A','88%']].map(([a,v])=> <div key={String(a)} className="td-progress-wrap"><div className="td-progress-label"><span>{a}</span><span>{v}</span></div><div className="td-progress"><i style={{width:String(v)}}></i></div></div>)}
    </Panel>
  </div>;
}

function Communication() {
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">STAY CONNECTED</div><h1>Communication</h1><p>Coordinate with students, parents and school staff.</p></div><div className="td-toolbar"><button className="td-btn">Templates</button><button className="td-btn primary">＋ New message</button></div></div>
    <div className="td-split">
      <Panel title="Recent conversations" sub="Messages that may need your attention" right={<button className="td-link">Open inbox →</button>}>
        {[['MP','Priya Patel · Parent of Maya','Could you share Maya’s latest progress?','New',''],['JL','Jacob Lee · Student','I have a question about the assignment rubric.','Reply','pending'],['SC','Science Department','Updated schedule for next week’s lab sessions.','Read','']].map(([ini,a,b,s,k])=> <div className="td-task" key={String(a)}><div className="td-mini-avatar" style={{width:31,height:31}}>{ini}</div><div style={{flex:1}}><strong>{a}</strong><small>{b}</small></div><span className={`td-status ${k}`}>{s}</span></div>)}
      </Panel>
      <Panel title="Announcements" sub="Share updates with your classes" right={<button className="td-btn">＋ Create announcement</button>}>
        {[['Lab safety reminder','Sent to Grade 9B · Yesterday'],['Chapter 3 revision resources','Sent to Grade 10A · Dec 14'],['Science fair planning','Draft · Grade 8A']].map(([a,b])=> <div className="td-task" key={String(a)}><div className="td-task-ico">✉</div><div style={{flex:1}}><strong>{a}</strong><small>{b}</small></div></div>)}
      </Panel>
    </div>
    <div style={{marginTop:16}} className="td-preview">For real connected email, use the shared Mail module in Apps/Mail. This view keeps the teacher communication design visible.</div>
  </div>;
}

function Resources() {
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">YOUR TEACHING LIBRARY</div><h1>Teaching Resources</h1><p>Organise worksheets, presentations, reading material and classroom assets.</p></div><div className="td-toolbar"><button className="td-btn">↑ Upload</button><button className="td-btn primary">✦ Create with AI</button></div></div>
    <div className="td-grid td-class-grid" style={{marginBottom:16}}>
      {[['Lesson presentations','Slides and visual explanations for your lessons.','Browse 24 files →'],['Worksheets & handouts','Printable activities and classroom practice.','Browse 38 files →'],['Reading & reference','Articles, textbooks and trusted references.','Browse 16 files →']].map(([a,b,c])=> <div key={String(a)} className="td-panel" style={{boxShadow:'0 12px 35px rgba(29,62,52,.06)'}}><div className="td-eyebrow">RESOURCE</div><h3 style={{margin:'10px 0 6px',fontSize:16,color:'#29453b'}}>{a}</h3><p style={{margin:'0 0 14px',fontSize:11,color:'#7a8781'}}>{b}</p><span className="td-link">{c}</span></div>)}
    </div>
    <Panel title="Files & documents" sub="Real files connected to your Helm workspace"><FilesScreen /></Panel>
  </div>;
}

function ComputerView() {
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">HELMUI TOOLS</div><h1>Computer Workspace</h1><p>Use a dedicated computer environment for teaching tasks and file workflows.</p></div></div>
    <Panel title="Workspace preview" sub="Your computer workspace">
      <p style={{fontSize:12,color:'#6f7d76',marginTop:0,maxWidth:720}}>Open a secure computer session to work with documents, spreadsheets, presentations and teaching materials. Your AI assistant can help organise multi-step tasks.</p>
      <div style={{marginTop:12}}><ComputerScreen /></div>
    </Panel>
  </div>;
}

function BrowserView() {
  return <div className="td-view active">
    <div className="td-view-head"><div><div className="td-eyebrow">HELMUI TOOLS</div><h1>Browser Workspace</h1><p>Research trusted teaching material and manage web-based academic workflows.</p></div></div>
    <Panel title="Workspace preview" sub="A focused space for teaching research">
      <p style={{fontSize:12,color:'#6f7d76',marginTop:0,maxWidth:720}}>Open websites, compare resources and collect useful references.</p>
      <div className="td-browser-mock">
        <div className="td-browser-bar"><span>● ● ●</span><div className="td-browser-url">https://education.example.com/resources</div><button className="td-btn">Go</button></div>
        <div className="td-browser-body"><div className="td-empty-note">Use the Computer Workspace browser tab for a live browser session. This teacher view keeps the design layout available.</div></div>
      </div>
    </Panel>
  </div>;
}

function Content({ id, go }: { id: string; go:(s:string)=>void }) {
  if (id === 'overview') return <Overview go={go} />;
  if (id === 'classes') return <Classes go={go} />;
  if (id === 'students') return <Students />;
  if (id === 'timetable') return <Timetable />;
  if (id === 'lessons') return <Lessons />;
  if (id === 'assignments') return <Assignments />;
  if (id === 'attendance') return <Attendance />;
  if (id === 'assessments') return <Assessments />;
  if (id === 'progress') return <ProgressView />;
  if (id === 'communication') return <Communication />;
  if (id === 'resources') return <Resources />;
  if (id === 'chat') return <div className="td-view active"><div className="td-view-head"><div><div className="td-eyebrow">AI TEACHING ASSISTANT</div><h1>AI Teaching Assistant</h1><p>Ready to help with your teaching.</p></div></div><div className="td-panel"><ChatScreen /></div></div>;
  if (id === 'computer') return <ComputerView />;
  if (id === 'browser') return <BrowserView />;
  if (id === 'workflow') return <div className="td-view active"><div className="td-view-head"><div><div className="td-eyebrow">WORKFLOWS</div><h1>Workflows</h1><p>Real workflow/playbook module.</p></div></div><div className="td-panel"><PlaybooksScreen /></div></div>;
  if (id === 'activity') return <div className="td-view active"><div className="td-view-head"><div><div className="td-eyebrow">ACTIVITY</div><h1>Activity</h1><p>Real activity module.</p></div></div><div className="td-panel"><ActivityScreen /></div></div>;
  if (id === 'apps') return <div className="td-view active"><div className="td-view-head"><div><div className="td-eyebrow">APPS</div><h1>Apps / Connectors</h1><p>Real apps module.</p></div></div><div className="td-panel"><AppsScreen /></div></div>;
  if (id === 'memory') return <div className="td-view active"><div className="td-view-head"><div><div className="td-eyebrow">MEMORY</div><h1>Memory / Identity</h1><p>Real memory module.</p></div></div><div className="td-panel"><MemoryScreen /></div></div>;
  if (id === 'files') return <div className="td-view active"><div className="td-view-head"><div><div className="td-eyebrow">FILES</div><h1>Files</h1><p>Real files module.</p></div></div><div className="td-panel"><FilesScreen /></div></div>;
  if (id === 'calendar') return <div className="td-view active"><div className="td-view-head"><div><div className="td-eyebrow">CALENDAR</div><h1>Calendar</h1><p>Real calendar module.</p></div></div><div className="td-panel"><CalendarScreen /></div></div>;
  if (id === 'mail') return <div className="td-view active"><div className="td-view-head"><div><div className="td-eyebrow">MAIL</div><h1>Mail</h1><p>Real mail module.</p></div></div><div className="td-panel"><MailScreen /></div></div>;
  return <Overview go={go} />;
}

export default function TeacherDashboard() {
  const store = useStore() as any;
  const { route, navigate } = useAppRoute();
  const { shellReady, authRequired, role, logout, workspace, refresh, detail, open } = store;
  const [menuOpen, setMenuOpen] = useState(false);

  const section = route.name === 'workspace' && route.role === 'teacher' ? (route.section || 'overview') : 'overview';
  const go = (id: string) => { navigate(workspacePath('teacher', id)); setMenuOpen(false); };
  const activeLabel = [...NAV, ...TOOLS].find(n => n.id === section)?.label || 'Overview';
  const name = workspace?.profile?.name || 'Teacher';
  const initials = name.split(/\s+/).filter(Boolean).slice(0,2).map((p:string)=>p[0]).join('').toUpperCase() || 'T';

  return <div className="td-app">
    <aside className="td-sidebar">
      <div className="td-brand"><div className="td-brand-mark">h</div><div><div className="td-brand-name">HelmUI</div><div className="td-brand-sub">Education workspace</div></div></div>
      <div className="td-switcher"><div className="td-switch-icon">✦</div><div><strong>Teacher workspace</strong><small>Personal teaching space</small></div></div>
      <div className="td-nav-label">TEACHING WORKSPACE</div>
      <nav className="td-nav">
        {NAV.map(n => <button key={n.id} className={section===n.id?'active':''} onClick={()=>go(n.id)}><span className="td-ico">{n.icon}</span>{n.label}{(n as any).count ? <span className="td-count">{(n as any).count}</span> : null}</button>)}
      </nav>
      <div className="td-side-bottom">
        <div className="td-nav-label">YOUR HELMUI TOOLS</div>
        <nav className="td-nav">{TOOLS.map(n => <button key={n.id} className={section===n.id?'active':''} onClick={()=>go(n.id)}><span className="td-ico">{n.icon}</span>{n.label}</button>)}</nav>
        <div className="td-upgrade"><b>Let AI handle the busywork</b><p>Plan, prepare and organise your teaching day with your connected tools.</p><button onClick={()=>go('apps')}>Explore connections ↗</button></div>
        <div className="td-profile"><div className="td-avatar">{initials}</div><div style={{minWidth:0}}><strong style={{display:'block',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{name}</strong><small>Teacher · fixed role</small></div><button className="td-dots" onClick={()=>{ void logout(); navigate('/login', true); }} title="Sign out">↩</button></div>
      </div>
    </aside>
    <main className="td-main">
      <div className="td-mobile-top"><div style={{display:'flex',alignItems:'center',gap:8,fontWeight:800,color:'#23483d'}}><div className="td-brand-mark" style={{width:30,height:30,fontSize:18}}>h</div>HelmUI <span style={{fontWeight:500,color:'#7d8780',fontSize:11}}>/ Teacher</span></div><button className="td-icon-btn" onClick={()=>go('chat')}>✦</button></div>
      <div className="td-mobile-nav">{[...NAV.slice(0,6), ...TOOLS].map(n => <button key={n.id} className={section===n.id?'active':''} onClick={()=>go(n.id)}>{n.label}</button>)}</div>
      <header className="td-topbar">
        <div className="td-crumb">OneSphere <span style={{padding:'0 8px',color:'#b6c0b9'}}>/</span><b>Education / Teacher Workspace</b></div>
        <div className="td-top-actions">
          <button className="td-pill-btn" onClick={()=>go('computer')}>▣ Computer</button>
          <button className="td-pill-btn" onClick={()=>go('browser')}>◎ Browser</button>
          <button className="td-icon-btn" onClick={()=>refresh()} title="Refresh">↻</button>
          <button className="td-icon-btn" onClick={()=>open({type:'notifications'})} title="Notifications">◔</button>
        </div>
      </header>
      <div className="td-page">
        <AgentStatus />
        <Content id={section} go={go} />
      </div>
    </main>
    {detail && <Details />}
  </div>;
}
