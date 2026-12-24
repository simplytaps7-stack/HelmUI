import { lazy, Suspense, useEffect, useState } from 'react';
import { api } from '../api';
import ChatScreen from '../Chat';
import PlaybooksScreen from '../PlaybooksScreen';
import { useStore } from '../store';
import { Empty, errText, fmtAt, Form, Head, Pill, Row, Section, TaskRow, type Any } from './common';
import { useVol } from './context';
import { ORG_FIELDS } from './Home';
import { useInvite } from './pages';

const LiveAgentPanel = lazy(() => import('./LiveAgentPanel')); // keeps the call library out of the main bundle

export function Chat() {
  const { ws, me, ask } = useVol(), { aiBusy } = useStore() as Any;
  const ideas: [string, string][] = ws ? [['Create a park cleanup project', 'Create a community project for a park cleanup.'], ['Find available volunteers', 'Find volunteers available this weekend.'], ['Show blocked tasks', 'Which project tasks are blocked?'], ['Who has not confirmed?', 'Who has not confirmed yet?'], ['Prepare impact report', 'Prepare the project impact report.']]
    : [['Prepare for a cleanup day', 'What should I bring to a park cleanup?'], ['Improve my profile', 'Which skills are useful for community volunteering?']];
  return <>
    <Head kicker="Your AI operations coordinator" title="What should we get done?" sub="Ask Volunteer Agent to plan projects, coordinate volunteers or help move work forward." />
    <div className="v-chat-shell"><div className="v-card v-chat-main v-chat-live"><ChatScreen embedded computer={me.computer} starters={ideas} /></div>
      <aside className="v-card v-chat-side"><h4>You could ask me</h4>{ideas.map(([l, t]) => <button key={l} className="v-suggestion" disabled={aiBusy} onClick={() => ask(t)}>{l}</button>)}<hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '16px 0' }} /><h4>Human control stays central</h4><p style={{ fontSize: 9, color: 'var(--muted)' }}>The agent explains its actions and asks before publishing, messaging, spending money or making sensitive decisions.</p></aside></div>
  </>;
}

// The four playbooks of the design are real ones (V1-V4); the full builder, recorder and run history are below them.
const PLAYBOOKS: Any = {
  V1: ['Community project launch', 'From project idea to approved volunteer opportunity.', [['Capture objective and location', 'Step'], ['Draft tasks and resources', 'Step'], ['Coordinator approval', 'Approval']], 'the project idea, place, date and number of volunteers'],
  V2: ['Volunteer recruitment cycle', 'Prepare an opportunity, invite opted-in volunteers and track confirmations.', [['Check open roles and matches', 'Step'], ['Draft opportunity announcement', 'Step'], ['Approve, then send', 'Approval']]],
  V3: ['Event day coordination', 'Attendance, team check-ins, blockers and progress updates.', [['Check confirmations, roles and resources', 'Step'], ['Prepare the reminder', 'Step'], ['Approve, then send', 'Approval']]],
  V4: ['Project closeout and impact', 'Collect evidence, verify outcomes and prepare a report.', [['Check verified work and open items', 'Step'], ['Generate the impact report', 'Step'], ['Approve the thank-you message', 'Approval']]],
};
export function Workflows() {
  const { ws, form, ask, manage, project } = useVol(), [builder, setBuilder] = useState(!ws), [ready, setReady] = useState<string[]>([]);
  useEffect(() => { if (ws) api.get<Any>('/v1/vol/playbooks').then((r) => setReady(r.playbooks.map((p: Any) => p.code))).catch(() => {}); }, [Boolean(ws)]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = (code: string) => form({ title: `Run · ${PLAYBOOKS[code][0]}`, submit: 'Run in chat', intro: 'The run appears step by step in the chat and stops for your approval.', initial: { text: code === 'V1' ? '' : project?.name ?? '' }, fields: [code === 'V1' ? { n: 'text', l: 'Describe the project', t: 'textarea', full: true, req: true, ph: 'Create a tree plantation drive in Bhubaneswar next Sunday, need 30 volunteers' } : ws.projects.length ? { n: 'text', l: 'Project', t: 'select', full: true, req: true, o: ws.projects.map((p: Any) => [p.name, p.name]) } : { n: 'text', l: 'Project name', full: true, req: true }], onSubmit: (v) => { ask(`run ${code} ${v.text}`); } });
  return <>
    <Head kicker="Reusable playbooks" title="Reliable workflows for recurring work." sub="Use repeatable, reviewable processes for common volunteer operations.">{<button className="v-primary" onClick={() => setBuilder(!builder)}>{builder ? 'Close the builder' : '＋ Create workflow'}</button>}</Head>
    {ws && <div className="v-grid v-photo-grid" style={{ marginBottom: 14 }}>{Object.entries(PLAYBOOKS).map(([code, [name, text, steps]]: Any) => <Section key={code} title={name} aside={ready.includes(code) ? <Pill tone="green">Ready</Pill> : <Pill>Preparing</Pill>}><p style={{ fontSize: 10, color: 'var(--muted)', margin: 0 }}>{text}</p>{steps.map(([t, k]: string[], i: number) => <TaskRow key={t} title={`${i + 1}. ${t}`} right={<Pill tone={k === 'Step' ? 'green' : 'amber'}>{k}</Pill>} />)}<div className="v-action-row"><button className="v-secondary" onClick={() => setBuilder(true)}>View playbook</button>{manage && <button className="v-primary" disabled={!ready.includes(code)} onClick={() => run(code)}>Run</button>}</div></Section>)}</div>}
    {builder && <div className="v-card v-section-card v-tool"><PlaybooksScreen /></div>}
  </>;
}

export function Settings({ alerts }: { alerts: Any }) {
  const { ws, admin, manage, form, act, save, toast, me } = useVol(), store = useStore() as Any, invite = useInvite();
  const [over, setOver] = useState<Any>(null), [lead, setLead] = useState<Any>(null);
  const load = () => { api.get<Any>('/v1/workspace/overview').then(setOver).catch((e) => toast(errText(e))); };
  useEffect(() => { load(); api.get<Any>('/v1/re/settings').then(setLead).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const o = ws?.organization, id = store.agent.identity;
  const reset = async (scope: string) => { const r = await act(() => api.post<Any>('/v1/workspace/reset/preview', { scope })); if (!r) return; const line = (x: Any) => `${x.what}${x.count !== undefined ? ` (${x.count})` : ''}`;
    form({ title: 'Reset the workspace view', intro: <><b>Will be reset:</b> {r.reset.map(line).join(', ')}.<br /><b>Will be kept:</b> {r.kept.map(line).join(', ')}.</>, submit: 'Reset now', fields: [{ n: 'confirm', l: 'Type RESET to confirm', req: true, full: true }], onSubmit: (v) => save(() => api.post('/v1/workspace/reset', { scope, ...v }), 'Reset done.').then(() => { store.refresh(); load(); }) }); };
  const saveLead = async (patch: Any) => { const r = await api.patch<Any>('/v1/re/settings', patch); setLead((x: Any) => ({ ...x, ...r })); return r; };
  return <>
    <Head kicker="Settings" title="Your workspace, your rules." sub="Organisation profile, team, assistant and data." />
    <div className="v-grid v-columns"><div className="v-grid" style={{ gap: 14 }}>
      {o && <Section title="Organisation profile" aside={<Pill s={o.verification} />}>
        {o.verificationNote && <p style={{ fontSize: 11 }}>{o.verificationNote}</p>}
        {admin || manage ? <Form key={o.updatedAt} spec={{ title: '', submit: 'Save profile', initial: o, fields: ORG_FIELDS, extra: ['unverified', 'rejected'].includes(o.verification) && <button type="submit" value="verify" className="v-primary">Submit for verification</button>, onSubmit: async (v, b) => { await save(() => api.patch(`/v1/vol/organizations/${o.id}`, v), b ? undefined : 'Profile saved.'); if (b === 'verify') await save(() => api.post(`/v1/vol/organizations/${o.id}/verification`), 'Submitted. A platform reviewer checks the profile.'); } }} /> : <p style={{ fontSize: 11 }}>{o.description}</p>}
      </Section>}
      {ws && <Section title="Team" aside={manage && <button className="v-secondary" onClick={invite.open}>＋ Invite</button>}>{ws.members.map((m: Any) => <TaskRow key={m.id} title={m.name} small={m.email} right={admin ? <select className="v-picker" aria-label={`Role of ${m.name}`} value={m.role} onChange={(e) => { const role = e.target.value || null; if (role) void act(() => api.patch(`/v1/vol/members/${m.id}`, { role }), 'Role changed.'); else form({ title: `Remove ${m.name}?`, intro: 'The person loses access to this organisation.', fields: [], submit: 'Remove', onSubmit: () => save(() => api.patch(`/v1/vol/members/${m.id}`, { role: null }), 'Member removed.') }); }}><option value="admin">Administrator</option><option value="coordinator">Coordinator</option><option value="leader">Volunteer leader</option><option value="viewer">Viewer</option><option value="">Remove…</option></select> : <Pill>{m.role}</Pill>} />)}</Section>}
      <Section title="Assistant"><Form key={`${id.name}${id.tone}`} spec={{ title: '', submit: 'Save assistant', initial: { name: id.name, tone: id.tone }, fields: [{ n: 'name', l: 'Assistant name', req: true }, { n: 'tone', l: 'Tone', t: 'select', req: true, o: [['warm', 'Warm'], ['concise', 'Concise'], ['thoughtful', 'Thoughtful']] }], onSubmit: async (v) => { await store.saveIdentity(v); toast('Assistant saved.'); } }} /></Section>
      {ws && lead && <Section title="Live voice agent"><Suspense fallback={<Empty>Loading…</Empty>}><LiveAgentPanel cfg={lead} save={saveLead} toast={toast} /></Suspense></Section>}
    </div><div className="v-grid" style={{ alignContent: 'start', gap: 14 }}>
      <Section title="Account"><Row icon="♙" title={store.workspace.profile.name} text={store.workspace.profile.email} action={<button className="v-secondary" onClick={() => void store.signOut()}>Sign out</button>} /><Row icon="♧" title="Desktop alerts" text="Show new notifications on this device." action={<button className="v-secondary" role="switch" aria-checked={alerts.on} onClick={() => void alerts.toggle()}>{alerts.on ? 'On' : 'Off'}</button>} /></Section>
      {over && <Section title="Settings overview" aside={<button className="v-subtle-link" onClick={load}>Refresh</button>}>{over.groups.map((g: Any) => <div key={g.id} style={{ marginBottom: 12 }}><div className="v-eyebrow">{g.title}</div>{g.items.filter(([k]: Any) => k !== 'Workspace role' && !/lead/i.test(k)).map(([k, v]: Any) => <div className="v-kv" key={k}><span>{k}</span><span>{/^\d{4}-\d\d-\d\dT/.test(String(v)) ? fmtAt(v) : String(v)}</span></div>)}</div>)}</Section>}
      {over && <Section title="Reset and retention"><Row icon="◷" title="Weekly clean-up" text="Archives chats idle for 7 days and clears old read notifications." action={<button className="v-secondary" role="switch" aria-checked={over.maintenance.performanceReset} onClick={() => void act(() => api.patch('/v1/workspace/maintenance', { performanceReset: !over.maintenance.performanceReset }), 'Saved.').then(load)}>{over.maintenance.performanceReset ? 'On' : 'Off'}</button>} /><div className="v-action-row">{[['session', 'Reset chats'], ['workspace', 'Reset view'], ['full', 'Full reset']].map(([k, l]) => <button key={k} className="v-secondary" onClick={() => void reset(k)}>{l}</button>)}</div><p style={{ fontSize: 9, color: 'var(--muted)' }}>You see what is affected before anything happens. Projects, volunteers and approvals are kept.</p></Section>}
      {!ws && me.profiles.length === 0 && <div className="v-notice"><strong>No organisation yet</strong>Join a project or create an organisation from your home page.</div>}
    </div></div>
  </>;
}
