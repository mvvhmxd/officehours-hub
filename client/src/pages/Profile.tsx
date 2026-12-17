import { Link } from 'react-router-dom';
import { PageTitle } from '../components/PageTitle';
import { Icon } from '../components/Icon';
import { VerificationBadge } from '../components/Badges';
import { useUser } from '../features/auth/AuthProvider';
import { isStaff } from '../features/auth/selectors';
import { useProfile } from '../features/local/store';
import { StaffProfileCard, StudentProfileCard, KIND_ICON, KIND_LABEL } from '../features/profile/ProfileCard';
import { DevicesPanel } from '../features/profile/DevicesPanel';
import { LocalNote } from '../components/LocalNote';

export default function Profile() {
  const user = useUser();
  const profile = useProfile(user.id);
  const staff = isStaff(user);
  const claims = profile.student.achievements;

  return (
    <div className="stack stack-lg">
      <PageTitle title="My profile">
        How you appear to the rest of the hub.
      </PageTitle>

      {staff ? (
        <StaffProfileCard profile={profile} name={user.name} role={user.role} email={user.email} editHref="/profile/edit" />
      ) : (
        <StudentProfileCard profile={profile} name={user.name} role={user.role} email={user.email} points={user.points} editHref="/profile/edit" />
      )}

      <LocalNote>
        Your profile, portfolio and trusted devices are held on this device. The API contract
        has no home for them yet — <code>docs/API-ADDITIONS.md</code> lists what the server needs.
      </LocalNote>

      {!staff && (
        <section className="stack" aria-labelledby="claims-h">
          <div className="bar">
            <h2 id="claims-h" style={{ marginBottom: 0 }}>Everything you have claimed</h2>
            <Link className="btn btn-secondary btn-sm" to="/profile/edit#portfolio">
              <Icon name="pencil" size={18} />Edit portfolio
            </Link>
          </div>

          {claims.length === 0 ? (
            <div className="empty-state">
              <h3>Your portfolio is empty</h3>
              <p className="text-muted">
                Courses, hackathons, projects and research go here. A TA or an admin checks each one.
              </p>
              <p><Link className="btn btn-sm" to="/profile/edit#portfolio"><Icon name="plus" size={18} />Add your first achievement</Link></p>
            </div>
          ) : (
            <ul className="ach-list">
              {claims.map((a) => (
                <li key={a.id} className={`ach-row is-${a.state}`}>
                  <span className="ach-kind" aria-hidden="true"><Icon name={KIND_ICON[a.kind]} size={20} /></span>
                  <div className="ach-body">
                    <p className="ach-title">{a.title}{a.pinned && <Icon name="pin-board" size={14} className="ach-pin" />}</p>
                    <p className="ach-meta text-sm text-muted">
                      {KIND_LABEL[a.kind]}{a.year && ` · ${a.year}`}{a.detail && ` · ${a.detail}`}
                    </p>
                  </div>
                  <div className="ach-actions">
                    <VerificationBadge state={a.state} by={a.verifiedBy} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <DevicesPanel userId={user.id} />
    </div>
  );
}
