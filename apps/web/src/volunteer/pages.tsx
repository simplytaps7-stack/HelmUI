import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { Avatar, CATEGORIES, copy, Empty, fmt, fmtAt, Form, Head, hours, isOpen, pct, Person, Photo, Pill, plural, Progress, Row, Section, Stat, statusText, TaskRow, type Any, type Field, type FormSpec } from './common';
import { useVol } from './context';

// The coordinator pages of Docs/volunteer/volunteer-agent-dashboard.html, filled from GET /v1/vol/workspace.
const V = '/v1/vol';
const col = { gap: 14 }, start = { alignContent: 'start', gap: 14 } as const;
const opts = (rows: Any[], label = 'name'): [string, string][] => rows.map((r) => [r.id, r[label]]);
const AUDIENCE: [string, string][] = [['confirmed', 'Confirmed volunteers'], ['unconfirmed', 'Awaiting confirmation'], ['registered', 'All project registrants'], ['all', 'All volunteers']];
const CHANNEL: [string, string][] = [['inapp', 'In-app'], ['email', 'Email'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram'], ['sms', 'SMS']];
const KIND: [string, string][] = [['update', 'Project update'], ['recruitment', 'Recruitment'], ['reminder', 'Reminder'], ['thanks', 'Thank you'], ['sponsor', 'Sponsor request']];
const labelOf = (list: [string, string][], v: string) => list.find(([k]) => k === v)?.[1] ?? v;
const isMonth = (d: Any) => { const a = new Date(d), b = new Date(); return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear(); };

/** Lookups shared by the pages. */
function useData() {
  const vol = useVol(), { ws, project } = vol;
  return useMemo(() => {
    const name = (id: string) => ws.volunteers.find((v: Any) => v.id === id)?.name ?? 'Volunteer';
    const projectName = (id?: string | null) => ws.projects.find((p: Any) => p.id === id)?.name ?? 'All projects';
    const regs = (id: string, ...s: string[]) => ws.registrations.filter((r: Any) => r.projectId === id && (!s.length || s.includes(r.status)));
    const tasks = (id: string) => ws.tasks.filter((t: Any) => t.projectId === id);
    const filled = (t: Any) => ws.assignments.filter((a: Any) => a.taskId === t.id && ['accepted', 'completed'].includes(a.status)).length;
    const open = ws.projects.filter(isOpen), openIds = new Set(open.map((p: Any) => p.id));
    return { ...vol, name, projectName, regs, tasks, filled, open, openIds, pid: project?.id as string | undefined };
  }, [vol, ws, project]);
}
function ProjectPicker({ filter = () => true }: { filter?: (p: Any) => boolean }) {
  const { ws, project, setProject } = useVol();
  const list = ws.projects.filter((p: Any) => filter(p) || p.id === project?.id);
  return list.length ? <select className="v-picker" aria-label="Project" value={project?.id} onChange={(e) => setProject(e.target.value)}>{list.map((p: Any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select> : null;
}
const NoProject = () => { const { manage, newProject } = useVol(); return <div className="v-card"><Empty>No project yet. Create one to continue.{manage && <div style={{ marginTop: 12 }}><button className="v-primary" onClick={newProject}>＋ New project</button></div>}</Empty></div>; };
const Notice = ({ title, children }: { title: string; children: ReactNode }) => <div className="v-notice"><strong>{title}</strong>{children}</div>;

function ProjectCard({ p, plan }: { p: Any; plan?: boolean }) {
  const { regs, setProject, page } = useData();
  const n = regs(p.id, 'confirmed').length, k = pct(n, p.volunteersNeeded);
  return <article className="v-card v-photo-card"><button className="v-cardlink" onClick={() => { setProject(p.id); page('projects'); }} aria-label={`Open ${p.name}`}>
    <Photo category={p.category} /><div className="v-photo-body"><h4>{p.name}</h4><p>{fmt(p.startsAt)}{p.location && ` · ${p.location}`}{plan && p.volunteersNeeded > 0 && ` · ${p.volunteersNeeded} volunteers`}</p>
      {plan ? <div className="v-photo-meta"><span>{plural(regs(p.id, 'registered', 'confirmed', 'waitlisted').length, 'registration')}</span><Pill s={p.status} /></div>
        : <><Progress value={k} label={`${p.name}: places filled`} /><div className="v-photo-meta"><span>{n} / {p.volunteersNeeded} volunteers</span><span>{k}%</span></div></>}
    </div></button></article>;
}

export function Overview() {
  const { ws, regs, page, open, projectName, ask, newProject, manage, review } = useData(), s = ws.summary;
  const upcoming = [...open].sort((a: Any, b: Any) => String(a.startsAt).localeCompare(String(b.startsAt)));
  const waiting = open.map((p: Any) => ({ p, n: regs(p.id, 'registered').length })).filter((x: Any) => x.n);
  const missing = open.map((p: Any) => ({ p, r: ws.resources.filter((r: Any) => r.projectId === p.id && r.status !== 'received') })).filter((x: Any) => x.r.length);
  const evidence = ws.evidence.filter((e: Any) => e.status === 'submitted'), issues = ws.updates.filter((u: Any) => u.status === 'open' && u.kind !== 'update');
  const pendingApprovals = [...ws.projects, ...ws.messages].filter((x: Any) => x.status === 'awaiting_approval');
  const recent = ws.volunteers.slice(0, 5);
  return <>
    <Head kicker="Community operations · Organisation workspace" title="Make good work happen." sub="Your projects, volunteers and community impact — coordinated in one calm place." />
    <div className="v-grid v-stats">
      <Stat label="Active projects" icon="▣" value={s.activeProjects} foot={`${ws.projects.filter((p: Any) => p.status === 'draft').length} in planning`} />
      <Stat label="Registered volunteers" icon="♙" value={s.volunteers} foot={<><span className="v-up">↗ {ws.volunteers.filter((v: Any) => isMonth(v.createdAt)).length} new</span> this month</>} />
      <Stat label="Volunteer hours" icon="◷" value={s.confirmedHours} foot="Confirmed by a coordinator or lead" />
      <Stat label="Needs attention" icon="◇" value={s.attention} foot={<><span style={{ color: 'var(--attention)', fontWeight: 800 }}>{plural(s.approvals, 'approval')}</span> · {plural(s.review + s.issues, 'open item')}</>} />
    </div>
    <div className="v-grid v-columns">
      <div className="v-grid" style={col}>
        <div className="v-card v-hero-card"><div className="v-hero-image" /><div className="v-hero-copy"><div className="v-eyebrow">Your community workspace</div><h2>Bring people together. Get meaningful work done.</h2><p>Plan projects, coordinate volunteers and follow every activity through to verified community impact.</p><button onClick={() => page('projects')}>Explore your projects&nbsp; →</button></div></div>
        <Section title="Projects in motion" aside={<button className="v-subtle-link" onClick={() => page('projects')}>View all projects →</button>}>
          {upcoming.length ? <div className="v-grid v-photo-grid">{upcoming.slice(0, 3).map((p: Any) => <ProjectCard key={p.id} p={p} />)}</div> : <Empty>No published project yet.{manage && <> <button className="v-subtle-link" onClick={newProject}>Create the first one</button> or <button className="v-subtle-link" onClick={() => ask('Create a community project for a park cleanup.')}>ask the agent</button>.</>}</Empty>}
        </Section>
        <Section title="Volunteer activity" aside={<button className="v-subtle-link" onClick={() => page('volunteers')}>View directory →</button>}>
          {recent.length ? <div className="v-table-wrap"><table><thead><tr><th>Volunteer</th><th>Interest / skill</th><th>Availability</th><th>Recent activity</th><th>Status</th></tr></thead><tbody>{recent.map((v: Any) => {
            const a = ws.assignments.find((x: Any) => x.volunteerId === v.id && ['proposed', 'accepted'].includes(x.status)), r = ws.registrations.find((x: Any) => x.volunteerId === v.id);
            return <tr key={v.id}><td><Person name={v.name} /></td><td>{[...v.skills, ...v.interests].slice(0, 2).join(' · ') || '—'}</td><td>{v.availability.join(', ') || '—'}</td><td>{r ? projectName(r.projectId) : 'Not registered yet'}</td><td>{a ? <Pill tone="violet">Assigned</Pill> : r ? <Pill s={r.status} /> : <Pill tone="amber">Available</Pill>}</td></tr>;
          })}</tbody></table></div> : <Empty>No volunteers yet. Invite people from the Volunteers page.</Empty>}
        </Section>
      </div>
      <div className="v-grid" style={start}>
        <Section title="Today at a glance" aside={<Pill>{fmt(new Date(), { weekday: 'long' })}</Pill>}><div className="v-activity-list">
          {pendingApprovals.slice(0, 2).map((x: Any) => <Row key={x.id} icon="✳" title="Waiting for approval" text={x.name ?? x.subject} action={x.actionId && manage && <button className="v-secondary" onClick={() => void review(x.actionId)}>Review</button>} />)}
          {waiting.slice(0, 2).map(({ p, n }: Any) => <Row key={p.id} icon="✉" title="Volunteer confirmations due" text={`${p.name} · ${plural(n, 'person', 'people')} to confirm`} time={fmt(p.startsAt)} />)}
          {missing.slice(0, 2).map(({ p, r }: Any) => <Row key={p.id} icon="▤" title="Resource check-in" text={r.slice(0, 3).map((x: Any) => x.name).join(', ')} time={p.name} />)}
          {evidence.length > 0 && <Row icon="✓" title="Review completion evidence" text={plural(evidence.length, 'submission')} time="Needs coordinator review" action={<button className="v-secondary" onClick={() => page('verification')}>Open</button>} />}
          {issues.slice(0, 2).map((u: Any) => <Row key={u.id} icon="⚠" title={u.kind === 'safety' ? 'Safety report open' : 'Blocker open'} text={u.body} time={projectName(u.projectId)} action={<button className="v-secondary" onClick={() => page('execution')}>Open</button>} />)}
          {!pendingApprovals.length && !waiting.length && !missing.length && !evidence.length && !issues.length && <Empty>Nothing needs you right now.</Empty>}
        </div></Section>
        <Section title="Agent activity" aside={<button className="v-subtle-link" onClick={() => page('activity')}>Open activity →</button>}>{ws.activity.length ? <div className="v-activity-list">{ws.activity.slice(0, 3).map((a: Any) => <ActivityLine key={a.id} a={a} />)}</div> : <Empty>No activity yet.</Empty>}</Section>
        <Notice title="Your organisation stays in control.">The agent prepares plans and actions. Messages, publishing, spending and sensitive decisions require authorised approval.</Notice>
      </div>
    </div>
  </>;
}

const PROJECT_FIELDS: Field[] = [
  { n: 'name', l: 'Project name', req: true, ph: 'e.g. Community park cleanup' }, { n: 'category', l: 'Category', t: 'select', req: true, o: CATEGORIES.map((c) => [c, c]) },
  { n: 'location', l: 'Location', ph: 'City or neighbourhood' }, { n: 'volunteersNeeded', l: 'Volunteers needed', t: 'number', min: 0, ph: 'e.g. 20' },
  { n: 'startsAt', l: 'Starts', t: 'datetime-local' }, { n: 'endsAt', l: 'Ends', t: 'datetime-local' },
  { n: 'objective', l: 'What should the project achieve?', t: 'textarea', full: true, ph: 'Describe the community need and expected outcome' },
];
export const newProjectForm = (orgId: string, done: (r: Any) => void): FormSpec => ({ title: 'Create a community project', fields: PROJECT_FIELDS, submit: 'Create draft', onSubmit: async (v) => done(await api.post(`${V}/projects`, { orgId, ...v })) });

export function Projects() {
  const { ws, project: p, pid, tasks, regs, filled, manage, field, act, save, form, review, page, newProject, ask } = useData();
  const list = [...ws.projects].sort((a: Any, b: Any) => Number(['completed', 'cancelled'].includes(a.status)) - Number(['completed', 'cancelled'].includes(b.status)));
  const [all, setAll] = useState(false), shown = all ? list : list.slice(0, 6);
  const mine = pid ? tasks(pid) : [], closed = p && ['completed', 'cancelled'].includes(p.status);
  const taskForm = (t?: Any) => form({ title: t ? 'Edit task' : 'Add a task', submit: 'Save task', initial: t ?? { needed: 1 }, fields: [
    { n: 'title', l: 'Task or role', req: true, full: true }, { n: 'needed', l: 'People needed', t: 'number', min: 1 }, { n: 'dueAt', l: 'Due', t: 'datetime-local' },
    ...(t && !['reported_complete', 'verified'].includes(t.status) ? [{ n: 'status', l: 'Status', t: 'select' as const, req: true, o: ['not_started', 'assigned', 'in_progress', 'blocked'].map((s) => [s, statusText(s)] as [string, string]) }] : []),
    { n: 'description', l: 'Instructions', t: 'textarea', full: true }, { n: 'sensitive', l: 'Sensitive role: needs a personal check before acceptance', t: 'checkbox', full: true },
  ], onSubmit: (v) => save(() => t ? api.patch(`${V}/tasks/${t.id}`, v) : api.post(`${V}/tasks`, { projectId: pid, ...v }), 'Task saved.') });
  const PHASES: [string, string, string][] = [['01 · Organisation', 'Workspace ready', 'overview'], ['02 · Project plan', 'Plan and approve', 'projects'], ['03 · Recruitment', 'Find volunteers', 'recruitment'], ['04 · Coordination', 'Assign tasks', 'assignments'], ['05 · Execution', 'Track field work', 'execution']];
  const verified = ws.organization.verification === 'verified';
  return <>
    <Head kicker="Phase 2 · Project planning" title="Projects that move from idea to action." sub="Create initiatives, define the work and keep every project moving.">{manage && <button className="v-primary" onClick={newProject}>＋ New project</button>}</Head>
    <div className="v-phase-strip">{PHASES.map(([a, b, to], i) => <button key={to} className={`v-phase ${i === 0 && verified ? 'done' : ''} ${i === 1 ? 'active' : ''}`} onClick={() => page(to)}><b>{a}</b>{i === 0 && !verified ? 'Verification needed' : b}</button>)}</div>
    {!list.length ? <NoProject /> : <div className="v-grid v-columns">
      <div className="v-grid" style={col}>
        <Section title="Active and upcoming projects" aside={<Pill tone="green">{ws.summary.activeProjects} active</Pill>}><div className="v-grid v-photo-grid">{shown.map((x: Any) => <ProjectCard key={x.id} p={x} plan />)}</div>{list.length > 6 && <div className="v-action-row"><button className="v-secondary" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button></div>}</Section>
        {p && <div id="project-plan"><Section title={`Project plan · ${p.name}`} aside={<Pill s={p.status} />}>
          {manage && !closed && p.status !== 'awaiting_approval' ? <Form key={p.id + p.updatedAt} spec={{ title: '', submit: p.status === 'draft' ? 'Save draft' : 'Save changes', initial: p, fields: [...PROJECT_FIELDS.slice(0, 6), { n: 'outcomeTarget', l: 'Outcome target', full: true, ph: 'e.g. Clean 2 park sections' }, { ...PROJECT_FIELDS[6], l: 'Project objective' }, { n: 'instructions', l: 'Instructions for volunteers', t: 'textarea' }, { n: 'safetyNotes', l: 'Safety notes', t: 'textarea' }],
            extra: p.status === 'draft' && <button type="submit" value="publish" className="v-primary">Request approval →</button>,
            onSubmit: async (v, button) => {
              const saved = await save(() => api.patch(`${V}/projects/${p.id}`, v), button ? undefined : 'Project saved.');
              if (saved && button === 'publish') { const r = await act(() => api.post(`${V}/projects/${p.id}/publish`), 'Waiting for your approval. Nothing is public yet.'); if (r) await review(r.action.id); }
            } }} />
            : <><p style={{ fontSize: 11, margin: 0 }}>{p.objective || 'No objective written.'}</p><p style={{ fontSize: 10, color: 'var(--muted)' }}>{fmtAt(p.startsAt)} · {p.location || 'No place set'} · {plural(p.volunteersNeeded, 'volunteer')}{p.outcomeTarget && ` · Target: ${p.outcomeTarget}`}</p></>}
          {field && <div className="v-action-row">
            {manage && p.status === 'awaiting_approval' && <button className="v-primary" onClick={() => void review(p.actionId)}>Review approval</button>}
            {p.status === 'published' && <button className="v-primary" onClick={() => void act(() => api.post(`${V}/projects/${p.id}/status`, { status: 'in_progress' }), 'Project started.')}>Start field work</button>}
            {manage && p.status === 'in_progress' && <button className="v-primary" onClick={() => void act(() => api.post(`${V}/projects/${p.id}/status`, { status: 'completed' }), 'Project completed.')}>Complete project</button>}
            {manage && !closed && p.status !== 'awaiting_approval' && <button className="v-secondary" onClick={() => form({ title: `Cancel ${p.name}?`, intro: 'Volunteers will no longer see this project as open. This cannot be undone.', fields: [], submit: 'Cancel project', onSubmit: () => save(() => api.post(`${V}/projects/${p.id}/status`, { status: 'cancelled' }), 'Project cancelled.') })}>Cancel project</button>}
          </div>}
        </Section></div>}
      </div>
      <div className="v-grid" style={start}>
        {p && <Section title="Task breakdown" aside={<Pill tone="green">{plural(mine.length, 'task')}</Pill>}>
          {mine.map((t: Any) => <TaskRow key={t.id} icon={<span className="v-activity-icon">{t.status === 'verified' ? '✓' : t.status === 'blocked' ? '◇' : '⌖'}</span>} title={t.title} small={`${filled(t)} of ${plural(t.needed, 'person', 'people')}${t.dueAt ? ` · ${fmt(t.dueAt)}` : ''}${t.sensitive ? ' · sensitive role' : ''}`}
            right={<><Pill s={t.status} />{manage && !closed && <button className="v-subtle-link" aria-label={`Edit ${t.title}`} onClick={() => taskForm(t)}>Edit</button>}</>} />)}
          {!mine.length && <Empty>No tasks yet.</Empty>}
          {manage && !closed && <div className="v-action-row">{!mine.length && <button className="v-primary" onClick={() => void act(() => api.post(`${V}/projects/${p.id}/plan`), 'Plan prepared. Check it before publishing.')}>✳ Prepare plan</button>}<button className="v-secondary" onClick={() => taskForm()}>＋ Add task</button></div>}
        </Section>}
        {!verified ? <Notice title="Verification needed">Your organisation must be verified before a project can be published. <button className="v-subtle-link" onClick={() => page('settings')}>Open settings</button></Notice>
          : <Notice title="Agent recommendation">Confirm site access, safety arrangements and resources before publishing the volunteer opportunity. <button className="v-subtle-link" onClick={() => ask(`What is missing before ${p?.name ?? 'my project'} can start?`)}>Ask the agent what is missing</button></Notice>}
        {p && regs(p.id).length > 0 && <Section title="Registrations"><Row icon="♙" title={`${regs(p.id, 'confirmed').length} confirmed`} text={`${regs(p.id, 'registered').length} awaiting confirmation`} action={<button className="v-secondary" onClick={() => page('recruitment')}>Open</button>} /></Section>}
      </div>
    </div>}
  </>;
}

const VOLUNTEER_FIELDS: Field[] = [
  { n: 'name', l: 'Full name', req: true }, { n: 'email', l: 'Email', t: 'email' }, { n: 'phone', l: 'Phone', t: 'tel' }, { n: 'location', l: 'Area' },
  { n: 'skills', l: 'Skills (comma separated)', t: 'list', ph: 'First aid, Driving' }, { n: 'interests', l: 'Interests (comma separated)', t: 'list', ph: 'Environment, Education' }, { n: 'availability', l: 'Availability (comma separated)', t: 'list', ph: 'Weekends, Saturday', full: true },
];
const CONSENT: Field[] = [['email', 'Email'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram'], ['sms', 'SMS']].map(([k, l]) => ({ n: `c_${k}`, l: `Agreed to ${l}`, t: 'checkbox' as const }));
export const consentIn = (c: Any = {}) => Object.fromEntries(CONSENT.map((f) => [f.n, Boolean(c[f.n.slice(2)])]));
export const consentOut = (v: Any) => { const out: Any = {}, consent: Any = {}; for (const [k, x] of Object.entries(v)) if (k.startsWith('c_')) consent[k.slice(2)] = x; else out[k] = x; return { ...out, consent }; };
export { VOLUNTEER_FIELDS, CONSENT };

export function useInvite() {
  const { ws, form, act, show, admin } = useVol();
  const link = async (body: Any) => {
    const r = await act(() => api.post(`${V}/invites`, { orgId: ws.organization.id, ...body })); if (!r) return;
    const url = `${window.location.origin}${window.location.pathname}#/invite/${r.token}`, ok = await copy(url);
    show('Invitation link', <><p style={{ fontSize: 11 }}>{ok ? 'The link was copied. ' : ''}Send it yourself to one person; nothing was sent. It works once, until {fmt(r.expiresAt)}.</p><div className="v-field"><label htmlFor="inv">LINK</label><input id="inv" readOnly value={url} onFocus={(e) => e.target.select()} /></div></>);
  };
  return { link, open: () => form({ title: 'Invite someone', intro: 'You get a personal link to share by your own means. It adds the person after they sign in.', submit: 'Create link', fields: [{ n: 'role', l: 'Role', t: 'select', req: true, full: true, o: admin ? [['volunteer', 'Volunteer'], ['leader', 'Volunteer leader'], ['coordinator', 'Coordinator'], ['viewer', 'Viewer (read only)']] : [['volunteer', 'Volunteer']] }], onSubmit: link }) };
}

export function Volunteers() {
  const { ws, form, act, save, manage } = useData(), invite = useInvite();
  const [q, setQ] = useState(''), [only, setOnly] = useState('');
  const busy = (v: Any) => ws.assignments.some((a: Any) => a.volunteerId === v.id && ['proposed', 'accepted'].includes(a.status));
  const rows = ws.volunteers.filter((v: Any) => [v.name, v.location, ...v.skills, ...v.interests, ...v.availability].join(' ').toLowerCase().includes(q.toLowerCase()) && (!only || (only === 'inactive' ? v.status !== 'active' : only === 'assigned' ? busy(v) : v.status === 'active' && !busy(v))));
  const edit = (v?: Any) => form({ title: v ? v.name : 'Add a volunteer', intro: v ? undefined : 'Only record people who agreed to be in your directory, and only the channels they agreed to.', submit: 'Save volunteer', initial: v ? { ...v, ...consentIn(v.consent) } : {},
    fields: [...VOLUNTEER_FIELDS, ...CONSENT, { n: 'notes', l: 'Private notes', t: 'textarea', full: true }, ...(v ? [{ n: 'status', l: 'Status', t: 'select' as const, req: true, o: [['active', 'Active'], ['inactive', 'Inactive']] as [string, string][] }] : [])],
    onSubmit: (x) => save(() => v ? api.patch(`${V}/volunteers/${v.id}`, consentOut(x)) : api.post(`${V}/volunteers`, { orgId: ws.organization.id, ...consentOut(x) }), 'Volunteer saved.') });
  const interests = Object.entries(ws.volunteers.flatMap((v: Any) => v.interests).reduce((o: Any, i: string) => ({ ...o, [i]: (o[i] ?? 0) + 1 }), {})).sort((a: Any, b: Any) => b[1] - a[1]).slice(0, 4) as [string, number][];
  const seen = new Set(ws.attendance.filter((a: Any) => isMonth(a.checkedInAt)).map((a: Any) => a.volunteerId)).size;
  return <>
    <Head kicker="Volunteer community" title="People who make the work possible." sub="Keep volunteer profiles, interests, availability and participation organised.">{manage && <div className="v-top-actions"><button className="v-secondary" onClick={() => edit()}>＋ Add volunteer</button><button className="v-primary" onClick={invite.open}>＋ Invite volunteers</button></div>}</Head>
    <div className="v-grid v-stats"><Stat label="Total volunteers" value={ws.summary.volunteers} foot="Across your organisation" /><Stat label="Active this month" value={seen} foot="Took part in a project" /><Stat label="Available now" value={ws.summary.availableVolunteers} foot="No open assignment" /><Stat label="New registrations" value={ws.volunteers.filter((v: Any) => isMonth(v.createdAt)).length} foot="This month" /></div>
    <Section title="Volunteer directory" aside={<div style={{ display: 'flex', gap: 7 }}><input className="v-search" aria-label="Search volunteers" placeholder="Search volunteers…" value={q} onChange={(e) => setQ(e.target.value)} /><select className="v-picker" aria-label="Filter volunteers" value={only} onChange={(e) => setOnly(e.target.value)}><option value="">All</option><option value="available">Available</option><option value="assigned">Assigned</option><option value="inactive">Inactive</option></select></div>}>
      {rows.length ? <div className="v-table-wrap"><table><thead><tr><th>Volunteer</th><th>Skills & interests</th><th>Availability</th><th>Projects joined</th><th>Volunteer hours</th><th>Status</th>{manage && <th><span className="v-sr">Actions</span></th>}</tr></thead><tbody>{rows.map((v: Any) => {
        const att = ws.attendance.filter((a: Any) => a.volunteerId === v.id);
        return <tr key={v.id}><td><Person name={v.name} /></td><td>{[...v.skills, ...v.interests].slice(0, 4).join(' · ') || '—'}</td><td>{v.availability.join(', ') || '—'}</td><td>{att.length}</td><td>{hours(att.filter((a: Any) => a.confirmedBy).reduce((n: number, a: Any) => n + a.minutes, 0))} hrs</td>
          <td>{v.optedOut ? <Pill tone="red">No messages</Pill> : v.status !== 'active' ? <Pill s={v.status} /> : busy(v) ? <Pill tone="violet">Assigned</Pill> : <Pill tone="green">Available</Pill>}</td>
          {manage && <td style={{ whiteSpace: 'nowrap' }}><button className="v-subtle-link" aria-label={`Edit ${v.name}`} onClick={() => edit(v)}>Edit</button>{!v.userId && <> · <button className="v-subtle-link" aria-label={`Invite ${v.name}`} onClick={() => void invite.link({ role: 'volunteer', volunteerId: v.id })}>Invite</button></>}</td>}</tr>;
      })}</tbody></table></div> : <Empty>{ws.volunteers.length ? 'Nobody matches this search.' : 'No volunteers yet.'}</Empty>}
    </Section>
    <div className="v-grid v-columns" style={{ marginTop: 14 }}>
      <Section title="Volunteer interests" aside={<Pill>Profile insights</Pill>}>{interests.length ? interests.map(([k, n]) => <div className="v-activity-row" key={k}><div className="v-activity-icon">♡</div><div style={{ flex: 1 }}><strong>{k}</strong><p>{plural(n, 'volunteer')} selected this interest</p><Progress value={pct(n, ws.volunteers.length)} label={k} /></div></div>) : <Empty>Interests appear once volunteers fill in their profile.</Empty>}</Section>
      <Notice title="Privacy by design">Collect only information needed for participation. Volunteers can review and update their profile, communication preferences and availability.</Notice>
    </div>
  </>;
}

function useMessageForm() {
  const { ws, form, act, save, review, pid } = useData();
  // One dialog for recruitment, reminders, updates, sponsor requests and thanks. Empty text = the server writes a draft from project facts.
  const send = async (id: string) => { const r = await act(() => api.post(`${V}/messages/${id}/submit`), (x) => `Waiting for your approval: ${plural(x.recipients, 'recipient')}. Nothing was sent.`); if (r) await review(r.action.id); };
  const fields = (kind?: string): Field[] => [
    { n: 'projectId', l: 'Project', t: 'select', o: opts(ws.projects.filter((p: Any) => p.status !== 'cancelled')), ph: 'No project' }, ...(kind ? [] : [{ n: 'kind', l: 'Type', t: 'select' as const, req: true, o: KIND }]),
    { n: 'audience', l: 'Recipient group', t: 'select', req: true, o: AUDIENCE }, { n: 'channel', l: 'Channel', t: 'select', req: true, o: CHANNEL }, { n: 'sendAt', l: 'Send later (optional)', t: 'datetime-local' },
    { n: 'subject', l: 'Subject', full: true, ph: 'Leave empty to use a draft from the project facts' }, { n: 'body', l: 'Message', t: 'textarea', full: true, ph: 'Leave empty to use a draft from the project facts' }];
  const spec = (m?: Any, preset: Any = {}): FormSpec => ({ title: m ? 'Edit message' : 'Compose message', initial: m ?? { projectId: pid, kind: 'update', audience: 'confirmed', channel: 'inapp', ...preset }, fields: fields(preset.kind), submit: 'Save draft',
    extra: <button type="submit" value="send" className="v-primary">Submit for approval</button>,
    onSubmit: async (v, button) => { const r = await save(() => m ? api.patch(`${V}/messages/${m.id}`, v) : api.post(`${V}/messages`, { ...(v.projectId ? {} : { orgId: ws.organization.id }), ...preset, ...v }), button ? undefined : 'Draft saved. Nothing was sent.'); if (r && button === 'send') await send(r.message.id); } });
  return { spec, send, open: (m?: Any, preset?: Any) => form(spec(m, preset)) };
}
function MessageRow({ m }: { m: Any }) {
  const { ws, projectName, act, review, manage } = useData(), msg = useMessageForm();
  const d = ws.deliveries.filter((x: Any) => x.messageId === m.id), n = m.recipientIds.length;
  return <Row icon="✉" title={m.subject} text={`${projectName(m.projectId)} · ${labelOf(CHANNEL, m.channel)} · ${n ? plural(n, 'recipient') : labelOf(AUDIENCE, m.audience)}${d.length ? ` · ${d.filter((x: Any) => x.status === 'sent').length} of ${d.length} delivered` : ''}`}
    time={m.sentAt ? `Sent ${fmtAt(m.sentAt)}` : m.sendAt ? `Planned ${fmtAt(m.sendAt)}` : `Written ${fmtAt(m.createdAt)}`} pill={<div style={{ marginTop: 4 }}><Pill s={m.status} /></div>}
    action={manage && <div style={{ display: 'flex', gap: 6 }}>{m.status === 'draft' && <><button className="v-secondary" onClick={() => msg.open(m)}>Edit</button><button className="v-secondary" onClick={() => void msg.send(m.id)}>Submit</button></>}{m.status === 'awaiting_approval' && <button className="v-secondary" onClick={() => void review(m.actionId)}>Review</button>}{m.status === 'scheduled' && <button className="v-secondary" onClick={() => void act(() => api.post(`${V}/messages/${m.id}/cancel`), 'Message cancelled.')}>Cancel</button>}</div>} />;
}

export function Recruitment() {
  const { ws, project: p, pid, regs, open, openIds, name, act, manage, toast } = useData(), msg = useMessageForm();
  const [match, setMatch] = useState<Any>(null);
  useEffect(() => { setMatch(null); if (pid && manage) api.post<Any>(`${V}/match`, { projectId: pid, limit: 5 }).then(setMatch).catch(() => {}); }, [pid, ws, manage]);
  const inOpen = ws.registrations.filter((r: Any) => openIds.has(r.projectId)), of = (s: string) => inOpen.filter((r: Any) => r.status === s).length;
  const gaps = open.map((x: Any) => Math.max(0, x.volunteersNeeded - regs(x.id, 'confirmed').length)).filter(Boolean);
  const n = pid ? regs(pid, 'confirmed').length : 0, k = pct(n, p?.volunteersNeeded ?? 0), drafts = ws.messages.filter((m: Any) => m.kind === 'recruitment' && m.projectId === pid);
  const setReg = (volunteerId: string, status: string) => act(() => api.post(`${V}/registrations`, { projectId: pid, volunteerId, status }), `${name(volunteerId)}: ${statusText(status).toLowerCase()}.`);
  return <>
    <Head kicker="Phase 3 · Volunteer recruitment" title="Find the right people for the work." sub="Publish approved opportunities, invite volunteers and follow registration progress.">{manage && p && <button className="v-primary" onClick={() => msg.open(undefined, { kind: 'recruitment', audience: 'all' })}>＋ Create announcement</button>}</Head>
    <div className="v-grid v-stats"><Stat label="Registrations" value={of('registered') + of('confirmed') + of('waitlisted')} foot="Across open projects" /><Stat label="Confirmed" value={of('confirmed')} foot="Accepted participation" /><Stat label="Awaiting confirmation" value={of('registered')} foot="Your decision needed" /><Stat label="Recruitment gap" value={gaps.reduce((a: number, b: number) => a + b, 0)} foot={`Across ${plural(gaps.length, 'project')}`} /></div>
    {!p ? <NoProject /> : <div className="v-grid v-columns"><div className="v-grid" style={col}>
      <Section title={<>Recruitment campaign · <ProjectPicker /></>} aside={<Pill s={p.status} />}>
        <Photo category={p.category} w={1200} style={{ height: 175, borderRadius: 13, overflow: 'hidden' }} tag={false} />
        <div style={{ display: 'flex', justifyContent: 'space-between', margin: '13px 0 6px', fontSize: 10 }}><strong>{n} of {plural(p.volunteersNeeded, 'volunteer')} confirmed</strong><span style={{ color: 'var(--muted)' }}>{k}%</span></div><Progress value={k} label="Places filled" />
        {isOpen(p) ? <div className="v-action-row"><button className="v-secondary" onClick={async () => toast(await copy(`${window.location.origin}${window.location.pathname}#/signup`) ? 'Sign-up link copied. The project is listed there after sign-in.' : 'Your browser blocked copying.')}>Copy sign-up link</button></div> : <Empty>Volunteers can register once the project is approved and published.</Empty>}
      </Section>
      <Section title="Registrations" aside={<Pill>{regs(p.id).length}</Pill>}>{regs(p.id).length ? regs(p.id).map((r: Any) => <TaskRow key={r.id} icon={<Avatar name={name(r.volunteerId)} />} title={name(r.volunteerId)} small={r.note || `Registered ${fmt(r.createdAt)}`} right={<><Pill s={r.status} />{manage && !['withdrawn'].includes(r.status) && <>{r.status !== 'confirmed' && <button className="v-secondary" onClick={() => void setReg(r.volunteerId, 'confirmed')}>Confirm</button>}{r.status === 'registered' && <button className="v-secondary" onClick={() => void setReg(r.volunteerId, 'waitlisted')}>Waiting list</button>}{r.status !== 'declined' && <button className="v-subtle-link" onClick={() => void setReg(r.volunteerId, 'declined')}>Decline</button>}</>}</>} />) : <Empty>No registrations for this project yet.</Empty>}</Section>
      {drafts.length > 0 && <Section title="Recruitment messages">{drafts.slice(0, 5).map((m: Any) => <MessageRow key={m.id} m={m} />)}</Section>}
    </div><div className="v-grid" style={start}>
      {manage && <Section title="Suggested volunteer matches" aside={<Pill tone="violet">Agent suggestions</Pill>}><div className="v-activity-list">{match?.matches.map((m: Any) => <div className="v-activity-row" key={m.volunteerId}><Avatar name={m.name} /><div style={{ flex: 1 }}><strong>{m.name}</strong><p>{m.reason}</p>{!m.registration && isOpen(p) && <button className="v-subtle-link" onClick={() => void setReg(m.volunteerId, 'registered')}>Add to project</button>}</div><Pill tone={m.score >= 60 ? 'green' : 'amber'}>{m.score}% fit</Pill></div>)}{match && !match.matches.length && <Empty>No further matches in your directory.</Empty>}{!match && <Empty>Checking your directory…</Empty>}</div></Section>}
      <Notice title="Matching is a recommendation.">Recommendations use volunteer-stated interests, skills and availability. The organisation makes the final selection and volunteers accept their participation.</Notice>
    </div></div>}
  </>;
}

export function Assignments() {
  const { ws, project: p, pid, tasks, filled, openIds, name, act, manage, field, toast } = useData();
  const roles = ws.tasks.filter((t: Any) => openIds.has(t.projectId) && t.status !== 'verified'), asg = ws.assignments.filter((a: Any) => openIds.has(a.projectId)), of = (...s: string[]) => asg.filter((a: Any) => s.includes(a.status)).length;
  const mine = pid ? tasks(pid) : [], list = ws.assignments.filter((a: Any) => a.projectId === pid && a.status !== 'removed'), suggested = list.filter((a: Any) => a.status === 'suggested');
  const [pick, setPick] = useState<Any>({});
  const eligible = (t: Any) => ws.volunteers.filter((v: Any) => v.status === 'active' && !list.some((a: Any) => a.taskId === t.id && a.volunteerId === v.id));
  // Best match per free place; saved as suggestions, volunteers are asked only when a person sends them.
  const suggest = () => act(async () => {
    let made = 0; const used = new Set<string>();
    for (const t of mine.filter((x: Any) => x.status !== 'verified')) {
      const free = t.needed - list.filter((a: Any) => a.taskId === t.id && ['suggested', 'proposed', 'accepted'].includes(a.status)).length; if (free <= 0) continue;
      const r = await api.post<Any>(`${V}/match`, { projectId: pid, taskId: t.id, limit: 20 });
      for (const m of r.matches.filter((x: Any) => x.registration === 'confirmed' && !used.has(x.volunteerId) && !list.some((a: Any) => a.volunteerId === x.volunteerId)).slice(0, free)) { await api.post(`${V}/assignments`, { taskId: t.id, volunteerId: m.volunteerId, suggest: true }); used.add(m.volunteerId); made++; }
    }
    return made;
  }, (n) => n ? `${plural(n, 'suggestion')} prepared. Nobody was asked yet.` : 'No free confirmed volunteer fits an open role.');
  const send = () => act(async () => { for (const a of suggested) await api.post(`${V}/assignments`, { taskId: a.taskId, volunteerId: a.volunteerId }); }, 'Volunteers were asked to accept in the app.');
  return <>
    <Head kicker="Phase 4 · Coordination and preparation" title="Turn registrations into a ready team." sub="Assign roles, confirm availability and make sure every volunteer knows what to do.">{manage && p && <button className="v-primary" onClick={() => mine.length ? void suggest() : toast('Add tasks to the project first.')}>✳ Suggest assignments</button>}</Head>
    <div className="v-grid v-stats"><Stat label="Roles to fill" value={roles.length} foot="Across active projects" /><Stat label="Assignments accepted" value={of('accepted', 'completed')} foot="Volunteer confirmed" /><Stat label="Awaiting acceptance" value={of('proposed')} foot="Response needed" /><Stat label="Unfilled roles" value={roles.filter((t: Any) => filled(t) < t.needed).length} foot="Coordinator attention" /></div>
    {!p ? <NoProject /> : <div className="v-grid v-columns"><Section title={<>Role allocation · <ProjectPicker /></>} aside={<Pill>{fmt(p.startsAt)}</Pill>}>
      {mine.length ? <div className="v-table-wrap"><table><thead><tr><th>Role</th><th>Needed</th><th>Assigned</th><th>Progress</th><th>Status</th>{manage && <th>Assign</th>}</tr></thead><tbody>{mine.map((t: Any) => { const n = filled(t), left = t.needed - n; return <tr key={t.id}><td><strong>{t.title}</strong>{t.sensitive && <><br /><small>Sensitive role</small></>}</td><td>{t.needed}</td><td>{n}</td><td style={{ minWidth: 70 }}><Progress value={pct(n, t.needed)} label={t.title} /></td><td>{left > 0 ? <Pill tone="amber">{left} needed</Pill> : <Pill tone="green">Filled</Pill>}</td>
        {manage && <td><div style={{ display: 'flex', gap: 6 }}><select className="v-picker" aria-label={`Volunteer for ${t.title}`} value={pick[t.id] ?? ''} onChange={(e) => setPick({ ...pick, [t.id]: e.target.value })}><option value="">Choose…</option>{eligible(t).map((v: Any) => <option key={v.id} value={v.id}>{v.name}</option>)}</select><button className="v-secondary" disabled={!pick[t.id]} onClick={() => void act(() => api.post(`${V}/assignments`, { taskId: t.id, volunteerId: pick[t.id] }), `${name(pick[t.id])} was asked to accept.`).then(() => setPick({}))}>Ask</button></div></td>}</tr>; })}</tbody></table></div> : <Empty>This project has no tasks yet. Prepare the plan on the Projects page.</Empty>}
    </Section>
    <Section title="Assignments" aside={suggested.length ? <Pill tone="violet">Agent prepared</Pill> : <Pill>{list.length}</Pill>}>
      {list.map((a: Any) => <TaskRow key={a.id} icon={<Avatar name={name(a.volunteerId)} />} title={`${name(a.volunteerId)} · ${mine.find((t: Any) => t.id === a.taskId)?.title ?? 'Task'}`} small={a.reason} right={<><Pill s={a.status} />{field && ['proposed', 'accepted', 'suggested'].includes(a.status) && <>{a.status === 'proposed' && <button className="v-subtle-link" title="Record an answer given in person or by phone" onClick={() => void act(() => api.patch(`${V}/assignments/${a.id}`, { status: 'accepted' }), 'Acceptance recorded.')}>Accepted</button>}{manage && <button className="v-subtle-link" aria-label={`Remove ${name(a.volunteerId)}`} onClick={() => void act(() => api.patch(`${V}/assignments/${a.id}`, { status: 'removed' }), 'Assignment removed.')}>Remove</button>}</>}</>} />)}
      {!list.length && <Empty>Nobody is assigned yet.</Empty>}
      {manage && suggested.length > 0 && <div className="v-action-row"><button className="v-primary" onClick={() => void send()}>Send {suggested.length} for acceptance</button></div>}
    </Section></div>}
  </>;
}

export function Resources() {
  const { ws, project: p, pid, openIds, form, act, save, manage, field } = useData(), msg = useMessageForm();
  const inOpen = ws.resources.filter((r: Any) => openIds.has(r.projectId)), ready = inOpen.filter((r: Any) => r.status === 'received').length, mine = ws.resources.filter((r: Any) => r.projectId === pid), got = mine.filter((r: Any) => r.status === 'received').length, k = pct(got, mine.length);
  const pledged = inOpen.reduce((n: number, r: Any) => n + (['promised', 'received'].includes(r.status) ? r.pledgedValue : 0), 0);
  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: ws.organization.currency || 'INR', maximumFractionDigits: 0 }).format(pledged);
  const edit = (r?: Any) => form({ title: r ? 'Edit resource' : 'Add a resource request', submit: 'Save', initial: r ?? { quantity: 1 }, fields: [{ n: 'name', l: 'Item', req: true, full: true, ph: 'e.g. Protective gloves' }, { n: 'quantity', l: 'Quantity', t: 'number', min: 1 }, { n: 'unit', l: 'Unit', ph: 'pairs' }, { n: 'status', l: 'Status', t: 'select', req: true, o: [['needed', 'Needed'], ['requested', 'Requested'], ['promised', 'Promised'], ['received', 'Received']] }, { n: 'source', l: 'Source or partner' }, { n: 'owner', l: 'Responsible' }, { n: 'pledgedValue', l: `Pledged value (${ws.organization.currency})`, t: 'number', min: 0 }], onSubmit: (v) => save(() => r ? api.patch(`${V}/resources/${r.id}`, v) : api.post(`${V}/resources`, { projectId: pid, ...v }), 'Resource saved.') });
  return <>
    <Head kicker="Phase 5 · Resource and logistics coordination" title="Make sure the team has what it needs." sub="Track equipment, materials, transport, donations and partner commitments.">{field && p && <button className="v-primary" onClick={() => edit()}>＋ Add resource request</button>}</Head>
    <div className="v-grid v-stats"><Stat label="Resource items" value={inOpen.length} foot="Across active projects" /><Stat label="Fulfilled" value={ready} foot="Ready for use" /><Stat label="Still needed" value={inOpen.length - ready} foot="Open requirements" /><Stat label="Partner pledges" value={money} foot="Recorded commitments" /></div>
    {!p ? <NoProject /> : <div className="v-grid v-columns"><Section title={<>Resource checklist · <ProjectPicker /></>} aside={mine.length > got ? <Pill tone="amber">{mine.length - got} outstanding</Pill> : mine.length ? <Pill tone="green">All ready</Pill> : undefined}>
      {mine.map((r: Any) => <TaskRow key={r.id} icon={<span className="v-activity-icon">{r.status === 'received' ? '✓' : '◇'}</span>} title={`${r.name} · ${r.quantity}${r.unit ? ` ${r.unit}` : ''}`} small={[r.source, r.owner && `Responsible: ${r.owner}`].filter(Boolean).join(' · ') || 'No source recorded'} right={<><Pill s={r.status} />{field && <>{r.status !== 'received' && <button className="v-secondary" onClick={() => void act(() => api.patch(`${V}/resources/${r.id}`, { status: 'received' }), 'Marked as received.')}>Received</button>}<button className="v-subtle-link" aria-label={`Edit ${r.name}`} onClick={() => edit(r)}>Edit</button></>}{manage && <button className="v-subtle-link" aria-label={`Delete ${r.name}`} onClick={() => form({ title: `Delete ${r.name}?`, fields: [], submit: 'Delete', onSubmit: () => save(() => api.delete(`${V}/resources/${r.id}`), 'Resource deleted.') })}>Delete</button>}</>} />)}
      {!mine.length && <Empty>No resources listed for this project.</Empty>}
    </Section>
    <div className="v-grid" style={start}><Section title="Resource gap"><div style={{ fontSize: 29, fontWeight: 800 }}>{k}%</div><Progress value={k} label="Resources ready" /><p style={{ fontSize: 10, color: 'var(--muted)' }}>{got} of {plural(mine.length, 'resource requirement')} currently fulfilled.</p>{manage && <button className="v-secondary" onClick={() => msg.open(undefined, { kind: 'sponsor', audience: 'all' })}>Prepare sponsor request</button>}</Section><Notice title="Financial safeguards">The agent can prepare a request and track pledges. It cannot spend funds, accept money or make commitments without explicit authorisation.</Notice></div></div>}
  </>;
}

export function Communication() {
  const { ws, manage, page, pid } = useData(), msg = useMessageForm();
  const [ch, setCh] = useState<Any>(null);
  useEffect(() => { api.get<Any>('/v1/connections/catalog').then((r) => setCh(Object.fromEntries(r.items.map((i: Any) => [i.provider, i.connected])))).catch(() => setCh({})); }, []);
  // Email uses the connected Gmail account; the other channels are switched on by server keys, so their state shows on the message after sending.
  const mail = Boolean(ch?.gmail), upcoming = ws.messages.filter((m: Any) => ['scheduled', 'awaiting_approval', 'draft'].includes(m.status)), past = ws.messages.filter((m: Any) => !upcoming.includes(m));
  return <>
    <Head kicker="Phase 6 · Communication and volunteer support" title="Keep everyone informed." sub="Coordinate messages, reminders and project updates from one place.">{manage && <button className="v-primary" onClick={() => msg.open()}>＋ Compose message</button>}</Head>
    <div className="v-grid v-columns"><div className="v-grid" style={col}>
      <Section title="Communication centre"><Row icon="◉" title="In-app messages" text="Volunteer confirmations and project updates" pill={undefined} action={<Pill tone="green">Ready</Pill>} />
        <Row icon="✉" title="Email" text="Project briefings and organisation notices, from your connected Gmail account" action={mail ? <Pill tone="green">Connected</Pill> : <button className="v-secondary" onClick={() => page('apps')}>Connect</button>} />
        <Row icon="☏" title="WhatsApp and SMS" text="Opted-in recipients only. WhatsApp allows free text within 24 hours of the person's last message." action={<Pill>Set up on the server</Pill>} />
        <Row icon="➤" title="Telegram" text="Volunteers connect themselves from their profile" action={<Pill>Set up on the server</Pill>} /></Section>
      {manage && <Section title="Message composer" aside={<Pill tone="amber">Approval before sending</Pill>}><Form key={pid ?? ''} spec={msg.spec()} /></Section>}
    </div><div className="v-grid" style={start}>
      <Section title="Upcoming communication">{upcoming.length ? <div className="v-activity-list">{upcoming.map((m: Any) => <MessageRow key={m.id} m={m} />)}</div> : <Empty>No drafts or planned messages.</Empty>}</Section>
      {past.length > 0 && <Section title="Sent messages"><div className="v-activity-list">{past.slice(0, 10).map((m: Any) => <MessageRow key={m.id} m={m} />)}</div></Section>}
      <Notice title="Consent matters.">Only contact people through channels they have agreed to use. Respect opt-outs and keep a record of message approvals.</Notice>
    </div></div>
  </>;
}

export function Execution() {
  const { ws, project: p, pid, regs, tasks, filled, name, form, act, save, field } = useData();
  const expected = pid ? regs(pid, 'confirmed') : [], att = ws.attendance.filter((a: Any) => a.projectId === pid), mine = pid ? tasks(pid) : [], ups = ws.updates.filter((u: Any) => u.projectId === pid), blockers = ups.filter((u: Any) => u.status === 'open' && u.kind !== 'update');
  const people = [...new Set<string>([...expected.map((r: Any) => r.volunteerId), ...att.map((a: Any) => a.volunteerId)])];
  const add = () => form({ title: 'Add a field update', submit: 'Save update', fields: [{ n: 'kind', l: 'Type', t: 'select', req: true, o: [['update', 'Progress update'], ['blocker', 'Blocker'], ['safety', 'Safety concern']] }, { n: 'taskId', l: 'Task', t: 'select', o: opts(mine, 'title'), ph: 'Whole project' }, { n: 'body', l: 'What happened?', t: 'textarea', full: true, req: true }], onSubmit: (v) => save(() => api.post(`${V}/updates`, { projectId: pid, ...v }), v.kind === 'safety' ? 'Saved. The responsible people were notified.' : 'Update saved.') });
  const check = (volunteerId: string, out: boolean) => act(() => api.post(`${V}/attendance`, { projectId: pid, volunteerId, out }), `${name(volunteerId)} ${out ? 'checked out' : 'checked in'}.`);
  const minutes = (a: Any) => form({ title: `Hours of ${name(a.volunteerId)}`, intro: 'Correct the time if the person forgot to check in or out.', submit: 'Confirm', initial: { hours: hours(a.minutes) || '' }, fields: [{ n: 'hours', l: 'Hours', full: true, req: true, ph: '3.5' }], onSubmit: (v) => { const h = Number(v.hours); if (!(h >= 0)) throw new Error('Enter the hours as a number.'); return save(() => api.post(`${V}/attendance`, { projectId: pid, volunteerId: a.volunteerId, out: true, minutes: Math.round(h * 60) }), 'Hours confirmed.'); } });
  return <>
    <Head kicker="Phase 7 · Real-world execution" title="See what is happening on the ground." sub="Track check-ins, task progress, blockers and field updates while people do the work.">{field && p && <button className="v-primary" onClick={add}>＋ Add field update</button>}</Head>
    <div className="v-grid v-stats"><Stat label="Expected attendance" value={expected.length} foot={p ? `${p.name} · ${fmt(p.startsAt)}` : 'No project'} /><Stat label="Checked in" value={att.length} foot={<><span className="v-up">{pct(att.length, expected.length)}%</span> of expected volunteers</>} /><Stat label="Tasks in progress" value={mine.filter((t: Any) => t.status === 'in_progress').length} foot={`Of ${plural(mine.length, 'task')}`} /><Stat label="Open blockers" value={blockers.length} foot="Coordinator attention" /></div>
    {!p ? <NoProject /> : <div className="v-grid v-columns"><div className="v-grid" style={col}>
      <Section title={<>Live project board · <ProjectPicker /></>} aside={<Pill s={p.status} />}>{mine.map((t: Any) => <TaskRow key={t.id} icon={<div className="v-activity-icon">{['reported_complete', 'verified'].includes(t.status) ? '✓' : t.status === 'blocked' ? '◇' : '◷'}</div>} title={t.title} small={`${plural(filled(t), 'volunteer')}${t.dueAt ? ` · due ${fmtAt(t.dueAt)}` : ''}`} right={<><Pill s={t.status} />{field && isOpen(p) && ['not_started', 'assigned', 'blocked'].includes(t.status) && <button className="v-secondary" onClick={() => void act(() => api.patch(`${V}/tasks/${t.id}`, { status: 'in_progress' }), 'Task started.')}>Start</button>}</>} />)}{!mine.length && <Empty>No tasks in this project.</Empty>}</Section>
      <Section title="Attendance" aside={<Pill>{att.length} of {expected.length}</Pill>}>{people.map((v) => { const a = att.find((x: Any) => x.volunteerId === v); return <TaskRow key={v} icon={<Avatar name={name(v)} />} title={name(v)} small={a ? `In ${fmtAt(a.checkedInAt)}${a.checkedOutAt ? ` · ${hours(a.minutes)} hrs` : ''}${a.confirmedBy ? ' · confirmed' : ' · self-reported'}` : 'Not checked in'} right={field && (isOpen(p) || p.status === 'completed') && <>{!a && <button className="v-secondary" onClick={() => void check(v, false)}>Check in</button>}{a && !a.checkedOutAt && <button className="v-secondary" onClick={() => void check(v, true)}>Check out</button>}{a && <button className="v-subtle-link" onClick={() => minutes(a)}>{a.confirmedBy ? 'Correct hours' : 'Confirm hours'}</button>}</>} />; })}{!people.length && <Empty>Confirm volunteers first; they appear here on the day.</Empty>}</Section>
    </div>
    <div className="v-grid" style={start}><Section title="Field update feed" aside={<Pill>Latest</Pill>}>{ups.map((u: Any) => <Row key={u.id} icon={u.kind === 'update' ? '◉' : '⚠'} title={u.kind === 'safety' ? 'Safety concern' : u.kind === 'blocker' ? 'Blocker reported' : 'Progress update'} text={u.body + (u.resolution ? ` — Resolved: ${u.resolution}` : '')} time={`${u.author} · ${fmtAt(u.createdAt)}`} action={field && u.kind !== 'update' && u.status === 'open' ? <button className="v-secondary" onClick={() => form({ title: 'Resolve issue', intro: u.body, submit: 'Mark resolved', fields: [{ n: 'resolution', l: 'What was done?', t: 'textarea', full: true, req: true }], onSubmit: (v) => save(() => api.post(`${V}/updates/${u.id}/resolve`, v), 'Issue resolved.') })}>Resolve</button> : undefined} />)}{!ups.length && <Empty>No field updates yet.</Empty>}</Section>
      <Notice title="Safety escalation">Any injury, safeguarding concern or unsafe condition must be routed immediately to the designated human lead and emergency services where appropriate. The agent is not an emergency responder.</Notice></div></div>}
  </>;
}

export function useEvidenceForm() {
  const { uploadChatFile } = useStore() as Any;
  return (tasks: Any[], send: (body: Any) => Promise<unknown>): FormSpec => ({ title: 'Submit evidence', intro: 'Photos of people need their permission.', submit: 'Submit for review', fields: [{ n: 'taskId', l: 'Task', t: 'select', o: opts(tasks, 'title'), ph: 'Whole project' }, { n: 'kind', l: 'Type', t: 'select', req: true, o: [['confirmation', 'Confirmation'], ['photo', 'Photo'], ['document', 'Document'], ['quantity', 'Measured result'], ['checklist', 'Checklist']] }, { n: 'quantity', l: 'Quantity (optional)', t: 'number', min: 0 }, { n: 'unit', l: 'Unit', ph: 'bags of waste' }, { n: 'file', l: 'Photo or document (optional)', t: 'file', full: true }, { n: 'note', l: 'What was done?', t: 'textarea', full: true, req: true }],
    onSubmit: async ({ file, ...v }) => { const f = file ? await uploadChatFile(file) : null; await send({ ...v, ...(f ? { fileId: f.id } : {}) }); } });
}
export function Verification() {
  const { ws, project: p, pid, tasks, projectName, form, act, save, manage, field } = useData(), evidenceForm = useEvidenceForm();
  const [show, setShow] = useState('submitted');
  const of = (s: string) => ws.evidence.filter((e: Any) => e.status === s), rows = show ? of(show) : ws.evidence;
  const mine = pid ? tasks(pid) : [], ev = ws.evidence.filter((e: Any) => e.projectId === pid), every = (list: Any[], f: (x: Any) => boolean) => list.length > 0 && list.every(f);
  const checks: [string, boolean][] = [['All tasks reported complete', every(mine, (t) => ['reported_complete', 'verified'].includes(t.status))], ['Photos or documents attached', ev.some((e: Any) => e.fileId)], ['All submitted evidence reviewed', every(ev, (e) => e.status !== 'submitted')], ['Coordinator verified every task', every(mine, (t) => t.status === 'verified')], ['Safety and blocker reports resolved', !ws.updates.some((u: Any) => u.projectId === pid && u.kind !== 'update' && u.status === 'open')]];
  const reviewForm = (e: Any) => form({ title: 'Review evidence', submit: 'Save review', intro: <><b>{projectName(e.projectId)}</b><br />{e.note || 'No note.'}{e.quantity != null && <><br />Reported: {e.quantity} {e.unit}</>}{e.fileId && <><br /><a href={`${V}/evidence/${e.id}/file`} target="_blank" rel="noreferrer">Open the attached file</a></>}</>, fields: [{ n: 'decision', l: 'Decision', t: 'select', req: true, full: true, o: [['verified', 'Verified: the outcome is confirmed'], ['clarification', 'Ask for clarification']] }, { n: 'note', l: 'Review note', t: 'textarea', full: true }], onSubmit: (v) => save(() => api.post(`${V}/evidence/${e.id}/review`, v), v.decision === 'verified' ? 'Evidence verified.' : 'Clarification requested.') });
  return <>
    <Head kicker="Phase 8 · Completion verification" title="Make sure completed work is evidenced." sub="Separate reported progress from reviewed and verified outcomes.">{field && p && <button className="v-primary" onClick={() => form(evidenceForm(mine, (b) => save(() => api.post(`${V}/evidence`, { projectId: pid, ...b }), 'Evidence submitted for review.')))}>＋ Add evidence</button>}</Head>
    <div className="v-grid v-stats"><Stat label="Evidence submitted" value={ws.evidence.length} foot="Across all projects" /><Stat label="Verified" value={of('verified').length} foot="Reviewed by coordinators" /><Stat label="Needs review" value={of('submitted').length} foot="Awaiting coordinator" /><Stat label="Clarification needed" value={of('clarification').length} foot="Evidence incomplete" /></div>
    <div className="v-grid v-columns"><Section title="Evidence review queue" aside={<select className="v-picker" aria-label="Show evidence" value={show} onChange={(e) => setShow(e.target.value)}><option value="submitted">Awaiting review</option><option value="clarification">Clarification needed</option><option value="verified">Verified</option><option value="">All</option></select>}>
      {rows.map((e: Any) => <Row key={e.id} icon={e.kind === 'photo' ? '▣' : '▤'} title={`${projectName(e.projectId)} · ${ws.tasks.find((t: Any) => t.id === e.taskId)?.title ?? 'Whole project'}`} text={<>{e.note || 'No note'}{e.quantity != null && ` · ${e.quantity} ${e.unit}`}<br />Submitted by {e.submitterName} · {fmtAt(e.createdAt)}{e.reviewNote && ` · Review: ${e.reviewNote}`}</>} pill={<Pill s={e.status} />} action={<div style={{ display: 'flex', gap: 6 }}>{e.fileId && <a className="v-secondary" style={{ textDecoration: 'none' }} href={`${V}/evidence/${e.id}/file`} target="_blank" rel="noreferrer">File</a>}{manage && e.status !== 'verified' && <button className="v-secondary" onClick={() => reviewForm(e)}>Review</button>}</div>} />)}{!rows.length && <Empty>Nothing here.</Empty>}
    </Section>
    <Section title="Verification checklist" aside={<ProjectPicker />}>{p ? <div className="v-checklist">{checks.map(([l, ok]) => <label className="v-check" key={l}><input type="checkbox" checked={ok} readOnly tabIndex={-1} /> {l}</label>)}</div> : <Empty>No project yet.</Empty>}<p style={{ fontSize: 9, color: 'var(--muted)', marginTop: 10 }}>The list follows your records. A volunteer's self-report is not automatically treated as verified impact.</p></Section></div>
  </>;
}

function Report({ r }: { r: Any }) {
  const d = r.data, q = (o: Any) => Object.entries(o ?? {}).map(([u, n]) => `${n} ${u}`).join(', ') || '—';
  return <div className="v-report"><p style={{ fontSize: 12 }}>{r.summary}</p><table><thead><tr><th></th><th>Planned</th><th>Reported</th><th>Verified</th></tr></thead><tbody>
    <tr><td>Volunteers</td><td>{d.planned.volunteers}</td><td>{d.reported.attended}</td><td>{d.verified.attended}</td></tr><tr><td>Hours</td><td>—</td><td>{d.reported.hours}</td><td>{d.verified.hours}</td></tr>
    <tr><td>Tasks</td><td>{d.planned.tasks}</td><td>{d.reported.tasksReported}</td><td>{d.verified.tasks}</td></tr><tr><td>Results</td><td>{d.project.outcomeTarget || '—'}</td><td>{q(d.reported.quantities)}</td><td>{q(d.verified.quantities)}</td></tr></tbody></table>
    <p style={{ fontSize: 10, color: 'var(--muted)' }}>Created {fmtAt(r.createdAt)} from stored evidence.</p><div className="v-action-row"><button className="v-secondary" onClick={() => void copy(r.summary)}>Copy summary</button><button className="v-secondary" onClick={() => window.print()}>Print</button></div></div>;
}
export function Impact() {
  const { ws, project: p, pid, name, projectName, act, show, field, manage } = useData(), msg = useMessageForm();
  const count = ws.attendance.reduce((o: Any, a: Any) => ({ ...o, [a.volunteerId]: (o[a.volunteerId] ?? 0) + 1 }), {}), came = Object.keys(count).length, back = Object.values(count).filter((n: Any) => n > 1).length, k = pct(back, came);
  const done = ws.projects.filter((x: Any) => ['completed', 'in_progress'].includes(x.status)), verified = done.filter((x: Any) => { const t = ws.tasks.filter((y: Any) => y.projectId === x.id); return t.length && t.every((y: Any) => y.status === 'verified'); });
  const results = (id: string) => { const o: Any = {}; for (const e of ws.evidence) if (e.projectId === id && e.status === 'verified' && e.quantity != null) o[e.unit || 'items'] = (o[e.unit || 'items'] ?? 0) + e.quantity; return Object.entries(o).map(([u, n]) => `${n} ${u}`).join(', '); };
  const making = async () => { const r = await act(() => api.post(`${V}/projects/${pid}/report`), 'Report prepared for your review.'); if (r) show(`Impact report · ${p.name}`, <Report r={r.report} />); };
  const next = ws.projects.filter((x: Any) => ['draft', 'published'].includes(x.status)).slice(0, 3);
  return <>
    <Head kicker="Phase 9 and 10 · Impact and retention" title="Show the difference the community made." sub="Evidence-backed reports, volunteer feedback and relationships that continue beyond one project.">{field && p && <div className="v-top-actions"><ProjectPicker /><button className="v-primary" onClick={() => void making()}>↗ Generate report</button></div>}</Head>
    <div className="v-grid v-stats"><Stat label="Verified projects" value={verified.length} foot="Every task verified" /><Stat label="Volunteer hours" value={ws.summary.confirmedHours} foot="Confirmed contributions" /><Stat label="Reports" value={ws.reports.length} foot="Built from stored evidence" /><Stat label="Returning volunteers" value={`${k}%`} foot="Participated more than once" /></div>
    <div className="v-grid v-columns"><div className="v-grid" style={col}>
      <Section title="Recent project outcomes" aside={<Pill tone="green">Evidence-backed</Pill>}>{done.length ? <div className="v-grid v-photo-grid">{done.slice(0, 6).map((x: Any) => <article className="v-card v-photo-card" key={x.id}><Photo category={x.category} /><div className="v-photo-body"><h4>{x.name}</h4><p>{results(x.id) ? `${results(x.id)} verified` : 'No measured result verified yet'}</p>{verified.includes(x) ? <Pill s="verified" /> : <Pill tone="amber">Review pending</Pill>}</div></article>)}</div> : <Empty>Outcomes appear once field work starts.</Empty>}</Section>
      <Section title="Impact reports">{ws.reports.length ? ws.reports.slice(0, 10).map((r: Any) => <Row key={r.id} icon="▥" title={projectName(r.projectId)} text={r.summary} time={fmtAt(r.createdAt)} action={<button className="v-secondary" onClick={() => show(`Impact report · ${projectName(r.projectId)}`, <Report r={r} />)}>Open</button>} />) : <Empty>No report yet.</Empty>}</Section>
      <Section title="Volunteer feedback" aside={<Pill>After-project survey</Pill>}>{ws.feedback.length ? ws.feedback.slice(0, 10).map((f: Any) => <Row key={f.id} icon={f.rating >= 4 ? '♡' : '◇'} title={f.comment ? `“${f.comment}”` : `${f.rating} of 5`} text={`${name(f.volunteerId)} · ${projectName(f.projectId)} · ${f.rating}/5`} action={<Pill tone={f.rating >= 4 ? 'green' : 'amber'}>{f.rating >= 4 ? 'Positive' : 'Action item'}</Pill>} />) : <Empty>Volunteers can leave feedback after a project.</Empty>}</Section>
    </div><div className="v-grid" style={start}>
      <Section title="Volunteer retention"><div style={{ fontSize: 28, fontWeight: 800 }}>{k}%</div><Progress value={k} label="Returning volunteers" /><p style={{ fontSize: 10, color: 'var(--muted)' }}>{back} of {plural(came, 'volunteer')} came back for another project.</p>{manage && next.length > 0 && <button className="v-secondary" onClick={() => msg.open(undefined, { kind: 'recruitment', audience: 'all', projectId: next[0].id })}>Prepare next-project invitations</button>}</Section>
      <Notice title="Impact integrity">Reports distinguish targets, self-reported results and verified outcomes. Do not publish beneficiary stories, names or photographs without appropriate permission.</Notice>
      <Section title="Next community opportunities">{next.map((x: Any) => <Row key={x.id} icon="✳" title={x.name} text={`${fmt(x.startsAt)}${x.location ? ` · ${x.location}` : ''}`} pill={<Pill s={x.status} />} />)}{!next.length && <Empty>No upcoming project planned.</Empty>}</Section>
    </div></div>
  </>;
}

const ActivityLine = ({ a, action }: { a: Any; action?: ReactNode }) => { const wait = a.status === 'awaiting_review'; return <Row icon={wait ? '✉' : a.status === 'attention' ? '⚠' : '✓'} title={a.title} text={a.detail} time={`${a.by} · ${fmtAt(a.createdAt)}`} pill={<div>{wait ? <Pill tone="amber">Approval requested</Pill> : a.status === 'attention' ? <Pill tone="red">Human review required</Pill> : a.status === 'failed' ? <Pill s="failed" /> : <Pill tone="green">Completed</Pill>}</div>} action={action} />; };
export function Activity() {
  const { ws, review, manage } = useData(), [runs, setRuns] = useState<Any[]>([]);
  useEffect(() => { api.get<Any>('/v1/execution/runs').then((r) => setRuns(r.workflowRuns ?? [])).catch(() => {}); }, [ws]);
  const pending = [...ws.projects.map((p: Any) => ({ ...p, title: `Publish project: ${p.name}` })), ...ws.messages.map((m: Any) => ({ ...m, title: `Send message: ${m.subject}` }))].filter((x) => x.status === 'awaiting_approval');
  const today = ws.activity.filter((a: Any) => new Date(a.createdAt).toDateString() === new Date().toDateString() && a.status !== 'awaiting_review').length;
  return <>
    <Head kicker="Agent activity · Transparent execution" title="See what the agent is doing." sub="Review completed work, running tasks and actions waiting for your approval."><span className="v-datepill">All projects · Recent</span></Head>
    <div className="v-grid v-stats"><Stat label="In progress" value={runs.filter((r) => ['queued', 'running'].includes(r.status)).length} foot="Your workflows running" /><Stat label="Needs your OK" value={pending.length} foot="Waiting for coordinator approval" /><Stat label="Recorded today" value={today} foot="Steps in the activity log" /><Stat label="Attention needed" value={ws.summary.issues} foot="Open blockers and safety reports" /></div>
    <div className="v-grid" style={col}>{pending.length > 0 && <Section title="Waiting for approval" aside={<Pill tone="amber">{pending.length} need review</Pill>}>{pending.map((x) => <Row key={x.id} icon="✳" title={x.title} text="Nothing happens until it is approved." action={manage && <button className="v-secondary" onClick={() => void review(x.actionId)}>Review</button>} />)}</Section>}
      <Section title="Recent agent activity"><div className="v-activity-list">{ws.activity.map((a: Any) => <ActivityLine key={a.id} a={a} />)}{!ws.activity.length && <Empty>No activity yet.</Empty>}</div></Section></div>
  </>;
}
