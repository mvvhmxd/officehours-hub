import { useSyncExternalStore } from 'react';
import type {
  Achievement, LocalDb, Profile, StaffPortfolio, StudentPortfolio, TeamCall, TrustedDevice,
} from './types';

/**
 * The one module that knows these records are not server truth.
 *
 * Everything the handwritten brief asks for beyond the frozen API contract lives here, in
 * this browser, under a single key. Screens read it through the hooks at the bottom of the
 * file and never touch `localStorage` themselves, so swapping this for real endpoints is a
 * change to one file. `docs/API-ADDITIONS.md` lists what those endpoints must be.
 *
 * Deliberately not a cache: nothing here is ever merged into, or presented as, a response
 * from `/api`. The UI labels it as held on this device.
 */

const KEY = 'ohh.local.v2';

const EMPTY: LocalDb = { schema: 2, profiles: {}, devices: {}, teams: [], tourSeen: [], signups: [] };

export const MAX_TRUSTED_DEVICES = 2;
export const TRUST_DAYS = 90;

let db: LocalDb = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function read(): LocalDb {
  if (loaded) return db;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalDb>;
      if (parsed && parsed.schema === 2) db = { ...EMPTY, ...parsed };
    }
  } catch {
    // Private mode, a full quota, or a half-written record from an older build. Starting
    // from empty is correct: none of this is the only copy of anything.
    db = EMPTY;
  }
  return db;
}

function commit(next: LocalDb) {
  db = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Out of quota (an avatar or project picture pushed it over). The change still applies
    // in memory for this session; the picture pickers cap their own size to avoid it.
  }
  listeners.forEach((l) => l());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function update(fn: (current: LocalDb) => LocalDb) {
  commit(fn(read()));
}

export const uid = () => `l_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/* ---------------------------------------------------------------- profiles ---- */

export function blankProfile(userId: string): Profile {
  return {
    userId,
    identity: { displayName: '', avatarDataUrl: null, age: null, faculty: '', department: '', motivation: '', background: 'ruled' },
    student: { cgpa: null, level: null, enrolledCourseCodes: [], achievements: [] },
    staff: { courseCodes: [], officeHoursPerWeek: null },
    updatedAt: new Date(0).toISOString(),
  };
}

export const getProfile = (userId: string): Profile => read().profiles[userId] ?? blankProfile(userId);

export function saveProfile(userId: string, patch: Partial<Omit<Profile, 'userId'>>) {
  update((cur) => {
    const base = cur.profiles[userId] ?? blankProfile(userId);
    return {
      ...cur,
      profiles: { ...cur.profiles, [userId]: { ...base, ...patch, userId, updatedAt: new Date().toISOString() } },
    };
  });
}

export const saveIdentity = (userId: string, identity: Profile['identity']) => saveProfile(userId, { identity });
export const saveStudentPortfolio = (userId: string, student: StudentPortfolio) => saveProfile(userId, { student });
export const saveStaffPortfolio = (userId: string, staff: StaffPortfolio) => saveProfile(userId, { staff });

export function upsertAchievement(userId: string, achievement: Achievement) {
  const student = getProfile(userId).student;
  const exists = student.achievements.some((a) => a.id === achievement.id);
  saveStudentPortfolio(userId, {
    ...student,
    achievements: exists
      ? student.achievements.map((a) => (a.id === achievement.id ? achievement : a))
      : [...student.achievements, achievement],
  });
}

export function removeAchievement(userId: string, id: string) {
  const student = getProfile(userId).student;
  saveStudentPortfolio(userId, { ...student, achievements: student.achievements.filter((a) => a.id !== id) });
}

/** At most three pinned, because the card shows exactly three. */
export function togglePinned(userId: string, id: string) {
  const student = getProfile(userId).student;
  const target = student.achievements.find((a) => a.id === id);
  if (!target) return;
  const pinnedCount = student.achievements.filter((a) => a.pinned).length;
  if (!target.pinned && pinnedCount >= 3) return;
  saveStudentPortfolio(userId, {
    ...student,
    achievements: student.achievements.map((a) => (a.id === id ? { ...a, pinned: !a.pinned } : a)),
  });
}

/**
 * Staff and admins countersign a student's claim. Real verification belongs to the server;
 * this records the decision so the three states can be built and reviewed.
 */
export function setVerification(studentId: string, achievementId: string, state: Achievement['state'], by: string) {
  const student = getProfile(studentId).student;
  saveStudentPortfolio(studentId, {
    ...student,
    achievements: student.achievements.map((a) => (a.id === achievementId
      ? { ...a, state, verifiedBy: state === 'claimed' ? null : by, verifiedAt: state === 'claimed' ? null : new Date().toISOString() }
      : a)),
  });
}

/* ----------------------------------------------------------------- devices ---- */

export const getDevices = (userId: string): TrustedDevice[] => read().devices[userId] ?? [];

function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android'
    : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : 'This device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari'
    : /Firefox\//.test(ua) ? 'Firefox' : 'browser';
  return `${browser} on ${os}`;
}

/** Returns `false` when the account already trusts its two devices. */
export function trustThisDevice(userId: string): boolean {
  const now = Date.now();
  const live = getDevices(userId).filter((d) => new Date(d.expiresAt).getTime() > now);
  if (live.some((d) => d.isCurrent)) return true;
  if (live.length >= MAX_TRUSTED_DEVICES) return false;
  const device: TrustedDevice = {
    id: uid(),
    label: deviceLabel(),
    trustedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + TRUST_DAYS * 864e5).toISOString(),
    isCurrent: true,
  };
  update((cur) => ({ ...cur, devices: { ...cur.devices, [userId]: [...live, device] } }));
  return true;
}

export function revokeDevice(userId: string, id: string) {
  update((cur) => ({ ...cur, devices: { ...cur.devices, [userId]: (cur.devices[userId] ?? []).filter((d) => d.id !== id) } }));
}

/* ------------------------------------------------------------------- teams ---- */

export const getTeams = (): TeamCall[] => read().teams;

export function saveTeam(team: TeamCall) {
  update((cur) => ({
    ...cur,
    teams: cur.teams.some((t) => t.id === team.id) ? cur.teams.map((t) => (t.id === team.id ? team : t)) : [team, ...cur.teams],
  }));
}

export function removeTeam(id: string) {
  update((cur) => ({ ...cur, teams: cur.teams.filter((t) => t.id !== id) }));
}

/* -------------------------------------------------------------------- tour ---- */

export const hasSeenTour = (userId: string) => read().tourSeen.includes(userId);
export function markTourSeen(userId: string) {
  update((cur) => (cur.tourSeen.includes(userId) ? cur : { ...cur, tourSeen: [...cur.tourSeen, userId] }));
}

/* ----------------------------------------------------------------- signups ---- */

export const getSignups = () => read().signups;
export function addSignup(entry: LocalDb['signups'][number]) {
  update((cur) => ({ ...cur, signups: [...cur.signups.filter((s) => s.email !== entry.email), entry] }));
}

/* ------------------------------------------------------------------- hooks ---- */

/**
 * `getSnapshot` must return a stable reference between commits, so each hook selects a
 * slice that `update` replaces by identity rather than rebuilding on every render.
 */
export const useLocalDb = (): LocalDb => useSyncExternalStore(subscribe, read, () => EMPTY);

export function useProfile(userId: string): Profile {
  const current = useLocalDb();
  return current.profiles[userId] ?? FALLBACK_PROFILES(userId);
}

/** One blank per user id, kept so `useSyncExternalStore` never sees a new object. */
const blanks = new Map<string, Profile>();
function FALLBACK_PROFILES(userId: string): Profile {
  let p = blanks.get(userId);
  if (!p) { p = blankProfile(userId); blanks.set(userId, p); }
  return p;
}

const NO_DEVICES: TrustedDevice[] = [];
export function useDevices(userId: string): TrustedDevice[] {
  return useLocalDb().devices[userId] ?? NO_DEVICES;
}

export const useTeams = (): TeamCall[] => useLocalDb().teams;
