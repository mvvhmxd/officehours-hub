import type { Prisma, PrismaClient } from '@prisma/client';

/** Pure scoring + allocation (contract: Scoring, Allocation). No I/O except computePreviousRounds. */

export type PrevRound = 'ALLOCATED' | 'WAITLISTED';

export interface ScoreInput {
  priority: 'RED' | 'GREEN';
  isGroup: boolean;
  isRepresentative: boolean;
  /** Outcomes of the student's earlier allocated rounds for this course, most recent first. */
  previousRounds: PrevRound[];
}

export interface ScoreLine {
  rule: string;
  points: number;
}

export interface ScoreResult {
  score: number;
  breakdown: ScoreLine[];
}

export const POINTS = {
  red: 50,
  green: 20,
  redUnservedPerRound: 30,
  redUnservedMax: 60,
  greenUnservedPerRound: 10,
  greenUnservedMax: 20,
  servedLastRound: -20,
  repGroup: 40,
  repPersonal: 10,
} as const;

export function scoreRequest(input: ScoreInput): ScoreResult {
  const breakdown: ScoreLine[] = [];
  const red = input.priority === 'RED';
  breakdown.push(red ? { rule: 'Red priority', points: POINTS.red } : { rule: 'Green priority', points: POINTS.green });

  const [last] = input.previousRounds;
  if (last === 'WAITLISTED') {
    let n = 0;
    for (const r of input.previousRounds) {
      if (r !== 'WAITLISTED') break;
      n++;
    }
    const points = red
      ? Math.min(POINTS.redUnservedPerRound * n, POINTS.redUnservedMax)
      : Math.min(POINTS.greenUnservedPerRound * n, POINTS.greenUnservedMax);
    breakdown.push({ rule: `Not served in ${n} previous round${n === 1 ? '' : 's'} (${red ? 'red' : 'green'})`, points });
  } else if (last === 'ALLOCATED') {
    breakdown.push({ rule: 'Served in the previous round', points: POINTS.servedLastRound });
  }

  if (input.isRepresentative) {
    breakdown.push(
      input.isGroup
        ? { rule: 'Representative group request', points: POINTS.repGroup }
        : { rule: 'Representative personal request', points: POINTS.repPersonal },
    );
  }
  return { score: breakdown.reduce((s, l) => s + l.points, 0), breakdown };
}

export interface AllocRequest {
  id: string;
  score: number;
  createdAt: Date;
}
export interface AllocatedItem {
  id: string;
  score: number;
  startsAt: Date;
  endsAt: Date;
}
export interface WaitlistedItem {
  id: string;
  score: number;
  position: number;
}

/** Highest score first; ties go to the earlier createdAt (then id, for determinism). */
export function allocate(requests: AllocRequest[], capacity: number, slotStart: Date, appointmentMinutes: number) {
  const sorted = [...requests].sort(
    (a, b) => b.score - a.score || a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1),
  );
  const cap = Math.max(0, capacity);
  const step = appointmentMinutes * 60_000;
  const allocated: AllocatedItem[] = [];
  const waitlisted: WaitlistedItem[] = [];
  sorted.forEach((r, i) => {
    if (i < cap) {
      const startsAt = new Date(slotStart.getTime() + i * step);
      allocated.push({ id: r.id, score: r.score, startsAt, endsAt: new Date(startsAt.getTime() + step) });
    } else {
      waitlisted.push({ id: r.id, score: r.score, position: i - cap + 1 });
    }
  });
  return { allocated, waitlisted };
}

export const slotCapacity = (s: { startsAt: Date; endsAt: Date; appointmentMinutes: number }) =>
  Math.max(0, Math.floor((s.endsAt.getTime() - s.startsAt.getTime()) / (s.appointmentMinutes * 60_000)));

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * Outcomes (most recent first) of the student's requests for this course on slots that start before
 * `beforeDate` and have already been allocated. Withdrawn/pending requests are ignored.
 */
export async function computePreviousRounds(db: Db, studentId: string, courseId: string, beforeDate: Date, limit = 10): Promise<PrevRound[]> {
  const rows = await db.request.findMany({
    where: {
      studentId,
      status: { in: ['ALLOCATED', 'WAITLISTED'] },
      slot: { courseId, allocatedAt: { not: null }, startsAt: { lt: beforeDate } },
    },
    orderBy: { slot: { startsAt: 'desc' } },
    take: limit,
    select: { status: true },
  });
  return rows.map((r) => r.status as PrevRound);
}
