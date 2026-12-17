import { sendMail, type Mail } from '../mail.js';
import { teamsToCsv, withBom, type CsvTeam } from '../domain/teamsCsv.js';
import { teamKindId } from '../domain/teams.js';
import type { TeamKind } from '@prisma/client';

/**
 * "After the Deadline Doctore get Email With Excel sheet with Teams, names, ID, Groups,
 * Title selected or created."
 *
 * One implementation, two callers: the API process runs it through Prisma, the Neon Function
 * behind the hourly trigger runs it through `pg`. A driver is passed in; nothing else differs,
 * so the job cannot drift between them.
 *
 * **Claim before sending.** The first statement stamps `digestSentAt` on every due call and
 * returns the ids it stamped, so two runners racing — the in-process timer and the trigger
 * firing in the same second — cannot both pick up the same call: the second claims nothing.
 * Reading first and marking afterwards would mail some professors twice.
 *
 * **Release on failure.** If the mail throws, that owner's calls are un-stamped and the next
 * run picks them up again. One bad address does not stop the other owners' mail, and does not
 * silently consume the only attempt.
 */

export type Exec = (sql: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

interface DueRow {
  id: string;
  title: string;
  kind: string;
  deadline: Date | string;
  course_code: string | null;
  owner_name: string;
  owner_email: string;
  owner_role: string;
  members: { name: string; studentId: string; role: string }[];
}

/** Stamps every call whose deadline has passed and is unsent, and says which it stamped. */
const CLAIM_SQL = `
  UPDATE "TeamCall"
     SET "digestSentAt" = $1
   WHERE deadline <= $1
     AND "digestSentAt" IS NULL
  RETURNING id
`;

const RELEASE_SQL = `UPDATE "TeamCall" SET "digestSentAt" = NULL WHERE id = ANY($1::text[])`;

const DETAILS_SQL = `
  SELECT t.id,
         t.title,
         t.kind::text                         AS kind,
         t.deadline,
         c.code                               AS course_code,
         u.name                               AS owner_name,
         u.email                              AS owner_email,
         u.role::text                         AS owner_role,
         COALESCE(
           JSON_AGG(
             JSON_BUILD_OBJECT(
               'name', mu.name,
               'studentId', COALESCE(mu."universityId", ''),
               'role', m.role
             ) ORDER BY m."joinedAt"
           ) FILTER (WHERE m.id IS NOT NULL),
           '[]'
         )                                    AS members
    FROM "TeamCall" t
    JOIN "User" u            ON u.id = t."ownerId"
    LEFT JOIN "Course" c     ON c.id = t."courseId"
    LEFT JOIN "TeamMember" m ON m."teamId" = t.id
    LEFT JOIN "User" mu      ON mu.id = m."userId"
   WHERE t.id = ANY($1::text[])
   GROUP BY t.id, c.code, u.name, u.email, u.role
   ORDER BY t.deadline ASC
`;

const asMembers = (value: unknown): DueRow['members'] =>
  (typeof value === 'string' ? JSON.parse(value) : (value ?? [])) as DueRow['members'];

export interface DigestResult {
  /** Owners mailed. */
  mailed: number;
  /** Calls claimed by this run. */
  claimed: number;
  /** Calls released because their mail failed, and which will be retried. */
  released: number;
}

/** Mails every owning TA or professor whose call has closed. */
export async function runDeadlineDigest(
  exec: Exec,
  send: (mail: Mail) => Promise<void> = sendMail,
  now = new Date(),
): Promise<DigestResult> {
  const claimed = (await exec(CLAIM_SQL, [now])).map((r) => String(r.id));
  if (claimed.length === 0) return { mailed: 0, claimed: 0, released: 0 };

  const rows = (await exec(DETAILS_SQL, [claimed])) as unknown as DueRow[];

  const byOwner = new Map<string, DueRow[]>();
  for (const row of rows) {
    const list = byOwner.get(row.owner_email) ?? [];
    list.push(row);
    byOwner.set(row.owner_email, list);
  }

  let mailed = 0;
  const release: string[] = [];
  for (const [, teams] of byOwner) {
    const owner = teams[0]!;
    // Students raise calls too; the brief asks for the mail to reach the owning staff member.
    // Their claim stands: there is nothing to send, so nothing to retry.
    if (owner.owner_role === 'STUDENT') continue;

    const csvTeams: CsvTeam[] = teams.map((t) => ({
      title: t.title,
      kind: teamKindId(t.kind as TeamKind),
      courseCode: t.course_code,
      ownerName: t.owner_name,
      deadline: new Date(t.deadline).toISOString(),
      members: asMembers(t.members),
    }));
    try {
      await send({
        to: owner.owner_email,
        subject: `Teams closed: ${teams.length === 1 ? owner.title : `${teams.length} calls`}`,
        text: [
          `${teams.length === 1 ? 'A team call' : `${teams.length} team calls`} you own passed its deadline.`,
          'The attached sheet lists the teams, member names, university IDs, group roles and titles.',
          '',
          ...csvTeams.map((t) => `- ${t.title} — ${t.members.length} member(s)`),
        ].join('\n'),
        attachments: [{ filename: 'teams.csv', contentType: 'text/csv;charset=utf-8', content: withBom(teamsToCsv(csvTeams)) }],
      });
      mailed += 1;
    } catch (err) {
      console.error(`[deadline-digest] mail to ${owner.owner_email} failed; releasing ${teams.length} call(s)`, err);
      release.push(...teams.map((t) => t.id));
    }
  }

  if (release.length > 0) await exec(RELEASE_SQL, [release]);
  return { mailed, claimed: claimed.length, released: release.length };
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * The in-process runner, for `npm run dev` and any host that keeps a process alive. On Neon
 * the hourly Function Trigger owns this job instead; both can run, because the claim above
 * is atomic.
 */
export function startDeadlineDigest(exec: Exec, intervalMs = HOUR_MS) {
  const tick = () => {
    runDeadlineDigest(exec).catch((err) => console.error('[deadline-digest]', err));
  };
  tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
