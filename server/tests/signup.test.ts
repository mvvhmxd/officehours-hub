import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { api, login, makeApp, resetDb } from './helpers.js';
import { clearOutbox, outbox } from '../src/mail.js';
import { SIGNUP_MAX_ATTEMPTS } from '../src/domain/credentials.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); clearOutbox(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

const anon = () => api(app);
const EMAIL = '231099@eng.university.test';
const PASSWORD = 'Str0ng!pass';

const codeFromMail = () => outbox.at(-1)!.text.match(/\b(\d{6})\b/)![1]!;

async function startAndVerify(email = EMAIL, role = 'student') {
  await anon().post('/api/auth/signup/start', { email, role });
  const code = codeFromMail();
  await anon().post('/api/auth/signup/verify', { email, code });
  return code;
}

describe('POST /api/auth/signup/start', () => {
  it('mails a six-digit code and answers 202', async () => {
    const res = await anon().post('/api/auth/signup/start', { email: EMAIL, role: 'student' });
    expect(res.statusCode).toBe(202);
    expect(outbox).toHaveLength(1);
    expect(codeFromMail()).toMatch(/^\d{6}$/);
    const pending = await prisma.pendingSignup.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(pending.role).toBe('STUDENT');
    // The code itself is never stored.
    expect(pending.codeHash).not.toContain(codeFromMail());
  });

  it('answers 202 for an address that already has an account, and mails nothing', async () => {
    const res = await anon().post('/api/auth/signup/start', { email: 's.ali@demo.msa.test', role: 'student' });
    expect(res.statusCode).toBe(202);
    expect(outbox).toHaveLength(0);
    expect(await prisma.pendingSignup.count()).toBe(0);
  });

  it('refuses a personal or malformed address, which is the sender"s own mistake', async () => {
    expect((await anon().post('/api/auth/signup/start', { email: 'someone@gmail.com', role: 'student' })).statusCode).toBe(400);
    expect((await anon().post('/api/auth/signup/start', { email: 'not-an-email', role: 'student' })).statusCode).toBe(400);
    expect((await anon().post('/api/auth/signup/start', { email: EMAIL, role: 'dean' })).statusCode).toBe(400);
    expect(outbox).toHaveLength(0);
  });
});

describe('POST /api/auth/signup/verify', () => {
  it('accepts the mailed code', async () => {
    await anon().post('/api/auth/signup/start', { email: EMAIL, role: 'ta' });
    const res = await anon().post('/api/auth/signup/verify', { email: EMAIL, code: codeFromMail() });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, role: 'ta' });
    expect((await prisma.pendingSignup.findUniqueOrThrow({ where: { email: EMAIL } })).verifiedAt).not.toBeNull();
  });

  it('counts wrong tries and stops at the limit', async () => {
    await anon().post('/api/auth/signup/start', { email: EMAIL, role: 'student' });
    const wrong = codeFromMail() === '000000' ? '111111' : '000000';
    for (let i = 0; i < SIGNUP_MAX_ATTEMPTS; i += 1) {
      expect((await anon().post('/api/auth/signup/verify', { email: EMAIL, code: wrong })).statusCode).toBe(400);
    }
    const blocked = await anon().post('/api/auth/signup/verify', { email: EMAIL, code: codeFromMail() });
    expect(blocked.statusCode).toBe(429);
  });

  it('refuses an expired code without saying which it was', async () => {
    await anon().post('/api/auth/signup/start', { email: EMAIL, role: 'student' });
    await prisma.pendingSignup.update({ where: { email: EMAIL }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await anon().post('/api/auth/signup/verify', { email: EMAIL, code: codeFromMail() });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.message).toMatch(/wrong or has expired/);
  });

  it('refuses an address nobody started', async () => {
    expect((await anon().post('/api/auth/signup/verify', { email: EMAIL, code: '123456' })).statusCode).toBe(400);
    expect((await anon().post('/api/auth/signup/verify', { email: EMAIL, code: 'abc' })).statusCode).toBe(400);
  });
});

describe('POST /api/auth/signup/complete', () => {
  it('validates the ID and the password again, whatever the client checked', async () => {
    const code = await startAndVerify();
    const weak = await anon().post('/api/auth/signup/complete', { email: EMAIL, code, universityId: '231099', password: 'short1!' });
    expect(weak.statusCode).toBe(400);
    expect(weak.json().error.fields.password).toMatch(/10 characters/i);

    const badId = await anon().post('/api/auth/signup/complete', { email: EMAIL, code, universityId: '23a', password: PASSWORD });
    expect(badId.statusCode).toBe(400);
    expect(badId.json().error.fields.universityId).toMatch(/4 to 10 digits/);
    expect(await prisma.user.count({ where: { email: EMAIL } })).toBe(0);
  });

  it('refuses before the code is confirmed', async () => {
    await anon().post('/api/auth/signup/start', { email: EMAIL, role: 'student' });
    const res = await anon().post('/api/auth/signup/complete', {
      email: EMAIL, code: codeFromMail(), universityId: '231099', password: PASSWORD,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('NOT_VERIFIED');
  });

  it('creates the account, signs it in, and can trust the device in the same step', async () => {
    const code = await startAndVerify();
    const res = await anon().post('/api/auth/signup/complete', {
      email: EMAIL, code, universityId: '231099', password: PASSWORD, displayName: 'Nour Adel', trustDevice: true,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ user: { email: EMAIL, role: 'student', name: 'Nour Adel' }, deviceTrusted: true });
    expect(res.cookies.some((c) => c.name === 'ohh_session')).toBe(true);
    expect(res.cookies.some((c) => c.name === 'ohh_device')).toBe(true);

    const user = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(user.universityId).toBe('231099');
    expect(user.passwordHash).not.toBe(PASSWORD);
    expect(await prisma.trustedDevice.count({ where: { userId: user.id } })).toBe(1);
    // The pending record is spent.
    expect(await prisma.pendingSignup.count({ where: { email: EMAIL } })).toBe(0);
    // And the new credentials work on the ordinary sign-in.
    await expect(login(app, EMAIL, PASSWORD)).resolves.toMatchObject({ csrfToken: expect.any(String) });
  });

  it('names the account from the address when no display name is given', async () => {
    const code = await startAndVerify();
    const res = await anon().post('/api/auth/signup/complete', { email: EMAIL, code, universityId: '231098', password: PASSWORD });
    expect(res.json().user.name).toBe('231099');
    expect(res.json().deviceTrusted).toBe(false);
  });

  it('refuses a university ID that is already registered', async () => {
    const code = await startAndVerify();
    const res = await anon().post('/api/auth/signup/complete', {
      email: EMAIL, code, universityId: '231001', password: PASSWORD, // Ali Hassan's ID
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fields.universityId).toMatch(/already registered/);
  });
});
