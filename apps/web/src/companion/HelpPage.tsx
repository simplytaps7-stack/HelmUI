// @ts-nocheck
import { useEffect, useState } from 'react';
import { api } from '../api';
import './login.css';

// The private page an emergency contact opens from an alert. No account needed. Only the button counts as an answer.
export default function HelpPage({ token }: { token: string }) {
  const [v, setV] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const load = async (path = '') => { try { setV(await api.post(`/v1/companion/help${path}`, { token })); setError(''); } catch (e: any) { setError(e?.message || 'This page did not open. Please call them directly.'); } };
  useEffect(() => { document.title = 'Someone needs help | Helm'; void load(); const t = setInterval(() => void load(), 20_000); return () => clearInterval(t); }, []);
  const at = v?.location;
  return <div className="hg-root hg-help"><main><section className="hg-login-card" aria-live="polite">
    {!v && <h1>{error || 'Opening…'}</h1>}
    {v && <>
      <h1>{v.state === 'ok' ? `${v.name} is OK now.` : v.state === 'answered' ? (v.by === v.you ? 'Thank you for helping.' : `${v.by} is helping ${v.name}.`) : `${v.name} asked for urgent help.`}</h1>
      <p>{v.state === 'ok' ? 'You do not need to do anything more.' : `Hello ${v.you}. ${v.name} asked for help at ${v.time}. Please call ${v.name} now.`}</p>
      {v.state !== 'ok' && <>
        {['open', 'unanswered'].includes(v.state) && <button className="hg-submit" disabled={busy} onClick={async () => { setBusy(true); await load('/answer'); setBusy(false); }}>I am helping</button>}
        {at && <a className="hg-submit hg-second" href={`https://www.google.com/maps/search/?api=1&query=${at.lat},${at.lng}`} target="_blank" rel="noreferrer">See where {v.name} was at {new Date(at.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</a>}
        <a className="hg-submit hg-second" href={`tel:${v.emergencyNumber}`}>Call {v.emergencyNumber}</a>
        <p>If you cannot reach {v.name}, call the emergency services. {v.emergencyNumber} is the number where {v.name} lives.</p>
      </>}
      {error && <div className="hg-notice hg-bad" role="alert" style={{ display: 'block' }}>{error}</div>}
    </>}
  </section></main></div>;
}
