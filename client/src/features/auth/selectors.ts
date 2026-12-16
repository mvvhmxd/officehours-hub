import type { User } from './state';

export const isStaff = (u: User) => u.role === 'ta' || u.role === 'professor';
export const homePath = (u: User) => (isStaff(u) ? '/staff/slots' : '/find');
export const firstName = (u: User) => u.name.replace(/^(Prof\.?|Dr\.?)\s+/i, '').split(' ')[0] ?? u.name;
export const isSuspended = (u: User, now: number) => !!u.suspendedUntil && new Date(u.suspendedUntil).getTime() > now;
export const navLinks = (u: User): { to: string; label: string }[] =>
  isStaff(u) ? [{ to: '/staff/slots', label: 'My slots' }] : [{ to: '/find', label: 'Find' }, { to: '/my-requests', label: 'My requests' }, { to: '/matchmaker', label: 'Matchmaker' }];
