import { Link } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { Icon, type IconName } from '../../components/Icon';
import { VerificationBadge } from '../../components/Badges';
import type { Achievement, AchievementKind, Profile } from '../local/types';
import type { Role } from '../../api/types';
import { roleLabel } from '../../lib/format';

/**
 * The two cards the notebook draws:
 *
 *   Student        customised background band / picture / name / level + CGPA /
 *                  "Top 3 Achievement" as a numbered list.
 *   Doctor or TA   faculty and department marks flanking the picture / name /
 *                  courses / office-hours slots.
 *
 * Structure is the sketch's. What the sketch could not know is handled here: a CGPA the
 * student has not entered is an invitation, not a zero, and an achievement the student has
 * claimed but nobody has countersigned says so on its face.
 */

export const KIND_ICON: Record<AchievementKind, IconName> = {
  course: 'book', hackathon: 'hackathon', project: 'project', research: 'research',
};
export const KIND_LABEL: Record<AchievementKind, string> = {
  course: 'Course', hackathon: 'Hackathon', project: 'Production project', research: 'Academic research',
};

/**
 * A faculty or department has a crest in life and a string in our database. Rather than
 * ship a grey box captioned "logo", draw the initials as a stamped monogram — honest about
 * being generated, and still a mark you recognise at a glance.
 */
function Monogram({ text, caption }: { text: string; caption: string }) {
  const initials = text.split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0]!.toUpperCase()).join('');
  return (
    <span className="monogram" title={`${caption}: ${text}`}>
      <span className="monogram-mark" aria-hidden="true">{initials || '—'}</span>
      <span className="monogram-text">
        <span className="monogram-caption">{caption}</span>
        <span className="monogram-value">{text}</span>
      </span>
    </span>
  );
}

function Band({ profile, children }: { profile: Profile; children?: React.ReactNode }) {
  return (
    <div className={`profile-band bg-${profile.identity.background}`}>
      {children}
    </div>
  );
}

export interface ProfileCardProps {
  profile: Profile;
  name: string;
  role: Role;
  email?: string;
  points?: number;
  /** Rendered on your own profile; omitted when viewing somebody else's. */
  editHref?: string;
}

export function StudentProfileCard({ profile, name, email, points, editHref }: ProfileCardProps) {
  const { identity, student } = profile;
  const pinned = student.achievements.filter((a) => a.pinned).slice(0, 3);
  const display = identity.displayName || name;

  return (
    <article className="card profile-card">
      <Band profile={profile}>
        {editHref && (
          <Link className="btn btn-secondary btn-sm profile-edit" to={editHref}>
            <Icon name="pencil" size={16} />Edit profile
          </Link>
        )}
      </Band>

      <div className="profile-head">
        <Avatar name={display} src={identity.avatarDataUrl} size={96} />
        <div className="profile-id">
          <h2 className="profile-name">{display}</h2>
          <p className="profile-sub">
            Student
            {identity.department && <> · {identity.department}</>}
            {email && <> · <span className="profile-email">{email}</span></>}
          </p>
        </div>
      </div>

      <dl className="profile-stats">
        <div className="stat">
          <dt><Icon name="level" size={16} />Level</dt>
          <dd className="num">{student.level ? `Year ${student.level}` : <span className="stat-empty">Not set</span>}</dd>
        </div>
        <div className="stat">
          <dt><Icon name="cgpa" size={16} />CGPA</dt>
          <dd className="num">{student.cgpa !== null ? student.cgpa.toFixed(2) : <span className="stat-empty">Not set</span>}</dd>
        </div>
        {typeof points === 'number' && (
          <div className="stat">
            <dt><Icon name="star" size={16} />Points</dt>
            <dd className="num">{points}</dd>
          </div>
        )}
      </dl>

      {identity.motivation && <p className="profile-motivation">“{identity.motivation}”</p>}

      <section className="profile-top3" aria-labelledby="top3-h">
        <h3 id="top3-h">Top 3 achievements</h3>
        {pinned.length === 0 ? (
          <p className="text-muted text-sm">
            Nothing pinned yet.{' '}
            {editHref ? <Link to={editHref}>Add an achievement</Link> : 'This student has not pinned any achievements.'}
            {editHref && ' and pin up to three to show here.'}
          </p>
        ) : (
          <ol className="top3">
            {pinned.map((a, i) => <TopAchievement key={a.id} achievement={a} rank={i + 1} />)}
          </ol>
        )}
      </section>
    </article>
  );
}

function TopAchievement({ achievement, rank }: { achievement: Achievement; rank: number }) {
  return (
    <li className={`top3-row is-${achievement.state}`}>
      <span className="top3-rank num" aria-hidden="true">{rank}</span>
      <span className="top3-body">
        <span className="top3-title">
          <Icon name={KIND_ICON[achievement.kind]} size={16} />
          {achievement.evidenceUrl
            ? <a href={achievement.evidenceUrl} target="_blank" rel="noreferrer noopener">{achievement.title}</a>
            : achievement.title}
        </span>
        <span className="top3-meta text-sm text-muted">
          {KIND_LABEL[achievement.kind]}{achievement.year && ` · ${achievement.year}`}
        </span>
      </span>
      <VerificationBadge state={achievement.state} by={achievement.verifiedBy} />
    </li>
  );
}

/** Hours counted the way they are counted on paper: groups of five, struck through. */
function Tally({ count }: { count: number }) {
  const groups: number[] = [];
  for (let left = count; left > 0; left -= 5) groups.push(Math.min(left, 5));
  return (
    <span className="oh-bar" aria-hidden="true">
      {groups.map((n, g) => (
        <span className="oh-tally" key={g}>
          {Array.from({ length: Math.min(n, 4) }, (_, i) => <i key={i} />)}
          {n === 5 && <i className="struck" />}
        </span>
      ))}
    </span>
  );
}

export function StaffProfileCard({ profile, name, role, email, editHref }: ProfileCardProps) {
  const { identity, staff } = profile;
  const display = identity.displayName || name;

  return (
    <article className="card profile-card">
      <Band profile={profile}>
        <div className="profile-marks">
          {identity.faculty && <Monogram text={identity.faculty} caption="Faculty" />}
          {identity.department && <Monogram text={identity.department} caption="Department" />}
        </div>
        {editHref && (
          <Link className="btn btn-secondary btn-sm profile-edit" to={editHref}>
            <Icon name="pencil" size={16} />Edit profile
          </Link>
        )}
      </Band>

      <div className="profile-head">
        <Avatar name={display} src={identity.avatarDataUrl} size={96} staff />
        <div className="profile-id">
          <h2 className="profile-name">{display}</h2>
          <p className="profile-sub">
            {roleLabel(role)}
            {email && <> · <span className="profile-email">{email}</span></>}
          </p>
        </div>
      </div>

      {identity.motivation && <p className="profile-motivation">“{identity.motivation}”</p>}

      <section className="profile-section" aria-labelledby="courses-h">
        <h3 id="courses-h"><Icon name="book" size={18} />Courses</h3>
        {staff.courseCodes.length === 0 ? (
          <p className="text-muted text-sm">
            No courses listed yet.{editHref && <> <Link to={editHref}>Add the courses you teach</Link>.</>}
          </p>
        ) : (
          <ul className="course-strip">
            {staff.courseCodes.map((c) => <li key={c} className="course-chip">{c}</li>)}
          </ul>
        )}
      </section>

      <section className="profile-section" aria-labelledby="oh-h">
        <h3 id="oh-h"><Icon name="clock" size={18} />Office hours</h3>
        {staff.officeHoursPerWeek === null ? (
          <p className="text-muted text-sm">
            Not stated yet.{editHref && <> <Link to={editHref}>Say how many hours a week you hold</Link>.</>}
          </p>
        ) : (
          <p className="oh-count">
            <strong className="num">{staff.officeHoursPerWeek}</strong> {staff.officeHoursPerWeek === 1 ? 'hour' : 'hours'} a week
            <Tally count={Math.min(staff.officeHoursPerWeek, 20)} />
          </p>
        )}
      </section>
    </article>
  );
}
