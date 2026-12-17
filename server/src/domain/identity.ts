import type { AchievementKind, Background, VerificationState } from '@prisma/client';

/**
 * Identity and portfolio rules. Pure: no Prisma calls, so every rule here is testable on
 * its own and reads the same as the form that enforces it in the client
 * (`client/src/features/profile/IdentityForm.tsx`).
 */

export const BACKGROUNDS = ['ruled', 'graph', 'dotted', 'margin', 'ledger', 'plain'] as const;
export type BackgroundId = (typeof BACKGROUNDS)[number];

export const ACHIEVEMENT_KINDS = ['course', 'hackathon', 'project', 'research'] as const;
export type AchievementKindId = (typeof ACHIEVEMENT_KINDS)[number];

export const VERIFICATION_STATES = ['claimed', 'verified', 'rejected'] as const;
export type VerificationStateId = (typeof VERIFICATION_STATES)[number];

/** "motivation sentence (max 15 word)" — the notebook's cap. The client enforces it too. */
export const MAX_MOTIVATION_WORDS = 15;
/** The profile card shows exactly three, so three is what may be pinned. */
export const MAX_PINNED = 3;
export const MIN_AGE = 15;
export const MAX_AGE = 99;
export const MAX_LEVEL = 5;

export const countWords = (s: string) => (s.trim() === '' ? 0 : s.trim().split(/\s+/).length);

export const upper = <T extends string>(s: T) => s.toUpperCase() as Uppercase<T>;
export const lower = <T extends string>(s: T) => s.toLowerCase() as Lowercase<T>;

export const toBackground = (id: BackgroundId) => upper(id) as Background;
export const fromBackground = (b: Background) => lower(b) as BackgroundId;
export const toKind = (id: AchievementKindId) => upper(id) as AchievementKind;
export const fromKind = (k: AchievementKind) => lower(k) as AchievementKindId;
export const toState = (id: VerificationStateId) => upper(id) as VerificationState;
export const fromState = (s: VerificationState) => lower(s) as VerificationStateId;

/**
 * The one rule the client must not be the only keeper of: editing a countersigned claim
 * sends it back for checking. Returns the verification columns an update has to write.
 */
export function resetVerificationOnEdit(current: { state: VerificationState }) {
  return current.state === 'VERIFIED' || current.state === 'REJECTED'
    ? { state: 'CLAIMED' as VerificationState, verifiedById: null, verifiedAt: null }
    : {};
}
