import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { requireRole } from '../auth/session.js';
import { ACHIEVEMENT_KINDS, MAX_PINNED, resetVerificationOnEdit, toKind, toState } from '../domain/identity.js';
import { achievementView } from './profile.js';

/**
 * Portfolio claims and their countersignature — docs/API-ADDITIONS.md §2.
 *
 * "checked and verified via Admin or TA", so a claim is never shown as fact. There is no
 * ADMIN role in the model; the staff roles are TA and PROFESSOR, and a staff member may
 * only countersign a student taking one of their own courses.
 */

/**
 * The fields, declared once and **without defaults**. POST applies the defaults below; PATCH
 * must not, because `.partial()` keeps a field's default and would hand the handler
 * `detail: ''`, `year: ''` and `evidenceUrl: ''` for fields the caller never sent. Unpinning
 * a claim would then erase its detail, year and evidence link, and — since the claim looked
 * edited — send a verified claim back for checking.
 */
const shape = {
  kind: z.enum(ACHIEVEMENT_KINDS, { message: 'Pick a kind.' }),
  title: z.string().trim().min(1, 'Give the claim a title.').max(120, 'Use 120 characters or fewer.'),
  detail: z.string().trim().max(400, 'Use 400 characters or fewer.'),
  year: z.string().trim().regex(/^(|\d{4})$/, 'Use a four-digit year, or leave it empty.'),
  evidenceUrl: z.string().trim().max(500)
    .refine((s) => s === '' || /^https?:\/\/\S+$/.test(s), 'Use a full http(s) link, or leave it empty.'),
  pinned: z.boolean(),
} as const;

const body = z
  .object({
    ...shape,
    detail: shape.detail.default(''),
    year: shape.year.default(''),
    evidenceUrl: shape.evidenceUrl.default(''),
    pinned: shape.pinned.default(false),
  })
  .strip();

const patchBody = z.object(shape).partial().strip();

const verifyBody = z.object({ state: z.enum(['verified', 'rejected'], { message: 'Decide verified or rejected.' }) }).strip();

const withVerifier = { verifier: { select: { name: true } } } as const;

async function countPinned(studentId: string, exceptId?: string) {
  return prisma.achievement.count({ where: { studentId, pinned: true, ...(exceptId ? { id: { not: exceptId } } : {}) } });
}

/** Courses the staff member is assigned to. Their queue and their countersignature stop there. */
async function assignedCourseIds(userId: string) {
  const rows = await prisma.staffAssignment.findMany({ where: { userId }, select: { courseId: true } });
  return rows.map((r) => r.courseId);
}

export const achievementRoutes: FastifyPluginAsync = async (app) => {
  const student = { preHandler: requireRole('STUDENT') };
  const staff = { preHandler: requireRole('TA', 'PROFESSOR') };

  app.post('/me/achievements', student, async (req, reply) => {
    const me = req.auth!.user;
    const data = body.parse(req.body);
    if (data.pinned && (await countPinned(me.id)) >= MAX_PINNED) {
      throw new AppError(409, 'PIN_LIMIT', `Your card shows ${MAX_PINNED}. Unpin one first.`);
    }
    // State is never taken from the client: a new claim starts claimed.
    const created = await prisma.achievement.create({
      data: { ...data, kind: toKind(data.kind), studentId: me.id, state: 'CLAIMED' },
      include: withVerifier,
    });
    return reply.status(201).send(achievementView(created));
  });

  app.patch<{ Params: { id: string } }>('/me/achievements/:id', student, async (req) => {
    const me = req.auth!.user;
    const patch = patchBody.parse(req.body);
    const current = await prisma.achievement.findFirst({ where: { id: req.params.id, studentId: me.id } });
    if (!current) throw new AppError(404, 'NOT_FOUND', 'Achievement not found.');
    if (patch.pinned === true && !current.pinned && (await countPinned(me.id, current.id)) >= MAX_PINNED) {
      throw new AppError(409, 'PIN_LIMIT', `Your card shows ${MAX_PINNED}. Unpin one first.`);
    }
    // Pinning alone is not a change to the claim, so it does not send it back for checking.
    const { pinned, kind, ...claim } = patch;
    const edited = kind !== undefined || Object.keys(claim).length > 0;
    const updated = await prisma.achievement.update({
      where: { id: current.id },
      data: {
        ...claim,
        ...(kind === undefined ? {} : { kind: toKind(kind) }),
        ...(pinned === undefined ? {} : { pinned }),
        ...(edited ? resetVerificationOnEdit(current) : {}),
      },
      include: withVerifier,
    });
    return achievementView(updated);
  });

  app.delete<{ Params: { id: string } }>('/me/achievements/:id', student, async (req, reply) => {
    const { count } = await prisma.achievement.deleteMany({ where: { id: req.params.id, studentId: req.auth!.user.id } });
    if (count === 0) throw new AppError(404, 'NOT_FOUND', 'Achievement not found.');
    return reply.status(204).send();
  });

  app.get('/verification/queue', staff, async (req) => {
    const courseIds = await assignedCourseIds(req.auth!.user.id);
    const items = await prisma.achievement.findMany({
      where: {
        state: 'CLAIMED',
        student: { role: 'STUDENT', enrollments: { some: { group: { courseId: { in: courseIds } } } } },
      },
      include: { ...withVerifier, student: { select: { id: true, name: true, universityId: true } } },
      orderBy: [{ createdAt: 'asc' }],
    });
    return {
      items: items.map((a) => ({
        ...achievementView(a),
        student: { id: a.student.id, name: a.student.name, universityId: a.student.universityId },
      })),
    };
  });

  app.post<{ Params: { id: string } }>('/achievements/:id/verify', staff, async (req) => {
    const me = req.auth!.user;
    const { state } = verifyBody.parse(req.body);
    const courseIds = await assignedCourseIds(me.id);
    const claim = await prisma.achievement.findFirst({
      where: {
        id: req.params.id,
        student: { enrollments: { some: { group: { courseId: { in: courseIds } } } } },
      },
    });
    // 404 rather than 403: a staff member learns nothing about students who are not theirs.
    if (!claim) throw new AppError(404, 'NOT_FOUND', 'Achievement not found.');
    const updated = await prisma.achievement.update({
      where: { id: claim.id },
      data: { state: toState(state), verifiedById: me.id, verifiedAt: new Date() },
      include: withVerifier,
    });
    return achievementView(updated);
  });
};
