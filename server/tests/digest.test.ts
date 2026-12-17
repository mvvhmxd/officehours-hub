import { describe, it, expect, vi } from 'vitest';
import { authorizeDigest } from '../src/jobs/digestAuth.js';
import { runDeadlineDigest, type Exec } from '../src/jobs/deadlineDigest.js';
import type { Mail } from '../src/mail.js';

/**
 * The digest's two hazards, tested without a database or a deployment.
 *
 * The gate: the Function's URL is public, so `authorizeDigest` is the whole of its security.
 * The job: it runs from two places at once — the API's timer and the hourly trigger — so the
 * claim must be atomic, and a failed mail must not consume the only attempt.
 *
 * `fakeDb` stands in for Postgres with enough fidelity for both: `UPDATE … WHERE
 * digestSentAt IS NULL … RETURNING id` claims each row exactly once, whoever asks first.
 */

const SECRET = 'a-very-secret-value';

const delivery = (invocationId: string, bodyId = invocationId) =>
  new Request('https://fn.example/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-neon-trigger-invocation-id': invocationId },
    body: JSON.stringify({
      version: 1,
      invocation_id: bodyId,
      trigger: { type: 'schedule', id: 'trigger-1', name: 'deadline-digest-hourly' },
      data: { scheduled_at: '2026-12-17T20:00:00Z' },
    }),
  });

describe('digest authorization', () => {
  it('refuses a caller with no credential at all', async () => {
    const r = new Request('https://fn.example/', { method: 'POST' });
    expect(await authorizeDigest(r, SECRET)).toEqual({ ok: false, status: 401 });
  });

  it('refuses a wrong secret with 403, and does not fall through to the trigger path', async () => {
    const r = new Request('https://fn.example/', { method: 'POST', headers: { 'x-digest-secret': 'wrong' } });
    expect(await authorizeDigest(r, SECRET)).toEqual({ ok: false, status: 403 });
  });

  it('refuses a secret of the right shape but the wrong value', async () => {
    const r = new Request('https://fn.example/', {
      method: 'POST',
      headers: { 'x-digest-secret': 'a-very-secret-valuE' },
    });
    expect(await authorizeDigest(r, SECRET)).toEqual({ ok: false, status: 403 });
  });

  it('refuses every caller when the deployment has no secret configured', async () => {
    const r = new Request('https://fn.example/', { method: 'POST', headers: { 'x-digest-secret': 'anything' } });
    expect(await authorizeDigest(r, undefined)).toEqual({ ok: false, status: 403 });
    expect(await authorizeDigest(r, '')).toEqual({ ok: false, status: 403 });
  });

  it('admits the correct secret', async () => {
    const r = new Request('https://fn.example/', { method: 'POST', headers: { 'x-digest-secret': SECRET } });
    expect(await authorizeDigest(r, SECRET)).toEqual({ ok: true, via: 'manual' });
  });

  it('admits a genuine trigger delivery', async () => {
    expect(await authorizeDigest(delivery('inv-1'), SECRET)).toEqual({ ok: true, via: 'trigger' });
  });

  it('refuses a forged trigger header whose body does not match', async () => {
    // What an attacker can write: a header they chose, over a body they chose.
    expect(await authorizeDigest(delivery('inv-forged', 'inv-other'), SECRET)).toEqual({ ok: false, status: 401 });
  });

  it('refuses a trigger header over a body that is not an invocation', async () => {
    const r = new Request('https://fn.example/', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-neon-trigger-invocation-id': 'inv-1' },
      body: JSON.stringify({ hello: 'world' }),
    });
    expect(await authorizeDigest(r, SECRET)).toEqual({ ok: false, status: 400 });
  });

  it('refuses a trigger header over an empty or unparseable body', async () => {
    const r = new Request('https://fn.example/', {
      method: 'POST',
      headers: { 'x-neon-trigger-invocation-id': 'inv-1' },
      body: 'not json',
    });
    expect(await authorizeDigest(r, SECRET)).toEqual({ ok: false, status: 400 });
  });

  it('leaves the body readable for the handler that follows', async () => {
    const r = delivery('inv-1');
    expect(await authorizeDigest(r, SECRET)).toEqual({ ok: true, via: 'trigger' });
    await expect(r.json()).resolves.toMatchObject({ invocation_id: 'inv-1' });
  });
});

interface FakeCall {
  id: string;
  deadline: Date;
  digestSentAt: Date | null;
  ownerEmail: string;
  ownerRole: 'PROFESSOR' | 'TA' | 'STUDENT';
}

/** A Postgres stand-in: the claim is atomic, as `UPDATE … RETURNING` is. */
function fakeDb(rows: FakeCall[]) {
  const execs: string[] = [];
  const exec: Exec = async (sql, params) => {
    execs.push(sql.trim().split('\n')[0]!.trim());
    if (sql.includes('RETURNING id')) {
      const now = params[0] as Date;
      const claimed = rows.filter((r) => r.deadline <= now && r.digestSentAt === null);
      for (const r of claimed) r.digestSentAt = now;
      return claimed.map((r) => ({ id: r.id }));
    }
    if (sql.includes('SET "digestSentAt" = NULL')) {
      const ids = params[0] as string[];
      for (const r of rows) if (ids.includes(r.id)) r.digestSentAt = null;
      return [];
    }
    const ids = params[0] as string[];
    return rows
      .filter((r) => ids.includes(r.id))
      .map((r) => ({
        id: r.id,
        title: `Call ${r.id}`,
        kind: 'COURSE_PROJECT',
        deadline: r.deadline,
        course_code: 'CSE362c',
        owner_name: 'Prof. Nadia Fouad',
        owner_email: r.ownerEmail,
        owner_role: r.ownerRole,
        members: [{ name: 'Ali Hassan', studentId: '231001', role: 'member' }],
      }));
  };
  return { exec, execs, rows };
}

const past = new Date('2026-12-17T19:00:00Z');
const now = new Date('2026-12-17T20:00:00Z');
const future = new Date('2026-12-31T00:00:00Z');

const closedCall = (id: string, over: Partial<FakeCall> = {}): FakeCall => ({
  id,
  deadline: past,
  digestSentAt: null,
  ownerEmail: 'prof.nadia@demo.msa.test',
  ownerRole: 'PROFESSOR',
  ...over,
});

describe('digest idempotency and concurrency', () => {
  it('mails a closed call once and never again', async () => {
    const db = fakeDb([closedCall('t1')]);
    const sent: Mail[] = [];
    const send = async (m: Mail) => void sent.push(m);

    expect(await runDeadlineDigest(db.exec, send, now)).toEqual({ mailed: 1, claimed: 1, released: 0 });
    expect(await runDeadlineDigest(db.exec, send, now)).toEqual({ mailed: 0, claimed: 0, released: 0 });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.attachments?.[0]!.filename).toBe('teams.csv');
  });

  it('leaves a call whose deadline has not passed alone', async () => {
    const db = fakeDb([closedCall('t1', { deadline: future })]);
    const sent: Mail[] = [];
    expect(await runDeadlineDigest(db.exec, async (m) => void sent.push(m), now)).toEqual({
      mailed: 0,
      claimed: 0,
      released: 0,
    });
    expect(sent).toHaveLength(0);
    expect(db.rows[0]!.digestSentAt).toBeNull();
  });

  it('mails once when two runners race: the API timer and the hourly trigger', async () => {
    const db = fakeDb([closedCall('t1'), closedCall('t2')]);
    const sent: Mail[] = [];
    // Deliberately slow, so both runs overlap the way the timer and the trigger do.
    const send = async (m: Mail) => {
      await new Promise((r) => setTimeout(r, 15));
      sent.push(m);
    };

    const [a, b] = await Promise.all([
      runDeadlineDigest(db.exec, send, now),
      runDeadlineDigest(db.exec, send, now),
    ]);

    expect(a.claimed + b.claimed).toBe(2);
    expect(a.mailed + b.mailed).toBe(1); // both calls belong to one owner: one mail
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain('2 team calls');
  });

  it('claims a student-owned call without mailing anyone', async () => {
    const db = fakeDb([closedCall('t1', { ownerRole: 'STUDENT', ownerEmail: 's.ali@demo.msa.test' })]);
    const sent: Mail[] = [];
    expect(await runDeadlineDigest(db.exec, async (m) => void sent.push(m), now)).toEqual({
      mailed: 0,
      claimed: 1,
      released: 0,
    });
    expect(sent).toHaveLength(0);
  });
});

describe('digest recovery when mail fails', () => {
  it('releases the claim so the next run retries', async () => {
    const db = fakeDb([closedCall('t1')]);
    const fail = vi.fn(async () => {
      throw new Error('smtp: connection refused');
    });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await runDeadlineDigest(db.exec, fail, now)).toEqual({ mailed: 0, claimed: 1, released: 1 });
    expect(db.rows[0]!.digestSentAt).toBeNull();

    const sent: Mail[] = [];
    expect(await runDeadlineDigest(db.exec, async (m) => void sent.push(m), now)).toEqual({
      mailed: 1,
      claimed: 1,
      released: 0,
    });
    expect(sent).toHaveLength(1);
    err.mockRestore();
  });

  it('one failing address does not stop the other owners', async () => {
    const db = fakeDb([
      closedCall('t1', { ownerEmail: 'broken@demo.msa.test' }),
      closedCall('t2', { ownerEmail: 'ta.hana@demo.msa.test', ownerRole: 'TA' }),
    ]);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sent: Mail[] = [];
    const send = async (m: Mail) => {
      if (m.to === 'broken@demo.msa.test') throw new Error('550 no such mailbox');
      sent.push(m);
    };

    expect(await runDeadlineDigest(db.exec, send, now)).toEqual({ mailed: 1, claimed: 2, released: 1 });
    expect(sent.map((m) => m.to)).toEqual(['ta.hana@demo.msa.test']);
    // The delivered one stays sent; only the failure is queued again.
    expect(db.rows.find((r) => r.id === 't2')!.digestSentAt).toEqual(now);
    expect(db.rows.find((r) => r.id === 't1')!.digestSentAt).toBeNull();
    err.mockRestore();
  });
});
