// @ts-nocheck
import { useEffect, useState } from 'react';
import { api } from '../api';
import './feedback.css';

// Preliminary feedback (testimonial / issue / idea) with an optional screenshot, plus the guided tour for users and judges.
const KINDS = [
  { id: 'testimonial', label: 'Testimonial', hint: 'What did you like? May we quote you?' },
  { id: 'issue', label: 'Issue', hint: 'What went wrong, and on which screen?' },
  { id: 'idea', label: 'Idea', hint: 'What should we build or improve next?' },
  { id: 'other', label: 'Other', hint: 'Anything else you want to tell us.' },
];
const ME_KEY = 'helm.feedback.me';

// Phone screenshots are often large: shrink to max 1600px and JPEG so they stay under the 2 MB limit.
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
  useEffect(() => { if (open) { setKind(audience === 'judge' && defaultKind === 'testimonial' ? 'issue' : defaultKind); setErr(''); } }, [open, defaultKind]);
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
  return <div className="fb-overlay" onClick={onClose}><form className="fb-sheet-box fb-sheet" role="dialog" aria-modal="true" aria-label="Send feedback" onClick={(e) => e.stopPropagation()} onSubmit={submit}
    onPaste={(e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); void pick(f); } }}>
    <div className="fb-top"><span className="fb-code">FEEDBACK · {page || 'workspace'}</span><button type="button" className="v-secondary" aria-label="Close feedback" onClick={onClose}>✕</button></div>
    <h2 className="fb-title" style={{ margin: '8px 0 4px' }}>Help us improve Volunteer Agent</h2>
    {sent > 0 && <p className="fb-thanks" role="status">Thank you! {sent === 1 ? 'Your feedback was saved.' : `${sent} pieces of feedback saved.`} You can send more anytime.</p>}
    <div className="fb-filters" role="radiogroup" aria-label="I am a"><span className="fb-iam">I am a</span>{[['user', 'User'], ['judge', 'Judge']].map(([id, label]) => <button type="button" key={id} role="radio" aria-checked={audience === id} className={'fb-chip' + (audience === id ? ' on' : '')} onClick={() => pickAudience(id)}>{label}</button>)}</div>
    {audience === 'judge' && <p className="v-subtitle" style={{ margin: '0 0 6px' }}>Judges' feedback is private to the Volunteer Agent team and is never shown as a testimonial.</p>}
    <div className="fb-filters" role="radiogroup" aria-label="Feedback type">{KINDS.filter((x) => audience === 'user' || x.id !== 'testimonial').map((x) => <button type="button" key={x.id} role="radio" aria-checked={kind === x.id} className={'fb-chip' + (kind === x.id ? ' on' : '')} onClick={() => setKind(x.id)}>{x.label}</button>)}</div>
    {kind === 'testimonial' && <div className="fb-stars" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>★</button>)}</div>}
    <label className="fb-label">Your feedback<textarea className="fb-input" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={k.hint} aria-label="Your feedback" /></label>
    <div className="fb-shot">
      <label className="v-secondary" style={{ cursor: 'pointer' }}>{image ? 'Change screenshot' : 'Add screenshot'}<input type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="Screenshot file" onChange={(e) => void pick(e.target.files?.[0])} /></label>
      {image ? <><img src={image} alt="Screenshot preview" /><button type="button" className="v-subtle-link" onClick={() => setImage('')}>Remove</button></> : <small>Optional. You can also paste a screenshot here (Ctrl+V).</small>}
    </div>
    <div className="fb-row">
      <label className="fb-label">Name *<input className="fb-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-label="Your name" /></label>
      <label className="fb-label">Email *<input className="fb-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-label="Your email" /></label>
      <label className="fb-label">Phone (optional)<input className="fb-input" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" aria-label="Your phone (optional)" /></label>
    </div>
    {kind === 'testimonial' && <label className="fb-check"><input type="checkbox" checked={mayPublish} onChange={(e) => setMayPublish(e.target.checked)} /> You may show this as a testimonial with my name</label>}
    {err && <p role="alert" className="fb-err">{err}</p>}
    <div className="v-action-row"><button className="v-primary" type="submit" disabled={busy}>{busy ? 'Sending…' : sent ? 'Send more feedback' : 'Send feedback'}</button><button type="button" className="v-secondary" onClick={onClose}>Close</button></div>
    <p className="v-subtitle" style={{ marginBottom: 0 }}>Your feedback goes only to the Volunteer Agent team, to decide what to build next.</p>
  </form></div>;
}

// Guided tour: one step per screen, from the dashboard to sending feedback. Opens the right page itself.
export const TOUR = (staff: boolean) => staff ? [
  { page: 'overview', target: '.v-main', title: 'Welcome to Volunteer Agent', text: 'This is your organisation dashboard: projects, volunteers and what needs you today. Use Next, or Skip anytime.' },
  { page: 'projects', target: '.v-phase-strip', title: '1 · Projects', text: 'Create a project, let the agent prepare its tasks and resources, then request approval to publish it.' },
  { page: 'recruitment', target: '.v-stats', title: '2 · People', text: 'Confirm registrations, see suggested matches and ask volunteers to take a role.' },
  { page: 'chat', target: '.v-chat-side', title: '3 · Chat with the agent', text: 'Ask in plain words, for example "Create a tree plantation drive in Bhubaneswar next Sunday, need 30 volunteers".' },
  { page: 'activity', target: '.v-stats', title: '4 · You stay in control', text: 'Nothing is published or sent until you approve the exact text. Every step is recorded here.' },
  { page: '', target: '.fb-launch', title: '5 · Tell us what you think', text: 'Press Feedback on any screen: a testimonial, an issue or an idea, with a screenshot if you like.', feedback: true },
] : [
  { page: 'me', target: '.v-main', title: 'Welcome to Volunteer Agent', text: 'Join an open project here. After the coordinator confirms your place you can accept tasks, check in and report your work.' },
  { page: '', target: '.fb-launch', title: 'Tell us what you think', text: 'Press Feedback on any screen to send a testimonial, an issue or an idea.', feedback: true },
];

export function GuideTour({ staff, step, setStep, go, onFeedback }: { staff: boolean; step: number; setStep: (n: number) => void; go: (p: string) => void; onFeedback: () => void }) {
  const steps = TOUR(staff); const s = steps[step];
  useEffect(() => {
    if (!s) return;
    if (s.page) go(s.page);
    let el: Element | null = null;
    const t = setTimeout(() => { el = document.querySelector(s.target); el?.classList.add('tour-focus'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 350);
    return () => { clearTimeout(t); el?.classList.remove('tour-focus'); };
  }, [step]);
  if (!s) return null;
  const end = () => { localStorage.setItem(`helm.tour.done.${staff ? 'staff' : 'volunteer'}`, '1'); setStep(-1); };
  return <div className="tour-card" role="dialog" aria-label={`Guide step ${step + 1} of ${steps.length}`} aria-live="polite">
    <div className="fb-top"><span className="fb-code">GUIDE · STEP {step + 1} OF {steps.length}</span><button className="v-secondary" aria-label="Close guide" onClick={end}>✕</button></div>
    <h3>{s.title}</h3><p>{s.text}</p>
    <div className="tour-dots" aria-hidden="true">{steps.map((_, i) => <span key={i} className={i === step ? 'on' : ''} />)}</div>
    <div className="v-action-row">
      {step > 0 && <button className="v-secondary" onClick={() => setStep(step - 1)}>Back</button>}
      {s.feedback ? <button className="v-primary" onClick={() => { end(); onFeedback(); }}>Give feedback now</button> : <button className="v-primary" onClick={() => setStep(step + 1)}>Next</button>}
      <button className="v-subtle-link" onClick={end}>{s.feedback ? 'Finish' : 'Skip tour'}</button>
    </div>
  </div>;
}
