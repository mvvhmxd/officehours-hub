import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { api, login, makeApp, resetDb } from './helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const identity = {
  displayName: 'Ali H.',
  avatarUrl: null,
  age: 21,
  faculty: 'Engineering',
  department: 'Computer Science',
  motivation: 'I want to ship something people use.',
  background: 'graph',
};

describe('GET /api/me/profile', () => {
  it('needs a session', async () => {
    expect((await api(app).get('/api/me/profile')).statusCode).toBe(401);
  });

  it('derives the student"s course codes from enrollments, not from the profile row', async () => {
    const a = api(app, await login(app, 's.ali'));
    const body = (await a.get('/api/me/profile')).json();
    expect(body.student.enrolledCourseCodes).toEqual(['CSE362c']);
    expect(body.staff.courseCodes).toEqual([]);
    expect(body.identity).toMatchObject({ faculty: 'Engineering', background: 'ruled' });
    expect(body.student.achievements.length).toBeGreaterThan(0);
  });

  it('derives staff course codes from assignments', async () => {
    const a = api(app, await login(app, 'prof.nadia'));
    const body = (await a.get('/api/me/profile')).json();
    expect(body.staff.courseCodes).toEqual(['CSE341', 'CSE362c']);
    expect(body.staff.officeHoursPerWeek).toBe(4);
  });
});

describe('PUT /api/me/profile', () => {
  it('upserts identity and portfolio and returns the stored profile', async () => {
    const a = api(app, await login(app, 's.sara'));
    const res = await a.put('/api/me/profile', { identity, student: { cgpa: 3.1, level: 4 } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      identity: { displayName: 'Ali H.', age: 21, background: 'graph' },
      student: { cgpa: 3.1, level: 4 },
    });
    const row = await prisma.profile.findFirstOrThrow({ where: { user: { email: 's.sara@demo.msa.test' } } });
    expect(row.background).toBe('GRAPH');
    expect(row.level).toBe(4);
  });

  it('ignores course codes in the payload: enrollment is the truth', async () => {
    const a = api(app, await login(app, 's.sara'));
    const res = await a.put('/api/me/profile', {
      identity,
      student: { cgpa: null, level: null, enrolledCourseCodes: ['CSE341'], achievements: [] },
    });
    expect(res.json().student.enrolledCourseCodes).toEqual(['CSE362c']);
  });

  it('enforces the fifteen-word motivation, the age range and the CGPA range', async () => {
    const a = api(app, await login(app, 's.sara'));
    const long = await a.put('/api/me/profile', { identity: { ...identity, motivation: Array(16).fill('word').join(' ') } });
    expect(long.statusCode).toBe(400);
    expect(long.json().error.fields['identity.motivation']).toMatch(/15 words/);

    const young = await a.put('/api/me/profile', { identity: { ...identity, age: 9 } });
    expect(young.statusCode).toBe(400);
    expect(young.json().error.fields['identity.age']).toMatch(/15 and 99/);

    const cgpa = await a.put('/api/me/profile', { identity, student: { cgpa: 4.5, level: null } });
    expect(cgpa.statusCode).toBe(400);
    expect(cgpa.json().error.fields['student.cgpa']).toMatch(/0.00 to 4.00/);

    const bg = await a.put('/api/me/profile', { identity: { ...identity, background: 'tartan' } });
    expect(bg.statusCode).toBe(400);
  });
});

describe('GET /api/users/:id/profile', () => {
  it('is the public subset: no age', async () => {
    const ali = await prisma.user.findUniqueOrThrow({ where: { email: 's.ali@demo.msa.test' } });
    const a = api(app, await login(app, 's.mona'));
    const res = await a.get(`/api/users/${ali.id}/profile`);
    expect(res.statusCode).toBe(200);
    expect(res.json().identity).not.toHaveProperty('age');
    expect(res.json().identity).not.toHaveProperty('email');
    expect(res.json().student.enrolledCourseCodes).toEqual(['CSE362c']);
  });

  it('shows me my own age', async () => {
    const auth = await login(app, 's.ali');
    const ali = await prisma.user.findUniqueOrThrow({ where: { email: 's.ali@demo.msa.test' } });
    const res = await api(app, auth).get(`/api/users/${ali.id}/profile`);
    expect(res.json().identity.age).toBe(21);
  });

  it('404s for a user who does not exist', async () => {
    const a = api(app, await login(app, 's.ali'));
    expect((await a.get('/api/users/nobody/profile')).statusCode).toBe(404);
  });
});

describe('avatar', () => {
  const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';

  it('stores and clears the picture', async () => {
    const a = api(app, await login(app, 's.mona'));
    const res = await a.post('/api/me/avatar', { dataUrl });
    expect(res.statusCode).toBe(200);
    expect(res.json().avatarUrl).toBe(dataUrl);
    expect((await a.get('/api/me/profile')).json().identity.avatarUrl).toBe(dataUrl);

    expect((await a.delete('/api/me/avatar')).statusCode).toBe(204);
    expect((await a.get('/api/me/profile')).json().identity.avatarUrl).toBeNull();
  });

  it('refuses anything that is not an image data URL', async () => {
    const a = api(app, await login(app, 's.mona'));
    expect((await a.post('/api/me/avatar', { dataUrl: 'https://example.test/me.png' })).statusCode).toBe(400);
    expect((await a.post('/api/me/avatar', {})).statusCode).toBe(400);
  });
});
