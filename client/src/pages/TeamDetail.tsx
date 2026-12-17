import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageTitle } from '../components/PageTitle';
import { Icon } from '../components/Icon';
import { LocalNote } from '../components/LocalNote';
import { useUser } from '../features/auth/AuthProvider';
import { isStaff } from '../features/auth/selectors';
import { removeTeam, saveTeam, uid, useProfile, useTeams } from '../features/local/store';
import { KIND_LABEL, blocksApplication, checkEligibility, downloadCsv, isOpen, teamsToCsv } from '../features/teams/eligibility';
import { dateOf, plural, wordCount } from '../lib/format';
import type { TeamApplication, TeamCall } from '../features/local/types';

const PITCH_MAX_WORDS = 60;

export default function TeamDetail() {
  const { id } = useParams();
  const user = useUser();
  const staff = isStaff(user);
  const teams = useTeams();
  const profile = useProfile(user.id);
  const navigate = useNavigate();
  const [pitch, setPitch] = useState('');
  const [pitchTouched, setPitchTouched] = useState(false);

  const team = teams.find((t) => t.id === id);

  if (!team) {
    return (
      <div className="stack stack-lg">
        <PageTitle title="Call not found" />
        <div className="empty-state">
          <h2>That call is not on the board</h2>
          <p className="text-muted">It may have been taken down, or it was raised in a different browser.</p>
          <p><Link className="btn btn-sm" to="/teams"><Icon name="chevron-left" size={18} />Back to the board</Link></p>
        </div>
      </div>
    );
  }

  const owner = team.ownerId === user.id;
  const pendingApproval = team.needsStaffApproval && team.approvedBy === null;
  const open = isOpen(team);
  const closed = new Date(team.deadline).getTime() <= Date.now();
  const mine = team.applications.find((a) => a.applicantId === user.id);
  const isMember = team.members.some((m) => m.studentId === user.id);
  const checks = staff ? [] : checkEligibility(team.eligibility, profile.student, null);
  const blocked = blocksApplication(checks);
  const pitchWords = wordCount(pitch);

  function patch(next: Partial<TeamCall>) { saveTeam({ ...team!, ...next }); }

  function apply(e: React.FormEvent) {
    e.preventDefault();
    setPitchTouched(true);
    if (pitch.trim() === '' || pitchWords > PITCH_MAX_WORDS) return;
    const application: TeamApplication = {
      id: uid(), applicantId: user.id, applicantName: user.name,
      pitch: pitch.trim(), state: 'pending', createdAt: new Date().toISOString(),
    };
    patch({ applications: [...team!.applications, application] });
    setPitch('');
  }

  function decide(application: TeamApplication, state: 'approved' | 'declined') {
    const applications = team!.applications.map((a) => (a.id === application.id ? { ...a, state } : a));
    const members = state === 'approved' && team!.members.length < team!.maxSize
      ? [...team!.members, { id: uid(), name: application.applicantName, studentId: application.applicantId, role: 'Member' }]
      : team!.members;
    patch({ applications, members });
  }

  const pending = team.applications.filter((a) => a.state === 'pending');

  return (
    <div className="stack stack-lg">
      <p><Link className="backlink" to="/teams"><Icon name="chevron-left" size={18} />All calls</Link></p>

      <PageTitle title={team.title}>
        {KIND_LABEL[team.kind]}{team.courseCode && ` · ${team.courseCode}`} · announced by {team.ownerName}
      </PageTitle>

      {pendingApproval && (
        <p className="alert alert-info" role="status">
          <Icon name="pending" size={18} />
          {staff
            ? 'This call was raised by a student and is not on the board until you approve it.'
            : 'Waiting for a TA or professor to approve this call. Only you and staff can see it.'}
        </p>
      )}

      {team.pictureDataUrl && <img className="team-pic" src={team.pictureDataUrl} alt="" />}

      <div className="team-layout">
        <div className="stack stack-lg">
          <section aria-labelledby="about-h">
            <h2 id="about-h">About</h2>
            <p className="prose">{team.description}</p>
            {team.sourceUrl && (
              <p>
                <a href={team.sourceUrl} target="_blank" rel="noreferrer noopener">
                  <Icon name="link" size={16} />Brief, rubric or repository
                </a>
              </p>
            )}
          </section>

          <section aria-labelledby="spec-h">
            <h2 id="spec-h">Team specification</h2>
            <p className="prose">{team.teamSpec}</p>
            <p className="text-sm text-muted">
              Teams of {team.minSize === team.maxSize ? team.minSize : `${team.minSize} to ${team.maxSize}`}.
              {' '}{plural(Math.max(team.maxSize - team.members.length, 0), 'place')} left.
            </p>
          </section>

          <section aria-labelledby="members-h">
            <h2 id="members-h">Who is on it</h2>
            {team.members.length === 0 ? (
              <p className="text-muted">Nobody yet.</p>
            ) : (
              <ul className="member-list">
                {team.members.map((m) => (
                  <li key={m.id} className="member">
                    <Icon name="user" size={18} />
                    <span><strong>{m.name}</strong> <span className="text-sm text-muted">· {m.role}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(owner || staff) && (
            <section aria-labelledby="apps-h">
              <h2 id="apps-h">Applications</h2>
              {team.applications.length === 0 ? (
                <p className="text-muted">No one has applied yet.</p>
              ) : (
                <ul className="stack stack-sm">
                  {team.applications.map((a) => (
                    <li key={a.id} className={`card application is-${a.state}`}>
                      <div className="bar">
                        <p><strong>{a.applicantName}</strong> <span className="text-sm text-muted">· {dateOf(a.createdAt)}</span></p>
                        {a.state === 'pending'
                          ? <span className="badge badge-pending"><Icon name="pending" size={13} />Pending</span>
                          : a.state === 'approved'
                            ? <span className="badge badge-allocated"><Icon name="check" size={13} />Approved</span>
                            : <span className="badge badge-rejected"><Icon name="close" size={13} />Declined</span>}
                      </div>
                      <p className="prose">{a.pitch}</p>
                      {owner && a.state === 'pending' && (
                        <div className="cluster">
                          <button type="button" className="btn btn-sm" onClick={() => decide(a, 'approved')} disabled={team.members.length >= team.maxSize}>
                            <Icon name="check" size={16} />Approve
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => decide(a, 'declined')}>
                            <Icon name="close" size={16} />Decline
                          </button>
                          {team.members.length >= team.maxSize && <span className="hint">The team is full.</span>}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        <aside className="stack team-side">
          <section className="card card-inset stack stack-sm" aria-labelledby="rules-h">
            <h3 id="rules-h" style={{ marginBottom: 0 }}><Icon name="lock" size={18} />Who may join</h3>
            {checks.length === 0 && (team.eligibility.minCgpa === null && team.eligibility.minYearLevel === null && team.eligibility.minPreviousProjectMark === null) ? (
              <p className="text-sm text-muted">Open to every student. No CGPA, year or mark rule was set.</p>
            ) : staff ? (
              <ul className="rule-list">
                {team.eligibility.minCgpa !== null && <li>CGPA of {team.eligibility.minCgpa.toFixed(2)} or above</li>}
                {team.eligibility.minYearLevel !== null && <li>Year {team.eligibility.minYearLevel} or above</li>}
                {team.eligibility.minPreviousProjectMark !== null && <li>Previous project mark of {team.eligibility.minPreviousProjectMark}% or above</li>}
              </ul>
            ) : (
              <ul className="rule-list">
                {checks.map((c) => (
                  <li key={c.label} className={`rule is-${c.outcome}`}>
                    <Icon name={c.outcome === 'met' ? 'check' : c.outcome === 'unmet' ? 'close' : 'unverified'} size={16} />
                    <span><strong>{c.label}.</strong> {c.detail}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card card-inset stack stack-sm" aria-labelledby="deadline-h">
            <h3 id="deadline-h" style={{ marginBottom: 0 }}><Icon name="deadline" size={18} />Deadline</h3>
            <p className="text-sm">
              {closed ? 'Closed on ' : 'Applications close '}
              <strong>{dateOf(team.deadline)}</strong>.
            </p>
          </section>

          {!staff && !isMember && (
            open ? (
              <form className="card stack stack-sm" onSubmit={apply} aria-labelledby="apply-h">
                <h3 id="apply-h" style={{ marginBottom: 0 }}>Apply to join</h3>
                {mine ? (
                  <p className="text-sm" role="status">
                    You applied on {dateOf(mine.createdAt)}. {mine.state === 'pending' ? 'Waiting on the owner.'
                      : mine.state === 'approved' ? 'You were approved.' : 'This one was declined.'}
                  </p>
                ) : blocked ? (
                  <p className="text-sm text-muted">
                    You do not meet every rule above, so applying is closed to you. Check your
                    {' '}<Link to="/profile/edit#portfolio">portfolio</Link> if a rule is marked unknown.
                  </p>
                ) : (
                  <>
                    <div className={`field${pitchTouched && (pitch.trim() === '' || pitchWords > PITCH_MAX_WORDS) ? ' is-invalid' : ''}`}>
                      <div className="cluster">
                        <label className="label" htmlFor="pitch">Why you</label>
                        <span className={`counter${pitchWords > PITCH_MAX_WORDS ? ' is-over' : ''}`} aria-hidden="true">{pitchWords}/{PITCH_MAX_WORDS}</span>
                      </div>
                      <textarea id="pitch" className="textarea" rows={4} value={pitch} onChange={(e) => setPitch(e.target.value)} />
                      {pitchTouched && pitch.trim() === '' && <span className="error">Write a line or two before you apply.</span>}
                      {pitchWords > PITCH_MAX_WORDS && <span className="error">That is {pitchWords} words. The limit is {PITCH_MAX_WORDS}.</span>}
                    </div>
                    <button type="submit" className="btn btn-block"><Icon name="users" size={18} />Apply</button>
                  </>
                )}
              </form>
            ) : (
              <p className="card card-inset text-sm text-muted">
                {closed ? 'Applications have closed.' : team.members.length >= team.maxSize ? 'The team is full.' : 'Not open for applications.'}
              </p>
            )
          )}

          {staff && pendingApproval && (
            <div className="card stack stack-sm">
              <h3 style={{ marginBottom: 0 }}>Approve this call?</h3>
              <p className="text-sm text-muted">Approving puts it on the board for every student who meets its rules.</p>
              <button type="button" className="btn btn-block" onClick={() => patch({ approvedBy: user.name })}>
                <Icon name="check" size={18} />Approve and list it
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={() => { removeTeam(team.id); navigate('/teams'); }}>
                <Icon name="trash" size={18} />Decline and remove
              </button>
            </div>
          )}

          {owner && (
            <div className="card stack stack-sm">
              <h3 style={{ marginBottom: 0 }}>Owner tools</h3>
              <button
                type="button" className="btn btn-secondary btn-block"
                onClick={() => downloadCsv(`${team.title.replace(/[^\w-]+/g, '-').toLowerCase()}-teams.csv`, teamsToCsv([team]))}
              >
                <Icon name="download" size={18} />Export teams as CSV
              </button>
              <p className="hint">
                {closed
                  ? 'The deadline has passed. Excel opens this file directly.'
                  : 'Available now; the notebook asks for this to be mailed automatically once the deadline passes, which is server work.'}
              </p>
              <button type="button" className="btn btn-ghost btn-block" onClick={() => { removeTeam(team.id); navigate('/teams'); }}>
                <Icon name="trash" size={18} />Take this call down
              </button>
            </div>
          )}

          {pending.length > 0 && owner && (
            <p className="text-sm" role="status">{plural(pending.length, 'application')} waiting on you.</p>
          )}
        </aside>
      </div>

      <LocalNote>
        This call lives in your browser. Mailing the owner a spreadsheet when the deadline
        passes needs the server endpoints in <code>docs/API-ADDITIONS.md</code>.
      </LocalNote>
    </div>
  );
}
