import type { FastifyPluginAsync } from 'fastify';
import { prisma } from '../db.js';
import { requireUser } from '../auth/session.js';

/** GET /api/courses — courses in the user's scope. */
export const courseRoutes: FastifyPluginAsync = async (app) => {
  app.get('/courses', { preHandler: requireUser }, async (req) => {
    const user = req.auth!.user;
    const where =
      user.role === 'STUDENT'
        ? { groups: { some: { enrollments: { some: { userId: user.id } } } } }
        : { assignments: { some: { userId: user.id } } };
    const courses = await prisma.course.findMany({ where, orderBy: { code: 'asc' }, select: { id: true, code: true, name: true } });
    return courses;
  });
};
