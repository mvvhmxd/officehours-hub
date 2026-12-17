import { useEffect, useReducer, useRef, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../features/auth/AuthProvider';
import { homePath } from '../features/auth/selectors';
import { initialLoginState, loginClientErrors, loginReducer, type LoginField } from '../features/auth/loginState';

const DEMO_PASSWORD = 'Demo!2026';
const DEMO = [
  { email: 's.ali@demo.msa.test', role: 'Student, group rep.' },
  { email: 's.mona@demo.msa.test', role: 'Student' },
  { email: 'ta.hana@demo.msa.test', role: 'TA' },
  { email: 'prof.nadia@demo.msa.test', role: 'Professor' },
];

export default function Login() {
  const { state, login } = useAuth();
  const navigate = useNavigate();
  const [form, dispatch] = useReducer(loginReducer, initialLoginState);
  const submitRef = useRef<HTMLButtonElement>(null);
  const { fieldErrors } = form;

  useEffect(() => { document.title = 'Sign in · OfficeHours Hub'; }, []);
  // After a failed attempt put the cursor where the fix happens: first invalid field, else the password.
  useEffect(() => {
    if (!form.error && !fieldErrors.email && !fieldErrors.password) return;
    document.getElementById(fieldErrors.email ? 'email' : 'password')?.focus();
  }, [form.error, fieldErrors.email, fieldErrors.password]);

  if (state.status === 'authenticated') return <Navigate to={homePath(state.user)} replace />;

  /** Fill both fields from a demo account and put the cursor on the button, so the
   *  next thing to do is the only thing left to do. */
  function useDemo(email: string) {
    dispatch({ type: 'emailChanged', value: email });
    dispatch({ type: 'passwordChanged', value: DEMO_PASSWORD });
    submitRef.current?.focus();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const clientErrors = loginClientErrors(form);
    if (Object.keys(clientErrors).length) { dispatch({ type: 'blockedByClientChecks', fieldErrors: clientErrors }); return; }
    dispatch({ type: 'submitted' });
    try {
      await login(form.email.trim(), form.password);
      dispatch({ type: 'succeeded' });
      navigate('/', { replace: true });
    } catch (err) {
      const fields: typeof fieldErrors = {};
      if (err instanceof ApiError) for (const k of ['email', 'password'] as LoginField[]) if (err.fields?.[k]) fields[k] = err.fields[k];
      dispatch({ type: 'failed', message: err instanceof ApiError && !Object.keys(fields).length ? err.message : '', fieldErrors: fields });
    }
  }

  return (
    <div className="login-page">
      <a className="skip-link" href="#main">Skip to main content</a>
      <main id="main" className="container login-box">
        <div className="login-brand">
          <BrandMark size={44} signing />
          <span className="login-brand-name">OfficeHours Hub</span>
        </div>
        <div className="card stack">
          <h1>Sign in</h1>
          <form onSubmit={onSubmit} noValidate className="stack">
            <div className={`field ${fieldErrors.email ? 'is-invalid' : ''}`}>
              <label className="label" htmlFor="email">University email</label>
              <input className="input" id="email" type="email" autoComplete="username" required value={form.email}
                aria-invalid={fieldErrors.email || form.error ? true : undefined}
                aria-describedby={fieldErrors.email ? 'email-err' : undefined}
                onChange={(e) => dispatch({ type: 'emailChanged', value: e.target.value })} />
              {fieldErrors.email && <span className="error" id="email-err">{fieldErrors.email}</span>}
            </div>
            <div className={`field ${fieldErrors.password ? 'is-invalid' : ''}`}>
              <label className="label" htmlFor="password">Password</label>
              <input className="input" id="password" type="password" autoComplete="current-password" required value={form.password}
                aria-invalid={fieldErrors.password || form.error ? true : undefined}
                aria-describedby={fieldErrors.password ? 'password-err' : form.error ? 'login-error' : undefined}
                onChange={(e) => dispatch({ type: 'passwordChanged', value: e.target.value })} />
              {fieldErrors.password && <span className="error" id="password-err">{fieldErrors.password}</span>}
            </div>
            <div aria-live="assertive">
              {form.error && <p className="alert" role="alert" id="login-error" style={{ margin: 0 }}>{form.error}</p>}
            </div>
            <button ref={submitRef} type="submit" className="btn btn-primary btn-block" disabled={form.busy}>{form.busy ? 'Signing in…' : 'Sign in'}</button>
            <p className="text-sm" style={{ margin: 0 }}>
              First time here? <Link to="/signup">Create your account</Link> with your university email.
            </p>
          </form>
        </div>
        <section className="card card-inset stack-sm" aria-labelledby="demo-h">
          <h2 id="demo-h" className="card-title">Demo accounts</h2>
          <p className="text-sm text-muted" style={{ margin: 0 }}>
            Course demo data only. Pick one to fill the form. Password for all: <code className="num">{DEMO_PASSWORD}</code>
          </p>
          <ul className="demo-list">
            {DEMO.map((d) => (
              <li key={d.email}>
                <button type="button" className="demo-pick" onClick={() => useDemo(d.email)}>
                  <span className="demo-email num">{d.email}</span>
                  <span className="demo-role">{d.role}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
