import type { Mode, SlotSummary } from '../../api/types';
import { emptyFilters, type FindState, type Filters } from './state';

/** Filters -> URL query string (only non-default values, so /find stays clean). */
export function filtersToParams(f: Filters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set('q', f.q);
  if (f.course) p.set('course', f.course);
  if (f.day) p.set('day', f.day);
  if (f.mode) p.set('mode', f.mode);
  if (f.available) p.set('available', 'true');
  return p;
}

/** URL query string -> filters (initial state, so links and reloads restore the view). */
export function filtersFromParams(p: URLSearchParams): Filters {
  const mode = p.get('mode');
  return {
    q: p.get('q') ?? '',
    course: p.get('course') ?? '',
    day: /^\d{4}-\d{2}-\d{2}$/.test(p.get('day') ?? '') ? p.get('day')! : '',
    mode: mode === 'online' || mode === 'in_person' ? (mode as Mode) : '',
    available: p.get('available') === 'true',
  };
}

/** The API query uses the same keys, with the *debounced* search text. */
export const apiQuery = (f: Filters, debouncedQ: string) => {
  const p = filtersToParams({ ...f, q: debouncedQ.trim() });
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const activeFilterCount = (f: Filters) =>
  [f.q.trim() !== '', f.course !== '', f.day !== '', f.mode !== '', f.available].filter(Boolean).length;
export const hasActiveFilters = (f: Filters) => activeFilterCount(f) > 0 && JSON.stringify(f) !== JSON.stringify(emptyFilters);

/** Items to render: the server filters too, but "available" is re-checked here so a stale list can never show full slots. */
export const visibleItems = (s: FindState): SlotSummary[] =>
  s.filters.available ? s.results.items.filter((i) => i.remaining > 0) : s.results.items;

export const resultCountText = (s: FindState) => {
  if (s.results.status === 'loading' && s.results.items.length === 0) return 'Loading office hours…';
  if (s.results.status === 'error') return 'Could not load office hours';
  const n = visibleItems(s).length;
  return `${n} ${n === 1 ? 'slot' : 'slots'} found`;
};
export const isEmpty = (s: FindState) => s.results.status === 'ready' && visibleItems(s).length === 0;
