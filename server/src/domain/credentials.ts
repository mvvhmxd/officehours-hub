/**
 * "verify the length, input Type, format" — the notebook's rule for the credential step,
 * decided again on the server. `client/src/features/signup/validation.ts` is the same set
 * of rules; the client's copy exists to tell the student before they press submit, not to
 * be trusted.
 */

const PERSONAL_DOMAINS = /@(gmail|hotmail|outlook|live|yahoo|icloud|aol|proton(mail)?|mail|gmx|yandex)\./i;

export function emailProblem(raw: string): string | null {
  const email = raw.trim();
  if (!email) return 'Enter your university email address.';
  if (email.length > 200) return 'That address is too long.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return 'That is not a complete email address.';
  if (PERSONAL_DOMAINS.test(email)) {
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

export function passwordProblem(password: string): string | null {
  if (password.length > 200) return 'That password is too long.';
  const missing = passwordChecks(password).filter((c) => !c.met);
  if (missing.length === 0) return null;
  return `Password needs: ${missing.map((c) => c.label.toLowerCase()).join(', ')}.`;
}

/** Six digits, the shape of the code the notebook says arrives by mail. */
export const SIGNUP_CODE_TTL_MS = 10 * 60 * 1000;
export const SIGNUP_MAX_ATTEMPTS = 5;

/** Derived by the server, not the client: the browser's label for itself is not evidence. */
export function deviceLabel(userAgent: string | undefined): string {
  const ua = userAgent ?? '';
  const os = /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'macOS'
    : /Android/.test(ua) ? 'Android'
    : /iPhone|iPad/.test(ua) ? 'iOS'
    : /Linux/.test(ua) ? 'Linux'
    : 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /OPR\//.test(ua) ? 'Opera'
    : /Chrome\//.test(ua) ? 'Chrome'
    : /Firefox\//.test(ua) ? 'Firefox'
    : /Safari\//.test(ua) ? 'Safari'
    : 'browser';
  return `${browser} on ${os}`;
}
