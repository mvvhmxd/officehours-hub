import '../src/config.js'; // loads the repo-root .env / .env.local
import { pathToFileURL } from 'node:url';
import { PrismaClient, type Prisma, type Priority, type Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { computePreviousRounds, scoreRequest } from '../src/domain/allocation.js';

export const DEMO_PASSWORD = 'Demo!2026'; // demo value only
const DOMAIN = '@demo.msa.test';
const MIN = 60_000;

function futureAt(days: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** Wipes every table and inserts the synthetic demo data (times relative to now). */
export async function seed(prisma: PrismaClient) {
  await prisma.teamApplication.deleteMany();
  await prisma.teamMember.deleteMany();
  await prisma.teamCall.deleteMany();
  await prisma.achievement.deleteMany();
  await prisma.trustedDevice.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.pendingSignup.deleteMany();
  await prisma.projectProfile.deleteMany();
  await prisma.pointsEntry.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.request.deleteMany();
  await prisma.slot.deleteMany();
  await prisma.session.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.staffAssignment.deleteMany();
  await prisma.courseGroup.deleteMany();
  await prisma.course.deleteMany();
  await prisma.department.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  const now = new Date();

  const cse = await prisma.department.create({ data: { code: 'CSE', name: 'Computer Science & Engineering' } });
  const lang = await prisma.department.create({ data: { code: 'LANG', name: 'Languages' } });
  const c362 = await prisma.course.create({ data: { code: 'CSE362c', name: 'Web Design Concepts', departmentId: cse.id } });
  const c341 = await prisma.course.create({ data: { code: 'CSE341', name: 'Databases', departmentId: cse.id } });
  const l101 = await prisma.course.create({ data: { code: 'LANG101', name: 'Academic English', departmentId: lang.id } });

  // `universityId` is the ID on the card — the column the sign-up flow writes and the team
  // export prints. Synthetic, like every other value here.
  const mkUser = (key: string, name: string, role: Role, universityId: string, points = 10, suspendedUntil: Date | null = null) =>
    prisma.user.create({ data: { email: key + DOMAIN, universityId, name, role, passwordHash, points, suspendedUntil } });

  const hana = await mkUser('ta.hana', 'Hana Mostafa', 'TA', '900101');
  const karim = await mkUser('ta.karim', 'Karim Adel', 'TA', '900102');
  const nadia = await mkUser('prof.nadia', 'Prof. Nadia Fouad', 'PROFESSOR', '900103');
  const lina = await mkUser('ta.lina', 'Lina Samir', 'TA', '900104');
  const ali = await mkUser('s.ali', 'Ali Hassan', 'STUDENT', '231001');
  const mona = await mkUser('s.mona', 'Mona Ezzat', 'STUDENT', '231002');
  const omar = await mkUser('s.omar', 'Omar Khaled', 'STUDENT', '231003');
  const sara = await mkUser('s.sara', 'Sara Nabil', 'STUDENT', '231004');
  const youssef = await mkUser('s.youssef', 'Youssef Tarek', 'STUDENT', '231005', 3, new Date(now.getTime() + 7 * 86_400_000));
  const layla = await mkUser('s.layla', 'Layla Mansour', 'STUDENT', '231006');

  const gA = await prisma.courseGroup.create({ data: { name: 'CSE362c-A', courseId: c362.id, representativeId: ali.id } });
  await prisma.courseGroup.create({ data: { name: 'CSE362c-B', courseId: c362.id } });
  await prisma.courseGroup.create({ data: { name: 'CSE341-A', courseId: c341.id } });
  const gL = await prisma.courseGroup.create({ data: { name: 'LANG101-A', courseId: l101.id } });

  await prisma.enrollment.createMany({
    data: [ali, mona, omar, sara, youssef].map((u) => ({ userId: u.id, groupId: gA.id })).concat([{ userId: layla.id, groupId: gL.id }]),
  });
  const profile = (u: { id: string }, skills: string[], lookingForTeam = true) => ({ userId: u.id, courseId: c362.id, skills, lookingForTeam });
  await prisma.projectProfile.createMany({
    data: [
      profile(ali, ['backend', 'database']),
      profile(mona, ['frontend', 'ui_design']),
      profile(sara, ['testing', 'documentation']),
      profile(omar, ['frontend', 'backend'], false),
    ],
  });
  await prisma.staffAssignment.createMany({
    data: [
      { userId: hana.id, courseId: c362.id },
      { userId: karim.id, courseId: c362.id },
      { userId: nadia.id, courseId: c362.id },
      { userId: nadia.id, courseId: c341.id },
      { userId: lina.id, courseId: l101.id },
    ],
  });

  // ---- Profiles, portfolio claims and team calls ----
  await prisma.profile.createMany({
    data: [
      { userId: ali.id, displayName: 'Ali', faculty: 'Engineering', department: 'Computer Science', motivation: 'I want to ship something people actually use.', background: 'RULED', cgpa: 3.4, level: 3, age: 21 },
      { userId: mona.id, displayName: 'Mona', faculty: 'Engineering', department: 'Computer Science', motivation: 'Design that reads clearly on any screen.', background: 'GRAPH', cgpa: 3.8, level: 4, age: 22 },
      { userId: omar.id, faculty: 'Engineering', department: 'Computer Science', cgpa: 2.6, level: 2, background: 'DOTTED' },
      { userId: sara.id, faculty: 'Engineering', department: 'Computer Science', level: 3, background: 'MARGIN' },
      { userId: hana.id, displayName: 'Hana', faculty: 'Engineering', department: 'Computer Science', motivation: 'Office hours should answer the real question.', background: 'LEDGER', officeHoursPerWeek: 6 },
      { userId: nadia.id, faculty: 'Engineering', department: 'Computer Science', background: 'PLAIN', officeHoursPerWeek: 4 },
    ],
  });
  await prisma.achievement.createMany({
    data: [
      { studentId: ali.id, kind: 'HACKATHON', title: 'Cairo Build Weekend — 2nd place', detail: 'Team of four, 36 hours, routing and API.', year: '2025', evidenceUrl: 'https://example.test/build-weekend', state: 'VERIFIED', verifiedById: hana.id, verifiedAt: new Date(now.getTime() - 20 * 86_400_000), pinned: true },
      { studentId: ali.id, kind: 'PROJECT', title: 'Library seat finder', detail: 'Small app used by one faculty.', year: '2025', state: 'CLAIMED', pinned: true },
      { studentId: ali.id, kind: 'COURSE', title: 'Databases — A', year: '2024', state: 'REJECTED', verifiedById: nadia.id, verifiedAt: new Date(now.getTime() - 10 * 86_400_000) },
      { studentId: mona.id, kind: 'RESEARCH', title: 'Typography and reading speed', detail: 'Undergraduate poster.', year: '2026', state: 'CLAIMED', pinned: true },
      { studentId: sara.id, kind: 'PROJECT', title: 'Accessibility audit of the student portal', year: '2026', state: 'CLAIMED' },
    ],
  });
  const graduationProject = await prisma.teamCall.create({
    data: {
      kind: 'COURSE_PROJECT', title: 'Web Design Concepts — graduation project teams',
      description: 'Four to five students, one brief each, shown in the final week.',
      teamSpec: 'One person on data, one on interface, one on testing. Split the writing.',
      minSize: 3, maxSize: 4, minCgpa: 3, minYearLevel: 3, courseId: c362.id, ownerId: nadia.id,
      needsStaffApproval: false, deadline: futureAt(14, 17),
      members: { create: { userId: nadia.id, role: 'supervisor' } },
    },
  });
  await prisma.teamApplication.create({
    data: { teamId: graduationProject.id, applicantId: ali.id, pitch: 'I have the backend covered and a hackathon build to show.', state: 'PENDING' },
  });
  await prisma.teamCall.create({
    data: {
      kind: 'STUDENT_SEARCH', title: 'Looking for two teammates for a hackathon',
      description: 'A weekend hackathon in March. I can do the interface.',
      teamSpec: 'Anyone comfortable with an API and a database.',
      minSize: 2, maxSize: 3, courseId: c362.id, ownerId: mona.id,
      // A student's call waits for a TA or professor to list it.
      needsStaffApproval: true, deadline: futureAt(21, 17),
      members: { create: { userId: mona.id, role: 'owner' } },
    },
  });

  // ---- Future open slots ----
  const base = { courseId: c362.id, groupId: gA.id, appointmentMinutes: 15 };
  const d = (days: number, h: number) => ({ startsAt: futureAt(days, h), endsAt: futureAt(days, h + 1) });
  await prisma.slot.create({
    data: { ...base, ownerId: hana.id, mode: 'ONLINE', meetingLink: 'https://meet.demo.msa.test/hana-office-hours', ...d(1, 11), whatToBring: 'Your wireframe draft.' },
  });
  await prisma.slot.create({
    data: { ...base, ownerId: hana.id, mode: 'IN_PERSON', room: 'C3.204', ...d(3, 13), whatToBring: 'Laptop with your project open.' },
  });
  await prisma.slot.create({
    data: { ...base, ownerId: nadia.id, mode: 'IN_PERSON', room: 'Office B1.12', ...d(4, 10), whatToBring: 'Printed feedback form.' },
  });
  await prisma.slot.create({
    data: { ...base, ownerId: nadia.id, mode: 'ONLINE', meetingLink: 'https://meet.demo.msa.test/nadia-office-hours', ...d(5, 14) },
  });
  await prisma.slot.create({
    data: { courseId: l101.id, groupId: gL.id, ownerId: lina.id, mode: 'IN_PERSON', room: 'L2.05', appointmentMinutes: 15, ...d(2, 12), whatToBring: 'Essay outline.' },
  });

  // ---- Past slot (J3 demo): bookings for mona and omar, appointments already ended ----
  const pastStart = futureAt(-3, 10);
  const j3 = await prisma.slot.create({
    data: { ...base, ownerId: hana.id, mode: 'IN_PERSON', room: 'C3.204', startsAt: pastStart, endsAt: new Date(pastStart.getTime() + 30 * MIN), allocatedAt: new Date(pastStart.getTime() - 6 * 3600_000) },
  });
  const pastReq = async (slotId: string, studentId: string, status: 'ALLOCATED' | 'WAITLISTED', score: number, extra: Record<string, unknown> = {}) =>
    prisma.request.create({
      data: {
        slotId, studentId, priority: 'RED', reason: 'I need feedback on my project layout.', status, score,
        scoreBreakdown: [{ rule: 'Red priority', points: 50 }], createdAt: new Date(pastStart.getTime() - 2 * 86_400_000), ...extra,
      },
    });
  const j3Mona = await pastReq(j3.id, mona.id, 'ALLOCATED', 50);
  const j3Omar = await pastReq(j3.id, omar.id, 'ALLOCATED', 50);
  await prisma.booking.create({ data: { requestId: j3Mona.id, slotId: j3.id, studentId: mona.id, startsAt: pastStart, endsAt: new Date(pastStart.getTime() + 15 * MIN) } });
  await prisma.booking.create({ data: { requestId: j3Omar.id, slotId: j3.id, studentId: omar.id, startsAt: new Date(pastStart.getTime() + 15 * MIN), endsAt: new Date(pastStart.getTime() + 30 * MIN) } });

  // ---- Prior round (yesterday, capacity 1, allocated): youssef served, mona waitlisted ----
  const pStart = futureAt(-1, 10);
  const prior = await prisma.slot.create({
    data: { ...base, ownerId: hana.id, mode: 'IN_PERSON', room: 'C3.204', startsAt: pStart, endsAt: new Date(pStart.getTime() + 15 * MIN), allocatedAt: new Date(pStart.getTime() - 6 * 3600_000) },
  });
  const pYoussef = await pastReq(prior.id, youssef.id, 'ALLOCATED', 50, { createdAt: new Date(pStart.getTime() - 3 * 86_400_000) });
  await pastReq(prior.id, mona.id, 'WAITLISTED', 50, { waitlistPosition: 1, createdAt: new Date(pStart.getTime() - 2 * 86_400_000) });
  const pBooking = await prisma.booking.create({
    data: { requestId: pYoussef.id, slotId: prior.id, studentId: youssef.id, startsAt: pStart, endsAt: new Date(pStart.getTime() + 15 * MIN), status: 'ATTENDED', markedById: hana.id, markedAt: new Date(pStart.getTime() + 15 * MIN) },
  });

  // ---- Allocation scenario slot (capacity 2, future) ----
  const sStart = futureAt(2, 10);
  const scenario = await prisma.slot.create({
    data: { ...base, ownerId: hana.id, mode: 'IN_PERSON', room: 'C3.101', startsAt: sStart, endsAt: new Date(sStart.getTime() + 30 * MIN), whatToBring: 'Allocation scenario slot (capacity 2).' },
  });
  const pending = (studentId: string, minutesAgo: number, isGroup = false, groupQuestions: string | null = null) =>
    prisma.request.create({
      data: {
        slotId: scenario.id, studentId, priority: 'RED' as Priority, reason: 'I am stuck on responsive layout decisions.', isGroup, groupQuestions,
        status: 'PENDING', score: 0, scoreBreakdown: [], createdAt: new Date(now.getTime() - minutesAgo * MIN),
      },
    });
  // expected once scoring runs: ali 90 (rep group red), mona 80 (red unserved last round), sara 50 (new red), omar 30 (red served last round)
  await pending(ali.id, 40, true, 'How should we split the navigation work between us?');
  await pending(mona.id, 30);
  await pending(omar.id, 20);
  await pending(sara.id, 10);

  // ---- Points ledger ----
  const pts = (studentId: string, requestedDelta: number, balanceAfter: number, reason: 'SEMESTER_START' | 'ATTENDED', bookingId: string | null = null, appliedDelta = requestedDelta) =>
    prisma.pointsEntry.create({ data: { studentId, bookingId, requestedDelta, appliedDelta, reason, balanceAfter, createdAt: new Date(now.getTime() - 30 * 86_400_000 + (bookingId ? 29 * 86_400_000 : 0)) } });
  for (const s of [ali, mona, omar, sara, layla]) await pts(s.id, 10, 10, 'SEMESTER_START');
  // youssef: balance 3 (started with +2 in this synthetic data, +1 for attending yesterday's slot)
  await pts(youssef.id, 2, 2, 'SEMESTER_START');
  await pts(youssef.id, 1, 3, 'ATTENDED', pBooking.id);

  // ---- Score seeded pending requests the same way POST /api/requests does ----
  const pendingRows = await prisma.request.findMany({ where: { status: 'PENDING' }, include: { slot: { include: { group: true } } } });
  for (const r of pendingRows) {
    const previousRounds = await computePreviousRounds(prisma, r.studentId, r.slot.courseId, r.slot.startsAt);
    const { score, breakdown } = scoreRequest({
      priority: r.priority, isGroup: r.isGroup, isRepresentative: r.slot.group.representativeId === r.studentId, previousRounds,
    });
    await prisma.request.update({ where: { id: r.id }, data: { score, scoreBreakdown: breakdown as unknown as Prisma.InputJsonValue } });
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const prisma = new PrismaClient();
  seed(prisma)
    .then(() => console.log('Seeded demo data.'))
    .catch((e) => { console.error(e); process.exit(1); })
    .finally(() => prisma.$disconnect());
}
