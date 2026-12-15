import type { FastifyPluginAsync } from 'fastify';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { requireUser } from '../auth/session.js';
import { visibleSlotWhere } from '../permissions.js';
import { autoAllocateDue, maybeAutoAllocate } from '../domain/runAllocation.js';
import { slotInclude, toSlotSummary } from '../domain/slotView.js';

const dayString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s), 'Invalid date');

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  course: z.string().trim().max(32).optional(),
  mode: z.enum(['online', 'in_person']).optional(),
  day: dayString.optional(),
  available: z.enum(['true', 'false']).optional(),
});

/** GET /api/slots, GET /api/slots/:id */
export const slotRoutes: FastifyPluginAsync = async (app) => {
  app.get('/slots', { preHandler: requireUser }, async (req) => {
    const user = req.auth!.user;
    const query = listQuery.parse(req.query);
    const now = new Date();
    const scope = visibleSlotWhere(user);

    await autoAllocateDue(scope, now);

    const and: Prisma.SlotWhereInput[] = [scope];
    if (user.role === 'STUDENT') and.push({ startsAt: { gt: now } });
    if (query.q) {
      and.push({
        OR: [
          { owner: { name: { contains: query.q, mode: 'insensitive' } } },
          { course: { code: { contains: query.q, mode: 'insensitive' } } },
          { course: { name: { contains: query.q, mode: 'insensitive' } } },
        ],
      });
    }
    if (query.course) and.push({ course: { code: { equals: query.course, mode: 'insensitive' } } });
    if (query.mode) and.push({ mode: query.mode === 'online' ? 'ONLINE' : 'IN_PERSON' });
    if (query.day) {
      const start = new Date(`${query.day}T00:00:00Z`); // days are UTC calendar days
      and.push({ startsAt: { gte: start, lt: new Date(start.getTime() + 86_400_000) } });
    }
    if (query.available === 'true') {
      and.push({ status: 'OPEN', allocatedAt: null, startsAt: { gt: new Date(now.getTime() + 6 * 3600_000) } });
    }

    const slots = await prisma.slot.findMany({ where: { AND: and }, include: slotInclude, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], take: 200 });
    return { items: slots.map(toSlotSummary) };
  });

  app.get<{ Params: { id: string } }>('/slots/:id', { preHandler: requireUser }, async (req) => {
    const user = req.auth!.user;
    const found = await prisma.slot.findFirst({ where: { id: req.params.id, AND: [visibleSlotWhere(user)] }, select: { id: true } });
    if (!found) throw new AppError(404, 'NOT_FOUND', 'Slot not found.');
    await maybeAutoAllocate(found.id);

    const slot = await prisma.slot.findUniqueOrThrow({ where: { id: found.id }, include: slotInclude });
    const summary = toSlotSummary(slot);

    let showLink = slot.ownerId === user.id;
    if (!showLink && user.role === 'STUDENT' && slot.mode === 'ONLINE') {
      const booked = await prisma.booking.findFirst({ where: { slotId: slot.id, studentId: user.id, status: 'BOOKED' }, select: { id: true } });
      showLink = !!booked;
    }
    return showLink && slot.mode === 'ONLINE' ? { ...summary, meetingLink: slot.meetingLink } : summary;
  });
};
