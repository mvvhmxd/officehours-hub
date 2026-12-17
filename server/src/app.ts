import Fastify, { type FastifyServerOptions } from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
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
import { signupRoutes } from './auth/signup.js';
import { profileRoutes } from './routes/profile.js';
import { achievementRoutes } from './routes/achievements.js';
import { deviceRoutes } from './routes/devices.js';
import { teamRoutes } from './routes/teams.js';

export async function buildApp(opts: FastifyServerOptions = {}) {
  const app = Fastify({ logger: false, ...opts });
  registerErrorHandler(app);
  await app.register(helmet);
  await app.register(cookie);
  // Pictures only: a 1 MB cap, one file per request (see routes/profile.ts).
  await app.register(multipart, { limits: { fileSize: 1024 * 1024, files: 1, fields: 4 } });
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
      await api.register(signupRoutes);
      await api.register(profileRoutes);
      await api.register(achievementRoutes);
      await api.register(deviceRoutes);
      await api.register(teamRoutes);
    },
    { prefix: '/api' },
  );
  return app;
}
