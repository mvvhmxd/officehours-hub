import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Prisma, Role, User } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { requireRole, requireUser } from '../auth/session.js';
import {
  MAX_TEAM_SIZE, MIN_TEAM_SIZE, TEAM_KINDS, applicationStateId, isListed, needsApproval, teamKindId, toTeamKind,
} from '../domain/teams.js';
import { blocksApplication, checkEligibility } from '../domain/eligibility.js';
import { teamsToCsv, withBom, type CsvTeam } from '../domain/teamsCsv.js';
import * as storage from '../storage.js';

/**
 * Team formation — docs/API-ADDITIONS.md §4.
 *
 * Two rules here exist because a client cannot be trusted with them: eligibility is decided
 * again when a student applies (the client's check is advice, shown so the student knows
 * why), and an approval that would take a team past `maxSize` is refused.
 */

const MAX_PICTURE_BYTES = 1024 * 1024;

const isStaff = (role: Role) => role === 'TA' || role === 'PROFESSOR';

const eligibilityBody = z
  .object({
    minCgpa: z.number().min(0, 'CGPA runs from 0.00 to 4.00.').max(4, 'CGPA runs from 0.00 to 4.00.').nullable().default(null),
    minYearLevel: z.number().int().min(1, 'Year level runs from 1 to 5.').max(5, 'Year level runs from 1 to 5.').nullable().default(null),
    minPreviousProjectMark: z.number().int().min(0, 'A mark runs from 0 to 100.').max(100, 'A mark runs from 0 to 100.').nullable().default(null),
  })
  .strip();

/**
 * The fields, declared once and **without defaults**, so that POST and PATCH can differ in
 * exactly the way they must: POST fills an omitted field in, PATCH leaves it alone.
 *
 * `teamFields.partial()` would not do: `.partial()` makes a key optional but keeps its
 * default, so a PATCH of one field would arrive carrying `description: ''`,
 * `teamSpec: ''`, `sourceUrl: ''`, `courseCode: null` and a blank eligibility, and the
 * handler cannot tell those from fields the caller meant to clear. Renaming a call would
 * have wiped its description, its specification and its entry rules.
 */
const teamShape = {
  kind: z.enum(TEAM_KINDS, { message: 'Pick what kind of call this is.' }),
  title: z.string().trim().min(1, 'Give the call a title.').max(120, 'Use 120 characters or fewer.'),
  description: z.string().trim().max(2000, 'Use 2000 characters or fewer.'),
  sourceUrl: z.string().trim().max(500)
    .refine((s) => s === '' || /^https?:\/\/\S+$/.test(s), 'Use a full http(s) link, or leave it empty.'),
  teamSpec: z.string().trim().max(2000, 'Use 2000 characters or fewer.'),
  minSize: z.number().int().min(MIN_TEAM_SIZE, `A team has at least ${MIN_TEAM_SIZE} member.`).max(MAX_TEAM_SIZE),
  maxSize: z.number().int().min(MIN_TEAM_SIZE).max(MAX_TEAM_SIZE, `Use ${MAX_TEAM_SIZE} members or fewer.`),
  eligibility: eligibilityBody,
  courseCode: z.string().trim().max(32).nullable(),
  deadline: z.string().datetime({ message: 'Give the deadline as an ISO date and time.' }),
} as const;

const teamFields = z
  .object({
    ...teamShape,
    description: teamShape.description.default(''),
    sourceUrl: teamShape.sourceUrl.default(''),
    teamSpec: teamShape.teamSpec.default(''),
    eligibility: eligibilityBody.default({ minCgpa: null, minYearLevel: null, minPreviousProjectMark: null }),
    courseCode: teamShape.courseCode.default(null),
  })
  .strip();

const teamBody = teamFields.refine((t) => t.maxSize >= t.minSize, {
  message: 'The largest team cannot be smaller than the smallest.',
  path: ['maxSize'],
});

/** PATCH takes any subset; the min/max relation is re-checked against the stored row. */
const teamPatchBody = z.object(teamShape).partial().strip();

const include = {
  course: { select: { code: true } },
  owner: { select: { id: true, name: true, role: true } },
  approvedBy: { select: { name: true } },
  members: { include: { user: { select: { id: true, name: true, universityId: true } } }, orderBy: { joinedAt: 'asc' } },
  applications: {
    include: { applicant: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.TeamCallInclude;

type TeamRow = Prisma.TeamCallGetPayload<{ include: typeof include }>;

/** Pitches are between the applicant and the owner: a student sees only their own. */
function visibleApplications(team: TeamRow, viewer: User) {
  const mine = team.ownerId === viewer.id;
  return team.applications.filter((a) => mine || a.applicantId === viewer.id);
}

async function teamView(team: TeamRow, viewer: User) {
  return {
    id: team.id,
    kind: teamKindId(team.kind),
    title: team.title,
    description: team.description,
    pictureUrl: await storage.pictureUrl(team.pictureUrl),
    sourceUrl: team.sourceUrl,
    teamSpec: team.teamSpec,
    minSize: team.minSize,
    maxSize: team.maxSize,
    eligibility: {
      minCgpa: team.minCgpa,
      minYearLevel: team.minYearLevel,
      minPreviousProjectMark: team.minPreviousProjectMark,
    },
    courseCode: team.course?.code ?? null,
    ownerId: team.ownerId,
    ownerName: team.owner.name,
    ownerRole: team.owner.role.toLowerCase() as 'student' | 'ta' | 'professor',
    needsStaffApproval: team.needsStaffApproval,
    approvedBy: team.approvedBy?.name ?? null,
    deadline: team.deadline.toISOString(),
    members: team.members.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      studentId: m.user.universityId ?? '',
      role: m.role,
    })),
    applications: visibleApplications(team, viewer).map((a) => ({
      id: a.id,
      applicantId: a.applicantId,
      applicantName: a.applicant.name,
      pitch: a.pitch,
      state: applicationStateId(a.state),
      createdAt: a.createdAt.toISOString(),
    })),
    createdAt: team.createdAt.toISOString(),
  };
}

/**
 * A student-raised call is hidden until a staff member lists it — except from its owner,
 * and from staff, who are the ones who have to read it to decide.
 */
function visibleWhere(viewer: User): Prisma.TeamCallWhereInput {
  if (isStaff(viewer.role)) return {};
  return { OR: [{ needsStaffApproval: false }, { approvedById: { not: null } }, { ownerId: viewer.id }] };
}

async function loadVisible(viewer: User, id: string) {
  const team = await prisma.teamCall.findFirst({ where: { id, AND: [visibleWhere(viewer)] }, include });
  if (!team) throw new AppError(404, 'NOT_FOUND', 'Team call not found.');
  return team;
}

function assertOwner(team: TeamRow, viewer: User) {
  if (team.ownerId !== viewer.id) throw new AppError(403, 'FORBIDDEN', 'Only the owner can change this call.');
}

async function courseIdFor(code: string | null) {
  if (!code) return null;
  const course = await prisma.course.findUnique({ where: { code }, select: { id: true } });
  if (!course) throw new AppError(400, 'VALIDATION_ERROR', 'That course does not exist.', { courseCode: 'Unknown course code.' });
  return course.id;
}

const csvRows = (team: TeamRow): CsvTeam[] => [{
  title: team.title,
  kind: teamKindId(team.kind),
  courseCode: team.course?.code ?? null,
  ownerName: team.owner.name,
  deadline: team.deadline.toISOString(),
  members: team.members.map((m) => ({ name: m.user.name, studentId: m.user.universityId ?? '', role: m.role })),
}];

export const teamRoutes: FastifyPluginAsync = async (app) => {
  const authed = { preHandler: requireUser };
  const student = { preHandler: requireRole('STUDENT') };
  const staff = { preHandler: requireRole('TA', 'PROFESSOR') };

  app.get<{ Querystring: { kind?: string } }>('/teams', authed, async (req) => {
    const me = req.auth!.user;
    const kind = req.query.kind;
    if (kind !== undefined && !(TEAM_KINDS as readonly string[]).includes(kind)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Unknown kind.', { kind: 'Pick one of the four kinds.' });
    }
    const teams = await prisma.teamCall.findMany({
      where: { AND: [visibleWhere(me), ...(kind ? [{ kind: toTeamKind(kind as 'hackathon') }] : [])] },
      include,
      orderBy: [{ createdAt: 'desc' }],
    });
    return { items: await Promise.all(teams.map((t) => teamView(t, me))) };
  });

  app.post('/teams', authed, async (req, reply) => {
    const me = req.auth!.user;
    const data = teamBody.parse(req.body);
    const deadline = new Date(data.deadline);
    if (deadline.getTime() <= Date.now()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'The deadline has already passed.', { deadline: 'Pick a date in the future.' });
    }
    const courseId = await courseIdFor(data.courseCode);
    const created = await prisma.teamCall.create({
      data: {
        kind: toTeamKind(data.kind),
        title: data.title,
        description: data.description,
        sourceUrl: data.sourceUrl,
        teamSpec: data.teamSpec,
        minSize: data.minSize,
        maxSize: data.maxSize,
        minCgpa: data.eligibility.minCgpa,
        minYearLevel: data.eligibility.minYearLevel,
        minPreviousProjectMark: data.eligibility.minPreviousProjectMark,
        courseId,
        ownerId: me.id,
        // Staff publish straight away; a student's call is a request to be listed.
        needsStaffApproval: needsApproval(me.role),
        deadline,
        // The owner is the team's first member.
        members: { create: { userId: me.id, role: me.role === 'STUDENT' ? 'owner' : 'supervisor' } },
      },
      include,
    });
    return reply.status(201).send(await teamView(created, me));
  });

  app.get<{ Params: { id: string } }>('/teams/:id', authed, async (req) => {
    const me = req.auth!.user;
    return teamView(await loadVisible(me, req.params.id), me);
  });

  app.patch<{ Params: { id: string } }>('/teams/:id', authed, async (req) => {
    const me = req.auth!.user;
    const team = await loadVisible(me, req.params.id);
    assertOwner(team, me);
    const patch = teamPatchBody.parse(req.body);
    const maxSize = patch.maxSize ?? team.maxSize;
    const minSize = patch.minSize ?? team.minSize;
    if (maxSize < minSize) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', {
        maxSize: 'The largest team cannot be smaller than the smallest.',
      });
    }
    if (maxSize < team.members.length) {
      throw new AppError(409, 'TEAM_TOO_SMALL', `This team already has ${team.members.length} members.`);
    }
    const updated = await prisma.teamCall.update({
      where: { id: team.id },
      data: {
        ...(patch.kind ? { kind: toTeamKind(patch.kind) } : {}),
        ...(patch.title === undefined ? {} : { title: patch.title }),
        ...(patch.description === undefined ? {} : { description: patch.description }),
        ...(patch.sourceUrl === undefined ? {} : { sourceUrl: patch.sourceUrl }),
        ...(patch.teamSpec === undefined ? {} : { teamSpec: patch.teamSpec }),
        ...(patch.minSize === undefined ? {} : { minSize: patch.minSize }),
        ...(patch.maxSize === undefined ? {} : { maxSize: patch.maxSize }),
        ...(patch.eligibility
          ? {
            minCgpa: patch.eligibility.minCgpa,
            minYearLevel: patch.eligibility.minYearLevel,
            minPreviousProjectMark: patch.eligibility.minPreviousProjectMark,
          }
          : {}),
        ...(patch.courseCode === undefined ? {} : { courseId: await courseIdFor(patch.courseCode) }),
        ...(patch.deadline === undefined ? {} : { deadline: new Date(patch.deadline) }),
      },
      include,
    });
    return teamView(updated, me);
  });

  /** The owner withdraws a call; staff decline a student-raised one by deleting it. */
  app.delete<{ Params: { id: string } }>('/teams/:id', authed, async (req, reply) => {
    const me = req.auth!.user;
    const team = await loadVisible(me, req.params.id);
    const staffDeclining = isStaff(me.role) && team.needsStaffApproval && team.approvedById === null;
    if (team.ownerId !== me.id && !staffDeclining) {
      throw new AppError(403, 'FORBIDDEN', 'Only the owner can withdraw this call.');
    }
    await prisma.teamCall.delete({ where: { id: team.id } });
    await storage.deleteImage(team.pictureUrl);
    return reply.status(204).send();
  });

  app.post<{ Params: { id: string } }>('/teams/:id/approve', staff, async (req) => {
    const me = req.auth!.user;
    const team = await loadVisible(me, req.params.id);
    if (!team.needsStaffApproval) throw new AppError(409, 'ALREADY_LISTED', 'This call did not need approval.');
    if (team.approvedById !== null) throw new AppError(409, 'ALREADY_LISTED', 'This call is already listed.');
    const updated = await prisma.teamCall.update({
      where: { id: team.id },
      data: { approvedById: me.id, approvedAt: new Date() },
      include,
    });
    return teamView(updated, me);
  });

  app.post<{ Params: { id: string } }>('/teams/:id/applications', student, async (req, reply) => {
    const me = req.auth!.user;
    const { pitch } = z.object({ pitch: z.string().trim().max(1000, 'Use 1000 characters or fewer.').default('') })
      .strip().parse(req.body);
    const team = await loadVisible(me, req.params.id);

    if (!isListed(team)) throw new AppError(409, 'NOT_LISTED', 'This call is still waiting to be listed.');
    if (team.deadline.getTime() <= Date.now()) throw new AppError(409, 'CLOSED', 'The deadline for this call has passed.');
    if (team.members.length >= team.maxSize) throw new AppError(409, 'FULL', 'This team is full.');
    if (team.members.some((m) => m.userId === me.id)) throw new AppError(409, 'ALREADY_MEMBER', 'You are already in this team.');
    if (team.applications.some((a) => a.applicantId === me.id && a.state === 'PENDING')) {
      throw new AppError(409, 'ALREADY_APPLIED', 'You have already applied to this call.');
    }

    // The client's eligibility panel is advice to the student. This is the gate.
    const profile = await prisma.profile.findUnique({ where: { userId: me.id }, select: { cgpa: true, level: true } });
    const checks = checkEligibility(
      { minCgpa: team.minCgpa, minYearLevel: team.minYearLevel, minPreviousProjectMark: team.minPreviousProjectMark },
      { cgpa: profile?.cgpa ?? null, level: profile?.level ?? null, previousProjectMark: null },
    );
    if (blocksApplication(checks)) {
      throw new AppError(
        403,
        'NOT_ELIGIBLE',
        checks.filter((c) => c.outcome === 'unmet').map((c) => `${c.label}: ${c.detail}`).join(' '),
      );
    }

    await prisma.teamApplication.upsert({
      where: { teamId_applicantId: { teamId: team.id, applicantId: me.id } },
      create: { teamId: team.id, applicantId: me.id, pitch, state: 'PENDING' },
      update: { pitch, state: 'PENDING', decidedAt: null },
    });
    return reply.status(201).send(await teamView(await loadVisible(me, team.id), me));
  });

  app.post<{ Params: { id: string } }>('/applications/:id/decision', authed, async (req) => {
    const me = req.auth!.user;
    const { state } = z.object({ state: z.enum(['approved', 'declined'], { message: 'Decide approved or declined.' }) })
      .strip().parse(req.body);
    const application = await prisma.teamApplication.findUnique({
      where: { id: req.params.id },
      include: { team: { include: { members: true } } },
    });
    if (!application) throw new AppError(404, 'NOT_FOUND', 'Application not found.');
    if (application.team.ownerId !== me.id) throw new AppError(403, 'FORBIDDEN', 'Only the owner decides on applications.');
    if (application.state !== 'PENDING') throw new AppError(409, 'ALREADY_DECIDED', 'This application has already been decided.');

    if (state === 'approved') {
      // Refused past maxSize — the count is read and written in one transaction, so two
      // approvals racing cannot both squeeze in.
      await prisma.$transaction(async (tx) => {
        const count = await tx.teamMember.count({ where: { teamId: application.teamId } });
        if (count >= application.team.maxSize) {
          throw new AppError(409, 'FULL', `This team is full at ${application.team.maxSize}.`);
        }
        await tx.teamMember.upsert({
          where: { teamId_userId: { teamId: application.teamId, userId: application.applicantId } },
          create: { teamId: application.teamId, userId: application.applicantId, role: 'member' },
          update: {},
        });
        await tx.teamApplication.update({
          where: { id: application.id },
          data: { state: 'APPROVED', decidedAt: new Date() },
        });
      });
    } else {
      await prisma.teamApplication.update({ where: { id: application.id }, data: { state: 'DECLINED', decidedAt: new Date() } });
    }
    return teamView(await loadVisible(me, application.teamId), me);
  });

  /** As the avatar upload: the bucket when it is configured, a data URL when it is not. */
  app.post<{ Params: { id: string } }>('/teams/:id/picture', authed, async (req) => {
    const me = req.auth!.user;
    const team = await loadVisible(me, req.params.id);
    assertOwner(team, me);
    let pictureUrl: string;
    if (req.isMultipart?.()) {
      const file = await req.file({ limits: { fileSize: MAX_PICTURE_BYTES } });
      if (!file) throw new AppError(400, 'VALIDATION_ERROR', 'Attach an image file.');
      if (!file.mimetype.startsWith('image/')) {
        throw new AppError(400, 'VALIDATION_ERROR', 'That file is not an image. Pick a JPG, PNG, WebP or GIF.');
      }
      const buf = await file.toBuffer().catch(() => {
        throw new AppError(413, 'TOO_LARGE', 'That image is over 1 MB. Pick a smaller one.');
      });
      if (buf.byteLength > MAX_PICTURE_BYTES) throw new AppError(413, 'TOO_LARGE', 'That image is over 1 MB. Pick a smaller one.');
      pictureUrl = storage.enabled()
        ? await storage.putImage(storage.newKey('teams', team.id, file.mimetype), new Uint8Array(buf), file.mimetype)
        : `data:${file.mimetype};base64,${buf.toString('base64')}`;
    } else {
      const body = z.object({ dataUrl: z.string().min(1).max(MAX_PICTURE_BYTES * 2) }).strip().safeParse(req.body);
      if (!body.success || !/^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(body.data.dataUrl)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Attach an image file, or send { dataUrl } with an image data URL.');
      }
      pictureUrl = body.data.dataUrl;
      const decoded = storage.enabled() ? storage.decodeDataUrl(pictureUrl) : null;
      if (decoded) {
        pictureUrl = await storage.putImage(storage.newKey('teams', team.id, decoded.contentType), decoded.bytes, decoded.contentType);
      }
    }
    await prisma.teamCall.update({ where: { id: team.id }, data: { pictureUrl } });
    await storage.deleteImage(team.pictureUrl);
    return { pictureUrl: await storage.pictureUrl(pictureUrl) };
  });

  /**
   * "Teams, names, ID, Groups, Title selected or created" — the same rows the client
   * downloads and the deadline mail attaches, from one module.
   */
  app.get<{ Params: { id: string } }>('/teams/:id/export', authed, async (req, reply) => {
    const me = req.auth!.user;
    const team = await loadVisible(me, req.params.id);
    assertOwner(team, me);
    const slug = team.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'team';
    return reply
      .header('content-type', 'text/csv;charset=utf-8')
      .header('content-disposition', `attachment; filename="${slug}.csv"`)
      .send(withBom(teamsToCsv(csvRows(team))));
  });
};
