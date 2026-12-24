// @ts-nocheck
// Agent, activity, workflows, browser and computer, connected apps, settings.
import { lazy, Suspense, useEffect, useState } from 'react';
import { api } from '../api';
import ChatScreen from '../Chat';
import { ActivityScreen, ComputerScreen } from '../Screens';
import { B, Empty, Form, Item, Load, Notice, PageHead, Panel, Tabs, Tag, count, fmtWhen, label, useAct, useApp, useLegal, useLoad } from './kit';

const PlaybooksScreen = lazy(() => import('../PlaybooksScreen'));

export const AgentPage = ({ matter }: any) => <><PageHead eyebrow="Workspace / AI agent" title="AI agent" sub="It reads your matters and library, and works in a browser or a computer when you switch mode." /><ChatScreen matter={matter} /></>;

export function ActivityPage() {
  const store = useApp(); useEffect(() => { store.refreshActivity(); }, []);
  return <><PageHead eyebrow="Workspace" title="Activity" sub="Every action, approval and change, with its result." /><ActivityScreen /></>;
}

export function WorkflowsPage() {
  const { go } = useLegal(); const dash = useLoad('/v1/legal/dashboard'); const s = dash.data?.stats; const pending = dash.data?.attention.history.reduce((n: number, x: any) => n + x.n, 0) || 0;
  return <><PageHead eyebrow="Workspace" title="Workflows" sub="The four legal workflows, and playbooks you build yourself." />
    <div className="lg-flows">{[['Legal knowledge ingestion', 'Upload → read pages → index sections → you check', 'library', s && count(s.sources, 'source')], ['Case history update', 'New document → proposed events → conflicts → you approve', 'history', pending ? count(pending, 'change') + ' to review' : 'Up to date'], ['Legal research', 'Question → exact passages → you verify each authority', 'research', s && `${s.unverified} to verify`], ['Document drafting', 'Approved facts → verified authorities → draft → you approve', 'drafting', dash.data && count(dash.data.attention.drafts.length, 'open draft')]].map(([t, d, to, n]: any) => <button type="button" className="lg-card" key={to} onClick={() => go({ page: to })}><h3>{t}</h3><p>{d}</p>{n && <Tag>{n}</Tag>}</button>)}</div>
    <Suspense fallback={<div className="lg-loading" role="status" aria-label="Loading"><i /><i /></div>}><PlaybooksScreen /></Suspense></>;
}

const SITES = [['India Code (Acts)', 'https://www.indiacode.nic.in/'], ['Supreme Court of India', 'https://www.sci.gov.in/'], ['eCourts judgments', 'https://judgments.ecourts.gov.in/'], ['e-Gazette', 'https://egazette.gov.in/']];
export function BrowserPage() {
  const store = useApp(); const { act, busy } = useAct();
  return <><PageHead eyebrow="Workspace" title="Browser & computer" sub="Open a site yourself, or let the agent work while you watch and take over." /><Panel title="Official legal sites"><div className="lg-chips">{SITES.map(([t, u]) => <button type="button" key={u} disabled={!!busy} onClick={() => act('open', async () => { store.open({ type: 'browser', browser: await store.createBrowser(u, 'browser') }); })}>{t} ↗</button>)}</div></Panel><ComputerScreen /></>;
}

export function AppsPage() {
  const { notify } = useLegal(); const [q, setQ] = useState(''); const load = useLoad('/v1/connections/catalog'); const { act, busy } = useAct();
  useEffect(() => { const p = new URLSearchParams(window.location.search); const c = p.get('connected'); if (c) { notify(`${c}: ${label(p.get('status') || 'updated')}`); p.delete('connected'); p.delete('status'); window.history.replaceState({}, '', `?${p}`); } }, []);
  const connect = (x: any) => act(x.provider, async () => { const r = await api.post(`/v1/connections/${encodeURIComponent(x.provider)}/start`, {}); if (r?.redirectUrl) window.location.href = r.redirectUrl; else load.reload(); });
  return <><PageHead eyebrow="Workspace" title="Connected apps" sub="Email, calendar and files the agent may use. Sending still needs your approval." />
    <div className="lg-toolbar"><input type="search" aria-label="Find an app" placeholder="Find an app" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <Load of={load}>{(d) => { const rows = (d.items || []).filter((x: any) => `${x.name} ${x.provider}`.toLowerCase().includes(q.toLowerCase())); return <Panel>{rows.slice(0, 60).map((x: any) => { const on = x.connection?.status === 'connected'; return <Item key={x.provider} icon={(x.name || '?')[0].toUpperCase()} title={x.name} sub={x.connection?.accountLabel || x.description || label(x.category)}>{on ? <><Tag s="active">Connected</Tag><B busy={busy === x.provider} onClick={() => act(x.provider, () => api.delete(`/v1/connections/${encodeURIComponent(x.connection.id)}`), `${x.name} disconnected.`).then(load.reload)}>Disconnect</B></> : <B busy={busy === x.provider} onClick={() => connect(x)}>Connect</B>}</Item>; })}{!rows.length && <Empty title="No apps to show">{q ? 'Try another name.' : 'The person who runs this workspace has to add a connector key first.'}</Empty>}{rows.length > 60 && <p className="lg-muted">Type a name to see more.</p>}</Panel>; }}</Load></>;
}

export function SettingsPage({ alerts }: { alerts: { on: boolean; toggle: () => void } }) {
  const store = useApp(); const { route, go, notify } = useLegal(); const tab = route.tab || 'account'; const over = useLoad('/v1/workspace/overview'); const { act, busy } = useAct(); const [scope, setScope] = useState(''); const [prev, setPrev] = useState<any>(null); const [word, setWord] = useState('');
  const id = store.agent.identity;
  return <><PageHead eyebrow="Workspace" title="Settings" sub={store.workspace.profile.email}><B onClick={() => store.signOut().then(() => go({ page: 'login' }, true))}>Sign out</B></PageHead>
    <Tabs name="Settings sections" tabs={[['account', 'Account'], ['agent', 'Agent identity'], ['workspace', 'Workspace']]} value={tab} onChange={(t) => go({ page: 'settings', tab: t }, true)} />
    {tab === 'account' && <><Panel title="Password"><p className="lg-muted">Signed in with Google only? Leave the current password empty to set a first one.</p><Form fields={[{ name: 'currentPassword', label: 'Current password', type: 'password' }, { name: 'newPassword', label: 'New password', type: 'password', required: true, hint: 'At least 10 characters' }]} submit="Save password" onSubmit={async (v) => { await api.post('/v1/auth/password/change', { newPassword: v.newPassword, ...(v.currentPassword ? { currentPassword: v.currentPassword } : {}) }); notify('Password saved.'); }} /></Panel>
      <Panel title="Notifications"><Item title="Alerts on this device" sub="Hearings, deadlines and documents ready to review"><B aria-pressed={alerts.on} onClick={alerts.toggle}>{alerts.on ? 'Turn off' : 'Turn on'}</B></Item></Panel></>}
    {tab === 'agent' && <Panel title="Agent identity"><Form key={id.name + id.tone + id.pov} initial={id} fields={[{ name: 'name', label: 'Name', required: true, half: true }, { name: 'tone', label: 'Tone', required: true, half: true, options: ['warm', 'concise', 'thoughtful'].map((x) => [x, label(x)]) }, { name: 'pov', label: 'How it should work for you', type: 'textarea', placeholder: 'I practise mainly in the High Court of Karnataka. Keep answers short and cite the page first.' }]} submit="Save identity" onSubmit={async (v) => { await store.saveIdentity(v); notify('Identity saved.'); }} /></Panel>}
    {tab === 'workspace' && <Load of={over}>{(d) => <><div className="lg-flows">{d.groups.map((g: any) => <Panel key={g.id} title={g.title}><dl className="lg-dl">{g.items.map(([k, v]: any) => <div key={k}><dt>{k}</dt><dd>{/^\d{4}-\d\d-\d\dT/.test(v) ? fmtWhen(v) : v}</dd></div>)}</dl></Panel>)}</div>
      <Panel title="Clean up"><Item title="Weekly tidy-up" sub="Archives old chats and clears read notifications every week. Your legal work is not touched."><B aria-pressed={d.maintenance.performanceReset} busy={!!busy} onClick={() => act('m', () => api.patch('/v1/workspace/maintenance', { performanceReset: !d.maintenance.performanceReset })).then(over.reload)}>{d.maintenance.performanceReset ? 'Turn off' : 'Turn on'}</B></Item>
        <div className="lg-row">{[['session', 'Reset sessions'], ['full', 'Reset settings too']].map(([k, t]) => <B key={k} busy={!!busy} onClick={() => act('p', async () => { setScope(k); setWord(''); setPrev(await api.post('/v1/workspace/reset/preview', { scope: k, keepThreadIds: [] })); })}>{t}…</B>)}</div>
        {prev && <div className="lg-reset"><div><h3>Will be reset</h3><ul className="lg-ul">{prev.reset.map((r: any) => <li key={r.what}>{r.what}{r.count !== undefined && ` (${r.count})`}</li>)}</ul></div><div><h3>Will be kept</h3><ul className="lg-ul">{prev.kept.map((r: any) => <li key={r.what}>{r.what}{r.count !== undefined && ` (${r.count})`}</li>)}</ul></div>
          <div className="lg-toolbar"><input aria-label="Type RESET to confirm" placeholder="Type RESET to confirm" value={word} onChange={(e) => setWord(e.target.value)} /><B onClick={() => setPrev(null)}>Keep everything</B><B kind="danger" disabled={word !== 'RESET'} busy={!!busy} onClick={() => act('r', () => api.post('/v1/workspace/reset', { scope, keepThreadIds: [], confirm: word }), 'Reset done.').then((r) => { if (r) { setPrev(null); over.reload(); store.refresh(); } })}>Reset now</B></div></div>}</Panel></>}</Load>}</>;
}
