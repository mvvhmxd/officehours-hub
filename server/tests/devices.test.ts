import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../src/db.js';
import { login, makeApp, resetDb, type Auth } from './helpers.js';
import { MAX_TRUSTED_DEVICES, TRUST_DAYS } from '../src/routes/devices.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => { await resetDb(); });
afterAll(async () => { await app.close(); await prisma.$disconnect(); });

/**
 * A browser, not just a session: these calls carry the device cookie back, because which
 * device is the current one is decided by a cookie the server set.
 */
function browser(auth: Auth, userAgent = 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36') {
  let deviceCookie: string | null = null;
  const call = async (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: unknown) => {
    const cookies = [auth.cookie, ...(deviceCookie ? [deviceCookie] : [])].join('; ');
    const res = await app.inject({
      method,
      url,
      payload: payload as object | undefined,
      headers: { cookie: cookies, 'x-csrf-token': auth.csrfToken, 'user-agent': userAgent },
    });
    const set = res.cookies.find((c) => c.name === 'ohh_device');
    if (set) deviceCookie = set.value ? `ohh_device=${set.value}` : null;
    return res;
  };
  return {
    get: (url: string) => call('GET', url),
    post: (url: string, body?: unknown) => call('POST', url, body ?? {}),
    delete: (url: string) => call('DELETE', url),
    hasDeviceCookie: () => deviceCookie !== null,
  };
}

describe('POST /api/me/devices', () => {
  it('trusts this browser for ninety days and labels it from the user agent', async () => {
    const b = browser(await login(app, 's.ali'));
    const res = await b.post('/api/me/devices');
    expect(res.statusCode).toBe(201);
    const device = res.json();
    expect(device).toMatchObject({ label: 'Chrome on Windows', isCurrent: true });
    const days = (new Date(device.expiresAt).getTime() - new Date(device.trustedAt).getTime()) / 86_400_000;
    expect(Math.round(days)).toBe(TRUST_DAYS);
    expect(b.hasDeviceCookie()).toBe(true);
  });

  it('is idempotent for the same browser: trusting twice is one device', async () => {
    const b = browser(await login(app, 's.ali'));
    const first = (await b.post('/api/me/devices')).json();
    const second = (await b.post('/api/me/devices')).json();
    expect(second.id).toBe(first.id);
    expect((await b.get('/api/me/devices')).json().items).toHaveLength(1);
  });

  it('refuses the third device with 409', async () => {
    const auth = await login(app, 's.ali');
    expect((await browser(auth).post('/api/me/devices')).statusCode).toBe(201);
    expect((await browser(auth, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1').post('/api/me/devices')).statusCode).toBe(201);
    const third = await browser(auth, 'Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0').post('/api/me/devices');
    expect(third.statusCode).toBe(409);
    expect(third.json().error.code).toBe('DEVICE_LIMIT');
    expect(await prisma.trustedDevice.count()).toBe(MAX_TRUSTED_DEVICES);
  });
});

describe('GET /api/me/devices', () => {
  it('lists live devices only, and marks the one asking', async () => {
    const auth = await login(app, 's.ali');
    const mine = browser(auth);
    await mine.post('/api/me/devices');
    const other = browser(auth, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1');
    await other.post('/api/me/devices');

    const listed = (await mine.get('/api/me/devices')).json();
    expect(listed.items).toHaveLength(2);
    expect(listed.items.filter((d: { isCurrent: boolean }) => d.isCurrent)).toHaveLength(1);
    expect(listed).toMatchObject({ max: MAX_TRUSTED_DEVICES, trustDays: TRUST_DAYS });

    // An expired trust is over, whether or not the row is still there.
    await prisma.trustedDevice.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await mine.get('/api/me/devices')).json().items).toEqual([]);
    // ...and it no longer counts against the two.
    expect((await browser(auth).post('/api/me/devices')).statusCode).toBe(201);
  });

  it('needs a session', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/me/devices' });
    expect(res.statusCode).toBe(401);
  });
});

describe('DELETE /api/me/devices/:id', () => {
  it('ends the session when the current device is the one revoked', async () => {
    const auth = await login(app, 's.ali');
    const b = browser(auth);
    const device = (await b.post('/api/me/devices')).json();
    expect((await b.delete(`/api/me/devices/${device.id}`)).statusCode).toBe(204);
    expect(await prisma.trustedDevice.count()).toBe(0);
    // The sign-in went with it.
    expect((await b.get('/api/auth/me')).statusCode).toBe(401);
  });

  it('leaves the session alone when another device is revoked', async () => {
    const auth = await login(app, 's.ali');
    const mine = browser(auth);
    await mine.post('/api/me/devices');
    const other = browser(auth, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1');
    const otherDevice = (await other.post('/api/me/devices')).json();

    expect((await mine.delete(`/api/me/devices/${otherDevice.id}`)).statusCode).toBe(204);
    expect((await mine.get('/api/auth/me')).statusCode).toBe(200);
    expect(await prisma.trustedDevice.count()).toBe(1);
  });

  it('404s for a device that is not mine', async () => {
    const ali = browser(await login(app, 's.ali'));
    const device = (await ali.post('/api/me/devices')).json();
    const mona = browser(await login(app, 's.mona'));
    expect((await mona.delete(`/api/me/devices/${device.id}`)).statusCode).toBe(404);
  });
});
