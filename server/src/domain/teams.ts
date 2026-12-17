import type { ApplicationState, Role, TeamKind } from '@prisma/client';

/** The four kinds of call the client offers, and the words it uses for them. */
export const TEAM_KINDS = ['course_project', 'hackathon', 'independent', 'student_search'] as const;
export type TeamKindId = (typeof TEAM_KINDS)[number];

export const APPLICATION_STATES = ['pending', 'approved', 'declined'] as const;
export type ApplicationStateId = (typeof APPLICATION_STATES)[number];

export const toTeamKind = (id: TeamKindId) => id.toUpperCase() as TeamKind;
export const teamKindId = (k: TeamKind) => k.toLowerCase() as TeamKindId;
export const toApplicationState = (id: ApplicationStateId) => id.toUpperCase() as ApplicationState;
export const applicationStateId = (s: ApplicationState) => s.toLowerCase() as ApplicationStateId;

export const MIN_TEAM_SIZE = 1;
export const MAX_TEAM_SIZE = 50;

/** A student's call is a request to list something; staff publish straight away. */
export const needsApproval = (role: Role) => role === 'STUDENT';

/** Listed to everyone, or still waiting for a countersignature. */
export const isListed = (t: { needsStaffApproval: boolean; approvedById: string | null }) =>
  !t.needsStaffApproval || t.approvedById !== null;

export const isOpen = (
  t: { deadline: Date; maxSize: number; needsStaffApproval: boolean; approvedById: string | null },
  memberCount: number,
  now = new Date(),
) => t.deadline.getTime() > now.getTime() && memberCount < t.maxSize && isListed(t);
