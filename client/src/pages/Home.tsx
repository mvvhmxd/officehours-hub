import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useUser } from '../features/auth/AuthProvider';
import { fetchMyRequests } from '../features/myRequests/api';
import { isStaff } from '../features/auth/selectors';
import { useProfile, useTeams } from '../features/local/store';
import { KIND_LABEL } from '../features/teams/eligibility';
import { Avatar } from '../components/Avatar';
import { Monogram } from '../components/Monogram';
import { Band } from '../components/Band';
import { Icon } from '../components/Icon';
import { LocalNote } from '../components/LocalNote';
import { PriorityBadge, RequestStatusBadge } from '../components/Badges';
import type { RequestView } from '../api/types';

const dayTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const dayOnly = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export default function Home() {
  const user = useUser();
  const profile = useProfile(user.id);
  const teams = useTeams();
  const staff = isStaff(user);

  useEffect(() => { document.title = 'Home · OfficeHours Hub'; }, []);

  const [items, setItems] = useState<RequestView[] | null>(null);
  useEffect(() => {
    if (staff) { setItems([]); return; }
    let live = true;
    fetchMyRequests().then((r) => live && setItems(r)).catch(() => live && setItems([]));
    return () => { live = false; };
  }, [staff]);

  /** Assigned means a place is held for you: the request carried, and there is a booking. */
  const assigned = useMemo(
    () => (items ?? [])
      .filter((r) => r.status === 'allocated' && r.booking)
      .sort((a, b) => a.booking!.startsAt.localeCompare(b.booking!.startsAt)),
    [items],
  );

  /** Enrolled: you are on the team, or you own the call. */
  const enrolled = useMemo(
    () => teams
      .filter((t) => t.ownerId === user.id || t.members.some((m) => m.id === user.id))
      .sort((a, b) => a.deadline.localeCompare(b.deadline)),
    [teams, user.id],
  );

  const level = profile.student?.level;
  const courses = profile.student?.enrolledCourseCodes ?? profile.staff?.courseCodes ?? [];

  return (
    <main id="main" tabIndex={-1} className="container stack stack-lg home">
      {/* Who you are, before what you owe. */}
      <section className="home-id">
        <div className={`home-id-band bg-${profile.identity.background || 'ruled'}`} aria-hidden="true" />
        <Avatar
          name={profile.identity.displayName || user.name}
          src={profile.identity.avatarDataUrl}
          size={104}
          staff={staff}
        />
        <h1 className="home-name">{profile.identity.displayName || user.name}</h1>
        <p className="home-sub">
          {staff ? (user.role === 'ta' ? 'Teaching assistant' : 'Professor') : level ? `Year ${level}` : 'Student'}
          {courses.length ? <> · <span className="num">{courses.slice(0, 3).join(' ')}</span></> : null}
        </p>
        {/* The institution gets its own mark here instead of a clause in the line above. */}
        {(profile.identity.faculty || profile.identity.department) && (
          <div className="home-marks">
            {profile.identity.faculty && <Monogram size="sm" text={profile.identity.faculty} caption="Faculty" />}
            {profile.identity.department && <Monogram size="sm" text={profile.identity.department} caption="Department" />}
          </div>
        )}
        <Link className="btn btn-ghost btn-sm" to="/profile"><Icon name="user" size={16} />View profile</Link>
      </section>

      <Band
        title={staff ? 'Your published hours' : 'Assigned slots'}
        icon="booked"
        count={assigned.length}
        empty={
          staff
            ? <p>Hours you publish appear here. <Link to="/staff/slots">Publish an hour</Link>.</p>
            : items === null
              ? <p role="status">Checking your requests…</p>
              : <p>No slot is holding a place for you yet. <Link to="/find">Find office hours</Link> and say why you need one.</p>
        }
      >
        {assigned.map((r) => (
          <article className="band-card" key={r.id}>
            <p className="band-card-when num">{dayTime(r.booking!.startsAt)}</p>
            <h3 className="band-card-title">{r.slot.course.code}</h3>
            <p className="band-card-meta">
              {r.slot.owner.name} · {r.slot.mode === 'online' ? 'Online' : `Room ${r.slot.room ?? '—'}`}
            </p>
            <div className="band-card-marks">
              <PriorityBadge priority={r.priority} />
              <RequestStatusBadge status={r.status} />
            </div>
            <Link className="band-card-link" to={`/slots/${r.slot.id}`}>
              Open<span className="sr-only"> {r.slot.course.code} on {dayTime(r.booking!.startsAt)}</span>
              <Icon name="chevron-right" size={14} />
            </Link>
          </article>
        ))}
      </Band>

      <Band
        title="Projects and hackathons"
        icon="users"
        count={enrolled.length}
        empty={<p>You are not on a team yet. <Link to="/teams">See what is open</Link>.</p>}
      >
        {enrolled.map((t) => (
          <article className="band-card" key={t.id}>
            <p className="band-card-when">{KIND_LABEL[t.kind]}{t.courseCode ? <> · <span className="num">{t.courseCode}</span></> : null}</p>
            <h3 className="band-card-title">{t.title}</h3>
            <p className="band-card-meta">
              {t.members.length}/{t.maxSize} on the team · closes {dayOnly(t.deadline)}
            </p>
            <div className="band-card-marks">
              {t.ownerId === user.id && <span className="badge badge-claimed"><Icon name="pin" size={13} />You raised this</span>}
              {t.needsStaffApproval && !t.approvedBy && <span className="badge badge-pending"><Icon name="pending" size={13} />Awaiting approval</span>}
            </div>
            <Link className="band-card-link" to={`/teams/${t.id}`}>
              Open<span className="sr-only"> {t.title}</span>
              <Icon name="chevron-right" size={14} />
            </Link>
          </article>
        ))}
      </Band>

      <LocalNote>Teams are held on this device. <code>docs/API-ADDITIONS.md</code> lists the endpoints that would make them shared.</LocalNote>
    </main>
  );
}
