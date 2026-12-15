import type { Dispatch } from 'react';
import type { CourseOption } from '../../api/types';
import type { FindAction, Filters } from './state';

export function FilterPanel({ filters, courses, dispatch }: { filters: Filters; courses: CourseOption[]; dispatch: Dispatch<FindAction> }) {
  return (
    <form className="filters stack" role="search" aria-label="Filter office hours" onSubmit={(e) => e.preventDefault()}>
      <div className="field">
        <label className="label" htmlFor="f-q">Search staff or course</label>
        <input className="input" id="f-q" type="search" placeholder="Hana, CSE362c" value={filters.q}
          onChange={(e) => dispatch({ type: 'filters/queryChanged', value: e.target.value })} />
      </div>
      <div className="field">
        <label className="label" htmlFor="f-course">Course</label>
        <select className="select" id="f-course" value={filters.course} onChange={(e) => dispatch({ type: 'filters/courseChanged', value: e.target.value })}>
          <option value="">All my courses</option>
          {courses.map((c) => <option key={c.id} value={c.code}>{c.code} {c.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label className="label" htmlFor="f-day">Day</label>
        <input className="input" id="f-day" type="date" value={filters.day} onChange={(e) => dispatch({ type: 'filters/dayChanged', value: e.target.value })} />
      </div>
      <div className="stack stack-sm">
        <span className="label" id="f-mode-l">Mode and availability</span>
        <div className="chip-row" role="group" aria-labelledby="f-mode-l">
          <button type="button" className="chip" aria-pressed={filters.mode === 'in_person'} onClick={() => dispatch({ type: 'filters/modeToggled', mode: 'in_person' })}>In person</button>
          <button type="button" className="chip" aria-pressed={filters.mode === 'online'} onClick={() => dispatch({ type: 'filters/modeToggled', mode: 'online' })}>Online</button>
          <button type="button" className="chip" aria-pressed={filters.available} onClick={() => dispatch({ type: 'filters/availableToggled' })}>Has free spots</button>
        </div>
      </div>
    </form>
  );
}
