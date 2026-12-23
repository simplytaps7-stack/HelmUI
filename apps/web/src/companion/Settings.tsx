// @ts-nocheck
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { Field } from '../ui';
import { errText } from './tabs';

// Alerts, the assistant's identity, recording, and the reset that previews what goes and what stays.
export default function Settings({ alerts }) {
  const { agent, saveIdentity, autoWorkflowRecording, setAutoWorkflowRecording, threadId, notify } = useStore();
  const [name, setName] = useState(agent.identity?.name || 'Helm'), [weekly, setWeekly] = useState(null), [prev, setPrev] = useState(null), [word, setWord] = useState('');
  const keepThreadIds = threadId ? [threadId] : [];
  const load = () => api.get('/v1/workspace/overview').then((o) => setWeekly(!!o.maintenance?.performanceReset)).catch((e) => notify(errText(e)));
  useEffect(() => { void load(); }, []);
  const tryTo = async (fn) => { try { await fn(); } catch (e) { notify(errText(e)); } };
  const preview = (scope) => tryTo(async () => { setWord(''); setPrev(await api.post('/v1/workspace/reset/preview', { scope, keepThreadIds })); });
  const reset = () => tryTo(async () => { await api.post('/v1/workspace/reset', { scope: prev.scope, keepThreadIds, confirm: word }); if (prev.scope !== 'session') ['helm.desktopAlerts', 'helm:computeModeByThread'].forEach((k) => localStorage.removeItem(k)); window.location.reload(); });
  const line = (label, hint, on, change) => <div className="hd-row"><div className="hd-grow"><strong>{label}</strong><p>{hint}</p></div><button className={`hd-switch ${on ? 'hd-on' : ''}`} role="switch" aria-checked={!!on} aria-label={label} onClick={change}>{on ? 'On' : 'Off'}</button></div>;
  return <>
    <div className="hd-card hd-section"><div className="hd-head"><h3>Alerts and history</h3></div>
      {line('Alerts on this device', 'Shows your reminders outside the Helm window.', alerts.desktop, () => void alerts.toggleDesktop())}
      {line('Record browser and computer work', 'Keeps the steps, so Helm can repeat them.', autoWorkflowRecording, () => void setAutoWorkflowRecording(!autoWorkflowRecording))}
      {weekly !== null && line('Tidy up every week', 'Puts away chats and read notifications older than seven days.', weekly, () => void tryTo(async () => { await api.patch('/v1/workspace/maintenance', { performanceReset: !weekly }); await load(); }))}
    </div>
    <div className="hd-card hd-section"><div className="hd-head"><h3>Your assistant</h3></div><form className="hd-form" onSubmit={(e) => { e.preventDefault(); saveIdentity({ name: name.trim() }); notify('Saved.'); }}><Field label="Name of your assistant" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /><button className="hd-soft">Save name</button></form></div>
    <div className="hd-card hd-section"><div className="hd-head"><h3>Start fresh</h3></div><p className="hd-muted">See first what would go and what stays. Your people, reminders and notes are always kept.</p>
      <div className="hd-buttons">{[['session', 'Chats only'], ['workspace', 'Chats and view'], ['full', 'All settings']].map(([k, l]) => <button key={k} className={prev?.scope === k ? 'hd-primary' : 'hd-soft'} aria-pressed={prev?.scope === k} onClick={() => void preview(k)}>{l}</button>)}</div>
      {prev && <div className="hd-two hd-reset">{[['Will be reset', prev.reset], ['Will be kept', prev.kept]].map(([t, rows]) => <div key={t}><strong>{t}</strong><ul>{rows.map((r) => <li key={r.what}>{r.what}{r.count !== undefined ? `: ${r.count}` : ''}</li>)}</ul></div>)}
        <div className="hd-form"><Field label="Type RESET to confirm" value={word} onChange={(e) => setWord(e.target.value)} /><div className="hd-buttons"><button className="hd-danger" disabled={word !== 'RESET'} onClick={() => void reset()}>Reset now</button><button className="hd-soft" onClick={() => setPrev(null)}>Cancel</button></div></div></div>}
    </div>
  </>;
}
