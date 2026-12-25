// TN-2 / G6: page a client opens from the consultant's link (/r/<token>) to upload requested documents. No login.
import { useEffect, useState } from 'react';
import { api } from '../api';
import './tax-workspace.css';

type Req = { ref: string; client: string; period: string; expiresAt: string; docs: { doc: string; issue: string; received: number }[] };

export default function ClientUpload({ token }: { token: string }) {
  const [req, setReq] = useState(null as Req | null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(-1);
  const [msg, setMsg] = useState('');
  const load = () => api.get(`/v1/tax/requests/${encodeURIComponent(token)}`).then((r) => setReq((r as { request: Req }).request)).catch((e: any) => setError(e?.message || 'This link is not valid'));
  useEffect(() => { load(); }, [token]);

  async function send(index: number, file: File) {
    setBusy(index); setMsg('');
    try {
      const contentBase64 = await new Promise((ok: (v: string) => void, bad) => { const r = new FileReader(); r.onerror = () => bad(new Error('Could not read the file')); r.onload = () => ok(String(r.result).split(',').pop() || ''); r.readAsDataURL(file); });
      await api.post(`/v1/tax/requests/${encodeURIComponent(token)}/upload`, { index, name: file.name, mimeType: file.type || 'application/octet-stream', contentBase64 });
      setMsg(`Received “${file.name}”. Thank you.`); await load();
    } catch (e: any) { setMsg(`Not uploaded: ${e?.message || e}`); } finally { setBusy(-1); }
  }

  return <div className="txw" style={{ minHeight: '100vh', padding: '40px 16px', background: '#f4f7f5' }}>
    <main className="tx-panel" style={{ maxWidth: 720, margin: '0 auto', padding: 28 }}>
      <div className="tx-eyebrow">Secure document upload · helm</div>
      {error ? <><h1 style={{ fontSize: 24 }}>Link not available</h1><p role="alert">{error}</p></> : !req ? <p>Loading…</p> : <>
        <h1 style={{ fontSize: 24, margin: '6px 0' }}>Documents requested for {req.client}</h1>
        <p className="tx-sub">Tax notice {req.ref} · {req.period}. Upload each document below. Make sure it shows your name or PAN/GSTIN and the period it covers. Link valid until {new Date(req.expiresAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}.</p>
        <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0' }}>
          {req.docs.map((d, i) => <li key={i} style={{ borderTop: '1px solid #e3e9e5', padding: '12px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b>{d.doc}</b><span className="tx-sub">{d.received ? `✓ ${d.received} received` : 'Waiting'}</span></div>
            <div className="tx-sub" style={{ fontSize: 11, margin: '2px 0 6px' }}>For {d.issue}</div>
            <input type="file" aria-label={`Upload ${d.doc}`} disabled={busy >= 0} accept=".pdf,.txt,.csv,.xlsx,.docx,image/*" onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) send(i, f); e.currentTarget.value = ''; }} />{busy === i && ' Uploading…'}
          </li>)}
        </ul>
        {msg && <p role="status" style={{ marginTop: 12 }}>{msg}</p>}
      </>}
    </main>
  </div>;
}
