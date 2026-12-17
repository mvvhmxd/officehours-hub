import { randomBytes } from 'node:crypto';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { TrustedDevice } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError } from '../errors.js';
import { COOKIE, requireUser, sha256 } from '../auth/session.js';
import { isProd } from '../config.js';
import { deviceLabel } from '../domain/credentials.js';

/**
 * Trusted devices — docs/API-ADDITIONS.md §3.
 *
 * "after verifying authority asm this device to be logged in 3 months" and "each account
 * can have 2 devices logged". Which browser is the current one is decided by a cookie the
 * server issued, not by anything the client says about itself, and the label is derived
 * from the user agent here for the same reason.
 */

export const DEVICE_COOKIE = 'ohh_device';
export const MAX_TRUSTED_DEVICES = 2;
export const TRUST_DAYS = 90;
const TRUST_MS = TRUST_DAYS * 24 * 60 * 60 * 1000;

const view = (d: TrustedDevice, currentHash: string | null) => ({
  id: d.id,
  label: d.label,
  trustedAt: d.trustedAt.toISOString(),
  expiresAt: d.expiresAt.toISOString(),
  isCurrent: currentHash !== null && d.tokenHash === currentHash,
});

const currentHash = (req: FastifyRequest) => {
  const token = req.cookies[DEVICE_COOKIE];
  return token ? sha256(token) : null;
};

/** Live devices only: an expired trust is over, whether or not the row is still there. */
async function liveDevices(userId: string) {
  return prisma.trustedDevice.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { trustedAt: 'asc' },
  });
}

export interface TrustOutcome {
  ok: boolean;
  device?: TrustedDevice;
  live: TrustedDevice[];
}

/**
 * Trust the browser this request came from. Idempotent: a browser that is already trusted
 * stays one device, and its 90 days are not quietly extended. `ok: false` means the account
 * is already at its two.
 */
export async function trustThisDevice(req: FastifyRequest, reply: FastifyReply, userId: string): Promise<TrustOutcome> {
  const live = await liveDevices(userId);
  const hash = currentHash(req);
  const already = hash ? live.find((d) => d.tokenHash === hash) : undefined;
  if (already) return { ok: true, device: already, live };
  if (live.length >= MAX_TRUSTED_DEVICES) return { ok: false, live };

  const token = randomBytes(32).toString('hex');
  const now = new Date();
  const device = await prisma.trustedDevice.create({
    data: {
      userId,
      label: deviceLabel(req.headers['user-agent']),
      tokenHash: sha256(token),
      trustedAt: now,
      expiresAt: new Date(now.getTime() + TRUST_MS),
    },
  });
  reply.setCookie(DEVICE_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd(),
    path: '/',
    maxAge: TRUST_MS / 1000,
  });
  return { ok: true, device, live: [...live, device] };
}

export const deviceRoutes: FastifyPluginAsync = async (app) => {
  const authed = { preHandler: requireUser };

  app.get('/me/devices', authed, async (req) => {
    const devices = await liveDevices(req.auth!.user.id);
    const hash = currentHash(req);
    return { items: devices.map((d) => view(d, hash)), max: MAX_TRUSTED_DEVICES, trustDays: TRUST_DAYS };
  });

  app.post('/me/devices', authed, async (req, reply) => {
    const outcome = await trustThisDevice(req, reply, req.auth!.user.id);
    if (!outcome.ok) {
      throw new AppError(
        409,
        'DEVICE_LIMIT',
        `This account already trusts ${MAX_TRUSTED_DEVICES} devices. Remove one, then trust this browser.`,
      );
    }
    // Whatever it was before, the browser holding the fresh cookie is the current device.
    return reply.status(201).send(view(outcome.device!, outcome.device!.tokenHash));
  });

  /** Revoking the current device ends that session: the trust and the sign-in go together. */
  app.delete<{ Params: { id: string } }>('/me/devices/:id', authed, async (req, reply) => {
    const me = req.auth!.user;
    const device = await prisma.trustedDevice.findFirst({ where: { id: req.params.id, userId: me.id } });
    if (!device) throw new AppError(404, 'NOT_FOUND', 'Device not found.');
    const isCurrent = device.tokenHash === currentHash(req);
    await prisma.trustedDevice.delete({ where: { id: device.id } });
    if (isCurrent) {
      // Revoking this browser's own trust ends its sign-in; revoking another one does not
      // touch this browser, so its cookie stays.
      reply.clearCookie(DEVICE_COOKIE, { path: '/' });
      await prisma.session.deleteMany({ where: { id: req.auth!.sessionId } });
      reply.clearCookie(COOKIE, { path: '/' });
    }
    return reply.status(204).send();
  });
};
