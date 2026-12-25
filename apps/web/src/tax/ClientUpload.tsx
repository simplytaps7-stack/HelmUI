// TN-2 / G6: page a client opens from the consultant's link (/r/<token>) to upload requested documents. No login.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { PRIVACY_VERSION } from '../ca/Legal';
import './tax-workspace.css';

type Req = { ref: string; client: string; period: string; expiresAt: string; deadline: string; explanation: string | null; docs: { doc: string; issue: string; received: number; unavailable: boolean; rejected: string | null; thread: { from: string; text: string; at: string }[] }[] };

export default function ClientUpload({ token }: { token: string }) {
  const [req, setReq] = useState(null as Req | null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(-1);
  const [msg, setMsg] = useState('');
  const [agreed, setAgreed] = useState(false);
  const load = () => api.get(`/v1/tax/requests/${encodeURIComponent(token)}`).then((r) => setReq((r as { request: Req }).request)).catch((e: any) => setError(e?.message || 'This link is not valid'));
  useEffect(() => { load(); }, [token]);

  async function send(index: number, file: File) {
    setBusy(index); setMsg('');
    try {
      const contentBase64 = await new Promise((ok: (v: string) => void, bad) => { const r = new FileReader(); r.onerror = () => bad(new Error('Could not read the file')); r.onload = () => ok(String(r.result).split(',').pop() || ''); r.readAsDataURL(file); });
      await api.post(`/v1/tax/requests/${encodeURIComponent(token)}/upload`, { index, name: file.name, mimeType: file.type || 'application/octet-stream', contentBase64, consent: PRIVACY_VERSION });
      setMsg(`Received “${file.name}”. Thank you.`); await load();
    } catch (e: any) { setMsg(`Not uploaded: ${e?.message || e}`); } finally { setBusy(-1); }
  }

  async function reply(index: number, kind: 'unavailable' | 'question', form: HTMLFormElement) {
    const text = String(new FormData(form).get('text') || '').trim(); if (!text) { setMsg('Write a short message first.'); return; }
    setBusy(index); setMsg('');
    try { await api.post(`/v1/tax/requests/${encodeURIComponent(token)}/reply`, { index, kind, text }); form.reset(); setMsg('Sent to your consultant.'); await load(); }
    catch (e: any) { setMsg(`Not sent: ${e?.message || e}`); } finally { setBusy(-1); }
  }

  return <div className="txw" style={{ minHeight: '100vh', padding: '40px 16px', background: '#faf7f2' }}>
    <main className="tx-panel" style={{ maxWidth: 720, margin: '0 auto', padding: 28 }}>
      <div className="tx-eyebrow">Secure document upload · helm</div>
      {error ? <><h1 style={{ fontSize: 24 }}>Link not available</h1><p role="alert">{error}</p></> : !req ? <p>Loading…</p> : <>
        <h1 style={{ fontSize: 24, margin: '6px 0' }}>Documents requested for {req.client}</h1>
        <p className="tx-sub">Tax notice {req.ref} · {req.period}. Upload each document below. Make sure it shows your name or PAN/GSTIN and the period it covers. Link valid until {new Date(req.expiresAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}.</p>
        {req.explanation && <div className="tx-evidence"><b>What this notice is about</b><br />{req.explanation}</div>}
        <label className="tx-evidence" style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer', marginTop: 12, fontSize: 14 }}><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.currentTarget.checked)} style={{ marginTop: 3 }} />
          <span>I agree that my consultant may use these documents to answer this tax notice. They are stored in HelmUI, and an AI service may help prepare the reply. I have read the <a href="/privacy" target="_blank" rel="noreferrer"><u>privacy notice</u></a>. To withdraw, contact your consultant.</span></label>
        <p><b>{req.docs.filter((d) => (d.received && !d.rejected) || d.unavailable).length} of {req.docs.length}</b> answered</p>
        <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0' }}>
          {req.docs.map((d, i) => <li key={i} style={{ borderTop: '1px solid #e3e9e5', padding: '12px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b>{d.doc}</b><span className="tx-sub">{d.rejected ? 'Please send again' : d.unavailable ? 'You said you do not have it' : d.received ? `✓ ${d.received} received` : 'Waiting'}</span></div>
            <div className="tx-sub" style={{ fontSize: 11, margin: '2px 0 6px' }}>For {d.issue}</div>
            <input type="file" aria-label={`Upload ${d.doc}`} disabled={busy >= 0 || !agreed} accept=".pdf,.txt,.csv,.xlsx,.docx,image/*" onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) send(i, f); e.currentTarget.value = ''; }} />{busy === i && ' Sending…'}
            {d.rejected && <p role="alert" style={{ color: 'var(--red)', margin: '6px 0' }}>Replacement needed: {d.rejected}</p>}
            {d.thread.map((m, k) => <p key={k} style={{ margin: '4px 0', fontSize: 12 }}><b>{m.from === 'ca' ? 'Consultant' : 'You'}:</b> {m.text}</p>)}
            <details style={{ marginTop: 6 }}><summary style={{ cursor: 'pointer', fontSize: 12 }}>Ask a question, or say you don't have it</summary>
              <form onSubmit={(e) => { e.preventDefault(); void reply(i, 'question', e.currentTarget); }}><textarea name="text" rows={2} maxLength={1000} aria-label={`Message about ${d.doc}`} style={{ width: '100%', margin: '6px 0' }} /><button className="tx-btn" disabled={busy >= 0}>Ask your consultant</button>{' '}<button type="button" className="tx-btn" disabled={busy >= 0} onClick={(e) => void reply(i, 'unavailable', e.currentTarget.form!)}>I don't have this</button></form></details>
          </li>)}
        </ul>
        {msg && <p role="status" style={{ marginTop: 12 }}>{msg}</p>}
      </>}
    </main>
  </div>;
}
