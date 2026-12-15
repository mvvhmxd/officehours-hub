import { useCallback, useEffect, useReducer } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { BookingStatusBadge, PriorityBadge } from '../components/Badges';
import { PageTitle } from '../components/PageTitle';
import { fetchBookings, fetchSlotSummary, markBooking } from '../features/bookings/api';
import { canMark, earlyHint, friendlyBookingError, isSaving, markedText, progressText } from '../features/bookings/selectors';
import { bookingsReducer, initialBookingsState } from '../features/bookings/state';
import { placeText, staffLine } from '../features/slots/selectors';
import { dateOf, timeOf, timeRange } from '../lib/format';
import { useNow } from '../lib/hooks';

export default function SlotBookings() {
  const { id = '' } = useParams();
  const now = useNow(30_000);
  const [state, dispatch] = useReducer(bookingsReducer, initialBookingsState);

  const load = useCallback(() => {
    dispatch({ type: 'load/requested' });
    return fetchBookings(id)
      .then((r) => dispatch({ type: 'load/succeeded', ...r }))
      .catch((e) => dispatch({ type: 'load/failed', status: e instanceof ApiError ? e.status : 0, message: e instanceof ApiError ? e.message : 'Something went wrong.' }));
  }, [id]);

  useEffect(() => {
    void load();
    fetchSlotSummary(id).then((slot) => dispatch({ type: 'slot/loaded', slot })).catch(() => undefined);
  }, [id, load]);

  async function mark(bookingId: string, studentName: string, status: 'attended' | 'no_show') {
    dispatch({ type: 'mark/started', id: bookingId, status });
    try {
      const booking = await markBooking(bookingId, status, state.notes[bookingId]);
      dispatch({ type: 'mark/succeeded', booking, studentName });
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, 'INTERNAL', 'Something went wrong.');
      dispatch({ type: 'mark/failed', id: bookingId, error: { code: err.code, message: friendlyBookingError(err.code, err.message) } });
      if (err.code === 'ALREADY_MARKED') void load();
    }
  }

  const { slot } = state;
  return (
    <>
      <PageTitle title="Bookings and attendance">{slot ? `${slot.course.code}, ${dateOf(slot.startsAt)} ${timeRange(slot.startsAt, slot.endsAt)}` : 'Mark who attended.'}</PageTitle>
      <p><Link className="backlink" to="/staff/slots">&larr; Back to my slots</Link></p>

      {slot && (
        <section className="card card-inset" aria-label="Slot summary" style={{ marginBottom: 'var(--s-5)' }}>
          <dl className="card-meta">
            <div><dt>Host</dt> <dd>{staffLine(slot)}</dd></div>
            <div><dt>Where</dt> <dd>{slot.mode === 'online' ? 'Online' : placeText(slot)}</dd></div>
            <div><dt>Spots</dt> <dd className="num">{slot.capacity}</dd></div>
            <div><dt>Status</dt> <dd>{slot.allocated ? 'Allocated' : 'Not allocated yet'}</dd></div>
          </dl>
        </section>
      )}

      <div aria-live="polite" className="sr-only">{state.announce}</div>

      {state.load.status === 'loading' && <p role="status" className="text-muted">Loading bookings…</p>}
      {state.load.status === 'notfound' && <div className="empty-state"><h2>We could not find that slot</h2><Link className="btn btn-secondary" to="/staff/slots">Back to my slots</Link></div>}
      {state.load.status === 'forbidden' && <div className="alert" role="alert"><strong>Only the owner of a slot can see its bookings.</strong> {state.load.error}</div>}
      {state.load.status === 'error' && <div className="alert" role="alert"><strong>Could not load bookings.</strong> {state.load.error} <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>Try again</button></div>}

      {state.load.status === 'ready' && (
        <div className="stack stack-lg">
          {state.bookings.length === 0 ? (
            <div className="empty-state"><h2>No bookings yet</h2><p className="text-muted">{slot && !slot.allocated ? 'Places are given out when you allocate this slot (or after the request deadline).' : 'Nobody was booked for this slot.'}</p></div>
          ) : (
            <div className="table-wrap">
              <table className="table is-stacked">
                <caption>Bookings <span className="text-muted" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-sm)', fontWeight: 400 }}>&middot; {progressText(state.bookings)}</span></caption>
                <thead><tr><th scope="col">Time</th><th scope="col">Student</th><th scope="col">Priority</th><th scope="col">Reason</th><th scope="col">Status</th><th scope="col" className="col-actions">Attendance</th></tr></thead>
                <tbody>
                  {state.bookings.map((b) => {
                    const saving = isSaving(state, b.id);
                    const err = state.rowErrors[b.id];
                    return (
                      <tr key={b.id}>
                        <td data-label="Time" className="num">{timeOf(b.startsAt)}</td>
                        <td data-label="Student">{b.studentName}{b.isGroup && <span className="text-muted"> (group rep.)</span>}</td>
                        <td data-label="Priority"><PriorityBadge priority={b.priority} /></td>
                        <td data-label="Reason">{b.reason}</td>
                        <td data-label="Status"><BookingStatusBadge status={b.status} /></td>
                        <td className="col-actions">
                          {canMark(b) ? (
                            <div className="stack stack-sm" style={{ alignItems: 'flex-start' }}>
                              <label className="sr-only" htmlFor={`note-${b.id}`}>Note for {b.studentName} (optional)</label>
                              <input className="input" id={`note-${b.id}`} placeholder="Note (optional)" value={state.notes[b.id] ?? ''} disabled={saving}
                                onChange={(e) => dispatch({ type: 'note/changed', id: b.id, value: e.target.value })} aria-describedby={err ? `err-${b.id}` : undefined} />
                              <div className="cluster">
                                <button type="button" className="btn btn-secondary btn-sm" disabled={saving} aria-label={`Mark ${b.studentName} attended`} onClick={() => void mark(b.id, b.studentName, 'attended')}>{saving && state.saving[b.id] === 'attended' ? 'Saving…' : 'Attended'}</button>
                                <button type="button" className="btn btn-danger btn-sm" disabled={saving} aria-label={`Mark ${b.studentName} no-show`} onClick={() => void mark(b.id, b.studentName, 'no_show')}>{saving && state.saving[b.id] === 'no_show' ? 'Saving…' : 'No-show'}</button>
                              </div>
                              {earlyHint(b, now) && <span className="hint">{earlyHint(b, now)}</span>}
                              {err && <span className="error" id={`err-${b.id}`} role="alert">{err.message}</span>}
                            </div>
                          ) : (
                            <span className="text-muted">{markedText(b)}{b.note ? `: ${b.note}` : ''}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <section aria-labelledby="wl-h" className="stack">
            <h2 id="wl-h">Waitlist</h2>
            {state.waitlist.length === 0 ? <p className="text-muted">Nobody is on the waitlist.</p> : (
              <div className="table-wrap">
                <table className="table is-stacked">
                  <caption>Waitlisted students ({state.waitlist.length})</caption>
                  <thead><tr><th scope="col">Position</th><th scope="col">Student</th><th scope="col">Priority</th><th scope="col">Reason</th><th scope="col">Score</th></tr></thead>
                  <tbody>
                    {state.waitlist.map((w, i) => (
                      <tr key={w.id}>
                        <td data-label="Position" className="num">{w.position ?? i + 1}</td>
                        <td data-label="Student">{w.studentName}{w.isGroup && <span className="text-muted"> (group rep.)</span>}</td>
                        <td data-label="Priority"><PriorityBadge priority={w.priority} /></td>
                        <td data-label="Reason">{w.reason}</td>
                        <td data-label="Score" className="num">{w.score ?? 'n/a'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
