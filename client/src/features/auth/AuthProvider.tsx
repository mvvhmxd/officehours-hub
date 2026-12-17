import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { setCsrfToken } from '../../api/client';
import { fetchSession, loginRequest, logoutRequest } from './api';
import { authReducer, initialAuthState, type AuthAction, type AuthState } from './state';
import { previewUser } from './devPreview';
import { installPreviewApi } from './devPreviewApi';

export type { User } from './state';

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
    // DEV-ONLY: ?preview=student|ta|professor shows the design without a backend.
    const preview = previewUser();
    if (preview) {
      installPreviewApi();
      setCsrfToken('preview');
      dispatch({ type: 'session/restored', user: preview });
      return;
    }

    fetchSession()
      .then((r) => { setCsrfToken(r.csrfToken); dispatch({ type: 'session/restored', user: r.user }); })
      .catch(() => dispatch({ type: 'session/ended' }));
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
