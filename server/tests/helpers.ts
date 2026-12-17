import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { seed } from '../prisma/seed.js';
import { buildApp } from '../src/app.js';

export const PASSWORD = 'Demo!2026';
export const email = (key: string) => `${key}@demo.msa.test`;

/** Truncates everything and re-seeds the test database. */
export async function resetDb() {
  await seed(prisma);
}

export async function makeApp(): Promise<FastifyInstance> {
  const app = await buildApp();
  await app.ready();
  return app;
}

export interface Auth {
  cookie: string;
  csrfToken: string;
}

export async function login(app: FastifyInstance, key: string, password = PASSWORD): Promise<Auth> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: key.includes('@') ? key : email(key), password },
  });
  if (res.statusCode !== 200) throw new Error(`login failed for ${key}: ${res.statusCode} ${res.body}`);
  const c = res.cookies.find((x) => x.name === 'ohh_session');
  return { cookie: `ohh_session=${c!.value}`, csrfToken: res.json().csrfToken };
}

/** api(app, auth).get/post/patch/delete(url, body?) → inject response; adds cookie + CSRF header. */
export function api(app: FastifyInstance, auth?: Auth) {
  const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT', url: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      payload: payload as object | undefined,
      headers: auth ? { cookie: auth.cookie, 'x-csrf-token': auth.csrfToken } : {},
    });
  return {
    get: (url: string) => call('GET', url),
    post: (url: string, body?: unknown) => call('POST', url, body ?? {}),
    patch: (url: string, body?: unknown) => call('PATCH', url, body ?? {}),
    delete: (url: string) => call('DELETE', url),
    put: (url: string, body?: unknown) => call('PUT', url, body ?? {}),
  };
}
