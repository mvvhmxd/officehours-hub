import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Achievement, Profile, Role } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { requireUser } from '../auth/session.js';
import {
  BACKGROUNDS, MAX_AGE, MAX_LEVEL, MAX_MOTIVATION_WORDS, MIN_AGE,
  countWords, fromBackground, fromKind, fromState, toBackground,
} from '../domain/identity.js';
import * as storage from '../storage.js';

/**
 * Identity and portfolio — docs/API-ADDITIONS.md §1 and §2.
 *
 * Course codes are not stored on the profile: enrollments and staff assignments are already
 * the truth, so a student cannot award themselves a course by editing their own card. A
 * `PUT` that carries them is accepted and those fields are ignored, which keeps the client's
 * existing payload valid.
 */

const MAX_AVATAR_BYTES = 1024 * 1024;

const identityBody = z
  .object({
    displayName: z.string().trim().max(80, 'Use 80 characters or fewer.').default(''),
    avatarUrl: z.string().max(MAX_AVATAR_BYTES * 2).nullable().default(null),
    /** The client's field name for the same thing while it holds a data URL. */
    avatarDataUrl: z.string().max(MAX_AVATAR_BYTES * 2).nullable().optional(),
    age: z.number().int().min(MIN_AGE, `Enter an age between ${MIN_AGE} and ${MAX_AGE}, or leave it empty.`)
      .max(MAX_AGE, `Enter an age between ${MIN_AGE} and ${MAX_AGE}, or leave it empty.`).nullable().default(null),
    faculty: z.string().trim().max(80, 'Use 80 characters or fewer.').default(''),
    department: z.string().trim().max(80, 'Use 80 characters or fewer.').default(''),
    motivation: z.string().trim().max(400)
      .refine((s) => countWords(s) <= MAX_MOTIVATION_WORDS, `Use at most ${MAX_MOTIVATION_WORDS} words.`)
      .default(''),
    background: z.enum(BACKGROUNDS, { message: 'Pick one of the paper backgrounds.' }).default('ruled'),
  })
  .strip();

const studentBody = z
  .object({
    cgpa: z.number().min(0, 'CGPA runs from 0.00 to 4.00.').max(4, 'CGPA runs from 0.00 to 4.00.').nullable().default(null),
    level: z.number().int().min(1, `Year level runs from 1 to ${MAX_LEVEL}.`).max(MAX_LEVEL, `Year level runs from 1 to ${MAX_LEVEL}.`)
      .nullable().default(null),
  })
  .strip();

const staffBody = z
  .object({
    officeHoursPerWeek: z.number().int().min(0, 'Office hours cannot be negative.').max(60, 'Use 60 hours or fewer.')
      .nullable().default(null),
  })
  .strip();

const profileBody = z
  .object({ identity: identityBody, student: studentBody.optional(), staff: staffBody.optional() })
  .strip();

export const achievementView = (a: Achievement & { verifier?: { name: string } | null }) => ({
  id: a.id,
  kind: fromKind(a.kind),
  title: a.title,
  detail: a.detail,
  year: a.year,
  evidenceUrl: a.evidenceUrl,
  state: fromState(a.state),
  verifiedBy: a.verifier?.name ?? null,
  verifiedAt: a.verifiedAt ? a.verifiedAt.toISOString() : null,
  pinned: a.pinned,
});

interface ProfileParts {
  userId: string;
  profile: Profile | null;
  enrolledCourseCodes: string[];
  staffCourseCodes: string[];
  achievements: (Achievement & { verifier?: { name: string } | null })[];
}

export async function profileView(parts: ProfileParts, opts: { includeAge: boolean }) {
  const p = parts.profile;
  return {
    userId: parts.userId,
    identity: {
      displayName: p?.displayName ?? '',
      avatarUrl: await storage.pictureUrl(p?.avatarUrl ?? null),
      ...(opts.includeAge ? { age: p?.age ?? null } : {}),
      faculty: p?.faculty ?? '',
      department: p?.department ?? '',
      motivation: p?.motivation ?? '',
      background: p ? fromBackground(p.background) : 'ruled',
    },
    student: {
      cgpa: p?.cgpa ?? null,
      level: p?.level ?? null,
      enrolledCourseCodes: parts.enrolledCourseCodes,
      achievements: parts.achievements.map(achievementView),
    },
    staff: {
      courseCodes: parts.staffCourseCodes,
      officeHoursPerWeek: p?.officeHoursPerWeek ?? null,
    },
    updatedAt: (p?.updatedAt ?? new Date(0)).toISOString(),
  };
}

/** Course codes a user is enrolled in (student) and assigned to (staff). */
export async function courseCodesFor(userId: string, role: Role) {
  const [enrollments, assignments] = await Promise.all([
    role === 'STUDENT'
      ? prisma.enrollment.findMany({ where: { userId }, select: { group: { select: { course: { select: { code: true } } } } } })
      : Promise.resolve([]),
    role === 'STUDENT'
      ? Promise.resolve([])
      : prisma.staffAssignment.findMany({ where: { userId }, select: { course: { select: { code: true } } } }),
  ]);
  const uniq = (xs: string[]) => [...new Set(xs)].sort();
  return {
    enrolledCourseCodes: uniq(enrollments.map((e) => e.group.course.code)),
    staffCourseCodes: uniq(assignments.map((a) => a.course.code)),
  };
}

export async function loadProfile(userId: string, role: Role) {
  const [profile, codes, achievements] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    courseCodesFor(userId, role),
    prisma.achievement.findMany({
      where: { studentId: userId },
      orderBy: [{ pinned: 'desc' }, { createdAt: 'asc' }],
      include: { verifier: { select: { name: true } } },
    }),
  ]);
  return { userId, profile, achievements, ...codes };
}

/**
 * `PUT /me/profile` may carry a picture inline, because the client's form does. Upload it
 * and keep the key; with storage off, keep what was sent.
 */
async function storeAvatar(userId: string, sent: string | null): Promise<string | null> {
  if (!sent) return null;
  if (!storage.enabled() || storage.isKey(sent)) return sent;
  const decoded = storage.decodeDataUrl(sent);
  if (!decoded) return sent;
  return storage.putImage(storage.newKey('avatars', userId, decoded.contentType), decoded.bytes, decoded.contentType);
}

export const profileRoutes: FastifyPluginAsync = async (app) => {
  const authed = { preHandler: requireUser };

  app.get('/me/profile', authed, async (req) => {
    const me = req.auth!.user;
    return profileView(await loadProfile(me.id, me.role), { includeAge: true });
  });

  app.put('/me/profile', authed, async (req) => {
    const me = req.auth!.user;
    const parsed = profileBody.safeParse(req.body);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const i of parsed.error.issues) fields[i.path.join('.') || '_'] ??= i.message;
      throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', fields);
    }
    const { identity, student, staff } = parsed.data;
    const sent = identity.avatarDataUrl !== undefined ? identity.avatarDataUrl : identity.avatarUrl;
    const avatarUrl = await storeAvatar(me.id, sent);
    const data = {
      displayName: identity.displayName,
      avatarUrl,
      age: identity.age,
      faculty: identity.faculty,
      department: identity.department,
      motivation: identity.motivation,
      background: toBackground(identity.background),
      ...(student ? { cgpa: student.cgpa, level: student.level } : {}),
      ...(staff ? { officeHoursPerWeek: staff.officeHoursPerWeek } : {}),
    };
    await prisma.profile.upsert({ where: { userId: me.id }, create: { userId: me.id, ...data }, update: data });
    return profileView(await loadProfile(me.id, me.role), { includeAge: true });
  });

  /** The public subset: no email, no age. */
  app.get<{ Params: { id: string } }>('/users/:id/profile', authed, async (req) => {
    const user = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, role: true } });
    if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found.');
    const parts = await loadProfile(user.id, user.role);
    return profileView(parts, { includeAge: req.auth!.user.id === user.id });
  });

  /**
   * The picture. The client sends a 320px square JPEG. With Neon Object Storage configured
   * the bytes go into the bucket and the row keeps the key; without it, the row keeps the
   * data URL, as it did before. Either way the response is a URL.
   */
  app.post('/me/avatar', authed, async (req) => {
    const me = req.auth!.user;
    let dataUrl: string | null = null;
    let uploaded: string | null = null;

    if (req.isMultipart?.()) {
      const file = await req.file({ limits: { fileSize: MAX_AVATAR_BYTES } });
      if (!file) throw new AppError(400, 'VALIDATION_ERROR', 'Attach an image file.');
      if (!file.mimetype.startsWith('image/')) {
        throw new AppError(400, 'VALIDATION_ERROR', 'That file is not an image. Pick a JPG, PNG, WebP or GIF.');
      }
      const buf = await file.toBuffer().catch(() => {
        throw new AppError(413, 'TOO_LARGE', 'That image is over 1 MB after cropping. Pick a smaller one.');
      });
      if (buf.byteLength > MAX_AVATAR_BYTES) {
        throw new AppError(413, 'TOO_LARGE', 'That image is over 1 MB after cropping. Pick a smaller one.');
      }
      if (storage.enabled()) {
        uploaded = await storage.putImage(storage.newKey('avatars', me.id, file.mimetype), new Uint8Array(buf), file.mimetype);
      } else {
        dataUrl = `data:${file.mimetype};base64,${buf.toString('base64')}`;
      }
    } else {
      const body = z.object({ dataUrl: z.string().min(1).max(MAX_AVATAR_BYTES * 2) }).strip().safeParse(req.body);
      if (!body.success) throw new AppError(400, 'VALIDATION_ERROR', 'Attach an image file, or send { dataUrl }.');
      if (!/^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(body.data.dataUrl)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'That is not an image data URL.');
      }
      dataUrl = body.data.dataUrl;
      const decoded = storage.enabled() ? storage.decodeDataUrl(dataUrl) : null;
      if (decoded) {
        uploaded = await storage.putImage(storage.newKey('avatars', me.id, decoded.contentType), decoded.bytes, decoded.contentType);
        dataUrl = null;
      }
    }

    const previous = await prisma.profile.findUnique({ where: { userId: me.id }, select: { avatarUrl: true } });
    const stored = uploaded ?? dataUrl;
    await prisma.profile.upsert({
      where: { userId: me.id },
      create: { userId: me.id, avatarUrl: stored },
      update: { avatarUrl: stored },
    });
    // The old object is only dropped once the row points somewhere else.
    await storage.deleteImage(previous?.avatarUrl ?? null);
    return { avatarUrl: await storage.pictureUrl(stored) };
  });

  app.delete('/me/avatar', authed, async (req, reply) => {
    const me = req.auth!.user;
    const previous = await prisma.profile.findUnique({ where: { userId: me.id }, select: { avatarUrl: true } });
    await prisma.profile.updateMany({ where: { userId: me.id }, data: { avatarUrl: null } });
    await storage.deleteImage(previous?.avatarUrl ?? null);
    return reply.status(204).send();
  });
};
