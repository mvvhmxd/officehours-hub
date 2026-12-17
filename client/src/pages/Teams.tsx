import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageTitle } from '../components/PageTitle';
import { Icon } from '../components/Icon';
import { LocalNote } from '../components/LocalNote';
import { useUser } from '../features/auth/AuthProvider';
import { isStaff } from '../features/auth/selectors';
import { useTeams } from '../features/local/store';
import { KIND_LABEL, isOpen } from '../features/teams/eligibility';
import { dateOf, plural } from '../lib/format';
import type { TeamCall, TeamKind } from '../features/local/types';

/**
 * The board. Calls are pinned-up notices, not cards in a grid: each one is a thing somebody
 * wrote and put up, with its deadline and its joining rules on the face of it.
 */

const FILTERS: { id: TeamKind | 'all'; label: string }[] = [
  { id: 'all', label: 'Everything' },
  { id: 'course_project', label: 'Course projects' },
  { id: 'hackathon', label: 'Hackathons' },
  { id: 'independent', label: 'Independent' },
  { id: 'student_search', label: 'Students looking' },
];

export default function Teams() {
  const user = useUser();
  const staff = isStaff(user);
  const teams = useTeams();
  const [filter, setFilter] = useState<TeamKind | 'all'>('all');
  const now = Date.now();

  const visible = useMemo(() => {
    const list = filter === 'all' ? teams : teams.filter((t) => t.kind === filter);
    // Awaiting approval: the owner and staff see it; nobody else does.
    return list.filter((t) => t.approvedBy !== null || !t.needsStaffApproval || staff || t.ownerId === user.id);
  }, [teams, filter, staff, user.id]);

  const awaiting = teams.filter((t) => t.needsStaffApproval && t.approvedBy === null);

  return (
    <div className="stack stack-lg">
      <PageTitle
        title="Teams"
        aside={<Link className="btn btn-sm" to="/teams/new"><Icon name="plus" size={18} />{staff ? 'Announce a project' : 'Look for teammates'}</Link>}
      >
        {staff
          ? 'Projects and hackathons you have announced, and students asking for approval to form a team.'
          : 'Projects and hackathons open to you, and calls other students have raised.'}
      </PageTitle>

      {staff && awaiting.length > 0 && (
        <p className="alert alert-info">
          <Icon name="info" size={18} />
          {plural(awaiting.length, 'student call')} waiting for your approval before {awaiting.length === 1 ? 'it goes' : 'they go'} on the board.
        </p>
      )}

      <div className="chip-row" role="group" aria-label="Filter by kind">
        {FILTERS.map((f) => (
          <button
            key={f.id} type="button" className="chip"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty-state">
          <h2>Nothing on the board</h2>
          <p className="text-muted">
            {staff
              ? 'Announce a project or a hackathon and it appears here with its team specification and joining rules.'
              : 'No calls match that filter yet. You can raise your own — a TA or professor approves it before it is listed.'}
          </p>
          <p><Link className="btn btn-sm" to="/teams/new"><Icon name="plus" size={18} />{staff ? 'Announce a project' : 'Raise a call'}</Link></p>
        </div>
      ) : (
        <ul className="board">
          {visible.map((t) => <BoardNotice key={t.id} team={t} now={now} />)}
        </ul>
      )}

      <LocalNote>
        Team calls are held on this device. <code>docs/API-ADDITIONS.md</code> lists the
        endpoints that would make them shared, and the mail and spreadsheet the deadline
        should trigger.
      </LocalNote>
    </div>
  );
}

function BoardNotice({ team, now }: { team: TeamCall; now: number }) {
  const open = isOpen(team, now);
  const pendingApproval = team.needsStaffApproval && team.approvedBy === null;
  const spotsLeft = team.maxSize - team.members.length;

  return (
    <li className="notice">
      <Link className="notice-link" to={`/teams/${team.id}`}>
        {/* The slip's fixing, not an icon standing in for meaning. */}
        <span className="notice-pin" aria-hidden="true"><Icon name="thumbtack" size={15} /></span>
        {team.pictureDataUrl && <img className="notice-pic" src={team.pictureDataUrl} alt="" />}

        <span className="notice-body">
          <span className="notice-kind">{KIND_LABEL[team.kind]}{team.courseCode && ` · ${team.courseCode}`}</span>
          <span className="notice-title">{team.title}</span>
          <span className="notice-meta text-sm text-muted">
            {team.ownerName} · teams of {team.minSize === team.maxSize ? team.minSize : `${team.minSize}–${team.maxSize}`}
            {' · '}closes {dateOf(team.deadline)}
          </span>
        </span>

        <span className="notice-end">
          {pendingApproval ? (
            <span className="badge badge-pending"><Icon name="pending" size={13} />Awaiting approval</span>
          ) : open ? (
            <span className="badge badge-seats"><Icon name="users" size={13} />{plural(spotsLeft, 'place')} left</span>
          ) : (
            <span className="badge badge-claimed"><Icon name="deadline" size={13} />Closed</span>
          )}
        </span>
      </Link>
    </li>
  );
}
