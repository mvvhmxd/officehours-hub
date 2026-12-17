/** "verify the length, input Type, format" — the notebook's rule for the credential step. */

export const UNIVERSITY_DOMAIN_HINT = 'your university address, e.g. 23381@eng.university.edu';

export function emailProblem(raw: string): string | null {
  const email = raw.trim();
  if (!email) return 'Enter your university email address.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return 'That is not a complete email address.';
  if (/@(gmail|hotmail|outlook|yahoo|icloud|proton(mail)?)\./i.test(email)) {
    return 'Use your university address, not a personal one. Your ID is linked to it.';
  }
  return null;
}

export function universityIdProblem(raw: string): string | null {
  const id = raw.trim();
  if (!id) return 'Enter the ID on your university card.';
  if (!/^\d{4,10}$/.test(id)) return 'A university ID is 4 to 10 digits, with nothing else in it.';
  return null;
}

export interface PasswordCheck { label: string; met: boolean }

/** Shown as a live checklist, so nobody discovers a rule only after pressing submit. */
export function passwordChecks(password: string): PasswordCheck[] {
  return [
    { label: 'At least 10 characters', met: password.length >= 10 },
    { label: 'One capital letter', met: /[A-Z]/.test(password) },
    { label: 'One small letter', met: /[a-z]/.test(password) },
    { label: 'One number', met: /\d/.test(password) },
    { label: 'One symbol', met: /[^A-Za-z0-9]/.test(password) },
  ];
}

export const passwordIsStrong = (password: string) => passwordChecks(password).every((c) => c.met);

/** Six digits, the shape of the code the notebook says arrives by mail. */
export const makeCode = () => String(Math.floor(100000 + Math.random() * 900000));
