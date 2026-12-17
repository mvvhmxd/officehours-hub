import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { isoWeekKey, validateReason } from '../src/domain/requestRules.js';
import { api, login, makeApp, resetDb } from './helpers.js';
import { atWeek, makeSlot, userId } from './slotFactory.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
const body = (slotId: string, extra: Record<string, unknown> = {}) => ({ slotId, priority: 'red', reason: 'I need help with my navigation layout.', ...extra });

/** Two CSE362c-A slots in the same far-future week and one in the next week. */
async function weekSlots() {
  const a = await makeSlot({ owner: 'ta.hana', course: 'CSE362c', group: 'CSE362c-A', startsAt: atWeek(3, 1) });
  const b = await makeSlot({ owner: 'prof.nadia', course: 'CSE362c', group: 'CSE362c-A', startsAt: atWeek(3, 2) });
  const nextWeek = await makeSlot({ owner: 'ta.hana', course: 'CSE362c', group: 'CSE362c-A', startsAt: atWeek(4, 1) });
  return { a, b, nextWeek };
}

/** Asserts a refusal and that the Request table did not change. */
async function refused(send: () => Promise<{ statusCode: number; json: () => any }>, status: number, code: string, field?: string) {
  const before = await prisma.request.count();
  const res = await send();
  expect(res.statusCode, JSON.stringify(res.json())).toBe(status);
  expect(res.json().error.code).toBe(code);
  if (field) expect(res.json().error.fields).toHaveProperty(field);
  expect(await prisma.request.count()).toBe(before);
}

describe('J2 POST /api/requests: success', () => {
  it('201 red request: RequestView + stored row + score breakdown (no history = 50)', async () => {
    const { a } = await weekSlots();
    const before = await prisma.request.count();
    const res = await api(app, await login(app, 's.sara')).post('/api/requests', body(a.id));
    expect(res.statusCode).toBe(201);
    const v = res.json();
    expect(v).toMatchObject({
      priority: 'red', status: 'pending', score: 50, isGroup: false, waitlistPosition: null, booking: null,
      scoreBreakdown: [{ rule: 'Red priority', points: 50 }],
      reason: 'I need help with my navigation layout.',
    });
    expect(v.slot).toMatchObject({ id: a.id, course: { code: 'CSE362c' } });
    expect(v.slot).not.toHaveProperty('meetingLink');

    expect(await prisma.request.count()).toBe(before + 1);
    const row = await prisma.request.findUniqueOrThrow({ where: { id: v.id } });
    expect(row).toMatchObject({ slotId: a.id, studentId: await userId('s.sara'), priority: 'RED', status: 'PENDING', score: 50, isGroup: false, groupQuestions: null });
    expect(row.scoreBreakdown).toEqual([{ rule: 'Red priority', points: 50 }]);
  });

  it('201 green request: score 20, and history is applied (omar served last round: 20 - 20 = 0; mona unserved: 50 + 30 = 80)', async () => {
    const { a, b } = await weekSlots();
    const green = await api(app, await login(app, 's.sara')).post('/api/requests', body(a.id, { priority: 'green' }));
    expect(green.statusCode).toBe(201);
    expect((await prisma.request.findUniqueOrThrow({ where: { id: green.json().id } })).scoreBreakdown).toEqual([{ rule: 'Green priority', points: 20 }]);

    const omar = await api(app, await login(app, 's.omar')).post('/api/requests', body(a.id, { priority: 'green' }));
    expect(omar.json()).toMatchObject({ score: 0, scoreBreakdown: [{ rule: 'Green priority', points: 20 }, { rule: 'Served in the previous round', points: -20 }] });

    const mona = await api(app, await login(app, 's.mona')).post('/api/requests', body(b.id));
    expect(mona.json()).toMatchObject({ score: 80, scoreBreakdown: [{ rule: 'Red priority', points: 50 }, { rule: 'Not served in 1 previous round (red)', points: 30 }] });
    expect((await prisma.request.findUniqueOrThrow({ where: { id: mona.json().id } })).score).toBe(80);
  });

  it('201 group request by the representative (90) with groupQuestions; personal rep request gets +10', async () => {
    const { a, b } = await weekSlots();
    const ali = await login(app, 's.ali');
    const group = await api(app, ali).post('/api/requests', body(a.id, { onBehalfOfGroup: true, groupQuestions: 'How do we split the work?' }));
    expect(group.statusCode).toBe(201);
    expect(group.json()).toMatchObject({ isGroup: true, score: 90, groupQuestions: 'How do we split the work?' });
    const personal = await api(app, ali).post('/api/requests', body(b.id, { priority: 'green' }));
    expect(personal.json()).toMatchObject({ isGroup: false, score: 30, scoreBreakdown: [{ rule: 'Green priority', points: 20 }, { rule: 'Representative personal request', points: 10 }] });
  });

  it('reason is trimmed and a trailing . ? ! is accepted', async () => {
    const { a, b, nextWeek } = await weekSlots();
    const c = await login(app, 's.sara');
    const r1 = await api(app, c).post('/api/requests', body(a.id, { reason: '   Please help me.   ' }));
    expect(r1.statusCode).toBe(201);
    expect(r1.json().reason).toBe('Please help me.');
    expect((await api(app, c).post('/api/requests', body(nextWeek.id, { reason: 'Can you help me?', priority: 'green' }))).statusCode).toBe(201);
    expect(b.id).toBeTruthy();
  });

  it('the same course in the NEXT ISO week is allowed (weekly limit is per week)', async () => {
    const { a, nextWeek } = await weekSlots();
    expect(isoWeekKey(a.startsAt)).not.toBe(isoWeekKey(nextWeek.startsAt));
    const c = await login(app, 's.sara');
    expect((await api(app, c).post('/api/requests', body(a.id))).statusCode).toBe(201);
    expect((await api(app, c).post('/api/requests', body(nextWeek.id))).statusCode).toBe(201);
  });
});

describe('J2 POST /api/requests: reason validation (400 VALIDATION_ERROR, fields.reason)', () => {
  it('51-word reason', async () => {
    const { a } = await weekSlots();
    const c = await login(app, 's.sara');
    await refused(() => api(app, c).post('/api/requests', body(a.id, { reason: words(51) })), 400, 'VALIDATION_ERROR', 'reason');
    expect((await api(app, c).post('/api/requests', body(a.id, { reason: words(50) }))).statusCode).toBe(201); // boundary: 50 is fine
  });
  it('two sentences', async () => {
    const { a } = await weekSlots();
    const c = await login(app, 's.sara');
    await refused(() => api(app, c).post('/api/requests', body(a.id, { reason: 'I am stuck. Please help.' })), 400, 'VALIDATION_ERROR', 'reason');
    await refused(() => api(app, c).post('/api/requests', body(a.id, { reason: 'Really?! Yes' })), 400, 'VALIDATION_ERROR', 'reason');
    await refused(() => api(app, c).post('/api/requests', body(a.id, { reason: 'Help me!!' })), 400, 'VALIDATION_ERROR', 'reason');
  });
  it('line break (LF, CRLF, inside the text)', async () => {
    const { a } = await weekSlots();
    const c = await login(app, 's.sara');
    await refused(() => api(app, c).post('/api/requests', body(a.id, { reason: 'first line\nsecond line' })), 400, 'VALIDATION_ERROR', 'reason');
    await refused(() => api(app, c).post('/api/requests', body(a.id, { reason: 'first line\r\nsecond' })), 400, 'VALIDATION_ERROR', 'reason');
  });
  it('empty / whitespace-only reason and wrong types', async () => {
    const { a } = await weekSlots();
    const c = await login(app, 's.sara');
    await refused(() => api(app, c).post('/api/requests', body(a.id, { reason: '   ' })), 400, 'VALIDATION_ERROR', 'reason');
    await refused(() => api(app, c).post('/api/requests', body(a.id, { reason: 42 })), 400, 'VALIDATION_ERROR', 'reason');
  });
  it('400 missing priority (and invalid priority value)', async () => {
    const { a } = await weekSlots();
    const c = await login(app, 's.sara');
    await refused(() => api(app, c).post('/api/requests', { slotId: a.id, reason: 'Please help.' }), 400, 'VALIDATION_ERROR', 'priority');
    await refused(() => api(app, c).post('/api/requests', body(a.id, { priority: 'blue' })), 400, 'VALIDATION_ERROR', 'priority');
  });
  it('groupQuestions: needs onBehalfOfGroup, max 150 words', async () => {
    const { a } = await weekSlots();
    const ali = await login(app, 's.ali');
    await refused(() => api(app, ali).post('/api/requests', body(a.id, { groupQuestions: 'Why?' })), 400, 'VALIDATION_ERROR', 'groupQuestions');
    await refused(() => api(app, ali).post('/api/requests', body(a.id, { onBehalfOfGroup: true, groupQuestions: words(151) })), 400, 'VALIDATION_ERROR', 'groupQuestions');
    expect((await api(app, ali).post('/api/requests', body(a.id, { onBehalfOfGroup: true, groupQuestions: words(150) }))).statusCode).toBe(201);
  });
  it('validateReason unit checks', () => {
    expect(validateReason('  ok.  ')).toEqual({ ok: true, value: 'ok.' });
    expect(validateReason('a.b').ok).toBe(false);
    expect(validateReason('').ok).toBe(false);
  });
});

describe('J2 POST /api/requests: limits and access rules', () => {
  it('400 WEEKLY_COURSE_LIMIT: a second personal request for the same course in the same week', async () => {
    const { a, b } = await weekSlots();
    const c = await login(app, 's.sara');
    expect((await api(app, c).post('/api/requests', body(a.id, { priority: 'green' }))).statusCode).toBe(201);
    await refused(() => api(app, c).post('/api/requests', body(b.id, { priority: 'green' })), 400, 'WEEKLY_COURSE_LIMIT');
  });

  it('a withdrawn request no longer counts toward the weekly limit', async () => {
    const { a, b } = await weekSlots();
    const c = await login(app, 's.sara');
    const first = await api(app, c).post('/api/requests', body(a.id));
    expect((await api(app, c).delete(`/api/requests/${first.json().id}`)).statusCode).toBe(204);
    expect((await api(app, c).post('/api/requests', body(b.id))).statusCode).toBe(201);
  });

  it('400 RED_LIMIT: the 3rd red request in a week (three courses)', async () => {
    // enrol s.mona in CSE341-A and LANG101-A (via prisma) and create one slot per course in the same week
    const mona = await userId('s.mona');
    for (const name of ['CSE341-A', 'LANG101-A']) {
      const g = await prisma.courseGroup.findFirstOrThrow({ where: { name } });
      await prisma.enrollment.create({ data: { userId: mona, groupId: g.id } });
    }
    const s1 = await makeSlot({ owner: 'ta.hana', course: 'CSE362c', group: 'CSE362c-A', startsAt: atWeek(3, 1) });
    const s2 = await makeSlot({ owner: 'prof.nadia', course: 'CSE341', group: 'CSE341-A', startsAt: atWeek(3, 2) });
    const s3 = await makeSlot({ owner: 'ta.lina', course: 'LANG101', group: 'LANG101-A', startsAt: atWeek(3, 3) });
    const c = await login(app, 's.mona');
    expect((await api(app, c).post('/api/requests', body(s1.id))).statusCode).toBe(201);
    expect((await api(app, c).post('/api/requests', body(s2.id))).statusCode).toBe(201);
    await refused(() => api(app, c).post('/api/requests', body(s3.id)), 400, 'RED_LIMIT');
    expect((await api(app, c).post('/api/requests', body(s3.id, { priority: 'green' }))).statusCode).toBe(201); // green is not limited
  });

  it('400 GROUP_WEEKLY_LIMIT: second group request for the course in a week', async () => {
    const { a, b } = await weekSlots();
    const ali = await login(app, 's.ali');
    expect((await api(app, ali).post('/api/requests', body(a.id, { onBehalfOfGroup: true }))).statusCode).toBe(201);
    await refused(() => api(app, ali).post('/api/requests', body(b.id, { onBehalfOfGroup: true })), 400, 'GROUP_WEEKLY_LIMIT');
  });

  it('403 NOT_REPRESENTATIVE: group request by s.mona', async () => {
    const { a } = await weekSlots();
    await refused(async () => api(app, await login(app, 's.mona')).post('/api/requests', body(a.id, { onBehalfOfGroup: true })), 403, 'NOT_REPRESENTATIVE');
  });

  it('SEC-18 403 SUSPENDED: s.youssef cannot request', async () => {
    const { a } = await weekSlots();
    await refused(async () => api(app, await login(app, 's.youssef')).post('/api/requests', body(a.id)), 403, 'SUSPENDED');
  });

  it('SEC-01 404: slot outside the student\'s scope (LANG101) and unknown id', async () => {
    const lang = await prisma.slot.findFirstOrThrow({ where: { course: { code: 'LANG101' } } });
    const c = await login(app, 's.ali');
    await refused(() => api(app, c).post('/api/requests', body(lang.id)), 404, 'NOT_FOUND');
    await refused(() => api(app, c).post('/api/requests', body('does-not-exist')), 404, 'NOT_FOUND');
  });

  it('SEC-19 400 REQUEST_WINDOW_CLOSED: less than 6 h before start, and after allocation', async () => {
    const soon = await makeSlot({ owner: 'ta.hana', course: 'CSE362c', group: 'CSE362c-A', startsAt: new Date(Date.now() + 5 * 3600_000) });
    const done = await makeSlot({ owner: 'ta.hana', course: 'CSE362c', group: 'CSE362c-A', startsAt: atWeek(5, 1), allocatedAt: new Date() });
    const c = await login(app, 's.sara');
    await refused(() => api(app, c).post('/api/requests', body(soon.id)), 400, 'REQUEST_WINDOW_CLOSED');
    await refused(() => api(app, c).post('/api/requests', body(done.id)), 400, 'REQUEST_WINDOW_CLOSED');
  });

  it('SEC-19 409 ALREADY_REQUESTED: same slot twice', async () => {
    const { a } = await weekSlots();
    const c = await login(app, 's.sara');
    expect((await api(app, c).post('/api/requests', body(a.id))).statusCode).toBe(201);
    await refused(() => api(app, c).post('/api/requests', body(a.id, { priority: 'green' })), 409, 'ALREADY_REQUESTED');
  });

  it('SEC-08 403 CSRF without the x-csrf-token header (and with a wrong one)', async () => {
    const { a } = await weekSlots();
    const auth = await login(app, 's.sara');
    await refused(() => app.inject({ method: 'POST', url: '/api/requests', payload: body(a.id), headers: { cookie: auth.cookie } }), 403, 'CSRF');
    await refused(
      () => app.inject({ method: 'POST', url: '/api/requests', payload: body(a.id), headers: { cookie: auth.cookie, 'x-csrf-token': 'nope' } }),
      403,
      'CSRF',
    );
  });

  it('SEC-13 extra field score: 999 is rejected with 400 and nothing is stored', async () => {
    const { a } = await weekSlots();
    await refused(async () => api(app, await login(app, 's.sara')).post('/api/requests', body(a.id, { score: 999 })), 400, 'VALIDATION_ERROR');
  });

  it('401 logged out; 403 for staff', async () => {
    const { a } = await weekSlots();
    await refused(() => api(app).post('/api/requests', body(a.id)), 401, 'UNAUTHENTICATED');
    await refused(async () => api(app, await login(app, 'ta.hana')).post('/api/requests', body(a.id)), 403, 'FORBIDDEN');
  });
});

describe('J2 GET mine / DELETE', () => {
  it('GET /api/requests/mine lists only my requests as RequestView', async () => {
    const { a, nextWeek } = await weekSlots();
    const c = await login(app, 's.sara');
    await api(app, c).post('/api/requests', body(a.id));
    await api(app, c).post('/api/requests', body(nextWeek.id, { priority: 'green' }));
    await api(app, await login(app, 's.omar')).post('/api/requests', body(a.id));

    const res = await api(app, c).get('/api/requests/mine');
    expect(res.statusCode).toBe(200);
    const items = res.json().items;
    expect(items).toHaveLength(3); // 2 new + sara's seeded pending request on the scenario slot
    expect(items.map((i: any) => i.priority).sort()).toEqual(['green', 'red', 'red']);
    const sara = await userId('s.sara');
    expect(await prisma.request.count({ where: { id: { in: items.map((i: any) => i.id) }, studentId: sara } })).toBe(3);
    expect(Object.keys(items[0]).sort()).toEqual(
      ['booking', 'createdAt', 'groupQuestions', 'id', 'isGroup', 'priority', 'reason', 'score', 'scoreBreakdown', 'slot', 'status', 'waitlistPosition'].sort(),
    );
    expect(items.every((i: any) => i.status === 'pending')).toBe(true);
    expect((await api(app).get('/api/requests/mine')).statusCode).toBe(401);
  });

  it('GET mine shows the seeded history for s.mona (allocated + waitlisted) with booking info', async () => {
    const items = (await api(app, await login(app, 's.mona')).get('/api/requests/mine')).json().items;
    const statuses = items.map((i: any) => i.status).sort();
    expect(statuses).toEqual(['allocated', 'pending', 'waitlisted']);
    const allocated = items.find((i: any) => i.status === 'allocated');
    expect(allocated.booking).toMatchObject({ status: 'booked' });
    expect(items.find((i: any) => i.status === 'waitlisted').waitlistPosition).toBe(1);
  });

  it('DELETE own pending request -> 204 and the row is WITHDRAWN (re-requesting afterwards works)', async () => {
    const { a } = await weekSlots();
    const c = await login(app, 's.sara');
    const id = (await api(app, c).post('/api/requests', body(a.id))).json().id;
    const del = await api(app, c).delete(`/api/requests/${id}`);
    expect(del.statusCode).toBe(204);
    expect(del.body).toBe('');
    expect((await prisma.request.findUniqueOrThrow({ where: { id } })).status).toBe('WITHDRAWN');
    const again = await api(app, c).post('/api/requests', body(a.id, { priority: 'green' }));
    expect(again.statusCode).toBe(201);
    expect(again.json().id).toBe(id); // revived, unique(slot, student) respected
    expect((await prisma.request.findUniqueOrThrow({ where: { id } })).status).toBe('PENDING');
  });

  it('SEC-02 DELETE someone else\'s request -> 404 and the row is untouched', async () => {
    const { a } = await weekSlots();
    const id = (await api(app, await login(app, 's.sara')).post('/api/requests', body(a.id))).json().id;
    const res = await api(app, await login(app, 's.omar')).delete(`/api/requests/${id}`);
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    expect((await prisma.request.findUniqueOrThrow({ where: { id } })).status).toBe('PENDING');
    expect((await api(app, await login(app, 's.omar')).get('/api/requests/mine')).json().items.some((i: any) => i.id === id)).toBe(false);
  });

  it('DELETE a non-pending (allocated) request -> 409 and unchanged', async () => {
    const past = await prisma.request.findFirstOrThrow({ where: { status: 'ALLOCATED', student: { email: 's.mona@demo.msa.test' } } });
    const res = await api(app, await login(app, 's.mona')).delete(`/api/requests/${past.id}`);
    expect(res.statusCode).toBe(409);
    expect((await prisma.request.findUniqueOrThrow({ where: { id: past.id } })).status).toBe('ALLOCATED');
  });
});
