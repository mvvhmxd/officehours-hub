import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { api, login, makeApp, resetDb, email, type Auth } from './helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

async function pastSlot() {
  const hana = await prisma.user.findUniqueOrThrow({ where: { email: email('ta.hana') } });
  return prisma.slot.findFirstOrThrow({ where: { ownerId: hana.id, startsAt: { lt: new Date() }, bookings: { some: { status: 'BOOKED' } } } });
}
async function bookingOf(key: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { email: email(key) } });
  const slot = await pastSlot();
  return prisma.booking.findFirstOrThrow({ where: { slotId: slot.id, studentId: u.id } });
}
const pts = async (key: string) => (await prisma.user.findUniqueOrThrow({ where: { email: email(key) } })).points;
const entries = (bookingId: string) => prisma.pointsEntry.findMany({ where: { bookingId } });

/** Creates an ended, BOOKED appointment for `key` on a new past slot owned by ta.hana; returns the booking id. */
async function makeEndedBooking(key: string, opts: { points?: number; future?: boolean } = {}) {
  const hana = await prisma.user.findUniqueOrThrow({ where: { email: email('ta.hana') } });
  const student = await prisma.user.findUniqueOrThrow({ where: { email: email(key) } });
  if (opts.points !== undefined) await prisma.user.update({ where: { id: student.id }, data: { points: opts.points, suspendedUntil: null } });
  const tmpl = await pastSlot();
  const start = opts.future ? new Date(Date.now() + 2 * 86_400_000) : new Date(Date.now() - 2 * 86_400_000);
  const slot = await prisma.slot.create({
    data: { ownerId: hana.id, courseId: tmpl.courseId, groupId: tmpl.groupId, mode: 'IN_PERSON', room: 'X1', startsAt: start, endsAt: new Date(start.getTime() + 15 * 60_000), allocatedAt: new Date(start.getTime() - 7 * 3600_000) },
  });
  const req = await prisma.request.create({
    data: { slotId: slot.id, studentId: student.id, priority: 'GREEN', reason: 'Need help.', status: 'ALLOCATED', score: 20, scoreBreakdown: [] },
  });
  const b = await prisma.booking.create({ data: { requestId: req.id, slotId: slot.id, studentId: student.id, startsAt: start, endsAt: new Date(start.getTime() + 15 * 60_000) } });
  return b.id;
}

describe('J3 attendance', () => {
  let hana: Auth;
  beforeEach(async () => { hana = await login(app, 'ta.hana'); });

  it('lists bookings of the owned slot ordered by score with student details', async () => {
    const slot = await pastSlot();
    // make omar outrank mona to prove ordering by score, not by time
    const omar = await bookingOf('s.omar');
    await prisma.request.update({ where: { id: omar.requestId }, data: { score: 90 } });
    const res = await api(app, hana).get(`/api/slots/${slot.id}/bookings`);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.bookings.map((b: { student: { name: string } }) => b.student.name)).toEqual(['Omar Khaled', 'Mona Ezzat']);
    expect(body.bookings[0]).toMatchObject({ priority: 'red', isGroup: false, status: 'booked', score: 90 });
    expect(body.bookings[0].reason).toBeTruthy();
    expect(body.bookings[0].startsAt).toBeTruthy();
    expect(body.waitlist).toEqual([]);
  });

  it('PATCH attended: booking ATTENDED, ledger requested +1 applied 0 at the cap', async () => {
    const b = await bookingOf('s.mona');
    const res = await api(app, hana).patch(`/api/bookings/${b.id}/status`, { status: 'attended', note: 'Good session' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: b.id, status: 'attended', note: 'Good session' });
    const db = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect(db.status).toBe('ATTENDED');
    expect(db.markedAt).not.toBeNull();
    const e = await entries(b.id);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ requestedDelta: 1, appliedDelta: 0, balanceAfter: 10, reason: 'ATTENDED' });
    expect(await pts('s.mona')).toBe(10);
  });

  it('attended below the cap adds exactly +1', async () => {
    const id = await makeEndedBooking('s.sara', { points: 8 });
    expect((await api(app, hana).patch(`/api/bookings/${id}/status`, { status: 'attended' })).statusCode).toBe(200);
    expect((await entries(id))[0]).toMatchObject({ requestedDelta: 1, appliedDelta: 1, balanceAfter: 9 });
    expect(await pts('s.sara')).toBe(9);
  });

  it('PATCH no_show: -3 in ledger and User.points drops by exactly 3', async () => {
    const b = await bookingOf('s.omar');
    const before = await pts('s.omar');
    const res = await api(app, hana).patch(`/api/bookings/${b.id}/status`, { status: 'no_show' });
    expect(res.statusCode).toBe(200);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('NO_SHOW');
    const e = await entries(b.id);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ requestedDelta: -3, appliedDelta: -3, reason: 'NO_SHOW', balanceAfter: before - 3 });
    expect(await pts('s.omar')).toBe(before - 3);
  });

  it('non-owner of the same course (ta.karim) gets 403 and nothing changes', async () => {
    const karim = await login(app, 'ta.karim');
    const b = await bookingOf('s.omar');
    const before = await pts('s.omar');
    const res = await api(app, karim).patch(`/api/bookings/${b.id}/status`, { status: 'no_show' });
    expect(res.statusCode).toBe(403);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('BOOKED');
    expect(await entries(b.id)).toHaveLength(0);
    expect(await pts('s.omar')).toBe(before);
    expect((await api(app, karim).get(`/api/slots/${b.slotId}/bookings`)).statusCode).toBe(403);
  });

  it('staff of another course (ta.lina) gets 404 and nothing changes', async () => {
    const lina = await login(app, 'ta.lina');
    const b = await bookingOf('s.omar');
    const res = await api(app, lina).patch(`/api/bookings/${b.id}/status`, { status: 'no_show' });
    expect(res.statusCode).toBe(404);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('BOOKED');
    expect(await entries(b.id)).toHaveLength(0);
    expect((await api(app, lina).get(`/api/slots/${b.slotId}/bookings`)).statusCode).toBe(404);
  });

  it('a student (even the booked one) cannot mark attendance', async () => {
    const omar = await login(app, 's.omar');
    const b = await bookingOf('s.omar');
    const res = await api(app, omar).patch(`/api/bookings/${b.id}/status`, { status: 'attended' });
    expect([403, 404]).toContain(res.statusCode);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('BOOKED');
    expect(await entries(b.id)).toHaveLength(0);
    expect((await api(app, omar).get(`/api/slots/${b.slotId}/bookings`)).statusCode).toBe(403);
  });

  it('marking a booking that has not ended yet returns 400 TOO_EARLY and changes nothing', async () => {
    const id = await makeEndedBooking('s.sara', { future: true });
    const res = await api(app, hana).patch(`/api/bookings/${id}/status`, { status: 'no_show' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('TOO_EARLY');
    expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe('BOOKED');
    expect(await entries(id)).toHaveLength(0);
    expect(await pts('s.sara')).toBe(10);
  });

  it('marking the same booking again returns 409 ALREADY_MARKED and changes nothing', async () => {
    const b = await bookingOf('s.omar');
    expect((await api(app, hana).patch(`/api/bookings/${b.id}/status`, { status: 'no_show' })).statusCode).toBe(200);
    const again = await api(app, hana).patch(`/api/bookings/${b.id}/status`, { status: 'attended' });
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe('ALREADY_MARKED');
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('NO_SHOW');
    expect(await entries(b.id)).toHaveLength(1);
    expect(await pts('s.omar')).toBe(7);
  });

  it('validation: bad status and extra fields return 400; unknown booking 404', async () => {
    const b = await bookingOf('s.omar');
    for (const body of [{ status: 'present' }, {}, { status: 'attended', note: 'x'.repeat(501) }, { status: 'attended', points: 99 }]) {
      const r = await api(app, hana).patch(`/api/bookings/${b.id}/status`, body);
      expect(r.statusCode).toBe(400);
      expect(r.json().error.code).toBe('VALIDATION_ERROR');
    }
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('BOOKED');
    expect((await api(app, hana).patch('/api/bookings/nope/status', { status: 'attended' })).statusCode).toBe(404);
  });

  it('suspension: 4 points + no-show -> 1 point and 7 day suspension', async () => {
    const id = await makeEndedBooking('s.sara', { points: 4 });
    const res = await api(app, hana).patch(`/api/bookings/${id}/status`, { status: 'no_show' });
    expect(res.statusCode).toBe(200);
    const u = await prisma.user.findUniqueOrThrow({ where: { email: email('s.sara') } });
    expect(u.points).toBe(1);
    const days = (u.suspendedUntil!.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThan(7.01);
  });

  it('suspension: 3 points + no-show -> 0 points and a long suspension', async () => {
    const id = await makeEndedBooking('s.sara', { points: 3 });
    expect((await api(app, hana).patch(`/api/bookings/${id}/status`, { status: 'no_show' })).statusCode).toBe(200);
    const u = await prisma.user.findUniqueOrThrow({ where: { email: email('s.sara') } });
    expect(u.points).toBe(0);
    expect((u.suspendedUntil!.getTime() - Date.now()) / 86_400_000).toBeGreaterThan(365 * 99);
  });

  it('points never go below 0 (applied delta is clamped)', async () => {
    const id = await makeEndedBooking('s.sara', { points: 2 });
    expect((await api(app, hana).patch(`/api/bookings/${id}/status`, { status: 'no_show' })).statusCode).toBe(200);
    expect((await entries(id))[0]).toMatchObject({ requestedDelta: -3, appliedDelta: -2, balanceAfter: 0 });
  });

  it('ATOMICITY: two concurrent PATCHes on one booking give exactly one 200, one 409, one ledger row', async () => {
    const b = await bookingOf('s.omar');
    const before = await pts('s.omar');
    const [r1, r2] = await Promise.all([
      api(app, hana).patch(`/api/bookings/${b.id}/status`, { status: 'no_show' }),
      api(app, hana).patch(`/api/bookings/${b.id}/status`, { status: 'no_show' }),
    ]);
    expect([r1.statusCode, r2.statusCode].sort()).toEqual([200, 409]);
    expect(await entries(b.id)).toHaveLength(1);
    expect(await pts('s.omar')).toBe(before - 3);
  });
});

describe('GET /api/me/points', () => {
  it('returns balance, suspension and history newest first for a student; staff get 403', async () => {
    const youssef = await login(app, 's.youssef');
    const res = await api(app, youssef).get('/api/me/points');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.balance).toBe(3);
    expect(body.suspendedUntil).toBeTruthy();
    expect(body.history.map((h: { reason: string }) => h.reason)).toEqual(['attended', 'semester_start']);
    expect(body.history[0]).toMatchObject({ requestedDelta: 1, appliedDelta: 1, balanceAfter: 3 });
    const hana = await login(app, 'ta.hana');
    expect((await api(app, hana).get('/api/me/points')).statusCode).toBe(403);
    expect((await api(app).get('/api/me/points')).statusCode).toBe(401);
  });
});
