import type { Booking } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { assertSlotOwner, assertSlotVisible, type Actor } from '../permissions.js';

export type AttendanceStatus = 'attended' | 'no_show';

const DAY = 86_400_000;
export const ATTEND_DELTA = 1;
export const NO_SHOW_DELTA = -3;
export const MAX_POINTS = 10;
export const SUSPEND_AT = 3;

export interface BookingView {
  id: string;
  slotId: string;
  requestId: string;
  studentId: string;
  startsAt: string;
  endsAt: string;
  status: 'booked' | 'attended' | 'no_show';
  note: string | null;
  markedAt: string | null;
  pointsApplied?: number;
  balanceAfter?: number;
}

export function bookingView(b: Booking, extra: { pointsApplied?: number; balanceAfter?: number } = {}): BookingView {
  return {
    id: b.id,
    slotId: b.slotId,
    requestId: b.requestId,
    studentId: b.studentId,
    startsAt: b.startsAt.toISOString(),
    endsAt: b.endsAt.toISOString(),
    status: b.status.toLowerCase() as BookingView['status'],
    note: b.note,
    markedAt: b.markedAt ? b.markedAt.toISOString() : null,
    ...extra,
  };
}

/** Pure points rule: requested delta -> applied delta (cap 10, floor 0) and new balance. */
export function applyPoints(balance: number, requested: number) {
  const applied = requested >= 0 ? Math.min(MAX_POINTS - balance, requested) : Math.max(-balance, requested);
  const clamped = Math.max(applied, -balance);
  return { applied: clamped, balanceAfter: balance + clamped };
}

export async function markAttendance(user: Actor, bookingId: string, status: AttendanceStatus, note?: string | null) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw new AppError(404, 'NOT_FOUND', 'Booking not found.');
  const slot = await assertSlotVisible(user, booking.slotId); // 404 when not visible
  assertSlotOwner(user, slot); // 403 when visible but not owner
  const now = new Date();
  if (booking.status !== 'BOOKED') throw new AppError(409, 'ALREADY_MARKED', 'This booking was already marked.');
  if (now < booking.endsAt) throw new AppError(400, 'TOO_EARLY', 'Attendance can be marked only after the appointment has ended.');

  const requested = status === 'attended' ? ATTEND_DELTA : NO_SHOW_DELTA;

  return prisma.$transaction(async (tx) => {
    const res = await tx.booking.updateMany({
      where: { id: booking.id, status: 'BOOKED' },
      data: {
        status: status === 'attended' ? 'ATTENDED' : 'NO_SHOW',
        note: note ?? null,
        markedById: user.id,
        markedAt: now,
      },
    });
    if (res.count === 0) throw new AppError(409, 'ALREADY_MARKED', 'This booking was already marked.');

    // serialise concurrent point changes for the same student
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${booking.studentId} FOR UPDATE`;
    const student = await tx.user.findUniqueOrThrow({ where: { id: booking.studentId } });
    const { applied, balanceAfter } = applyPoints(student.points, requested);

    await tx.pointsEntry.create({
      data: {
        studentId: student.id,
        bookingId: booking.id,
        requestedDelta: requested,
        appliedDelta: applied,
        reason: status === 'attended' ? 'ATTENDED' : 'NO_SHOW',
        balanceAfter,
      },
    });

    let suspendedUntil = student.suspendedUntil;
    if (balanceAfter <= SUSPEND_AT) {
      const target = new Date(now.getTime() + (balanceAfter === 0 ? 100 * 365 * DAY : 7 * DAY));
      if (!suspendedUntil || suspendedUntil < target) suspendedUntil = target;
    }
    await tx.user.update({ where: { id: student.id }, data: { points: balanceAfter, suspendedUntil } });

    const updated = await tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
    return bookingView(updated, { pointsApplied: applied, balanceAfter });
  });
}
