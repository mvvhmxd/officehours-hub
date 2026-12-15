import type { PointsEntry, PointsView, RequestView } from '../../api/types';
import { plural } from '../../lib/format';
import type { MyRequestsState } from './state';

export const canWithdraw = (r: RequestView) => r.status === 'pending';
export const waitlistText = (r: RequestView) =>
  r.status === 'waitlisted' ? (r.waitlistPosition ? `You are number ${r.waitlistPosition} on the waitlist.` : 'You are on the waitlist.') : '';

/** Upcoming first, withdrawn last. */
export const sortedRequests = (items: RequestView[]) =>
  [...items].sort((a, b) => Number(a.status === 'withdrawn') - Number(b.status === 'withdrawn') || a.slot.startsAt.localeCompare(b.slot.startsAt));

export const activeCount = (items: RequestView[]) => items.filter((r) => r.status !== 'withdrawn').length;
export const summaryText = (items: RequestView[]) => {
  const count = (st: RequestView['status']) => items.filter((r) => r.status === st).length;
  const parts = [
    count('pending') && `${count('pending')} pending`,
    count('allocated') && `${count('allocated')} allocated`,
    count('waitlisted') && `${count('waitlisted')} waitlisted`,
    count('withdrawn') && `${count('withdrawn')} withdrawn`,
  ].filter(Boolean);
  return parts.length ? `${plural(items.length, 'request')}: ${parts.join(', ')}` : 'No requests yet';
};
export const confirmingRequest = (s: MyRequestsState) => s.list.items.find((r) => r.id === s.confirmingId) ?? null;

export const isSuspended = (p: PointsView, now: number) => !!p.suspendedUntil && new Date(p.suspendedUntil).getTime() > now;
export const suspensionText = (p: PointsView, now: number) => {
  if (!isSuspended(p, now)) return '';
  const until = new Date(p.suspendedUntil!);
  return until.getFullYear() > new Date(now).getFullYear() + 50
    ? 'Your account is suspended until a staff member restores it. You cannot send new requests.'
    : `Your account is suspended until ${until.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}. You cannot send new requests until then.`;
};
export const deltaText = (e: PointsEntry) => {
  const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
  return e.appliedDelta === e.requestedDelta ? sign(e.appliedDelta) : `${sign(e.appliedDelta)} (of ${sign(e.requestedDelta)})`;
};
export const reasonLabel = (r: string) => ({ attended: 'Attended', no_show: 'No-show', semester_start: 'Semester start' } as Record<string, string>)[r] ?? r;
