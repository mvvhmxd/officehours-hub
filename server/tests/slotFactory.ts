import { prisma } from '../src/db.js';
import { email } from './helpers.js';

/** Monday 00:00 UTC of the ISO week `weeksAhead` weeks from now. */
export function mondayOf(weeksAhead: number) {
  const n = new Date();
  const day = (n.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() - day + 7 * weeksAhead));
}
/** A UTC time `dayOffset` days after the Monday of week `weeksAhead`. */
export const atWeek = (weeksAhead: number, dayOffset: number, hour = 10) =>
  new Date(mondayOf(weeksAhead).getTime() + dayOffset * 86_400_000 + hour * 3_600_000);

export const userId = async (key: string) => (await prisma.user.findUniqueOrThrow({ where: { email: email(key) } })).id;

/** Creates an extra slot directly through prisma (tests must not edit seed.ts). */
export async function makeSlot(o: {
  owner: string;
  course: string;
  group: string;
  startsAt: Date;
  minutes?: number; // total length
  appointmentMinutes?: number;
  mode?: 'ONLINE' | 'IN_PERSON';
  meetingLink?: string;
  allocatedAt?: Date | null;
}) {
  const course = await prisma.course.findUniqueOrThrow({ where: { code: o.course } });
  const group = await prisma.courseGroup.findFirstOrThrow({ where: { name: o.group } });
  const mode = o.mode ?? 'IN_PERSON';
  return prisma.slot.create({
    data: {
      ownerId: await userId(o.owner),
      courseId: course.id,
      groupId: group.id,
      mode,
      room: mode === 'IN_PERSON' ? 'T1.01' : null,
      meetingLink: mode === 'ONLINE' ? (o.meetingLink ?? 'https://meet.demo.msa.test/test-room') : null,
      startsAt: o.startsAt,
      endsAt: new Date(o.startsAt.getTime() + (o.minutes ?? 60) * 60_000),
      appointmentMinutes: o.appointmentMinutes ?? 15,
      allocatedAt: o.allocatedAt ?? null,
    },
  });
}
