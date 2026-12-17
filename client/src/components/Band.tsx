import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/**
 * A horizontal band that shows what fits and walks itself along when it does not.
 *
 * The rule the brief sets — "must be moving to show all items if it exceeds the box" —
 * is honoured exactly: it advances only when the content actually overruns, because a
 * band that slides with three items in a row that already fit is motion for its own sake.
 *
 * It stops on hover, on focus inside it, on the pause control, and entirely under
 * prefers-reduced-motion. Movement you cannot stop is a trap for anyone who reads slowly
 * or navigates by keyboard (WCAG 2.2.2), so the control is part of the component, not an
 * option a caller can forget.
 */
const STEP_MS = 4200;

export function Band({ title, icon, count, empty, children }: {
  title: string;
  icon: IconName;
  count: number;
  /** Shown instead of the rail when there is nothing in it. */
  empty: ReactNode;
  children: ReactNode;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [held, setHeld] = useState(false); // pointer or focus is inside
  const [atEnd, setAtEnd] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const railId = useId();

  const measure = useCallback(() => {
    const el = rail.current;
    if (!el) return;
    setOverflows(el.scrollWidth > el.clientWidth + 4);
    setAtStart(el.scrollLeft < 4);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    measure();
    const el = rail.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const c of Array.from(el.children)) ro.observe(c);
    return () => ro.disconnect();
  }, [measure, count]);

  /** One card's worth of travel, so a step always lands on a card edge. */
  const step = useCallback((dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    const card = el.firstElementChild as HTMLElement | null;
    const by = card ? card.offsetWidth + 16 : el.clientWidth * 0.8;
    const last = Math.max(0, el.scrollWidth - el.clientWidth);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    /* Clamp to the end, and only wrap on the tick after arriving there. Wrapping as soon
       as a full card would overshoot means a rail whose overflow is narrower than one
       card snaps home every time and never appears to move at all. */
    const target = dir === 1
      ? (el.scrollLeft >= last - 4 ? 0 : Math.min(last, el.scrollLeft + by))
      : Math.max(0, el.scrollLeft - by);
    el.scrollTo({ left: target, behavior: reduce ? 'auto' : 'smooth' });
  }, []);

  useEffect(() => {
    if (!overflows || !playing || held) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => step(1), STEP_MS);
    return () => window.clearInterval(t);
  }, [overflows, playing, held, step]);

  return (
    <section className="band" aria-labelledby={`${railId}-h`}>
      <header className="band-head">
        <h2 id={`${railId}-h`} className="band-title">
          <Icon name={icon} size={18} />
          {title}
          <span className="band-count num">{count}</span>
        </h2>
        {overflows && (
          <div className="band-controls">
            <button
              type="button" className="band-btn"
              onClick={() => setPlaying((p) => !p)}
              aria-pressed={playing}
              aria-controls={railId}
            >
              <Icon name={playing ? 'pause' : 'play'} size={16} />
              {playing ? 'Pause' : 'Play'}
            </button>
            <button type="button" className="band-btn band-step" onClick={() => { setPlaying(false); step(-1); }} disabled={atStart}>
              <Icon name="chevron-left" size={16} label="Previous" />
            </button>
            <button type="button" className="band-btn band-step" onClick={() => { setPlaying(false); step(1); }} disabled={atEnd}>
              <Icon name="chevron-right" size={16} label="Next" />
            </button>
          </div>
        )}
      </header>

      {count === 0 ? (
        <div className="band-empty">{empty}</div>
      ) : (
        <div
          id={railId}
          ref={rail}
          className={`band-rail${atStart ? ' at-start' : ''}${atEnd ? ' at-end' : ''}`}
          /* Focusable because it scrolls: a scroll region a keyboard cannot reach is
             content a keyboard cannot read. */
          tabIndex={0}
          role="group"
          aria-label={`${title}, scrollable`}
          onScroll={measure}
          onMouseEnter={() => setHeld(true)}
          onMouseLeave={() => setHeld(false)}
          onFocusCapture={() => setHeld(true)}
          onBlurCapture={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHeld(false); }}
        >
          {children}
        </div>
      )}
    </section>
  );
}
