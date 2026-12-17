import type { FastifyPluginAsync } from 'fastify';
import { prisma } from '../db.js';
import { requireRole } from '../auth/session.js';

export const meRoutes: FastifyPluginAsync = async (app) => {
  app.get('/me/points', { preHandler: requireRole('STUDENT') }, async (req) => {
    const user = req.auth!.user;
    const entries = await prisma.pointsEntry.findMany({
      where: { studentId: user.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return {
      balance: user.points,
      suspendedUntil: user.suspendedUntil ? user.suspendedUntil.toISOString() : null,
      history: entries.map((e) => ({
        id: e.id,
        reason: e.reason.toLowerCase(),
        requestedDelta: e.requestedDelta,
        appliedDelta: e.appliedDelta,
        balanceAfter: e.balanceAfter,
        bookingId: e.bookingId,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  });
};
