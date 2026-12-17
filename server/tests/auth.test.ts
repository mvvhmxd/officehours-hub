import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { api, login, makeApp, resetDb, email } from './helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

describe('health', () => {
  it('returns ok', async () => {
    const res = await api(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });
});

describe('auth', () => {
  it('logs in and sets an HttpOnly cookie', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('s.ali'), password: 'Demo!2026' } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.user).toMatchObject({ email: email('s.ali'), role: 'student', points: 10 });
    expect(body.user.passwordHash).toBeUndefined();
    expect(typeof body.csrfToken).toBe('string');
    const c = res.cookies.find((x) => x.name === 'ohh_session')!;
    expect(c.httpOnly).toBe(true);
    expect(c.sameSite).toBe('Lax');
  });

  it('rejects a bad password with a generic 401', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('s.ali'), password: 'nope' } });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHENTICATED');
    const unknown = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'x@demo.msa.test', password: 'nope' } });
    expect(unknown.json()).toEqual(res.json());
  });

  it('locks the account after 5 failures (429), even with the right password', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('s.mona'), password: 'bad' } });
      expect(r.statusCode).toBe(401);
    }
    const locked = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('s.mona'), password: 'Demo!2026' } });
    expect(locked.statusCode).toBe(429);
    expect(locked.json().error.code).toBe('RATE_LIMITED');
  });

  it('validates the login body (400 VALIDATION_ERROR with fields)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: '' } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
    expect(res.json().error.fields.password).toBeTruthy();
  });

  it('GET /me requires auth and returns the user', async () => {
    expect((await api(app).get('/api/auth/me')).statusCode).toBe(401);
    const a = await login(app, 's.youssef');
    const res = await api(app, a).get('/api/auth/me');
    expect(res.statusCode).toBe(200);
    expect(res.json().user.points).toBe(3);
    expect(res.json().user.suspendedUntil).toBeTruthy();
    expect(res.json().csrfToken).toBe(a.csrfToken);
  });

  it('logout returns 204 and invalidates the session', async () => {
    const a = await login(app, 's.ali');
    expect((await api(app, a).post('/api/auth/logout')).statusCode).toBe(204);
    expect((await api(app, a).get('/api/auth/me')).statusCode).toBe(401);
  });

  it('rejects a state-changing request without the CSRF header', async () => {
    const a = await login(app, 's.ali');
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie: a.cookie } });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('CSRF');
    const wrong = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie: a.cookie, 'x-csrf-token': 'wrong' } });
    expect(wrong.statusCode).toBe(403);
  });

  it('GET /courses lists courses in scope', async () => {
    const s = await login(app, 's.ali');
    expect((await api(app, s).get('/api/courses')).json().map((c: { code: string }) => c.code)).toEqual(['CSE362c']);
    const p = await login(app, 'prof.nadia');
    expect((await api(app, p).get('/api/courses')).json().map((c: { code: string }) => c.code)).toEqual(['CSE341', 'CSE362c']);
  });

  it('unknown errors do not leak details', async () => {
    const res = await api(app).get('/api/nope');
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });
});
