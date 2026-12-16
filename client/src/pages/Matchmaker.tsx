import { useEffect, useReducer, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { PageTitle } from '../components/PageTitle';
import { fetchCourses, fetchProfile, fetchSuggestions, saveProfile } from '../features/matchmaker/api';
import { canSave, hasSavedProfile, noteCounterText, noteOverLimit, saveStatusText, skillCounterText, skillsOverLimit, suggestionCountText } from '../features/matchmaker/selectors';
import { initialMatchmakerState, matchmakerReducer, MAX_NOTE_WORDS, MAX_SKILLS, SKILLS, SKILL_LABELS, type FieldName } from '../features/matchmaker/state';

const label = (k: string) => SKILL_LABELS[k] ?? k;

export default function Matchmaker() {
  const [state, dispatch] = useReducer(matchmakerReducer, initialMatchmakerState);
  const { form, save, courseCode } = state;

  useEffect(() => {
    let live = true;
    fetchCourses().then((items) => live && dispatch({ type: 'courses/loaded', items })).catch(() => live && dispatch({ type: 'courses/failed' }));
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!courseCode) return;
    let live = true;
    dispatch({ type: 'profile/requested' });
    fetchProfile(courseCode)
      .then((profile) => live && dispatch({ type: 'profile/loaded', profile }))
      .catch((e) => live && dispatch({ type: 'profile/failed', message: e instanceof ApiError ? e.message : 'Something went wrong.' }));
    return () => { live = false; };
  }, [courseCode]);

  const saved = hasSavedProfile(state);
  useEffect(() => {
    if (!courseCode || !saved) return;
    let live = true;
    dispatch({ type: 'suggestions/requested' });
    fetchSuggestions(courseCode)
      .then((items) => live && dispatch({ type: 'suggestions/loaded', items }))
      .catch((e) => live && dispatch({ type: 'suggestions/failed', message: e instanceof ApiError ? e.message : 'Something went wrong.' }));
    return () => { live = false; };
  }, [courseCode, saved, state.reloadKey]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSave(state)) return;
    dispatch({ type: 'save/started' });
    try {
      const profile = await saveProfile(courseCode, { skills: form.skills, ...(form.note.trim() ? { note: form.note.trim() } : {}), lookingForTeam: form.lookingForTeam });
      dispatch({ type: 'save/succeeded', profile });
    } catch (err) {
      const fieldErrors: Partial<Record<FieldName, string>> = {};
      if (err instanceof ApiError) {
        for (const [k, v] of Object.entries(err.fields ?? {})) if (k === 'skills' || k === 'note' || k === 'lookingForTeam') fieldErrors[k] = v;
        dispatch({ type: 'save/rejected', message: err.message, fieldErrors });
      } else dispatch({ type: 'save/rejected', message: 'Something went wrong.', fieldErrors });
    }
  }

  const skillsErr = save.fieldErrors.skills;
  const noteErr = save.fieldErrors.note;
  const status = saveStatusText(state);
  return (
    <>
      <PageTitle title="Project matchmaker">Find teammates with skills that complement yours. Only students in the same course can see your profile.</PageTitle>
      <div className="form-layout">
        <form className="stack card" noValidate onSubmit={onSubmit} aria-labelledby="mm-form-h">
          <h2 id="mm-form-h" className="card-title">Your project profile</h2>

          <div className="field">
            <label className="label" htmlFor="mm-course">Course</label>
            <select className="select" id="mm-course" value={courseCode} onChange={(e) => dispatch({ type: 'course/chosen', code: e.target.value })} disabled={state.courses.items.length === 0}>
              {state.courses.items.map((c) => <option key={c.id} value={c.code}>{c.code} {c.name}</option>)}
            </select>
            {state.courses.status === 'error' && <span className="error">Could not load your courses.</span>}
          </div>

          <fieldset className={`fieldset field ${skillsErr || skillsOverLimit(state) ? 'is-invalid' : ''}`} aria-describedby={`mm-skills-count${skillsErr ? ' mm-skills-err' : ''}`}>
            <legend className="legend">Your skills <span className="req" aria-hidden="true">*</span></legend>
            <div className="skill-grid">
              {SKILLS.map((k) => (
                <label key={k} className="check">
                  <input type="checkbox" name="skills" value={k} checked={form.skills.includes(k)} onChange={() => dispatch({ type: 'form/skillToggled', skill: k })} />
                  <span>{label(k)}</span>
                </label>
              ))}
            </div>
            <span className={`counter ${skillsOverLimit(state) ? 'is-over' : ''}`} id="mm-skills-count" aria-live="polite" style={{ marginLeft: 0 }}>{skillCounterText(state)}</span>
            <span className="hint">Pick 1 to {MAX_SKILLS}.</span>
            {skillsErr && <span className="error" id="mm-skills-err">{skillsErr}</span>}
          </fieldset>

          <div className={`field ${noteErr ? 'is-invalid' : ''}`}>
            <div className="cluster">
              <label className="label" htmlFor="mm-note">Note (optional)</label>
              <span className={`counter ${noteOverLimit(state) ? 'is-over' : ''}`} id="mm-note-count" aria-live="polite">{noteCounterText(state)}</span>
            </div>
            <textarea className="textarea" id="mm-note" rows={3} value={form.note} aria-invalid={noteErr ? true : undefined}
              aria-describedby={`mm-note-hint mm-note-count${noteErr ? ' mm-note-err' : ''}`}
              onChange={(e) => dispatch({ type: 'form/noteChanged', value: e.target.value })} />
            <span className="hint" id="mm-note-hint">What you want to build, up to {MAX_NOTE_WORDS} words, no line breaks.</span>
            {noteErr && <span className="error" id="mm-note-err">{noteErr}</span>}
          </div>

          <div className="field">
            <label className="check" htmlFor="mm-looking">
              <input type="checkbox" id="mm-looking" checked={form.lookingForTeam} onChange={() => dispatch({ type: 'form/lookingToggled' })} />
              <span>I am looking for a team</span>
            </label>
            <span className="hint">Turn this off to hide your profile from other students.</span>
          </div>

          <div className="cluster">
            <button className="btn btn-primary" type="submit" disabled={!canSave(state)}>{save.status === 'saving' ? 'Saving…' : 'Save profile'}</button>
            <span role="status" aria-live="polite" className={save.status === 'failed' ? 'error' : 'text-muted'}>{status}</span>
          </div>
        </form>

        <section aria-labelledby="mm-sugg-h" className="stack" aria-busy={state.suggestions.status === 'loading'}>
          <h2 id="mm-sugg-h" className="card-title">Suggested teammates</h2>
          <p className="text-muted" role="status" style={{ margin: 0 }}>{suggestionCountText(state)}</p>

          {saved && state.suggestions.status === 'error' && (
            <div className="alert" role="alert">
              <p style={{ margin: 0 }}><strong>Could not load teammates.</strong> {state.suggestions.error}</p>
            </div>
          )}

          {saved && state.suggestions.status === 'ready' && state.suggestions.items.length === 0 && (
            <div className="empty-state">
              <h3>No teammates yet</h3>
              <p className="text-muted">Nobody else in this course is looking for a team right now. Check back later.</p>
            </div>
          )}

          <ul className="stack mm-list" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {saved && state.suggestions.items.map((s) => (
              <li key={s.student.id} className="card stack stack-sm">
                <div className="cluster cluster-between">
                  <h3 className="card-title">{s.student.name}</h3>
                  <p className="mm-score"><span className="num">{s.score}</span> <span className="text-muted">match score</span></p>
                </div>
                <ul className="skill-tags" aria-label={`Skills of ${s.student.name}`}>
                  {s.skills.map((k) => <li key={k} className="skill-tag">{label(k)}</li>)}
                </ul>
                {s.note && <p style={{ margin: 0 }}>{s.note}</p>}
                <p className="hint" style={{ margin: 0 }}>
                  {s.breakdown.filter((b) => b.skills.length > 0).map((b) => `${b.rule === 'complements' ? 'Complements you' : 'Shared'}: ${b.skills.map(label).join(', ')} (+${b.points})`).join(' · ') || 'No skills to compare.'}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
