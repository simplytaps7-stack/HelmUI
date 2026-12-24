// @ts-nocheck
// Public site and sign-in. Layout from Docs/lawer (website and login designs).
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import './site.css';

const PHOTO = 'https://upload.wikimedia.org/wikipedia/commons/4/4a/Supreme_Court_of_India%2C_inside_view_07.jpg';
const CREDIT = 'https://commons.wikimedia.org/wiki/File:Supreme_Court_of_India,_inside_view_07.jpg';
export const Mark = () => <span className="ls-mark" aria-hidden="true"><span>H</span></span>;

// Line art (own drawings): used as artwork and as the backdrop when the photo cannot load.
export const Court = ({ className = '' }: { className?: string }) => <svg className={className} viewBox="0 0 500 260" fill="none" aria-hidden="true"><g stroke="#d9c4a9" strokeWidth="1.2" opacity=".8"><path d="M25 245H475M50 235H450M65 225H435M80 215H420M95 205H405M110 195H390" /><path d="M100 195V105H400V195M120 105V75H380V105M140 75V58H360V75M165 58C165 15 335 15 335 58M250 15V0M240 5H260" /><path d="M115 115V195M145 115V195M175 115V195M205 115V195M295 115V195M325 115V195M355 115V195M385 115V195M125 115V195M155 115V195M185 115V195M195 115V195M305 115V195M335 115V195M365 115V195M375 115V195" /><path d="M225 195V145H275V195M225 145Q250 120 275 145M100 130H55V195H100M400 130H445V195H400M55 130V115H100M400 115H445V130M65 140V195M80 140V195M420 140V195M435 140V195" /><path d="M145 68H355M185 45H315M200 30H300" /><circle cx="250" cy="85" r="7" /></g></svg>;
const Book = () => <svg viewBox="0 0 400 330" fill="none" aria-hidden="true"><rect width="400" height="330" fill="#1b2a40" /><g stroke="#d9c4a9" strokeWidth="1.4"><rect x="118" y="38" width="164" height="224" rx="4" /><path d="M130 38V262M282 46l8 6v216H128l-8-6" /><circle cx="206" cy="122" r="30" /><circle cx="206" cy="122" r="22" /><path d="M206 92V152M176 122H236M185 101L227 143M227 101L185 143M160 182H252M172 196H240M160 222H252" /></g></svg>;
const Shelf = () => <svg viewBox="0 0 400 330" fill="none" aria-hidden="true"><rect width="400" height="330" fill="#24324a" /><g stroke="#d9c4a9" strokeWidth="1.3">{[70, 170, 270].map((y, r) => <g key={y}><path d={`M30 ${y}H370`} />{[...Array(14)].map((_, i) => { const h = 46 + ((i * 7 + r * 13) % 24); return <path key={i} d={`M${42 + i * 23} ${y}V${y - h}h17V${y}M${46 + i * 23} ${y - h + 10}h9`} />; })}</g>)}</g></svg>;
const Circles = () => <svg className="ls-circles" viewBox="0 0 700 1000" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true"><g stroke="#a8b5c5" opacity=".15">{[330, 260, 180, 90].map((r) => <circle key={r} cx="580" cy="240" r={r} />)}<path d="M580-200V700M130 240H1000M250-90L910 570M250 570L910-90" /></g><g stroke="#d9c4a9" opacity=".3"><circle cx="580" cy="240" r="140" />{[[580, 170], [580, 310], [510, 240], [650, 240]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="70" />)}</g></svg>;
const Photo = ({ alt }: { alt: string }) => <img src={PHOTO} alt={alt} loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />;

export function Landing({ go }: { go: (page: 'login' | 'signup') => void }) {
  const [menu, setMenu] = useState(false); const start = () => go('signup');
  return <div className="ls-site"><div className="ls-wrap">
    <nav className="ls-nav" aria-label="Main"><a className="ls-brand" href="/">HelmUI.</a>
      <div className={`ls-navlinks ${menu ? 'open' : ''}`} id="ls-links">{[['#product', 'Product'], ['#workflow', 'Workflows'], ['#security', 'Security']].map(([h, t]) => <a key={h} href={h} onClick={() => setMenu(false)}>{t}</a>)}</div>
      <div className="ls-navright"><button className="ls-text" onClick={() => go('login')}>Sign in</button><button className="ls-btn dark" onClick={start}>Get started</button><button className="ls-menu" aria-label="Menu" aria-expanded={menu} aria-controls="ls-links" onClick={() => setMenu(!menu)}>☰</button></div></nav>
    <header className="ls-hero"><div className="ls-eyebrow">The intelligent workspace for modern lawyers</div><h1>Legal work,<br />without limits.</h1><p>One workspace for legal research, case history, documents and the work that moves justice forward.</p>
      <div className="ls-actions"><button className="ls-btn dark" onClick={start}>Get started</button><a className="ls-btn" href="#product">Explore the platform ↗</a></div>
      <div className="ls-photo"><Court className="ls-photo-art" /><Photo alt="The Supreme Court of India" /><div><small>THE FUTURE OF LEGAL PRACTICE</small><h2>Clarity in<br />every case.</h2><p>From the Constitution to the courtroom.<br />One workspace for modern Indian lawyers.</p><a href="#product" className="ls-btn light">Discover HelmUI ↗</a></div></div></header>
    <div className="ls-trust"><div className="ls-eyebrow">Built for the entire legal workflow</div><div>{['Research.', 'Case History.', 'Precedents.', 'Drafting.', 'Verification.'].map((x) => <span key={x}>{x}</span>)}</div></div>

    <section className="ls-section"><div className="ls-sechead"><div><div className="ls-eyebrow">01 / The world of law</div><h2>Grounded in law.<br />Designed for lawyers.</h2></div><p>Your own Acts, books, journals and judgments, read page by page, so every answer leads back to its source.</p></div>
      <div className="ls-grid">{[[<Book />, '01 / Legal knowledge', 'The Constitution.'], [<><Court className="ls-photo-art" /><Photo alt="Inside the Supreme Court of India" /></>, '02 / The judiciary', 'The courtroom.'], [<Shelf />, '03 / The profession', 'The library.']].map(([art, k, t]: any) => <article key={t}>{art}<div><small>{k}</small><h3>{t}</h3></div></article>)}</div>
      <div className="ls-credit">Court photograph: <a href={CREDIT} target="_blank" rel="noreferrer">Wikimedia Commons</a>.</div></section>

    <section className="ls-section" id="product"><div className="ls-sechead"><div><div className="ls-eyebrow">02 / The platform</div><h2>Meet your work<br />where it is.</h2></div><p>From the first client conversation to the final hearing, everything stays connected.</p></div>
      <div className="ls-features">
        <article><div className="ls-preview"><div className="ls-mock"><em>Source linked</em><h4>Legal research</h4><p>Constitution of India · Article 21</p><i /><i className="s" /><em>Page 42 ↗</em></div></div><h3>Research with confidence.</h3><p>Ask a question and get exact passages from your library, each with its page. You verify every authority before it reaches a draft.</p></article>
        <article><div className="ls-preview b"><div className="ls-mock"><small>CASE HISTORY</small><h4>Property dispute</h4><p>● Agreement signed</p><p>● Legal notice issued</p><p>○ Court order · Needs review</p><em>Version 3</em></div></div><h3>Never lose the case history.</h3><p>New documents propose changes. You approve them, and every approved version is kept for good.</p></article>
        <article><div className="ls-preview c"><div className="ls-mock"><small>DRAFT / REVIEW REQUIRED</small><h4>Hearing note</h4><i /><i /><i className="s" /><p>Supporting evidence · 3 sources</p><em>Ready for review</em></div></div><h3>Draft with greater clarity.</h3><p>Prepare notices, petitions and hearing notes from approved facts and verified sources only.</p></article>
      </div></section>

    <section className="ls-section ls-work" id="workflow"><div><div className="ls-eyebrow">03 / One connected workspace</div><h2>Less searching.<br />More practicing.</h2><p>Give the legal agent an instruction. It works across your library, documents and case history, and can use a browser or a computer while you watch.</p>
      <ol>{['Upload books, journals and case documents', 'Build and verify your case chronology', 'Research, draft and prepare for hearings', 'Review and approve important actions'].map((x, i) => <li key={x}><span>0{i + 1}</span>{x}</li>)}</ol></div>
      <div className="ls-window" aria-hidden="true"><div><i /><i /><i /></div><section><small>HELMUI / AI AGENT</small><h3>Good morning.</h3><p>Prepare me for the next hearing in the property dispute.</p><p><em>Plan</em>Review the approved case history<br />Check earlier court directions<br />Find passages for and against<br />Prepare a source-linked hearing note</p><span>Ask anything about your legal work… ↗</span></section></div></section>

    <section className="ls-vision" id="security"><div><div className="ls-eyebrow">04 / Our principle</div><h2>Intelligence.<br />With integrity.</h2></div><div><p>Legal work demands more than fast answers. It demands reliable sources, confidentiality and accountability.</p><p>HelmUI is built around source checks, separate matters, version history and human approval. The lawyer makes the final decision, always.</p></div></section>
  </div>
  <section className="ls-cta"><div className="ls-eyebrow">A better way to practice</div><h2>Make room for<br />what matters.</h2><p>Your cases. Your judgment. Better tools.</p><button className="ls-btn" onClick={start}>Create your workspace ↗</button></section>
  <footer className="ls-wrap ls-foot"><span className="ls-brand">HelmUI.</span><span>Legal intelligence, without limits.</span><span>© {new Date().getFullYear()} HelmUI</span></footer></div>;
}

const Google = () => <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.5-.1-3-.4-4.5H24v8.5h11a9.4 9.4 0 0 1-4.1 6.2v5.5h6.7c3.9-3.6 6-8.9 6-15.7z" /><path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.6-4.9l-6.7-5.5c-1.8 1.2-4.2 2-6.9 2-5.3 0-9.8-3.6-11.4-8.5H5.7v5.7A20.5 20.5 0 0 0 24 44z" /><path fill="#FBBC05" d="M12.6 27.1a12.3 12.3 0 0 1 0-7.8v-5.7H5.7a20 20 0 0 0 0 19.2z" /><path fill="#EA4335" d="M24 12.4c3 0 5.7 1 7.8 3.1l5.9-5.9A20 20 0 0 0 5.7 15.2l6.9 5.7c1.6-4.9 6.1-8.5 11.4-8.5z" /></svg>;
export function Login({ mode, setMode, home, onDone }: { mode: 'login' | 'signup'; setMode: (m: 'login' | 'signup') => void; home: () => void; onDone: () => void }) {
  const { signInWithPassword, signInWithGoogle, signInDev, toast } = useStore() as any;
  const [opt, setOpt] = useState<any>(null); const [v, setV] = useState({ name: '', email: '', password: '', remember: false }); const [show, setShow] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(toast ? { text: toast, bad: true } : null); const [busy, setBusy] = useState(false); const signup = mode === 'signup';
  useEffect(() => { api.get('/v1/auth/options').then(setOpt, () => setOpt({ password: true })); }, []);
  useEffect(() => { setNote((n) => n?.bad && toast ? n : null); }, [mode]);
  const run = async (fn: () => Promise<any>) => { if (busy) return; setBusy(true); setNote(null); try { await fn(); onDone(); } catch (e: any) { setNote({ text: e?.details?.fieldErrors?.email ? 'Enter a valid email address.' : e?.details?.fieldErrors?.password ? 'Use at least 10 characters for the password.' : e?.message || 'Sign-in failed.', bad: true }); } finally { setBusy(false); } };
  const submit = (e: any) => { e.preventDefault(); void run(() => signInWithPassword(signup ? { mode, name: v.name.trim(), email: v.email.trim(), password: v.password } : { mode, email: v.email.trim(), password: v.password, remember: v.remember })); };
  const set = (k: string) => (e: any) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return <div className="ls-login"><section className="ls-left">
    <button className="ls-brand" onClick={home} aria-label="HelmUI home"><Mark />HelmUI.<small>Legal</small></button>
    <main><div className="ls-eyebrow">Your legal workspace</div><h1>{signup ? <>Create your<br />account.</> : <>Welcome<br />back.</>}</h1><p className="ls-sub">{signup ? 'Start organising your legal work in one workspace.' : 'Sign in to continue your research, cases and legal workflows.'}</p>
      {note && <div className={`ls-notice ${note.bad ? 'bad' : ''}`} role={note.bad ? 'alert' : 'status'}>{note.text}</div>}
      {opt?.google && <button className="ls-google" type="button" onClick={signInWithGoogle}><Google />Continue with Google</button>}
      {opt?.demo && <button className="ls-google" type="button" disabled={busy} onClick={() => run(signInDev)}>Open the demo workspace</button>}
      {(opt?.google || opt?.demo) && <div className="ls-divider">or continue with email</div>}
      <form onSubmit={submit}>
        {signup && <label>Full name<input value={v.name} onChange={set('name')} autoComplete="name" placeholder="Your full name" required /></label>}
        <label>Work email<input type="email" value={v.email} onChange={set('email')} autoComplete="email" placeholder="you@lawfirm.com" required /></label>
        <label>Password<span className="ls-pass"><input type={show ? 'text' : 'password'} value={v.password} onChange={set('password')} autoComplete={signup ? 'new-password' : 'current-password'} placeholder={signup ? 'At least 10 characters' : 'Enter your password'} minLength={signup ? 10 : undefined} required /><button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></span></label>
        {!signup && <div className="ls-options"><label><input type="checkbox" checked={v.remember} onChange={set('remember')} /> Remember me</label><button type="button" className="ls-link" onClick={() => setNote({ text: `Password reset by email is not set up yet. ${opt?.google ? 'If your address is a Google account, use Continue with Google; it signs you in to the same workspace.' : 'Ask the person who runs this workspace to help.'}` })}>Forgot password?</button></div>}
        <button className="ls-submit" disabled={busy}>{busy ? 'One moment…' : signup ? 'Create account' : 'Sign in to HelmUI'} <span aria-hidden="true">↗</span></button>
      </form>
      <p className="ls-switch">{signup ? 'Already have an account?' : 'New to HelmUI?'} <button className="ls-link" onClick={() => setMode(signup ? 'login' : 'signup')}>{signup ? 'Sign in' : 'Create an account'}</button></p></main>
    <footer>© {new Date().getFullYear()} HelmUI</footer></section>
    <aside className="ls-right"><Circles /><div className="ls-top"><span>INDIA / LEGAL INTELLIGENCE</span><span>Private workspace</span></div>
      <div className="ls-pitch"><div className="ls-eyebrow">Research. Understand. Advocate.</div><h2>Justice begins<br />with <em>clarity.</em></h2><p>From the Constitution to the courtroom. A more intelligent way to practice law, grounded in sources and guided by your judgment.</p><Court className="ls-court" /></div>
      <div className="ls-bottom">Designed for confidential legal work</div></aside></div>;
}
