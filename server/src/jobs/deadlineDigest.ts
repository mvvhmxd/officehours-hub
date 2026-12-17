import { prisma } from '../db.js';
import { sendMail } from '../mail.js';
import { teamsToCsv, withBom, type CsvTeam } from '../domain/teamsCsv.js';
import { teamKindId } from '../domain/teams.js';

/**
 * "After the Deadline Doctore get Email With Excel sheet with Teams, names, ID, Groups,
 * Title selected or created."
 *
 * One pass: every call whose deadline has passed and whose owner has not been written to
 * yet. `digestSentAt` is the record that it went, so a restart or a second pass does not
 * mail the same professor twice.
 */
export async function runDeadlineDigest(now = new Date()): Promise<number> {
  const due = await prisma.teamCall.findMany({
    where: { deadline: { lte: now }, digestSentAt: null },
    include: {
      course: { select: { code: true } },
      owner: { select: { name: true, email: true, role: true } },
      members: { include: { user: { select: { name: true, universityId: true } } } },
    },
    orderBy: { deadline: 'asc' },
  });
  if (due.length === 0) return 0;

  const byOwner = new Map<string, typeof due>();
  for (const team of due) {
    const list = byOwner.get(team.ownerId) ?? [];
    list.push(team);
    byOwner.set(team.ownerId, list);
  }

  let sent = 0;
  for (const [, teams] of byOwner) {
    const owner = teams[0]!.owner;
    const ids = teams.map((t) => t.id);
    // Students raise calls too; the brief asks for the mail to reach the owning staff member.
    if (owner.role === 'STUDENT') {
      await prisma.teamCall.updateMany({ where: { id: { in: ids } }, data: { digestSentAt: now } });
      continue;
    }
    const rows: CsvTeam[] = teams.map((t) => ({
      title: t.title,
      kind: teamKindId(t.kind),
      courseCode: t.course?.code ?? null,
      ownerName: t.owner.name,
      deadline: t.deadline.toISOString(),
      members: t.members.map((m) => ({ name: m.user.name, studentId: m.user.universityId ?? '', role: m.role })),
    }));
    await sendMail({
      to: owner.email,
      subject: `Teams closed: ${teams.length === 1 ? teams[0]!.title : `${teams.length} calls`}`,
      text: [
        `${teams.length === 1 ? 'A team call' : `${teams.length} team calls`} you own passed its deadline.`,
        'The attached sheet lists the teams, member names, university IDs, group roles and titles.',
        '',
        ...teams.map((t) => `- ${t.title} — ${t.members.length} member(s)`),
      ].join('\n'),
      attachments: [{ filename: 'teams.csv', contentType: 'text/csv;charset=utf-8', content: withBom(teamsToCsv(rows)) }],
    });
    await prisma.teamCall.updateMany({ where: { id: { in: ids } }, data: { digestSentAt: now } });
    sent += 1;
  }
  return sent;
}

const HOUR_MS = 60 * 60 * 1000;

/** Started by `src/index.ts` only: serverless (`api/index.ts`) has no long-lived process. */
export function startDeadlineDigest(intervalMs = HOUR_MS) {
  const tick = () => {
    runDeadlineDigest().catch((err) => console.error('[deadline-digest]', err));
  };
  tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
