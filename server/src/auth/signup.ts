import { randomInt } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import type { Role } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { createSession, publicUser, sha256 } from './session.js';
import { sendMail } from '../mail.js';
import {
  SIGNUP_CODE_TTL_MS, SIGNUP_MAX_ATTEMPTS, emailProblem, passwordProblem, universityIdProblem,
} from '../domain/credentials.js';
import { trustThisDevice } from '../routes/devices.js';

/**
 * Sign-up — docs/API-ADDITIONS.md §5. Email → six-digit code → ID and password.
 *
 * `start` always answers 202, whether or not the address already has an account, so the
 * endpoint cannot be used to find out who is registered. Everything the client checks
 * before submitting is checked again here; `domain/credentials.ts` holds those rules.
 */

const ROLES = ['student', 'ta', 'professor'] as const;
const toRole = (r: (typeof ROLES)[number]) => r.toUpperCase() as Role;

const startBody = z.object({
  email: z.string().max(200),
  role: z.enum(ROLES, { message: 'Pick student, TA or professor.' }),
}).strip();

const verifyBody = z.object({
  email: z.string().max(200),
  code: z.string().trim().regex(/^\d{6}$/, 'The code is six digits.'),
}).strip();

const completeBody = z.object({
  email: z.string().max(200),
  code: z.string().trim().regex(/^\d{6}$/, 'The code is six digits.'),
  universityId: z.string().max(32),
  password: z.string().max(200),
  displayName: z.string().trim().max(80).optional(),
  trustDevice: z.boolean().default(false),
}).strip();

const field = (name: string, message: string) => {
  throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', { [name]: message });
};

const normalize = (email: string) => email.trim().toLowerCase();
const makeCode = () => String(randomInt(100000, 1000000));

/** The pending record for an address, or 400 — never a hint about which of the two it was. */
async function pendingFor(email: string, code: string) {
  const pending = await prisma.pendingSignup.findUnique({ where: { email } });
  const wrong = () => new AppError(400, 'BAD_CODE', 'That code is wrong or has expired. Ask for a new one.');
  if (!pending) throw wrong();
  if (pending.expiresAt <= new Date()) throw wrong();
  if (pending.attempts >= SIGNUP_MAX_ATTEMPTS) {
    throw new AppError(429, 'RATE_LIMITED', 'Too many tries. Ask for a new code.');
  }
  if (pending.codeHash !== sha256(code)) {
    await prisma.pendingSignup.update({ where: { id: pending.id }, data: { attempts: { increment: 1 } } });
    throw wrong();
  }
  return pending;
}

export const signupRoutes: FastifyPluginAsync = async (app) => {
  app.post('/auth/signup/start', async (req, reply) => {
    const parsed = startBody.parse(req.body);
    const email = normalize(parsed.email);
    const problem = emailProblem(email);
    // A malformed or personal address is a mistake the person can fix, so it is told to
    // them. Whether the address is already taken is not.
    if (problem) field('email', problem);

    const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!taken) {
      const code = makeCode();
      const data = {
        role: toRole(parsed.role),
        codeHash: sha256(code),
        expiresAt: new Date(Date.now() + SIGNUP_CODE_TTL_MS),
        attempts: 0,
        verifiedAt: null,
      };
      await prisma.pendingSignup.upsert({ where: { email }, create: { email, ...data }, update: data });
      await sendMail({
        to: email,
        subject: 'Your OfficeHours Hub code',
        text: `Your code is ${code}. It expires in ${Math.round(SIGNUP_CODE_TTL_MS / 60000)} minutes.`,
      });
    }
    return reply.status(202).send({ ok: true });
  });

  app.post('/auth/signup/verify', async (req) => {
    const parsed = verifyBody.parse(req.body);
    const email = normalize(parsed.email);
    const pending = await pendingFor(email, parsed.code);
    await prisma.pendingSignup.update({
      where: { id: pending.id },
      data: { verifiedAt: pending.verifiedAt ?? new Date(), attempts: 0 },
    });
    return { ok: true, role: pending.role.toLowerCase() };
  });

  app.post('/auth/signup/complete', async (req, reply) => {
    const parsed = completeBody.parse(req.body);
    const email = normalize(parsed.email);
    const pending = await pendingFor(email, parsed.code);
    if (!pending.verifiedAt) throw new AppError(409, 'NOT_VERIFIED', 'Confirm the emailed code first.');

    const universityId = parsed.universityId.trim();
    const idProblem = universityIdProblem(universityId);
    if (idProblem) field('universityId', idProblem);
    const pwProblem = passwordProblem(parsed.password);
    if (pwProblem) field('password', pwProblem);

    const [takenEmail, takenId] = await Promise.all([
      prisma.user.findUnique({ where: { email }, select: { id: true } }),
      prisma.user.findUnique({ where: { universityId }, select: { id: true } }),
    ]);
    if (takenEmail) {
      // Only reachable by someone holding the code mailed to this address, so it is their
      // own account they are being told about.
      throw new AppError(409, 'EMAIL_TAKEN', 'That address already has an account. Sign in instead.');
    }
    if (takenId) field('universityId', 'That university ID is already registered.');

    const user = await prisma.user.create({
      data: {
        email,
        universityId,
        name: parsed.displayName?.trim() || email.split('@')[0]!,
        role: pending.role,
        passwordHash: await bcrypt.hash(parsed.password, 10),
      },
    });
    await prisma.pendingSignup.delete({ where: { id: pending.id } });

    const csrfToken = await createSession(reply, user.id);
    let deviceTrusted = false;
    if (parsed.trustDevice) {
      const outcome = await trustThisDevice(req, reply, user.id);
      deviceTrusted = outcome.ok;
    }
    return reply.status(201).send({ user: publicUser(user), csrfToken, deviceTrusted });
  });
};
