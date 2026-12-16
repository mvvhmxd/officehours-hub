export const SKILLS = ['frontend', 'backend', 'database', 'ui_design', 'testing', 'security', 'devops', 'documentation'] as const;
export type Skill = (typeof SKILLS)[number];

export const MAX_SKILLS = 5;
export const MAX_NOTE_WORDS = 30;
const COMPLEMENT_POINTS = 2;
const SHARED_POINTS = 1;
const SHARED_CAP = 2;

export interface Candidate {
  userId: string;
  name: string;
  skills: string[];
}
export interface BreakdownLine {
  rule: 'complements' | 'shared';
  skills: string[];
  points: number;
}
export interface Ranked extends Candidate {
  score: number;
  breakdown: BreakdownLine[];
}

/** Pure. +2 per skill the candidate has that I lack, +1 per shared skill (at most 2 counted). Ties → name asc. */
export function rankTeammates(me: string[], candidates: Candidate[]): Ranked[] {
  const mine = new Set(me);
  return candidates
    .map((c): Ranked => {
      const complements = c.skills.filter((s) => !mine.has(s));
      const shared = c.skills.filter((s) => mine.has(s));
      const breakdown: BreakdownLine[] = [
        { rule: 'complements', skills: complements, points: complements.length * COMPLEMENT_POINTS },
        { rule: 'shared', skills: shared, points: Math.min(shared.length, SHARED_CAP) * SHARED_POINTS },
      ];
      return { ...c, score: breakdown[0]!.points + breakdown[1]!.points, breakdown };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export const countWords = (s: string) => (s.trim() === '' ? 0 : s.trim().split(/\s+/).length);
