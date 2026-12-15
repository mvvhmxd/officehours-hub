import type { FastifyPluginAsync } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { requireRole } from '../auth/session.js';
import { assertSlotVisible } from '../permissions.js';
import { computePreviousRounds, scoreRequest } from '../domain/allocation.js';
import { assertRequestAllowed, validateGroupQuestions, validateReason } from '../domain/requestRules.js';
import { maybeAutoAllocate } from '../domain/runAllocation.js';
import { slotInclude, toSlotSummary } from '../domain/slotView.js';

const createBody = z
  .object({
    slotId: z.string().min(1).max(64),
    priority: z.enum(['red', 'green']),
    reason: z.string().max(2000),
    onBehalfOfGroup: z.boolean().optional(),
    groupQuestions: z.string().max(3000).optional(),
  })
  .strict(); // SEC-13: score, status, studentId ... are rejected with 400

const requestInclude = { slot: { include: slotInclude }, booking: true } satisfies Prisma.RequestInclude;
type RequestRow = Prisma.RequestGetPayload<{ include: typeof requestInclude }>;

function toRequestView(r: RequestRow) {
  const booking = r.booking
    ? {
        startsAt: r.booking.startsAt.toISOString(),
        endsAt: r.booking.endsAt.toISOString(),
        status: r.booking.status.toLowerCase(),
        ...(r.slot.mode === 'ONLINE' && r.booking.status === 'BOOKED' && r.slot.meetingLink ? { meetingLink: r.slot.meetingLink } : {}),
      }
    : null;
  return {
    id: r.id,
    slot: toSlotSummary(r.slot),
    priority: r.priority.toLowerCase(),
    reason: r.reason,
    isGroup: r.isGroup,
    groupQuestions: r.groupQuestions,
    status: r.status.toLowerCase(),
    score: r.score,
    scoreBreakdown: r.scoreBreakdown,
    waitlistPosition: r.waitlistPosition,
    booking,
    createdAt: r.createdAt.toISOString(),
  };
}

/** POST /api/requests, GET /api/requests/mine, DELETE /api/requests/:id (students only). */
export const requestRoutes: FastifyPluginAsync = async (app) => {
  app.post('/requests', { preHandler: requireRole('STUDENT') }, async (req, reply) => {
    const body = createBody.parse(req.body);
    const user = req.auth!.user;
    const isGroup = body.onBehalfOfGroup === true;

    const reason = validateReason(body.reason);
    if (!reason.ok) throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', { reason: reason.message });
    const gq = validateGroupQuestions(body.groupQuestions, isGroup);
    if (!gq.ok) throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', { groupQuestions: gq.message });

    await assertSlotVisible(user, body.slotId); // 404 for out-of-scope slots
    const priority: 'RED' | 'GREEN' = body.priority === 'red' ? 'RED' : 'GREEN';

    try {
      const created = await prisma.$transaction(
        async (tx) => {
          // Shared lock on the slot: an allocation (FOR UPDATE) cannot run in between our window check and insert.
          await tx.$queryRaw`SELECT id FROM "Slot" WHERE id = ${body.slotId} FOR SHARE`;
          // Serialise this student's concurrent requests so the weekly limits cannot be raced.
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
          const slot = await tx.slot.findUniqueOrThrow({ where: { id: body.slotId }, include: { group: { select: { representativeId: true } } } });

          await assertRequestAllowed(tx, { userId: user.id, suspendedUntil: user.suspendedUntil, slot, priority, isGroup });

          const isRepresentative = slot.group.representativeId === user.id;
          const previousRounds = await computePreviousRounds(tx, user.id, slot.courseId, slot.startsAt);
          const { score, breakdown } = scoreRequest({ priority, isGroup, isRepresentative, previousRounds });
          const data = {
            priority,
            reason: reason.value,
            isGroup,
            groupQuestions: gq.value,
            status: 'PENDING' as const,
            score,
            scoreBreakdown: breakdown as unknown as Prisma.InputJsonValue,
            waitlistPosition: null,
          };
          const old = await tx.request.findUnique({ where: { slotId_studentId: { slotId: slot.id, studentId: user.id } } });
          // A withdrawn request is revived (the unique key is slot+student).
          const row = old
            ? await tx.request.update({ where: { id: old.id }, data: { ...data, createdAt: new Date() }, include: requestInclude })
            : await tx.request.create({ data: { ...data, slotId: slot.id, studentId: user.id }, include: requestInclude });
          return row;
        },
        { timeout: 15_000 },
      );
      return reply.status(201).send(toRequestView(created));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new AppError(409, 'ALREADY_REQUESTED', 'You already sent a request for this slot.');
      }
      throw e;
    }
  });

  app.get('/requests/mine', { preHandler: requireRole('STUDENT') }, async (req) => {
    const user = req.auth!.user;
    const open = await prisma.request.findMany({ where: { studentId: user.id, status: 'PENDING' }, select: { slotId: true } });
    for (const slotId of new Set(open.map((r) => r.slotId))) await maybeAutoAllocate(slotId);
    const rows = await prisma.request.findMany({
      where: { studentId: user.id },
      include: requestInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return { items: rows.map(toRequestView) };
  });

  app.delete<{ Params: { id: string } }>('/requests/:id', { preHandler: requireRole('STUDENT') }, async (req, reply) => {
    const user = req.auth!.user;
    const mine = await prisma.request.findFirst({ where: { id: req.params.id, studentId: user.id }, select: { id: true, slotId: true } });
    if (!mine) throw new AppError(404, 'NOT_FOUND', 'Request not found.');
    await maybeAutoAllocate(mine.slotId); // a request past the cutoff is no longer pending
    const res = await prisma.request.updateMany({ where: { id: mine.id, studentId: user.id, status: 'PENDING' }, data: { status: 'WITHDRAWN' } });
    if (res.count === 0) throw new AppError(409, 'REQUEST_NOT_PENDING', 'Only pending requests can be withdrawn.');
    return reply.status(204).send();
  });
};
