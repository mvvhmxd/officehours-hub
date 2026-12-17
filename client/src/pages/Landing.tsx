import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { Icon } from '../components/Icon';
import { PlateScoreSheet, PlateWeek, PlateLedger } from '../features/landing/plates';

/** Three steps, each one a thing the student actually does. */
const STEPS = [
  { icon: 'search', title: 'Find the hour', body: 'Office hours for your courses, with how many places are left and when requests close. No refreshing, no racing.' },
  { icon: 'pencil', title: 'Say why you need it', body: 'Up to 50 words, and red priority has to be justified. The reason is the request: a blank one cannot be scored.' },
  { icon: 'cgpa', title: 'See how it was decided', body: 'Every request is scored by the same printed rules, and your score is shown line by line. Allocation is arithmetic you can check.' },
] as const;

/** The rules the system enforces. Each is implemented, not aspirational. */
const RULES = [
  ['A reason is required', 'Up to 50 words. Red priority must carry a justification, and the form refuses it without one.'],
  ['Points, not seniority', 'You start the term with a balance, gain a point for attending and lose three for not turning up. Run out and you are suspended from requesting.'],
  ['Requests close before the hour', 'Each slot has its own deadline so the allocation can be run once, fairly, rather than first-come.'],
  ['One place, one student', 'Capacity is held against the slot. When it is gone you join the waitlist in score order, and you can see your position.'],
  ['Claimed is not verified', 'Anything a student states about themselves is marked as their claim until a TA or professor countersigns it.'],
] as const;

export default function Landing() {
  useEffect(() => { document.title = 'OfficeHours Hub — office hours, allocated fairly'; }, []);

  return (
    <div className="landing">
      <a className="skip-link" href="#main">Skip to main content</a>

      <header className="landing-head">
        <div className="landing-head-in">
          <Link className="landing-brand" to="/">
            <BrandMark size={30} />
            <span>OfficeHours Hub</span>
          </Link>
          <nav className="landing-nav" aria-label="This page">
            <a href="#how">How it works</a>
            <a href="#rules">The rules</a>
            <a href="#staff">For staff</a>
            <a href="#project">The project</a>
          </nav>
          <div className="landing-head-actions">
            <Link className="btn btn-ghost btn-sm" to="/login">Sign in</Link>
            <Link className="btn btn-primary btn-sm" to="/signup">Create your account</Link>
          </div>
        </div>
      </header>

      <main id="main">
        {/* The mechanism is on screen before any scrolling happens. */}
        <section className="landing-hero">
          <div className="landing-hero-say">
            <h1>Office hours, allocated by what you wrote — not by who refreshed fastest.</h1>
            <p className="landing-lede">
              OfficeHours Hub is where a university department publishes its office hours and students
              request them. You say what you need and why; every request is scored by the same printed
              rules; and the arithmetic that decided yours is shown to you, line by line.
            </p>
            <div className="landing-actions">
              <Link className="btn btn-primary" to="/signup"><Icon name="plus" size={18} />Create your account</Link>
              <Link className="btn btn-ghost" to="/login">I already have one</Link>
            </div>
            <p className="landing-note">University email required. Staff accounts are created the same way.</p>
          </div>
          <figure className="landing-hero-show">
            <PlateScoreSheet />
            <figcaption>A request as the allocator sees it. Sample data.</figcaption>
          </figure>
        </section>

        <section id="how" className="landing-section">
          <h2 className="landing-h2">How it works</h2>
          <ol className="landing-steps">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="step-n num" aria-hidden="true">{i + 1}</span>
                <h3><Icon name={s.icon} size={20} />{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="landing-split">
          <figure className="landing-figure">
            <PlateWeek />
            <figcaption>Hours for your courses, with places left and a closing time. Sample data.</figcaption>
          </figure>
          <div>
            <h2 className="landing-h2">Nothing is first-come</h2>
            <p>
              Requests for a slot are collected until that slot's deadline, then allocated in one pass.
              Being quick does not help you; having a real reason does. If you do not get a place you
              join the waitlist in score order and you are told where you stand.
            </p>
            <p>
              Being unserved last round counts in your favour next time, so the person who keeps missing
              out stops missing out.
            </p>
          </div>
        </section>

        <section className="landing-split landing-split-flip">
          <figure className="landing-figure">
            <PlateLedger />
            <figcaption>The points ledger, with every change and its reason. Sample data.</figcaption>
          </figure>
          <div>
            <h2 className="landing-h2">Turning up is the whole deal</h2>
            <p>
              A place you booked and did not use is a place nobody got. Attendance is marked by the TA
              or professor who ran the hour, and your balance moves accordingly — up one for attending,
              down three for not turning up.
            </p>
            <p>Every entry in the ledger names its reason, so a balance is never a mystery.</p>
          </div>
        </section>

        <section id="rules" className="landing-section">
          <h2 className="landing-h2">The rules it enforces</h2>
          <p className="landing-sub">These are implemented in the product, not a statement of intent.</p>
          <dl className="landing-rules">
            {RULES.map(([term, def]) => (
              <div key={term}>
                <dt><Icon name="allocated" size={18} />{term}</dt>
                <dd>{def}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="staff" className="landing-section landing-staff">
          <h2 className="landing-h2">For teaching assistants and professors</h2>
          <div className="landing-cols">
            <div>
              <h3><Icon name="calendar" size={20} />Publish an hour in one form</h3>
              <p>Course, group, time, capacity, room or meeting link, and the request deadline. Students see it immediately.</p>
            </div>
            <div>
              <h3><Icon name="allocated" size={20} />Allocate in one press</h3>
              <p>When the deadline passes, run the allocation. Places are filled in score order and the rest become an ordered waitlist.</p>
            </div>
            <div>
              <h3><Icon name="verified" size={20} />Countersign what students claim</h3>
              <p>A student's achievements stay marked as their own claim until you verify them. Editing a verified claim sends it back for checking.</p>
            </div>
          </div>
        </section>

        <section id="project" className="landing-section landing-project">
          <h2 className="landing-h2">About the project</h2>
          <div className="landing-cols">
            <div>
              <h3>What it is</h3>
              <p>
                A course project: a university office-hours system covering publishing, requesting,
                scoring, allocation, attendance, a points economy, student profiles with staff
                verification, and team formation for projects and hackathons.
              </p>
            </div>
            <div>
              <h3>How it is built</h3>
              <p>
                React and TypeScript on Vite, with no UI framework and no icon library — every icon,
                avatar and plate on this site is authored SVG. The design system is documented in
                <code> DESIGN.md</code>.
              </p>
            </div>
            <div>
              <h3>What is not real yet</h3>
              <p>
                Profiles, portfolios, trusted devices, team formation and sign-up have no server behind
                them; they are held in your browser and every screen says so. The endpoints they need
                are specified in <code>docs/API-ADDITIONS.md</code>.
              </p>
            </div>
          </div>
        </section>

        <section className="landing-close">
          <h2>Start with your university email.</h2>
          <p>Your account is created once, and the first time you sign in the hub shows you how it works.</p>
          <Link className="btn btn-primary btn-lg" to="/signup"><Icon name="plus" size={20} />Create your account</Link>
        </section>
      </main>

      <footer className="landing-foot">
        <div className="landing-foot-in">
          <div className="landing-foot-brand">
            <span className="landing-foot-lockup"><BrandMark size={26} dark />OfficeHours Hub</span>
            <p>Office hours, allocated by what you wrote.</p>
          </div>
          <nav aria-label="Footer">
            <h2>The product</h2>
            <a href="#how">How it works</a>
            <a href="#rules">The rules</a>
            <a href="#staff">For staff</a>
          </nav>
          <nav aria-label="Your account">
            <h2>Your account</h2>
            <Link to="/signup">Create your account</Link>
            <Link to="/login">Sign in</Link>
          </nav>
          <nav aria-label="The project">
            <h2>The project</h2>
            <a href="#project">About</a>
            <a href="https://github.com/mvvhmxd/officehours-hub" rel="noreferrer noopener" target="_blank">
              Source<Icon name="link" size={14} />
            </a>
          </nav>
        </div>
        <p className="landing-foot-fine">
          A course project. Demo data only — no real student record is held here.
        </p>
      </footer>
    </div>
  );
}
