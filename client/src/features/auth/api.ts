import { get, post } from '../../api/client';
import type { User } from './state';

export interface Session { user: User; csrfToken: string }
export const fetchSession = () => get<Session>('/auth/me');
export const loginRequest = (email: string, password: string) => post<Session>('/auth/login', { email, password });
export const logoutRequest = () => post<void>('/auth/logout');
