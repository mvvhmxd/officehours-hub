import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageTitle } from '../components/PageTitle';
import { Icon } from '../components/Icon';
import { LocalNote } from '../components/LocalNote';
import { useUser } from '../features/auth/AuthProvider';
import { isStaff } from '../features/auth/selectors';
import { saveProfile, useProfile } from '../features/local/store';
import { IdentityForm, identityIsValid } from '../features/profile/IdentityForm';
import { StaffPortfolioForm, StudentPortfolioForm, staffPortfolioIsValid, studentPortfolioIsValid } from '../features/profile/PortfolioForm';
import { StaffProfileCard, StudentProfileCard } from '../features/profile/ProfileCard';
import type { Profile } from '../features/local/types';

/**
 * Editing is a draft against a live preview: the card beside the form is the real card
 * component, not a mock of it, so what you see while typing is what the rest of the hub
 * will see. Nothing is written until Save, and leaving with unsaved work is caught.
 */
export default function ProfileEdit() {
  const user = useUser();
  const stored = useProfile(user.id);
  const staff = isStaff(user);
  const navigate = useNavigate();

  const [draft, setDraft] = useState<Profile>(stored);
  const [saved, setSaved] = useState(false);

  // If the stored record changes underneath an untouched form (another tab, first load),
  // take the new one rather than overwriting it with a stale draft.
  const dirty = JSON.stringify(draft) !== JSON.stringify(stored);
  useEffect(() => { if (!dirty) setDraft(stored); }, [stored]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const valid = identityIsValid(draft.identity)
    && (staff ? staffPortfolioIsValid(draft.staff) : studentPortfolioIsValid(draft.student));

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    saveProfile(user.id, { identity: draft.identity, student: draft.student, staff: draft.staff });
    setSaved(true);
  }

  // The confirmation is announced, then the person is taken to the card they just changed.
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => navigate('/profile'), 900);
    return () => clearTimeout(t);
  }, [saved, navigate]);

  return (
    <form className="stack stack-lg" onSubmit={onSubmit}>
      <PageTitle
        title="Edit profile"
        aside={
          <div className="cluster">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/profile')}>Cancel</button>
            <button type="submit" className="btn btn-sm" disabled={!valid || !dirty}>
              <Icon name="check" size={18} />Save changes
            </button>
          </div>
        }
      >
        Your picture, who you are on campus, and what you have earned.
      </PageTitle>

      <p className="sr-only" role="status">{saved ? 'Profile saved.' : dirty ? 'You have unsaved changes.' : ''}</p>
      {saved && (
        <p className="alert alert-info" role="status">
          <Icon name="check" size={18} />Saved. Taking you back to your profile…
        </p>
      )}

      <div className="edit-layout">
        <div className="stack stack-lg">
          <section className="stack" aria-labelledby="identity-h">
            <h2 id="identity-h"><Icon name="user" size={20} />Personal identity</h2>
            <IdentityForm
              value={draft.identity}
              name={user.name}
              staff={staff}
              onChange={(identity) => setDraft({ ...draft, identity })}
            />
          </section>

          <hr />

          <section className="stack" id="portfolio" aria-labelledby="portfolio-h">
            <h2 id="portfolio-h"><Icon name="award" size={20} />Portfolio</h2>
            {staff ? (
              <StaffPortfolioForm value={draft.staff} onChange={(s) => setDraft({ ...draft, staff: s })} />
            ) : (
              <StudentPortfolioForm value={draft.student} onChange={(s) => setDraft({ ...draft, student: s })} />
            )}
          </section>
        </div>

        <aside className="edit-preview" aria-label="Live preview of your profile card">
          <p className="preview-caption"><Icon name="sparkle" size={16} />Live preview</p>
          {staff ? (
            <StaffProfileCard profile={draft} name={user.name} role={user.role} email={user.email} />
          ) : (
            <StudentProfileCard profile={draft} name={user.name} role={user.role} email={user.email} points={user.points} />
          )}
        </aside>
      </div>

      <LocalNote>
        Saving writes to this browser. When the server grows the profile endpoints in
        <code>docs/API-ADDITIONS.md</code>, this form posts instead and nothing above changes.
      </LocalNote>

      <div className="cluster">
        <button type="submit" className="btn" disabled={!valid || !dirty}>
          <Icon name="check" size={18} />Save changes
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setDraft(stored)} disabled={!dirty}>
          Discard changes
        </button>
      </div>
    </form>
  );
}
