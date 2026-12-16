import { MAX_NOTE_WORDS, MAX_SKILLS, type MatchmakerState } from './state';

export const skillCount = (s: MatchmakerState) => s.form.skills.length;
export const skillsOverLimit = (s: MatchmakerState) => skillCount(s) > MAX_SKILLS;
export const skillCounterText = (s: MatchmakerState) => `${skillCount(s)} / ${MAX_SKILLS} skills chosen`;

export const noteWords = (s: MatchmakerState) => (s.form.note.trim() === '' ? 0 : s.form.note.trim().split(/\s+/).length);
export const noteOverLimit = (s: MatchmakerState) => noteWords(s) > MAX_NOTE_WORDS;
export const noteCounterText = (s: MatchmakerState) => `${noteWords(s)} / ${MAX_NOTE_WORDS} words`;

export const canSave = (s: MatchmakerState) =>
  s.profile.status === 'ready' && skillCount(s) >= 1 && !skillsOverLimit(s) && !noteOverLimit(s) && s.save.status !== 'saving';

/** Suggestions only make sense once a profile is saved for the chosen course. */
export const hasSavedProfile = (s: MatchmakerState) => s.profile.status === 'ready' && s.profile.saved !== null;

export const saveStatusText = (s: MatchmakerState) => {
  if (s.save.status === 'saving') return 'Saving…';
  if (s.save.status === 'saved') return 'Profile saved.';
  if (s.save.status === 'failed') return s.save.message;
  return '';
};

export const suggestionCountText = (s: MatchmakerState) => {
  if (!hasSavedProfile(s)) return 'Save your profile to see suggestions.';
  if (s.suggestions.status === 'loading' && s.suggestions.items.length === 0) return 'Loading teammates…';
  if (s.suggestions.status === 'error') return 'Could not load teammates';
  const n = s.suggestions.items.length;
  return `${n} ${n === 1 ? 'teammate' : 'teammates'} suggested`;
};
