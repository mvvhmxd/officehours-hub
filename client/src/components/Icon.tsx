import type { SVGProps } from 'react';

/**
 * One pen draws every icon in this product.
 *
 * Rules, held by every glyph below:
 *   - 24x24 box, 1.75 stroke, round caps and joins, no fill, `currentColor`.
 *   - Geometry is drawn, not generated: lines land a little short or long of the grid and
 *     arcs sit a little off-circular, the way a ballpoint does on ruled paper. That wobble
 *     is the point; perfect geometry belongs to a different product.
 *   - Optical weight is matched across the set: a glyph that reads heavy loses a stroke,
 *     never gains one.
 *
 * Replaces the Unicode glyphs that CSS used to inject through `content` (U+25D4, U+2713,
 * U+29D7, U+25A3, U+2715, U+25B2, U+25CF, U+2605, U+26A0). Those rendered as a different
 * shape on every operating system and said nothing to a screen reader.
 */
export type IconName =
  // request + booking state
  | 'pending' | 'allocated' | 'waitlisted' | 'booked' | 'attended' | 'no-show'
  // priority
  | 'priority-red' | 'priority-green'
  // points + feedback
  | 'star' | 'warning' | 'info' | 'check' | 'close'
  // slots
  | 'calendar' | 'clock' | 'pin' | 'video' | 'seat' | 'deadline'
  // people
  | 'user' | 'users' | 'teacher'
  // navigation
  | 'search' | 'filter' | 'chevron-down' | 'chevron-left' | 'chevron-right' | 'arrow-right'
  | 'pause' | 'play'
  | 'logout' | 'menu'
  // identity + portfolio
  | 'camera' | 'upload' | 'pencil' | 'trash' | 'plus' | 'link' | 'mail' | 'lock'
  | 'shield' | 'device'
  | 'phone'
  | 'thumbtack'
  | 'lectern' | 'book' | 'award' | 'research' | 'hackathon' | 'project'
  | 'level' | 'faculty' | 'cgpa' | 'verified' | 'unverified'
  // teams
  | 'megaphone' | 'pin-board' | 'download' | 'sparkle';

const PATHS: Record<IconName, JSX.Element> = {
  // ---- request + booking state -------------------------------------------------
  // a clock whose first quarter is inked in: time has started running
  pending: (<>
    <path d="M12 3.4c4.7-.1 8.7 3.8 8.6 8.6-.1 4.7-3.9 8.6-8.6 8.6-4.8 0-8.7-4-8.6-8.7C3.5 7.2 7.3 3.3 12 3.4Z" />
    <path d="M12 12V6.6a5.5 5.5 0 0 1 5.4 5.3Z" fill="currentColor" stroke="none" />
    <path d="M12 12h4.6" />
  </>),
  // a single countersigning tick, drawn in one stroke
  allocated: (<path d="M4.4 12.9 9.3 18 19.7 6.2" />),
  // people waiting in a line, the last one faint
  waitlisted: (<>
    <path d="M6.6 20.4v-2.1a3 3 0 0 1 3-3h.9" />
    <path d="M8.2 8.1a2.6 2.6 0 1 0 .1-1" />
    <path d="M13.9 20.4v-2.1a3 3 0 0 1 3-3h.6" />
    <path d="M15.5 8.1a2.6 2.6 0 1 0 .1-1" />
    <path d="M3.3 20.4v-1.6" opacity=".45" />
  </>),
  // a torn-off ticket with its stub notch
  booked: (<>
    <path d="M3.5 7.4h17v3.2a1.6 1.6 0 0 0 0 3.1v3.3h-17v-3.3a1.6 1.6 0 0 0 0-3.1Z" />
    <path d="M9.4 7.6v1.8M9.4 12.1v1.7M9.4 16.4v1" />
  </>),
  // two ticks: claimed, then countersigned
  attended: (<>
    <path d="M2.6 12.7 6.9 17 15.6 6.6" />
    <path d="M10.4 15.8 12.2 17.6 21.4 6.6" />
  </>),
  // an empty chair, seen from the side
  'no-show': (<>
    <path d="M6.4 3.8v8.4h8.3V3.9" />
    <path d="M4.6 12.2h12" />
    <path d="M14.6 12.3 16 20.3M6.5 12.3 5.2 20.3" />
  </>),
  // ---- priority ----------------------------------------------------------------
  // an urgent flag, its cloth creased
  'priority-red': (<>
    <path d="M5.6 21V3.4" />
    <path d="M5.7 4.1h11.7l-2.4 4.1 2.4 4.2H5.7Z" />
  </>),
  // a steady, closed circle: this one can wait
  'priority-green': (<>
    <path d="M12 4.1c4.4-.1 8 3.4 7.9 7.9 0 4.4-3.5 7.9-7.9 7.9-4.4.1-8-3.5-7.9-7.9C4.2 7.6 7.6 4.1 12 4.1Z" />
    <path d="M8.8 12.2 11 14.4l4.3-4.6" />
  </>),
  // ---- points + feedback ---------------------------------------------------------
  star: (<path d="M12 3.6l2.6 5.5 5.9.8-4.3 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.5 9.9l5.9-.8Z" />),
  warning: (<>
    <path d="M12 3.9 21.4 20H2.7Z" />
    <path d="M12 9.6v4.6" />
    <path d="M12 17.1h.01" />
  </>),
  info: (<>
    <path d="M12 3.9c4.5-.1 8.2 3.5 8.1 8.1 0 4.5-3.6 8.1-8.1 8.1-4.5.1-8.2-3.6-8.1-8.1C3.9 7.5 7.5 3.9 12 3.9Z" />
    <path d="M12 11.1v5.2" />
    <path d="M12 7.7h.01" />
  </>),
  check: (<path d="M4.6 12.6 9.2 17.3 19.5 6.7" />),
  close: (<path d="M5.4 5.2 18.7 18.8M18.7 5.2 5.4 18.8" />),
  // ---- slots ---------------------------------------------------------------------
  calendar: (<>
    <path d="M4.1 6.3h15.8v13.5H4.1Z" />
    <path d="M4.3 10.3h15.5" />
    <path d="M8.2 3.6v4.1M15.8 3.6v4.1" />
  </>),
  clock: (<>
    <path d="M12 3.6c4.6-.1 8.5 3.7 8.4 8.4 0 4.6-3.8 8.4-8.4 8.4-4.7.1-8.5-3.8-8.4-8.4C3.6 7.4 7.4 3.5 12 3.6Z" />
    <path d="M12 7.1v5.1l3.4 2" />
  </>),
  pin: (<>
    <path d="M12 2.9c3.4-.1 6.2 2.7 6.1 6.1 0 4.2-6.1 12.1-6.1 12.1S5.8 13.2 5.9 9C5.8 5.6 8.6 2.8 12 2.9Z" />
    <path d="M12 6.7a2.4 2.4 0 1 1-.1 4.8 2.4 2.4 0 0 1 .1-4.8Z" />
  </>),
  video: (<>
    <path d="M2.8 6.6h11.6v10.8H2.8Z" />
    <path d="m14.6 13.1 6.6 3.6V7.3l-6.6 3.5Z" />
  </>),
  // seats in a row, two of them taken
  seat: (<>
    <path d="M3.4 9.9h17.2v4.3H3.4Z" />
    <path d="M9.1 9.9v4.3M14.9 9.9v4.3" />
    <path d="M3.5 10h5.5v4.1H3.5Z" fill="currentColor" stroke="none" />
  </>),
  // an hourglass: time running out, not "forbidden" (a struck-through clock reads
  // as a prohibition sign at badge size)
  deadline: (<>
    <path d="M6.1 3.4h11.8M6.1 20.6h11.8" />
    <path d="M7.4 3.6c0 3.6.6 5.9 4.6 8.4-4 2.5-4.6 4.8-4.6 8.4" />
    <path d="M16.6 3.6c0 3.6-.6 5.9-4.6 8.4 4 2.5 4.6 4.8 4.6 8.4" />
    <path d="M9.3 17.6c1.5-1.4 3.9-1.4 5.4 0" />
  </>),
  // ---- people ----------------------------------------------------------------------
  user: (<>
    <path d="M19.4 20.6v-2.2a4.3 4.3 0 0 0-4.3-4.2H8.8a4.3 4.3 0 0 0-4.2 4.2v2.2" />
    <path d="M12 3.5a4 4 0 1 1-.1 8 4 4 0 0 1 .1-8Z" />
  </>),
  users: (<>
    <path d="M16.4 20.4v-2.1a4 4 0 0 0-4-3.9H6.6a4 4 0 0 0-3.9 3.9v2.1" />
    <path d="M9.5 3.7a3.6 3.6 0 1 1-.1 7.2 3.6 3.6 0 0 1 .1-7.2Z" />
    <path d="M21.3 20.4v-2.1a4 4 0 0 0-3-3.8" />
    <path d="M15.4 3.9a3.6 3.6 0 0 1 0 7" />
  </>),
  // a mortarboard: staff
  teacher: (<>
    <path d="M2.8 8.6 12 4.2l9.2 4.4L12 13Z" />
    <path d="M6.6 10.5v5.1c0 1.6 2.4 2.9 5.4 2.9s5.4-1.3 5.4-2.9v-5.1" />
    <path d="M21.2 8.8v5" />
  </>),
  // ---- navigation --------------------------------------------------------------------
  search: (<>
    <path d="M10.8 3.9a6.9 6.9 0 1 1-.1 13.8 6.9 6.9 0 0 1 .1-13.8Z" />
    <path d="m20.4 20.6-4.6-4.7" />
  </>),
  filter: (<path d="M3.4 4.6h17.2l-6.7 7.9v6.3l-3.8 2v-8.3Z" />),
  'chevron-down': (<path d="m6.1 9.2 6 6.1 5.9-6.1" />),
  'chevron-left': (<path d="M15 5.9 8.9 12l6.1 6.1" />),
  'chevron-right': (<path d="m9 5.9 6.1 6.1L9 18.1" />),
  pause: (<>
    <path d="M9.6 5.4v13.3" />
    <path d="M14.5 5.3v13.4" />
  </>),
  play: (<path d="M8.4 5.3 18.6 12 8.4 18.8Z" />),
  'arrow-right': (<>
    <path d="M3.8 12h16.4" />
    <path d="m14.1 5.7 6.1 6.3-6.1 6.2" />
  </>),
  logout: (<>
    <path d="M9.4 20.4H5.2V3.7h4.2" />
    <path d="M15.4 16.6 20 12l-4.6-4.6" />
    <path d="M19.8 12H9.1" />
  </>),
  menu: (<path d="M3.6 6.4h16.9M3.6 12h16.9M3.6 17.6h12.4" />),
  // ---- identity + portfolio ------------------------------------------------------------
  camera: (<>
    <path d="M3.3 7.9h3.9l1.7-2.4h6.3l1.7 2.4h3.8v11.4H3.3Z" />
    <path d="M12 10.1a3.5 3.5 0 1 1-.1 7 3.5 3.5 0 0 1 .1-7Z" />
  </>),
  upload: (<>
    <path d="M3.9 15.4v3.9h16.2v-3.9" />
    <path d="M12 3.8v11" />
    <path d="m7.4 8.3 4.6-4.5 4.6 4.5" />
  </>),
  pencil: (<>
    <path d="M16.3 3.9 20 7.6 8.2 19.5l-4.6.9 1-4.6Z" />
    <path d="m14.2 6.1 3.7 3.7" />
  </>),
  trash: (<>
    <path d="M3.9 6.4h16.2" />
    <path d="M8.5 6.3V3.9h6.9v2.4" />
    <path d="M5.8 6.5 6.9 20.3h10.2L18.2 6.5" />
  </>),
  plus: (<path d="M12 4.6v14.8M4.6 12h14.8" />),
  link: (<>
    <path d="M10.2 13.6a3.9 3.9 0 0 0 5.8.4l2.6-2.6a3.9 3.9 0 0 0-5.5-5.5l-1.5 1.4" />
    <path d="M13.8 10.4a3.9 3.9 0 0 0-5.8-.4l-2.6 2.6a3.9 3.9 0 0 0 5.5 5.5l1.5-1.4" />
  </>),
  mail: (<>
    <path d="M3.4 5.4h17.2v13.2H3.4Z" />
    <path d="m3.6 6.1 8.4 6.3 8.4-6.3" />
  </>),
  lock: (<>
    <path d="M4.9 10.6h14.2v9.7H4.9Z" />
    <path d="M8.1 10.4V7.6a3.9 3.9 0 0 1 7.8 0v2.8" />
  </>),
  shield: (<>
    <path d="M12 3.2 19.8 6v6c0 4-3.3 7.2-7.8 8.8C7.5 19.2 4.2 16 4.2 12V6Z" />
    <path d="m8.8 11.9 2.3 2.3 4.2-4.5" />
  </>),
  device: (<>
    <path d="M3.3 5.2h17.4v10.3H3.3Z" />
    <path d="M1.9 18.8h20.2" />
  </>),
  // a handset: a phone is not a laptop, and the trusted-device list has both
  phone: (<>
    <path d="M6.8 2.9h10.4v18.2H6.8Z" />
    <path d="M10.4 5.4h3.2" />
    <path d="M10.6 18.4h2.8" />
  </>),
  // a drawing pin, head on: `pin` is a map marker and already means "Where"
  thumbtack: (<>
    <path d="M8.3 3.6h7.4" />
    <path d="M9.9 3.9v4.3c0 1.7-2.5 2.3-2.5 4h9.2c0-1.7-2.5-2.3-2.5-4V3.9" />
    <path d="M12 12.2v8.2" />
  </>),
  // a lectern: the professor stands at one, the TA does not
  lectern: (<>
    <path d="M4.6 6.1 12 4.3l7.4 1.8-7.4 2.1Z" />
    <path d="M12 8.6v5.3" />
    <path d="M7.9 20.6 12 13.9l4.1 6.7Z" />
  </>),
  book: (<>
    <path d="M4.1 4.1h5.4A2.9 2.9 0 0 1 12 6.9v12.9a2.2 2.2 0 0 0-2.2-2.1H4.1Z" />
    <path d="M19.9 4.1h-5.4A2.9 2.9 0 0 0 12 6.9v12.9a2.2 2.2 0 0 1 2.2-2.1h5.7Z" />
  </>),
  // a rosette: an awarded, countersigned thing
  award: (<>
    <path d="M12 3.4a5.3 5.3 0 1 1-.1 10.6A5.3 5.3 0 0 1 12 3.4Z" />
    <path d="m8.6 13.2-1.5 7.4 4.9-2.6 4.9 2.6-1.5-7.4" />
  </>),
  // a flask: academic research
  research: (<>
    <path d="M9.5 3.6h5.1" />
    <path d="M10.3 3.7v5.5L4.9 18.4c-.8 1.3.1 2.9 1.7 2.9h10.8c1.6 0 2.5-1.6 1.7-2.9l-5.4-9.2V3.7" />
    <path d="M7.4 14.4h9.3" />
  </>),
  // angle brackets: a hackathon
  hackathon: (<>
    <path d="m8.4 8.1-4.6 4 4.6 4" />
    <path d="m15.6 8.1 4.6 4-4.6 4" />
    <path d="m13.4 4.6-2.8 15" />
  </>),
  // a shipped box: a production project
  project: (<>
    <path d="M12 3.3 20.6 8v8.2L12 20.9 3.4 16.2V8Z" />
    <path d="M3.6 8.1 12 12.6l8.4-4.5" />
    <path d="M12 12.7v8.1" />
  </>),
  // stacked rungs: year level
  level: (<>
    <path d="M4.2 19.3h4.3v-5.6H4.2Z" />
    <path d="M9.9 19.3h4.3V9.2H9.9Z" />
    <path d="M15.6 19.3h4.3V4.7h-4.3Z" />
  </>),
  // a building with a flag: faculty / department
  faculty: (<>
    <path d="M5.2 20.3V8.4L12 4.6l6.8 3.8v11.9" />
    <path d="M3.4 20.4h17.2" />
    <path d="M9.4 20.2v-5.1h5.2v5.1" />
    <path d="M9.6 10.4h1.2M13.2 10.4h1.2" />
  </>),
  // a rising line on ruled paper: CGPA
  cgpa: (<>
    <path d="M3.8 19.6h16.4" />
    <path d="m4.6 16.2 4.7-4.9 3.5 3.3 6.6-7.5" />
    <path d="M15.6 7.1h3.9v3.9" />
  </>),
  // countersigned
  verified: (<>
    <path d="M12 3.1 14.3 5l2.9-.4 1 2.8 2.5 1.6-1 2.8 1 2.8-2.5 1.6-1 2.8-2.9-.4L12 20.4 9.7 18.5l-2.9.4-1-2.8-2.5-1.6 1-2.8-1-2.8 2.5-1.6 1-2.8 2.9.4Z" />
    <path d="m9 11.9 2.2 2.2 4.1-4.4" />
  </>),
  // the same seal, unsigned, cut along a dotted line
  unverified: (<>
    <path d="M12 3.1 14.3 5l2.9-.4 1 2.8 2.5 1.6-1 2.8 1 2.8-2.5 1.6-1 2.8-2.9-.4L12 20.4 9.7 18.5l-2.9.4-1-2.8-2.5-1.6 1-2.8-1-2.8 2.5-1.6 1-2.8 2.9.4Z" strokeDasharray="2.6 2.4" />
    <path d="M12 8.1v4.6" />
    <path d="M12 15.9h.01" />
  </>),
  // ---- teams ----------------------------------------------------------------------------
  megaphone: (<>
    <path d="m20.4 4.6-12 4.3H4.1v5.4h4.3l12 4.4Z" />
    <path d="M6.9 14.5v4.1a1.9 1.9 0 0 0 3.8 0v-3.9" />
  </>),
  'pin-board': (<>
    <path d="M9.4 3.6h5.2v5.9l2.6 3.3H6.8l2.6-3.3Z" />
    <path d="M12 12.9v7.5" />
  </>),
  download: (<>
    <path d="M3.9 15.4v3.9h16.2v-3.9" />
    <path d="M12 3.9v11" />
    <path d="m7.4 10.4 4.6 4.5 4.6-4.5" />
  </>),
  // a nib's flourish: the small delighted moment
  sparkle: (<>
    <path d="m12 3.4 1.9 5.3 5.3 1.9-5.3 1.9L12 17.8l-1.9-5.3-5.3-1.9 5.3-1.9Z" />
    <path d="M18.4 15.4l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z" />
  </>),
};

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  /** Optical size in px. The stroke is scaled so weight holds at every size. */
  size?: number;
  /**
   * Accessible name. Omit it (the default) when neighbouring text already says what this
   * means — the icon is then hidden from assistive tech rather than read twice.
   */
  label?: string;
}

export function Icon({ name, size = 20, label, className, ...rest }: IconProps) {
  const path = PATHS[name];
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      // The box is 24 but the drawing sits inside ~21, so vertical rhythm matches text.
      role={label ? 'img' : undefined}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      focusable="false"
      {...rest}
    >
      {path}
    </svg>
  );
}
