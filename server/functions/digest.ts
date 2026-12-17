import { timingSafeEqual } from 'node:crypto';
import { Pool } from 'pg';
import { attachDatabasePool } from '@neon/functions';
import { parseTriggerDelivery } from '@neon/functions/triggers';
import { runDeadlineDigest, type Exec } from '../src/jobs/deadlineDigest.js';
import type { Mail } from '../src/mail.js';

/**
 * The deadline spreadsheet, as a Neon Function.
 *
 * An hourly Function Trigger POSTs here, so the job runs next to the data and does not need
 * the API process to stay alive — which it cannot on serverless hosting. The job itself is
 * `src/jobs/deadlineDigest.ts`, shared with the API: this file is the driver and the door.
 *
 * `DATABASE_URL` is injected by Neon. The pool is module-scope so it is reused across
 * invocations on the same isolate, and `attachDatabasePool` keeps an idle disconnect from
 * taking the isolate down with it.
 */

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
attachDatabasePool(pool);

const exec: Exec = async (sql, params) => (await pool.query(sql, params as unknown[])).rows;

/** No SMTP transport here either: the message is logged, and the log is the branch's log. */
async function send(mail: Mail) {
  console.log(
    `[mail] to=${mail.to} subject=${JSON.stringify(mail.subject)}`
    + (mail.attachments?.length ? ` attachments=${mail.attachments.map((a) => a.filename).join(',')}` : '')
    + `\n${mail.text}`
    + (mail.attachments?.[0] ? `\n--- ${mail.attachments[0].filename} ---\n${mail.attachments[0].content}` : ''),
  );
}

/**
 * The URL is public, so every caller is checked. Two are allowed and no others: a trigger
 * delivery, which Neon signs by sending `x-neon-trigger-invocation-id` (the Functions proxy
 * strips that header from client requests, so its presence and match with the body is the
 * proof), and a human with `DIGEST_SECRET`.
 *
 * `parseTriggerDelivery` **returns** its outcome rather than throwing, so `parsed.ok` is the
 * only thing that may be trusted here.
 */
async function authorize(request: Request): Promise<{ ok: true; via: 'trigger' | 'manual' } | { ok: false; status: number }> {
  const secret = process.env.DIGEST_SECRET;
  const offered = request.headers.get('x-digest-secret');
  if (secret && offered) {
    const a = Buffer.from(offered);
    const b = Buffer.from(secret);
    if (a.length === b.length && timingSafeEqual(a, b)) return { ok: true, via: 'manual' };
    return { ok: false, status: 403 };
  }

  const parsed = await parseTriggerDelivery(request.clone());
  if (parsed.ok) return { ok: true, via: 'trigger' };
  return { ok: false, status: parsed.error === 'invalid_body' ? 400 : 401 };
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'GET') {
      // A liveness probe, with nothing behind it that a stranger could use.
      return Response.json({ ok: true, job: 'deadline-digest' });
    }
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, POST' } });
    }

    const auth = await authorize(request);
    if (!auth.ok) return Response.json({ error: 'Not authorized to run this job.' }, { status: auth.status });

    try {
      const mailed = await runDeadlineDigest(exec, send);
      console.log(`[deadline-digest] via=${auth.via} mailed=${mailed}`);
      return Response.json({ ok: true, mailed, via: auth.via });
    } catch (err) {
      console.error('[deadline-digest]', err);
      return Response.json({ error: 'The job failed. See the branch logs.' }, { status: 500 });
    }
  },
};
