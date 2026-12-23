// @ts-nocheck
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import './login.css';

// Design: Docs/older-adult/helm-login-page.html. Signs in for real: password, Google, or the demo account where the server allows it.
const SUPPORT = 'mailto:hello@helmcompanion.com'; // temporary contact address (owner will change it)
type Options = { google: boolean; demo: boolean; reset?: boolean };
type Mode = 'login' | 'new' | 'forgot' | 'reset';

export default function LoginPage({ error = '', resetToken = '' }: { error?: string; resetToken?: string }) {
  const { signInWithPassword, signInWithGoogle, signInDev } = useStore();
  const [mode, setMode] = useState<Mode>(() => resetToken ? 'reset' : new URLSearchParams(window.location.search).get('page') === 'reset' ? 'forgot' : new URLSearchParams(window.location.search).has('new') ? 'new' : 'login'), isNew = mode === 'new';
  const [form, setForm] = useState({ name: '', email: '', password: '', remember: true });
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false), [notice, setNotice] = useState(error), [bad, setBad] = useState(Boolean(error));
  const [can, setCan] = useState<Options>({ google: false, demo: false });
  useEffect(() => { document.title = { new: 'Create your account | Helm', login: 'Sign in | Helm', forgot: 'Forgot password | Helm', reset: 'Choose a new password | Helm' }[mode]; }, [mode]);
  useEffect(() => { api.get<Options>('/v1/auth/options').then(setCan).catch(() => {}); }, []);
  const set = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));
  const tell = (text: string, isBad = false) => { setNotice(text); setBad(isBad); };
  const run = async (fn: () => Promise<void>) => { setBusy(true); tell(''); try { await fn(); } catch (e: any) { tell(e?.message || 'That did not work. Please try again.', true); } finally { setBusy(false); } };
  const submit = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    if (mode === 'forgot') { await api.post('/v1/auth/forgot', { email: form.email }); return tell('If this email has a Helm account, a link is on its way. It works for 30 minutes. Please also look in your spam folder.'); }
    if (mode === 'reset') { await api.post('/v1/auth/reset', { token: resetToken, password: form.password }); return window.location.replace('/'); }
    await signInWithPassword(isNew ? 'signup' : 'login', { email: form.email, password: form.password, remember: form.remember, ...(isNew ? { name: form.name } : {}) });
  }); };
  const go = (m: Mode) => { setMode(m); tell(''); };
  const forgot = () => can.reset ? go('forgot') : tell(can.google ? 'Helm cannot send a reset email yet. If your email is a Google account, use "Continue with Google" below: it opens the same Helm account.' : 'Helm cannot send a reset email yet. Please contact us and we will help you.');

  return <div className="hg-root">
    <header className="hg-topbar">
      <a className="hg-brand" href="/" aria-label="Helm home"><span className="hg-brand-mark" aria-hidden="true">h</span><span className="hg-brand-name">helm</span></a>
      <div className="hg-top-help">Need a hand? <a href={SUPPORT}>Contact us</a></div>
    </header>
    <main>
      <section className="hg-story" aria-labelledby="welcome-title">
        <span className="hg-eyebrow"><span className="hg-eyebrow-dot" /> A little help, whenever you need it</span>
        <h1 id="welcome-title">{isNew ? 'Welcome.' : 'Welcome back.'}<br />You're in good company.</h1>
        <p>{isNew ? 'Create your account' : 'Sign in'} to continue to Helm — your friendly place for everyday support, meaningful connection, and a little more confidence online.</p>
        <div className="hg-photo-wrap">
          <img src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=1000&q=85" alt="A smiling older woman" />
          <div className="hg-photo-caption">Your day, at your pace. We're glad you're here.</div>
        </div>
      </section>
      <section className="hg-login-card" aria-labelledby="login-title">
        <div className="hg-card-heading">
          <h2 id="login-title">{{ new: 'Create your account', login: 'Sign in to Helm', forgot: 'Forgot your password?', reset: 'Choose a new password' }[mode]}</h2>
          <p>{mode === 'forgot' ? "Tell us your email address and we'll send you a link." : mode === 'reset' ? 'You will be signed out on your other devices.' : "Enter your details below. We'll take it one step at a time."}</p>
        </div>
        <form onSubmit={submit}>
          {isNew && <div className="hg-field"><label htmlFor="name">Your name</label><input id="name" type="text" placeholder="What should we call you?" autoComplete="name" required maxLength={100} value={form.name} onChange={(e) => set('name', e.target.value)} /></div>}
          {mode !== 'reset' && <div className="hg-field"><label htmlFor="email">Email address</label><input id="email" type="email" placeholder="you@example.com" autoComplete="email" required value={form.email} onChange={(e) => set('email', e.target.value)} /></div>}
          {mode !== 'forgot' && <div className="hg-field">
            <label htmlFor="password">{mode === 'reset' ? 'New password' : 'Password'}</label>
            <div className="hg-password-box">
              <input id="password" type={show ? 'text' : 'password'} placeholder={isNew || mode === 'reset' ? 'At least 10 characters' : 'Enter your password'} autoComplete={isNew || mode === 'reset' ? 'new-password' : 'current-password'} minLength={isNew || mode === 'reset' ? 10 : undefined} required value={form.password} onChange={(e) => set('password', e.target.value)} />
              <button className="hg-show-password" type="button" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
            </div>
          </div>}
          {(isNew || mode === 'login') && <div className="hg-form-options">
            <label className="hg-remember"><input type="checkbox" checked={form.remember} onChange={(e) => set('remember', e.target.checked)} /> Remember me</label>
            {!isNew && <button type="button" className="hg-forgot hg-link" onClick={forgot}>Forgot password?</button>}
          </div>}
          <button className="hg-submit" type="submit" disabled={busy}>{busy ? 'One moment…' : { new: 'Create account', login: 'Sign in', forgot: 'Send me a link', reset: 'Save and sign in' }[mode]}</button>
          {can.google && (isNew || mode === 'login') && <button className="hg-submit hg-second" type="button" onClick={() => signInWithGoogle()}>Continue with Google</button>}
          <div className={`hg-notice ${bad ? 'hg-bad' : ''}`} role={bad ? 'alert' : 'status'} style={{ display: notice ? 'block' : 'none' }}>{notice}</div>
        </form>
        <div className="hg-divider">{mode === 'login' ? 'New to Helm?' : isNew ? 'Already with Helm?' : 'Remember it after all?'}</div>
        <div className="hg-signup">{mode === 'login' ? 'Create an account' : isNew ? 'I have an account' : 'Use my password'} <button type="button" className="hg-link" onClick={() => go(mode === 'login' ? 'new' : 'login')}>{mode === 'login' ? 'Get started' : 'Sign in'}</button></div>
        {can.demo && <div className="hg-signup hg-demo"><button type="button" className="hg-link" disabled={busy} onClick={() => void run(() => signInDev())}>Look around with a demo account</button></div>}
      </section>
    </main>
    <footer>
      <span>© {new Date().getFullYear()} Helm. Here for the everyday.</span>
      <nav aria-label="Footer links"><a href="/#safety">Privacy</a><a href={SUPPORT}>Support</a></nav>
    </footer>
  </div>;
}
