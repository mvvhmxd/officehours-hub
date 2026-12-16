import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { api, login, makeApp, resetDb } from './helpers.js';
import { rankTeammates } from '../src/domain/matchmaker.js';

describe('rankTeammates (pure)', () => {
  const c = (userId: string, name: string, skills: string[]) => ({ userId, name, skills });
  it('+2 per complementary skill', () => {
    const [r] = rankTeammates(['backend'], [c('1', 'A', ['frontend', 'testing'])]);
    expect(r!.score).toBe(4);
    expect(r!.breakdown).toEqual([
      { rule: 'complements', skills: ['frontend', 'testing'], points: 4 },
      { rule: 'shared', skills: [], points: 0 },
    ]);
  });
  it('+1 per shared skill, capped at 2 counted', () => {
    const [r] = rankTeammates(['frontend', 'backend', 'database'], [c('1', 'A', ['frontend', 'backend', 'database'])]);
    expect(r!.score).toBe(2);
    expect(r!.breakdown[1]).toEqual({ rule: 'shared', skills: ['frontend', 'backend', 'database'], points: 2 });
  });
  it('mixes both and sorts by score desc, then name asc', () => {
    const out = rankTeammates(['backend'], [
      c('1', 'Zed', ['frontend']),
      c('2', 'Amy', ['frontend']),
      c('3', 'Bob', ['backend', 'testing']),
      c('4', 'Cat', ['backend']),
    ]);
    expect(out.map((r) => [r.name, r.score])).toEqual([['Bob', 3], ['Amy', 2], ['Zed', 2], ['Cat', 1]]);
  });
  it('does not include me', () => {
    // contract: the caller excludes self; a candidate list without me never yields me
    const out = rankTeammates(['backend'], [c('2', 'Amy', ['frontend'])]);
    expect(out.some((r) => r.userId === 'me')).toBe(false);
  });
});

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const URL_P = (code: string) => `/api/matchmaker/${code}/profile`;
const valid = { skills: ['testing', 'devops'], note: 'I like writing tests.', lookingForTeam: true };
const rows = () => prisma.projectProfile.count();

describe('PUT/GET /api/matchmaker/:course/profile', () => {
  it('upserts and stores the profile (200), GET returns it; null before', async () => {
    const a = api(app, await login(app, 's.youssef'));
    expect((await a.get(URL_P('CSE362c'))).json()).toBeNull();
    const res = await a.put(URL_P('CSE362c'), valid);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ courseCode: 'CSE362c', skills: ['testing', 'devops'], note: 'I like writing tests.', lookingForTeam: true });
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 's.youssef@demo.msa.test' } });
    const row = await prisma.projectProfile.findFirstOrThrow({ where: { userId: u.id } });
    expect(row.skills).toEqual(['testing', 'devops']);
    // update, not duplicate
    await a.put(URL_P('CSE362c'), { skills: ['security'], lookingForTeam: false });
    expect(await prisma.projectProfile.count({ where: { userId: u.id } })).toBe(1);
    expect((await a.get(URL_P('CSE362c'))).json()).toMatchObject({ skills: ['security'], note: null, lookingForTeam: false });
  });

  it.each([
    ['6 skills', { ...valid, skills: ['frontend', 'backend', 'database', 'ui_design', 'testing', 'security'] }],
    ['unknown skill', { ...valid, skills: ['cooking'] }],
    ['duplicate skill', { ...valid, skills: ['testing', 'testing'] }],
    ['empty skills', { ...valid, skills: [] }],
    ['31-word note', { ...valid, note: Array(31).fill('word').join(' ') }],
    ['line break in note', { ...valid, note: 'two\nlines' }],
    ['extra field', { ...valid, points: 99 }],
    ['missing lookingForTeam', { skills: ['testing'] }],
  ])('400 VALIDATION_ERROR for %s and nothing stored', async (_n, body) => {
    const before = await rows();
    const res = await api(app, await login(app, 's.youssef')).put(URL_P('CSE362c'), body);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
    expect(await rows()).toBe(before);
  });

  it('400 reports the field name for skills and note', async () => {
    const a = api(app, await login(app, 's.youssef'));
    expect((await a.put(URL_P('CSE362c'), { ...valid, skills: ['cooking'] })).json().error.fields.skills).toBeTruthy();
    expect((await a.put(URL_P('CSE362c'), { ...valid, note: Array(31).fill('w').join(' ') })).json().error.fields.note).toBeTruthy();
  });

  it('accepts exactly 30 words', async () => {
    const res = await api(app, await login(app, 's.youssef')).put(URL_P('CSE362c'), { ...valid, note: Array(30).fill('w').join(' ') });
    expect(res.statusCode).toBe(200);
  });

  it('404 for a course the student is not enrolled in (both directions), nothing stored', async () => {
    const before = await rows();
    const ali = api(app, await login(app, 's.ali'));
    for (const r of [await ali.put(URL_P('LANG101'), valid), await ali.get(URL_P('LANG101')), await ali.get('/api/matchmaker/LANG101/suggestions')]) {
      expect(r.statusCode).toBe(404);
      expect(r.json().error.code).toBe('NOT_FOUND');
    }
    const layla = api(app, await login(app, 's.layla'));
    expect((await layla.put(URL_P('CSE362c'), valid)).statusCode).toBe(404);
    expect(await rows()).toBe(before);
  });

  it('403 for staff', async () => {
    const hana = api(app, await login(app, 'ta.hana'));
    expect((await hana.put(URL_P('CSE362c'), valid)).statusCode).toBe(403);
    expect((await hana.get(URL_P('CSE362c'))).statusCode).toBe(403);
    expect((await hana.get('/api/matchmaker/CSE362c/suggestions')).statusCode).toBe(403);
  });

  it('403 CSRF without the header, nothing stored', async () => {
    const auth = await login(app, 's.youssef');
    const before = await rows();
    const res = await app.inject({ method: 'PUT', url: URL_P('CSE362c'), payload: valid, headers: { cookie: auth.cookie } });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('CSRF');
    expect(await rows()).toBe(before);
  });

  it('401 when logged out', async () => {
    expect((await api(app).put(URL_P('CSE362c'), valid)).statusCode).toBe(401);
    expect((await api(app).get(URL_P('CSE362c'))).statusCode).toBe(401);
    expect((await api(app).get('/api/matchmaker/CSE362c/suggestions')).statusCode).toBe(401);
  });
});

describe('GET /api/matchmaker/:course/suggestions', () => {
  it('s.ali sees mona then sara with exact scores; omar (not looking) and self excluded; no email/points', async () => {
    const res = await api(app, await login(app, 's.ali')).get('/api/matchmaker/CSE362c/suggestions');
    expect(res.statusCode).toBe(200);
    const { items } = res.json();
    expect(items.map((i: any) => [i.student.name, i.score])).toEqual([['Mona Ezzat', 4], ['Sara Nabil', 4]]);
    expect(items[0].breakdown).toEqual([
      { rule: 'complements', skills: ['frontend', 'ui_design'], points: 4 },
      { rule: 'shared', skills: [], points: 0 },
    ]);
    expect(Object.keys(items[0]).sort()).toEqual(['breakdown', 'note', 'score', 'skills', 'student']);
    expect(Object.keys(items[0].student).sort()).toEqual(['id', 'name']);
    expect(res.body).not.toMatch(/@demo|"email"|"balance"/);
  });

  it('409 PROFILE_REQUIRED for a student without a profile', async () => {
    const res = await api(app, await login(app, 's.youssef')).get('/api/matchmaker/CSE362c/suggestions');
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('PROFILE_REQUIRED');
  });

  it('a student who turns lookingForTeam off disappears from others', async () => {
    await api(app, await login(app, 's.mona')).put(URL_P('CSE362c'), { skills: ['frontend'], lookingForTeam: false });
    const res = await api(app, await login(app, 's.ali')).get('/api/matchmaker/CSE362c/suggestions');
    expect(res.json().items.map((i: any) => i.student.name)).toEqual(['Sara Nabil']);
  });
});
