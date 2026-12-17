import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { requireRole } from '../auth/session.js';
import { SKILLS, MAX_SKILLS, MAX_NOTE_WORDS, countWords, rankTeammates } from '../domain/matchmaker.js';

const profileBody = z
  .object({
    skills: z
      .array(z.enum(SKILLS, { message: 'Choose skills from the list.' }))
      .min(1, 'Choose at least one skill.')
      .max(MAX_SKILLS, `Choose at most ${MAX_SKILLS} skills.`)
      .refine((a) => new Set(a).size === a.length, 'Each skill can be chosen only once.'),
    note: z
      .string()
      .trim()
      .refine((s) => !/[\r\n]/.test(s), 'Use a single line, no line breaks.')
      .refine((s) => countWords(s) <= MAX_NOTE_WORDS, `Use at most ${MAX_NOTE_WORDS} words.`)
      .optional(),
    lookingForTeam: z.boolean({ message: 'Must be true or false.' }),
  })
  .strict();

const view = (p: { id: string; courseId: string; skills: string[]; note: string | null; lookingForTeam: boolean; updatedAt: Date }, courseCode: string) => ({
  id: p.id,
  courseCode,
  skills: p.skills,
  note: p.note,
  lookingForTeam: p.lookingForTeam,
  updatedAt: p.updatedAt.toISOString(),
});

/** The course the student is enrolled in (any group) or 404. */
async function enrolledCourse(userId: string, code: string) {
  const course = await prisma.course.findFirst({
    where: { code, groups: { some: { enrollments: { some: { userId } } } } },
    select: { id: true, code: true },
  });
  if (!course) throw new AppError(404, 'NOT_FOUND', 'Course not found.');
  return course;
}

export const matchmakerRoutes: FastifyPluginAsync = async (app) => {
  const student = { preHandler: requireRole('STUDENT') };

  app.get<{ Params: { courseCode: string } }>('/matchmaker/:courseCode/profile', student, async (req) => {
    const me = req.auth!.user;
    const course = await enrolledCourse(me.id, req.params.courseCode);
    const p = await prisma.projectProfile.findUnique({ where: { userId_courseId: { userId: me.id, courseId: course.id } } });
    return p ? view(p, course.code) : null;
  });

  app.put<{ Params: { courseCode: string } }>('/matchmaker/:courseCode/profile', student, async (req) => {
    const me = req.auth!.user;
    const course = await enrolledCourse(me.id, req.params.courseCode);
    const parsed = profileBody.safeParse(req.body);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const i of parsed.error.issues) fields[String(i.path[0] ?? '_')] ??= i.message;
      throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', fields);
    }
    const body = parsed.data;
    const data = { skills: body.skills, note: body.note ? body.note : null, lookingForTeam: body.lookingForTeam };
    const p = await prisma.projectProfile.upsert({
      where: { userId_courseId: { userId: me.id, courseId: course.id } },
      create: { userId: me.id, courseId: course.id, ...data },
      update: data,
    });
    return view(p, course.code);
  });

  app.get<{ Params: { courseCode: string } }>('/matchmaker/:courseCode/suggestions', student, async (req) => {
    const me = req.auth!.user;
    const course = await enrolledCourse(me.id, req.params.courseCode);
    const mine = await prisma.projectProfile.findUnique({ where: { userId_courseId: { userId: me.id, courseId: course.id } } });
    if (!mine) throw new AppError(409, 'PROFILE_REQUIRED', 'Save your own profile first.');
    const others = await prisma.projectProfile.findMany({
      where: {
        courseId: course.id,
        lookingForTeam: true,
        userId: { not: me.id },
        user: { role: 'STUDENT', enrollments: { some: { group: { courseId: course.id } } } },
      },
      select: { userId: true, skills: true, note: true, user: { select: { name: true } } },
    });
    const notes = new Map(others.map((o) => [o.userId, o.note]));
    const ranked = rankTeammates(mine.skills, others.map((o) => ({ userId: o.userId, name: o.user.name, skills: o.skills })));
    return {
      items: ranked.map((r) => ({
        student: { id: r.userId, name: r.name },
        skills: r.skills,
        note: notes.get(r.userId) ?? null,
        score: r.score,
        breakdown: r.breakdown,
      })),
    };
  });
};
