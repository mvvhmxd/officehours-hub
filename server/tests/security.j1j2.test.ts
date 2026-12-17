import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { api, login, makeApp, resetDb } from './helpers.js';
import { atWeek, makeSlot, userId } from './slotFactory.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const reqBody = (slotId: string, extra: Record<string, unknown> = {}) => ({ slotId, priority: 'red', reason: 'I need help with my layout.', ...extra });
const farSlot = () => makeSlot({ owner: 'ta.hana', course: 'CSE362c', group: 'CSE362c-A', startsAt: atWeek(3, 1) });

describe('SEC-06 SQL injection in query parameters', () => {
  const payloads = ["' OR 1=1 --", "'; DROP TABLE users; --", "\" OR \"\"=\"", "x' UNION SELECT * FROM \"User\" --", '%', '_', '\\'];

  it("SEC-06 q=' OR 1=1 -- and q='; DROP TABLE users; -- return 200 with only in-scope results; tables still exist", async () => {
    const c = await login(app, 's.ali');
    const usersBefore = await prisma.user.count();
    for (const p of payloads) {
      const res = await api(app, c).get(`/api/slots?q=${encodeURIComponent(p)}`);
      expect(res.statusCode, p).toBe(200);
      const items = res.json().items as { course: { code: string } }[];
      expect(items.every((i) => i.course.code === 'CSE362c'), p).toBe(true); // never LANG101
      expect(res.body).not.toMatch(/passwordHash|syntax error|prisma|SELECT /i);
    }
    // the classic tautology is just a literal search string: it must NOT return everything
    const taut = await api(app, c).get(`/api/slots?q=${encodeURIComponent("' OR 1=1 --")}`);
    expect(taut.json().items).toEqual([]);
    expect(await prisma.user.count()).toBe(usersBefore);
    expect(await prisma.slot.count()).toBeGreaterThan(0);
  });

  it('SEC-06 payloads in course, mode, day and :id are handled safely', async () => {
    const c = await login(app, 's.ali');
    const course = await api(app, c).get(`/api/slots?course=${encodeURIComponent("CSE362c' OR '1'='1")}`);
    expect(course.statusCode).toBe(200);
    expect(course.json().items).toEqual([]);
    for (const qs of [`mode=${encodeURIComponent("online' --")}`, `day=${encodeURIComponent("2026-01-01' OR 1=1")}`]) {
      const res = await api(app, c).get(`/api/slots?${qs}`);
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    }
    const byId = await api(app, c).get(`/api/slots/${encodeURIComponent("x' OR '1'='1")}`);
    expect(byId.statusCode).toBe(404);
    // staff scope is also kept under injection: ta.lina only sees LANG101
    const lina = await api(app, await login(app, 'ta.lina')).get(`/api/slots?q=${encodeURIComponent("' OR 1=1 --")}`);
    expect(lina.statusCode).toBe(200);
    expect(lina.json().items).toEqual([]);
  });
});

describe('SEC-07 stored XSS in reason (validator decision: store verbatim as inert JSON text when it passes the one-sentence rules)', () => {
  it('SEC-07 <script>alert(1)</script> contains no . ? ! and one word, so it is stored and returned verbatim as application/json text', async () => {
    const slot = await farSlot();
    const payload = '<script>alert(1)</script>';
    const res = await api(app, await login(app, 's.sara')).post('/api/requests', reqBody(slot.id, { reason: payload }));
    expect(res.statusCode).toBe(201);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.headers['x-content-type-options']).toBe('nosniff'); // helmet: never sniffed into HTML
    expect(res.json().reason).toBe(payload);
    expect((await prisma.request.findUniqueOrThrow({ where: { id: res.json().id } })).reason).toBe(payload);

    const mine = await api(app, await login(app, 's.sara')).get('/api/requests/mine');
    expect(mine.headers['content-type']).toMatch(/^application\/json/);
    expect(mine.json().items.some((i: { reason: string }) => i.reason === payload)).toBe(true);
  });

  it('SEC-07 a payload that breaks the one-sentence rule (contains a dot) is rejected and not stored', async () => {
    const slot = await farSlot();
    const before = await prisma.request.count();
    const res = await api(app, await login(app, 's.sara')).post('/api/requests', reqBody(slot.id, { reason: '<img src=x onerror=alert(document.cookie)>.<script src=//evil.example/x.js></script>' }));
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fields).toHaveProperty('reason');
    expect(await prisma.request.count()).toBe(before);
  });

  it('SEC-07 groupQuestions with markup is stored verbatim as JSON text', async () => {
    const slot = await farSlot();
    const q = '<b onmouseover=alert(1)>hi</b>\nsecond line';
    const res = await api(app, await login(app, 's.ali')).post('/api/requests', reqBody(slot.id, { onBehalfOfGroup: true, groupQuestions: q }));
    expect(res.statusCode).toBe(201);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.json().groupQuestions).toBe(q);
  });
});

describe('SEC-13 score / state tampering through body fields', () => {
  it('SEC-13 score, status, studentId, scoreBreakdown, waitlistPosition, isGroup, id are rejected with 400 and nothing is stored', async () => {
    const slot = await farSlot();
    const c = await login(app, 's.sara');
    const before = await prisma.request.count();
    const tampering: Record<string, unknown>[] = [
      { score: 999 },
      { status: 'allocated' },
      { studentId: await userId('s.omar') },
      { scoreBreakdown: [{ rule: 'cheat', points: 1000 }] },
      { waitlistPosition: 1 },
      { isGroup: true },
      { id: 'forced-id' },
      { points: 100 },
    ];
    for (const extra of tampering) {
      const res = await api(app, c).post('/api/requests', reqBody(slot.id, extra));
      expect(res.statusCode, JSON.stringify(extra)).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.request.count()).toBe(before);
  });

  it('SEC-13 a normal request ignores nothing: score is computed server-side only', async () => {
    const slot = await farSlot();
    const res = await api(app, await login(app, 's.sara')).post('/api/requests', reqBody(slot.id));
    expect(res.statusCode).toBe(201);
    expect(res.json().score).toBe(50);
  });
});

describe('SEC-15 meeting link is not leaked', () => {
  it('SEC-15 list never has meetingLink; detail hides it from unbooked, waitlisted and withdrawn students; shows it to the booked student and owner', async () => {
    const slot = await makeSlot({ owner: 'ta.hana', course: 'CSE362c', group: 'CSE362c-A', startsAt: atWeek(3, 2), mode: 'ONLINE', meetingLink: 'https://meet.demo.msa.test/secret-room', minutes: 15 });
    const mk = async (key: string, status: 'ALLOCATED' | 'WAITLISTED' | 'WITHDRAWN') =>
      prisma.request.create({ data: { slotId: slot.id, studentId: await userId(key), priority: 'RED', reason: 'Help.', score: 50, scoreBreakdown: [], status, waitlistPosition: status === 'WAITLISTED' ? 1 : null } });
    const booked = await mk('s.ali', 'ALLOCATED');
    await mk('s.mona', 'WAITLISTED');
    await mk('s.omar', 'WITHDRAWN');
    await prisma.booking.create({ data: { requestId: booked.id, slotId: slot.id, studentId: booked.studentId, startsAt: slot.startsAt, endsAt: slot.endsAt } });

    const link = 'https://meet.demo.msa.test/secret-room';
    for (const who of ['s.ali', 's.mona', 's.omar', 's.sara', 'ta.hana', 'ta.karim', 'prof.nadia']) {
      const list = await api(app, await login(app, who)).get('/api/slots');
      expect(list.body, who).not.toContain('meetingLink');
      expect(list.body, who).not.toContain(link);
    }
    for (const who of ['s.mona', 's.omar', 's.sara', 'ta.karim', 'prof.nadia']) {
      const res = await api(app, await login(app, who)).get(`/api/slots/${slot.id}`);
      expect(res.statusCode, who).toBe(200);
      expect(res.body, who).not.toContain(link);
    }
    expect((await api(app, await login(app, 's.ali')).get(`/api/slots/${slot.id}`)).json().meetingLink).toBe(link);
    expect((await api(app, await login(app, 'ta.hana')).get(`/api/slots/${slot.id}`)).json().meetingLink).toBe(link);

    // /requests/mine exposes it only for the BOOKED student's own booking
    const aliMine = (await api(app, await login(app, 's.ali')).get('/api/requests/mine')).json().items.find((i: { id: string }) => i.id === booked.id);
    expect(aliMine.booking.meetingLink).toBe(link);
    expect((await api(app, await login(app, 's.mona')).get('/api/requests/mine')).body).not.toContain(link);
  });
});

describe('SEC-04 privilege escalation', () => {
  it('SEC-04 a student receives 403 on POST /api/slots/:id/allocate and nothing changes', async () => {
    const slot = await prisma.slot.findFirstOrThrow({ where: { room: 'C3.101' } });
    const res = await api(app, await login(app, 's.ali')).post(`/api/slots/${slot.id}/allocate`);
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FORBIDDEN');
    expect((await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } })).allocatedAt).toBeNull();
    expect(await prisma.booking.count({ where: { slotId: slot.id } })).toBe(0);
  });
});
