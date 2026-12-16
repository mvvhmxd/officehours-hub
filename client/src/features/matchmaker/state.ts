import type { CourseOption } from '../../api/types';
import type { Profile, Suggestion } from './api';

export const SKILLS = ['frontend', 'backend', 'database', 'ui_design', 'testing', 'security', 'devops', 'documentation'] as const;
export const SKILL_LABELS: Record<string, string> = {
  frontend: 'Frontend', backend: 'Backend', database: 'Database', ui_design: 'UI design',
  testing: 'Testing', security: 'Security', devops: 'DevOps', documentation: 'Documentation',
};
export const MAX_SKILLS = 5;
export const MAX_NOTE_WORDS = 30;

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed';
export type FieldName = 'skills' | 'note' | 'lookingForTeam';

export interface MatchmakerState {
  courses: { status: LoadStatus; items: CourseOption[] };
  courseCode: string;
  profile: { status: LoadStatus; saved: Profile | null };
  form: { skills: string[]; note: string; lookingForTeam: boolean };
  save: { status: SaveStatus; message: string; fieldErrors: Partial<Record<FieldName, string>> };
  suggestions: { status: LoadStatus; items: Suggestion[]; error: string };
  /** Bumped after a successful save so the suggestions fetch re-runs. */
  reloadKey: number;
}

export const initialMatchmakerState: MatchmakerState = {
  courses: { status: 'idle', items: [] },
  courseCode: '',
  profile: { status: 'idle', saved: null },
  form: { skills: [], note: '', lookingForTeam: true },
  save: { status: 'idle', message: '', fieldErrors: {} },
  suggestions: { status: 'idle', items: [], error: '' },
  reloadKey: 0,
};

export type MatchmakerAction =
  | { type: 'courses/loaded'; items: CourseOption[] }
  | { type: 'courses/failed' }
  | { type: 'course/chosen'; code: string }
  | { type: 'profile/requested' }
  | { type: 'profile/loaded'; profile: Profile | null }
  | { type: 'profile/failed'; message: string }
  | { type: 'form/skillToggled'; skill: string }
  | { type: 'form/noteChanged'; value: string }
  | { type: 'form/lookingToggled' }
  | { type: 'save/started' }
  | { type: 'save/succeeded'; profile: Profile }
  | { type: 'save/rejected'; message: string; fieldErrors: Partial<Record<FieldName, string>> }
  | { type: 'suggestions/requested' }
  | { type: 'suggestions/loaded'; items: Suggestion[] }
  | { type: 'suggestions/failed'; message: string };

const formFrom = (p: Profile | null) => (p ? { skills: p.skills, note: p.note ?? '', lookingForTeam: p.lookingForTeam } : initialMatchmakerState.form);

export function matchmakerReducer(s: MatchmakerState, a: MatchmakerAction): MatchmakerState {
  switch (a.type) {
    case 'courses/loaded': return { ...s, courses: { status: 'ready', items: a.items }, courseCode: s.courseCode || a.items[0]?.code || '' };
    case 'courses/failed': return { ...s, courses: { status: 'error', items: [] } };
    case 'course/chosen': return { ...s, courseCode: a.code, profile: { status: 'idle', saved: null }, form: initialMatchmakerState.form, save: initialMatchmakerState.save, suggestions: initialMatchmakerState.suggestions };
    case 'profile/requested': return { ...s, profile: { status: 'loading', saved: null } };
    case 'profile/loaded': return { ...s, profile: { status: 'ready', saved: a.profile }, form: formFrom(a.profile) };
    case 'profile/failed': return { ...s, profile: { status: 'error', saved: null }, save: { ...s.save, message: a.message } };
    case 'form/skillToggled': {
      const has = s.form.skills.includes(a.skill);
      const skills = has ? s.form.skills.filter((k) => k !== a.skill) : [...s.form.skills, a.skill];
      return { ...s, form: { ...s.form, skills }, save: { ...s.save, status: 'idle', fieldErrors: { ...s.save.fieldErrors, skills: undefined } } };
    }
    case 'form/noteChanged': return { ...s, form: { ...s.form, note: a.value.replace(/[\r\n]+/g, ' ') }, save: { ...s.save, status: 'idle', fieldErrors: { ...s.save.fieldErrors, note: undefined } } };
    case 'form/lookingToggled': return { ...s, form: { ...s.form, lookingForTeam: !s.form.lookingForTeam }, save: { ...s.save, status: 'idle' } };
    case 'save/started': return { ...s, save: { status: 'saving', message: '', fieldErrors: {} } };
    case 'save/succeeded': return { ...s, profile: { status: 'ready', saved: a.profile }, form: formFrom(a.profile), save: { status: 'saved', message: '', fieldErrors: {} }, reloadKey: s.reloadKey + 1 };
    case 'save/rejected': return { ...s, save: { status: 'failed', message: a.message, fieldErrors: a.fieldErrors } };
    case 'suggestions/requested': return { ...s, suggestions: { ...s.suggestions, status: 'loading', error: '' } };
    case 'suggestions/loaded': return { ...s, suggestions: { status: 'ready', items: a.items, error: '' } };
    case 'suggestions/failed': return { ...s, suggestions: { status: 'error', items: [], error: a.message } };
  }
}
