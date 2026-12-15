import type { Prisma, PrismaClient } from '@prisma/client';
import { AppError } from '../errors.js';

type Db = PrismaClient | Prisma.TransactionClient;

export const REASON_MAX_WORDS = 50;
export const GROUP_QUESTIONS_MAX_WORDS = 150;
export const CUTOFF_MS = 6 * 3600_000;
export const COUNTED = ['PENDING', 'ALLOCATED', 'WAITLISTED'] as const;

export const countWords = (s: string) => (s.trim() === '' ? 0 : s.trim().split(/\s+/).length);

export type Validated = { ok: true; value: string } | { ok: false; message: string };

/** Reason: trimmed, one line, 1-50 words, `.?!` only as the very last character. */
export function validateReason(raw: string): Validated {
  const value = raw.trim();
  if (value === '') return { ok: false, message: 'Please give a reason.' };
  if (/[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(value)) return { ok: false, message: 'The reason must be a single line without line breaks.' };
  if (countWords(value) > REASON_MAX_WORDS) return { ok: false, message: `The reason must be at most ${REASON_MAX_WORDS} words.` };
  if (/[.?!]/.test(value.slice(0, -1))) return { ok: false, message: 'Use a single sentence: . ? ! may only appear at the very end.' };
  return { ok: true, value };
}

/** groupQuestions: optional, <=150 words, only when onBehalfOfGroup is true. Empty -> null. */
export function validateGroupQuestions(raw: string | undefined, onBehalfOfGroup: boolean): { ok: true; value: string | null } | { ok: false; message: string } {
  if (raw === undefined) return { ok: true, value: null };
  const value = raw.trim();
  if (value === '') return { ok: true, value: null };
  if (!onBehalfOfGroup) return { ok: false, message: 'Group questions are only allowed for a request on behalf of the group.' };
  if (countWords(value) > GROUP_QUESTIONS_MAX_WORDS) return { ok: false, message: `Group questions must be at most ${GROUP_QUESTIONS_MAX_WORDS} words.` };
  return { ok: true, value };
}

/** ISO week (Monday 00:00 UTC inclusive .. next Monday exclusive) containing `d`. */
export function isoWeekRange(d: Date) {
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  return { start, end: new Date(start.getTime() + 7 * 86_400_000) };
}

/** ISO week label such as "2026-W51" (Thursday rule), UTC. */
export function isoWeekKey(d: Date) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - day + 3); // Thursday of this week
  const firstThu = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((t.getTime() - firstThu.getTime()) / 86_400_000 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export interface RuleContext {
  userId: string;
  suspendedUntil: Date | null;
  slot: { id: string; courseId: string; startsAt: Date; allocatedAt: Date | null; group: { representativeId: string | null } };
  priority: 'RED' | 'GREEN';
  isGroup: boolean;
  now?: Date;
}

/** Contract limit checks. Throws AppError with the contract's codes. Call inside the locking transaction. */
export async function assertRequestAllowed(db: Db, ctx: RuleContext) {
  const now = ctx.now ?? new Date();
  const { slot } = ctx;

  if (ctx.suspendedUntil && ctx.suspendedUntil > now) {
    throw new AppError(403, 'SUSPENDED', 'Your account is suspended; you cannot send requests right now.');
  }
  if (slot.allocatedAt || now.getTime() >= slot.startsAt.getTime() - CUTOFF_MS) {
    throw new AppError(400, 'REQUEST_WINDOW_CLOSED', 'Requests for this slot are closed.');
  }
  const existing = await db.request.findUnique({ where: { slotId_studentId: { slotId: slot.id, studentId: ctx.userId } } });
  if (existing && existing.status !== 'WITHDRAWN') {
    throw new AppError(409, 'ALREADY_REQUESTED', 'You already sent a request for this slot.');
  }
  if (ctx.isGroup && slot.group.representativeId !== ctx.userId) {
    throw new AppError(403, 'NOT_REPRESENTATIVE', 'Only the group representative can send a request on behalf of the group.');
  }

  const { start, end } = isoWeekRange(slot.startsAt);
  const weekWhere = { studentId: ctx.userId, status: { in: [...COUNTED] }, slot: { startsAt: { gte: start, lt: end } } };

  if (ctx.isGroup) {
    const n = await db.request.count({ where: { ...weekWhere, isGroup: true, slot: { ...weekWhere.slot, courseId: slot.courseId } } });
    if (n >= 1) throw new AppError(400, 'GROUP_WEEKLY_LIMIT', 'Your group already has a request for this course this week.');
  } else {
    const n = await db.request.count({ where: { ...weekWhere, isGroup: false, slot: { ...weekWhere.slot, courseId: slot.courseId } } });
    if (n >= 1) throw new AppError(400, 'WEEKLY_COURSE_LIMIT', 'You already have a personal request for this course this week.');
  }
  if (ctx.priority === 'RED') {
    const reds = await db.request.count({ where: { ...weekWhere, priority: 'RED' } });
    if (reds >= 2) throw new AppError(400, 'RED_LIMIT', 'You can send at most 2 red requests per week.');
  }
}
