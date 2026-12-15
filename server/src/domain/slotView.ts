import type { Prisma } from '@prisma/client';
import { CUTOFF_MS } from './requestRules.js';
import { slotCapacity } from './allocation.js';

export const slotInclude = {
  owner: { select: { id: true, name: true, role: true } },
  course: { select: { code: true, name: true } },
  group: { select: { id: true, name: true } },
  _count: { select: { bookings: true, requests: { where: { status: { not: 'WITHDRAWN' } } } } },
} satisfies Prisma.SlotInclude;

export type SlotRow = Prisma.SlotGetPayload<{ include: typeof slotInclude }>;

/** SlotSummary from the contract. Never includes meetingLink. remaining = capacity - bookings made; requested = active (non-withdrawn) requests. */
export function toSlotSummary(s: SlotRow) {
  const capacity = slotCapacity(s);
  return {
    id: s.id,
    owner: { id: s.owner.id, name: s.owner.name, role: s.owner.role.toLowerCase() },
    course: { code: s.course.code, name: s.course.name },
    group: { id: s.group.id, name: s.group.name },
    startsAt: s.startsAt.toISOString(),
    endsAt: s.endsAt.toISOString(),
    mode: s.mode.toLowerCase(),
    room: s.room,
    whatToBring: s.whatToBring,
    capacity,
    remaining: Math.max(0, capacity - s._count.bookings),
    requested: s._count.requests,
    requestDeadline: new Date(s.startsAt.getTime() - CUTOFF_MS).toISOString(),
    allocated: s.allocatedAt !== null,
  };
}
