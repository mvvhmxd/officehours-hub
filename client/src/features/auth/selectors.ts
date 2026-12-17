import type { IconName } from '../../components/Icon';
import type { User } from './state';

export const isStaff = (u: User) => u.role === 'ta' || u.role === 'professor';
export const homePath = (_u: User) => '/';
export const firstName = (u: User) => u.name.replace(/^(Prof\.?|Dr\.?)\s+/i, '').split(' ')[0] ?? u.name;
export const isSuspended = (u: User, now: number) => !!u.suspendedUntil && new Date(u.suspendedUntil).getTime() > now;

export interface NavLink { to: string; label: string; icon: IconName }

export const navLinks = (u: User): NavLink[] =>
  isStaff(u)
    ? [
      { to: '/', label: 'Home', icon: 'book' },
      { to: '/staff/slots', label: 'My slots', icon: 'calendar' },
      { to: '/teams', label: 'Teams', icon: 'users' },
    ]
    : [
      { to: '/', label: 'Home', icon: 'book' },
      { to: '/find', label: 'Find', icon: 'search' },
      { to: '/my-requests', label: 'Requests', icon: 'booked' },
      { to: '/teams', label: 'Teams', icon: 'users' },
      { to: '/matchmaker', label: 'Matchmaker', icon: 'sparkle' },
    ];
