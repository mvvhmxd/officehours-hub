import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { BrandMark } from '../components/BrandMark';
import { LocalNote } from '../components/LocalNote';
import { IdentityForm, identityIsValid } from '../features/profile/IdentityForm';
import { StaffPortfolioForm, StudentPortfolioForm, staffPortfolioIsValid, studentPortfolioIsValid } from '../features/profile/PortfolioForm';
import { addSignup, blankProfile, saveProfile } from '../features/local/store';
import { emailProblem, makeCode, passwordChecks, passwordIsStrong, universityIdProblem, UNIVERSITY_DOMAIN_HINT } from '../features/signup/validation';
import type { Profile } from '../features/local/types';
import type { Role } from '../api/types';

/**
 * The sign-up the notebook draws, in order:
 *
 *   Uni mail -> verify code -> ID and password creation -> portfolio build-up
 *   (student, or TA/Doctor) -> personal identity (all users).
 *
 * There is no mail server and no account endpoint on this branch, so the step that would
 * send a code generates one and shows it, under a panel that says exactly that. It is not
 * dressed up as a real message: a fake inbox would be a lie the rest of the product would
 * have to keep.
 */

type StepId = 'email' | 'code' | 'credentials' | 'portfolio' | 'identity' | 'done';

const STEPS: { id: StepId; label: string }[] = [
  { id: 'email', label: 'University email' },
  { id: 'code', label: 'Verification' },
  { id: 'credentials', label: 'ID and password' },
  { id: 'portfolio', label: 'Portfolio' },
  { id: 'identity', label: 'Identity' },
];

export default function Signup() {
  const navigate = useNavigate();
  const id = useId().replace(/:/g, '');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const [step, setStep] = useState<StepId>('email');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('student');
  const [sentCode, setSentCode] = useState('');
  const [typedCode, setTypedCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [universityId, setUniversityId] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [trustDevice, setTrustDevice] = useState(true);
  const [touched, setTouched] = useState(false);
  const [draft, setDraft] = useState<Profile>(() => blankProfile('pending'));

  useEffect(() => { document.title = 'Create your account · OfficeHours Hub'; }, []);
  // Move focus to the new step's heading, but not on first mount: on arrival the
  // person has not navigated anywhere, and focus belongs at the top of the document.
  useEffect(() => {
    setTouched(false);
    if (firstRender.current) { firstRender.current = false; return; }
    headingRef.current?.focus();
  }, [step]);

  const stepIndex = STEPS.findIndex((s) => s.id === step);
  const emailErr = emailProblem(email);
  const idErr = universityIdProblem(universityId);
  const checks = passwordChecks(password);
  const confirmErr = confirm !== '' && confirm !== password ? 'The two passwords are not the same.' : null;

  function go(next: StepId) { setStep(next); }

  function sendCode() {
    setTouched(true);
    if (emailErr) return;
    setSentCode(makeCode());
    setTypedCode('');
    setCodeError(null);
    go('code');
  }

  function verify() {
    setTouched(true);
    if (typedCode.trim() !== sentCode) {
      setCodeError('That code does not match the one issued. Check the six digits and try again.');
      return;
    }
    setCodeError(null);
    go('credentials');
  }

  function finish() {
    setTouched(true);
    if (!identityIsValid(draft.identity)) return;
    const userId = `local_${universityId}`;
    addSignup({ id: userId, email: email.trim(), universityId: universityId.trim(), role, createdAt: new Date().toISOString() });
    saveProfile(userId, { identity: draft.identity, student: draft.student, staff: draft.staff });
    go('done');
  }

  return (
    <div className="login-page">
      {/* .login-page zeroes its inline padding, so the gutter has to come from a
          nested .container — the same nesting the sign-in page uses. */}
      <main id="main" className="container signup-box stack stack-lg">
        <p className="login-brand"><BrandMark size={28} />OfficeHours Hub</p>

        {step !== 'done' && (
          <ol className="stepper" aria-label={`Step ${stepIndex + 1} of ${STEPS.length}`}>
            {STEPS.map((s, i) => (
              <li key={s.id} className={i === stepIndex ? 'is-current' : i < stepIndex ? 'is-done' : ''} aria-current={i === stepIndex ? 'step' : undefined}>
                <span className="stepper-mark" aria-hidden="true">{i < stepIndex ? <Icon name="check" size={14} /> : i + 1}</span>
                <span className="stepper-label">{s.label}</span>
              </li>
            ))}
          </ol>
        )}

        {/* ---------------------------------------------------------------- email -- */}
        {step === 'email' && (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); sendCode(); }} noValidate>
            <h1 ref={headingRef} tabIndex={-1}>Create your account</h1>
            <p className="text-muted">Start with the university address your ID is linked to. A six-digit code goes to it.</p>

            <div className={`field${touched && emailErr ? ' is-invalid' : ''}`}>
              <label className="label" htmlFor={`${id}-email`}>University email</label>
              <input
                id={`${id}-email`} className="input" type="email" autoComplete="email" autoFocus value={email}
                aria-invalid={!!(touched && emailErr) || undefined}
                aria-describedby={touched && emailErr ? `${id}-email-err` : `${id}-email-hint`}
                onChange={(e) => setEmail(e.target.value)}
              />
              {touched && emailErr
                ? <span className="error" id={`${id}-email-err`}>{emailErr}</span>
                : <span className="hint" id={`${id}-email-hint`}>Use {UNIVERSITY_DOMAIN_HINT}.</span>}
            </div>

            <fieldset className="fieldset stack stack-sm">
              <legend className="legend">What are you signing up as?</legend>
              <label className="choice">
                <input type="radio" name={`${id}-role`} checked={role === 'student'} onChange={() => setRole('student')} />
                <span className="choice-body">
                  <span className="choice-title"><Icon name="user" size={18} />Student</span>
                  <span className="text-sm text-muted">You will add your CGPA, courses and achievements next.</span>
                </span>
              </label>
              <label className="choice">
                <input type="radio" name={`${id}-role`} checked={role === 'ta'} onChange={() => setRole('ta')} />
                <span className="choice-body">
                  <span className="choice-title"><Icon name="teacher" size={18} />TA</span>
                  <span className="text-sm text-muted">You will list the courses you assist on and your weekly office hours.</span>
                </span>
              </label>
              <label className="choice">
                <input type="radio" name={`${id}-role`} checked={role === 'professor'} onChange={() => setRole('professor')} />
                <span className="choice-body">
                  <span className="choice-title"><Icon name="lectern" size={18} />Professor</span>
                  <span className="text-sm text-muted">Same as a TA, with authority over course-wide announcements.</span>
                </span>
              </label>
            </fieldset>

            <button type="submit" className="btn btn-block"><Icon name="mail" size={18} />Send me a code</button>
            <p className="text-sm">Already have an account? <Link to="/login">Sign in</Link>.</p>
          </form>
        )}

        {/* ----------------------------------------------------------------- code -- */}
        {step === 'code' && (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); verify(); }} noValidate>
            <h1 ref={headingRef} tabIndex={-1}>Check your email</h1>
            <p className="text-muted">We sent a six-digit code to <strong>{email}</strong>.</p>

            <div className="code-panel">
              <p className="code-panel-title"><Icon name="warning" size={16} />No mail server on this branch</p>
              <p className="text-sm">
                Nothing was actually sent. The code this step would have mailed is:
              </p>
              <p className="code-value num">{sentCode}</p>
            </div>

            <div className={`field${codeError ? ' is-invalid' : ''}`}>
              <label className="label" htmlFor={`${id}-code`}>Verification code</label>
              <input
                id={`${id}-code`} className="input num code-input" inputMode="numeric" autoComplete="one-time-code"
                maxLength={6} autoFocus value={typedCode}
                aria-invalid={!!codeError || undefined}
                aria-describedby={codeError ? `${id}-code-err` : undefined}
                onChange={(e) => { setTypedCode(e.target.value.replace(/\D/g, '')); setCodeError(null); }}
              />
              {codeError && <span className="error" id={`${id}-code-err`} role="alert">{codeError}</span>}
            </div>

            <div className="cluster">
              <button type="submit" className="btn" disabled={typedCode.length !== 6}><Icon name="check" size={18} />Verify</button>
              <button type="button" className="btn btn-ghost" onClick={() => { setSentCode(makeCode()); setTypedCode(''); setCodeError(null); }}>
                Send a new code
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => go('email')}>
                <Icon name="chevron-left" size={18} />Change email
              </button>
            </div>
          </form>
        )}

        {/* ---------------------------------------------------------- credentials -- */}
        {step === 'credentials' && (
          <form
            className="stack"
            onSubmit={(e) => { e.preventDefault(); setTouched(true); if (!idErr && passwordIsStrong(password) && !confirmErr && confirm) go('portfolio'); }}
            noValidate
          >
            <h1 ref={headingRef} tabIndex={-1}>Your ID and password</h1>
            <p className="text-muted">The ID is the one on your university card. You will sign in with either it or your email.</p>

            <div className={`field${touched && idErr ? ' is-invalid' : ''}`}>
              <label className="label" htmlFor={`${id}-uid`}>University ID</label>
              <input
                id={`${id}-uid`} className="input num" inputMode="numeric" autoFocus value={universityId}
                aria-invalid={!!(touched && idErr) || undefined}
                aria-describedby={touched && idErr ? `${id}-uid-err` : undefined}
                onChange={(e) => setUniversityId(e.target.value.replace(/\D/g, ''))}
              />
              {touched && idErr && <span className="error" id={`${id}-uid-err`}>{idErr}</span>}
            </div>

            <div className="field">
              <label className="label" htmlFor={`${id}-pw`}>Password</label>
              <input
                id={`${id}-pw`} className="input" type="password" autoComplete="new-password" value={password}
                aria-describedby={`${id}-pw-checks`}
                onChange={(e) => setPassword(e.target.value)}
              />
              <ul className="pw-checks" id={`${id}-pw-checks`}>
                {checks.map((c) => (
                  <li key={c.label} className={c.met ? 'is-met' : ''}>
                    <Icon name={c.met ? 'check' : 'close'} size={14} />
                    {c.label}
                  </li>
                ))}
              </ul>
            </div>

            <div className={`field${confirmErr ? ' is-invalid' : ''}`}>
              <label className="label" htmlFor={`${id}-pw2`}>Password again</label>
              <input
                id={`${id}-pw2`} className="input" type="password" autoComplete="new-password" value={confirm}
                aria-invalid={!!confirmErr || undefined}
                onChange={(e) => setConfirm(e.target.value)}
              />
              {confirmErr && <span className="error">{confirmErr}</span>}
            </div>

            <label className="check">
              <input type="checkbox" checked={trustDevice} onChange={(e) => setTrustDevice(e.target.checked)} />
              Trust this device for 90 days
            </label>
            <p className="hint" style={{ marginTop: '-0.5rem' }}>An account can trust two devices at a time.</p>

            <div className="cluster">
              <button type="submit" className="btn" disabled={!!idErr || !passwordIsStrong(password) || !!confirmErr || !confirm}>
                Continue<Icon name="chevron-right" size={18} />
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => go('code')}><Icon name="chevron-left" size={18} />Back</button>
            </div>
          </form>
        )}

        {/* ------------------------------------------------------------ portfolio -- */}
        {step === 'portfolio' && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const ok = role === 'student' ? studentPortfolioIsValid(draft.student) : staffPortfolioIsValid(draft.staff);
              if (ok) go('identity');
            }}
          >
            <h1 ref={headingRef} tabIndex={-1}>Build your portfolio</h1>
            <p className="text-muted">
              {role === 'student'
                ? 'Your CGPA, the courses you are enrolled in, and anything you have earned outside them. A TA or an admin checks each claim before it counts.'
                : 'The courses you are involved in, and how many office hours you hold in a week.'}
            </p>

            {role === 'student'
              ? <StudentPortfolioForm value={draft.student} onChange={(student) => setDraft({ ...draft, student })} />
              : <StaffPortfolioForm value={draft.staff} onChange={(staff) => setDraft({ ...draft, staff })} />}

            <div className="cluster">
              <button type="submit" className="btn">Continue<Icon name="chevron-right" size={18} /></button>
              <button type="button" className="btn btn-ghost" onClick={() => go('credentials')}><Icon name="chevron-left" size={18} />Back</button>
              <button type="button" className="btn btn-ghost" onClick={() => go('identity')}>Skip for now</button>
            </div>
          </form>
        )}

        {/* ------------------------------------------------------------- identity -- */}
        {step === 'identity' && (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); finish(); }}>
            <h1 ref={headingRef} tabIndex={-1}>Who you are</h1>
            <p className="text-muted">This is what everyone else sees on your profile.</p>

            <IdentityForm
              value={draft.identity}
              name={email.split('@')[0] ?? 'you'}
              staff={role !== 'student'}
              onChange={(identity) => setDraft({ ...draft, identity })}
            />

            <div className="cluster">
              <button type="submit" className="btn" disabled={!identityIsValid(draft.identity)}>
                <Icon name="check" size={18} />Create my account
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => go('portfolio')}><Icon name="chevron-left" size={18} />Back</button>
            </div>
          </form>
        )}

        {/* ----------------------------------------------------------------- done -- */}
        {step === 'done' && (
          <div className="stack">
            <h1 ref={headingRef} tabIndex={-1}>Your account is set up</h1>
            <p className="text-muted">
              Everything you entered is saved on this device under ID <strong className="num">{universityId}</strong>.
            </p>
            <p>
              Creating the real account needs the server. Until then, sign in with one of the
              demo accounts and the hub works exactly as it will for you.
            </p>
            <Link className="btn btn-block" to="/login"><Icon name="arrow-right" size={18} />Go to sign in</Link>
          </div>
        )}

        <LocalNote>
          No account was created on a server. This flow builds and validates every step the
          notebook asks for; <code>docs/API-ADDITIONS.md</code> lists the endpoints that make it real.
        </LocalNote>
      </main>
    </div>
  );
}
