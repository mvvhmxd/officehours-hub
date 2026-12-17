import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { api, login, makeApp, resetDb, email, type Auth } from './helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const iso = (hoursFromNow: number) => new Date(Date.now() + hoursFromNow * 3600_000).toISOString();

async function ids() {
  const c362 = await prisma.course.findUniqueOrThrow({ where: { code: 'CSE362c' } });
  const gA = await prisma.courseGroup.findFirstOrThrow({ where: { name: 'CSE362c-A' } });
  const l101 = await prisma.course.findUniqueOrThrow({ where: { code: 'LANG101' } });
  const gL = await prisma.courseGroup.findFirstOrThrow({ where: { name: 'LANG101-A' } });
  return { c362: c362.id, gA: gA.id, l101: l101.id, gL: gL.id };
}
const slotCount = () => prisma.slot.count();

describe('POST /api/slots', () => {
  let hana: Auth;
  let x: Awaited<ReturnType<typeof ids>>;
  const valid = () => ({ courseId: x.c362, groupId: x.gA, mode: 'in_person', room: 'C3.204', startsAt: iso(48), endsAt: iso(49), appointmentMinutes: 15, whatToBring: 'Laptop' });
  beforeEach(async () => { hana = await login(app, 'ta.hana'); x = await ids(); });

  it('creates an in-person slot (201) and the row exists', async () => {
    const res = await api(app, hana).post('/api/slots', valid());
    expect(res.statusCode).toBe(201);
    const b = res.json();
    expect(b).toMatchObject({ mode: 'in_person', room: 'C3.204', capacity: 4, remaining: 4, allocated: false, status: 'open' });
    expect(b.course.code).toBe('CSE362c');
    const row = await prisma.slot.findUniqueOrThrow({ where: { id: b.id } });
    expect(row.ownerId).toBe((await prisma.user.findUniqueOrThrow({ where: { email: email('ta.hana') } })).id);
    expect(row.meetingLink).toBeNull();
  });

  it('creates an online slot with an https link', async () => {
    const res = await api(app, hana).post('/api/slots', { ...valid(), mode: 'online', room: undefined, meetingLink: 'https://meet.demo.msa.test/x' });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ mode: 'online', meetingLink: 'https://meet.demo.msa.test/x', room: null });
  });

  const bad: [string, (v: ReturnType<typeof valid>) => Record<string, unknown>, string][] = [
    ['online without meetingLink', (v) => ({ ...v, mode: 'online', room: undefined }), 'meetingLink'],
    ['online with non-https link', (v) => ({ ...v, mode: 'online', meetingLink: 'http://x.test/a' }), 'meetingLink'],
    ['online with javascript: link', (v) => ({ ...v, mode: 'online', meetingLink: 'javascript:alert(1)' }), 'meetingLink'],
    ['in_person without room', (v) => ({ ...v, room: '' }), 'room'],
    ['endsAt before startsAt', (v) => ({ ...v, endsAt: iso(47) }), 'endsAt'],
    ['startsAt in the past', (v) => ({ ...v, startsAt: iso(-3), endsAt: iso(-2) }), 'startsAt'],
    ['duration shorter than one appointment', (v) => ({ ...v, appointmentMinutes: 90 }), 'appointmentMinutes'],
    ['unknown mode', (v) => ({ ...v, mode: 'hybrid' }), 'mode'],
    ['invalid date', (v) => ({ ...v, startsAt: 'tomorrow-ish' }), 'startsAt'],
    ['group of another course', (v) => ({ ...v, groupId: 'x' }), 'groupId'],
    ['unknown extra field', (v) => ({ ...v, ownerId: 'someone' }), '_'],
  ];
  for (const [name, mut, field] of bad) {
    it(`rejects ${name} with 400 and stores nothing`, async () => {
      const before = await slotCount();
      const body = mut(valid());
      if (name.startsWith('group')) body.groupId = x.gL;
      const res = await api(app, hana).post('/api/slots', body);
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
      expect(Object.keys(res.json().error.fields)).toContain(field === '_' ? Object.keys(res.json().error.fields)[0] : field);
      expect(await slotCount()).toBe(before);
    });
  }

  it('student gets 403', async () => {
    const before = await slotCount();
    const s = await login(app, 's.ali');
    expect((await api(app, s).post('/api/slots', valid())).statusCode).toBe(403);
    expect(await slotCount()).toBe(before);
  });

  it('TA not assigned to the course gets 403', async () => {
    const before = await slotCount();
    const lina = await login(app, 'ta.lina');
    const res = await api(app, lina).post('/api/slots', valid());
    expect(res.statusCode).toBe(403);
    expect(await slotCount()).toBe(before);
  });

  it('missing CSRF header gets 403 CSRF', async () => {
    const before = await slotCount();
    const res = await app.inject({ method: 'POST', url: '/api/slots', payload: valid(), headers: { cookie: hana.cookie } });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('CSRF');
    expect(await slotCount()).toBe(before);
  });
});

describe('PATCH / cancel / DELETE', () => {
  const futureSlot = (owner: string) =>
    prisma.slot.findFirstOrThrow({ where: { owner: { email: email(owner) }, startsAt: { gt: new Date() }, allocatedAt: null, mode: 'IN_PERSON', requests: { none: {} } }, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }] });

  it('owner edits a slot (200); ta.karim gets 403; ta.lina gets 404', async () => {
    const slot = await futureSlot('ta.hana');
    const hana = await login(app, 'ta.hana');
    const res = await api(app, hana).patch(`/api/slots/${slot.id}`, { room: 'NEW-1', whatToBring: 'Notes' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ room: 'NEW-1', whatToBring: 'Notes' });
    expect((await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } })).room).toBe('NEW-1');

    const karim = await login(app, 'ta.karim');
    const denied = await api(app, karim).patch(`/api/slots/${slot.id}`, { room: 'HACK' });
    expect(denied.statusCode).toBe(403);
    expect((await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } })).room).toBe('NEW-1');
    const lina = await login(app, 'ta.lina');
    expect((await api(app, lina).patch(`/api/slots/${slot.id}`, { room: 'HACK' })).statusCode).toBe(404);
  });

  it('edit validation: switching to online without link is 400; extra fields 400', async () => {
    const slot = await futureSlot('ta.hana');
    const hana = await login(app, 'ta.hana');
    expect((await api(app, hana).patch(`/api/slots/${slot.id}`, { mode: 'online' })).statusCode).toBe(400);
    expect((await api(app, hana).patch(`/api/slots/${slot.id}`, { ownerId: 'x' })).statusCode).toBe(400);
    expect((await api(app, hana).patch(`/api/slots/${slot.id}`, { startsAt: iso(-5) })).statusCode).toBe(400);
  });

  it('time fields are locked (409) after allocation, other fields stay editable', async () => {
    const slot = await futureSlot('ta.hana');
    await prisma.slot.update({ where: { id: slot.id }, data: { allocatedAt: new Date() } });
    const hana = await login(app, 'ta.hana');
    const locked = await api(app, hana).patch(`/api/slots/${slot.id}`, { startsAt: iso(100), endsAt: iso(101) });
    expect(locked.statusCode).toBe(409);
    expect(locked.json().error.code).toBe('SLOT_LOCKED');
    expect((await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } })).startsAt.getTime()).toBe(slot.startsAt.getTime());
    expect((await api(app, hana).patch(`/api/slots/${slot.id}`, { whatToBring: 'ok' })).statusCode).toBe(200);
  });

  it('owner cancels (200 -> CANCELLED); non-owner and student cannot', async () => {
    const slot = await futureSlot('ta.hana');
    const karim = await login(app, 'ta.karim');
    expect((await api(app, karim).post(`/api/slots/${slot.id}/cancel`)).statusCode).toBe(403);
    const s = await login(app, 's.ali');
    expect((await api(app, s).post(`/api/slots/${slot.id}/cancel`)).statusCode).toBe(403);
    expect((await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } })).status).toBe('OPEN');
    const hana = await login(app, 'ta.hana');
    const res = await api(app, hana).post(`/api/slots/${slot.id}/cancel`);
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('cancelled');
    expect((await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } })).status).toBe('CANCELLED');
  });

  it('deleting an empty slot returns 204 and removes it', async () => {
    const hana = await login(app, 'ta.hana');
    const x = await ids();
    const created = (await api(app, hana).post('/api/slots', { courseId: x.c362, groupId: x.gA, mode: 'in_person', room: 'R', startsAt: iso(30), endsAt: iso(31), appointmentMinutes: 15 })).json();
    const res = await api(app, hana).delete(`/api/slots/${created.id}`);
    expect(res.statusCode).toBe(204);
    expect(await prisma.slot.findUnique({ where: { id: created.id } })).toBeNull();
  });

  it('deleting a slot with a request returns 409 SLOT_NOT_EMPTY and keeps the slot', async () => {
    const slot = await futureSlot('ta.hana');
    const sara = await prisma.user.findUniqueOrThrow({ where: { email: email('s.sara') } });
    await prisma.request.create({ data: { slotId: slot.id, studentId: sara.id, priority: 'GREEN', reason: 'Help please.', score: 20, scoreBreakdown: [] } });
    const hana = await login(app, 'ta.hana');
    const res = await api(app, hana).delete(`/api/slots/${slot.id}`);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('SLOT_NOT_EMPTY');
    expect(await prisma.slot.findUnique({ where: { id: slot.id } })).not.toBeNull();
    const karim = await login(app, 'ta.karim');
    expect((await api(app, karim).delete(`/api/slots/${slot.id}`)).statusCode).toBe(403);
  });

  it('CSRF is enforced on PATCH, cancel and DELETE', async () => {
    const slot = await futureSlot('ta.hana');
    const hana = await login(app, 'ta.hana');
    for (const [method, url] of [['PATCH', `/api/slots/${slot.id}`], ['POST', `/api/slots/${slot.id}/cancel`], ['DELETE', `/api/slots/${slot.id}`]] as const) {
      const res = await app.inject({ method, url, payload: method === 'DELETE' ? undefined : { room: 'Z' }, headers: { cookie: hana.cookie } });
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('CSRF');
    }
    const row = await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } });
    expect(row.status).toBe('OPEN');
  });
});
