import type { Prisma, Role } from '@prisma/client';
import { prisma } from './db.js';
import { AppError } from './errors.js';

export interface Actor {
  id: string;
  role: Role;
}

/** Prisma where-clause for the slots `user` may see (contract: Scope). */
export function visibleSlotWhere(user: Actor): Prisma.SlotWhereInput {
  if (user.role === 'STUDENT') {
    return { status: 'OPEN', group: { enrollments: { some: { userId: user.id } } } };
  }
  // staff (TA or professor): own slots + all slots of courses they are assigned to (read-only when not owner)
  return {
    OR: [{ ownerId: user.id }, { course: { assignments: { some: { userId: user.id } } } }],
  };
}

/** Returns the slot if visible, otherwise throws 404 (never leaks existence). */
export async function assertSlotVisible(user: Actor, slotId: string) {
  const slot = await prisma.slot.findFirst({ where: { id: slotId, AND: [visibleSlotWhere(user)] } });
  if (!slot) throw new AppError(404, 'NOT_FOUND', 'Slot not found.');
  return slot;
}

/** Staff may act only on slots they own (visible-but-not-owned → 403). */
export function assertSlotOwner(user: Actor, slot: { ownerId: string }) {
  if (user.role === 'STUDENT' || slot.ownerId !== user.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only manage your own slots.');
  }
}

export async function isAssignedToCourse(user: Actor, courseId: string) {
  const a = await prisma.staffAssignment.findUnique({ where: { userId_courseId: { userId: user.id, courseId } } });
  return !!a;
}
