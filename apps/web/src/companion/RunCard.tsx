// @ts-nocheck
import { useEffect, useState } from 'react';
import { api } from '../api';
import { LiveAudit, RUN_EVENTS } from '../GenerativeCards';
import { errText } from './tabs';

const WAY = { sms: 'text message', whatsapp: 'WhatsApp', email: 'email' };
/** One companion workflow in the chat: shows the exact message, asks, then says what happened. The steps stay one press away. */
export default function RunCard({ runId, title }) {
  const [run, setRun] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const load = () => api.get(`/v1/workflow-runs/${runId}`).then((r) => setRun(r.run)).catch(() => {});
  useEffect(() => {
    void load();
    const es = new EventSource(`/v1/workflow-runs/${runId}/events`);
    RUN_EVENTS.forEach((e) => es.addEventListener(e, load)); es.addEventListener('done', () => { void load(); es.close(); });
    return () => es.close();
  }, [runId]);
  const steps = Array.isArray(run?.stepStates) ? run.stepStates : [], out = (id) => steps.find((s) => s.id === id)?.output?.output;
  const waiting = steps.find((s) => s.status === 'waiting_approval'), actionId = waiting?.actionId, asked = !!steps.find((s) => s.id === 'ok')?.actionId, draft = out('draft'), end = out('finish'), denied = /denied/i.test(run?.error || '');
  const decide = async (d) => { setBusy(true); setError(''); try { await api.post(`/v1/actions/${actionId}/${d}`, { idempotencyKey: `ask:${actionId}:${d}` }); await load(); } catch (e) { setError(errText(e)); } finally { setBusy(false); } };
  return <div className="hd-run" data-testid="companion-run">
    {actionId && <div role="group" aria-label="Your answer is needed">
      {(draft?.messages || []).map((m, i) => <figure key={i}><figcaption>To {m.to}, by {WAY[m.channel] || m.channel}</figcaption><blockquote>{m.body}</blockquote></figure>)}
      <strong>{draft?.ask || 'Shall I send it?'}</strong>
      <div className="hd-buttons"><button className="hd-primary" disabled={busy} onClick={() => void decide('approve')}>{draft?.ask ? 'Yes, remember it' : 'Yes, send it'}</button><button className="hd-soft" disabled={busy} onClick={() => void decide('deny')}>No</button></div>
      {error && <p role="alert">{error}</p>}
    </div>}
    <div role="status">
      {asked && !waiting && end && <><p className="hd-pre">{end.say}</p>{end.links?.length > 0 && <div className="hd-buttons">{end.links.map((l) => <a key={l.href} className="hd-soft" href={l.href} target={l.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">{l.label}</a>)}</div>}</>}
      {denied && <p>All right. Nothing was sent or saved.</p>}
      {run && !['succeeded', 'failed', 'cancelled'].includes(run.status) && !waiting && <p>One moment…</p>}
    </div>
    <details><summary>{title}: see the steps</summary>
      <ol>{steps.map((s) => <li key={s.id}>{s.title}: {{ succeeded: 'done', failed: denied ? 'you said no' : 'did not work', waiting_approval: 'waiting for you', running: 'working', pending: 'not started' }[s.status] || s.status}</li>)}</ol>
      {run && <LiveAudit runId={runId} run={run} steps={steps} />}
    </details>
  </div>;
}
