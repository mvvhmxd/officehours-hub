import { Link } from 'react-router-dom';
import type { RequestView } from '../../api/types';
import { PriorityBadge, RequestStatusBadge } from '../../components/Badges';
import { ScoreBreakdown } from '../../components/ScoreBreakdown';
import { dateOf, dateTimeOf, timeRange } from '../../lib/format';
import { placeText } from '../slots/selectors';
import { canWithdraw, waitlistText } from './selectors';

export function RequestCard({ r, busy, onWithdraw }: { r: RequestView; busy: boolean; onWithdraw: (id: string) => void }) {
  const hid = `req-${r.id}`;
  const name = `${r.slot.course.code}, ${dateTimeOf(r.slot.startsAt)}`;
  return (
    <article className={`card stack ${r.status === 'withdrawn' ? 'is-withdrawn' : ''}`} aria-labelledby={hid}>
      <div className="bar">
        <h3 className="card-title" id={hid}>{r.slot.course.code} &middot; {dateTimeOf(r.slot.startsAt)}</h3>
        <span className="cluster"><PriorityBadge priority={r.priority} long /><RequestStatusBadge status={r.status} position={r.waitlistPosition} /></span>
      </div>
      <dl className="card-meta">
        <div><dt>With</dt> <dd>{r.slot.owner.name}</dd></div>
        <div><dt>Slot</dt> <dd className="num">{timeRange(r.slot.startsAt, r.slot.endsAt)}</dd></div>
        <div><dt>Where</dt> <dd>{placeText(r.slot)}</dd></div>
        {r.isGroup && <div><dt>Type</dt> <dd>Group request</dd></div>}
      </dl>
      <p style={{ margin: 0 }}>&ldquo;{r.reason}&rdquo;</p>
      {waitlistText(r) && <p className="text-muted" style={{ margin: 0 }}>{waitlistText(r)}</p>}
      {r.status === 'allocated' && r.booking && (
        <div className="alert alert-info">
          <strong>Your appointment: </strong><span className="num">{dateOf(r.booking.startsAt)}, {timeRange(r.booking.startsAt, r.booking.endsAt)}</span>
          {r.booking.meetingLink && <> &middot; <a href={r.booking.meetingLink} target="_blank" rel="noopener noreferrer">Join the meeting</a></>}
        </div>
      )}
      <details className="disclosure">
        <summary>{r.scoreBreakdown.length ? `Score: ${r.score} points (how?)` : "Score: not calculated yet"}</summary>
        {r.scoreBreakdown.length ? <ScoreBreakdown lines={r.scoreBreakdown} score={r.score} /> : <p className="text-muted">The score is calculated when places are allocated.</p>}
      </details>
      <div className="cluster">
        <Link className="btn btn-ghost btn-sm" to={`/slots/${r.slot.id}`}>View slot</Link>
        {canWithdraw(r) && <button type="button" className="btn btn-danger btn-sm" disabled={busy} aria-label={`Withdraw request for ${name}`} onClick={() => onWithdraw(r.id)}>{busy ? 'Withdrawing…' : 'Withdraw'}</button>}
      </div>
    </article>
  );
}
