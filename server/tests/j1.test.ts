import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { api, login, makeApp, resetDb } from './helpers.js';
import { makeSlot, userId } from './slotFactory.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

type Item = { id: string; owner: { name: string; role: string }; course: { code: string }; mode: string; startsAt: string; [k: string]: unknown };
const list = async (who: string, qs = '') => {
  const res = await api(app, await login(app, who)).get(`/api/slots${qs}`);
  return { res, items: (res.json().items ?? []) as Item[] };
};

describe('J1 GET /api/slots', () => {
  it('returns SlotSummary with exactly the contract keys (and never meetingLink)', async () => {
    const { res, items } = await list('s.ali');
    expect(res.statusCode).toBe(200);
    expect(items.length).toBe(5);
    expect(Object.keys(items[0]!).sort()).toEqual(
      ['allocated', 'capacity', 'course', 'endsAt', 'group', 'id', 'mode', 'owner', 'remaining', 'requested', 'requestDeadline', 'room', 'startsAt', 'whatToBring'].sort(),
    );
    expect(items[0]!.owner).toEqual({ id: expect.any(String), name: expect.any(String), role: expect.stringMatching(/^(ta|professor)$/) });
    // sorted by start time, all in the future for a student
    const times = items.map((i) => Date.parse(i.startsAt));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(times.every((t) => t > Date.now())).toBe(true);
  });

  it('SEC-01 out-of-scope LANG101 slot is absent for s.ali and GET /api/slots/:id returns 404', async () => {
    const { items } = await list('s.ali');
    expect(items.some((i) => i.course.code === 'LANG101')).toBe(false);
    const lang = await prisma.slot.findFirstOrThrow({ where: { course: { code: 'LANG101' } } });
    const res = await api(app, await login(app, 's.ali')).get(`/api/slots/${lang.id}`);
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    // and the in-scope student can see it
    expect((await list('s.layla')).items.map((i) => i.course.code)).toEqual(['LANG101']);
  });

  it('filter q matches staff name and course code or name (case-insensitive)', async () => {
    expect((await list('s.ali', '?q=hana')).items.map((i) => i.owner.name)).toEqual(expect.arrayContaining(['Hana Mostafa']));
    const hana = (await list('s.ali', '?q=HANA')).items;
    expect(hana.length).toBe(3);
    expect(hana.every((i) => i.owner.name.includes('Hana'))).toBe(true);
    expect((await list('s.ali', '?q=nadia')).items.length).toBe(2);
    expect((await list('s.ali', '?q=cse362')).items.length).toBe(5);
    expect((await list('s.ali', '?q=web%20design')).items.length).toBe(5);
    expect((await list('s.ali', '?q=nothing-matches-this')).items).toEqual([]);
  });

  it('filter course (code) and a course outside the scope returns nothing', async () => {
    expect((await list('s.ali', '?course=CSE362c')).items.length).toBe(5);
    expect((await list('s.ali', '?course=LANG101')).items).toEqual([]);
    expect((await list('s.ali', '?course=CSE341')).items).toEqual([]);
  });

  it('filter mode online / in_person', async () => {
    const online = (await list('s.ali', '?mode=online')).items;
    const inPerson = (await list('s.ali', '?mode=in_person')).items;
    expect(online.length).toBe(2);
    expect(inPerson.length).toBe(3);
    expect(online.every((i) => i.mode === 'online')).toBe(true);
    expect(inPerson.every((i) => i.mode === 'in_person')).toBe(true);
  });

  it('filter day (UTC calendar day) returns only slots that start that day', async () => {
    const all = (await list('s.ali')).items;
    const day = all[0]!.startsAt.slice(0, 10);
    const items = (await list('s.ali', `?day=${day}`)).items;
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.startsAt.slice(0, 10) === day)).toBe(true);
    expect(items.length).toBe(all.filter((i) => i.startsAt.slice(0, 10) === day).length);
    expect((await list('s.ali', '?day=2001-01-01')).items).toEqual([]);
  });

  it('filter available=true hides allocated slots and slots inside the 6 h window', async () => {
    const soon = await makeSlot({ owner: 'ta.hana', course: 'CSE362c', group: 'CSE362c-A', startsAt: new Date(Date.now() + 3 * 3600_000), minutes: 15 });
    const allocated = await makeSlot({ owner: 'ta.hana', course: 'CSE362c', group: 'CSE362c-A', startsAt: new Date(Date.now() + 40 * 3600_000), allocatedAt: new Date() });
    const all = (await list('s.ali')).items.map((i) => i.id);
    expect(all).toEqual(expect.arrayContaining([soon.id, allocated.id]));
    const avail = (await list('s.ali', '?available=true')).items.map((i) => i.id);
    expect(avail).not.toContain(soon.id);
    expect(avail).not.toContain(allocated.id);
    expect(avail.length).toBe(5);
  });

  it('rejects malformed filters with 400', async () => {
    const c = await login(app, 's.ali');
    for (const qs of ['?mode=teleport', '?day=tomorrow', '?day=2026-13-45', '?available=maybe']) {
      const res = await api(app, c).get(`/api/slots${qs}`);
      expect(res.statusCode, qs).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('401 when logged out (list and detail)', async () => {
    const slot = await prisma.slot.findFirstOrThrow();
    for (const url of ['/api/slots', `/api/slots/${slot.id}`]) {
      const res = await api(app).get(url);
      expect(res.statusCode).toBe(401);
      expect(res.json().error.code).toBe('UNAUTHENTICATED');
    }
  });
});

describe('J1 staff scope', () => {
  it('ta.karim (other TA of the course) sees ta.hana\'s CSE362c slot, read-only', async () => {
    const hanaSlot = await prisma.slot.findFirstOrThrow({ where: { owner: { email: 'ta.hana@demo.msa.test' }, room: 'C3.204', startsAt: { gt: new Date() } } });
    const { items } = await list('ta.karim');
    expect(items.map((i) => i.id)).toContain(hanaSlot.id);
    expect(items.every((i) => i.course.code === 'CSE362c')).toBe(true);
    const detail = await api(app, await login(app, 'ta.karim')).get(`/api/slots/${hanaSlot.id}`);
    expect(detail.statusCode).toBe(200);
  });

  it('staff also see past slots; students never do', async () => {
    const hana = await list('ta.hana');
    expect(hana.items.some((i) => Date.parse(i.startsAt) < Date.now())).toBe(true);
    const ali = await list('s.ali');
    expect(ali.items.some((i) => Date.parse(i.startsAt) < Date.now())).toBe(false);
  });

  it('ta.lina sees only LANG101; ta.lina gets 404 on a CSE362c slot', async () => {
    const { items } = await list('ta.lina');
    expect(items.length).toBe(1);
    expect(items[0]!.course.code).toBe('LANG101');
    const cse = await prisma.slot.findFirstOrThrow({ where: { course: { code: 'CSE362c' } } });
    expect((await api(app, await login(app, 'ta.lina')).get(`/api/slots/${cse.id}`)).statusCode).toBe(404);
  });
});

describe('J1 meeting link', () => {
  it('SEC-15 list never has meetingLink; detail hides it from non-booked students and shows it to owner and booked student', async () => {
    const online = await prisma.slot.findFirstOrThrow({ where: { mode: 'ONLINE', owner: { email: 'ta.hana@demo.msa.test' }, startsAt: { gt: new Date() } } });
    expect(online.meetingLink).toBeTruthy();

    for (const who of ['s.ali', 'ta.hana', 'ta.karim', 'prof.nadia']) {
      const res = await api(app, await login(app, who)).get('/api/slots');
      expect(res.body).not.toContain('meetingLink');
      expect(res.body).not.toContain('meet.demo.msa.test');
    }

    const detail = async (who: string) => (await api(app, await login(app, who)).get(`/api/slots/${online.id}`)).json();
    expect(await detail('s.ali')).not.toHaveProperty('meetingLink');
    expect(await detail('ta.karim')).not.toHaveProperty('meetingLink');
    expect((await detail('ta.hana')).meetingLink).toBe(online.meetingLink);

    // s.omar gets booked
    const omar = await userId('s.omar');
    const req = await prisma.request.create({ data: { slotId: online.id, studentId: omar, priority: 'RED', reason: 'Please.', score: 50, scoreBreakdown: [], status: 'ALLOCATED' } });
    expect(await detail('s.omar')).not.toHaveProperty('meetingLink'); // allocated but no booking row yet
    await prisma.booking.create({ data: { requestId: req.id, slotId: online.id, studentId: omar, startsAt: online.startsAt, endsAt: new Date(online.startsAt.getTime() + 900_000) } });
    expect((await detail('s.omar')).meetingLink).toBe(online.meetingLink);
    expect(await detail('s.ali')).not.toHaveProperty('meetingLink');
  });

  it('in-person slot detail has no meetingLink key and shows the room', async () => {
    const slot = await prisma.slot.findFirstOrThrow({ where: { mode: 'IN_PERSON', owner: { email: 'ta.hana@demo.msa.test' }, startsAt: { gt: new Date() } } });
    const res = await api(app, await login(app, 'ta.hana')).get(`/api/slots/${slot.id}`);
    expect(res.json()).not.toHaveProperty('meetingLink');
    expect(res.json().room).toBe(slot.room);
    expect(res.json().capacity).toBeGreaterThan(0);
  });
});
