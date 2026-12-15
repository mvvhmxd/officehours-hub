import { forwardRef, useEffect, useRef, type Dispatch, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { PriorityBadge, RequestStatusBadge } from '../../components/Badges';
import { createRequest } from './api';
import { clientErrors, errorCount, firstErrorField, friendlyMessage, groupCounterText, groupIsOver, isSubmitting, reasonCounterText, reasonIsOver } from './selectors';
import type { FieldErrors, RequestAction, RequestState } from './state';

const FIELD_IDS: Record<string, string> = { priority: 'priority-red', reason: 'reason', onBehalfOfGroup: 'group-toggle', groupQuestions: 'group-questions' };

export function RequestForm({ state, dispatch, slotId }: { state: RequestState; dispatch: Dispatch<RequestAction>; slotId: string }) {
  const { form, fieldErrors, formError } = state;
  const summaryRef = useRef<HTMLDivElement>(null);

  // After a failed submit: focus the first invalid field, or the summary alert when the error is not about a field.
  useEffect(() => {
    if (state.failedSubmits === 0) return;
    const f = firstErrorField(fieldErrors);
    const target = f ? document.getElementById(FIELD_IDS[f]) : summaryRef.current;
    target?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.failedSubmits]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting(state)) return;
    const errors = clientErrors(form);
    if (errorCount(errors)) { dispatch({ type: 'submit/blockedByClientChecks', errors }); return; }
    dispatch({ type: 'submit/started' });
    try {
      const request = await createRequest({
        slotId, priority: form.priority as 'red' | 'green', reason: form.reason.trim(),
        ...(form.onBehalfOfGroup ? { onBehalfOfGroup: true, ...(form.groupQuestions.trim() ? { groupQuestions: form.groupQuestions.trim() } : {}) } : {}),
      });
      dispatch({ type: 'submit/succeeded', request });
    } catch (err) {
      if (err instanceof ApiError) {
        const fields: FieldErrors = {};
        for (const [k, v] of Object.entries(err.fields ?? {})) if (k in FIELD_IDS) fields[k as keyof FieldErrors] = v;
        dispatch({ type: 'submit/rejected', error: { code: err.code, message: friendlyMessage(err.code, err.message) }, fields });
      } else dispatch({ type: 'submit/rejected', error: { code: 'INTERNAL', message: 'Something went wrong.' }, fields: {} });
    }
  }

  const n = errorCount(fieldErrors);
  const busy = isSubmitting(state);
  return (
    <form className="stack" noValidate onSubmit={onSubmit} aria-labelledby="rf-h">
      <h2 id="rf-h" className="card-title">Request a time</h2>

      {(formError || n > 0) && (
        <div className="alert" role="alert" ref={summaryRef} tabIndex={-1}>
          {formError && <p style={{ margin: 0 }}><strong>{formError.message}</strong></p>}
          {n > 0 && (
            <>
              <p style={{ margin: 0 }}><strong>Fix {n} {n === 1 ? 'problem' : 'problems'} before sending.</strong></p>
              <ul style={{ margin: 'var(--s-1) 0 0', paddingLeft: '1.2rem' }}>
                {Object.entries(fieldErrors).map(([k, v]) => <li key={k}><a href={`#${FIELD_IDS[k]}`} onClick={(e) => { e.preventDefault(); document.getElementById(FIELD_IDS[k])?.focus(); }}>{v}</a></li>)}
              </ul>
            </>
          )}
        </div>
      )}

      <fieldset className={`fieldset field ${fieldErrors.priority ? 'is-invalid' : ''}`} aria-describedby={fieldErrors.priority ? 'priority-err' : 'priority-hint'}>
        <legend className="legend">Priority <span className="req" aria-hidden="true">*</span></legend>
        <div className="stack stack-sm">
          <label className="choice">
            <input type="radio" name="priority" id="priority-red" value="red" checked={form.priority === 'red'} onChange={() => dispatch({ type: 'form/priorityChosen', priority: 'red' })} />
            <span className="choice-body"><span className="choice-title"><PriorityBadge priority="red" /> Very important</span><span className="hint">A deadline or blocker. You can send 2 per week.</span></span>
          </label>
          <label className="choice">
            <input type="radio" name="priority" id="priority-green" value="green" checked={form.priority === 'green'} onChange={() => dispatch({ type: 'form/priorityChosen', priority: 'green' })} />
            <span className="choice-body"><span className="choice-title"><PriorityBadge priority="green" /> Can be rescheduled</span><span className="hint">A question that can wait for a free spot.</span></span>
          </label>
        </div>
        <span className="hint" id="priority-hint">Priority raises your score when places are allocated.</span>
        {fieldErrors.priority && <span className="error" id="priority-err">{fieldErrors.priority}</span>}
      </fieldset>

      <div className={`field ${fieldErrors.reason ? 'is-invalid' : ''}`}>
        <div className="cluster">
          <label className="label" htmlFor="reason">Reason, one sentence <span className="req" aria-hidden="true">*</span></label>
          <span className={`counter ${reasonIsOver(form) ? 'is-over' : ''}`} id="reason-count" aria-live="polite">{reasonCounterText(form)}</span>
        </div>
        <textarea className="textarea" id="reason" rows={4} value={form.reason} aria-invalid={fieldErrors.reason ? true : undefined}
          aria-describedby={`reason-hint reason-count${fieldErrors.reason ? ' reason-err' : ''}`}
          onChange={(e) => dispatch({ type: 'form/reasonChanged', value: e.target.value })} />
        <span className="hint" id="reason-hint">One sentence, up to 50 words, no line breaks.</span>
        {fieldErrors.reason && <span className="error" id="reason-err">{fieldErrors.reason}</span>}
      </div>

      <div className={`field ${fieldErrors.onBehalfOfGroup ? 'is-invalid' : ''}`}>
        <label className="check" htmlFor="group-toggle">
          <input type="checkbox" id="group-toggle" checked={form.onBehalfOfGroup} aria-describedby={`group-hint${fieldErrors.onBehalfOfGroup ? ' group-err' : ''}`}
            onChange={(e) => dispatch({ type: 'form/groupToggled', value: e.target.checked })} />
          <span>On behalf of my group</span>
        </label>
        <span className="hint" id="group-hint">Only for the group representative. If you are not the representative, the server will refuse a group request.</span>
        {fieldErrors.onBehalfOfGroup && <span className="error" id="group-err">{fieldErrors.onBehalfOfGroup}</span>}
      </div>

      {form.onBehalfOfGroup && (
        <div className={`field ${fieldErrors.groupQuestions ? 'is-invalid' : ''}`}>
          <div className="cluster">
            <label className="label" htmlFor="group-questions">Group questions (optional)</label>
            <span className={`counter ${groupIsOver(form) ? 'is-over' : ''}`} id="group-count" aria-live="polite">{groupCounterText(form)}</span>
          </div>
          <textarea className="textarea" id="group-questions" rows={4} value={form.groupQuestions} aria-invalid={fieldErrors.groupQuestions ? true : undefined}
            aria-describedby={`group-count${fieldErrors.groupQuestions ? ' group-q-err' : ''}`}
            onChange={(e) => dispatch({ type: 'form/groupQuestionsChanged', value: e.target.value })} />
          {fieldErrors.groupQuestions && <span className="error" id="group-q-err">{fieldErrors.groupQuestions}</span>}
        </div>
      )}

      <div className="cluster">
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
        <Link className="btn btn-ghost" to="/find">Back to results</Link>
      </div>
    </form>
  );
}

export const Confirmation = forwardRef<HTMLDivElement, { state: RequestState }>(function Confirmation({ state }, ref) {
  const r = state.result!;
  return (
    <section className="card stack confirm-panel" ref={ref} tabIndex={-1} aria-labelledby="conf-h">
      <h2 id="conf-h" className="card-title">Request sent</h2>
      <p className="cluster" style={{ margin: 0 }}>
        <PriorityBadge priority={r.priority} long /> <RequestStatusBadge status={r.status} position={r.waitlistPosition} />
      </p>
      <p style={{ margin: 0 }}>Places are allocated after the request deadline. Your score decides the order.</p>
      <table className="table score-table">
        <caption>Score breakdown</caption>
        <thead><tr><th scope="col">Rule</th><th scope="col" style={{ textAlign: 'right' }}>Points</th></tr></thead>
        <tbody>
          {r.scoreBreakdown.map((l, i) => <tr key={i}><td>{l.rule}</td><td className="num" style={{ textAlign: 'right' }}>{l.points > 0 ? `+${l.points}` : l.points}</td></tr>)}
          <tr><th scope="row">Total score</th><td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{r.score}</td></tr>
        </tbody>
      </table>
      <div className="cluster"><Link className="btn btn-primary" to="/my-requests">See my requests</Link><Link className="btn btn-secondary" to="/find">Find more slots</Link></div>
    </section>
  );
});
