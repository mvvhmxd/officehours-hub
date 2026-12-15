import type { BookingRow, BookingStatus, SlotSummary, WaitlistRow } from '../../api/types';

export interface RowError { code: string; message: string }
export interface BookingsState {
  load: { status: 'loading' | 'ready' | 'error' | 'notfound' | 'forbidden'; error: string };
  slot: SlotSummary | null;
  bookings: BookingRow[];
  waitlist: WaitlistRow[];
  notes: Record<string, string>;
  /** booking id -> the status being saved; the row's buttons are disabled while present. */
  saving: Record<string, BookingStatus>;
  rowErrors: Record<string, RowError>;
  announce: string;
}
export const initialBookingsState: BookingsState = {
  load: { status: 'loading', error: '' }, slot: null, bookings: [], waitlist: [], notes: {}, saving: {}, rowErrors: {}, announce: '',
};

export type BookingsAction =
  | { type: 'load/requested' }
  | { type: 'load/succeeded'; bookings: BookingRow[]; waitlist: WaitlistRow[] }
  | { type: 'load/failed'; status: number; message: string }
  | { type: 'slot/loaded'; slot: SlotSummary }
  | { type: 'note/changed'; id: string; value: string }
  | { type: 'mark/started'; id: string; status: BookingStatus }
  | { type: 'mark/succeeded'; booking: BookingRow; studentName: string }
  | { type: 'mark/failed'; id: string; error: RowError };

export function bookingsReducer(s: BookingsState, a: BookingsAction): BookingsState {
  switch (a.type) {
    case 'load/requested': return { ...s, load: { status: 'loading', error: '' } };
    case 'load/succeeded': return { ...s, load: { status: 'ready', error: '' }, bookings: a.bookings, waitlist: a.waitlist };
    case 'load/failed':
      return { ...s, load: { status: a.status === 404 ? 'notfound' : a.status === 403 ? 'forbidden' : 'error', error: a.message } };
    case 'slot/loaded': return { ...s, slot: a.slot };
    case 'note/changed': return { ...s, notes: { ...s.notes, [a.id]: a.value } };
    case 'mark/started': {
      const { [a.id]: _e, ...errs } = s.rowErrors;
      return { ...s, saving: { ...s.saving, [a.id]: a.status }, rowErrors: errs, announce: '' };
    }
    case 'mark/succeeded': {
      const { [a.booking.id]: _x, ...saving } = s.saving;
      return {
        ...s, saving,
        bookings: s.bookings.map((b) => (b.id === a.booking.id ? { ...b, status: a.booking.status, note: a.booking.note, markedAt: a.booking.markedAt } : b)),
        announce: `${a.studentName} marked ${a.booking.status === 'attended' ? 'attended' : 'no-show'}.`,
      };
    }
    case 'mark/failed': {
      const { [a.id]: _x, ...saving } = s.saving;
      return { ...s, saving, rowErrors: { ...s.rowErrors, [a.id]: a.error } };
    }
  }
}
