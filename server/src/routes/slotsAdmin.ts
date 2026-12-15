import type { FastifyPluginAsync } from 'fastify';
import type { Slot, SlotMode } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { requireRole } from '../auth/session.js';
import { assertSlotOwner, assertSlotVisible, isAssignedToCourse } from '../permissions.js';

const idParam = z.object({ id: z.string().min(1).max(64) });
const dt = (label: string) =>
  z.string({ required_error: `${label} is required.` }).refine((s) => !Number.isNaN(Date.parse(s)), `${label} must be a valid date-time.`).transform((s) => new Date(s));
const text = (max: number) => z.string().trim().max(max, `Must be ${max} characters or fewer.`);

const createSchema = z
  .object({
    courseId: z.string({ required_error: 'Course is required.' }).min(1, 'Course is required.'),
    groupId: z.string({ required_error: 'Group is required.' }).min(1, 'Group is required.'),
    mode: z.enum(['online', 'in_person'], { errorMap: () => ({ message: 'Mode must be online or in_person.' }) }),
    room: text(80).optional().nullable(),
    meetingLink: text(300).optional().nullable(),
    startsAt: dt('Start time'),
    endsAt: dt('End time'),
    appointmentMinutes: z.number({ required_error: 'Appointment length is required.' }).int('Must be a whole number.').min(5, 'At least 5 minutes.').max(120, 'At most 120 minutes.'),
    whatToBring: text(300).optional().nullable(),
  })
  .strict();
const patchSchema = createSchema.omit({ courseId: true, groupId: true }).partial().strict();

const isHttps = (s: string) => {
  try {
    return new URL(s).protocol === 'https:';
  } catch {
    return false;
  }
};

interface Candidate {
  mode: SlotMode;
  room: string | null;
  meetingLink: string | null;
  startsAt: Date;
  endsAt: Date;
  appointmentMinutes: number;
}

function checkCandidate(c: Candidate, opts: { checkFuture: boolean }) {
  const fields: Record<string, string> = {};
  if (c.mode === 'ONLINE') {
    if (!c.meetingLink) fields.meetingLink = 'An online slot needs a meeting link.';
    else if (!isHttps(c.meetingLink)) fields.meetingLink = 'The meeting link must be a valid https URL.';
  } else if (!c.room) fields.room = 'An in-person slot needs a room.';
  if (c.endsAt <= c.startsAt) fields.endsAt = 'End time must be after the start time.';
  else if (c.endsAt.getTime() - c.startsAt.getTime() < c.appointmentMinutes * 60_000) {
    fields.appointmentMinutes = 'The slot must fit at least one appointment.';
  }
  if (opts.checkFuture && c.startsAt <= new Date()) fields.startsAt = 'Start time must be in the future.';
  if (Object.keys(fields).length) throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', fields);
}

const blank = (v: string | null | undefined) => (v && v.length ? v : null);

type SlotFull = Slot & {
  owner: { name: string; role: string };
  course: { code: string; name: string };
  group: { name: string };
};

async function detail(slot: SlotFull) {
  const capacity = Math.floor((slot.endsAt.getTime() - slot.startsAt.getTime()) / (slot.appointmentMinutes * 60_000));
  const taken = await prisma.request.count({ where: { slotId: slot.id, status: { in: ['PENDING', 'ALLOCATED'] } } });
  return {
    id: slot.id,
    owner: { name: slot.owner.name, role: slot.owner.role.toLowerCase() },
    course: slot.course,
    group: { name: slot.group.name },
    startsAt: slot.startsAt.toISOString(),
    endsAt: slot.endsAt.toISOString(),
    mode: slot.mode.toLowerCase(),
    room: slot.room,
    whatToBring: slot.whatToBring,
    capacity,
    remaining: Math.max(0, capacity - taken),
    requestDeadline: new Date(slot.startsAt.getTime() - 6 * 3600_000).toISOString(),
    allocated: slot.allocatedAt !== null,
    status: slot.status.toLowerCase(),
    appointmentMinutes: slot.appointmentMinutes,
    meetingLink: slot.meetingLink, // callers of this module are always the owner
  };
}

const include = { owner: { select: { name: true, role: true } }, course: { select: { code: true, name: true } }, group: { select: { name: true } } } as const;
const staff = requireRole('TA', 'PROFESSOR');

export const slotsAdminRoutes: FastifyPluginAsync = async (app) => {
  app.post('/slots', { preHandler: staff }, async (req, reply) => {
    const user = req.auth!.user;
    const b = createSchema.parse(req.body);
    const course = await prisma.course.findUnique({ where: { id: b.courseId } });
    if (!course || !(await isAssignedToCourse(user, course.id))) {
      throw new AppError(403, 'FORBIDDEN', 'You are not assigned to this course.');
    }
    const group = await prisma.courseGroup.findUnique({ where: { id: b.groupId } });
    if (!group || group.courseId !== course.id) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', { groupId: 'This group does not belong to the course.' });
    }
    const cand: Candidate = {
      mode: b.mode === 'online' ? 'ONLINE' : 'IN_PERSON',
      room: blank(b.room),
      meetingLink: blank(b.meetingLink),
      startsAt: b.startsAt,
      endsAt: b.endsAt,
      appointmentMinutes: b.appointmentMinutes,
    };
    checkCandidate(cand, { checkFuture: true });
    const slot = await prisma.slot.create({
      data: {
        ownerId: user.id,
        courseId: course.id,
        groupId: group.id,
        ...cand,
        room: cand.mode === 'IN_PERSON' ? cand.room : null,
        meetingLink: cand.mode === 'ONLINE' ? cand.meetingLink : null,
        whatToBring: blank(b.whatToBring),
      },
      include,
    });
    return reply.status(201).send(await detail(slot));
  });

  app.patch('/slots/:id', { preHandler: staff }, async (req) => {
    const user = req.auth!.user;
    const { id } = idParam.parse(req.params);
    const b = patchSchema.parse(req.body);
    const slot = await assertSlotVisible(user, id);
    assertSlotOwner(user, slot);
    const timeChange = b.startsAt !== undefined || b.endsAt !== undefined || b.appointmentMinutes !== undefined;
    if (timeChange && slot.allocatedAt) {
      throw new AppError(409, 'SLOT_LOCKED', 'Times cannot be changed after allocation.');
    }
    if (slot.status === 'CANCELLED') throw new AppError(409, 'SLOT_LOCKED', 'A cancelled slot cannot be edited.');
    const cand: Candidate = {
      mode: b.mode ? (b.mode === 'online' ? 'ONLINE' : 'IN_PERSON') : slot.mode,
      room: b.room !== undefined ? blank(b.room) : slot.room,
      meetingLink: b.meetingLink !== undefined ? blank(b.meetingLink) : slot.meetingLink,
      startsAt: b.startsAt ?? slot.startsAt,
      endsAt: b.endsAt ?? slot.endsAt,
      appointmentMinutes: b.appointmentMinutes ?? slot.appointmentMinutes,
    };
    checkCandidate(cand, { checkFuture: b.startsAt !== undefined });
    const updated = await prisma.slot.update({
      where: { id: slot.id },
      data: {
        ...cand,
        room: cand.mode === 'IN_PERSON' ? cand.room : null,
        meetingLink: cand.mode === 'ONLINE' ? cand.meetingLink : null,
        ...(b.whatToBring !== undefined ? { whatToBring: blank(b.whatToBring) } : {}),
      },
      include,
    });
    return detail(updated);
  });

  app.post('/slots/:id/cancel', { preHandler: staff }, async (req) => {
    const user = req.auth!.user;
    const { id } = idParam.parse(req.params);
    const slot = await assertSlotVisible(user, id);
    assertSlotOwner(user, slot);
    const updated = await prisma.slot.update({ where: { id: slot.id }, data: { status: 'CANCELLED' }, include });
    return detail(updated);
  });

  app.delete('/slots/:id', { preHandler: staff }, async (req, reply) => {
    const user = req.auth!.user;
    const { id } = idParam.parse(req.params);
    const slot = await assertSlotVisible(user, id);
    assertSlotOwner(user, slot);
    if ((await prisma.request.count({ where: { slotId: slot.id } })) > 0) {
      throw new AppError(409, 'SLOT_NOT_EMPTY', 'This slot has requests and cannot be deleted. Cancel it instead.');
    }
    await prisma.slot.delete({ where: { id: slot.id } });
    return reply.status(204).send();
  });
};
