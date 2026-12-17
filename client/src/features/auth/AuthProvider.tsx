import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { setCsrfToken } from '../../api/client';
import { fetchSession, loginRequest, logoutRequest } from './api';
import { authReducer, initialAuthState, type AuthAction, type AuthState, type User } from './state';

export type { User } from './state';

/**
 * The dev-only sign-in bypass (`?preview=student|ta|professor`) lives in two local files
 * that are deliberately not in the branch — they say so themselves, and
 * `.git/info/exclude` keeps them out. So this must be an *optional* dependency: importing
 * them by name made every clean clone, CI run and deployment build fail with
 * "Cannot find module './devPreview'".
 *
 * The specifier is assembled at runtime so the compiler does not resolve it, `@vite-ignore`
 * keeps the bundler from trying, and the whole thing is behind `import.meta.env.DEV`, so a
 * production build never reaches it whether the files are present or not.
 */
async function loadPreview(): Promise<{ user: User; install: () => void } | null> {
  if (!import.meta.env.DEV) return null;
  try {
    const name = 'devPreview';
    const [shim, api] = await Promise.all([
      import(/* @vite-ignore */ `./${name}`),
      import(/* @vite-ignore */ `./${name}Api`),
    ]);
    const user: User | null = shim.previewUser?.() ?? null;
    return user ? { user, install: api.installPreviewApi ?? (() => {}) } : null;
  } catch {
    return null; // Not installed: the ordinary sign-in path is the only one.
  }
}

interface AuthApi {
  state: AuthState;
  dispatch: (a: AuthAction) => void;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
}

const Ctx = createContext<AuthApi | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialAuthState);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // DEV-ONLY: ?preview=student|ta|professor shows the design without a backend.
      const preview = await loadPreview();
      if (cancelled) return;
      if (preview) {
        preview.install();
        setCsrfToken('preview');
        dispatch({ type: 'session/restored', user: preview.user });
        return;
      }
      try {
        const r = await fetchSession();
        if (!cancelled) { setCsrfToken(r.csrfToken); dispatch({ type: 'session/restored', user: r.user }); }
      } catch {
        if (!cancelled) dispatch({ type: 'session/ended' });
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const r = await loginRequest(email, password);
    setCsrfToken(r.csrfToken);
    dispatch({ type: 'login/succeeded', user: r.user });
  }, []);

  const logout = useCallback(async () => {
    try { await logoutRequest(); } finally { setCsrfToken(null); dispatch({ type: 'session/ended' }); }
  }, []);

  const value = useMemo(() => ({ state, dispatch, login, logout }), [state, login, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}

/** The signed-in user; only call inside routes wrapped by RequireAuth. */
export function useUser() {
  const { state } = useAuth();
  if (state.status !== 'authenticated') throw new Error('useUser outside an authenticated route');
  return state.user;
}
