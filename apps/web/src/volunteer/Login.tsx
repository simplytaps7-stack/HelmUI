import { useEffect, useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { errText, go, type Any } from './common';
import './login.css';

// Docs/volunteer/volunteer_logn_preview.html as a component, connected to /v1/auth.
export default function Login({ signup, invite, notice }: { signup: boolean; invite?: Any; notice?: string }) {
  const { refreshSession, signInWithGoogle, signInDemo } = useStore() as Any;
  const [cfg, setCfg] = useState<Any>({}), [f, setF] = useState<Any>({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [info, setInfo] = useState('');
  useEffect(() => { api.get<Any>('/v1/auth/config').then(setCfg).catch(() => {}); }, []);
  useEffect(() => { setErr(''); setInfo(''); }, [signup]);
  const set = (k: string) => (e: Any) => setF((o: Any) => ({ ...o, [k]: e.target.value }));
  const run = async (fn: () => Promise<unknown>) => { if (busy) return; setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(errText(e)); setBusy(false); } };
  const submit = (e: Any) => { e.preventDefault(); void run(async () => { await api.post(signup ? '/v1/auth/register' : '/v1/auth/login', signup ? f : { email: f.email, password: f.password }); await refreshSession(); }); };
  const other = signup ? '#/login' : '#/signup';
  return (
    <div className="vg">
      <header>
        <a className="vg-logo" href="#/" style={{ textDecoration: 'none', color: 'inherit' }}>Volunteer<span>Agent</span></a>
        <div className="vg-header-link">{signup ? 'Already registered?' : 'New volunteer?'}<a href={other}>{signup ? 'Sign in' : 'Join us'}</a></div>
      </header>
      <main>
        <div className="vg-login-layout">
          <section className="vg-intro">
            <div className="vg-eyebrow">BE PART OF SOMETHING MEANINGFUL</div>
            <h1>Your time can<br />make a <span>difference.</span></h1>
            <p>Connect with community projects, discover opportunities that match your interests, and work together to create positive change.</p>
            <div className="vg-benefits">
              <div className="vg-benefit"><div className="vg-check">✓</div>Discover meaningful volunteering opportunities</div>
              <div className="vg-benefit"><div className="vg-check">✓</div>Find projects that match your skills and interests</div>
              <div className="vg-benefit"><div className="vg-check">✓</div>Track your participation and community impact</div>
            </div>
          </section>
          <section className="vg-card">
            {invite && <p className="vg-note" role="status">You are invited to join <b>{invite.organization}</b> as {invite.role === 'volunteer' ? 'a volunteer' : `a ${invite.role}`}. Sign in or create an account to accept.</p>}
            {notice && <p className="vg-note" role="status">{notice}</p>}
            <h2>{signup ? 'Join the community' : 'Welcome back'}</h2>
            <p className="vg-sub">{signup ? 'Create your volunteer account to get started.' : 'Sign in to continue your volunteering journey.'}</p>
            <form onSubmit={submit}>
              {signup && <><label htmlFor="name">Full name</label><input id="name" autoComplete="name" placeholder="Your full name" required maxLength={200} value={f.name} onChange={set('name')} /></>}
              <label htmlFor="email">Email address</label>
              <input id="email" type="email" autoComplete="email" placeholder="you@example.com" required value={f.email} onChange={set('email')} />
              <div className="vg-password-row"><label htmlFor="password">{signup ? 'Create password' : 'Password'}</label>
                {!signup && <a href="#/login" onClick={(e) => { e.preventDefault(); setInfo(cfg.google ? 'Reset by email is not available yet. If your account uses the same Google address, continue with Google instead.' : 'Reset by email is not available yet. Please ask your organisation or the site administrator for help.'); }}>Forgot password?</a>}
              </div>
              <input id="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 8 : undefined} placeholder={signup ? 'At least 8 characters' : 'Enter your password'} required value={f.password} onChange={set('password')} />
              {info && <p className="vg-note" role="status" style={{ marginTop: 14 }}>{info}</p>}
              {err && <p className="vg-error" role="alert">{err}</p>}
              <button type="submit" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create volunteer account' : 'Sign in to your account'}</button>
            </form>
            <div className="vg-separator">OR</div>
            {cfg.google && <button type="button" className="vg-alt" onClick={() => signInWithGoogle()}>Continue with Google</button>}
            {cfg.demo && <div className="vg-demo"><button type="button" className="vg-alt" disabled={busy} onClick={() => void run(() => signInDemo('coordinator'))}>Demo coordinator</button><button type="button" className="vg-alt" disabled={busy} onClick={() => void run(() => signInDemo('volunteer'))}>Demo volunteer</button></div>}
            <div className="vg-create">{signup ? 'Already registered? ' : "Don't have an account? "}<a href={other}>{signup ? 'Sign in' : 'Become a volunteer'}</a></div>
            <p className="vg-terms">Your organisation sees the profile you share with it. You choose how it may contact you.</p>
          </section>
        </div>
      </main>
      <footer><span>© 2026 Volunteer Agent. Together, we make a difference.</span><div><a href="#/" onClick={(e) => { e.preventDefault(); go('#/'); }}>About</a></div></footer>
    </div>
  );
}
