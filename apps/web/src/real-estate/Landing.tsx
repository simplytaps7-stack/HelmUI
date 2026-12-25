// NOT USED: old real-estate page, not part of the tax app or its build. Listings are invented samples; replace the Unsplash photos before any use.
import { useMemo, useState } from 'react';
import './real-estate.css';

type Role = 'agent' | 'broker';

export function RealEstateLanding(props: {
  role: Role;
  onRoleChange: (role: Role) => void;
  onGoogleSignIn: (role: Role) => void;
  onDevSignIn: (role: Role, email: string) => Promise<void>;
  notice?: string;
}) {
  const [showLogin, setShowLogin] = useState(false);
  const [role, setRole] = useState((props.role || 'broker') as Role);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [localNotice, setLocalNotice] = useState('');

  const broker = role === 'broker';
  const content = useMemo(() => broker ? {
    sideTitleA: 'Your business,', sideTitleB: 'in a clearer view.', sideCopy: 'A focused space for brokerage leaders to guide the big picture and keep important decisions moving.',
    title: 'Broker sign in.', intro: 'Sign in to your brokerage principal workspace.', submit: 'Sign in to brokerage ↗',
  } : {
    sideTitleA: 'Your workday,', sideTitleB: 'beautifully clear.', sideCopy: 'A personal space for agents to stay close to clients, properties and the next right move.',
    title: 'Agent sign in.', intro: 'Sign in to your agent workspace.', submit: 'Sign in to agent workspace ↗',
  }, [broker]);

  const pickRole = (r: Role) => { setRole(r); props.onRoleChange(r); };
  const openLogin = (r: Role) => { pickRole(r); setShowLogin(true); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const showToast = (msg: string) => { setToast(msg); window.setTimeout(() => setToast((t) => t === msg ? '' : t), 2600); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalNotice('');
    setBusy(true);
    try {
      // Judge/demo access (no Google). Email is optional.
      await props.onDevSignIn(role, email.trim());
    } catch (err: any) {
      setLocalNotice(String(err?.message || err || 'Sign-in failed. Try the demo button or Google sign-in.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="re21-landing">
      <div id="landing" style={{ display: showLogin ? 'none' : 'block' }}>
        <header className="top">
          <a href="#" className="brand" onClick={(e) => { e.preventDefault(); setShowLogin(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>HelmUI<span>REAL ESTATE, REIMAGINED</span></a>
          <nav className="toplinks"><a href="#platform">The platform</a><a href="#roles">For brokers &amp; agents</a><a href="#about">Our approach</a><button className="btn outline" onClick={() => openLogin('broker')}>Sign in</button></nav>
        </header>

        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">A calmer way to manage real estate work</div>
            <h1>Where every move<br />feels <i>considered.</i></h1>
            <p>One thoughtful workspace for the relationships, properties and decisions behind every great real estate business. Built for brokerage leaders and the agents who make things happen.</p>
            <div className="hero-actions"><button className="btn soft" onClick={() => document.getElementById('roles')?.scrollIntoView({ behavior: 'smooth' })}>Explore the workspace ↗</button><button className="btn outline" onClick={() => openLogin('broker')}>Sign in to HelmUI</button></div>
            <button type="button" className="judge-start" onClick={() => openLogin('agent')}><b>Judges &amp; users: try it now</b><span>No account needed · 2-minute guided tour · share your feedback</span></button>
          </div>
          <div className="hero-visual">
            <img src="https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1600&q=80" alt="Calm luxury home exterior" />
            <div className="hero-badge"><div className="label">The HelmUI workspace</div><p>For the people, properties and decisions that shape every move.</p></div>
          </div>
        </section>

        <section className="section" id="roles">
          <div className="section-head"><div><div className="eyebrow">TWO PERSPECTIVES. ONE CONNECTED BUSINESS.</div><h2>Designed around<br />the way you work.</h2></div><p>Distinct experiences for brokerage principals and real estate agents — connected by shared information, clear responsibilities and work that moves forward together.</p></div>
          <div className="roles">
            <article className="role broker">
              <img className="role-art" src="https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80" alt="" />
              <div>
                <div className="num">01 / BROKERAGE PRINCIPAL</div>
                <div><h3>Keep your eyes<br />on the bigger deal.</h3><p>Strategic accounts, institutional relationships, high-value mandates and the decisions that shape your brokerage. Your teams handle the daily details; you lead the direction.</p></div>
              </div>
              <div className="role-foot"><button className="btn dark" onClick={() => openLogin('broker')}>Broker sign in ↗</button><span className="circle-arrow">↗</span></div>
            </article>
            <article className="role agent">
              <img className="role-art" src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=800&q=80" alt="" />
              <div>
                <div className="num">02 / REAL ESTATE AGENT</div>
                <div><h3>Make every<br />connection count.</h3><p>Your daily workspace for leads, clients, property matches, viewings, follow-ups and deals. Know what needs attention and keep every client moving.</p></div>
              </div>
              <div className="role-foot"><button className="btn dark" onClick={() => openLogin('agent')}>Agent sign in ↗</button><span className="circle-arrow">↗</span></div>
            </article>
          </div>
        </section>

        <section className="strip" id="platform"><div><div className="eyebrow" style={{ color: '#c5a9cc' }}>THE HelmUI APPROACH</div><h2>One business.<br />Clear ownership.</h2></div><div><p>Brokerage principals get the strategic view: major relationships, portfolio performance, commercial opportunities and decisions that need leadership. Agents get the operational view: leads, clients, properties, viewings, follow-ups and deal progress. Same business, each role with the right focus.</p><div className="quote">“The best work happens when everyone knows where to focus.”</div></div></section>

        <section className="section" id="about">
          <div className="section-head"><div><div className="eyebrow">MADE FOR REAL ESTATE WORK</div><h2>Everything in its place.<br />Everyone on the same page.</h2></div><p>From first enquiry to closing day, HelmUI gives your business one calm, connected place to work.</p></div>
          <div className="features"><div className="feature"><b>See what matters.</b><p>Bring key accounts, active deals, properties and priorities into one clear view.</p></div><div className="feature"><b>Give work its owner.</b><p>Make responsibilities visible, keep teams aligned and let agents own day-to-day execution.</p></div><div className="feature"><b>Move with confidence.</b><p>Support every relationship with context, follow-through and timely next steps.</p></div></div>
        </section>

        <footer className="footer"><a href="#" className="brand" style={{ textDecoration: 'none', color: 'inherit', fontSize: 20 }} onClick={(e)=>{e.preventDefault(); window.scrollTo({top:0,behavior:'smooth'});}}>HelmUI<span>REAL ESTATE, REIMAGINED</span></a><p>© 2026 HelmUI · A considered workspace for real estate.</p><p>Built for the people behind every move.</p></footer>
      </div>

      <div id="login" style={{ display: showLogin ? 'block' : 'none' }}>
        <header className="top">
          <a href="#" className="brand" onClick={(e) => { e.preventDefault(); setShowLogin(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>HelmUI<span>REAL ESTATE, REIMAGINED</span></a>
          <nav className="toplinks"><a href="#" onClick={(e)=>{e.preventDefault(); setShowLogin(false); setTimeout(()=>document.getElementById('platform')?.scrollIntoView({behavior:'smooth'}),100);}}>The platform</a><a href="#" onClick={(e)=>{e.preventDefault(); setShowLogin(false); setTimeout(()=>document.getElementById('roles')?.scrollIntoView({behavior:'smooth'}),100);}}>Choose a workspace</a><button className="btn outline" onClick={() => { setShowLogin(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>← Back to home</button></nav>
        </header>
        <section className="login-area">
          <div className="login-shell">
            <div className="login-side">
              <div>
                <div className="brand">HelmUI<span>REAL ESTATE, REIMAGINED</span></div>
                <div className="eyebrow" style={{ color: '#5a4f5b' }}>WELCOME BACK</div>
                <h2 id="side-title">{content.sideTitleA}<br />{content.sideTitleB}</h2>
                <p id="side-copy">{content.sideCopy}</p>
              </div>
              <div className="workspace-list" aria-label="Workspace options">
                <div className="workspace-item"><span>Broker / Principal</span><span>Strategy, relationships, oversight</span></div>
                <div className="workspace-item"><span>Agent</span><span>Clients, properties, daily execution</span></div>
              </div>
            </div>
            <div className="login-form">
              <div className="eyebrow">YOUR WORKSPACE AWAITS</div>
              <h2 id="login-title">{content.title}</h2>
              <p className="intro" id="login-intro">{content.intro}</p>
              <div className="switch"><button id="broker-tab" className={broker ? 'active' : ''} onClick={() => pickRole('broker')} type="button">Broker / Principal</button><button id="agent-tab" className={!broker ? 'active' : ''} onClick={() => pickRole('agent')} type="button">Agent</button></div>
              <form id="signinform" onSubmit={submit}>
                <div className="field"><label htmlFor="email">Work email</label><input id="email" type="email" placeholder="name@HelmUI.com" autoComplete="email" value={email} onChange={(e)=>setEmail(e.target.value)} /></div>
                <div className="field"><label htmlFor="password">Password</label><input id="password" type="password" placeholder="Enter your password" autoComplete="current-password" value={password} onChange={(e)=>setPassword(e.target.value)} /></div>
                <div className="form-meta"><label style={{ display: 'flex', gap: 7, alignItems: 'center' }}><input type="checkbox" style={{ accentColor: '#a77bb0' }} /> Remember me</label><a href="#" onClick={(e)=>{e.preventDefault(); showToast('Password reset is managed by your workspace administrator.');}}>Forgot password?</a></div>
                <button className="btn submit" type="submit" id="submit-label" disabled={busy}>{busy ? 'Signing in…' : content.submit}</button>
              </form>
              <div className="divider">or judge / demo access</div>
              <button type="button" className="google" disabled={busy} onClick={() => { setLocalNotice(''); setBusy(true); void props.onDevSignIn(role, email.trim()).catch((err:any)=>setLocalNotice(String(err?.message||err||'Demo sign-in failed.'))).finally(()=>setBusy(false)); }}>
                <span style={{fontWeight:600}}>Enter demo workspace (no Google)</span>
              </button>
              <p className="login-note" style={{marginTop:10}}>Select Broker/Principal or Agent above, then enter demo.</p>
              <div className="landing-guide" aria-label="How to try HelmUI"><b>How to try HelmUI (no account needed)</b><ol>
                <li>Choose <b style={{display:'inline'}}>Broker / Principal</b> or <b style={{display:'inline'}}>Agent</b> above.</li>
                <li>Press <b style={{display:'inline'}}>Enter demo workspace</b>.</li>
                <li>A short guide walks you through leads, workflows, the AI assistant and approvals.</li>
                <li>Press <b style={{display:'inline'}}>✎ Feedback</b> (bottom left) anytime: a testimonial, an issue or an idea, with a screenshot.</li>
              </ol></div>
              <div className="divider">or continue with</div>
              <button type="button" className="google" onClick={() => props.onGoogleSignIn(role)}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.3-1 2.4-2.1 3.1v2.6h3.4c2-1.8 3.1-4.5 3.1-7.5z"/><path fill="#34A853" d="M12 22c2.8 0 5.2-.9 6.9-2.5l-3.4-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.7v2.7C4.4 19.7 7.9 22 12 22z"/><path fill="#FBBC05" d="M6.2 13.6c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V7.1H2.7A9.9 9.9 0 0 0 1.6 11.7c0 1.6.4 3.2 1.1 4.6l3.5-2.7z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.9.5 4 1.6l3-3C17.2 2.9 14.8 2 12 2 7.9 2 4.4 4.3 2.7 7.8l3.5 2.7c.8-2.5 3.1-4.6 5.8-4.6z"/></svg>
                <span>Continue with Google</span>
              </button>
              <p className="login-note" id="login-note">{broker ? 'For brokerage principals and leadership access.' : 'For agents managing clients, listings and day-to-day work.'}</p>
              {props.notice ? <p className="login-note" style={{marginTop:10,color:'#6b556c'}}>{props.notice}</p> : null}
              {localNotice ? <p className="login-note" style={{marginTop:10,color:'#a15b4b'}}>{localNotice}</p> : null}
            </div>
          </div>
        </section>
        <footer className="footer"><a href="#" className="brand" style={{textDecoration:'none',color:'inherit',fontSize:20}} onClick={(e)=>{e.preventDefault(); setShowLogin(false); window.scrollTo({top:0,behavior:'smooth'});}}>HelmUI<span>REAL ESTATE, REIMAGINED</span></a><p>© 2026 HelmUI · A considered workspace for real estate.</p><p>Private access for brokers and agents.</p></footer>
      </div>

      <div id="toast" className={"toast" + (toast ? " show" : "")}>{toast}</div>
    </div>
  );
}
