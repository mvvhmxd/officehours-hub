import type { BookingRow } from '../../api/types';
import { timeOf } from '../../lib/format';
import type { BookingsState } from './state';

export const isSaving = (s: BookingsState, id: string) => id in s.saving;
export const canMark = (b: BookingRow) => b.status === 'booked';
export const markedCount = (rows: BookingRow[]) => rows.filter((b) => b.status !== 'booked').length;
export const progressText = (rows: BookingRow[]) => (rows.length ? `${markedCount(rows)} of ${rows.length} marked` : 'No bookings');
export const hasStarted = (b: BookingRow, now: number) => new Date(b.endsAt).getTime() <= now;
export const earlyHint = (b: BookingRow, now: number) => (b.status === 'booked' && !hasStarted(b, now) ? `Can be marked after ${timeOf(b.endsAt)}` : '');
export const markedText = (b: BookingRow) => (b.markedAt ? `Marked ${timeOf(b.markedAt)}` : 'Marked');

const FRIENDLY: Record<string, string> = {
  TOO_EARLY: 'This appointment has not finished yet. You can mark attendance once it ends.',
  ALREADY_MARKED: 'This booking was already marked. The list below shows the saved status.',
  FORBIDDEN: 'Only the owner of this slot can mark attendance.',
  NOT_FOUND: 'This booking no longer exists.',
};
export const friendlyBookingError = (code: string, fallback: string) => FRIENDLY[code] ?? fallback;
