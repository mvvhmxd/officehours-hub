import type { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { allocate, computePreviousRounds, scoreRequest, slotCapacity } from './allocation.js';
import { CUTOFF_MS } from './requestRules.js';

export interface AllocationResult {
  allocated: number;
  waitlisted: number;
  alreadyAllocated: boolean;
}

/**
 * Allocates one slot in a single transaction holding a row lock on the slot (SELECT ... FOR UPDATE).
 * Idempotent: if allocatedAt is already set nothing is written and the stored counts are returned.
 */
export async function runAllocation(slotId: string, now = new Date()): Promise<AllocationResult> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Slot" WHERE id = ${slotId} FOR UPDATE`;
      const slot = await tx.slot.findUnique({ where: { id: slotId }, include: { group: { select: { representativeId: true } } } });
      if (!slot) throw new AppError(404, 'NOT_FOUND', 'Slot not found.');

      if (slot.allocatedAt) {
        const [allocated, waitlisted] = await Promise.all([
          tx.request.count({ where: { slotId, status: 'ALLOCATED' } }),
          tx.request.count({ where: { slotId, status: 'WAITLISTED' } }),
        ]);
        return { allocated, waitlisted, alreadyAllocated: true };
      }
      if (slot.status !== 'OPEN') throw new AppError(400, 'VALIDATION_ERROR', 'A cancelled slot cannot be allocated.');

      const requests = await tx.request.findMany({ where: { slotId, status: { not: 'WITHDRAWN' } } });
      const scored = [];
      for (const r of requests) {
        const previousRounds = await computePreviousRounds(tx, r.studentId, slot.courseId, slot.startsAt);
        const { score, breakdown } = scoreRequest({
          priority: r.priority,
          isGroup: r.isGroup,
          isRepresentative: slot.group.representativeId === r.studentId,
          previousRounds,
        });
        scored.push({ id: r.id, studentId: r.studentId, createdAt: r.createdAt, score, breakdown });
      }

      const result = allocate(scored, slotCapacity(slot), slot.startsAt, slot.appointmentMinutes);
      const byId = new Map(scored.map((s) => [s.id, s]));

      for (const a of result.allocated) {
        const s = byId.get(a.id)!;
        await tx.request.update({
          where: { id: a.id },
          data: { status: 'ALLOCATED', score: s.score, scoreBreakdown: s.breakdown as unknown as Prisma.InputJsonValue, waitlistPosition: null },
        });
        await tx.booking.create({ data: { requestId: a.id, slotId, studentId: s.studentId, startsAt: a.startsAt, endsAt: a.endsAt } });
      }
      for (const w of result.waitlisted) {
        const s = byId.get(w.id)!;
        await tx.request.update({
          where: { id: w.id },
          data: { status: 'WAITLISTED', score: s.score, scoreBreakdown: s.breakdown as unknown as Prisma.InputJsonValue, waitlistPosition: w.position },
        });
      }
      await tx.slot.update({ where: { id: slotId }, data: { allocatedAt: now } });
      return { allocated: result.allocated.length, waitlisted: result.waitlisted.length, alreadyAllocated: false };
    },
    { timeout: 20_000 },
  );
}

/** Lazy, serverless-safe trigger: allocate when now >= startsAt - 6h and not yet allocated. */
export async function maybeAutoAllocate(slotId: string, now = new Date()): Promise<boolean> {
  const slot = await prisma.slot.findUnique({ where: { id: slotId }, select: { allocatedAt: true, startsAt: true, status: true } });
  if (!slot || slot.allocatedAt || slot.status !== 'OPEN') return false;
  if (now.getTime() < slot.startsAt.getTime() - CUTOFF_MS) return false;
  await runAllocation(slotId, now);
  return true;
}

/** Auto-allocates every due slot matching `where` (used before listing). */
export async function autoAllocateDue(where: Prisma.SlotWhereInput, now = new Date()) {
  const due = await prisma.slot.findMany({
    where: { AND: [where, { allocatedAt: null, status: 'OPEN', startsAt: { lte: new Date(now.getTime() + CUTOFF_MS) } }] },
    select: { id: true },
    take: 25,
  });
  for (const s of due) await runAllocation(s.id, now);
}
