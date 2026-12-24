import { useEffect, useState } from 'react';
import { api } from '../api';
import { fmt, photoOf, plural, type Any } from './common';
import './landing.css';

// Docs/volunteer/landing_page_volinteer.html as a component. Section links scroll in place because the hash is the app's route.
const to = (id: string) => (e: Any) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); };

// Published projects of verified organisations; the block stays hidden while there are none.
function OpenProjects() {
  const [projects, setProjects] = useState<Any[]>([]);
  useEffect(() => { api.get<Any>('/v1/vol/public/projects').then((r) => setProjects(r.projects.slice(0, 3))).catch(() => {}); }, []);
  if (!projects.length) return null;
  return <div style={{ marginTop: 60 }}>
    <div className="vl-section-heading"><div className="vl-eyebrow">OPEN NOW</div><h2>Projects looking for volunteers.</h2></div>
    <div className="vl-phases">{projects.map((p) => <article className="vl-phase" key={p.id}><img src={photoOf(p.category)} alt="" /><div className="vl-phase-content">
      <span className="vl-phase-number">{p.category.toUpperCase()}</span><h3>{p.name}</h3><p>{fmt(p.startsAt)}{p.location && ` · ${p.location}`}<br />{p.organization} · {p.volunteersNeeded ? `${p.confirmed} of ${p.volunteersNeeded} places filled` : plural(p.confirmed, 'volunteer')}</p>
      <a className="vl-btn" style={{ marginTop: 15 }} href="#/signup">Join this project</a>
    </div></article>)}</div>
  </div>;
}

export default function Landing() {
  return (
    <div className="vl">
      <header className="vl-container" id="top">
        <nav>
          <a href="#top" onClick={to('top')} className="vl-logo">Volunteer<span>Agent</span></a>
          <div className="vl-navlinks">
            <a href="#about" onClick={to('about')}>About</a>
            <a href="#journey" onClick={to('journey')}>How it works</a>
            <a href="#impact" onClick={to('impact')}>Community impact</a>
          </div>
          <a className="vl-btn" href="#/signup">Join as Volunteer</a>
        </nav>
      </header>

      <main>
      <section className="vl-hero vl-container">
        <div>
          <div className="vl-eyebrow">PEOPLE. PURPOSE. COMMUNITY.</div>
          <h1>Small actions.<br /><span>Big changes.</span></h1>
          <p className="vl-hero-copy">
            Bring people together, support meaningful community projects,
            and turn the willingness to help into real-world impact.
            Your next opportunity to make a difference starts here.
          </p>
          <div className="vl-hero-actions">
            <a className="vl-btn" href="#/signup">Become a Volunteer →</a>
            <a className="vl-btn vl-btn-outline" href="#journey" onClick={to('journey')}>Explore how it works</a>
          </div>
          <p className="vl-hero-note">A community platform for people who want to make a difference.</p>
        </div>

        <div className="vl-hero-image">
          <img src="https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=1100&q=85" alt="Volunteers working together in a community" />
          <div className="vl-image-note">
            <strong>Every helping hand matters.</strong>
            <small>One community. Many possibilities.</small>
          </div>
        </div>
      </section>

      <section className="vl-section vl-section-light" id="about">
        <div className="vl-container">
          <div className="vl-section-heading">
            <div className="vl-eyebrow">WHY VOLUNTEER AGENT</div>
            <h2>Make volunteering easier for everyone.</h2>
            <p>
              Community organisations and volunteers can work together
              through one organised journey, from the first idea to
              measurable community outcomes.
            </p>
          </div>
          <div className="vl-stats">
            <div className="vl-stat">
              <strong>Discover</strong>
              <span>Find meaningful community projects</span>
            </div>
            <div className="vl-stat">
              <strong>Participate</strong>
              <span>Contribute your skills and time</span>
            </div>
            <div className="vl-stat">
              <strong>Make an impact</strong>
              <span>See the difference your work creates</span>
            </div>
          </div>
        </div>
      </section>

      <section className="vl-section" id="journey">
        <div className="vl-container">
          <div className="vl-section-heading">
            <div className="vl-eyebrow">THE VOLUNTEER JOURNEY</div>
            <h2>From an idea to real-world impact.</h2>
            <p>
              Every community project moves through a series of
              connected phases. Volunteer Agent helps coordinate
              each stage while people make the difference.
            </p>
          </div>

          <div className="vl-phases">
            <article className="vl-phase">
              <img src="https://images.unsplash.com/photo-1556761175-b413da4baf72?w=800&q=80" alt="Community members planning a project" />
              <div className="vl-phase-content">
                <span className="vl-phase-number">PHASE 01</span>
                <h3>Project Planning</h3>
                <p>Identify community needs, define project goals, plan activities and organise timelines.</p>
              </div>
            </article>

            <article className="vl-phase">
              <img src="https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=800&q=80" alt="People coming together as a community" />
              <div className="vl-phase-content">
                <span className="vl-phase-number">PHASE 02</span>
                <h3>Volunteer Recruitment</h3>
                <p>Invite people to participate, collect registrations and build a community of volunteers.</p>
              </div>
            </article>

            <article className="vl-phase">
              <img src="https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=800&q=80" alt="Volunteers collaborating" />
              <div className="vl-phase-content">
                <span className="vl-phase-number">PHASE 03</span>
                <h3>Volunteer Matching</h3>
                <p>Connect volunteers with roles and tasks that suit their skills, interests and availability.</p>
              </div>
            </article>

            <article className="vl-phase">
              <img src="https://images.unsplash.com/photo-1469571486292-0ba58a3f068b?w=800&q=80" alt="Volunteers distributing community supplies" />
              <div className="vl-phase-content">
                <span className="vl-phase-number">PHASE 04</span>
                <h3>Resource Coordination</h3>
                <p>Coordinate supplies, equipment, donations, sponsors and the resources needed for the project.</p>
              </div>
            </article>

            <article className="vl-phase">
              <img src="https://images.unsplash.com/photo-1593113598332-cd288d649433?w=800&q=80" alt="Volunteers carrying out community work" />
              <div className="vl-phase-content">
                <span className="vl-phase-number">PHASE 05</span>
                <h3>Field Execution</h3>
                <p>Coordinate activities, attendance, task progress and updates as volunteers work on the ground.</p>
              </div>
            </article>

            <article className="vl-phase">
              <img src="https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?w=800&q=80" alt="Volunteers celebrating their collective work" />
              <div className="vl-phase-content">
                <span className="vl-phase-number">PHASE 06</span>
                <h3>Impact &amp; Recognition</h3>
                <p>Review completed work, record evidence, share outcomes and recognise volunteer contributions.</p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="vl-section vl-section-light">
        <div className="vl-container vl-features">
          <div className="vl-feature-image">
            <img src="https://images.unsplash.com/photo-1531206715517-5c0ba140b2b8?w=1000&q=85" alt="Volunteers working together to help their community" />
          </div>
          <div>
            <div className="vl-eyebrow">ONE CONNECTED COMMUNITY</div>
            <h2>Less coordination stress. More meaningful work.</h2>
            <div className="vl-feature-list">
              <div className="vl-feature-item">
                <div className="vl-feature-icon">◎</div>
                <div>
                  <h3>One place for opportunities</h3>
                  <p>Help volunteers discover projects and understand where they can contribute.</p>
                </div>
              </div>
              <div className="vl-feature-item">
                <div className="vl-feature-icon">↗</div>
                <div>
                  <h3>Better coordination</h3>
                  <p>Keep project tasks, schedules, volunteer assignments and updates organised.</p>
                </div>
              </div>
              <div className="vl-feature-item">
                <div className="vl-feature-icon">♡</div>
                <div>
                  <h3>Stronger communities</h3>
                  <p>Encourage participation, collaboration and lasting volunteer relationships.</p>
                </div>
              </div>
              <div className="vl-feature-item">
                <div className="vl-feature-icon">✦</div>
                <div>
                  <h3>Visible community impact</h3>
                  <p>Document completed activities and communicate project outcomes transparently.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="vl-section" id="impact">
        <div className="vl-container">
          <div className="vl-section-heading">
            <div className="vl-eyebrow">THE POWER OF PEOPLE</div>
            <h2>Real people. Meaningful action.</h2>
            <p>
              From neighbourhood initiatives to community support,
              every contribution helps create a stronger society.
            </p>
          </div>
          <div className="vl-gallery">
            <img src="https://images.unsplash.com/photo-1469571486292-0ba58a3f068b?w=1000&q=85" alt="Volunteers helping people in their community" />
            <div className="vl-gallery-side">
              <img src="https://images.unsplash.com/photo-1542810634-71277d95dcbb?w=800&q=85" alt="Community education and support" />
              <img src="https://images.unsplash.com/photo-1594708767771-a7502209ff51?w=800&q=85" alt="People working together on a community initiative" />
            </div>
          </div>
          <OpenProjects />
        </div>
      </section>

      <section className="vl-container">
        <div className="vl-cta">
          <div className="vl-eyebrow" style={{ color: '#a8d6b9' }}>YOUR COMMUNITY NEEDS YOU</div>
          <h2>Be the reason someone smiles.</h2>
          <p>
            Join a community of people who believe that meaningful
            change starts when we work together.
          </p>
          <a className="vl-btn" href="#/signup">Start Your Volunteer Journey →</a>
        </div>
      </section>
      </main>

      <footer>
        <div className="vl-container vl-footer-row">
          <div>
            <a href="#top" onClick={to('top')} className="vl-logo">Volunteer<span>Agent</span></a>
            <p>Bringing people together for meaningful community action.</p>
          </div>
          <div className="vl-footer-links">
            <a href="#about" onClick={to('about')}>About</a>
            <a href="#journey" onClick={to('journey')}>How it works</a>
            <a href="#/login">Volunteer Login</a>
          </div>
          <p>© 2026 Volunteer Agent</p>
        </div>
      </footer>
    </div>
  );
}
