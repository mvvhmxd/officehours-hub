import Fastify, { type FastifyServerOptions } from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import { registerErrorHandler } from './errors.js';
import { csrfHook } from './auth/session.js';
import { authRoutes } from './auth/routes.js';
import { courseRoutes } from './routes/courses.js';
import { slotRoutes } from './routes/slots.js';
import { requestRoutes } from './routes/requests.js';
import { allocateRoutes } from './routes/allocate.js';
import { slotsAdminRoutes } from './routes/slotsAdmin.js';
import { bookingRoutes } from './routes/bookings.js';
import { meRoutes } from './routes/me.js';
import { matchmakerRoutes } from './routes/matchmaker.js';

export async function buildApp(opts: FastifyServerOptions = {}) {
  const app = Fastify({ logger: false, ...opts });
  registerErrorHandler(app);
  await app.register(helmet);
  await app.register(cookie);
  app.addHook('preHandler', csrfHook);

  await app.register(
    async (api) => {
      api.get('/health', async () => ({ ok: true }));
      await api.register(authRoutes);
      await api.register(courseRoutes);
      await api.register(slotRoutes);
      await api.register(requestRoutes);
      await api.register(allocateRoutes);
      await api.register(slotsAdminRoutes);
      await api.register(bookingRoutes);
      await api.register(meRoutes);
      await api.register(matchmakerRoutes);
    },
    { prefix: '/api' },
  );
  return app;
}
