import type { FastifyPluginAsync } from 'fastify';
import { requireRole } from '../auth/session.js';
import { assertSlotOwner, assertSlotVisible } from '../permissions.js';
import { runAllocation } from '../domain/runAllocation.js';

/** POST /api/slots/:id/allocate (owner only). */
export const allocateRoutes: FastifyPluginAsync = async (app) => {
  app.post<{ Params: { id: string } }>('/slots/:id/allocate', { preHandler: requireRole('TA', 'PROFESSOR') }, async (req) => {
    const user = req.auth!.user;
    const slot = await assertSlotVisible(user, req.params.id); // 404 when not visible
    assertSlotOwner(user, slot); // 403 when visible but not owned
    const { allocated, waitlisted } = await runAllocation(slot.id);
    return { allocated, waitlisted };
  });
};
