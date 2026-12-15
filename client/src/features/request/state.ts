import type { Priority, RequestView, SlotDetail } from '../../api/types';

export interface FormValues {
  priority: Priority | '';
  reason: string;
  onBehalfOfGroup: boolean;
  groupQuestions: string;
}
export type FieldErrors = Partial<Record<'priority' | 'reason' | 'onBehalfOfGroup' | 'groupQuestions' | 'slotId', string>>;
export interface FormError { code: string; message: string }

export interface RequestState {
  slot: { status: 'loading' | 'ready' | 'notfound' | 'error'; data: SlotDetail | null; error: string };
  form: FormValues;
  fieldErrors: FieldErrors;
  formError: FormError | null;
  /** Bumped on each failed submit so the UI can move focus to the first problem. */
  failedSubmits: number;
  submit: 'idle' | 'submitting' | 'succeeded';
  result: RequestView | null;
  now: number;
}

export const initialRequestState = (now: number): RequestState => ({
  slot: { status: 'loading', data: null, error: '' },
  form: { priority: '', reason: '', onBehalfOfGroup: false, groupQuestions: '' },
  fieldErrors: {},
  formError: null,
  failedSubmits: 0,
  submit: 'idle',
  result: null,
  now,
});

export type RequestAction =
  | { type: 'slot/requested' }
  | { type: 'slot/loaded'; slot: SlotDetail }
  | { type: 'slot/notFound' }
  | { type: 'slot/failed'; message: string }
  | { type: 'clock/ticked'; now: number }
  | { type: 'form/priorityChosen'; priority: Priority }
  | { type: 'form/reasonChanged'; value: string }
  | { type: 'form/groupToggled'; value: boolean }
  | { type: 'form/groupQuestionsChanged'; value: string }
  | { type: 'submit/blockedByClientChecks'; errors: FieldErrors }
  | { type: 'submit/started' }
  | { type: 'submit/succeeded'; request: RequestView }
  | { type: 'submit/rejected'; error: FormError; fields: FieldErrors };

const without = <K extends keyof FieldErrors>(e: FieldErrors, k: K): FieldErrors => { const { [k]: _gone, ...rest } = e; return rest; };

export function requestReducer(s: RequestState, a: RequestAction): RequestState {
  switch (a.type) {
    case 'slot/requested': return { ...s, slot: { status: 'loading', data: null, error: '' } };
    case 'slot/loaded': return { ...s, slot: { status: 'ready', data: a.slot, error: '' } };
    case 'slot/notFound': return { ...s, slot: { status: 'notfound', data: null, error: '' } };
    case 'slot/failed': return { ...s, slot: { status: 'error', data: null, error: a.message } };
    case 'clock/ticked': return { ...s, now: a.now };
    case 'form/priorityChosen': return { ...s, form: { ...s.form, priority: a.priority }, fieldErrors: without(s.fieldErrors, 'priority') };
    case 'form/reasonChanged': return { ...s, form: { ...s.form, reason: a.value }, fieldErrors: without(s.fieldErrors, 'reason') };
    case 'form/groupToggled': return { ...s, form: { ...s.form, onBehalfOfGroup: a.value, groupQuestions: a.value ? s.form.groupQuestions : '' }, fieldErrors: without(without(s.fieldErrors, 'onBehalfOfGroup'), 'groupQuestions') };
    case 'form/groupQuestionsChanged': return { ...s, form: { ...s.form, groupQuestions: a.value }, fieldErrors: without(s.fieldErrors, 'groupQuestions') };
    case 'submit/blockedByClientChecks': return { ...s, fieldErrors: a.errors, formError: null, failedSubmits: s.failedSubmits + 1 };
    case 'submit/started': return { ...s, submit: 'submitting', formError: null, fieldErrors: {} };
    case 'submit/succeeded': return { ...s, submit: 'succeeded', result: a.request, fieldErrors: {}, formError: null };
    case 'submit/rejected': return { ...s, submit: 'idle', formError: a.error, fieldErrors: a.fields, failedSubmits: s.failedSubmits + 1 };
  }
}
