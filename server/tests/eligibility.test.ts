import { describe, expect, it } from 'vitest';
import { blocksApplication, checkEligibility } from '../src/domain/eligibility.js';

const none = { minCgpa: null, minYearLevel: null, minPreviousProjectMark: null };
const applicant = { cgpa: null, level: null, previousProjectMark: null };

describe('checkEligibility (pure)', () => {
  it('reports nothing when no rule is set', () => {
    expect(checkEligibility(none, { ...applicant, cgpa: 1 })).toEqual([]);
  });

  it('decides a rule it has the data for', () => {
    const [cgpa] = checkEligibility({ ...none, minCgpa: 3 }, { ...applicant, cgpa: 3.2 });
    expect(cgpa).toMatchObject({ rule: 'cgpa', outcome: 'met' });
    const [low] = checkEligibility({ ...none, minCgpa: 3 }, { ...applicant, cgpa: 2.9 });
    expect(low).toMatchObject({ rule: 'cgpa', outcome: 'unmet' });
  });

  it('reports a rule with no data as unknown, not failed', () => {
    const [cgpa] = checkEligibility({ ...none, minCgpa: 3 }, applicant);
    expect(cgpa!.outcome).toBe('unknown');
    const [level] = checkEligibility({ ...none, minYearLevel: 3 }, applicant);
    expect(level!.outcome).toBe('unknown');
  });

  it('always reports minPreviousProjectMark as unknown: no course marks exist', () => {
    const [mark] = checkEligibility({ ...none, minPreviousProjectMark: 70 }, { ...applicant, cgpa: 4, level: 5 });
    expect(mark).toMatchObject({ rule: 'previousProjectMark', outcome: 'unknown' });
  });

  it('blocks only on a decided failure', () => {
    expect(blocksApplication(checkEligibility({ ...none, minCgpa: 3 }, { ...applicant, cgpa: 2 }))).toBe(true);
    expect(blocksApplication(checkEligibility({ ...none, minCgpa: 3 }, applicant))).toBe(false);
    expect(blocksApplication(checkEligibility({ ...none, minPreviousProjectMark: 70 }, applicant))).toBe(false);
  });

  it('counts the boundary as met', () => {
    expect(checkEligibility({ ...none, minCgpa: 3 }, { ...applicant, cgpa: 3 })[0]!.outcome).toBe('met');
    expect(checkEligibility({ ...none, minYearLevel: 3 }, { ...applicant, level: 3 })[0]!.outcome).toBe('met');
  });
});
