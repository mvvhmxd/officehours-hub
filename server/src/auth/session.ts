import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Role, User } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { isProd } from '../config.js';

export const COOKIE = 'ohh_session';
export const SESSION_MS = 8 * 60 * 60 * 1000;

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export interface AuthContext {
  user: User;
  csrfToken: string;
  sessionId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

export async function createSession(reply: FastifyReply, userId: string) {
  const token = randomBytes(32).toString('hex');
  const csrfToken = randomBytes(24).toString('hex');
  await prisma.session.create({
    data: { id: sha256(token), userId, csrfToken, expiresAt: new Date(Date.now() + SESSION_MS) },
  });
  reply.setCookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd(),
    path: '/',
    maxAge: SESSION_MS / 1000,
  });
  return csrfToken;
}

export async function loadAuth(req: FastifyRequest): Promise<AuthContext | undefined> {
  const token = req.cookies[COOKIE];
  if (!token) return undefined;
  const session = await prisma.session.findUnique({ where: { id: sha256(token) }, include: { user: true } });
  if (!session || session.expiresAt <= new Date()) return undefined;
  return { user: session.user, csrfToken: session.csrfToken, sessionId: session.id };
}

export async function requireUser(req: FastifyRequest) {
  const ctx = req.auth ?? (await loadAuth(req));
  if (!ctx) throw new AppError(401, 'UNAUTHENTICATED', 'Please sign in.');
  req.auth = ctx;
}

export function requireRole(...roles: Role[]) {
  return async (req: FastifyRequest) => {
    await requireUser(req);
    if (!roles.includes(req.auth!.user.role)) throw new AppError(403, 'FORBIDDEN', 'You are not allowed to do this.');
  };
}

/** Global hook: CSRF for every non-GET/HEAD except login. */
export async function csrfHook(req: FastifyRequest) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return;
  if (req.method === 'POST' && req.url.split('?')[0] === '/api/auth/login') return;
  const ctx = await loadAuth(req);
  if (!ctx) return; // unauthenticated: requireUser will return 401
  req.auth = ctx;
  const header = req.headers['x-csrf-token'];
  if (typeof header !== 'string' || header !== ctx.csrfToken) {
    throw new AppError(403, 'CSRF', 'Missing or invalid CSRF token.');
  }
}

export const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role.toLowerCase(),
  points: u.points,
  suspendedUntil: u.suspendedUntil ? u.suspendedUntil.toISOString() : null,
});
