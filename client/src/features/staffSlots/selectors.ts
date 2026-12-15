import type { CourseOption, SlotSummary } from '../../api/types';
import type { User } from '../auth/state';
import { toIso } from '../../lib/format';
import { slotStatusOf } from '../slots/selectors';
import type { SlotFieldErrors, SlotFormValues, StaffSlotsState } from './state';

/** Ownership: by owner id when the API sends it, else by display name (SlotSummary has no owner id in the frozen contract). */
export const isOwner = (s: SlotSummary, u: User) => (s.owner.id ? s.owner.id === u.id : s.owner.name === u.name);
export const canEdit = (s: SlotSummary, u: User) => isOwner(s, u) && slotStatusOf(s) !== 'cancelled';
export const canCancel = (s: SlotSummary, u: User) => isOwner(s, u) && slotStatusOf(s) === 'open';
export const canAllocate = (s: SlotSummary, u: User) => isOwner(s, u) && slotStatusOf(s) === 'open';
export const readOnlyReason = (s: SlotSummary) => `Read-only: this slot belongs to ${s.owner.name}. Only the owner can change it.`;
export const statusLabel = (s: SlotSummary) => ({ open: 'Open', cancelled: 'Cancelled', allocated: 'Allocated' })[slotStatusOf(s)];
export const spotsText = (s: SlotSummary) => `${s.remaining} of ${s.capacity} left`;
export const requestsText = (s: SlotSummary) => (s.requestCount !== undefined ? String(s.requestCount) : `${Math.max(0, s.capacity - s.remaining)}`);
export const sortedSlots = (items: SlotSummary[]) => [...items].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
export const ownCount = (items: SlotSummary[], u: User) => items.filter((s) => isOwner(s, u)).length;

export const confirmTarget = (s: StaffSlotsState) => s.list.items.find((x) => x.id === s.confirm?.id) ?? null;

/** Groups for the chosen course: from the courses API if it provides them, else from slot data already loaded. */
export function groupOptions(courses: CourseOption[], slots: SlotSummary[], courseId: string): { id: string; name: string }[] {
  const course = courses.find((c) => c.id === courseId);
  if (course?.groups?.length) return course.groups;
  const seen = new Map<string, string>();
  for (const s of slots) if (s.course.code === course?.code && s.group.id) seen.set(s.group.id, s.group.name);
  return [...seen].map(([id, name]) => ({ id, name }));
}

/** Derived live in the form: how many appointments fit. Mirrors the server: floor(duration / appointmentMinutes). */
export function capacityPreview(v: SlotFormValues): number | null {
  const mins = Number(v.appointmentMinutes);
  if (!v.date || !v.startTime || !v.endTime || !Number.isFinite(mins) || mins <= 0) return null;
  const dur = (new Date(`${v.date}T${v.endTime}`).getTime() - new Date(`${v.date}T${v.startTime}`).getTime()) / 60000;
  return dur > 0 ? Math.floor(dur / mins) : null;
}

export function validateSlotForm(v: SlotFormValues, editing: boolean): SlotFieldErrors {
  const e: SlotFieldErrors = {};
  if (!editing) {
    if (!v.courseId) e.courseId = 'Choose a course.';
    if (!v.groupId.trim()) e.groupId = 'Choose the student group this slot is for.';
  }
  if (v.mode === 'in_person' && !v.room.trim()) e.room = 'Enter the room for an in-person slot.';
  if (v.mode === 'online') {
    if (!v.meetingLink.trim()) e.meetingLink = 'Enter the meeting link for an online slot.';
    else if (!/^https?:\/\/\S+$/i.test(v.meetingLink.trim())) e.meetingLink = 'Use a full link starting with https://';
  }
  if (!v.date) e.date = 'Choose a date.';
  if (!v.startTime) e.startTime = 'Choose a start time.';
  if (!v.endTime) e.endTime = 'Choose an end time.';
  const mins = Number(v.appointmentMinutes);
  if (!Number.isInteger(mins) || mins < 5) e.appointmentMinutes = 'Enter whole minutes, at least 5.';
  if (v.date && v.startTime && v.endTime) {
    if (v.endTime <= v.startTime) e.endTime = 'The end must be after the start.';
    else if (!e.appointmentMinutes && (capacityPreview(v) ?? 0) < 1) e.appointmentMinutes = 'The appointment length is longer than the slot.';
  }
  return e;
}

/** Form values -> API body. */
export function toPayload(v: SlotFormValues, editing: boolean) {
  return {
    ...(editing ? {} : { courseId: v.courseId, groupId: v.groupId.trim() }),
    mode: v.mode,
    ...(v.mode === 'in_person' ? { room: v.room.trim() } : { meetingLink: v.meetingLink.trim() }),
    startsAt: toIso(v.date, v.startTime),
    endsAt: toIso(v.date, v.endTime),
    appointmentMinutes: Number(v.appointmentMinutes),
    whatToBring: v.whatToBring.trim() || undefined,
  };
}
