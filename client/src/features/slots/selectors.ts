import type { Mode, SlotSummary } from '../../api/types';
import { dateTimeOf } from '../../lib/format';

/** Pure derived values shared by Find, Detail, My requests and Staff screens. */
export const takenSpots = (s: SlotSummary) => Math.max(0, s.capacity - s.remaining);
export const isFull = (s: SlotSummary) => s.remaining <= 0;
export const remainingText = (s: SlotSummary) =>
  isFull(s) ? 'Full: you can still join the waitlist' : `${s.remaining} of ${s.capacity} ${s.capacity === 1 ? 'spot' : 'spots'} left`;
export const deadlinePassed = (s: SlotSummary, now: number) => s.allocated || new Date(s.requestDeadline).getTime() <= now;
export const deadlineText = (s: SlotSummary, now: number) =>
  deadlinePassed(s, now) ? `Requests closed ${dateTimeOf(s.requestDeadline)}` : `Requests close ${dateTimeOf(s.requestDeadline)}`;
export const modeLabel = (m: Mode) => (m === 'online' ? 'Online' : 'In person');
export const placeText = (s: SlotSummary) => (s.mode === 'online' ? 'Online (link after booking)' : s.room ? `Room ${s.room}` : 'In person');
export const staffLine = (s: SlotSummary) => `${s.owner.name} (${s.owner.role === 'professor' ? 'Professor' : 'TA'})`;
export const slotStatusOf = (s: SlotSummary): 'open' | 'cancelled' | 'allocated' =>
  s.status === 'cancelled' ? 'cancelled' : s.allocated ? 'allocated' : 'open';
