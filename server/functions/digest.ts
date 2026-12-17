import { Pool } from 'pg';
import { attachDatabasePool } from '@neon/functions';
import { runDeadlineDigest, type Exec } from '../src/jobs/deadlineDigest.js';
import { authorizeDigest } from '../src/jobs/digestAuth.js';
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

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'GET') {
      // A liveness probe, with nothing behind it that a stranger could use.
      return Response.json({ ok: true, job: 'deadline-digest' });
    }
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, POST' } });
    }

    const auth = await authorizeDigest(request);
    if (!auth.ok) return Response.json({ error: 'Not authorized to run this job.' }, { status: auth.status });

    try {
      const result = await runDeadlineDigest(exec, send);
      console.log(
        `[deadline-digest] via=${auth.via} mailed=${result.mailed} claimed=${result.claimed} released=${result.released}`,
      );
      return Response.json({ ok: true, ...result, via: auth.via });
    } catch (err) {
      console.error('[deadline-digest]', err);
      return Response.json({ error: 'The job failed. See the branch logs.' }, { status: 500 });
    }
  },
};
