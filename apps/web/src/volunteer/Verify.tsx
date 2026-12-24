import { useState } from 'react';
import { api } from '../api';
import { Empty, errText, fmtAt, Section, type Any } from './common';
import './dashboard.css';

// Platform reviewer page (/?verify): approves organisations before they may publish. Protected by VOL_ADMIN_KEY, kept for this tab only.
const KEY = 'vol.reviewKey';
export default function Verify() {
  const [key, setKey] = useState(sessionStorage.getItem(KEY) || ''), [orgs, setOrgs] = useState<Any[] | null>(null), [err, setErr] = useState(''), [notes, setNotes] = useState<Any>({});
  const call = async (path: string, body?: Any) => {
    const r = await fetch(`/v1/vol/admin/organizations${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Vol-Admin-Key': key }, body: body && JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j?.error?.message || `Request failed (${r.status})`); return j;
  };
  const load = async () => { setErr(''); try { setOrgs((await call('')).organizations); sessionStorage.setItem(KEY, key); } catch (e) { setOrgs(null); setErr(errText(e)); } };
  const decide = async (id: string, decision: string) => { try { await call(`/${id}`, { decision, note: notes[id] ?? '' }); await load(); } catch (e) { setErr(errText(e)); } };
  return <div className="v-app" style={{ display: 'block' }}><div className="v-content v-page" style={{ maxWidth: 820 }}>
    <div className="v-pagehead"><div><div className="v-kicker">Platform review</div><h1>Organisations awaiting verification</h1><div className="v-subtitle">A verified organisation can publish projects and recruit volunteers. Check the name, contact and policies first.</div></div></div>
    <form className="v-composer" style={{ marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); void load(); }}><input type="password" aria-label="Reviewer key" placeholder="Reviewer key (VOL_ADMIN_KEY)" value={key} onChange={(e) => setKey(e.target.value)} /><button className="v-primary">Open</button></form>
    {err && <p role="alert" style={{ color: 'var(--danger)', fontSize: 12 }}>{err}</p>}
    {orgs && !orgs.length && <div className="v-card"><Empty>Nothing is waiting for review.</Empty></div>}
    <div className="v-grid">{orgs?.map((o) => <Section key={o.id} title={o.name} aside={<span className="v-pill amber">Submitted {fmtAt(o.updatedAt)}</span>}>
      <p style={{ fontSize: 12, margin: '0 0 8px' }}>{o.description || 'No description.'}</p>
      <p style={{ fontSize: 11, color: 'var(--muted)', margin: 0 }}>{[o.contactEmail, o.contactPhone, o.locations.join(', '), o.workTypes.join(', ')].filter(Boolean).join(' · ')}</p>
      {o.policies && <p style={{ fontSize: 11, whiteSpace: 'pre-wrap' }}><b>Policies.</b> {o.policies}</p>}
      <div className="v-field v-full" style={{ marginTop: 10 }}><label htmlFor={`n-${o.id}`}>NOTE TO THE ORGANISATION</label><input id={`n-${o.id}`} value={notes[o.id] ?? ''} onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })} /></div>
      <div className="v-action-row"><button className="v-secondary" onClick={() => void decide(o.id, 'rejected')}>Decline</button><button className="v-primary" onClick={() => void decide(o.id, 'verified')}>Verify organisation</button></div>
    </Section>)}</div>
  </div></div>;
}
