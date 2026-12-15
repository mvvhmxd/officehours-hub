import type { ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import type { Role } from '../../api/types';
import { useAuth } from './AuthProvider';
import { homePath } from './selectors';

/** Route guard: anonymous -> /login; wrong role -> that role's home. Works as wrapper or as a layout route. */
export function RequireAuth({ children, roles }: { children?: ReactNode; roles?: Role[] }) {
  const { state } = useAuth();
  if (state.status === 'unknown') return <p role="status" className="boot">Loading…</p>;
  if (state.status === 'anonymous') return <Navigate to="/login" replace />;
  if (roles && !roles.includes(state.user.role)) return <Navigate to={homePath(state.user)} replace />;
  return <>{children ?? <Outlet />}</>;
}
