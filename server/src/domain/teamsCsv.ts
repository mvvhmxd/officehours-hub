/**
 * "Doctore get Email With Excel sheet with Teams, names, ID, Groups, Title selected or
 * created." These are those rows. The client ships the same ones as a CSV download; here
 * they also feed the deadline mail, so the two cannot drift.
 */

export const KIND_LABEL: Record<string, string> = {
  course_project: 'Course project',
  hackathon: 'Hackathon',
  independent: 'Independent project',
  student_search: 'Student looking for teammates',
};

export interface CsvTeam {
  title: string;
  kind: string;
  courseCode: string | null;
  ownerName: string;
  deadline: string;
  members: { name: string; studentId: string; role: string }[];
}

export const CSV_HEADER = ['Title', 'Kind', 'Course', 'Owner', 'Deadline', 'Member name', 'Student ID', 'Group role'];

export function teamsToRows(teams: CsvTeam[]): string[][] {
  const rows = [CSV_HEADER];
  for (const t of teams) {
    const head = [t.title, KIND_LABEL[t.kind] ?? t.kind, t.courseCode ?? '', t.ownerName, t.deadline];
    if (t.members.length === 0) {
      rows.push([...head, '', '', '']);
      continue;
    }
    for (const m of t.members) rows.push([...head, m.name, m.studentId, m.role]);
  }
  return rows;
}

const cell = (c: string) => (/[",\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);

export const teamsToCsv = (teams: CsvTeam[]) => teamsToRows(teams).map((r) => r.map(cell).join(',')).join('\r\n');

/** The BOM is what makes Excel read UTF-8 names correctly instead of mangling them. */
export const withBom = (csv: string) => `\uFEFF${csv}`;
