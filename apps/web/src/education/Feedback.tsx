// @ts-nocheck
import { useEffect, useState } from 'react';
import { api } from '../api';

// Preliminary feedback (testimonial / issue / idea) with an optional screenshot, plus a guided tour.
const KINDS = [
  { id: 'testimonial', label: 'Testimonial', hint: 'What did you like? May we quote you?' },
  { id: 'issue', label: 'Issue', hint: 'What went wrong, and on which screen?' },
  { id: 'idea', label: 'Idea', hint: 'What should we build or improve next?' },
  { id: 'other', label: 'Other', hint: 'Anything else you want to tell us.' },
];
const ME_KEY = 'helm.feedback.me';

// Shrink screenshots so they stay under the 2 MB limit.
export function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error('Please choose a PNG, JPG or WEBP image.'));
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)); const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      const out = c.toDataURL('image/jpeg', 0.85);
      out.length > 2.7e6 ? reject(new Error('The image is too large even after shrinking. Please crop it.')) : resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be read as an image.')); };
    img.src = url;
  });
}

export function FeedbackDialog({ open, onClose, page, defaultKind = 'testimonial' }: { open: boolean; onClose: () => void; page: string; defaultKind?: string }) {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(ME_KEY) || '{}'); } catch { return {}; } })();
  const [audience, setAudience] = useState(saved.audience || 'user'); const [kind, setKind] = useState(defaultKind); const [rating, setRating] = useState(0); const [message, setMessage] = useState('');
  const [name, setName] = useState(saved.name || ''); const [email, setEmail] = useState(saved.email || ''); const [phone, setPhone] = useState(saved.phone || '');
  const [mayPublish, setMayPublish] = useState(true); const [image, setImage] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [sent, setSent] = useState(0);
  useEffect(() => { if (open) { setKind(audience === 'judge' && defaultKind === 'testimonial' ? 'issue' : defaultKind); setErr(''); } }, [open, defaultKind, audience]);
  const pickAudience = (a: string) => { setAudience(a); if (a === 'judge' && kind === 'testimonial') setKind('issue'); };
  if (!open) return null;
  const pick = async (f?: File | null) => { if (!f) return; setErr(''); try { setImage(await shrinkImage(f)); } catch (e: any) { setErr(e.message); } };
  const reset = () => { setMessage(''); setRating(0); setImage(''); setErr(''); };
  const submit = async (e: any) => {
    e.preventDefault(); setErr('');
    if (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErr('Please enter your name and a valid email.');
    if (message.trim().length < 3) return setErr('Please write a few words.');
    setBusy(true);
    try {
      await api.post('/v1/feedback', { audience, kind, name: name.trim(), email: email.trim(), phone: phone.trim(), rating: kind === 'testimonial' && rating ? rating : null, message: message.trim(), page, mayPublish: kind === 'testimonial' && mayPublish, image: image || null });
      localStorage.setItem(ME_KEY, JSON.stringify({ name: name.trim(), email: email.trim(), phone: phone.trim(), audience }));
      setSent((n) => n + 1); reset();
    } catch (e: any) { setErr(e?.message || 'Could not send. Please try again.'); } finally { setBusy(false); }
  };
  const k = KINDS.find((x) => x.id === kind) || KINDS[0];
  return <div className="fb-overlay" onClick={onClose}><form className="fb-sheet" role="dialog" aria-modal="true" aria-label="Send feedback" onClick={(e) => e.stopPropagation()} onSubmit={submit}
    onPaste={(e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); void pick(f); } }}>
    <div className="fb-top"><span className="fb-code">FEEDBACK · {page || 'workspace'}</span><button type="button" className="edu-pillbtn" aria-label="Close feedback" onClick={onClose}>✕</button></div>
    <h2 className="fb-title">Help us improve HelmUI</h2>
    {sent > 0 && <p className="fb-thanks" role="status">Thank you! {sent === 1 ? 'Your feedback was saved.' : `${sent} pieces of feedback saved.`} You can send more anytime.</p>}
    <div className="fb-chips" role="radiogroup" aria-label="I am a"><span className="fb-iam">I am a</span>{[['user', 'User'], ['judge', 'Judge']].map(([id, label]) => <button type="button" key={id} role="radio" aria-checked={audience === id} className={'fb-chip' + (audience === id ? ' on' : '')} onClick={() => pickAudience(id)}>{label}</button>)}</div>
    {audience === 'judge' && <p className="fb-sub">Judges' feedback is private to the HelmUI team and is never shown as a testimonial.</p>}
    <div className="fb-chips" role="radiogroup" aria-label="Feedback type">{KINDS.filter((x) => audience === 'user' || x.id !== 'testimonial').map((x) => <button type="button" key={x.id} role="radio" aria-checked={kind === x.id} className={'fb-chip' + (kind === x.id ? ' on' : '')} onClick={() => setKind(x.id)}>{x.label}</button>)}</div>
    {kind === 'testimonial' && <div className="fb-stars" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>★</button>)}</div>}
    <label className="fb-label">Your feedback<textarea className="fb-input fb-textarea" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={k.hint} aria-label="Your feedback" /></label>
    <div className="fb-shot">
      <label className="edu-pillbtn" style={{ cursor: 'pointer' }}>{image ? 'Change screenshot' : 'Add screenshot'}<input type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="Screenshot file" onChange={(e) => void pick(e.target.files?.[0])} /></label>
      {image ? <><img src={image} alt="Screenshot preview" /><button type="button" className="edu-muted-link" onClick={() => setImage('')}>Remove</button></> : <small>Optional. You can also paste a screenshot here (Ctrl+V).</small>}
    </div>
    <div className="fb-row">
      <label className="fb-label">Name *<input className="fb-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-label="Your name" /></label>
      <label className="fb-label">Email *<input className="fb-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-label="Your email" /></label>
      <label className="fb-label">Phone (optional)<input className="fb-input" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" aria-label="Your phone (optional)" /></label>
    </div>
    {kind === 'testimonial' && <label className="fb-check"><input type="checkbox" checked={mayPublish} onChange={(e) => setMayPublish(e.target.checked)} /> You may show this as a testimonial with my name</label>}
    {err && <p role="alert" className="fb-err">{err}</p>}
    <div className="fb-actions"><button className="edu-pillbtn primary" type="submit" disabled={busy}>{busy ? 'Sending…' : sent ? 'Send more feedback' : 'Send feedback'}</button><button type="button" className="edu-pillbtn" onClick={onClose}>Close</button></div>
    <p className="fb-sub" style={{ marginBottom: 0 }}>Your feedback goes only to the HelmUI team, to decide what to build next.</p>
  </form></div>;
}

// Guided tour for education workspace.
export const TOUR = (role: 'teacher' | 'student') => role === 'teacher' ? [
  { page: 'overview', target: '.edu-main', title: 'Welcome to HelmUI', text: 'This is your teacher workspace. The tour shows the key areas. Use Next, or Skip anytime.' },
  { page: 'chat', target: '.edu-main', title: '1 · Ask Helm', text: 'Use the AI assistant for planning, drafts, summaries, and teaching support. Actions with side effects still require review.' },
  { page: 'activity', target: '.edu-main', title: '2 · Activity', text: 'Track what Helm and your workspace did, including approvals and task progress.' },
  { page: 'apps', target: '.edu-main', title: '3 · Apps & connectors', text: 'Connect Google/Microsoft tools and use them through existing Helm workflows.' },
  { page: '', target: '.fb-launch', title: '4 · Tell us what you think', text: 'Press Feedback on any screen: testimonial, issue, idea, with a screenshot if you like.', feedback: true },
] : [
  { page: 'overview', target: '.edu-main', title: 'Welcome to HelmUI', text: 'This is your student workspace. The tour shows the key areas. Use Next, or Skip anytime.' },
  { page: 'chat', target: '.edu-main', title: '1 · Ask your assistant', text: 'Use the AI assistant for study planning, research help, and drafts. Actions with side effects still require review.' },
  { page: 'assignments', target: '.edu-main', title: '2 · Assignments & goals', text: 'Use assignments, tasks, goals, and calendar sections to keep work organized.' },
  { page: 'files', target: '.edu-main', title: '3 · Documents & resources', text: 'Keep study materials and files in one place with existing Helm file tools.' },
  { page: '', target: '.fb-launch', title: '4 · Tell us what you think', text: 'Press Feedback on any screen: testimonial, issue, idea, with a screenshot if you like.', feedback: true },
];

export function GuideTour({ role, step, setStep, go, onFeedback }: { role: 'teacher' | 'student'; step: number; setStep: (n: number) => void; go: (p: string) => void; onFeedback: () => void }) {
  const steps = TOUR(role); const s = steps[step];
  useEffect(() => {
    if (!s) return;
    if (s.page) go(s.page);
    let el: Element | null = null;
    const t = setTimeout(() => { el = document.querySelector(s.target); el?.classList.add('tour-focus'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 250);
    return () => { clearTimeout(t); el?.classList.remove('tour-focus'); };
  }, [step]);
  if (!s) return null;
  const end = () => { localStorage.setItem(`helm.tour.done.${role}`, '1'); setStep(-1); };
  return <div className="tour-card" role="dialog" aria-label={`Guide step ${step + 1} of ${steps.length}`} aria-live="polite">
    <div className="fb-top"><span className="fb-code">GUIDE · STEP {step + 1} OF {steps.length}</span><button className="edu-pillbtn" aria-label="Close guide" onClick={end}>✕</button></div>
    <h3>{s.title}</h3><p>{s.text}</p>
    <div className="tour-dots" aria-hidden="true">{steps.map((_, i) => <span key={i} className={i === step ? 'on' : ''} />)}</div>
    <div className="fb-actions">
      {step > 0 && <button className="edu-pillbtn" type="button" onClick={() => setStep(step - 1)}>Back</button>}
      {s.feedback ? <button className="edu-pillbtn primary" type="button" onClick={() => { end(); onFeedback(); }}>Give feedback now</button> : <button className="edu-pillbtn primary" type="button" onClick={() => setStep(step + 1)}>Next</button>}
      <button className="edu-muted-link" type="button" onClick={end}>{s.feedback ? 'Finish' : 'Skip tour'}</button>
    </div>
  </div>;
}
