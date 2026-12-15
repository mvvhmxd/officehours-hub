import type { Role } from '../../api/types';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  points: number;
  suspendedUntil: string | null;
}

export type AuthState =
  | { status: 'unknown' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: User };

export const initialAuthState: AuthState = { status: 'unknown' };

export type AuthAction =
  | { type: 'session/restored'; user: User }
  | { type: 'session/ended' }
  | { type: 'login/succeeded'; user: User }
  | { type: 'points/synced'; balance: number; suspendedUntil: string | null };

export function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'session/restored':
    case 'login/succeeded':
      return { status: 'authenticated', user: action.user };
    case 'session/ended':
      return { status: 'anonymous' };
    case 'points/synced':
      return state.status === 'authenticated'
        ? { status: 'authenticated', user: { ...state.user, points: action.balance, suspendedUntil: action.suspendedUntil } }
        : state;
  }
}
