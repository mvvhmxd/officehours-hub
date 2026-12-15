import { Link } from 'react-router-dom';
import type { Dispatch } from 'react';
import type { SlotSummary } from '../../api/types';
import type { User } from '../auth/state';
import { dateOf, timeRange } from '../../lib/format';
import { modeLabel, placeText, slotStatusOf } from '../slots/selectors';
import { canAllocate, canCancel, canEdit, isOwner, readOnlyReason, requestsText, sortedSlots, spotsText, statusLabel } from './selectors';
import type { StaffSlotsAction } from './state';

export function SlotsTable({ items, user, busy, dispatch, onAllocate, onEdit }: {
  items: SlotSummary[]; user: User; busy: { id: string; kind: string } | null; dispatch: Dispatch<StaffSlotsAction>;
  onAllocate: (id: string) => void; onEdit: (id: string) => void;
}) {
  return (
    <div className="table-wrap">
      <table className="table is-stacked">
        <caption>Office-hour slots you can see</caption>
        <thead>
          <tr><th scope="col">When</th><th scope="col">Course and owner</th><th scope="col">Where</th><th scope="col">Status</th><th scope="col">Requests</th><th scope="col" className="col-actions">Actions</th></tr>
        </thead>
        <tbody>
          {sortedSlots(items).map((s) => {
            const own = isOwner(s, user);
            const st = slotStatusOf(s);
            const working = busy?.id === s.id;
            const hint = `ro-${s.id}`;
            return (
              <tr key={s.id}>
                <td data-label="When" className="num nowrap">{dateOf(s.startsAt)}<br />{timeRange(s.startsAt, s.endsAt)}</td>
                <td data-label="Course">{s.course.code} <span className="text-muted">({s.group.name})</span><br /><span className="text-muted">Owner: {own ? 'You' : s.owner.name}</span></td>
                <td data-label="Where">{modeLabel(s.mode)}<br /><span className="text-muted">{s.mode === 'online' ? 'Link for booked students' : placeText(s)}</span></td>
                <td data-label="Status"><span className={`badge ${st === 'open' ? 'badge-pending' : st === 'allocated' ? 'badge-allocated' : 'badge-no-show'}`}>{statusLabel(s)}</span></td>
                <td data-label="Requests" className="num">{requestsText(s)} <span className="text-muted">({spotsText(s)})</span></td>
                <td className="col-actions">
                  <div className="cluster" style={{ justifyContent: 'flex-end' }}>
                    {canAllocate(s, user) && !s.allocated && <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => onAllocate(s.id)} aria-label={`Allocate now: ${s.course.code} ${dateOf(s.startsAt)}`}>{working && busy?.kind === 'allocate' ? 'Allocating…' : 'Allocate now'}</button>}
                    {own && <Link className="btn btn-secondary btn-sm" to={`/staff/slots/${s.id}/bookings`} aria-label={`Bookings: ${s.course.code} ${dateOf(s.startsAt)}`}>Bookings</Link>}
                    {own ? (
                      <>
                        <button type="button" className="btn btn-secondary btn-sm" disabled={!canEdit(s, user) || !!busy} onClick={() => onEdit(s.id)} aria-label={`Edit ${s.course.code} ${dateOf(s.startsAt)}`}>Edit</button>
                        <button type="button" className="btn btn-danger btn-sm" disabled={!canCancel(s, user) || !!busy} onClick={() => dispatch({ type: 'confirm/asked', id: s.id, kind: 'cancel' })} aria-label={`Cancel ${s.course.code} ${dateOf(s.startsAt)}`}>Cancel</button>
                        <button type="button" className="btn btn-danger btn-sm" disabled={!!busy} onClick={() => dispatch({ type: 'confirm/asked', id: s.id, kind: 'delete' })} aria-label={`Delete ${s.course.code} ${dateOf(s.startsAt)}`}>Delete</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="btn btn-danger btn-sm" aria-disabled="true" aria-describedby={hint} onClick={(e) => e.preventDefault()}>Delete</button>
                        <p className="text-sm text-muted" id={hint} style={{ margin: 0, width: '100%', textAlign: 'right' }}>{readOnlyReason(s)}</p>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
