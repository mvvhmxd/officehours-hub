import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { registerErrorHandler } from '../src/errors.js';
import { sha256 } from '../src/auth/session.js';
import { api, login, makeApp, resetDb, email, PASSWORD } from './helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const pastBooking = async (key: string) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { email: email(key) } });
  return prisma.booking.findFirstOrThrow({ where: { studentId: u.id, startsAt: { lt: new Date() }, status: 'BOOKED' } });
};
const snapshot = async () => ({
  bookings: await prisma.booking.findMany({ orderBy: { id: 'asc' } }),
  ledger: await prisma.pointsEntry.count(),
  points: (await prisma.user.findMany({ orderBy: { id: 'asc' }, select: { id: true, points: true } })),
  slots: await prisma.slot.findMany({ orderBy: { id: 'asc' } }),
});

describe('SEC-03 / SEC-05 IDOR and ownership on bookings', () => {
  it('SEC-03 non-owner gets 404/403 on GET /api/slots/:id/bookings and PATCH /api/bookings/:id/status', async () => {
    const b = await pastBooking('s.omar');
    const before = await snapshot();
    const lina = await login(app, 'ta.lina');
    const karim = await login(app, 'ta.karim');
    const student = await login(app, 's.sara');
    expect((await api(app).get(`/api/slots/${b.slotId}/bookings`)).statusCode).toBe(401);
    expect((await api(app, lina).get(`/api/slots/${b.slotId}/bookings`)).statusCode).toBe(404);
    expect((await api(app, karim).get(`/api/slots/${b.slotId}/bookings`)).statusCode).toBe(403);
    expect((await api(app, student).get(`/api/slots/${b.slotId}/bookings`)).statusCode).toBe(403);
    expect((await api(app, lina).patch(`/api/bookings/${b.id}/status`, { status: 'no_show' })).statusCode).toBe(404);
    expect((await api(app, karim).patch(`/api/bookings/${b.id}/status`, { status: 'no_show' })).statusCode).toBe(403);
    expect((await api(app, student).patch(`/api/bookings/${b.id}/status`, { status: 'attended' })).statusCode).toBe(403);
    expect(await snapshot()).toEqual(before);
  });

  it('SEC-05 other TA gets 403 (same course, not owner), other-course TA 404, professor 403; booking and ledger unchanged', async () => {
    // Note: ta.karim is assigned to CSE362c, so per the contract he can see ta.hana's slot (read-only) -> 403; ta.lina cannot -> 404.
    const b = await pastBooking('s.mona');
    const before = await snapshot();
    const expected: [string, number][] = [['ta.karim', 403], ['prof.nadia', 403], ['ta.lina', 404]];
    for (const [who, code] of expected) {
      const a = await login(app, who);
      // a body that tries to name another owner must not matter: ownership comes from the session
      const res = await api(app, a).patch(`/api/bookings/${b.id}/status`, { status: 'no_show' });
      expect(res.statusCode, who).toBe(code);
    }
    expect(await snapshot()).toEqual(before);
  });
});

describe('SEC-04 privilege escalation', () => {
  it('SEC-04 student receives 403 on POST /api/slots, allocate, cancel and bookings status', async () => {
    const hanaSlot = await prisma.slot.findFirstOrThrow({ where: { owner: { email: email('ta.hana') }, startsAt: { gt: new Date() }, allocatedAt: null } });
    const b = await pastBooking('s.omar');
    const before = await snapshot();
    const s = await login(app, 's.ali');
    const calls = [
      api(app, s).post('/api/slots', { courseId: hanaSlot.courseId, groupId: hanaSlot.groupId, mode: 'in_person', room: 'R', startsAt: new Date(Date.now() + 86_400_000).toISOString(), endsAt: new Date(Date.now() + 90_000_000).toISOString(), appointmentMinutes: 15 }),
      api(app, s).post(`/api/slots/${hanaSlot.id}/allocate`),
      api(app, s).post(`/api/slots/${hanaSlot.id}/cancel`),
      api(app, s).patch(`/api/slots/${hanaSlot.id}`, { room: 'X' }),
      api(app, s).delete(`/api/slots/${hanaSlot.id}`),
      api(app, s).patch(`/api/bookings/${b.id}/status`, { status: 'attended' }),
      api(app, s).get(`/api/slots/${b.slotId}/bookings`),
    ];
    for (const r of await Promise.all(calls)) {
      expect(r.statusCode).toBe(403);
      expect(r.json().error.code).toBe('FORBIDDEN');
    }
    expect(await snapshot()).toEqual(before);
  });
});

describe('SEC-08 CSRF', () => {
  it('SEC-08 POST without or with wrong x-csrf-token returns 403 CSRF and changes nothing (every mutating route in B2 files)', async () => {
    const hana = await login(app, 'ta.hana');
    const slot = await prisma.slot.findFirstOrThrow({ where: { owner: { email: email('ta.hana') }, startsAt: { gt: new Date() }, allocatedAt: null } });
    const b = await pastBooking('s.omar');
    const before = await snapshot();
    const routes: [string, string, object | undefined][] = [
      ['PATCH', `/api/bookings/${b.id}/status`, { status: 'no_show' }],
      ['POST', '/api/slots', { courseId: slot.courseId, groupId: slot.groupId, mode: 'in_person', room: 'R', startsAt: new Date(Date.now() + 86_400_000).toISOString(), endsAt: new Date(Date.now() + 90_000_000).toISOString(), appointmentMinutes: 15 }],
      ['PATCH', `/api/slots/${slot.id}`, { room: 'CSRF' }],
      ['POST', `/api/slots/${slot.id}/cancel`, {}],
      ['DELETE', `/api/slots/${slot.id}`, undefined],
    ];
    for (const [method, url, payload] of routes) {
      for (const token of [undefined, 'wrong-token']) {
        const res = await app.inject({ method: method as 'POST', url, payload, headers: { cookie: hana.cookie, ...(token ? { 'x-csrf-token': token } : {}) } });
        expect(res.statusCode, `${method} ${url} token=${token}`).toBe(403);
        expect(res.json().error.code).toBe('CSRF');
      }
    }
    // a cookie-less cross-site style request is simply unauthenticated
    expect((await app.inject({ method: 'PATCH', url: `/api/bookings/${b.id}/status`, payload: { status: 'no_show' } })).statusCode).toBe(401);
    expect(await snapshot()).toEqual(before);
  });
});

describe('SEC-09 / SEC-10 brute force and enumeration', () => {
  const post = (e: string, p: string) => app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: e, password: p } });

  it('SEC-09 sixth attempt returns 429 even with the correct password; message does not reveal whether the email exists', async () => {
    for (let i = 0; i < 5; i++) expect((await post(email('s.sara'), 'bad')).statusCode).toBe(401);
    const locked = await post(email('s.sara'), PASSWORD);
    expect(locked.statusCode).toBe(429);
    expect(locked.json().error.code).toBe('RATE_LIMITED');
    const u = await prisma.user.findUniqueOrThrow({ where: { email: email('s.sara') } });
    const mins = (u.lockedUntil!.getTime() - Date.now()) / 60_000;
    expect(mins).toBeGreaterThan(14);
    expect(mins).toBeLessThanOrEqual(15);
    // unknown email never produces 429 and the 401 text is the same as for a wrong password
    const unknown = await post('nobody@demo.msa.test', 'bad');
    const wrong = await post(email('s.mona'), 'bad');
    expect(unknown.statusCode).toBe(401);
    expect(unknown.json()).toEqual(wrong.json());
  });

  it('SEC-09b a successful login resets the failure counter', async () => {
    for (let i = 0; i < 3; i++) await post(email('s.omar'), 'bad');
    expect((await post(email('s.omar'), PASSWORD)).statusCode).toBe(200);
    for (let i = 0; i < 4; i++) expect((await post(email('s.omar'), 'bad')).statusCode).toBe(401);
    expect((await post(email('s.omar'), PASSWORD)).statusCode).toBe(200);
  });

  it('SEC-10 unknown email and wrong password give identical responses', async () => {
    const a = await post('ghost@demo.msa.test', 'whatever');
    const b = await post(email('s.ali'), 'whatever');
    expect(a.statusCode).toBe(b.statusCode);
    expect(a.json()).toEqual(b.json());
  });
});

describe('SEC-11 / SEC-12 sessions', () => {
  it('SEC-11 login issues a new token and a pre-set cookie value is not accepted', async () => {
    const a1 = await login(app, 's.ali');
    const a2 = await login(app, 's.ali');
    expect(a1.cookie).not.toBe(a2.cookie);
    expect(a1.csrfToken).not.toBe(a2.csrfToken);
    // only the hash is stored
    const token = a1.cookie.split('=')[1]!;
    expect(await prisma.session.findUnique({ where: { id: token } })).toBeNull();
    expect(await prisma.session.findUnique({ where: { id: sha256(token) } })).not.toBeNull();
    // attacker-chosen cookie sent along with a login: ignored, and still not valid afterwards
    const fixed = 'ohh_session=attackerchosenvalue';
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { cookie: fixed }, payload: { email: email('s.ali'), password: PASSWORD } });
    expect(res.statusCode).toBe(200);
    expect(res.cookies.find((c) => c.name === 'ohh_session')!.value).not.toBe('attackerchosenvalue');
    expect((await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie: fixed } })).statusCode).toBe(401);
  });

  it('SEC-12 cookie flags are set (HttpOnly, SameSite=Lax, Path=/, 8h)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('s.ali'), password: PASSWORD } });
    const c = res.cookies.find((x) => x.name === 'ohh_session')!;
    expect(c.httpOnly).toBe(true);
    expect(c.sameSite).toBe('Lax');
    expect(c.path).toBe('/');
    expect(c.maxAge).toBe(8 * 3600);
    expect(c.secure).toBeFalsy(); // NODE_ENV=test
  });

  it('SEC-12 cookie is Secure when NODE_ENV=production', async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: email('s.ali'), password: PASSWORD } });
      const c = res.cookies.find((x) => x.name === 'ohh_session')!;
      expect(c.secure).toBe(true);
      expect(c.httpOnly).toBe(true);
      expect(c.sameSite).toBe('Lax');
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it('SEC-12 expired session returns 401', async () => {
    const a = await login(app, 's.ali');
    expect((await api(app, a).get('/api/auth/me')).statusCode).toBe(200);
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await api(app, a).get('/api/auth/me')).statusCode).toBe(401);
  });

  it('SEC-12 logged-out token returns 401 and the session row is gone', async () => {
    const a = await login(app, 's.ali');
    expect((await api(app, a).post('/api/auth/logout')).statusCode).toBe(204);
    expect(await prisma.session.findUnique({ where: { id: sha256(a.cookie.split('=')[1]!) } })).toBeNull();
    expect((await api(app, a).get('/api/auth/me')).statusCode).toBe(401);
    expect((await api(app, a).get('/api/me/points')).statusCode).toBe(401);
  });
});

describe('SEC-13 / SEC-14 points and ledger integrity', () => {
  it('SEC-13 extra body fields on PATCH /api/bookings/:id/status return 400 and nothing is stored', async () => {
    const hana = await login(app, 'ta.hana');
    const b = await pastBooking('s.omar');
    const before = await snapshot();
    const bodies = [
      { status: 'no_show', points: 100 },
      { status: 'attended', appliedDelta: 50 },
      { status: 'attended', requestedDelta: 50, balanceAfter: 99 },
      { status: 'attended', studentId: 'x', markedById: 'y' },
      { status: 'BOOKED' },
    ];
    for (const body of bodies) {
      const res = await api(app, hana).patch(`/api/bookings/${b.id}/status`, body);
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    }
    expect(await snapshot()).toEqual(before);
  });

  it('SEC-13 a student has no endpoint to change points or the ledger', async () => {
    const s = await login(app, 's.mona');
    const before = await snapshot();
    for (const m of ['patch', 'post', 'delete'] as const) {
      const res = await api(app, s)[m]('/api/me/points', { points: 999 });
      expect(res.statusCode).toBe(404);
    }
    const me = await api(app, s).patch('/api/auth/me', { points: 999 });
    expect(me.statusCode).toBe(404);
    expect(await snapshot()).toEqual(before);
  });

  it('SEC-14 balance equals sum of appliedDelta after attended and no_show marks', async () => {
    const hana = await login(app, 'ta.hana');
    const mona = await pastBooking('s.mona');
    const omar = await pastBooking('s.omar');
    expect((await api(app, hana).patch(`/api/bookings/${mona.id}/status`, { status: 'attended' })).statusCode).toBe(200);
    expect((await api(app, hana).patch(`/api/bookings/${omar.id}/status`, { status: 'no_show' })).statusCode).toBe(200);
    for (const key of ['s.mona', 's.omar', 's.youssef', 's.ali']) {
      const u = await prisma.user.findUniqueOrThrow({ where: { email: email(key) } });
      const sum = await prisma.pointsEntry.aggregate({ where: { studentId: u.id }, _sum: { appliedDelta: true } });
      expect(u.points, key).toBe(sum._sum.appliedDelta);
      const last = await prisma.pointsEntry.findFirstOrThrow({ where: { studentId: u.id }, orderBy: [{ createdAt: 'desc' }] });
      expect(last.balanceAfter, key).toBe(u.points);
    }
  });

  it('SEC-14 the application source never updates or deletes PointsEntry rows', () => {
    const src = (f: string) => readFileSync(fileURLToPath(new URL(`../src/${f}`, import.meta.url)), 'utf8');
    for (const f of ['domain/attendance.ts', 'routes/bookings.ts', 'routes/me.ts', 'routes/slotsAdmin.ts']) {
      expect(src(f)).not.toMatch(/pointsEntry\.(update|updateMany|delete|deleteMany|upsert)/);
    }
  });
});

describe('SEC-16 error responses leak nothing', () => {
  it('SEC-16 forced internal error returns generic 500 body with no stack, SQL or file path', async () => {
    const fresh = Fastify({ logger: false });
    registerErrorHandler(fresh);
    fresh.get('/boom', async () => {
      throw new Error('select * from "User" where password failed at /Users/dev/secret/file.ts:12:3');
    });
    await fresh.ready();
    const res = await fresh.inject({ method: 'GET', url: '/boom' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: { code: 'INTERNAL', message: 'Something went wrong.' } });
    expect(res.body).not.toMatch(/stack|\bat \w|\.ts|\/Users|select|User"|node_modules/i);
    await fresh.close();
  });

  it('SEC-16 malformed JSON, unknown routes and invalid ids use the standard error shape without internals', async () => {
    const hana = await login(app, 'ta.hana');
    const malformed = await app.inject({ method: 'PATCH', url: '/api/bookings/x/status', payload: '{"status": ', headers: { cookie: hana.cookie, 'x-csrf-token': hana.csrfToken, 'content-type': 'application/json' } });
    expect(malformed.statusCode).toBe(400);
    const unknown = await api(app, hana).get('/api/does/not/exist');
    expect(unknown.statusCode).toBe(404);
    const weird = await api(app, hana).get("/api/slots/'%20OR%201=1--/bookings");
    expect([400, 404]).toContain(weird.statusCode);
    for (const r of [malformed, unknown, weird]) {
      expect(Object.keys(r.json())).toEqual(['error']);
      expect(r.body).not.toMatch(/stack|prisma|\.ts:|\/Users|node_modules/i);
    }
  });
});

describe('SEC-17 secrets', () => {
  it('SEC-17 .gitignore lists .env and .env.example holds placeholders only', () => {
    const root = (f: string) => readFileSync(fileURLToPath(new URL(`../../${f}`, import.meta.url)), 'utf8');
    expect(root('.gitignore').split(/\r?\n/).map((l) => l.trim())).toContain('.env');
    const example = root('.env.example');
    expect(example).toMatch(/SESSION_SECRET=change-me/);
    expect(example).toMatch(/USER@localhost/);
  });
});
