// @ts-nocheck
import { useEffect } from 'react';
import './landing.css';

// Second step of website -> landing -> login -> dashboard. Markup is the approved design (Docs/older-adult/helm-landing-page.html).
const LOGIN = '/?page=login', START = '/?page=login&new=1';

export default function LandingPage() {
  useEffect(() => { document.title = 'Helm — Live life your way'; }, []);
  return <div className="hl-root">
<header className="hl-wrap hl-nav">
 <a className="hl-brand" href="/"><span className="hl-mark">h</span>helm<span style={{color: 'var(--teal)'}}>.</span></a>
 <nav className="hl-links" aria-label="Main navigation"><a href="#why">Why Helm</a><a href="#how">How it works</a><a href="#features">What it helps with</a><a href="#families">For families</a></nav>
 <a className="hl-nav-cta" href={LOGIN}>Explore Helm <span>↗</span></a>
</header>
<main>
<section className="hl-wrap hl-hero">
 <div className="hl-hero-copy">
  <div className="hl-eyebrow">A MORE HUMAN WAY TO USE TECHNOLOGY</div>
  <h1>Live life your way.<br /><em>We'll help with the rest.</em></h1>
  <p>Meet Helm — a personal AI companion that helps older adults stay connected, manage everyday tasks and feel confident with technology. Just say what you need. No complicated apps to learn.</p>
  <div className="hl-actions"><a className="hl-btn" href={START}>Discover your Helm <span>→</span></a><a className="hl-btn hl-light" href="#how">See how it works</a></div>
  <div className="hl-trust"><div className="hl-faces"><img src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=80&amp;h=80&amp;fit=crop&amp;crop=faces" alt="" /><img src="https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=80&amp;h=80&amp;fit=crop&amp;crop=faces" alt="" /><img src="https://images.unsplash.com/photo-1551836022-d5d88e9218df?w=80&amp;h=80&amp;fit=crop&amp;crop=faces" alt="" /></div><span>Designed around people, not technology.</span></div>
 </div>
 <div className="hl-hero-visual">
  <div className="hl-hero-photo"><img src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=1200&amp;auto=format&amp;fit=crop&amp;q=90" alt="Older woman smiling warmly at home" /><div className="hl-photo-shade"></div><div className="hl-photo-caption"><b>Your day. Your choices. Your pace.</b><span>A little help, whenever you need it.</span></div></div>
  <div className="hl-float-card hl-top"><div className="hl-float-icon">◉</div><b><span className="hl-pulse"></span>Here when you need me</b><small>Talk naturally with Helm</small></div>
  <div className="hl-float-card hl-bottom"><div className="hl-float-icon">♡</div><b>Closer to the people you love</b><small>Calls, messages and visits made easier</small></div>
 </div>
</section>
<div className="hl-strip"><div className="hl-wrap hl-strip-inner"><strong>One helpful companion.</strong><span>Voice-first assistance</span><span>Everyday independence</span><span>Real human connection</span><span>Support at your pace</span></div></div>
<section className="hl-section hl-wrap" id="why">
 <div className="hl-section-head"><div className="hl-eyebrow">A DIFFERENT KIND OF AI</div><h2>Technology should fit into your life.<br />Not the other way around.</h2><p>Helm makes useful technology feel simple, friendly and familiar — so you can spend less time figuring things out and more time doing what matters.</p></div>
 <div className="hl-pillars">
  <article className="hl-pillar"><div className="hl-num">01 / JUST SPEAK</div><div className="hl-symbol">◉</div><h3>No buttons to figure out</h3><p>Ask in your own words. Helm listens and guides you one clear step at a time. You don't need to remember commands.</p></article>
  <article className="hl-pillar"><div className="hl-num">02 / STAY CONNECTED</div><div className="hl-symbol">♡</div><h3>Keep your people close</h3><p>Make it easier to call family, send a message, plan a visit or discover something enjoyable to do together.</p></article>
  <article className="hl-pillar"><div className="hl-num">03 / GET THINGS DONE</div><div className="hl-symbol">✧</div><h3>Practical help, not just answers</h3><p>From organising groceries to arranging a ride, Helm can coordinate everyday tasks and check with you before acting.</p></article>
 </div>
</section>
<section className="hl-section" id="features" style={{background: '#fff'}}>
 <div className="hl-wrap hl-feature">
  <div className="hl-feature-image"><img src="https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?w=1100&amp;auto=format&amp;fit=crop&amp;q=85" alt="Older friends enjoying a conversation together" /></div>
  <div className="hl-feature-copy"><div className="hl-eyebrow">A COMPANION THAT CONNECTS</div><h2>More time for people. Less time wrestling with technology.</h2><p>Helm helps turn a simple request into useful next steps — while keeping you informed and in control.</p><ul className="hl-checklist"><li><span className="hl-check">✓</span>Call or message family and friends</li><li><span className="hl-check">✓</span>Plan your day and remember important things</li><li><span className="hl-check">✓</span>Get patient help with phones and apps</li><li><span className="hl-check">✓</span>Explore hobbies, local activities and community events</li></ul><a className="hl-btn" href="#how">See how Helm helps <span>→</span></a></div>
 </div>
</section>
<section className="hl-section hl-wrap hl-feature hl-reverse">
 <div className="hl-feature-image"><img src="https://images.unsplash.com/photo-1511895426328-dc8714191300?w=1100&amp;auto=format&amp;fit=crop&amp;q=85" alt="Multi-generational family sharing a happy moment" /></div>
 <div className="hl-feature-copy" id="families"><div className="hl-eyebrow">FOR THE WHOLE FAMILY</div><h2>Independence for them. Reassurance for you.</h2><p>Helm is designed to support older adults without taking away their choices. Family can help set up trusted contacts, preferences and permissions — while the person remains at the centre.</p><ul className="hl-checklist"><li><span className="hl-check">✓</span>Set up trusted family and friends</li><li><span className="hl-check">✓</span>Choose what Helm can do independently</li><li><span className="hl-check">✓</span>Review important activity and approvals</li><li><span className="hl-check">✓</span>Keep real relationships at the heart of support</li></ul><a className="hl-btn hl-light" href={START}>Explore family support <span>→</span></a></div>
</section>
<section className="hl-quote-band">
 <div className="hl-wrap hl-quote-grid"><img src="https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=1000&amp;auto=format&amp;fit=crop&amp;q=85" alt="Older woman enjoying a relaxed moment outdoors" /><div><div className="hl-eyebrow">THE HELM PROMISE</div><blockquote>“You don't need to learn technology. Just tell your agent what you need.”</blockquote><p>Helm is here to make everyday technology feel more accessible — with clear explanations, thoughtful safeguards and your permission at every important step.</p></div></div>
</section>
<section className="hl-section hl-wrap" id="how">
 <div className="hl-section-head"><div className="hl-eyebrow">SIMPLE FROM THE VERY FIRST HELLO</div><h2>Just tell Helm.<br />We'll work it out together.</h2><p>No complicated menus. No technical language. Just a natural conversation that can lead to real-world help.</p></div>
 <div className="hl-steps"><div className="hl-step"><div className="hl-step-num">STEP 01</div><b>Tell Helm what you need</b><p>Speak naturally, just as you would to a helpful person.</p></div><div className="hl-step"><div className="hl-step-num">STEP 02</div><b>Helm makes a plan</b><p>It understands the request and works out the useful next steps.</p></div><div className="hl-step"><div className="hl-step-num">STEP 03</div><b>You stay in control</b><p>Review and approve important messages, bookings or purchases.</p></div><div className="hl-step"><div className="hl-step-num">STEP 04</div><b>Helm follows through</b><p>See what happened and get a clear update when it's done.</p></div></div>
</section>
<section className="hl-wrap hl-final-cta" id="get-started"><div className="hl-eyebrow" style={{color: '#a9d5c9'}}>MEET YOUR NEW EVERYDAY COMPANION</div><h2>A little more confidence.<br />A lot more possibility.</h2><p>Discover a simpler, more human way to get help with everyday life — while staying connected to the people and things you love.</p><a className="hl-btn" href="mailto:hello@helmcompanion.com?subject=Discover%20Helm">Get in touch with Helm <span>→</span></a></section>
</main>
<footer className="hl-wrap hl-footer"><a className="hl-brand" href="/"><span className="hl-mark">h</span>helm<span style={{color: 'var(--teal)'}}>.</span></a><span>Designed for independence, connection and everyday confidence.</span><span>© 2026 Helm. All rights reserved.</span></footer>
  </div>;
}
