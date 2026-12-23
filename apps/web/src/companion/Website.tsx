// @ts-nocheck
import { useEffect, useRef, useState } from 'react';
import './website.css';

// Public website. Markup is the approved design (Docs/older-adult/helm-premium-older-adults-website.html); every "start" link leads to the landing page.
const NEXT = '/?page=welcome', LOGIN = '/?page=login';
const FAQ = [
  ['Do I need to know how to use a smartphone?', 'No. Helm is designed around natural voice conversations, so you can simply say what you need. Some connected services or setup steps may still depend on supported devices and integrations.'],
  ['Can my family call or check in?', "Helm can help initiate calls and coordinate family communication through supported services. The older adult's preferences and permissions guide what is shared."],
  ['Does Helm replace family, friends or caregivers?', 'No. Helm is designed to make real-world relationships easier to maintain — not replace human connection or professional care.'],
  ['Can Helm handle emergencies?', 'Helm can support configured emergency-contact workflows through available integrations. It is not a medical monitoring system, and voice alone cannot reliably detect falls or determine medical safety.'],
  ['Will Helm place orders or bookings automatically?', 'For actions such as purchases, bookings or external communication, Helm is designed to explain the details and request authorization before proceeding.'],
];
function Faq({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return <div className={`hs-faq-item ${open ? 'hs-open' : ''}`}><button className="hs-faq-question" aria-expanded={open} onClick={() => setOpen(!open)}><span>{q}</span><span aria-hidden="true">+</span></button><div className="hs-faq-answer" hidden={!open}><p>{a}</p></div></div>;
}

export default function Website() {
  const root = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    document.title = 'Helm — A little help. A lot more independence.';
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('hs-visible'); seen.unobserve(e.target); } }), { threshold: 0.12 });
    root.current?.querySelectorAll('.hs-reveal').forEach((el) => seen.observe(el));
    return () => seen.disconnect();
  }, []);
  return <div className="hs-root" ref={root}>
<a className="hs-skip-link" href="#mainContent">Skip to main content</a>
<header className="hs-site-header">
 <div className="hs-container hs-nav-wrap">
  <a className="hs-brand" href="#top" aria-label="Helm home"><span className="hs-brand-mark"></span><span>HELM</span></a>
  <nav className={`hs-nav-links ${menu ? 'hs-mobile-open' : ''}`} id="navLinks" aria-label="Main navigation" onClick={() => setMenu(false)}>
   <a href="#companion">The companion</a><a href="#workflows">What Helm can do</a><a href="#how">How it works</a><a href="#family">For families</a><a href="#safety">Trust &amp; safety</a><a href={LOGIN}>Sign in</a>
  </nav>
  <div className="hs-nav-actions"><a className="hs-btn hs-btn-primary hs-nav-cta" href={NEXT}>Meet your companion <span className="hs-arrow">↗</span></a></div>
  <button className="hs-menu-toggle" aria-controls="navLinks" aria-label={menu ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? '×' : '☰'}</button>
 </div>
</header>

<main id="mainContent">
<section className="hs-hero" id="top">
 <div className="hs-container hs-hero-grid">
  <div className="hs-hero-copy hs-reveal">
   <div className="hs-eyebrow">A more human kind of technology</div>
   <h1>A little help.<br />A lot more <span>independence.</span></h1>
   <p className="hs-lead">Meet Helm — a thoughtful AI companion created with older adults in mind. Enjoy friendly conversations, simple reminders, help with everyday tasks and easier ways to stay close to family. Speak naturally. Helm is here to help, at your pace.</p>
   <div className="hs-hero-actions"><a className="hs-btn hs-btn-primary" href={NEXT}>Discover Helm <span className="hs-arrow">↗</span></a><a className="hs-btn hs-btn-quiet" href="#how"><span>▷</span> See how it works</a></div>
   <div className="hs-trust-line"><span className="hs-trust-dot"></span> Thoughtfully designed for older adults. Always on your terms.</div>
  </div>
  <div className="hs-hero-visual hs-reveal">
   <div className="hs-hero-photo"><img src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&amp;fit=crop&amp;w=1500&amp;q=88" alt="A woman smiling warmly in a relaxed home setting" /></div>
   <div className="hs-hero-index">01 / A COMPANION THAT LISTENS</div>
   <div className="hs-hero-note"><div className="hs-note-top"><span className="hs-sound-bars"><i></i><i></i><i></i><i></i><i></i></span> Helm is listening</div><p>“Hello. What would you like to do today?”</p></div>
  </div>
 </div>
</section>

<div className="hs-marquee"><div className="hs-container hs-marquee-track"><span>Listen with care</span><span>Make everyday easier</span><span>Bring people closer</span><span>Support independence</span><span>Listen with care</span><span>Make everyday easier</span></div></div>

<section className="hs-intro" id="companion">
 <div className="hs-container hs-intro-grid">
  <div className="hs-intro-aside hs-reveal"><div className="hs-eyebrow">A different kind of help</div><p className="hs-small" style={{marginTop: '20px'}}>Technology should fit into life — not ask people to change the way they live.</p></div>
  <div className="hs-intro-copy hs-reveal">
   <h2>Life should feel <em>simple.</em><br />Even when technology doesn't.</h2>
   <p className="hs-lead">Helm is built for people who would rather talk than tap, who value their independence, and who want a little more connection in their day.</p>
   <div className="hs-intro-bottom">
    <div className="hs-stat"><strong>01</strong><span>personal companion</span></div><div className="hs-stat"><strong>10</strong><span>connected everyday workflows</span></div><div className="hs-stat"><strong>∞</strong><span>ways to ask for help</span></div>
   </div>
  </div>
 </div>
</section>

<section className="hs-image-story" aria-label="Helm in everyday life">
 <div className="hs-story-image"><img src="https://images.unsplash.com/photo-1511632765486-a01980e01a18?auto=format&amp;fit=crop&amp;w=1400&amp;q=85" alt="Family spending meaningful time together" loading="lazy" /></div>
 <div className="hs-story-panel hs-reveal"><div className="hs-eyebrow">Independence, with connection</div><h2>Not another app to learn. A familiar voice to turn to.</h2><p>No crowded screens or confusing menus. Helm is designed to feel calm, clear and reassuring — with patient, practical help for everyday moments and a familiar way to ask for what you need.</p><div className="hs-story-quote">“You don't need to learn technology. Just tell Helm what you need.”</div></div>
</section>

<section className="hs-pillars">
 <div className="hs-container">
  <div className="hs-section-head hs-reveal"><div><div className="hs-eyebrow">The Helm promise</div><h2>More than conversation.<br /><span style={{color: 'var(--rust)'}}>Help that moves life forward.</span></h2></div><p className="hs-lead">One thoughtful companion brings practical assistance, meaningful connection and everyday confidence together.</p></div>
  <div className="hs-pillar-grid">
   <article className="hs-pillar hs-reveal"><div className="hs-pillar-number">01 / ACCESSIBILITY</div><div className="hs-pillar-icon">◖</div><h3>Speak naturally</h3><p>No need to navigate a smartphone or learn a new interface. Ask in your own words, at your own pace, in your preferred language.</p></article>
   <article className="hs-pillar hs-reveal"><div className="hs-pillar-number">02 / CONNECTION</div><div className="hs-pillar-icon">♡</div><h3>Stay close to your people</h3><p>Make family calls, keep up with friends and discover activities that bring more people and purpose into your day.</p></article>
   <article className="hs-pillar hs-reveal"><div className="hs-pillar-number">03 / EVERYDAY ACTION</div><div className="hs-pillar-icon">↗</div><h3>Get things done</h3><p>From arranging a ride to remembering an appointment, Helm helps turn a simple request into a completed task.</p></article>
  </div>
 </div>
</section>

<section className="hs-workflow-section" id="workflows">
 <div className="hs-container">
  <div className="hs-workflow-intro hs-reveal"><div><div className="hs-eyebrow">One companion. Many ways to help.</div><h2>Thoughtful support for the whole rhythm of life.</h2></div><p className="hs-lead">Helm brings ten connected capabilities together behind one familiar voice. You never need to choose a workflow — just say what you need.</p></div>
  <div className="hs-workflow-grid">
   <article className="hs-workflow-card"><div className="hs-wf-top"><span>WF—01</span><span>01</span></div><div className="hs-wf-icon">✳</div><h3>Personal onboarding</h3><p>Learns your name, language, pace, people and preferences from the very first conversation.</p></article>
   <article className="hs-workflow-card"><div className="hs-wf-top"><span>WF—02</span><span>02</span></div><div className="hs-wf-icon">◉</div><h3>Everyday assistance</h3><p>Make calls, read messages, arrange a service or ask what is coming up tomorrow.</p></article>
   <article className="hs-workflow-card"><div className="hs-wf-top"><span>WF—03</span><span>03</span></div><div className="hs-wf-icon">♡</div><h3>Companionship</h3><p>Enjoy a conversation, revisit favourite interests or find a reason to get out and about.</p></article>
   <article className="hs-workflow-card"><div className="hs-wf-top"><span>WF—04</span><span>04</span></div><div className="hs-wf-icon">⌁</div><h3>Family connection</h3><p>Call loved ones, prepare messages and coordinate updates with clear privacy permissions.</p></article>
   <article className="hs-workflow-card"><div className="hs-wf-top"><span>WF—05</span><span>05</span></div><div className="hs-wf-icon">◷</div><h3>Daily routine</h3><p>Keep track of plans, personal reminders, visits and the small things that make a day yours.</p></article>
   <article className="hs-workflow-card"><div className="hs-wf-top"><span>WF—06</span><span>06</span></div><div className="hs-wf-icon">⌂</div><h3>Home &amp; shopping</h3><p>Build a grocery list, compare available services and arrange household help with approval.</p></article>
   <article className="hs-workflow-card"><div className="hs-wf-top"><span>WF—07</span><span>07</span></div><div className="hs-wf-icon">↗</div><h3>Getting around</h3><p>Explore transport options, understand the journey and arrange a ride when you are ready.</p></article>
   <article className="hs-workflow-card"><div className="hs-wf-top"><span>WF—08</span><span>08</span></div><div className="hs-wf-icon">◎</div><h3>Technology guidance</h3><p>Get patient, step-by-step help with a phone, video call or digital service.</p></article>
   <article className="hs-workflow-card"><div className="hs-wf-top"><span>WF—09</span><span>09</span></div><div className="hs-wf-icon">⌑</div><h3>Fraud awareness</h3><p>Understand suspicious messages and calls, and get help verifying something that feels wrong.</p></article>
   <article className="hs-workflow-card"><div className="hs-wf-top"><span>WF—10</span><span>10</span></div><div className="hs-wf-icon">✚</div><h3>Safety assistance</h3><p>Reach trusted contacts through configured emergency steps and supported services.</p></article>
  </div>
  <div className="hs-workflow-foot"><span><strong>One Helm agent.</strong> Connected capabilities, coordinated with care.</span><a href={NEXT}>Explore the possibilities&nbsp; ↗</a></div>
 </div>
</section>

<section className="hs-connection">
 <div className="hs-container hs-connection-grid">
  <div className="hs-connection-photo hs-reveal"><img src="https://images.unsplash.com/photo-1543269865-cbf427effbad?auto=format&amp;fit=crop&amp;w=1300&amp;q=85" alt="Family members enjoying a conversation together" loading="lazy" /><div className="hs-photo-caption">Technology should bring people closer — never stand between them.</div></div>
  <div className="hs-connection-copy hs-reveal"><div className="hs-eyebrow">The human side of Helm</div><h2>Because the best kind of support brings us <span style={{color: 'var(--rust)'}}>closer.</span></h2><p className="hs-lead">A good day is not measured by how much technology someone uses. It is measured by the people they speak to, the things they enjoy and the freedom to make their own choices.</p>
   <ul className="hs-feature-list"><li><b>01</b> A friendly conversation, whenever you want one</li><li><b>02</b> Easier calls with family and friends</li><li><b>03</b> Local activities shaped around your interests</li><li><b>04</b> Reminders for the moments you look forward to</li></ul>
  </div>
 </div>
</section>

<section className="hs-how" id="how">
 <div className="hs-container">
  <div className="hs-how-head hs-reveal"><div className="hs-eyebrow">Simple by design</div><h2>From a few words to a little more peace of mind.</h2><p className="hs-lead">Behind every easy conversation is a thoughtful process that understands, checks, acts and lets you know what happened.</p></div>
  <div className="hs-steps">
   <div className="hs-step hs-reveal"><div className="hs-step-num">01</div><h3>You speak</h3><p>Ask naturally, in your own words and at your own pace.</p></div>
   <div className="hs-step hs-reveal"><div className="hs-step-num">02</div><h3>Helm understands</h3><p>It works out what you mean and asks only for details it needs.</p></div>
   <div className="hs-step hs-reveal"><div className="hs-step-num">03</div><h3>It remembers</h3><p>Your preferences and permissions help shape the right response.</p></div>
   <div className="hs-step hs-reveal"><div className="hs-step-num">04</div><h3>It takes action</h3><p>Connected services help complete the task, with approval when needed.</p></div>
   <div className="hs-step hs-reveal"><div className="hs-step-num">05</div><h3>You stay informed</h3><p>Helm tells you what happened and keeps a clear activity history.</p></div>
  </div>
 </div>
</section>

<section className="hs-privacy" id="safety">
 <div className="hs-container">
  <div className="hs-privacy-band hs-reveal">
   <div className="hs-privacy-copy"><div className="hs-eyebrow">Trust is part of the design</div><h2>Support that respects your choices.</h2><p>Independence means being in control. Helm is designed around clear permissions, confirmation before important actions and privacy that keeps personal conversations personal.</p><div className="hs-privacy-points"><span>Permission-led sharing</span><span>Confirm before actions</span><span>Clear activity history</span></div></div>
   <div className="hs-privacy-image"><img src="https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&amp;fit=crop&amp;w=1200&amp;q=85" alt="Family together in a calm home setting" loading="lazy" /></div>
  </div>
 </div>
</section>

<section className="hs-family" id="family">
 <div className="hs-container hs-family-grid">
  <div className="hs-family-image hs-reveal"><img src="https://images.unsplash.com/photo-1511988617509-a57c8a288659?auto=format&amp;fit=crop&amp;w=1300&amp;q=85" alt="Family sharing a happy moment together" loading="lazy" /><div className="hs-family-card"><small>For the people who care</small><p>“Close enough to help. Thoughtful enough to give space.”</p></div></div>
  <div className="hs-family-copy hs-reveal"><div className="hs-eyebrow">For families, too</div><h2>More reassurance for you. More independence for them.</h2><p className="hs-lead">Family members can help with setup, trusted contacts and coordination — while the older adult remains at the centre of their own decisions.</p><ul className="hs-feature-list"><li><b>01</b> Help configure preferences and trusted contacts</li><li><b>02</b> Coordinate practical requests when invited</li><li><b>03</b> Receive only the updates they have agreed to share</li><li><b>04</b> Keep an eye on task outcomes, not private conversations</li></ul></div>
 </div>
</section>

<section className="hs-faq">
 <div className="hs-container hs-faq-grid">
  <div className="hs-faq-title hs-reveal"><div className="hs-eyebrow">A few good questions</div><h2>Good to know.</h2><p>A little more about how Helm fits into everyday life.</p></div>
  <div className="hs-faq-list hs-reveal">
   {FAQ.map(([q, a]) => <Faq key={q} q={q} a={a} />)}
  </div>
 </div>
</section>

<section className="hs-final-cta" id="contact">
 <div className="hs-container hs-reveal"><div className="hs-eyebrow">A more connected everyday</div><h2>Let life feel a little easier.</h2><p>One familiar voice. Thoughtful help when it matters. More room for the things that make life yours.</p><a className="hs-btn" href={NEXT}>Meet your companion <span className="hs-arrow">↗</span></a></div>
</section>
</main>

<footer className="hs-footer">
 <div className="hs-container">
  <div className="hs-footer-top">
   <div className="hs-footer-brand"><a className="hs-brand" href="#top"><span className="hs-brand-mark" style={{borderColor: '#d58d78'}}><span style={{borderColor: '#d58d78'}}></span></span><span>HELM</span></a><p>A premium, voice-first AI companion designed to help older adults enjoy more independence, stay connected and feel confident in everyday life.</p></div>
   <div className="hs-footer-links">
    <div className="hs-footer-col"><strong>Discover</strong><a href="#companion">The companion</a><a href="#workflows">What Helm can do</a><a href="#how">How it works</a></div>
    <div className="hs-footer-col"><strong>People</strong><a href="#family">For families</a><a href="#safety">Trust &amp; safety</a><a href="#contact">Contact</a></div>
    <div className="hs-footer-col"><strong>Explore</strong><a href="#workflows">Everyday help</a><a href="#companion">Our philosophy</a><a href="#top">Back to top ↑</a></div>
   </div>
  </div>
  <div className="hs-footer-bottom"><span>© 2026 Helm. Made with care.</span><span>Designed for independence. Built around people.</span></div>
 </div>
</footer>
  </div>;
}
