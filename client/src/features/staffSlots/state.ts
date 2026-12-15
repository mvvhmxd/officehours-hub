import type { CourseOption, Mode, SlotDetail, SlotSummary } from '../../api/types';
import { dayKey, timeInputOf } from '../../lib/format';

export interface SlotFormValues {
  courseId: string; groupId: string; mode: Mode; room: string; meetingLink: string;
  date: string; startTime: string; endTime: string; appointmentMinutes: string; whatToBring: string;
}
export type FormField = keyof SlotFormValues;
export type SlotFieldErrors = Partial<Record<FormField, string>>;

export interface StaffSlotsState {
  list: { status: 'loading' | 'ready' | 'error'; items: SlotSummary[]; error: string };
  courses: CourseOption[];
  form: {
    mode: 'closed' | 'create' | 'edit';
    editingId: string | null;
    loading: boolean;
    saving: boolean;
    values: SlotFormValues;
    fieldErrors: SlotFieldErrors;
    error: string;
    /** Bumped on each failed submit so the form can move focus to the first problem. */
    failedSubmits: number;
  };
  busy: { id: string; kind: 'allocate' | 'cancel' | 'delete' } | null;
  confirm: { id: string; kind: 'cancel' | 'delete' } | null;
  notice: { kind: 'ok' | 'error'; text: string } | null;
}

export const emptyValues = (tomorrow: string): SlotFormValues => ({
  courseId: '', groupId: '', mode: 'in_person', room: '', meetingLink: '',
  date: tomorrow, startTime: '14:00', endTime: '15:00', appointmentMinutes: '15', whatToBring: '',
});

export const valuesFromSlot = (s: SlotDetail): SlotFormValues => ({
  courseId: s.course.id ?? '', groupId: s.group.id ?? '', mode: s.mode, room: s.room ?? '', meetingLink: s.meetingLink ?? '',
  date: dayKey(s.startsAt), startTime: timeInputOf(s.startsAt), endTime: timeInputOf(s.endsAt),
  appointmentMinutes: String(s.appointmentMinutes ?? 15), whatToBring: s.whatToBring ?? '',
});

export const initialStaffSlotsState = (tomorrow: string): StaffSlotsState => ({
  list: { status: 'loading', items: [], error: '' },
  courses: [],
  form: { mode: 'closed', editingId: null, loading: false, saving: false, values: emptyValues(tomorrow), fieldErrors: {}, error: '', failedSubmits: 0 },
  busy: null, confirm: null, notice: null,
});

export type StaffSlotsAction =
  | { type: 'list/requested' }
  | { type: 'list/loaded'; items: SlotSummary[] }
  | { type: 'list/failed'; message: string }
  | { type: 'courses/loaded'; items: CourseOption[] }
  | { type: 'form/createOpened'; tomorrow: string }
  | { type: 'form/editRequested'; id: string }
  | { type: 'form/editLoaded'; slot: SlotDetail }
  | { type: 'form/editFailed'; message: string }
  | { type: 'form/closed' }
  | { type: 'form/fieldChanged'; field: FormField; value: string }
  | { type: 'form/submitBlocked'; errors: SlotFieldErrors }
  | { type: 'form/saveStarted' }
  | { type: 'form/saved'; text: string }
  | { type: 'form/saveFailed'; message: string; fields: SlotFieldErrors }
  | { type: 'confirm/asked'; id: string; kind: 'cancel' | 'delete' }
  | { type: 'confirm/dismissed' }
  | { type: 'row/started'; id: string; kind: 'allocate' | 'cancel' | 'delete' }
  | { type: 'row/succeeded'; text: string }
  | { type: 'row/failed'; message: string };

export function staffSlotsReducer(s: StaffSlotsState, a: StaffSlotsAction): StaffSlotsState {
  switch (a.type) {
    case 'list/requested': return { ...s, list: { ...s.list, status: s.list.items.length ? 'ready' : 'loading', error: '' } };
    case 'list/loaded': return { ...s, list: { status: 'ready', items: a.items, error: '' } };
    case 'list/failed': return { ...s, list: { status: 'error', items: [], error: a.message } };
    case 'courses/loaded': return { ...s, courses: a.items };
    case 'form/createOpened': return { ...s, notice: null, form: { ...s.form, mode: 'create', editingId: null, loading: false, values: emptyValues(a.tomorrow), fieldErrors: {}, error: '' } };
    case 'form/editRequested': return { ...s, notice: null, form: { ...s.form, mode: 'edit', editingId: a.id, loading: true, fieldErrors: {}, error: '' } };
    case 'form/editLoaded': return { ...s, form: { ...s.form, loading: false, values: valuesFromSlot(a.slot) } };
    case 'form/editFailed': return { ...s, form: { ...s.form, mode: 'closed', editingId: null, loading: false }, notice: { kind: 'error', text: a.message } };
    case 'form/closed': return { ...s, form: { ...s.form, mode: 'closed', editingId: null, loading: false, saving: false, fieldErrors: {}, error: '' } };
    case 'form/fieldChanged': {
      const { [a.field]: _gone, ...rest } = s.form.fieldErrors;
      const values = { ...s.form.values, [a.field]: a.value };
      if (a.field === 'courseId') values.groupId = '';
      return { ...s, form: { ...s.form, values, fieldErrors: rest } };
    }
    case 'form/submitBlocked': return { ...s, form: { ...s.form, fieldErrors: a.errors, error: '', failedSubmits: s.form.failedSubmits + 1 } };
    case 'form/saveStarted': return { ...s, form: { ...s.form, saving: true, error: '', fieldErrors: {} } };
    case 'form/saved': return { ...s, notice: { kind: 'ok', text: a.text }, form: { ...s.form, mode: 'closed', editingId: null, saving: false, fieldErrors: {}, error: '' } };
    case 'form/saveFailed': return { ...s, form: { ...s.form, saving: false, error: a.message, fieldErrors: a.fields, failedSubmits: s.form.failedSubmits + 1 } };
    case 'confirm/asked': return { ...s, confirm: { id: a.id, kind: a.kind }, notice: null };
    case 'confirm/dismissed': return { ...s, confirm: null };
    case 'row/started': return { ...s, busy: { id: a.id, kind: a.kind }, notice: null };
    case 'row/succeeded': return { ...s, busy: null, confirm: null, notice: { kind: 'ok', text: a.text } };
    case 'row/failed': return { ...s, busy: null, confirm: null, notice: { kind: 'error', text: a.message } };
  }
}
