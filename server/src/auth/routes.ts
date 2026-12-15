import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { COOKIE, createSession, publicUser, requireUser } from './session.js';

const loginSchema = z.object({ email: z.string().trim().min(1, 'Email is required.').max(200), password: z.string().min(1, 'Password is required.').max(200) });

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
// precomputed hash to equalize timing for unknown emails
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post('/auth/login', async (req, reply) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    const now = new Date();
    if (user?.lockedUntil && user.lockedUntil > now) {
      throw new AppError(429, 'RATE_LIMITED', 'Too many failed attempts. Try again in 15 minutes.');
    }
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      if (user) {
        const fails = user.failedLogins + 1;
        await prisma.user.update({
          where: { id: user.id },
          data: fails >= MAX_FAILS
            ? { failedLogins: 0, lockedUntil: new Date(now.getTime() + LOCK_MS) }
            : { failedLogins: fails },
        });
      }
      throw new AppError(401, 'UNAUTHENTICATED', 'Incorrect email or password.');
    }
    await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    const csrfToken = await createSession(reply, user.id);
    return { user: publicUser(user), csrfToken };
  });

  app.post('/auth/logout', { preHandler: requireUser }, async (req, reply) => {
    await prisma.session.deleteMany({ where: { id: req.auth!.sessionId } });
    reply.clearCookie(COOKIE, { path: '/' });
    return reply.status(204).send();
  });

  app.get('/auth/me', { preHandler: requireUser }, async (req) => {
    return { user: publicUser(req.auth!.user), csrfToken: req.auth!.csrfToken };
  });
};
