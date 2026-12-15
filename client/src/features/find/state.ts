import type { CourseOption, Mode, SlotSummary } from '../../api/types';

export interface Filters {
  q: string;
  course: string;            // course code, '' = all
  day: string;               // YYYY-MM-DD, '' = any
  mode: Mode | '';           // '' = both
  available: boolean;        // only slots with free spots
}
export const emptyFilters: Filters = { q: '', course: '', day: '', mode: '', available: false };

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface FindState {
  filters: Filters;
  results: { status: LoadStatus; items: SlotSummary[]; error: string };
  courses: { status: LoadStatus; items: CourseOption[] };
  /** Bumped by "Try again" so the fetch effect re-runs for an unchanged query. */
  reloadKey: number;
}

export const initialFindState = (filters: Filters): FindState => ({
  filters,
  results: { status: 'idle', items: [], error: '' },
  courses: { status: 'idle', items: [] },
  reloadKey: 0,
});

export type FindAction =
  | { type: 'filters/queryChanged'; value: string }
  | { type: 'filters/courseChanged'; value: string }
  | { type: 'filters/dayChanged'; value: string }
  | { type: 'filters/modeToggled'; mode: Mode }
  | { type: 'filters/availableToggled' }
  | { type: 'filters/reset' }
  | { type: 'courses/loaded'; items: CourseOption[] }
  | { type: 'courses/failed' }
  | { type: 'results/retried' }
  | { type: 'results/requested' }
  | { type: 'results/loaded'; items: SlotSummary[] }
  | { type: 'results/failed'; message: string };

export function findReducer(s: FindState, a: FindAction): FindState {
  switch (a.type) {
    case 'filters/queryChanged': return { ...s, filters: { ...s.filters, q: a.value } };
    case 'filters/courseChanged': return { ...s, filters: { ...s.filters, course: a.value } };
    case 'filters/dayChanged': return { ...s, filters: { ...s.filters, day: a.value } };
    case 'filters/modeToggled': return { ...s, filters: { ...s.filters, mode: s.filters.mode === a.mode ? '' : a.mode } };
    case 'filters/availableToggled': return { ...s, filters: { ...s.filters, available: !s.filters.available } };
    case 'filters/reset': return { ...s, filters: emptyFilters };
    case 'courses/loaded': return { ...s, courses: { status: 'ready', items: a.items } };
    case 'courses/failed': return { ...s, courses: { status: 'error', items: [] } };
    case 'results/retried': return { ...s, reloadKey: s.reloadKey + 1 };
    case 'results/requested': return { ...s, results: { ...s.results, status: 'loading', error: '' } };
    case 'results/loaded': return { ...s, results: { status: 'ready', items: a.items, error: '' } };
    case 'results/failed': return { ...s, results: { status: 'error', items: [], error: a.message } };
  }
}
