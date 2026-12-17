import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { api, login, makeApp, resetDb } from './helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const claim = { kind: 'project', title: 'Seat finder', detail: 'Used by one faculty.', year: '2025', evidenceUrl: '' };
const aliId = () => prisma.user.findUniqueOrThrow({ where: { email: 's.ali@demo.msa.test' } }).then((u) => u.id);
const verified = async () => prisma.achievement.findFirstOrThrow({ where: { studentId: await aliId(), state: 'VERIFIED' } });

describe('POST /api/me/achievements', () => {
  it('creates a claim, never a verified one, whatever the client sends', async () => {
    const a = api(app, await login(app, 's.sara'));
    const res = await a.post('/api/me/achievements', { ...claim, state: 'verified', verifiedBy: 'Me' });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ state: 'claimed', verifiedBy: null, verifiedAt: null, kind: 'project' });
  });

  it('wants a title and a sensible year and link', async () => {
    const a = api(app, await login(app, 's.sara'));
    expect((await a.post('/api/me/achievements', { ...claim, title: '' })).statusCode).toBe(400);
    expect((await a.post('/api/me/achievements', { ...claim, year: 'last year' })).statusCode).toBe(400);
    expect((await a.post('/api/me/achievements', { ...claim, evidenceUrl: 'drive link' })).statusCode).toBe(400);
  });

  it('holds the card to three pinned', async () => {
    const a = api(app, await login(app, 's.ali')); // seeded with two pinned
    expect((await a.post('/api/me/achievements', { ...claim, pinned: true })).statusCode).toBe(201);
    const fourth = await a.post('/api/me/achievements', { ...claim, title: 'Another', pinned: true });
    expect(fourth.statusCode).toBe(409);
    expect(fourth.json().error.code).toBe('PIN_LIMIT');
  });
});

describe('PATCH /api/me/achievements/:id', () => {
  it('sends an edited verified claim back for checking', async () => {
    const before = await verified();
    expect(before.verifiedById).not.toBeNull();
    const a = api(app, await login(app, 's.ali'));
    const res = await a.patch(`/api/me/achievements/${before.id}`, { title: 'Cairo Build Weekend — 1st place' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ state: 'claimed', verifiedBy: null, verifiedAt: null });
    const after = await prisma.achievement.findUniqueOrThrow({ where: { id: before.id } });
    expect(after.state).toBe('CLAIMED');
    expect(after.verifiedById).toBeNull();
  });

  it('pinning alone is not an edit, so a verified claim stays verified', async () => {
    const before = await verified();
    const a = api(app, await login(app, 's.ali'));
    // It is already pinned; unpinning is still only a card decision.
    const res = await a.patch(`/api/me/achievements/${before.id}`, { pinned: false });
    expect(res.json()).toMatchObject({ state: 'verified', pinned: false });
  });

  it('a pin-only patch leaves every other field of the claim alone', async () => {
    const a = api(app, await login(app, 's.ali'));
    const made = (await a.post('/api/me/achievements', {
      ...claim,
      detail: 'Shipped to one faculty, 300 users.',
      year: '2025',
      evidenceUrl: 'https://example.test/seat-finder',
    })).json();
    const res = await a.patch(`/api/me/achievements/${made.id}`, { pinned: true });
    expect(res.statusCode).toBe(200);
    // `.partial()` keeping the schema's defaults used to blank all three here.
    expect(res.json()).toMatchObject({
      pinned: true,
      detail: 'Shipped to one faculty, 300 users.',
      year: '2025',
      evidenceUrl: 'https://example.test/seat-finder',
      title: claim.title,
    });
    const row = await prisma.achievement.findUniqueOrThrow({ where: { id: made.id } });
    expect(row).toMatchObject({ detail: 'Shipped to one faculty, 300 users.', year: '2025' });
  });

  it('is not someone else"s to edit or delete', async () => {
    const target = await verified();
    const mona = api(app, await login(app, 's.mona'));
    expect((await mona.patch(`/api/me/achievements/${target.id}`, { title: 'Mine now' })).statusCode).toBe(404);
    expect((await mona.delete(`/api/me/achievements/${target.id}`)).statusCode).toBe(404);
  });

  it('deletes my own', async () => {
    const a = api(app, await login(app, 's.ali'));
    const made = (await a.post('/api/me/achievements', claim)).json();
    expect((await a.delete(`/api/me/achievements/${made.id}`)).statusCode).toBe(204);
    expect(await prisma.achievement.findUnique({ where: { id: made.id } })).toBeNull();
  });
});

describe('verification', () => {
  it('queues the claims of students on the staff member"s own courses', async () => {
    const hana = api(app, await login(app, 'ta.hana')); // CSE362c
    const items = (await hana.get('/api/verification/queue')).json().items;
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i: { state: string }) => i.state === 'claimed')).toBe(true);
    expect(items[0].student).toMatchObject({ universityId: expect.any(String) });

    const lina = api(app, await login(app, 'ta.lina')); // LANG101 only
    expect((await lina.get('/api/verification/queue')).json().items).toEqual([]);
  });

  it('is staff work', async () => {
    const student = api(app, await login(app, 's.ali'));
    expect((await student.get('/api/verification/queue')).statusCode).toBe(403);
  });

  it('records who countersigned and when', async () => {
    const a = api(app, await login(app, 's.sara'));
    const made = (await a.post('/api/me/achievements', claim)).json();
    const hana = api(app, await login(app, 'ta.hana'));
    const res = await hana.post(`/api/achievements/${made.id}/verify`, { state: 'verified' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ state: 'verified', verifiedBy: 'Hana Mostafa' });
    expect(res.json().verifiedAt).toEqual(expect.any(String));
  });

  it('rejects as well as verifies, and only on a staff member"s own students', async () => {
    const a = api(app, await login(app, 's.sara'));
    const made = (await a.post('/api/me/achievements', claim)).json();
    const lina = api(app, await login(app, 'ta.lina'));
    expect((await lina.post(`/api/achievements/${made.id}/verify`, { state: 'verified' })).statusCode).toBe(404);
    const hana = api(app, await login(app, 'ta.hana'));
    expect((await hana.post(`/api/achievements/${made.id}/verify`, { state: 'rejected' })).json().state).toBe('rejected');
    expect((await hana.post(`/api/achievements/${made.id}/verify`, { state: 'maybe' })).statusCode).toBe(400);
  });
});
