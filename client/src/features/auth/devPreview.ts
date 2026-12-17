/**
 * DEV-ONLY login bypass, for looking at the design without a backend.
 *
 * Guarded twice: `import.meta.env.DEV` means this whole module is dead code in any
 * production build (Vite replaces it with `false` and the bundler drops the branch),
 * and nothing happens at all unless the URL asks for it by name.
 *
 * Usage:  http://localhost:5173/profile?preview=student
 *         http://localhost:5173/profile?preview=ta
 *         http://localhost:5173/profile?preview=professor
 *
 * This is scaffolding, not product. It is deliberately NOT committed.
 */
import type { User } from './state';

const PEOPLE: Record<string, User> = {
  student: {
    id: 'u-prev-student', name: 'Ali Hassan', email: 's.ali@demo.msa.test',
    role: 'student', points: 12, suspendedUntil: null,
  },
  ta: {
    id: 'u-prev-ta', name: 'Hana Shawky', email: 'ta.hana@demo.msa.test',
    role: 'ta', points: 0, suspendedUntil: null,
  },
  professor: {
    id: 'u-prev-prof', name: 'Nadia Said', email: 'prof.nadia@demo.msa.test',
    role: 'professor', points: 0, suspendedUntil: null,
  },
};

/** The user to preview as, or null when the URL did not ask for one. */
export function previewUser(): User | null {
  if (!import.meta.env.DEV) return null;
  const want = new URLSearchParams(window.location.search).get('preview');
  if (!want) return null;
  return PEOPLE[want] ?? PEOPLE.student;
}
