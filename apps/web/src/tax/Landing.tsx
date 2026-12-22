import { useEffect, useState } from 'react';
import './tax-landing.css';

const Google = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.18l7.65 5.94c4.47-4.13 7.12-10.2 7.12-17.59z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.86l-7.65-5.94c-2.13 1.43-4.86 2.28-8.25 2.28-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
);

export function TaxLanding(props: { onGoogleSignIn: () => void; onDevSignIn: () => Promise<void>; notice?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const openLogin = () => { setError(''); setOpen(true); };
  useEffect(() => { document.title = 'HELM — Tax clarity. Professional confidence.'; }, []);

  const devSignIn = async () => {
    setBusy(true); setError('');
    try { await props.onDevSignIn(); } catch (e: any) { setError(String(e?.message || e) || 'Demo sign-in is unavailable.'); } finally { setBusy(false); }
  };

  return (
    <div className="txl">
      <header className="tx-wrap tx-nav">
        <a className="tx-brand" href="#"><div className="tx-mark">H</div><div><b>helm</b><small>TAX CONSULTANT</small></div></a>
        <nav className="tx-links"><a href="#platform">Platform</a><a href="#workflow">How it works</a><a href="#professionals">For professionals</a><a href="#security">Trust &amp; control</a></nav>
        <div className="tx-nav-actions"><button className="tx-login" onClick={openLogin}>Log in</button><button className="tx-primary" onClick={openLogin}>Get started ↗</button></div>
      </header>
      <main>
        <section className="tx-wrap tx-hero">
          <div>
            <div className="tx-eyebrow">A clearer way to handle tax notices</div>
            <h1>Tax clarity.<br /><span>Professional</span><br />confidence.</h1>
            <p className="tx-lead">Government tax authorities issue a steady stream of notices. Helm reads each one, drafts a reply grounded in the exact section and rules, checks it rule by rule, and rebuilds it until it holds — then the CA approves.</p>
            <div className="tx-hero-cta"><button className="tx-primary" onClick={openLogin}>Enter your workspace&nbsp; →</button><button className="tx-google" onClick={props.onGoogleSignIn}><Google />Continue with Google</button></div>
            <div className="tx-subnote">Secure access for authorised tax professionals.</div>
            {props.notice && <div role="alert" style={{ marginTop: 12, padding: '10px 13px', borderRadius: 10, background: '#fff0ed', color: '#b84c47', fontSize: 12, fontWeight: 600, maxWidth: 480 }}>{props.notice}</div>}
          </div>
          <div className="tx-hero-image"><img src="/tax/consultant.webp" alt="Tax consultant reviewing a report with clients" /><div className="tx-float-card"><small>THE HELM APPROACH</small><b>Rules before answers.</b><span>AI-drafted. CA-approved.</span></div></div>
        </section>
        <div className="tx-wrap tx-trust"><p><strong>Built around the work that matters.</strong><br />Designed for modern tax practice teams.</p><div className="tx-trust-items"><span>Notice intake</span><span>Section rule checks</span><span>AI reply drafting</span><span>CA approval</span></div></div>
        <section className="tx-section tx-wrap" id="platform">
          <div className="tx-section-head"><div className="tx-eyebrow">One connected workspace</div><h2>From notice received<br />to response ready.</h2><p>Bring the moving parts of notice handling into one organised process. Keep source documents, findings, open questions and professional decisions connected.</p></div>
          <div className="tx-features">
            {[
              ['▤', 'Notice understanding', 'Capture notice details, sections, assessment years, requested information and response deadlines with traceability to the original document.'],
              ['⌕', 'Evidence-led investigation', 'Connect client records to each issue. Identify missing documents, discrepancies and explanations that still need verification.'],
              ['⚖', 'Section rule packs', 'Every notice section carries its own rules — Section 142(1), 143(1)(a), 148A(b), GST Section 73 and 16. A reply is only ready when each rule is met.'],
              ['↔', 'Reconciliation workspace', 'Compare returns, books, statements and supporting records to surface differences for professional examination.'],
              ['✎', 'AI draft, rebuilt until it holds', 'The AI drafts a point-wise reply. Any rule it misses is fed back and the draft is rebuilt; what still fails is flagged for the consultant.'],
              ['✓', 'CA review and approval', 'The consultant approves when the draft matches the rules, or sends it back with an instruction to rebuild. No silent submission.'],
            ].map(([i, h, p]) => <article className="tx-feature" key={h}><div className="tx-feature-icon">{i}</div><h3>{h}</h3><p>{p}</p></article>)}
          </div>
        </section>
        <section className="tx-section" style={{ background: '#f0f4f0' }} id="professionals"><div className="tx-wrap tx-split"><img src="/tax/tax-books.jpg" alt="Income tax law books, scales of justice and income tax return" /><div><div className="tx-eyebrow">A professional standard</div><h2>Good advice begins with a clear view of the facts.</h2><p>Tax notice work is more than drafting. It requires careful reading, dependable evidence, relevant law and a defensible record of decisions. Helm is designed to bring those elements together.</p><div className="tx-checks">
          {['Know what the authority has asked and when a response is due.', 'See which facts are supported, which are missing and which need review.', 'Keep legal references and evidence connected to each response point.', 'Preserve professional oversight from investigation through approval.'].map((c) => <div className="tx-check" key={c}><i>✓</i><span>{c}</span></div>)}
        </div><button className="tx-primary" onClick={openLogin}>Explore the workspace →</button></div></div></section>
        <section className="tx-section tx-wrap" id="workflow"><div className="tx-section-head"><div className="tx-eyebrow">A disciplined process</div><h2>Every step has a purpose.</h2><p>A clear sequence helps teams move efficiently without losing the context or professional judgement behind a response.</p></div><div className="tx-steps">
          {[['01', 'Register the notice', 'Upload the original notice and capture section, DIN, period and deadline.'], ['02', 'AI drafts the reply', 'A point-wise reply is drafted from the case facts and the section’s legal position.'], ['03', 'Rule check & rebuild', 'The draft is checked against every rule of the section and rebuilt until it passes.'], ['04', 'CA approves', 'The consultant approves the matching draft — or sends it back to rebuild.']].map(([n, h, p]) => <div className="tx-step" key={n}><div className="tx-step-num">{n}</div><h3>{h}</h3><p>{p}</p></div>)}
        </div></section>
        <section className="tx-wrap" id="security"><div className="tx-cta"><div><h2>Bring clarity to your next notice.</h2><p>A focused workspace for careful, confident tax practice.</p></div><button className="tx-google" onClick={props.onGoogleSignIn}><Google />Continue with Google</button></div></section>
      </main>
      <footer className="tx-wrap"><div>© 2026 HELM Tax Consultant. All rights reserved.</div><div className="tx-footlinks"><a href="#security">Privacy</a><a href="#security">Security</a><a href="#security">Contact</a></div></footer>
      <div className={`tx-modal-bg${open ? ' tx-open' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
        <div className="tx-modal" role="dialog" aria-modal="true" aria-label="Sign in">
          <div className="tx-mark">H</div><h2>Welcome to Helm</h2><p>Sign in to your professional workspace. Access is limited to authorised users in your organisation.</p>
          <button className="tx-login" style={{ width: "100%" }} onClick={devSignIn} disabled={busy}>{busy ? "Signing in…" : "Enter demo workspace (judges, no Google)"}</button>
          <div className="tx-fine" style={{ margin: "12px 0 8px" }}>or continue with</div>
          <button className="tx-google" onClick={props.onGoogleSignIn} disabled={busy}><Google />Continue with Google</button>
          {(error || props.notice) && <div className="tx-fine" style={{ color: '#b84c47' }} role="alert">{error || props.notice}</div>}
          <div className="tx-fine">Google OAuth must be configured with your authorised domain and client ID before sign-in is enabled.</div>
          <button onClick={() => setOpen(false)} style={{ marginTop: 18, border: 0, background: 'none', color: '#7c8981', fontSize: 11 }}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
