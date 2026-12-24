// @ts-nocheck
import { useEffect, useState } from 'react';

// Owner's feedback results (/?feedback). No account: the FEEDBACK_ADMIN_KEY from apps/api/.env, kept for this browser tab only.
const KEY = 'helm.feedback.adminKey';
const call = async (path: string, key: string, init: any = {}) => {
  const r = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', 'X-Feedback-Key': key, ...(init.headers || {}) } });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j?.error?.message || `Request failed (${r.status})`); }
  return r;
};

function Shot({ id, k }: { id: string; k: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => { let u = ''; call(`/v1/feedback/admin/${id}/image`, k).then((r) => r.blob()).then((b) => { u = URL.createObjectURL(b); setUrl(u); }).catch(() => {}); return () => { if (u) URL.revokeObjectURL(u); }; }, [id]);
  return url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Screenshot sent with this feedback" style={{ maxWidth: 220, maxHeight: 140, borderRadius: 8, border: '1px solid #d8e4de' }} /></a> : <small>Loading screenshot…</small>;
}

export default function FeedbackAdmin() {
  const [key, setKey] = useState(sessionStorage.getItem(KEY) || ''); const [input, setInput] = useState('');
  const [data, setData] = useState<any>(null); const [kind, setKind] = useState(''); const [who, setWho] = useState(''); const [err, setErr] = useState('');
  const load = async (k = key) => {
    setErr('');
    try { const q = new URLSearchParams({ ...(kind ? { kind } : {}), ...(who ? { audience: who } : {}) }).toString(); const r = await call(`/v1/feedback/admin${q ? `?${q}` : ''}`, k); setData(await r.json()); sessionStorage.setItem(KEY, k); setKey(k); }
    catch (e: any) { setErr(e.message); if (/wrong/i.test(e.message)) { sessionStorage.removeItem(KEY); setKey(''); } }
  };
  useEffect(() => { if (key) void load(); }, [kind, who]);
  const mark = async (id: string, status: string) => { try { await call(`/v1/feedback/admin/${id}`, key, { method: 'PATCH', body: JSON.stringify({ status }) }); void load(); } catch (e: any) { setErr(e.message); } };
  const stars = (n: number | null) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');
  const s = data?.summary;

  return <div style={{ minHeight: '100vh', background: '#f7f5f0', fontFamily: 'DM Sans,sans-serif', color: '#24322c' }}>
    <main style={{ maxWidth: 1100, margin: '0 auto', padding: '28px 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div><div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', color: '#5f7a70' }}>HELMUI · EDUCATION FEEDBACK</div><h1 style={{ margin: '6px 0', fontSize: 34, lineHeight: 1.1 }}>What users and judges say</h1></div>
        {key && data && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="edu-pillbtn primary" onClick={async () => { try { const r = await call('/v1/feedback/admin/export.csv', key); const u = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = u; a.download = `helmui-feedback-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(u); } catch (e: any) { setErr(e.message); } }}>Download CSV</button><button className="edu-pillbtn" onClick={() => void load()}>Refresh</button><button className="edu-pillbtn" onClick={() => { sessionStorage.removeItem(KEY); setKey(''); setData(null); }}>Lock</button></div>}
      </div>

      {(!key || !data) && <div className="fb-sheet" style={{ position: 'static', margin: '10vh auto', maxWidth: 440 }}>
        <h2 className="fb-title">Feedback results</h2><p className="fb-sub">Enter the FEEDBACK_ADMIN_KEY from apps/api/.env.</p>
        <form onSubmit={(e) => { e.preventDefault(); void load(input.trim()); }}><input className="fb-input" type="password" aria-label="Feedback key" value={input} onChange={(e) => setInput(e.target.value)} style={{ width: '100%' }} />
          {err && <p className="fb-err" role="alert">{err}</p>}<div className="fb-actions" style={{ marginTop: 10 }}><button className="edu-pillbtn primary" type="submit" disabled={!input.trim()}>Open results</button></div></form>
      </div>}

      {key && data && <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 10, margin: '18px 0' }}>
          {[['total', s.total], ['from users', s.users], ['from judges', s.judges], ['new', s.new], ['avg rating', s.averageRating ?? '—'], ...Object.entries(s.byKind || {})].map(([label, value]: any) => <div key={label} style={{ background: '#fff', border: '1px solid #dde7e1', borderRadius: 14, padding: 14 }}><b style={{ display: 'block', fontSize: 22, color: '#1f4e45' }}>{String(value)}</b><small style={{ color: '#6c7a74' }}>{label}</small></div>)}
        </div>
        <div className="fb-chips" role="tablist" aria-label="From">{[['', 'Everyone'], ['user', 'Users'], ['judge', 'Judges']].map(([k, l]) => <button key={l} role="tab" aria-selected={who === k} className={'fb-chip' + (who === k ? ' on' : '')} onClick={() => setWho(k)}>{l}</button>)}</div>
        <div className="fb-chips" role="tablist" aria-label="Feedback type">{['', 'testimonial', 'issue', 'idea', 'other'].map((k) => <button key={k || 'all'} role="tab" aria-selected={kind === k} className={'fb-chip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>{k || 'All'}</button>)}</div>
        {err && <p className="fb-err" role="alert">{err}</p>}
        {!data.feedback.length && <p className="fb-sub">No feedback yet.</p>}
        {data.feedback.map((f: any) => <article key={f.id} style={{ background: '#fff', border: '1px solid #dde7e1', borderRadius: 16, padding: 16, marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><span className="fb-code">{f.audience === 'judge' ? 'JUDGE' : 'USER'} · {f.kind.toUpperCase()} · {f.role || '—'} · {f.page || '—'} · {new Date(f.createdAt).toLocaleString()}</span>
            <select aria-label="Status" value={f.status} onChange={(e) => void mark(f.id, e.target.value)}>{['new', 'reviewed', 'planned', 'done'].map((x) => <option key={x}>{x}</option>)}</select></div>
          {f.rating && <div style={{ color: '#c89b3c', fontSize: 18 }} aria-label={`${f.rating} of 5 stars`}>{stars(f.rating)}</div>}
          <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{f.message}</p>
          {f.hasImage && <Shot id={f.id} k={key} />}
          <small style={{ display: 'block', marginTop: 8, color: '#6f7c76' }}>{f.name} · <a href={`mailto:${f.email}`}>{f.email}</a>{f.phone ? ` · ${f.phone}` : ''}{f.kind === 'testimonial' && f.audience === 'user' ? (f.mayPublish ? ' · may be shown as a testimonial' : ' · private, do not publish') : ' · private'}</small>
        </article>)}
      </>}
    </main>
  </div>;
}
