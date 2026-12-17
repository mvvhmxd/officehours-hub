import { Link } from 'react-router-dom';
import type { SlotSummary } from '../../api/types';
import { dayParts, timeRange } from '../../lib/format';
import { deadlineText, isFull, placeText, remainingText, staffLine, takenSpots } from './selectors';

export function SlotCard({ slot, now }: { slot: SlotSummary; now: number }) {
  const d = dayParts(slot.startsAt);
  const dots = Math.min(slot.capacity, 12);
  const taken = Math.min(dots, takenSpots(slot));
  return (
    <Link className="card slot-card" to={`/slots/${slot.id}`}>
      <div className="slot-date" aria-hidden="true"><span>{d.weekday}</span><b>{d.day}</b><span>{d.month}</span></div>
      <div className="stack stack-sm">
        <h3 className="card-title">{slot.course.code} {slot.course.name}</h3>
        <dl className="card-meta">
          <div><dt>With</dt> <dd>{staffLine(slot)}</dd></div>
          <div><dt>When</dt> <dd className="num">{timeRange(slot.startsAt, slot.endsAt)}</dd></div>
          <div><dt>Where</dt> <dd>{placeText(slot)}</dd></div>
        </dl>
        <span className="capacity">
          <span className="capacity-bar" aria-hidden="true">{Array.from({ length: dots }, (_, i) => <i key={i} className={i < taken ? 'is-taken' : ''} />)}</span>
          {remainingText(slot)}
        </span>
        <span className="text-sm text-muted num">{deadlineText(slot, now)}</span>
      </div>
      {/* A full slot does not take requests; it takes you onto the waitlist. Say so. */}
      <span className={`btn ${isFull(slot) ? 'btn-secondary' : 'btn-primary'}`} aria-hidden="true">
        {isFull(slot) ? 'Join the waitlist' : 'Request'}
      </span>
    </Link>
  );
}
