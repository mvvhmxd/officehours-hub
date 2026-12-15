import { useEffect, useReducer, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { PageTitle } from '../components/PageTitle';
import { fetchSlot } from '../features/request/api';
import { Confirmation, RequestForm } from '../features/request/RequestForm';
import { initialRequestState, requestReducer } from '../features/request/state';
import { deadlinePassed, deadlineText, modeLabel, placeText, remainingText, staffLine } from '../features/slots/selectors';
import { dateTimeOf, timeRange } from '../lib/format';
import { useNow } from '../lib/hooks';

export default function SlotDetail() {
  const { id = '' } = useParams();
  const clock = useNow(30_000);
  const [state, dispatch] = useReducer(requestReducer, clock, initialRequestState);
  const confirmRef = useRef<HTMLDivElement>(null);

  useEffect(() => { dispatch({ type: 'clock/ticked', now: clock }); }, [clock]);

  useEffect(() => {
    let live = true;
    dispatch({ type: 'slot/requested' });
    fetchSlot(id)
      .then((slot) => live && dispatch({ type: 'slot/loaded', slot }))
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 404) dispatch({ type: 'slot/notFound' });
        else dispatch({ type: 'slot/failed', message: e instanceof ApiError ? e.message : 'Something went wrong.' });
      });
    return () => { live = false; };
  }, [id]);

  // After a successful submit, move focus to the confirmation panel.
  useEffect(() => { if (state.submit === 'succeeded') confirmRef.current?.focus(); }, [state.submit]);

  const slot = state.slot.data;
  const title = slot ? `${slot.course.code} office hour` : 'Slot details';
  const closed = slot ? deadlinePassed(slot, state.now) : false;

  return (
    <>
      <PageTitle title={title}>{slot ? `${staffLine(slot)}, ${dateTimeOf(slot.startsAt)}` : 'Details and request form'}</PageTitle>
      <p><Link className="backlink" to="/find">&larr; Back to find office hours</Link></p>

      {state.slot.status === 'loading' && <p role="status" className="text-muted">Loading slot…</p>}
      {state.slot.status === 'notfound' && (
        <div className="empty-state"><h2>We could not find that slot</h2><p className="text-muted">It may have been cancelled, or it belongs to a group you are not in.</p><Link className="btn btn-secondary" to="/find">Find office hours</Link></div>
      )}
      {state.slot.status === 'error' && <div className="alert" role="alert"><strong>Could not load the slot.</strong> {state.slot.error}</div>}

      {slot && (
        <div className="form-layout">
          <section className="card stack" aria-labelledby="sd-h">
            <h2 id="sd-h" className="card-title">Slot details</h2>
            <dl className="card-meta" style={{ flexDirection: 'column' }}>
              <div><dt>Course</dt> <dd>{slot.course.code} {slot.course.name} ({slot.group.name})</dd></div>
              <div><dt>Host</dt> <dd>{staffLine(slot)}</dd></div>
              <div><dt>Time</dt> <dd className="num">{dateTimeOf(slot.startsAt)}, {timeRange(slot.startsAt, slot.endsAt)}{slot.appointmentMinutes ? ` (${slot.capacity} x ${slot.appointmentMinutes} min)` : ''}</dd></div>
              <div><dt>Mode</dt> <dd>{modeLabel(slot.mode)}</dd></div>
              <div><dt>Where</dt> <dd>{placeText(slot)}</dd></div>
              {slot.meetingLink && <div><dt>Meeting link</dt> <dd><a href={slot.meetingLink} rel="noopener noreferrer" target="_blank">{slot.meetingLink}</a></dd></div>}
              <div><dt>Bring</dt> <dd>{slot.whatToBring || 'Nothing special.'}</dd></div>
              <div><dt>Spots</dt> <dd>{remainingText(slot)}</dd></div>
              <div><dt>Deadline</dt> <dd className="num">{deadlineText(slot, state.now)}</dd></div>
            </dl>
          </section>

          {state.submit === 'succeeded' && state.result ? (
            <Confirmation state={state} ref={confirmRef} />
          ) : closed ? (
            <section className="alert alert-info" aria-labelledby="closed-h">
              <h2 id="closed-h" className="card-title">Requests are closed</h2>
              <p style={{ margin: 0 }}>{slot.allocated ? 'Places for this slot have already been allocated.' : 'Requests close 6 hours before a slot starts.'} Pick another slot from the list.</p>
            </section>
          ) : (
            <RequestForm state={state} dispatch={dispatch} slotId={slot.id} />
          )}
        </div>
      )}
    </>
  );
}
