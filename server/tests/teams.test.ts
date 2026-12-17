import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { api, login, makeApp, resetDb } from './helpers.js';
import { runDeadlineDigest } from '../src/jobs/deadlineDigest.js';
import { prismaExec } from '../src/jobs/prismaExec.js';
import { clearOutbox, outbox } from '../src/mail.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); clearOutbox(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

const call = {
  kind: 'hackathon',
  title: 'Weekend hackathon team',
  description: 'Two days, one build.',
  sourceUrl: '',
  teamSpec: 'One on the interface, one on the API.',
  minSize: 2,
  maxSize: 3,
  eligibility: { minCgpa: null, minYearLevel: null, minPreviousProjectMark: null },
  courseCode: 'CSE362c',
  deadline: inDays(10),
};

const titles = (body: { items: { title: string }[] }) => body.items.map((t) => t.title);

describe('GET /api/teams', () => {
  it('hides a student-raised call until it is listed, but not from its owner or from staff', async () => {
    const ali = api(app, await login(app, 's.ali'));
    expect(titles((await ali.get('/api/teams')).json())).not.toContain('Looking for two teammates for a hackathon');

    const mona = api(app, await login(app, 's.mona')); // the owner
    expect(titles((await mona.get('/api/teams')).json())).toContain('Looking for two teammates for a hackathon');

    const hana = api(app, await login(app, 'ta.hana')); // has to read it to decide
    expect(titles((await hana.get('/api/teams')).json())).toContain('Looking for two teammates for a hackathon');
  });

  it('filters by kind and refuses an unknown one', async () => {
    const a = api(app, await login(app, 'ta.hana'));
    const only = (await a.get('/api/teams?kind=course_project')).json();
    expect(only.items.every((t: { kind: string }) => t.kind === 'course_project')).toBe(true);
    expect((await a.get('/api/teams?kind=sportsday')).statusCode).toBe(400);
  });

  it('shows a student only their own pitch', async () => {
    const team = await prisma.teamCall.findFirstOrThrow({ where: { kind: 'COURSE_PROJECT' } });
    const sara = api(app, await login(app, 's.sara'));
    await sara.post(`/api/teams/${team.id}/applications`, { pitch: 'I can test.' });
    const seen = (await sara.get(`/api/teams/${team.id}`)).json();
    expect(seen.applications).toHaveLength(1);
    expect(seen.applications[0].applicantName).toBe('Sara Nabil');

    const owner = api(app, await login(app, 'prof.nadia'));
    expect((await owner.get(`/api/teams/${team.id}`)).json().applications.length).toBeGreaterThan(1);
  });
});

describe('POST /api/teams', () => {
  it('publishes a staff call at once and makes the owner a member', async () => {
    const a = api(app, await login(app, 'ta.hana'));
    const res = await a.post('/api/teams', call);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      needsStaffApproval: false, approvedBy: null, ownerRole: 'ta', courseCode: 'CSE362c',
    });
    expect(res.json().members).toHaveLength(1);
  });

  it('holds a student call back for approval', async () => {
    const a = api(app, await login(app, 's.sara'));
    const made = (await a.post('/api/teams', call)).json();
    expect(made.needsStaffApproval).toBe(true);
    const ali = api(app, await login(app, 's.ali'));
    expect(titles((await ali.get('/api/teams')).json())).not.toContain(call.title);

    const hana = api(app, await login(app, 'ta.hana'));
    const approved = await hana.post(`/api/teams/${made.id}/approve`);
    expect(approved.statusCode).toBe(200);
    expect(approved.json().approvedBy).toBe('Hana Mostafa');
    expect(titles((await ali.get('/api/teams')).json())).toContain(call.title);
    expect((await hana.post(`/api/teams/${made.id}/approve`)).statusCode).toBe(409);
  });

  it('checks the sizes and the deadline', async () => {
    const a = api(app, await login(app, 'ta.hana'));
    expect((await a.post('/api/teams', { ...call, minSize: 4, maxSize: 2 })).statusCode).toBe(400);
    expect((await a.post('/api/teams', { ...call, deadline: inDays(-1) })).statusCode).toBe(400);
    expect((await a.post('/api/teams', { ...call, courseCode: 'NOPE999' })).statusCode).toBe(400);
    expect((await a.post('/api/teams', { ...call, title: '' })).statusCode).toBe(400);
  });

  it('is the owner"s to change, and nobody else"s', async () => {
    const hana = api(app, await login(app, 'ta.hana'));
    const made = (await hana.post('/api/teams', call)).json();
    expect((await hana.patch(`/api/teams/${made.id}`, { title: 'Renamed' })).json().title).toBe('Renamed');
    const karim = api(app, await login(app, 'ta.karim'));
    expect((await karim.patch(`/api/teams/${made.id}`, { title: 'Mine' })).statusCode).toBe(403);
    expect((await karim.delete(`/api/teams/${made.id}`)).statusCode).toBe(403);
    expect((await hana.delete(`/api/teams/${made.id}`)).statusCode).toBe(204);
  });

  it('a one-field patch leaves the rest of the call alone', async () => {
    const hana = api(app, await login(app, 'ta.hana'));
    const made = (await hana.post('/api/teams', { ...call, sourceUrl: 'https://example.test/rubric' })).json();
    const res = await hana.patch(`/api/teams/${made.id}`, { title: 'Renamed, same call' });
    expect(res.statusCode).toBe(200);
    // `.partial()` keeping the schema's defaults used to blank all of these on a rename.
    expect(res.json()).toMatchObject({
      title: 'Renamed, same call',
      description: call.description,
      teamSpec: call.teamSpec,
      sourceUrl: 'https://example.test/rubric',
      eligibility: call.eligibility,
    });
    expect(res.json().course?.code ?? res.json().courseCode).toBe('CSE362c');
  });

  it('lets staff decline a student call by withdrawing it', async () => {
    const sara = api(app, await login(app, 's.sara'));
    const made = (await sara.post('/api/teams', call)).json();
    const hana = api(app, await login(app, 'ta.hana'));
    expect((await hana.delete(`/api/teams/${made.id}`)).statusCode).toBe(204);
    expect(await prisma.teamCall.findUnique({ where: { id: made.id } })).toBeNull();
  });
});

describe('applying', () => {
  const courseProject = () => prisma.teamCall.findFirstOrThrow({ where: { kind: 'COURSE_PROJECT' } });

  it('re-checks eligibility on the server, whatever the client decided', async () => {
    const team = await courseProject(); // minCgpa 3, minYearLevel 3
    const omar = api(app, await login(app, 's.omar')); // CGPA 2.6, year 2
    const res = await omar.post(`/api/teams/${team.id}/applications`, { pitch: 'Let me in.' });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('NOT_ELIGIBLE');
    expect(res.json().error.message).toMatch(/CGPA/);
    expect(await prisma.teamApplication.count({ where: { applicant: { email: 's.omar@demo.msa.test' } } })).toBe(0);
  });

  it('does not block on a rule it cannot decide', async () => {
    const team = await courseProject();
    const sara = api(app, await login(app, 's.sara')); // year 3, no CGPA on file
    expect((await sara.post(`/api/teams/${team.id}/applications`, { pitch: 'I can test.' })).statusCode).toBe(201);
  });

  it('refuses twice, refuses a member, and refuses after the deadline', async () => {
    const team = await courseProject();
    const mona = api(app, await login(app, 's.mona'));
    expect((await mona.post(`/api/teams/${team.id}/applications`, { pitch: 'Interface.' })).statusCode).toBe(201);
    expect((await mona.post(`/api/teams/${team.id}/applications`, { pitch: 'Again.' })).statusCode).toBe(409);

    await prisma.teamCall.update({ where: { id: team.id }, data: { deadline: new Date(Date.now() - 1000) } });
    const sara = api(app, await login(app, 's.sara'));
    const closed = await sara.post(`/api/teams/${team.id}/applications`, { pitch: 'Late.' });
    expect(closed.statusCode).toBe(409);
    expect(closed.json().error.code).toBe('CLOSED');
  });

  it('refuses an application to a call that is not listed yet', async () => {
    const hidden = await prisma.teamCall.findFirstOrThrow({ where: { needsStaffApproval: true, approvedById: null } });
    const sara = api(app, await login(app, 's.sara'));
    // Not listed, so the student cannot even see it.
    expect((await sara.post(`/api/teams/${hidden.id}/applications`, { pitch: 'Hello.' })).statusCode).toBe(404);
  });
});

describe('deciding', () => {
  it('adds a member on approval and refuses past maxSize', async () => {
    const nadia = api(app, await login(app, 'prof.nadia'));
    const team = (await nadia.post('/api/teams', {
      ...call, minSize: 1, maxSize: 2, eligibility: { minCgpa: null, minYearLevel: null, minPreviousProjectMark: null },
    })).json();

    const mona = api(app, await login(app, 's.mona'));
    const sara = api(app, await login(app, 's.sara'));
    await mona.post(`/api/teams/${team.id}/applications`, { pitch: 'Interface.' });
    await sara.post(`/api/teams/${team.id}/applications`, { pitch: 'Testing.' });
    const pending = await prisma.teamApplication.findMany({ where: { teamId: team.id }, orderBy: { createdAt: 'asc' } });

    const first = await nadia.post(`/api/applications/${pending[0]!.id}/decision`, { state: 'approved' });
    expect(first.statusCode).toBe(200);
    expect(first.json().members).toHaveLength(2); // the owner and the new member

    const second = await nadia.post(`/api/applications/${pending[1]!.id}/decision`, { state: 'approved' });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe('FULL');
    expect(await prisma.teamMember.count({ where: { teamId: team.id } })).toBe(2);

    // Declining is always available, full or not.
    expect((await nadia.post(`/api/applications/${pending[1]!.id}/decision`, { state: 'declined' })).statusCode).toBe(200);
    expect((await nadia.post(`/api/applications/${pending[1]!.id}/decision`, { state: 'declined' })).statusCode).toBe(409);
  });

  it('is the owner"s decision alone', async () => {
    const team = await prisma.teamCall.findFirstOrThrow({ where: { kind: 'COURSE_PROJECT' } });
    const application = await prisma.teamApplication.findFirstOrThrow({ where: { teamId: team.id } });
    const hana = api(app, await login(app, 'ta.hana'));
    expect((await hana.post(`/api/applications/${application.id}/decision`, { state: 'approved' })).statusCode).toBe(403);
    const ali = api(app, await login(app, 's.ali'));
    expect((await ali.post(`/api/applications/${application.id}/decision`, { state: 'approved' })).statusCode).toBe(403);
  });
});

describe('the spreadsheet', () => {
  it('exports teams, names, IDs, groups and titles to the owner', async () => {
    const team = await prisma.teamCall.findFirstOrThrow({ where: { kind: 'COURSE_PROJECT' } });
    const nadia = api(app, await login(app, 'prof.nadia'));
    const res = await nadia.get(`/api/teams/${team.id}/export`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.body).toContain('Title,Kind,Course,Owner,Deadline,Member name,Student ID,Group role');
    expect(res.body).toContain('Prof. Nadia Fouad');
    expect(res.body.startsWith('\uFEFF')).toBe(true);
  });

  it('is not open to anyone else', async () => {
    const team = await prisma.teamCall.findFirstOrThrow({ where: { kind: 'COURSE_PROJECT' } });
    const ali = api(app, await login(app, 's.ali'));
    expect((await ali.get(`/api/teams/${team.id}/export`)).statusCode).toBe(403);
  });

  it('mails the owning staff member once after the deadline', async () => {
    const team = await prisma.teamCall.findFirstOrThrow({ where: { kind: 'COURSE_PROJECT' } });
    await prisma.teamCall.update({ where: { id: team.id }, data: { deadline: new Date(Date.now() - 1000) } });

    expect(await runDeadlineDigest(prismaExec)).toMatchObject({ mailed: 1, claimed: 1, released: 0 });
    const mail = outbox.at(-1)!;
    expect(mail.to).toBe('prof.nadia@demo.msa.test');
    expect(mail.attachments![0]!.filename).toBe('teams.csv');
    expect(mail.attachments![0]!.content).toContain('Member name');

    // A second pass does not mail the same professor again.
    clearOutbox();
    expect(await runDeadlineDigest(prismaExec)).toMatchObject({ mailed: 0, claimed: 0 });
    expect(outbox).toHaveLength(0);
  });

  it('does not mail a student who raised a call', async () => {
    await prisma.teamCall.updateMany({ where: { kind: 'COURSE_PROJECT' }, data: { digestSentAt: new Date() } });
    await prisma.teamCall.updateMany({
      where: { owner: { role: 'STUDENT' } },
      data: { deadline: new Date(Date.now() - 1000) },
    });
    // The student's own call is claimed (so it is not reconsidered) but nothing is mailed.
    const result = await runDeadlineDigest(prismaExec);
    expect(result.mailed).toBe(0);
    expect(outbox).toHaveLength(0);
  });
});
