import { useEffect, useRef, type Dispatch, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import type { CourseOption, SlotSummary } from '../../api/types';
import { createSlot, updateSlot } from './api';
import { capacityPreview, groupOptions, toPayload, validateSlotForm } from './selectors';
import type { FormField, SlotFieldErrors, StaffSlotsAction, StaffSlotsState } from './state';

const ORDER: FormField[] = ['courseId', 'groupId', 'mode', 'room', 'meetingLink', 'date', 'startTime', 'endTime', 'appointmentMinutes', 'whatToBring'];
const KNOWN = new Set<string>(ORDER);
const API_TO_FIELD: Record<string, FormField> = { startsAt: 'startTime', endsAt: 'endTime' };
const id = (f: FormField) => `sf-${f}`;

export function SlotForm({ state, dispatch, courses, slots, onSaved }: {
  state: StaffSlotsState; dispatch: Dispatch<StaffSlotsAction>; courses: CourseOption[]; slots: SlotSummary[]; onSaved: () => void;
}) {
  const { form } = state;
  const { values: v, fieldErrors: errs } = form;
  const editing = form.mode === 'edit';
  const headingRef = useRef<HTMLHeadingElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => { headingRef.current?.focus(); }, [form.mode, form.editingId]);
  useEffect(() => {
    if (!form.failedSubmits) return;
    const first = ORDER.find((f) => errs[f]);
    (first ? document.getElementById(id(first)) : summaryRef.current)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.failedSubmits]);

  const groups = groupOptions(courses, slots, v.courseId);
  const cap = capacityPreview(v);
  const set = (field: FormField) => (e: { target: { value: string } }) => dispatch({ type: 'form/fieldChanged', field, value: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.saving) return;
    const errors = validateSlotForm(v, editing);
    if (Object.keys(errors).length) { dispatch({ type: 'form/submitBlocked', errors }); return; }
    dispatch({ type: 'form/saveStarted' });
    try {
      const body = toPayload(v, editing);
      if (editing && form.editingId) await updateSlot(form.editingId, body); else await createSlot(body);
      dispatch({ type: 'form/saved', text: editing ? 'Slot updated.' : 'Slot created.' });
      onSaved();
    } catch (err) {
      const fields: SlotFieldErrors = {};
      if (err instanceof ApiError) for (const [k, m] of Object.entries(err.fields ?? {})) { const f = API_TO_FIELD[k] ?? k; if (KNOWN.has(f)) fields[f as FormField] = m; }
      dispatch({ type: 'form/saveFailed', message: err instanceof ApiError ? err.message : 'Something went wrong.', fields });
    }
  }

  const fieldProps = (f: FormField, extra = '') => ({
    id: id(f), 'aria-invalid': errs[f] ? (true as const) : undefined, 'aria-describedby': `${extra} ${errs[f] ? `${id(f)}-err` : ''}`.trim() || undefined,
  });
  const Err = ({ f }: { f: FormField }) => (errs[f] ? <span className="error" id={`${id(f)}-err`}>{errs[f]}</span> : null);
  const n = Object.keys(errs).length;

  return (
    <form className="card stack" noValidate onSubmit={submit} aria-labelledby="sf-h">
      <h2 id="sf-h" className="card-title" tabIndex={-1} ref={headingRef}>{editing ? 'Edit slot' : 'New slot'}</h2>
      {form.loading && <p role="status" className="text-muted">Loading slot…</p>}
      {(form.error || n > 0) && (
        <div className="alert" role="alert" ref={summaryRef} tabIndex={-1}>
          {form.error && <p style={{ margin: 0 }}><strong>{form.error}</strong></p>}
          {n > 0 && <p style={{ margin: 0 }}>Fix {n} {n === 1 ? 'field' : 'fields'} marked below.</p>}
        </div>
      )}
      <div className="form-grid">
        {!editing && (
          <>
            <div className={`field ${errs.courseId ? 'is-invalid' : ''}`}>
              <label className="label" htmlFor={id('courseId')}>Course <span className="req" aria-hidden="true">*</span></label>
              <select className="select" {...fieldProps('courseId')} value={v.courseId} onChange={set('courseId')}>
                <option value="">Choose a course</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}
              </select>
              <Err f="courseId" />
            </div>
            <div className={`field ${errs.groupId ? 'is-invalid' : ''}`}>
              <label className="label" htmlFor={id('groupId')}>Student group <span className="req" aria-hidden="true">*</span></label>
              {groups.length > 0 ? (
                <select className="select" {...fieldProps('groupId')} value={v.groupId} onChange={set('groupId')}>
                  <option value="">Choose a group</option>
                  {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              ) : (
                <>
                  <input className="input" {...fieldProps('groupId', 'sf-groupId-hint')} value={v.groupId} onChange={set('groupId')} autoComplete="off" />
                  <span className="hint" id="sf-groupId-hint">The API does not list groups yet, so paste the group id (CourseGroup.id) for this course.</span>
                </>
              )}
              <Err f="groupId" />
            </div>
          </>
        )}
        <div className="field">
          <label className="label" htmlFor={id('mode')}>Mode</label>
          <select className="select" {...fieldProps('mode')} value={v.mode} onChange={set('mode')}>
            <option value="in_person">In person</option><option value="online">Online</option>
          </select>
        </div>
        {v.mode === 'in_person' ? (
          <div className={`field ${errs.room ? 'is-invalid' : ''}`}>
            <label className="label" htmlFor={id('room')}>Room <span className="req" aria-hidden="true">*</span></label>
            <input className="input" {...fieldProps('room')} value={v.room} onChange={set('room')} />
            <Err f="room" />
          </div>
        ) : (
          <div className={`field ${errs.meetingLink ? 'is-invalid' : ''}`}>
            <label className="label" htmlFor={id('meetingLink')}>Meeting link <span className="req" aria-hidden="true">*</span></label>
            <input className="input" type="url" inputMode="url" {...fieldProps('meetingLink', 'sf-link-hint')} value={v.meetingLink} onChange={set('meetingLink')} />
            <span className="hint" id="sf-link-hint">Only you and students with a booking see this.</span>
            <Err f="meetingLink" />
          </div>
        )}
        <div className={`field ${errs.date ? 'is-invalid' : ''}`}>
          <label className="label" htmlFor={id('date')}>Date <span className="req" aria-hidden="true">*</span></label>
          <input className="input" type="date" {...fieldProps('date')} value={v.date} onChange={set('date')} />
          <Err f="date" />
        </div>
        <div className={`field ${errs.startTime ? 'is-invalid' : ''}`}>
          <label className="label" htmlFor={id('startTime')}>Starts <span className="req" aria-hidden="true">*</span></label>
          <input className="input" type="time" {...fieldProps('startTime')} value={v.startTime} onChange={set('startTime')} />
          <Err f="startTime" />
        </div>
        <div className={`field ${errs.endTime ? 'is-invalid' : ''}`}>
          <label className="label" htmlFor={id('endTime')}>Ends <span className="req" aria-hidden="true">*</span></label>
          <input className="input" type="time" {...fieldProps('endTime')} value={v.endTime} onChange={set('endTime')} />
          <Err f="endTime" />
        </div>
        <div className={`field ${errs.appointmentMinutes ? 'is-invalid' : ''}`}>
          <label className="label" htmlFor={id('appointmentMinutes')}>Minutes per appointment <span className="req" aria-hidden="true">*</span></label>
          <input className="input num" type="number" min={5} step={5} {...fieldProps('appointmentMinutes', 'sf-cap')} value={v.appointmentMinutes} onChange={set('appointmentMinutes')} />
          <span className="hint" id="sf-cap" aria-live="polite">{cap === null ? 'Set a valid time range.' : `Room for ${cap} ${cap === 1 ? 'appointment' : 'appointments'}.`}</span>
          <Err f="appointmentMinutes" />
        </div>
      </div>
      <div className={`field ${errs.whatToBring ? 'is-invalid' : ''}`}>
        <label className="label" htmlFor={id('whatToBring')}>What students should bring</label>
        <textarea className="textarea" rows={3} {...fieldProps('whatToBring')} value={v.whatToBring} onChange={set('whatToBring')} />
        <Err f="whatToBring" />
      </div>
      <div className="cluster">
        <button type="submit" className="btn btn-primary" disabled={form.saving || form.loading}>{form.saving ? 'Saving…' : editing ? 'Save changes' : 'Create slot'}</button>
        <button type="button" className="btn btn-ghost" onClick={() => dispatch({ type: 'form/closed' })}>Cancel</button>
      </div>
    </form>
  );
}
