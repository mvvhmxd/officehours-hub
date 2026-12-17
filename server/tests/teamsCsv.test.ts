import { describe, expect, it } from 'vitest';
import { CSV_HEADER, teamsToCsv, teamsToRows, withBom } from '../src/domain/teamsCsv.js';

const team = {
  title: 'Graduation project teams',
  kind: 'course_project',
  courseCode: 'CSE362c',
  ownerName: 'Prof. Nadia Fouad',
  deadline: '2026-12-31T17:00:00.000Z',
  members: [
    { name: 'Ali Hassan', studentId: '231001', role: 'member' },
    { name: 'Mona Ezzat', studentId: '231002', role: 'owner' },
  ],
};

describe('teamsToRows', () => {
  it('writes the header the brief asks for: teams, names, IDs, groups, titles', () => {
    expect(teamsToRows([])).toEqual([CSV_HEADER]);
  });
  it('writes one row per member', () => {
    const rows = teamsToRows([team]);
    expect(rows).toHaveLength(3);
    expect(rows[1]).toEqual(['Graduation project teams', 'Course project', 'CSE362c', 'Prof. Nadia Fouad', team.deadline, 'Ali Hassan', '231001', 'member']);
  });
  it('still writes a team with no members', () => {
    const rows = teamsToRows([{ ...team, members: [] }]);
    expect(rows).toHaveLength(2);
    expect(rows[1]!.slice(5)).toEqual(['', '', '']);
  });
});

describe('teamsToCsv', () => {
  it('quotes a cell holding a comma or a quote', () => {
    const csv = teamsToCsv([{ ...team, title: 'Teams, final', members: [{ name: 'A "Al" B', studentId: '1', role: 'member' }] }]);
    expect(csv).toContain('"Teams, final"');
    expect(csv).toContain('"A ""Al"" B"');
  });
  it('separates rows with CRLF and starts with a BOM when downloaded', () => {
    expect(teamsToCsv([team]).split('\r\n')).toHaveLength(3);
    expect(withBom('a')).toBe('\uFEFFa');
  });
});
