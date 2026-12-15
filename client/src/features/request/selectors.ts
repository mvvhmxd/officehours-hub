import { wordCount } from '../../lib/format';
import type { FieldErrors, FormValues, RequestState } from './state';

export const REASON_MAX_WORDS = 50;
export const GROUP_MAX_WORDS = 150;

export const reasonWords = (f: FormValues) => wordCount(f.reason);
export const reasonCounterText = (f: FormValues) => `${reasonWords(f)} / ${REASON_MAX_WORDS} words`;
export const reasonIsOver = (f: FormValues) => reasonWords(f) > REASON_MAX_WORDS;
export const groupWords = (f: FormValues) => wordCount(f.groupQuestions);
export const groupCounterText = (f: FormValues) => `${groupWords(f)} / ${GROUP_MAX_WORDS} words`;
export const groupIsOver = (f: FormValues) => groupWords(f) > GROUP_MAX_WORDS;

/** Mirrors the server rules (docs/CONTRACTS.md). The server response stays authoritative. */
export function clientErrors(f: FormValues): FieldErrors {
  const e: FieldErrors = {};
  if (!f.priority) e.priority = 'Choose how important this request is.';
  const r = f.reason.trim();
  if (!r) e.reason = 'Write a short reason (one sentence).';
  else if (/[\r\n]/.test(r)) e.reason = 'Use a single line: remove the line breaks.';
  else if (reasonIsOver(f)) e.reason = `Shorten your reason to ${REASON_MAX_WORDS} words or fewer.`;
  else if (/[.?!]/.test(r.slice(0, -1))) e.reason = 'Write one sentence: end punctuation (. ? !) may only come at the very end.';
  if (f.onBehalfOfGroup && groupIsOver(f)) e.groupQuestions = `Shorten the group questions to ${GROUP_MAX_WORDS} words or fewer.`;
  return e;
}

export const errorCount = (e: FieldErrors) => Object.keys(e).length;
export const firstErrorField = (e: FieldErrors): keyof FieldErrors | null =>
  (['priority', 'reason', 'onBehalfOfGroup', 'groupQuestions'] as const).find((k) => e[k]) ?? null;

export const isSubmitting = (s: RequestState) => s.submit === 'submitting';

const FRIENDLY: Record<string, string> = {
  RED_LIMIT: 'You already have 2 Red requests this week. Choose "Can be rescheduled" or wait for next week.',
  WEEKLY_COURSE_LIMIT: 'You already have a request for this course this week. Withdraw it first if you want to ask for a different slot.',
  GROUP_WEEKLY_LIMIT: 'Your group already has a request for this course this week.',
  SUSPENDED: 'Your account is suspended because your reliability points are too low, so you cannot request slots for now.',
  NOT_REPRESENTATIVE: 'Only your group representative can send a request on behalf of the group. Untick the box to send a personal request.',
  REQUEST_WINDOW_CLOSED: 'Requests for this slot are closed (they close 6 hours before it starts, or once places are allocated).',
  ALREADY_REQUESTED: 'You already sent a request for this slot. See it under My requests.',
  UNAUTHENTICATED: 'Your session has ended. Please sign in again.',
  CSRF: 'Your session expired. Reload the page and try again.',
  RATE_LIMITED: 'Too many attempts. Wait a moment and try again.',
  NETWORK: 'Could not reach the server. Check your connection and try again.',
};
export const friendlyMessage = (code: string, fallback: string) => FRIENDLY[code] ?? fallback;
export const isSuspendedError = (code: string) => code === 'SUSPENDED';
