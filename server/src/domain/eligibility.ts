/**
 * "who authorized To join Team, year Level, gpa, minimum privious course project marks".
 *
 * The same three rules the client reports in `client/src/features/teams/eligibility.ts`,
 * re-decided here because the client's answer is advice to the student, not a gate: an
 * application is checked again on the server before it is accepted.
 *
 * A rule with no data behind it is `unknown`, never `unmet` — an empty CGPA field is not a
 * low CGPA, and refusing on it would be a refusal the student cannot act on.
 */

export type RuleOutcome = 'met' | 'unmet' | 'unknown';

export interface RuleCheck {
  rule: 'cgpa' | 'yearLevel' | 'previousProjectMark';
  label: string;
  outcome: RuleOutcome;
  detail: string;
}

export interface Eligibility {
  minCgpa: number | null;
  minYearLevel: number | null;
  minPreviousProjectMark: number | null;
}

export interface Applicant {
  cgpa: number | null;
  level: number | null;
  /**
   * No course marks exist in the data model (docs/API-ADDITIONS.md §4), so this is always
   * `null` today and the rule always reports `unknown`. The parameter is here so adding
   * marks later is a change at the call site, not a change to the rule.
   */
  previousProjectMark: number | null;
}

export function checkEligibility(e: Eligibility, applicant: Applicant): RuleCheck[] {
  const checks: RuleCheck[] = [];

  if (e.minCgpa !== null) {
    checks.push(applicant.cgpa === null
      ? { rule: 'cgpa', label: 'CGPA', outcome: 'unknown', detail: `Needs ${e.minCgpa.toFixed(2)}. No CGPA on the profile.` }
      : {
        rule: 'cgpa',
        label: 'CGPA',
        outcome: applicant.cgpa >= e.minCgpa ? 'met' : 'unmet',
        detail: `Needs ${e.minCgpa.toFixed(2)}. Yours is ${applicant.cgpa.toFixed(2)}.`,
      });
  }

  if (e.minYearLevel !== null) {
    checks.push(applicant.level === null
      ? { rule: 'yearLevel', label: 'Year level', outcome: 'unknown', detail: `Needs year ${e.minYearLevel}. No level on the profile.` }
      : {
        rule: 'yearLevel',
        label: 'Year level',
        outcome: applicant.level >= e.minYearLevel ? 'met' : 'unmet',
        detail: `Needs year ${e.minYearLevel}. You are year ${applicant.level}.`,
      });
  }

  if (e.minPreviousProjectMark !== null) {
    checks.push(applicant.previousProjectMark === null
      ? {
        rule: 'previousProjectMark',
        label: 'Previous project mark',
        outcome: 'unknown',
        detail: `Needs ${e.minPreviousProjectMark}%. The hub does not hold course marks.`,
      }
      : {
        rule: 'previousProjectMark',
        label: 'Previous project mark',
        outcome: applicant.previousProjectMark >= e.minPreviousProjectMark ? 'met' : 'unmet',
        detail: `Needs ${e.minPreviousProjectMark}%. Yours is ${applicant.previousProjectMark}%.`,
      });
  }

  return checks;
}

/** Only a rule that is decided and failed blocks an application. `unknown` does not. */
export const blocksApplication = (checks: RuleCheck[]) => checks.some((c) => c.outcome === 'unmet');
