import { useEffect, useReducer } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { PageTitle } from '../components/PageTitle';
import { fetchCourses, fetchSlots } from '../features/find/api';
import { FilterPanel } from '../features/find/FilterPanel';
import { apiQuery, filtersFromParams, filtersToParams, hasActiveFilters, isEmpty, resultCountText, visibleItems } from '../features/find/selectors';
import { findReducer, initialFindState } from '../features/find/state';
import { SlotCard } from '../features/slots/SlotCard';
import { useDebounced, useNow } from '../lib/hooks';

export default function FindSlots() {
  const [params, setParams] = useSearchParams();
  const [state, dispatch] = useReducer(findReducer, params, (p) => initialFindState(filtersFromParams(p)));
  const now = useNow();
  const { filters } = state;
  const debouncedQ = useDebounced(filters.q, 300);

  // event -> state -> URL: filters live in the reducer; the query string mirrors them.
  useEffect(() => {
    const next = filtersToParams(filters).toString();
    if (next !== params.toString()) setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  useEffect(() => {
    let live = true;
    fetchCourses().then((items) => live && dispatch({ type: 'courses/loaded', items })).catch(() => live && dispatch({ type: 'courses/failed' }));
    return () => { live = false; };
  }, []);

  const query = apiQuery(filters, debouncedQ);
  useEffect(() => {
    let live = true;
    dispatch({ type: 'results/requested' });
    fetchSlots(query)
      .then((items) => live && dispatch({ type: 'results/loaded', items }))
      .catch((e) => live && dispatch({ type: 'results/failed', message: e instanceof ApiError ? e.message : 'Something went wrong.' }));
    return () => { live = false; };
  }, [query, state.reloadKey]);

  const items = visibleItems(state);
  return (
    <>
      <PageTitle title="Find office hours">Open slots for your groups. Requests close 6 hours before a slot starts.</PageTitle>
      <div className="results-layout">
        <FilterPanel filters={filters} courses={state.courses.items} dispatch={dispatch} />
        <section aria-labelledby="res-h" className="stack" aria-busy={state.results.status === 'loading'}>
          <h2 id="res-h" className="sr-only">Results</h2>
          <p className="text-muted" role="status" style={{ margin: 0 }}>{resultCountText(state)}</p>

          {state.results.status === 'error' && (
            <div className="alert" role="alert">
              <p style={{ margin: 0 }}><strong>Could not load office hours.</strong> {state.results.error}</p>
              <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 'var(--s-3)' }} onClick={() => dispatch({ type: 'results/retried' })}>Try again</button>
            </div>
          )}

          {isEmpty(state) && (
            <div className="empty-state">
              <h3>No office hours match your filters</h3>
              <p className="text-muted">Try another day or clear the filters. New slots appear when your TAs publish them.</p>
              {hasActiveFilters(filters) && <button type="button" className="btn btn-secondary" onClick={() => dispatch({ type: 'filters/reset' })}>Reset filters</button>}
            </div>
          )}

          {items.map((s) => <SlotCard key={s.id} slot={s} now={now} />)}
        </section>
      </div>
    </>
  );
}
