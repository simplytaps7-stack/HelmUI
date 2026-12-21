import { useEffect, useState } from 'react';
import './landing.css';

const GoogleIcon = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.18l7.65 5.94c4.47-4.13 7.12-10.2 7.12-17.59z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.86l-7.65-5.94c-2.13 1.43-4.86 2.28-8.25 2.28-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
);

const features = [
  ['\u25A4', 'Notice understanding', 'Capture notice details, sections, assessment years, requested information and response deadlines with traceability to the original document.'],
  ['\u2315', 'Evidence-led investigation', 'Connect client records to each issue. Identify missing documents, discrepancies and explanations that still need verification.'],
  ['\u2696', 'Legal research support', 'Organise applicable provisions, rules and case references. Keep source verification and applicability review visible.'],
  ['\u2194', 'Reconciliation workspace', 'Compare returns, books, statements and supporting records to surface differences for professional examination.'],
  ['\u270E', 'Structured response drafting', 'Prepare point-wise responses with linked evidence, annexures and clearly marked unresolved items.'],
  ['\u2713', 'CA review and approval', 'Keep approval, revisions and final authorisation in the hands of the responsible professional. No silent submission.'],
];
const steps = [
  ['01', 'Register the notice', 'Upload the original notice and capture case details, jurisdiction and deadlines.'],
  ['02', 'Investigate the facts', 'Collect client records, map issues and reconcile relevant transactions.'],
  ['03', 'Prepare the response', 'Build evidence-backed answers with verified legal references and annexures.'],
  ['04', 'Review and authorise', 'Resolve review points, approve the final version and track submission evidence.'],
];

export default function TaxLanding({ onGoogle, onDev, notice }: { onGoogle: () => void; onDev: () => Promise<void>; notice?: string }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [cfg, setCfg] = useState(null as { googleConfigured: boolean; devSessionEnabled: boolean } | null);
  useEffect(() => { fetch('/v1/auth/config', { credentials: 'include' }).then(r => r.ok ? r.json() : null).then(v => { if (v && typeof v === 'object') setCfg(v); }).catch(() => {}); }, []);
  // The store's ?auth_error toast fades after 4.5s; keep the reason in the dialog.
  useEffect(() => { if (notice) { setErr(notice); setOpen(true); } }, [notice]);
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open]);
  const dev = async () => { setBusy(true); setErr(''); try { await onDev(); } catch (e: any) { setErr(e?.message || 'Sign-in failed.'); } finally { setBusy(false); } };
  const show = () => { setErr(''); setOpen(true); };
  const google = () => { setErr(''); onGoogle(); };

  return (
    <div className="txl">
      <header className="wrap tx-lnav">
        <a className="brand" href="#" aria-label="Helm home"><div className="mark">H</div><div><b>helm</b><small>TAX CONSULTANT</small></div></a>
        <nav className="links" aria-label="Primary"><a href="#platform">Platform</a><a href="#workflow">How it works</a><a href="#professionals">For professionals</a><a href="#security">Trust &amp; control</a></nav>
        <div className="tx-lnav-actions"><button className="login" type="button" onClick={show}>Log in</button><button className="primary" type="button" onClick={show}>Get started &rarr;</button></div>
      </header>
      <main>
        <section className="wrap hero">
          <div>
            <div className="eyebrow">A clearer way to handle tax notices</div>
            <h1>Tax clarity.<br /><span>Professional</span><br />confidence.</h1>
            <p className="lead">A considered workspace for tax professionals to understand notices, investigate with evidence and prepare well-founded responses - with the CA always in control.</p>
            <div className="hero-cta"><button className="primary" type="button" onClick={show}>Enter your workspace&nbsp;&rarr;</button><button className="google" type="button" onClick={google}><GoogleIcon />Continue with Google</button></div>
            <div className="subnote">Secure access for authorised tax professionals. Use Google sign-in.</div>
          </div>
          <div className="hero-image"><img src="/tax/consult.webp" alt="Tax consultant reviewing a report with clients" /><div className="float-card"><small>THE HELM APPROACH</small><b>Evidence before answers.</b><span>Human-reviewed. Professionally controlled.</span></div></div>
        </section>
        <div className="wrap trust"><p><strong>Built around the work that matters.</strong><br />Designed for modern tax practice teams.</p><div className="trust-items"><span>Notice investigation</span><span>Evidence management</span><span>Legal research</span><span>CA approval</span></div></div>
        <section className="section wrap" id="platform">
          <div className="section-head"><div className="eyebrow">One connected workspace</div><h2>From notice received<br />to response ready.</h2><p>Bring the moving parts of notice handling into one organised process. Keep source documents, findings, open questions and professional decisions connected.</p></div>
          <div className="features">{features.map(([i, h, p]) => <article className="feature" key={h}><div className="feature-icon" aria-hidden="true">{i}</div><h3>{h}</h3><p>{p}</p></article>)}</div>
        </section>
        <section className="section" style={{ background: '#f0f4f0' }} id="professionals">
          <div className="wrap split"><img src="/tax/law.jpg" alt="Income tax law books, scales of justice and income tax return" />
            <div><div className="eyebrow">A professional standard</div><h2>Good advice begins with a clear view of the facts.</h2><p>Tax notice work is more than drafting. It requires careful reading, dependable evidence, relevant law and a defensible record of decisions. Helm is designed to bring those elements together.</p>
              <div className="checks">{['Know what the authority has asked and when a response is due.', 'See which facts are supported, which are missing and which need review.', 'Keep legal references and evidence connected to each response point.', 'Preserve professional oversight from investigation through approval.'].map(t => <div className="check" key={t}><i aria-hidden="true">{'\u2713'}</i><span>{t}</span></div>)}</div>
              <button className="primary" type="button" onClick={show}>Explore the workspace &rarr;</button></div>
          </div>
        </section>
        <section className="section wrap" id="workflow">
          <div className="section-head"><div className="eyebrow">A disciplined process</div><h2>Every step has a purpose.</h2><p>A clear sequence helps teams move efficiently without losing the context or professional judgement behind a response.</p></div>
          <div className="steps">{steps.map(([n, h, p]) => <div className="step" key={n}><div className="step-num">{n}</div><h3>{h}</h3><p>{p}</p></div>)}</div>
        </section>
        <section className="wrap" id="security"><div className="cta"><div><h2>Bring clarity to your next notice.</h2><p>A focused workspace for careful, confident tax practice.</p></div><button className="google" type="button" onClick={show}><GoogleIcon />Sign in to workspace</button></div></section>
      </main>
      <footer className="wrap"><div>&copy; {new Date().getFullYear()} HELM Tax Consultant. All rights reserved.</div><div className="footlinks"><a href="#security">Privacy</a><a href="#security">Security</a></div></footer>
      <div className={'modal-bg' + (open ? ' open' : '')} onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="tx-login-title">
          <div className="mark">H</div>
          <h2 id="tx-login-title">Welcome to Helm</h2>
          <p>Sign in to your professional workspace. Access is limited to authorised users in your organisation.</p>
          {(err || notice) && <p role="alert" style={{ color: '#b84c47', margin: '0 0 14px' }}>{err || notice}</p>}
          <button className="google" type="button" onClick={google}><GoogleIcon />Continue with Google</button>
          {(!cfg || cfg.devSessionEnabled) && <button className="login" style={{ width: '100%', marginTop: 10 }} type="button" disabled={busy} onClick={dev}>{busy ? 'Signing in...' : 'Continue with local workspace'}</button>}
          <div className="fine">{cfg && !cfg.googleConfigured ? 'Google sign-in needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in apps/api/.env (restart API). Local workspace sign-in is available for local setup.' : 'Google sign-in uses your configured Google OAuth.'}</div>
          <button type="button" onClick={() => setOpen(false)} style={{ marginTop: 18, border: 0, background: 'none', color: '#7c8981', fontSize: 11 }}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
