// Public testimonials page (/?testimonials). Shows only consenting consultants' public name, role, rating and words.
import { useEffect, useState } from 'react';

type T = { name: string; role: string; rating: number | null; message: string; date: string; photo: string | null; link: string | null };

export default function Testimonials() {
  const [rows, setRows] = useState(null as T[] | null); const [err, setErr] = useState('');
  useEffect(() => {
    fetch('/v1/feedback/public/testimonials').then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not load testimonials.')))).then((j) => setRows(j.testimonials)).catch((e) => setErr(e.message));
  }, []);
  return (
    <main style={{ maxWidth: 880, margin: '0 auto', padding: '32px 20px', fontFamily: 'inherit' }}>
      <h1 style={{ marginBottom: 6 }}>What tax consultants say about HelmUI</h1>
      <p style={{ color: '#5b6678', marginTop: 0 }}>Shared with permission. Names and roles only.</p>
      {err && <p role="alert">{err}</p>}
      {!rows && !err && <p>Loading…</p>}
      {rows && !rows.length && <p>No testimonials yet.</p>}
      {(rows || []).map((t, i) => (
        <figure key={i} style={{ border: '1px solid #e5e0d6', borderRadius: 12, padding: 18, margin: '0 0 14px' }}>
          {t.photo && <img src={t.photo} alt={`${t.role === 'Company' ? 'Logo of' : 'Photo of'} ${t.name}`} style={{ width: 56, height: 56, borderRadius: t.role === 'Company' ? 12 : '50%', objectFit: t.role === 'Company' ? 'contain' : 'cover', background: '#fff', float: 'left', marginRight: 12 }} />}
          <blockquote style={{ margin: 0, fontSize: 16 }}>“{t.message}”</blockquote>
          <figcaption style={{ marginTop: 10, color: '#5b6678', fontSize: 14 }}><b style={{ color: '#1b2333' }}>{t.name}</b>{t.role ? `, ${t.role}` : ''}{t.rating ? ` · ${'★'.repeat(t.rating)}` : ''}{t.link && <> · <a href={t.link} target="_blank" rel="noopener noreferrer">View profile</a></>}</figcaption>
        </figure>
      ))}
    </main>
  );
}
