import type { Eligibility, StudentPortfolio, TeamCall } from '../local/types';

/**
 * "who authorized To join Team, year Level, gpa, minimum privious course project marks".
 *
 * A student is told *why* they do not qualify, not just that they do not — and a rule the
 * student has no data for is reported as unknown rather than failed, because an empty CGPA
 * field is not a low CGPA.
 */
export type RuleOutcome = 'met' | 'unmet' | 'unknown';

export interface RuleCheck { label: string; outcome: RuleOutcome; detail: string }

export function checkEligibility(
  e: Eligibility,
  portfolio: StudentPortfolio,
  previousProjectMark: number | null,
): RuleCheck[] {
  const checks: RuleCheck[] = [];

  if (e.minCgpa !== null) {
    checks.push(portfolio.cgpa === null
      ? { label: 'CGPA', outcome: 'unknown', detail: `Needs ${e.minCgpa.toFixed(2)}. You have not entered your CGPA.` }
      : {
        label: 'CGPA',
        outcome: portfolio.cgpa >= e.minCgpa ? 'met' : 'unmet',
        detail: `Needs ${e.minCgpa.toFixed(2)}. Yours is ${portfolio.cgpa.toFixed(2)}.`,
      });
  }

  if (e.minYearLevel !== null) {
    checks.push(portfolio.level === null
      ? { label: 'Year level', outcome: 'unknown', detail: `Needs year ${e.minYearLevel}. You have not set your level.` }
      : {
        label: 'Year level',
        outcome: portfolio.level >= e.minYearLevel ? 'met' : 'unmet',
        detail: `Needs year ${e.minYearLevel}. You are year ${portfolio.level}.`,
      });
  }

  if (e.minPreviousProjectMark !== null) {
    checks.push(previousProjectMark === null
      ? { label: 'Previous project mark', outcome: 'unknown', detail: `Needs ${e.minPreviousProjectMark}%. The hub does not hold your course marks yet.` }
      : {
        label: 'Previous project mark',
        outcome: previousProjectMark >= e.minPreviousProjectMark ? 'met' : 'unmet',
        detail: `Needs ${e.minPreviousProjectMark}%. Yours is ${previousProjectMark}%.`,
      });
  }

  return checks;
}

export const blocksApplication = (checks: RuleCheck[]) => checks.some((c) => c.outcome === 'unmet');

export const isOpen = (team: TeamCall, now = Date.now()) =>
  new Date(team.deadline).getTime() > now
  && team.members.length < team.maxSize
  && (!team.needsStaffApproval || team.approvedBy !== null);

export const KIND_LABEL: Record<TeamCall['kind'], string> = {
  course_project: 'Course project',
  hackathon: 'Hackathon',
  independent: 'Independent project',
  student_search: 'Student looking for teammates',
};

/**
 * "Doctore get Email With Excel sheet with Teams, names, ID, Groups, Title selected or
 * created." Sending mail and writing .xlsx are the server's. What the client can honestly
 * do is hand over the same rows as CSV, which Excel opens.
 */
export function teamsToCsv(teams: TeamCall[]): string {
  const rows = [['Title', 'Kind', 'Course', 'Owner', 'Deadline', 'Member name', 'Student ID', 'Group role']];
  for (const t of teams) {
    if (t.members.length === 0) {
      rows.push([t.title, KIND_LABEL[t.kind], t.courseCode ?? '', t.ownerName, t.deadline, '', '', '']);
      continue;
    }
    for (const m of t.members) {
      rows.push([t.title, KIND_LABEL[t.kind], t.courseCode ?? '', t.ownerName, t.deadline, m.name, m.studentId, m.role]);
    }
  }
  return rows
    .map((r) => r.map((cell) => (/[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join(','))
    .join('\r\n');
}

export function downloadCsv(filename: string, csv: string) {
  // The BOM is what makes Excel read UTF-8 names correctly instead of mangling them.
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
