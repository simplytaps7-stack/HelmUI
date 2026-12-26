// @ts-nocheck
import { useEffect, useState } from 'react';
import { api } from '../api';
import MyFeedback from '../MyFeedback';

// Preliminary feedback (testimonial / issue / idea) with an optional screenshot, plus the guided tour for users and judges.
const KINDS = [
  { id: 'testimonial', label: 'Testimonial', hint: 'What did you like? May we quote you?' },
  { id: 'issue', label: 'Issue', hint: 'What went wrong, and on which screen?' },
  { id: 'idea', label: 'Idea', hint: 'What should we build or improve next?' },
  { id: 'other', label: 'Other', hint: 'Anything else you want to tell us.' },
];
const ME_KEY = 'helm.feedback.me';
// One tap fills the box, so nobody has to write from scratch. The user can still edit the text before sending.
const SUGGEST = {
  testimonial: [
    'Helm made our notice replies faster and clearer. I could see every request, the documents it needed, and what was still missing in one place. The approval step kept me in control of every answer before anything went out. It saved our team a lot of time on a difficult notice.',
    'The step-by-step workflow made a hard Section 142(1) notice easy to manage. Helm listed each question, the documents it needed, and which ones were still missing. I approved the wording at each stage, and nothing was sent without my sign-off. It is a practical tool for any tax practice.',
    'The evidence checks caught missing and mismatched documents before they became a problem. Helm flagged a file that belonged to another company, which I could have missed. The draft reply cited only what was actually on file. I trust it more because the CA stays in control at every step.',
    'Using Helm felt like having a careful assistant on every notice. The reply drafts were clear, and I could send any section back with changes. The workflow shows what happens next, so nothing is left to memory. I would recommend it to other tax consultants.',
  ],
  issue: ['Something did not work on this screen: ', 'A step got stuck or never finished: ', 'I could not find the button to: '],
  idea: ['It would help if Helm could ', 'A useful feature would be ', 'I would use this more if '],
  other: ['I have a question about ', 'Thank you. One thing I noticed: '],
};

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
  const [mayPublish, setMayPublish] = useState(true); const [showAs, setShowAs] = useState('Tax agent'); const [profileUrl, setProfileUrl] = useState(''); const [image, setImage] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [sent, setSent] = useState(0);
  useEffect(() => { if (open) { setKind(audience === 'judge' && defaultKind === 'testimonial' ? 'issue' : defaultKind); setErr(''); } }, [open, defaultKind]);
  const pickAudience = (a: string) => { setAudience(a); if (a === 'judge' && kind === 'testimonial') setKind('issue'); };
  if (!open) return null;
  const pick = async (f?: File | null) => { if (!f) return; setErr(''); try { setImage(await shrinkImage(f)); } catch (e: any) { setErr(e.message); } };
  const reset = () => { setMessage(''); setRating(0); setImage(''); setErr(''); setProfileUrl(''); };
  const submit = async (e: any) => {
    e.preventDefault(); setErr('');
    if (!name.trim() || (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) return setErr('Please enter your name, and a valid email if you give one.');
    if (message.trim().length < 3) return setErr('Please write a few words.');
    setBusy(true);
    try {
      await api.post('/v1/feedback', { audience, kind, name: name.trim(), email: email.trim(), phone: phone.trim(), rating: kind === 'testimonial' && rating ? rating : null, showAs: kind === 'testimonial' ? showAs : undefined, message: message.trim(), page, mayPublish: kind === 'testimonial' && mayPublish, image: image || null, profileUrl: kind === 'testimonial' ? profileUrl.trim() : '' });
      localStorage.setItem(ME_KEY, JSON.stringify({ name: name.trim(), email: email.trim(), phone: phone.trim(), audience }));
      setSent((n) => n + 1); reset();
    } catch (e: any) { setErr(e?.message || 'Could not send. Please try again.'); } finally { setBusy(false); }
  };
  const k = KINDS.find((x) => x.id === kind) || KINDS[0];
  return <div className="wf-overlay" onClick={onClose}><form className="wf-sheet fb-sheet" role="dialog" aria-modal="true" aria-label="Send feedback" onClick={(e) => e.stopPropagation()} onSubmit={submit}
    onPaste={(e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); void pick(f); } }}>
    <div className="wf-card-top"><span className="wf-code">FEEDBACK · {page || 'workspace'}</span><button type="button" className="btn light" aria-label="Close feedback" onClick={onClose}>✕</button></div>
    <h2 className="panel-title" style={{ margin: '8px 0 4px' }}>Help us improve HelmUI</h2>
    {sent > 0 && <p className="fb-thanks" role="status">Thank you! {sent === 1 ? 'Your feedback was saved.' : `${sent} pieces of feedback saved.`} You can send more anytime.</p>}
    <div className="wf-filters" role="radiogroup" aria-label="I am a"><span className="fb-iam">I am a</span>{[['user', 'User'], ['judge', 'Judge']].map(([id, label]) => <button type="button" key={id} role="radio" aria-checked={audience === id} className={'wf-chip' + (audience === id ? ' on' : '')} onClick={() => pickAudience(id)}>{label}</button>)}</div>
    {audience === 'judge' && <p className="sub" style={{ margin: '0 0 6px' }}>Judges' feedback is private to the HelmUI team and is never shown as a testimonial.</p>}
    <div className="wf-filters" role="radiogroup" aria-label="Feedback type">{KINDS.filter((x) => audience === 'user' || x.id !== 'testimonial').map((x) => <button type="button" key={x.id} role="radio" aria-checked={kind === x.id} className={'wf-chip' + (kind === x.id ? ' on' : '')} onClick={() => setKind(x.id)}>{x.label}</button>)}</div>
    {kind === 'testimonial' && <div className="fb-stars" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>★</button>)}</div>}
    {kind === 'testimonial' && <div className="wf-filters" role="radiogroup" aria-label="Shown as"><span className="fb-iam">Shown as</span>{['Tax agent', 'CA professional', 'Company'].map((x) => <button type="button" key={x} role="radio" aria-checked={showAs === x} className={'wf-chip' + (showAs === x ? ' on' : '')} onClick={() => setShowAs(x)}>{x}</button>)}</div>}
    <div className="fb-suggest" aria-label="Suggested text">{(SUGGEST[kind] || []).map((t) => <button type="button" key={t} className="btn light" onClick={() => setMessage(t)}>{t.length > 46 ? t.slice(0, 44) + '…' : t}</button>)}</div>
    <label className="fb-label">Your feedback<textarea className="search" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={k.hint} aria-label="Your feedback" /></label>
    <div className="fb-shot">
      <label className="btn light" style={{ cursor: 'pointer' }}>{kind === 'testimonial' ? (image ? 'Change ' + (showAs === 'Company' ? 'logo' : 'photo') : 'Add your ' + (showAs === 'Company' ? 'logo' : 'photo')) : (image ? 'Change screenshot' : 'Add screenshot')}<input type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label={kind === 'testimonial' ? 'Your photo file' : 'Screenshot file'} onChange={(e) => void pick(e.target.files?.[0])} /></label>
      {image ? <><img src={image} alt={kind === 'testimonial' ? 'Your photo preview' : 'Screenshot preview'} /><button type="button" className="textlink" onClick={() => setImage('')}>Remove</button></> : <small>{kind === 'testimonial' ? 'Optional. Shown on the public page only with your permission below.' : 'Optional. You can also paste a screenshot here (Ctrl+V).'}</small>}
    </div>
    <div className="fb-row">
      <label className="fb-label">Name *<input className="search" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-label="Your name" /></label>
      <label className="fb-label">Email (optional)<input className="search" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-label="Your email" /></label>
      <label className="fb-label">Phone (optional)<input className="search" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" aria-label="Your phone (optional)" /></label>
    </div>
    {kind === 'testimonial' && <label className="fb-label">Your profile link (optional: Google, website, LinkedIn…)<input className="search" value={profileUrl} onChange={(e) => setProfileUrl(e.target.value)} placeholder="https://share.google/…" aria-label="Your Google profile link (optional)" /><small>Any https link. Google links also give Helm your public name. The link is shown only if you agree to publish.</small></label>}
    {kind === 'testimonial' && <label className="fb-check"><input type="checkbox" checked={mayPublish} onChange={(e) => setMayPublish(e.target.checked)} /> You may show this as a testimonial with my name and role on the public page</label>}
    {err && <p role="alert" className="fb-err">{err}</p>}
    <div className="actions"><button className="btn" type="submit" disabled={busy}>{busy ? 'Sending…' : sent ? 'Send more feedback' : 'Send feedback'}</button><button type="button" className="btn light" onClick={onClose}>Close</button></div>
    <MyFeedback key={sent} />
    <p className="sub" style={{ marginBottom: 0 }}>Your feedback goes only to the HelmUI team, to decide what to build next.</p>
  </form></div>;
}

// Guided tour: one step per screen, from the dashboard to sending feedback. Opens the right page itself.
export const TOUR = (broker: boolean) => [
  { page: 'overview', target: '.main', title: 'Welcome to HelmUI', text: `This is your ${broker ? 'broker' : 'agent'} dashboard: today's leads, deals and what needs you. The tour shows the 5 things to try. Use Next, or Skip anytime.` },
  { page: 'leads', target: '[data-page="leads"]', title: '1 · Leads', text: 'Every enquiry lands here with a score, stage and next action. Open a lead to see its timeline, or add one with "New lead".' },
  { page: 'workflows', target: '.wf-grid', title: '2 · Workflows', text: 'Each card is a ready workflow with its steps. Press "View workflow", type the details, then "Run now". Try N1 Property onboarding or A4 Property match.' },
  { page: 'workflows', target: '.ai-topbtn', title: '3 · AI assistant', text: 'Ask in plain words, e.g. "run A11" or "what should I do today?". Runs show live, step by step, in the chat.' },
  { page: 'workflows', target: '[aria-label="Open cases"]', title: '4 · You stay in control', text: 'Nothing is sent to a client until you approve the exact message. Government portal steps (Form A, Ejari...) wait for you to enter the official number. Cases keep track here.' },
  { page: '', target: '.fb-launch', title: '5 · Tell us what you think', text: 'Press Feedback on any screen: a testimonial, an issue, an idea, with a screenshot if you like. Name and email are enough.', feedback: true },
];

export function GuideTour({ broker, step, setStep, go, onFeedback }: { broker: boolean; step: number; setStep: (n: number) => void; go: (p: string) => void; onFeedback: () => void }) {
  const steps = TOUR(broker); const s = steps[step];
  useEffect(() => {
    if (!s) return;
    if (s.page) go(s.page);
    let el: Element | null = null;
    const t = setTimeout(() => { el = document.querySelector(s.target); el?.classList.add('tour-focus'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 350);
    return () => { clearTimeout(t); el?.classList.remove('tour-focus'); };
  }, [step]);
  if (!s) return null;
  const end = () => { localStorage.setItem(`helm.tour.done.${broker ? 'broker' : 'agent'}`, '1'); setStep(-1); };
  return <div className="tour-card" role="dialog" aria-label={`Guide step ${step + 1} of ${steps.length}`} aria-live="polite">
    <div className="wf-card-top"><span className="wf-code">GUIDE · STEP {step + 1} OF {steps.length}</span><button className="btn light" aria-label="Close guide" onClick={end}>✕</button></div>
    <h3>{s.title}</h3><p>{s.text}</p>
    <div className="tour-dots" aria-hidden="true">{steps.map((_, i) => <span key={i} className={i === step ? 'on' : ''} />)}</div>
    <div className="actions">
      {step > 0 && <button className="btn light" onClick={() => setStep(step - 1)}>Back</button>}
      {s.feedback ? <button className="btn" onClick={() => { end(); onFeedback(); }}>Give feedback now</button> : <button className="btn" onClick={() => setStep(step + 1)}>Next</button>}
      <button className="textlink" onClick={end}>{s.feedback ? 'Finish' : 'Skip tour'}</button>
    </div>
  </div>;
}
