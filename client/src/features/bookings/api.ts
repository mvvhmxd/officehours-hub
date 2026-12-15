import { get, patch } from '../../api/client';
import type { BookingRow, BookingStatus, Priority, SlotSummary, WaitlistRow } from '../../api/types';

/* The list shapes are only loosely specified in the contract ("include student name, priority, reason, isGroup"),
   so rows are normalised here and nowhere else. */
type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const pr = (v: unknown): Priority | null => (v === 'red' || v === 'green' ? v : null);
const nameOf = (r: Raw): string => r.student?.name ?? r.studentName ?? r.name ?? 'Unknown student';

export function toBookingRow(r: Raw): BookingRow {
  const req: Raw = r.request ?? {};
  return {
    id: String(r.id),
    startsAt: r.startsAt, endsAt: r.endsAt,
    status: r.status as BookingStatus,
    note: r.note ?? null, markedAt: r.markedAt ?? null,
    studentName: nameOf(r),
    priority: pr(r.priority ?? req.priority),
    reason: r.reason ?? req.reason ?? '',
    isGroup: Boolean(r.isGroup ?? req.isGroup),
    score: r.score ?? req.score ?? null,
  };
}
export function toWaitlistRow(r: Raw): WaitlistRow {
  return {
    id: String(r.id), studentName: nameOf(r), priority: pr(r.priority), reason: r.reason ?? '', isGroup: Boolean(r.isGroup),
    score: r.score ?? null, position: r.waitlistPosition ?? r.position ?? null,
  };
}

export async function fetchBookings(slotId: string) {
  const r = await get<{ bookings: Raw[]; waitlist: Raw[] }>(`/slots/${encodeURIComponent(slotId)}/bookings`);
  return { bookings: (r.bookings ?? []).map(toBookingRow), waitlist: (r.waitlist ?? []).map(toWaitlistRow) };
}
export const fetchSlotSummary = (slotId: string) => get<SlotSummary>(`/slots/${encodeURIComponent(slotId)}`);
export const markBooking = async (id: string, status: 'attended' | 'no_show', note?: string) =>
  toBookingRow(await patch<Raw>(`/bookings/${encodeURIComponent(id)}/status`, { status, ...(note?.trim() ? { note: note.trim() } : {}) }));
