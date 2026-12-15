import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireRole } from '../auth/session.js';
import { assertSlotOwner, assertSlotVisible } from '../permissions.js';
import { markAttendance } from '../domain/attendance.js';

const statusSchema = z
  .object({
    status: z.enum(['attended', 'no_show'], { errorMap: () => ({ message: 'Status must be attended or no_show.' }) }),
    note: z.string().max(500, 'Note must be 500 characters or fewer.').optional(),
  })
  .strict();

const idParam = z.object({ id: z.string().min(1).max(64) });

export const bookingRoutes: FastifyPluginAsync = async (app) => {
  app.get('/slots/:id/bookings', { preHandler: requireRole('TA', 'PROFESSOR') }, async (req) => {
    const user = req.auth!.user;
    const { id } = idParam.parse(req.params);
    const slot = await assertSlotVisible(user, id);
    assertSlotOwner(user, slot);

    const [bookings, waitlisted] = await Promise.all([
      prisma.booking.findMany({
        where: { slotId: slot.id },
        include: { student: { select: { id: true, name: true } }, request: true },
      }),
      prisma.request.findMany({
        where: { slotId: slot.id, status: 'WAITLISTED' },
        include: { student: { select: { id: true, name: true } } },
        orderBy: [{ waitlistPosition: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);
    bookings.sort((a, b) => b.request.score - a.request.score || a.request.createdAt.getTime() - b.request.createdAt.getTime());

    return {
      bookings: bookings.map((b) => ({
        id: b.id,
        requestId: b.requestId,
        student: b.student,
        priority: b.request.priority.toLowerCase(),
        reason: b.request.reason,
        isGroup: b.request.isGroup,
        groupQuestions: b.request.groupQuestions,
        score: b.request.score,
        status: b.status.toLowerCase(),
        note: b.note,
        startsAt: b.startsAt.toISOString(),
        endsAt: b.endsAt.toISOString(),
        markedAt: b.markedAt ? b.markedAt.toISOString() : null,
      })),
      waitlist: waitlisted.map((r) => ({
        requestId: r.id,
        student: r.student,
        priority: r.priority.toLowerCase(),
        reason: r.reason,
        isGroup: r.isGroup,
        groupQuestions: r.groupQuestions,
        score: r.score,
        position: r.waitlistPosition,
      })),
    };
  });

  app.patch('/bookings/:id/status', { preHandler: requireRole('TA', 'PROFESSOR') }, async (req) => {
    const { id } = idParam.parse(req.params);
    const body = statusSchema.parse(req.body);
    return markAttendance(req.auth!.user, id, body.status, body.note);
  });
};
