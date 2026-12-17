/**
 * Shapes for everything the handwritten brief asks for that the frozen API contract
 * (docs/CONTRACTS.md) does not carry yet: identity, portfolio, verification, trusted
 * devices, teams and the first-run tour.
 *
 * These are written to mirror a *proposed* contract extension, not invented conveniences:
 * every field here appears in docs/API-ADDITIONS.md with the endpoint that should own it.
 * When the server grows those endpoints, `features/local/store.ts` is the only module that
 * has to change — every screen already reads these types.
 */

export type BackgroundId = 'ruled' | 'graph' | 'dotted' | 'margin' | 'ledger' | 'plain';

export interface Identity {
  /** The server owns `name`. This is an optional preferred display name. */
  displayName: string;
  /** Data URL of the uploaded picture. Local to this browser until an upload endpoint exists. */
  avatarDataUrl: string | null;
  age: number | null;
  faculty: string;
  department: string;
  /** "motivation sentence (max 15 word)" — the notebook's cap, enforced in the form. */
  motivation: string;
  background: BackgroundId;
}

export type AchievementKind = 'course' | 'hackathon' | 'project' | 'research';

/**
 * "checked and verified via Admin or TA" — so a claim is never shown as fact. Three states,
 * three different faces in the UI.
 */
export type VerificationState = 'claimed' | 'verified' | 'rejected';

export interface Achievement {
  id: string;
  kind: AchievementKind;
  title: string;
  detail: string;
  year: string;
  /** Source, repository, paper or certificate the verifier would check. */
  evidenceUrl: string;
  state: VerificationState;
  verifiedBy: string | null;
  verifiedAt: string | null;
  /** The student picks three for the "Top 3 achievements" band on their profile card. */
  pinned: boolean;
}

export interface StudentPortfolio {
  cgpa: number | null;
  /** Year level, 1-5. */
  level: number | null;
  enrolledCourseCodes: string[];
  achievements: Achievement[];
}

export interface StaffPortfolio {
  courseCodes: string[];
  officeHoursPerWeek: number | null;
}

export interface Profile {
  userId: string;
  identity: Identity;
  student: StudentPortfolio;
  staff: StaffPortfolio;
  updatedAt: string;
}

/** "each account can have 2 Devices logged" / "asm this Device to be logged in 3 months". */
export interface TrustedDevice {
  id: string;
  label: string;
  trustedAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export type TeamKind = 'course_project' | 'hackathon' | 'independent' | 'student_search';

export interface Eligibility {
  minCgpa: number | null;
  minYearLevel: number | null;
  /** "minimum privious course project marks", as a percentage. */
  minPreviousProjectMark: number | null;
}

export type ApplicationState = 'pending' | 'approved' | 'declined';

export interface TeamApplication {
  id: string;
  applicantId: string;
  applicantName: string;
  pitch: string;
  state: ApplicationState;
  createdAt: string;
}

export interface TeamMember {
  id: string;
  name: string;
  studentId: string;
  role: string;
}

export interface TeamCall {
  id: string;
  kind: TeamKind;
  title: string;
  description: string;
  pictureDataUrl: string | null;
  sourceUrl: string;
  /** Spec of the team itself: sizes, skills wanted, how work is split. */
  teamSpec: string;
  minSize: number;
  maxSize: number;
  eligibility: Eligibility;
  courseCode: string | null;
  ownerId: string;
  ownerName: string;
  ownerRole: 'student' | 'ta' | 'professor';
  /** A student-raised call needs a TA or professor to approve it before it is listed. */
  needsStaffApproval: boolean;
  approvedBy: string | null;
  deadline: string;
  members: TeamMember[];
  applications: TeamApplication[];
  createdAt: string;
}

export interface LocalDb {
  schema: 2;
  profiles: Record<string, Profile>;
  devices: Record<string, TrustedDevice[]>;
  teams: TeamCall[];
  tourSeen: string[];
  /** Accounts created through the sign-up wizard in this browser. */
  signups: { id: string; email: string; universityId: string; role: 'student' | 'ta' | 'professor'; createdAt: string }[];
}
