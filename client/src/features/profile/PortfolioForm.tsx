import { useId, useState } from 'react';
import { Icon } from '../../components/Icon';
import { VerificationBadge } from '../../components/Badges';
import { TagInput } from '../../components/TagInput';
import { KIND_ICON, KIND_LABEL } from './ProfileCard';
import { uid } from '../local/store';
import type { Achievement, AchievementKind, StaffPortfolio, StudentPortfolio } from '../local/types';

/**
 * "Portofolio Build up (student)": CGPA, enrolled courses, and achievements in four kinds —
 * courses, hackathons, production projects, academic research — each of which "checked and
 * verified via Admin or TA".
 *
 * So an achievement is added in the *claimed* state and cannot be moved out of it here.
 * Editing a verified claim sends it back to claimed, because a countersignature covers what
 * was read, not whatever it is edited into afterwards.
 */

const KINDS: AchievementKind[] = ['course', 'hackathon', 'project', 'research'];

const blankAchievement = (): Achievement => ({
  id: uid(), kind: 'project', title: '', detail: '', year: String(new Date().getFullYear()),
  evidenceUrl: '', state: 'claimed', verifiedBy: null, verifiedAt: null, pinned: false,
});

export function StudentPortfolioForm({ value, onChange }: { value: StudentPortfolio; onChange: (next: StudentPortfolio) => void }) {
  const id = useId().replace(/:/g, '');
  const [editing, setEditing] = useState<Achievement | null>(null);

  const cgpaInvalid = value.cgpa !== null && (value.cgpa < 0 || value.cgpa > 4);
  const pinnedCount = value.achievements.filter((a) => a.pinned).length;

  function save(a: Achievement) {
    const exists = value.achievements.some((x) => x.id === a.id);
    onChange({
      ...value,
      achievements: exists ? value.achievements.map((x) => (x.id === a.id ? a : x)) : [...value.achievements, a],
    });
    setEditing(null);
  }

  function togglePin(a: Achievement) {
    if (!a.pinned && pinnedCount >= 3) return;
    onChange({ ...value, achievements: value.achievements.map((x) => (x.id === a.id ? { ...x, pinned: !x.pinned } : x)) });
  }

  return (
    <div className="stack stack-lg">
      <div className="form-grid">
        <div className={`field${cgpaInvalid ? ' is-invalid' : ''}`}>
          <label className="label" htmlFor={`${id}-cgpa`}>CGPA</label>
          <input
            id={`${id}-cgpa`} className="input num" type="number" step="0.01" min={0} max={4} inputMode="decimal"
            value={value.cgpa ?? ''}
            aria-invalid={cgpaInvalid || undefined}
            aria-describedby={cgpaInvalid ? `${id}-cgpa-err` : `${id}-cgpa-hint`}
            onChange={(e) => onChange({ ...value, cgpa: e.target.value === '' ? null : Number(e.target.value) })}
          />
          {cgpaInvalid
            ? <span className="error" id={`${id}-cgpa-err`}>CGPA runs from 0.00 to 4.00.</span>
            : <span className="hint" id={`${id}-cgpa-hint`}>Shown on your profile card and used by team eligibility rules.</span>}
        </div>

        <div className="field">
          <label className="label" htmlFor={`${id}-level`}>Year level</label>
          <select
            id={`${id}-level`} className="select" value={value.level ?? ''}
            onChange={(e) => onChange({ ...value, level: e.target.value === '' ? null : Number(e.target.value) })}
          >
            <option value="">Not set</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>Year {n}</option>)}
          </select>
        </div>
      </div>

      <TagInput
        label="Enrolled courses"
        hint="Course codes, as they appear on your timetable. Press Enter after each one."
        placeholder="CSE362"
        values={value.enrolledCourseCodes}
        transform={(s) => s.toUpperCase().replace(/\s+/g, '')}
        onChange={(enrolledCourseCodes) => onChange({ ...value, enrolledCourseCodes })}
      />

      <section className="stack" aria-labelledby={`${id}-ach-h`}>
        <div className="bar">
          <div>
            <h3 id={`${id}-ach-h`} style={{ marginBottom: 0 }}>Achievements</h3>
            <p className="hint" style={{ margin: 0 }}>
              {pinnedCount}/3 pinned to your profile card. A TA or an admin checks each one before it counts.
            </p>
          </div>
          {!editing && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(blankAchievement())}>
              <Icon name="plus" size={18} />Add achievement
            </button>
          )}
        </div>

        {editing && <AchievementEditor achievement={editing} onCancel={() => setEditing(null)} onSave={save} />}

        {value.achievements.length === 0 && !editing && (
          <div className="empty-state">
            <h4>Nothing claimed yet</h4>
            <p className="text-muted">
              Add a course you did well in, a hackathon you placed at, a project you shipped, or research you published.
            </p>
          </div>
        )}

        {value.achievements.length > 0 && (
          <ul className="ach-list">
            {value.achievements.map((a) => (
              <li key={a.id} className={`ach-row is-${a.state}`}>
                <span className="ach-kind" aria-hidden="true"><Icon name={KIND_ICON[a.kind]} size={20} /></span>
                <div className="ach-body">
                  <p className="ach-title">{a.title || <em className="text-muted">Untitled</em>}</p>
                  <p className="ach-meta text-sm text-muted">
                    {KIND_LABEL[a.kind]}{a.year && ` · ${a.year}`}
                    {a.detail && ` · ${a.detail}`}
                  </p>
                  {a.evidenceUrl && (
                    <p className="text-sm">
                      <a href={a.evidenceUrl} target="_blank" rel="noreferrer noopener">
                        <Icon name="link" size={14} />Evidence
                      </a>
                    </p>
                  )}
                </div>
                <div className="ach-actions">
                  <VerificationBadge state={a.state} by={a.verifiedBy} />
                  <div className="cluster">
                    <button
                      type="button"
                      className={`btn btn-ghost btn-sm${a.pinned ? ' is-pinned' : ''}`}
                      aria-pressed={a.pinned}
                      disabled={!a.pinned && pinnedCount >= 3}
                      onClick={() => togglePin(a)}
                    >
                      <Icon name="pin-board" size={16} />
                      {a.pinned ? 'Pinned' : 'Pin'}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(a)}>
                      <Icon name="pencil" size={16} /><span className="sr-only">Edit {a.title || 'achievement'}</span>
                    </button>
                    <button
                      type="button" className="btn btn-ghost btn-sm"
                      onClick={() => onChange({ ...value, achievements: value.achievements.filter((x) => x.id !== a.id) })}
                    >
                      <Icon name="trash" size={16} /><span className="sr-only">Remove {a.title || 'achievement'}</span>
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function AchievementEditor({ achievement, onSave, onCancel }: {
  achievement: Achievement;
  onSave: (a: Achievement) => void;
  onCancel: () => void;
}) {
  const id = useId().replace(/:/g, '');
  const [draft, setDraft] = useState(achievement);
  const titleMissing = draft.title.trim() === '';
  const wasVerified = achievement.state === 'verified';

  return (
    <form
      className="card card-inset stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (titleMissing) return;
        // A countersignature covers what the verifier read. Change the text and it lapses.
        const changed = draft.title !== achievement.title || draft.detail !== achievement.detail
          || draft.evidenceUrl !== achievement.evidenceUrl || draft.kind !== achievement.kind;
        onSave(changed && wasVerified
          ? { ...draft, state: 'claimed', verifiedBy: null, verifiedAt: null }
          : draft);
      }}
    >
      <div className="form-grid">
        <div className="field">
          <label className="label" htmlFor={`${id}-kind`}>Kind</label>
          <select id={`${id}-kind`} className="select" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as AchievementKind })}>
            {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor={`${id}-year`}>Year</label>
          <input id={`${id}-year`} className="input num" inputMode="numeric" maxLength={4} value={draft.year} onChange={(e) => setDraft({ ...draft, year: e.target.value.replace(/\D/g, '') })} />
        </div>
      </div>

      <div className={`field${titleMissing ? ' is-invalid' : ''}`}>
        <label className="label" htmlFor={`${id}-title`}>Title <span className="req" aria-hidden="true">*</span></label>
        <input
          id={`${id}-title`} className="input" value={draft.title} maxLength={120} required
          placeholder="Second place, Faculty Hackathon"
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
      </div>

      <div className="field">
        <label className="label" htmlFor={`${id}-detail`}>Detail</label>
        <input
          id={`${id}-detail`} className="input" value={draft.detail} maxLength={160}
          placeholder="Team of four, 36 hours, routing app"
          onChange={(e) => setDraft({ ...draft, detail: e.target.value })}
        />
      </div>

      <div className="field">
        <label className="label" htmlFor={`${id}-url`}>Evidence link</label>
        <input
          id={`${id}-url`} className="input" type="url" value={draft.evidenceUrl}
          placeholder="https://github.com/…"
          onChange={(e) => setDraft({ ...draft, evidenceUrl: e.target.value })}
        />
        <span className="hint">What the TA or admin would open to check this. A repository, a certificate, a paper.</span>
      </div>

      {wasVerified && (
        <p className="alert alert-info text-sm" role="status">
          This one is already verified. Changing what it says sends it back for checking.
        </p>
      )}

      <div className="cluster">
        <button type="submit" className="btn btn-sm" disabled={titleMissing}><Icon name="check" size={18} />Save achievement</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

/** "Portofolio Build up (TA/Doctor): courses involved / office hours per week". */
export function StaffPortfolioForm({ value, onChange }: { value: StaffPortfolio; onChange: (next: StaffPortfolio) => void }) {
  const id = useId().replace(/:/g, '');
  const hours = value.officeHoursPerWeek;
  const hoursInvalid = hours !== null && (hours < 0 || hours > 40);

  return (
    <div className="stack stack-lg">
      <TagInput
        label="Courses you are involved in"
        hint="Course codes you teach or assist on. Press Enter after each one."
        placeholder="CSE362"
        values={value.courseCodes}
        transform={(s) => s.toUpperCase().replace(/\s+/g, '')}
        onChange={(courseCodes) => onChange({ ...value, courseCodes })}
      />

      <div className={`field${hoursInvalid ? ' is-invalid' : ''}`} style={{ maxWidth: '16rem' }}>
        <label className="label" htmlFor={`${id}-oh`}>Office hours per week</label>
        <input
          id={`${id}-oh`} className="input num" type="number" min={0} max={40} inputMode="numeric"
          value={hours ?? ''}
          aria-invalid={hoursInvalid || undefined}
          aria-describedby={hoursInvalid ? `${id}-oh-err` : `${id}-oh-hint`}
          onChange={(e) => onChange({ ...value, officeHoursPerWeek: e.target.value === '' ? null : Number(e.target.value) })}
        />
        {hoursInvalid
          ? <span className="error" id={`${id}-oh-err`}>Enter a number of hours between 0 and 40.</span>
          : <span className="hint" id={`${id}-oh-hint`}>What you commit to, not what you have published this week.</span>}
      </div>
    </div>
  );
}

export const studentPortfolioIsValid = (p: StudentPortfolio) => p.cgpa === null || (p.cgpa >= 0 && p.cgpa <= 4);
export const staffPortfolioIsValid = (p: StaffPortfolio) =>
  p.officeHoursPerWeek === null || (p.officeHoursPerWeek >= 0 && p.officeHoursPerWeek <= 40);
