import { describe, expect, it } from 'vitest';
import { deviceLabel, emailProblem, passwordIsStrong, passwordProblem, universityIdProblem } from '../src/domain/credentials.js';

describe('emailProblem', () => {
  it('accepts a university address', () => {
    expect(emailProblem('23381@eng.university.edu')).toBeNull();
  });
  it('refuses an incomplete address', () => {
    expect(emailProblem('ali@')).toMatch(/complete email/);
    expect(emailProblem('   ')).toMatch(/university email/);
  });
  it('refuses a personal domain', () => {
    for (const e of ['a@gmail.com', 'a@hotmail.co.uk', 'a@proton.me', 'a@yahoo.com']) {
      expect(emailProblem(e)).toMatch(/university address/);
    }
  });
});

describe('universityIdProblem', () => {
  it('takes 4 to 10 digits and nothing else', () => {
    expect(universityIdProblem('2338')).toBeNull();
    expect(universityIdProblem('1234567890')).toBeNull();
    expect(universityIdProblem('233')).toMatch(/4 to 10 digits/);
    expect(universityIdProblem('12345678901')).toMatch(/4 to 10 digits/);
    expect(universityIdProblem('23a81')).toMatch(/4 to 10 digits/);
  });
});

describe('password rules', () => {
  it('needs length, upper, lower, digit and symbol', () => {
    expect(passwordIsStrong('Str0ng!pass')).toBe(true);
    expect(passwordIsStrong('Short1!')).toBe(false);
    expect(passwordProblem('alllowercase1!')).toMatch(/capital/);
    expect(passwordProblem('NOLOWERCASE1!')).toMatch(/small/);
    expect(passwordProblem('NoDigitsHere!')).toMatch(/number/);
    expect(passwordProblem('NoSymbols1234')).toMatch(/symbol/);
    expect(passwordProblem('Str0ng!pass')).toBeNull();
  });
});

describe('deviceLabel', () => {
  it('is derived from the user agent, never from the client', () => {
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36')).toBe('Chrome on Windows');
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1')).toBe('Safari on iOS');
    expect(deviceLabel(undefined)).toBe('browser on Unknown device');
  });
});
