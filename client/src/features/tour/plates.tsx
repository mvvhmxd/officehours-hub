/**
 * Five plates, drawn the way the rest of the product is drawn: line carries the form,
 * hatching carries the tone, and colour sits inside the lines as a translucent wash.
 * One subject per plate, no icon tiles, no gradients.
 *
 * Each is a 220x150 stage so the tour can crop them identically.
 */

const Hatch = ({ id, angle = 45, step = 4 }: { id: string; angle?: number; step?: number }) => (
  <pattern id={id} width={step} height={step} patternUnits="userSpaceOnUse" patternTransform={`rotate(${angle})`}>
    <line x1="0" y1="0" x2="0" y2={step} stroke="#16151a" strokeWidth="0.6" opacity=".55" />
  </pattern>
);

const Rule = ({ id }: { id: string }) => (
  <pattern id={id} width="30" height="9" patternUnits="userSpaceOnUse">
    <line x1="0" y1="8.4" x2="30" y2="8.4" stroke="#cfd8f0" strokeWidth="1" />
  </pattern>
);

const stage = {
  fill: 'none',
  stroke: '#16151a',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

/** A week's timetable with one hour ringed in red biro. */
export const PlateTimetable = () => (
  <svg viewBox="0 0 220 150" className="plate" aria-hidden="true" focusable="false">
    <defs><Hatch id="p1h" angle={38} /><Rule id="p1r" /></defs>
    <g {...stage}>
      <path d="M22 14.5h176.5c1.5 0 2.4 1 2.3 2.4v117c.1 1.5-.8 2.5-2.3 2.4H22c-1.5.1-2.5-.9-2.4-2.4V17c-.1-1.4.9-2.4 2.4-2.4Z" fill="#fff" />
      <rect x="19.8" y="14.6" width="181" height="121.5" fill="url(#p1r)" stroke="none" />
      <path d="M20.2 36.4h180.3" />
      <path d="M55.6 36.6v99.4M91 36.6v99.4M126.4 36.6v99.4M161.8 36.6v99.4" opacity=".5" strokeWidth="1.1" />
      <path d="M28 26.8h14M63 26.8h14M99 26.8h13M134 26.8h14M170 26.8h13" strokeWidth="2.4" opacity=".8" />
      {/* booked hours, inked in */}
      <rect x="25" y="47" width="25" height="15" rx="2" fill="url(#p1h)" stroke="#16151a" strokeWidth="1.4" />
      <rect x="96" y="66" width="25" height="15" rx="2" fill="url(#p1h)" stroke="#16151a" strokeWidth="1.4" />
      <rect x="166" y="47" width="25" height="15" rx="2" fill="url(#p1h)" stroke="#16151a" strokeWidth="1.4" />
      <rect x="60" y="85" width="25" height="15" rx="2" fill="url(#p1h)" stroke="#16151a" strokeWidth="1.4" />
      {/* the one you want */}
      <rect x="131" y="85" width="25" height="15" rx="2" fill="#e6ecfb" stroke="#1e40af" strokeWidth="1.6" />
      <path d="M124 92.5c0-7.6 8.6-13 19.5-13 10.6 0 19.3 5.6 19.3 13.2 0 7.4-8.4 12.8-19.1 12.9-11 .1-19.8-5.3-19.7-13.1Z" stroke="#9b1c1c" strokeWidth="2.1" fill="none" />
      <path d="M127 96.6c1.2 6.1 8.9 10.4 18.2 10.2" stroke="#9b1c1c" strokeWidth="1.5" opacity=".7" />
    </g>
  </svg>
);

/** A request form: the red flag raised, and the reason written out in longhand. */
export const PlateReason = () => (
  <svg viewBox="0 0 220 150" className="plate" aria-hidden="true" focusable="false">
    <defs><Hatch id="p2h" angle={-40} /></defs>
    <g {...stage}>
      <path d="M38 12h148c1.6 0 2.6 1 2.5 2.6v120.8c.1 1.6-.9 2.6-2.5 2.6H38c-1.6 0-2.6-1-2.5-2.6V14.6C35.4 13 36.4 12 38 12Z" fill="#fff" />
      {/* the flag, raised */}
      <path d="M50 28v34" strokeWidth="2.2" />
      <path d="M50.4 29.2h25.4l-5 7.9 5 8.1H50.4Z" fill="#fbe0dc" stroke="#9b1c1c" strokeWidth="1.9" />
      <path d="M86 34.5h58" strokeWidth="2.2" />
      <path d="M86 42.5h34" opacity=".55" strokeWidth="1.5" />
      {/* the box the rule insists on */}
      <path d="M50 72.5h120v50H50Z" strokeDasharray="4.5 3.5" strokeWidth="1.6" />
      {/* longhand, drawn as a hand's rhythm rather than lorem lines */}
      <g strokeWidth="1.5" opacity=".85">
        <path d="M57 85c3-4.5 5 3 8-.5s4.5 3.5 8 0 4-3 7 .5 5.5 1 8.5-2 5 2.5 8.5 1.5 5-3.5 8-1 4.5 2 7.5-.5" />
        <path d="M57 99c4-4 6 2.5 9.5-1s5 3 8.5-.5 4.5-2.5 7.5 1 5 .5 8-2.5 4.5 2.5 8 1.5" />
        <path d="M57 113c3.5-3.5 5.5 2 9-1.5s4.5 2.5 8-.5 4 1.5 7-1" />
      </g>
      <rect x="150" y="104" width="16" height="16" rx="2" fill="url(#p2h)" stroke="#16151a" strokeWidth="1.4" />
      <path d="M152.5 112.5 157 117l8-9.6" stroke="#1e40af" strokeWidth="2.2" fill="none" />
    </g>
  </svg>
);

/** The allocator, shown as a column of arithmetic with the total ruled off. */
export const PlateScore = () => (
  <svg viewBox="0 0 220 150" className="plate" aria-hidden="true" focusable="false">
    <g {...stage}>
      <path d="M52 8h116c1.6 0 2.5 1 2.5 2.5v125a2.4 2.4 0 0 1-3.4 2.2l-5.6-2.6-5.7 2.6a2.4 2.4 0 0 1-2 0l-5.6-2.6-5.7 2.6a2.4 2.4 0 0 1-2 0l-5.6-2.6-5.7 2.6a2.4 2.4 0 0 1-2 0l-5.6-2.6-5.7 2.6a2.4 2.4 0 0 1-2 0l-5.6-2.6-5.7 2.6a2.4 2.4 0 0 1-2 0l-5.6-2.6-5.7 2.6a2.4 2.4 0 0 1-2 0l-5.6-2.6-5.7 2.6a2.4 2.4 0 0 1-3.4-2.2v-125C49.4 9 50.4 8 52 8Z" fill="#fff" />
      <path d="M62 24h58" strokeWidth="2.4" />
      <g strokeWidth="1.4" opacity=".75">
        <path d="M62 44h46M62 60h52M62 76h40M62 92h49" />
      </g>
      <g strokeWidth="1.5" fontFamily="var(--font-display)">
        <path d="M143 38.5v11M137.5 44h11" stroke="#1e40af" strokeWidth="2" />
        <path d="M137.5 60h11" stroke="#1e40af" strokeWidth="2" />
        <path d="M143 70.5v11M137.5 76h11" stroke="#1e40af" strokeWidth="2" />
        <path d="M137.5 92h11" stroke="#1e40af" strokeWidth="2" />
      </g>
      <path d="M60 106.5h100" strokeWidth="2.6" />
      <path d="M62 120h34" strokeWidth="2.8" />
      <path d="M128 112.5h30v15h-30Z" fill="#e6ecfb" stroke="#1e40af" strokeWidth="1.8" />
    </g>
  </svg>
);

/** Points: a ledger of ticks and crosses, with the balance ringed. */
export const PlatePoints = () => (
  <svg viewBox="0 0 220 150" className="plate" aria-hidden="true" focusable="false">
    <defs><Rule id="p4r" /></defs>
    <g {...stage}>
      <path d="M26 16h168c1.6 0 2.6 1 2.5 2.6v113c.1 1.6-.9 2.6-2.5 2.6H26c-1.6 0-2.6-1-2.5-2.6v-113C23.4 17 24.4 16 26 16Z" fill="#fff" />
      <rect x="23.6" y="16.1" width="173" height="118" fill="url(#p4r)" stroke="none" />
      <path d="M52 16.2v117.9" stroke="#e4b5ae" strokeWidth="1.7" />
      {/* ticks earned */}
      <g stroke="#1f6b3a" strokeWidth="2.3" fill="none">
        <path d="M62 36 66.5 40.6 75 30.5" />
        <path d="M62 58 66.5 62.6 75 52.5" />
        <path d="M62 102 66.5 106.6 75 96.5" />
      </g>
      {/* one missed */}
      <g stroke="#9b1c1c" strokeWidth="2.3">
        <path d="M62.5 74.5 74.5 86.5M74.5 74.5 62.5 86.5" />
      </g>
      <g strokeWidth="1.3" opacity=".6">
        <path d="M88 36h58M88 58h48M88 80h62M88 102h40" />
      </g>
      {/* the star, and the balance ringed in biro */}
      <path d="M163 44.5l3.9 8.2 8.8 1.2-6.4 6.3 1.6 9-8-4.4-8 4.4 1.6-9-6.4-6.3 8.8-1.2Z" fill="#f6e7b4" stroke="#5c4200" strokeWidth="1.7" />
      <path d="M142 100c0-6.6 7.6-11.3 17.2-11.3 9.4 0 17 4.9 17 11.5 0 6.4-7.4 11.1-16.8 11.2-9.7.1-17.5-4.6-17.4-11.4Z" stroke="#1e40af" strokeWidth="2" fill="none" />
    </g>
  </svg>
);

/** A notice pinned to a board, three people reading it. */
export const PlateTeam = () => (
  <svg viewBox="0 0 220 150" className="plate" aria-hidden="true" focusable="false">
    <defs><Hatch id="p5h" angle={52} step={5} /></defs>
    <g {...stage}>
      <path d="M16 10h188v94H16Z" fill="url(#p5h)" />
      <path d="M16 10h188v94H16Z" />
      {/* the notice, pinned slightly askew */}
      <path d="M72.5 22.5 150 19l3.4 62.5-77.4 3.6Z" fill="#fbfaf4" />
      <path d="M111 19.8a4.6 4.6 0 1 1-.2 9.2 4.6 4.6 0 0 1 .2-9.2Z" fill="#9b1c1c" stroke="#5e1010" strokeWidth="1.4" />
      <g strokeWidth="1.5" opacity=".75">
        <path d="M82 40.5l60-1.8M82 51l60-1.8M82 61.5l40-1.2" />
      </g>
      {/* three readers, shoulders only */}
      <g>
        <path d="M34 148v-14.5a12 12 0 0 1 12-12h4.5a12 12 0 0 1 12 12V148" fill="#fff" />
        <path d="M48.3 103.5a9.6 9.6 0 1 1-.2 19.2 9.6 9.6 0 0 1 .2-19.2Z" fill="#fff" />
        <path d="M96 148v-14.5a12 12 0 0 1 12-12h4.5a12 12 0 0 1 12 12V148" fill="#fff" />
        <path d="M110.3 103.5a9.6 9.6 0 1 1-.2 19.2 9.6 9.6 0 0 1 .2-19.2Z" fill="#fff" />
        <path d="M158 148v-14.5a12 12 0 0 1 12-12h4.5a12 12 0 0 1 12 12V148" fill="#fff" />
        <path d="M172.3 103.5a9.6 9.6 0 1 1-.2 19.2 9.6 9.6 0 0 1 .2-19.2Z" fill="#fff" />
      </g>
    </g>
  </svg>
);
