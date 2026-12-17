import type { BookingStatus, Priority, RequestStatus } from '../api/types';
import { Icon, type IconName } from './Icon';

/**
 * Status is never carried by colour alone: every badge is colour + a drawn icon + a word,
 * and each one also owns a distinct border treatment (dotted while pending, dashed while
 * waiting, square once it is a real booking). Three channels, so the badge survives
 * greyscale, forced colours, and the 8% of men who will not see the red/green pair.
 */

export function PriorityBadge({ priority, long }: { priority: Priority | null; long?: boolean }) {
  if (!priority) return <span className="text-muted">n/a</span>;
  return priority === 'red' ? (
    <span className="badge badge-red">
      <Icon name="priority-red" size={14} />
      {long ? 'Red: very important' : 'Red'}
    </span>
  ) : (
    <span className="badge badge-green">
      <Icon name="priority-green" size={14} />
      {long ? 'Green: can be rescheduled' : 'Green'}
    </span>
  );
}

const REQUEST_CLASS: Record<RequestStatus, string> = { pending: 'badge-pending', allocated: 'badge-allocated', waitlisted: 'badge-waitlisted', withdrawn: '' };
const REQUEST_LABEL: Record<RequestStatus, string> = { pending: 'Pending', allocated: 'Allocated', waitlisted: 'Waitlisted', withdrawn: 'Withdrawn' };
const REQUEST_ICON: Record<RequestStatus, IconName> = { pending: 'pending', allocated: 'allocated', waitlisted: 'waitlisted', withdrawn: 'close' };

export function RequestStatusBadge({ status, position }: { status: RequestStatus; position?: number | null }) {
  const label = status === 'waitlisted' && position ? `Waitlisted #${position}` : REQUEST_LABEL[status];
  return (
    <span className={`badge ${REQUEST_CLASS[status]}`}>
      <Icon name={REQUEST_ICON[status]} size={14} />
      {label}
    </span>
  );
}

const BOOKING_CLASS: Record<BookingStatus, string> = { booked: 'badge-booked', attended: 'badge-attended', no_show: 'badge-no-show' };
const BOOKING_LABEL: Record<BookingStatus, string> = { booked: 'Booked', attended: 'Attended', no_show: 'No-show' };
const BOOKING_ICON: Record<BookingStatus, IconName> = { booked: 'booked', attended: 'attended', no_show: 'no-show' };

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span className={`badge ${BOOKING_CLASS[status]}`}>
      <Icon name={BOOKING_ICON[status]} size={14} />
      {BOOKING_LABEL[status]}
    </span>
  );
}

/** Countersigned, or still the student's own word. Used on every portfolio claim. */
export function VerificationBadge({ state, by }: { state: 'claimed' | 'verified' | 'rejected'; by?: string | null }) {
  if (state === 'verified') {
    return (
      <span className="badge badge-verified" title={by ? `Verified by ${by}` : undefined}>
        {/* The one authored moment: the seal is drawn, not switched on. */}
        <Icon name="verified" size={14} className="is-drawn" />
        Verified
      </span>
    );
  }
  if (state === 'rejected') {
    return (
      <span className="badge badge-rejected">
        <Icon name="close" size={14} />
        Not accepted
      </span>
    );
  }
  return (
    <span className="badge badge-claimed">
      <Icon name="unverified" size={14} />
      Your claim
    </span>
  );
}
