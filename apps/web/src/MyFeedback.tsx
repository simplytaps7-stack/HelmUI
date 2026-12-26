// @ts-nocheck
import { useEffect, useState } from 'react';
import { api } from './api';

// The user's own feedback and testimonials, each with Delete. Deleting removes it everywhere, including the public testimonials page.
type Mine = { id: string; kind: string; role: string; message: string; mayPublish: boolean; createdAt: string };
const LABEL: Record<string, string> = { testimonial: 'Testimonial', issue: 'Issue', idea: 'Idea', other: 'Other' };

export default function MyFeedback() {
  const [items, setItems] = useState<Mine[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => (api.get('/v1/feedback/mine') as Promise<{ feedback: Mine[] }>).then((r) => setItems(r.feedback)).catch(() => setItems([]));
  useEffect(() => { void load(); addEventListener('helm:feedback-saved', load); return () => removeEventListener('helm:feedback-saved', load); }, []);
  const remove = async (it: Mine) => {
    const what = it.kind === 'testimonial' && it.mayPublish ? 'It will also be removed from the public testimonials page.' : 'It will be removed from the HelmUI team inbox.';
    if (!window.confirm(`Delete this ${LABEL[it.kind] ?? 'item'}? ${what} This cannot be undone.`)) return;
    try { await api.delete(`/v1/feedback/${it.id}`); setErr(''); void load(); } catch (e: any) { setErr(String(e?.message || 'Could not delete. Try again.')); }
  };
  return <section id="my-feedback" aria-label="Your feedback and testimonials" style={{ marginTop: 14, padding: 14, border: '1px solid var(--line, #e5e0d6)', borderRadius: 12 }}>
    <h4 style={{ margin: '0 0 6px' }}>Your feedback and testimonials</h4>
    {items === null ? <p className="sub">Loading…</p> : items.length === 0 ? <p className="sub" style={{ margin: 0 }}>You have not sent any feedback or testimonials from this account yet.</p> : <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
      {items.map((it) => <li key={it.id} style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><b>{LABEL[it.kind] ?? it.kind}</b>{it.kind === 'testimonial' && it.mayPublish ? ' (public)' : ''} · {it.message}</span>
        <button type="button" className="btn light" onClick={() => void remove(it)} aria-label={`Delete ${LABEL[it.kind] ?? 'item'} from ${it.createdAt.slice(0, 10)}`}>Delete</button>
      </li>)}
    </ul>}
    {err && <p role="alert" className="fb-err">{err}</p>}
  </section>;
}
