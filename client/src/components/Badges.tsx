import type { BookingStatus, Priority, RequestStatus } from '../api/types';

export function PriorityBadge({ priority, long }: { priority: Priority | null; long?: boolean }) {
  if (!priority) return <span className="text-muted">n/a</span>;
  return priority === 'red'
    ? <span className="badge badge-red">{long ? 'Red: very important' : 'Red'}</span>
    : <span className="badge badge-green">{long ? 'Green: can be rescheduled' : 'Green'}</span>;
}

const REQUEST_CLASS: Record<RequestStatus, string> = { pending: 'badge-pending', allocated: 'badge-allocated', waitlisted: 'badge-waitlisted', withdrawn: '' };
const REQUEST_LABEL: Record<RequestStatus, string> = { pending: 'Pending', allocated: 'Allocated', waitlisted: 'Waitlisted', withdrawn: 'Withdrawn' };

export function RequestStatusBadge({ status, position }: { status: RequestStatus; position?: number | null }) {
  const label = status === 'waitlisted' && position ? `Waitlisted #${position}` : REQUEST_LABEL[status];
  return <span className={`badge ${REQUEST_CLASS[status]}`}>{label}</span>;
}

const BOOKING_CLASS: Record<BookingStatus, string> = { booked: 'badge-booked', attended: 'badge-attended', no_show: 'badge-no-show' };
const BOOKING_LABEL: Record<BookingStatus, string> = { booked: 'Booked', attended: 'Attended', no_show: 'No-show' };
export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <span className={`badge ${BOOKING_CLASS[status]}`}>{BOOKING_LABEL[status]}</span>;
}
