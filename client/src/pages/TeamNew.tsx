import { useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageTitle } from '../components/PageTitle';
import { Icon } from '../components/Icon';
import { useUser } from '../features/auth/AuthProvider';
import { isStaff } from '../features/auth/selectors';
import { saveTeam, uid } from '../features/local/store';
import { readWideImage } from '../lib/imageFile';
import { wordCount } from '../lib/format';
import type { TeamCall, TeamKind } from '../features/local/types';

/**
 * "All must add project Pic, Description, Sourse/Rubric Link, Team Spesification, who
 * authorized To join Team, year Level, gpa, minimum privious course project marks."
 *
 * So every one of those is a field, and the three eligibility rules are optional on their
 * face — a call that sets none is open to everyone, and says so rather than leaving the
 * reader to work it out from three blanks.
 */

const STAFF_KINDS: { id: TeamKind; label: string; hint: string }[] = [
  { id: 'course_project', label: 'Course project', hint: 'Tied to a course you teach. Students on that course see it first.' },
  { id: 'hackathon', label: 'Hackathon', hint: 'Open to any student who meets the rules you set.' },
  { id: 'independent', label: 'Independent project', hint: 'Your own project, outside any one course.' },
];

const DESCRIPTION_MAX_WORDS = 120;

export default function TeamNew() {
  const user = useUser();
  const staff = isStaff(user);
  const navigate = useNavigate();
  const id = useId().replace(/:/g, '');
  const fileRef = useRef<HTMLInputElement>(null);

  const [kind, setKind] = useState<TeamKind>(staff ? 'course_project' : 'student_search');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [teamSpec, setTeamSpec] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [minSize, setMinSize] = useState(2);
  const [maxSize, setMaxSize] = useState(4);
  const [deadline, setDeadline] = useState('');
  const [minCgpa, setMinCgpa] = useState('');
  const [minYearLevel, setMinYearLevel] = useState('');
  const [minMark, setMinMark] = useState('');
  const [picture, setPicture] = useState<string | null>(null);
  const [pictureError, setPictureError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const descWords = wordCount(description);
  const errors = {
    title: title.trim() === '' ? 'Give the project a title students will recognise.' : null,
    description: description.trim() === '' ? 'Say what the project is.'
      : descWords > DESCRIPTION_MAX_WORDS ? `That is ${descWords} words. The limit is ${DESCRIPTION_MAX_WORDS}.` : null,
    teamSpec: teamSpec.trim() === '' ? 'Say how the team is meant to be made up.' : null,
    sizes: minSize < 1 || maxSize < minSize ? 'The largest team cannot be smaller than the smallest.' : null,
    deadline: deadline === '' ? 'Pick the date applications close.'
      : new Date(deadline).getTime() <= Date.now() ? 'The deadline has to be in the future.' : null,
    courseCode: kind === 'course_project' && courseCode.trim() === '' ? 'A course project needs its course code.' : null,
  };
  const valid = Object.values(errors).every((e) => e === null);
  const show = (key: keyof typeof errors) => (submitted ? errors[key] : null);

  async function onPick(file: File | undefined) {
    if (!file) return;
    setPictureError(null);
    const result = await readWideImage(file);
    if (result.ok) setPicture(result.dataUrl);
    else setPictureError(result.error);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!valid) {
      document.querySelector<HTMLElement>('.field.is-invalid .input, .field.is-invalid .textarea')?.focus();
      return;
    }
    const team: TeamCall = {
      id: uid(),
      kind,
      title: title.trim(),
      description: description.trim(),
      pictureDataUrl: picture,
      sourceUrl: sourceUrl.trim(),
      teamSpec: teamSpec.trim(),
      minSize,
      maxSize,
      eligibility: {
        minCgpa: minCgpa === '' ? null : Number(minCgpa),
        minYearLevel: minYearLevel === '' ? null : Number(minYearLevel),
        minPreviousProjectMark: minMark === '' ? null : Number(minMark),
      },
      courseCode: courseCode.trim() ? courseCode.trim().toUpperCase() : null,
      ownerId: user.id,
      ownerName: user.name,
      ownerRole: user.role,
      needsStaffApproval: !staff,
      approvedBy: null,
      deadline: new Date(deadline).toISOString(),
      members: staff ? [] : [{ id: uid(), name: user.name, studentId: user.id, role: 'Raised this call' }],
      applications: [],
      createdAt: new Date().toISOString(),
    };
    saveTeam(team);
    navigate(`/teams/${team.id}`);
  }

  return (
    <form className="stack stack-lg" onSubmit={onSubmit} noValidate>
      <PageTitle title={staff ? 'Announce a project' : 'Look for teammates'}>
        {staff
          ? 'It goes on the board as soon as you post it.'
          : 'A TA or professor approves your call before other students see it.'}
      </PageTitle>

      {staff && (
        <fieldset className="fieldset stack">
          <legend className="legend">What kind of call is this?</legend>
          <div className="stack stack-sm">
            {STAFF_KINDS.map((k) => (
              <label key={k.id} className="choice">
                <input type="radio" name={`${id}-kind`} value={k.id} checked={kind === k.id} onChange={() => setKind(k.id)} />
                <span className="choice-body">
                  <span className="choice-title">{k.label}</span>
                  <span className="text-sm text-muted">{k.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className={`field${show('title') ? ' is-invalid' : ''}`}>
        <label className="label" htmlFor={`${id}-title`}>Title <span className="req" aria-hidden="true">*</span></label>
        <input
          id={`${id}-title`} className="input" value={title} maxLength={120}
          aria-invalid={!!show('title') || undefined} aria-describedby={show('title') ? `${id}-title-err` : undefined}
          onChange={(e) => setTitle(e.target.value)}
        />
        {show('title') && <span className="error" id={`${id}-title-err`}>{errors.title}</span>}
      </div>

      {kind === 'course_project' && (
        <div className={`field${show('courseCode') ? ' is-invalid' : ''}`} style={{ maxWidth: '14rem' }}>
          <label className="label" htmlFor={`${id}-course`}>Course code <span className="req" aria-hidden="true">*</span></label>
          <input
            id={`${id}-course`} className="input" value={courseCode} maxLength={12} placeholder="CSE362"
            aria-invalid={!!show('courseCode') || undefined}
            onChange={(e) => setCourseCode(e.target.value.toUpperCase())}
          />
          {show('courseCode') && <span className="error">{errors.courseCode}</span>}
        </div>
      )}

      <fieldset className="fieldset stack">
        <legend className="legend">Project picture</legend>
        <div className="pic-picker">
          {picture
            ? <img className="pic-preview" src={picture} alt="The picture you picked for this project" />
            : <span className="pic-preview is-blank" aria-hidden="true"><Icon name="camera" size={28} /></span>}
          <div className="stack stack-sm">
            <div className="cluster">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
                <Icon name="upload" size={18} />{picture ? 'Change picture' : 'Add a picture'}
              </button>
              {picture && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicture(null)}>
                  <Icon name="trash" size={18} />Remove
                </button>
              )}
            </div>
            <p className="hint">Cropped to 16:9 and held on this device. It is what people see on the board.</p>
            {pictureError && <span className="error" role="alert">{pictureError}</span>}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a project picture" tabIndex={-1} onChange={(e) => { void onPick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </fieldset>

      <div className={`field${show('description') ? ' is-invalid' : ''}`}>
        <div className="cluster">
          <label className="label" htmlFor={`${id}-desc`}>Description <span className="req" aria-hidden="true">*</span></label>
          <span className={`counter${descWords > DESCRIPTION_MAX_WORDS ? ' is-over' : ''}`} aria-hidden="true">{descWords}/{DESCRIPTION_MAX_WORDS} words</span>
        </div>
        <textarea
          id={`${id}-desc`} className="textarea" value={description} rows={5}
          aria-invalid={!!show('description') || undefined}
          onChange={(e) => setDescription(e.target.value)}
        />
        {show('description') && <span className="error">{errors.description}</span>}
      </div>

      <div className={`field${show('teamSpec') ? ' is-invalid' : ''}`}>
        <label className="label" htmlFor={`${id}-spec`}>Team specification <span className="req" aria-hidden="true">*</span></label>
        <textarea
          id={`${id}-spec`} className="textarea" value={teamSpec} rows={4}
          placeholder="One front-end, one back-end, one on the report. At least one member who has taken CSE341."
          aria-invalid={!!show('teamSpec') || undefined}
          onChange={(e) => setTeamSpec(e.target.value)}
        />
        {show('teamSpec') ? <span className="error">{errors.teamSpec}</span>
          : <span className="hint">How the team should be made up, and what each member is expected to cover.</span>}
      </div>

      <div className="field">
        <label className="label" htmlFor={`${id}-src`}>Source or rubric link</label>
        <input
          id={`${id}-src`} className="input" type="url" value={sourceUrl}
          placeholder="https://…" onChange={(e) => setSourceUrl(e.target.value)}
        />
        <span className="hint">The brief, the rubric, or the repository students should start from.</span>
      </div>

      <div className="form-grid">
        <div className={`field${show('sizes') ? ' is-invalid' : ''}`}>
          <label className="label" htmlFor={`${id}-min`}>Smallest team</label>
          <input id={`${id}-min`} className="input num" type="number" min={1} max={20} value={minSize} onChange={(e) => setMinSize(Number(e.target.value))} />
        </div>
        <div className={`field${show('sizes') ? ' is-invalid' : ''}`}>
          <label className="label" htmlFor={`${id}-max`}>Largest team</label>
          <input id={`${id}-max`} className="input num" type="number" min={1} max={20} value={maxSize} onChange={(e) => setMaxSize(Number(e.target.value))} />
          {show('sizes') && <span className="error">{errors.sizes}</span>}
        </div>
        <div className={`field${show('deadline') ? ' is-invalid' : ''}`}>
          <label className="label" htmlFor={`${id}-deadline`}>Applications close <span className="req" aria-hidden="true">*</span></label>
          <input
            id={`${id}-deadline`} className="input" type="date" value={deadline}
            aria-invalid={!!show('deadline') || undefined}
            onChange={(e) => setDeadline(e.target.value)}
          />
          {show('deadline') && <span className="error">{errors.deadline}</span>}
        </div>
      </div>

      <fieldset className="fieldset stack">
        <legend className="legend">Who is authorised to join</legend>
        <p className="hint" style={{ marginTop: 0 }}>Leave a rule empty and it is not applied. Leave all three empty and the call is open to every student.</p>
        <div className="form-grid">
          <div className="field">
            <label className="label" htmlFor={`${id}-cgpa`}>Minimum CGPA</label>
            <input id={`${id}-cgpa`} className="input num" type="number" step="0.01" min={0} max={4} value={minCgpa} onChange={(e) => setMinCgpa(e.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor={`${id}-year`}>Minimum year level</label>
            <select id={`${id}-year`} className="select" value={minYearLevel} onChange={(e) => setMinYearLevel(e.target.value)}>
              <option value="">Any year</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>Year {n} or above</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor={`${id}-mark`}>Minimum previous project mark</label>
            <input id={`${id}-mark`} className="input num" type="number" min={0} max={100} value={minMark} onChange={(e) => setMinMark(e.target.value)} />
            <span className="hint">Percent.</span>
          </div>
        </div>
      </fieldset>

      <div className="cluster">
        <button type="submit" className="btn">
          <Icon name="megaphone" size={18} />{staff ? 'Put it on the board' : 'Send for approval'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/teams')}>Cancel</button>
      </div>
      {submitted && !valid && (
        <p className="alert" role="alert"><Icon name="warning" size={18} />Some fields still need attention. They are marked above.</p>
      )}
    </form>
  );
}
