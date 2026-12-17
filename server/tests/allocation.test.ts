import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { allocate, scoreRequest, type PrevRound } from '../src/domain/allocation.js';
import { api, login, makeApp, resetDb } from './helpers.js';
import { makeSlot, userId } from './slotFactory.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const score = (priority: 'RED' | 'GREEN', previousRounds: PrevRound[] = [], isGroup = false, isRepresentative = false) =>
  scoreRequest({ priority, isGroup, isRepresentative, previousRounds });

describe('scoreRequest (pure)', () => {
  it('base scores: red 50, green 20', () => {
    expect(score('RED')).toEqual({ score: 50, breakdown: [{ rule: 'Red priority', points: 50 }] });
    expect(score('GREEN')).toEqual({ score: 20, breakdown: [{ rule: 'Green priority', points: 20 }] });
  });

  it('red: +30 per consecutive unserved round, capped at +60', () => {
    expect(score('RED', ['WAITLISTED']).score).toBe(80);
    expect(score('RED', ['WAITLISTED', 'WAITLISTED']).score).toBe(110);
    expect(score('RED', ['WAITLISTED', 'WAITLISTED', 'WAITLISTED', 'WAITLISTED']).score).toBe(110); // cap
  });

  it('green: +10 per consecutive unserved round, capped at +20', () => {
    expect(score('GREEN', ['WAITLISTED']).score).toBe(30);
    expect(score('GREEN', ['WAITLISTED', 'WAITLISTED']).score).toBe(40);
    expect(score('GREEN', ['WAITLISTED', 'WAITLISTED', 'WAITLISTED']).score).toBe(40); // cap
  });

  it('served last round: -20; only the most recent round decides, unserved rounds must be consecutive', () => {
    expect(score('RED', ['ALLOCATED']).score).toBe(30);
    expect(score('RED', ['ALLOCATED', 'WAITLISTED', 'WAITLISTED']).score).toBe(30);
    expect(score('RED', ['WAITLISTED', 'ALLOCATED', 'WAITLISTED']).score).toBe(80); // streak broken by the served round
    expect(score('GREEN', ['ALLOCATED']).score).toBe(0);
  });

  it('representative: group +40, personal +10 (only for the representative)', () => {
    expect(score('RED', [], true, true).score).toBe(90);
    expect(score('GREEN', [], false, true).score).toBe(30);
    expect(score('RED', [], false, false).score).toBe(50);
  });

  it('breakdown points always sum to the score', () => {
    const r = score('RED', ['WAITLISTED', 'WAITLISTED', 'WAITLISTED'], true, true);
    expect(r.breakdown.reduce((s, l) => s + l.points, 0)).toBe(r.score);
    expect(r.score).toBe(50 + 60 + 40);
  });
});

describe('allocate (pure)', () => {
  const t0 = new Date('2030-01-07T10:00:00Z');
  const req = (id: string, score: number, minute: number) => ({ id, score, createdAt: new Date(t0.getTime() + minute * 60_000) });

  it('highest scores get consecutive appointment times, the rest are waitlisted with positions', () => {
    const r = allocate([req('d', 30, 0), req('a', 90, 1), req('c', 50, 2), req('b', 80, 3)], 2, t0, 15);
    expect(r.allocated.map((x) => x.id)).toEqual(['a', 'b']);
    expect(r.allocated[0]!.startsAt.toISOString()).toBe('2030-01-07T10:00:00.000Z');
    expect(r.allocated[0]!.endsAt.toISOString()).toBe('2030-01-07T10:15:00.000Z');
    expect(r.allocated[1]!.startsAt.toISOString()).toBe('2030-01-07T10:15:00.000Z');
    expect(r.waitlisted).toEqual([{ id: 'c', score: 50, position: 1 }, { id: 'd', score: 30, position: 2 }]);
  });

  it('ties go to the earlier createdAt', () => {
    const r = allocate([req('late', 50, 9), req('early', 50, 1), req('mid', 50, 5)], 2, t0, 10);
    expect(r.allocated.map((x) => x.id)).toEqual(['early', 'mid']);
    expect(r.waitlisted.map((x) => x.id)).toEqual(['late']);
  });

  it('capacity larger than demand and capacity 0', () => {
    expect(allocate([req('a', 10, 0)], 5, t0, 15)).toMatchObject({ allocated: [{ id: 'a' }], waitlisted: [] });
    const none = allocate([req('a', 10, 0), req('b', 5, 1)], 0, t0, 15);
    expect(none.allocated).toEqual([]);
    expect(none.waitlisted.map((w) => [w.id, w.position])).toEqual([['a', 1], ['b', 2]]);
  });

  it('does not mutate its input', () => {
    const input = [req('a', 1, 0), req('b', 9, 1)];
    allocate(input, 1, t0, 15);
    expect(input.map((x) => x.id)).toEqual(['a', 'b']);
  });
});

async function scenario() {
  const slot = await prisma.slot.findFirstOrThrow({ where: { room: 'C3.101', owner: { email: 'ta.hana@demo.msa.test' } } });
  const rows = await prisma.request.findMany({ where: { slotId: slot.id }, include: { student: true } });
  return { slot, byName: (key: string) => rows.find((r) => r.student.email === `${key}@demo.msa.test`)! };
}

describe('BUSINESS RULE: reference scenario (capacity 2) via POST /api/slots/:id/allocate', () => {
  it('scores 90/80/50/30, allocates ali+mona, waitlists sara(1) and omar(2); stored in the DB', async () => {
    const { slot } = await scenario();
    expect(slot.allocatedAt).toBeNull();
    const hana = await login(app, 'ta.hana');

    const res = await api(app, hana).post(`/api/slots/${slot.id}/allocate`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ allocated: 2, waitlisted: 2 });

    const stored = await prisma.request.findMany({ where: { slotId: slot.id }, include: { student: true, booking: true } });
    const get = (k: string) => stored.find((r) => r.student.email === `${k}@demo.msa.test`)!;

    expect(get('s.ali')).toMatchObject({ score: 90, status: 'ALLOCATED', waitlistPosition: null });
    expect(get('s.mona')).toMatchObject({ score: 80, status: 'ALLOCATED', waitlistPosition: null });
    expect(get('s.sara')).toMatchObject({ score: 50, status: 'WAITLISTED', waitlistPosition: 1 });
    expect(get('s.omar')).toMatchObject({ score: 30, status: 'WAITLISTED', waitlistPosition: 2 });

    expect(get('s.ali').scoreBreakdown).toEqual([{ rule: 'Red priority', points: 50 }, { rule: 'Representative group request', points: 40 }]);
    expect(get('s.mona').scoreBreakdown).toEqual([{ rule: 'Red priority', points: 50 }, { rule: 'Not served in 1 previous round (red)', points: 30 }]);
    expect(get('s.sara').scoreBreakdown).toEqual([{ rule: 'Red priority', points: 50 }]);
    expect(get('s.omar').scoreBreakdown).toEqual([{ rule: 'Red priority', points: 50 }, { rule: 'Served in the previous round', points: -20 }]);

    const bookings = await prisma.booking.findMany({ where: { slotId: slot.id }, orderBy: { startsAt: 'asc' } });
    expect(bookings).toHaveLength(2);
    expect(bookings[0]).toMatchObject({ requestId: get('s.ali').id, status: 'BOOKED' });
    expect(bookings[0]!.startsAt.getTime()).toBe(slot.startsAt.getTime());
    expect(bookings[0]!.endsAt.getTime()).toBe(slot.startsAt.getTime() + slot.appointmentMinutes * 60_000);
    expect(bookings[1]).toMatchObject({ requestId: get('s.mona').id });
    expect(bookings[1]!.startsAt.getTime()).toBe(slot.startsAt.getTime() + slot.appointmentMinutes * 60_000);
    expect(get('s.sara').booking).toBeNull();
    expect(get('s.omar').booking).toBeNull();

    const after = await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } });
    expect(after.allocatedAt).not.toBeNull();
  });

  it('is idempotent: a second call changes nothing and reports the same counts', async () => {
    const { slot } = await scenario();
    const hana = await login(app, 'ta.hana');
    await api(app, hana).post(`/api/slots/${slot.id}/allocate`);
    const snapshot = async () => ({
      requests: await prisma.request.findMany({ where: { slotId: slot.id }, orderBy: { id: 'asc' } }),
      bookings: await prisma.booking.findMany({ where: { slotId: slot.id }, orderBy: { id: 'asc' } }),
      allocatedAt: (await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } })).allocatedAt,
    });
    const before = await snapshot();
    const res = await api(app, hana).post(`/api/slots/${slot.id}/allocate`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ allocated: 2, waitlisted: 2 });
    expect(await snapshot()).toEqual(before);
  });

  it('two simultaneous allocate calls (row lock) produce exactly one set of bookings and no error', async () => {
    const { slot } = await scenario();
    const hana = await login(app, 'ta.hana');
    const [r1, r2] = await Promise.all([api(app, hana).post(`/api/slots/${slot.id}/allocate`), api(app, hana).post(`/api/slots/${slot.id}/allocate`)]);
    expect([r1.statusCode, r2.statusCode]).toEqual([200, 200]);
    expect(r1.json()).toEqual({ allocated: 2, waitlisted: 2 });
    expect(r2.json()).toEqual({ allocated: 2, waitlisted: 2 });
    expect(await prisma.booking.count({ where: { slotId: slot.id } })).toBe(2);
  });

  it('negative control 1: remove only mona\'s waitlisted round and her older served round applies (80 -> 30)', async () => {
    const { slot } = await scenario();
    const mona = await userId('s.mona');
    const del = await prisma.request.deleteMany({ where: { studentId: mona, status: 'WAITLISTED', slot: { id: { not: slot.id } } } });
    expect(del.count).toBe(1);

    await api(app, await login(app, 'ta.hana')).post(`/api/slots/${slot.id}/allocate`);
    const r = await prisma.request.findFirstOrThrow({ where: { slotId: slot.id, studentId: mona } });
    expect(r.score).toBe(30);
    expect(r.scoreBreakdown).toEqual([{ rule: 'Red priority', points: 50 }, { rule: 'Served in the previous round', points: -20 }]);
  });

  it('negative control 2: remove ALL of mona\'s history and her score is the plain 50 (80 -> 50)', async () => {
    const { slot } = await scenario();
    const mona = await userId('s.mona');
    await prisma.booking.deleteMany({ where: { studentId: mona } });
    await prisma.pointsEntry.deleteMany({ where: { studentId: mona, bookingId: { not: null } } });
    const del = await prisma.request.deleteMany({ where: { studentId: mona, slot: { id: { not: slot.id } } } });
    expect(del.count).toBe(2);

    await api(app, await login(app, 'ta.hana')).post(`/api/slots/${slot.id}/allocate`);
    const r = await prisma.request.findFirstOrThrow({ where: { slotId: slot.id, studentId: mona } });
    expect(r.score).toBe(50);
    expect(r.scoreBreakdown).toEqual([{ rule: 'Red priority', points: 50 }]);
  });

  it('stale scores are recomputed at allocation (a tampered stored score is overwritten)', async () => {
    const { slot, byName } = await scenario();
    await prisma.request.update({ where: { id: byName('s.omar').id }, data: { score: 999 } });
    await api(app, await login(app, 'ta.hana')).post(`/api/slots/${slot.id}/allocate`);
    const omar = await prisma.request.findUniqueOrThrow({ where: { id: byName('s.omar').id } });
    expect(omar.score).toBe(30);
    expect(omar.status).toBe('WAITLISTED');
  });
});

describe('POST /api/slots/:id/allocate permissions', () => {
  it('401 logged out; 403 student; 403 other TA of the course (visible, not owner); 404 TA of another course', async () => {
    const { slot } = await scenario();
    expect((await api(app).post(`/api/slots/${slot.id}/allocate`)).statusCode).toBe(401);
    expect((await api(app, await login(app, 's.ali')).post(`/api/slots/${slot.id}/allocate`)).statusCode).toBe(403);
    expect((await api(app, await login(app, 'ta.karim')).post(`/api/slots/${slot.id}/allocate`)).statusCode).toBe(403);
    const lina = await api(app, await login(app, 'ta.lina')).post(`/api/slots/${slot.id}/allocate`);
    expect(lina.statusCode).toBe(404);
    expect(lina.json().error.code).toBe('NOT_FOUND');
    expect((await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } })).allocatedAt).toBeNull();
    expect(await prisma.booking.count({ where: { slotId: slot.id } })).toBe(0);
  });
});

describe('lazy auto-allocation (now >= startsAt - 6h)', () => {
  it('GET /api/slots/:id allocates a due slot exactly once', async () => {
    const startsAt = new Date(Date.now() + 3 * 3600_000);
    const slot = await makeSlot({ owner: 'ta.hana', course: 'CSE362c', group: 'CSE362c-A', startsAt, minutes: 15 });
    const mk = (key: string, score: number, minAgo: number) =>
      userId(key).then((studentId) =>
        prisma.request.create({
          data: { slotId: slot.id, studentId, priority: 'RED', reason: 'Need help.', score, scoreBreakdown: [], createdAt: new Date(Date.now() - minAgo * 60_000) },
        }),
      );
    await mk('s.sara', 0, 20);
    await mk('s.omar', 0, 10);

    const res = await api(app, await login(app, 's.sara')).get(`/api/slots/${slot.id}`);
    expect(res.statusCode).toBe(200);
    expect(res.json().allocated).toBe(true);
    const rows = await prisma.request.findMany({ where: { slotId: slot.id }, include: { student: true } });
    expect(rows.map((r) => [r.student.email, r.status, r.score]).sort()).toEqual([
      ['s.omar@demo.msa.test', 'WAITLISTED', 30],
      ['s.sara@demo.msa.test', 'ALLOCATED', 50],
    ]);
    expect(await prisma.booking.count({ where: { slotId: slot.id } })).toBe(1);
    await api(app, await login(app, 's.omar')).get(`/api/slots/${slot.id}`);
    expect(await prisma.booking.count({ where: { slotId: slot.id } })).toBe(1);
  });
});
