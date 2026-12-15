/** Wire types for the frozen API contract (docs/CONTRACTS.md). Enums are lowercase in JSON. */
export type Role = 'student' | 'ta' | 'professor';
export type Mode = 'in_person' | 'online';
export type Priority = 'red' | 'green';
export type RequestStatus = 'pending' | 'allocated' | 'waitlisted' | 'withdrawn';
export type BookingStatus = 'booked' | 'attended' | 'no_show';

export interface CourseOption {
  id: string;
  code: string;
  name: string;
  /** Not in the frozen contract. Used if the server adds it; otherwise the staff form falls back to slot data. */
  groups?: { id: string; name: string }[];
}

export interface SlotSummary {
  id: string;
  owner: { id?: string; name: string; role: Role };
  course: { id?: string; code: string; name: string };
  group: { id?: string; name: string };
  startsAt: string;
  endsAt: string;
  mode: Mode;
  room: string | null;
  whatToBring: string | null;
  capacity: number;
  remaining: number;
  requestDeadline: string;
  allocated: boolean;
  /** Optional extras (not guaranteed by the contract). */
  status?: 'open' | 'cancelled';
  requestCount?: number;
}

export interface SlotDetail extends SlotSummary {
  meetingLink?: string | null;
  appointmentMinutes?: number;
}

export interface ScoreLine { rule: string; points: number }

export interface BookingInfo {
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  meetingLink?: string | null;
}

export interface RequestView {
  id: string;
  slot: SlotSummary;
  priority: Priority;
  reason: string;
  isGroup: boolean;
  status: RequestStatus;
  score: number;
  scoreBreakdown: ScoreLine[];
  waitlistPosition: number | null;
  booking: BookingInfo | null;
  createdAt: string;
}

export interface PointsEntry {
  id?: string;
  createdAt: string;
  reason: 'attended' | 'no_show' | 'semester_start' | string;
  requestedDelta: number;
  appliedDelta: number;
  balanceAfter: number;
}
export interface PointsView { balance: number; suspendedUntil: string | null; history: PointsEntry[] }

/** Normalised row for the staff bookings screen (server shape for the lists is only loosely specified). */
export interface BookingRow {
  id: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  note: string | null;
  markedAt: string | null;
  studentName: string;
  priority: Priority | null;
  reason: string;
  isGroup: boolean;
  score: number | null;
}
export interface WaitlistRow {
  id: string;
  studentName: string;
  priority: Priority | null;
  reason: string;
  isGroup: boolean;
  score: number | null;
  position: number | null;
}
