/**
 * Landing plates: pen and ink, like the tour. Line carries the form, hatching carries
 * the tone, colour sits inside the lines as a translucent wash. A flat fill under a thin
 * outline reads as clip-art, which is the thing this world is built against.
 */
const Hatch = ({ id, angle }: { id: string; angle: number }) => (
  <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform={`rotate(${angle})`}>
    <line x1="0" y1="0" x2="0" y2="6" stroke="var(--ink-muted)" strokeWidth="0.7" opacity="0.5" />
  </pattern>
);

/** A request, its written reason, and the arithmetic that allocated it. The whole thesis. */
export const PlateScoreSheet = () => (
  <svg viewBox="0 0 320 214" className="plate plate-score" role="img"
    aria-label="A request for an office hour: a written reason, then three scoring lines — red priority 50, unserved last round 30, group representative 10 — totalling 90, and marked allocated.">
    <defs><Hatch id="ls-h" angle={32} /></defs>

    <path d="M14 10 L306 7 Q310 7 310 11 L312 198 Q312 202 308 203 L17 206 Q13 206 13 202 Z"
      fill="#fff" stroke="var(--ink-2)" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M44 8 L46 205" stroke="var(--margin-red)" strokeWidth="1.2" />

    <text x="58" y="32" fontSize="10.5" fill="var(--ink-muted)" fontFamily="var(--font-ui)" letterSpacing="0.08em">REASON</text>
    <path d="M58 46 H232 M58 58 H244 M58 70 H206" stroke="var(--rule-blue)" strokeWidth="1.1" />
    <path d="M60 44 c14-7 22 5 36-2 c12-6 20 4 33-2 c14-6 24 5 38-1 c16-7 26 4 42-3"
      stroke="var(--ink)" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    <path d="M60 56 c16-6 24 5 40-1 c14-5 22 4 36-2 c15-6 25 5 40-1 c10-4 16 2 26-1"
      stroke="var(--ink)" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    <path d="M60 68 c14-6 22 4 36-1 c13-5 21 4 34-1 c10-3 16 2 24-1"
      stroke="var(--ink)" strokeWidth="1.5" fill="none" strokeLinecap="round" />

    <path d="M58 88 H298" stroke="var(--ink-2)" strokeWidth="1.2" />
    {[['Red priority', '50'], ['Unserved last round', '30'], ['Group representative', '10']].map(([what, n], i) => (
      <g key={what}>
        <text x="58" y={108 + i * 22} fontSize="12.5" fill="var(--ink)" fontFamily="var(--font-ui)">{what}</text>
        <text x="298" y={108 + i * 22} fontSize="12.5" textAnchor="end" fill="var(--ink)" fontFamily="var(--font-display)">{n}</text>
      </g>
    ))}
    <path d="M214 162 H298" stroke="var(--ink)" strokeWidth="1.4" />
    <text x="58" y="184" fontSize="13" fill="var(--ink)" fontFamily="var(--font-ui)" fontWeight="600">Total</text>
    <text x="298" y="186" fontSize="22" textAnchor="end" fill="var(--accent)" fontFamily="var(--font-display)" fontWeight="600">90</text>

    {/* Countersigned in the top corner, where a stamp goes — not across the total. */}
    <g transform="translate(270 34) rotate(-8)">
      <path d="M0 0 a13 11 0 1 1 -0.1 0" fill="url(#ls-h)" stroke="var(--st-allocated-fg)" strokeWidth="1.6" />
      <path d="M-6 11 l4.4 4.4 l8.6-9.6" stroke="var(--st-allocated-fg)" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <text x="0" y="30" fontSize="10" textAnchor="middle" fill="var(--st-allocated-fg)" fontFamily="var(--font-ui)" fontWeight="600" letterSpacing="0.06em">ALLOCATED</text>
    </g>
  </svg>
);

/** A week of hours, some full, some open. */
export const PlateWeek = () => (
  <svg viewBox="0 0 260 172" className="plate" role="img"
    aria-label="A week of office hours drawn as a timetable, with two hours full and three still open.">
    <defs><Hatch id="lw-h" angle={-40} /></defs>
    <path d="M10 26 H250 M10 54 H250 M10 82 H250 M10 110 H250 M10 138 H250" stroke="var(--rule-blue)" strokeWidth="1.1" />
    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d, i) => (
      <text key={d} x="12" y={22 + i * 28} fontSize="10.5" fill="var(--ink-muted)" fontFamily="var(--font-ui)">{d}</text>
    ))}
    {([[52, 11, 74, 'open'], [120, 39, 58, 'full'], [64, 67, 96, 'open'], [150, 95, 62, 'full'], [48, 123, 110, 'open']] as const).map(
      ([x, y, w, kind], i) => (
        <rect key={i} x={x} y={y} width={w} height="17" rx="3"
          fill={kind === 'full' ? 'url(#lw-h)' : 'var(--accent-wash)'}
          stroke={kind === 'full' ? 'var(--ink-muted)' : 'var(--accent)'} strokeWidth="1.4" />
      ),
    )}
    <rect x="44" y="154" width="22" height="11" rx="2" fill="var(--accent-wash)" stroke="var(--accent)" strokeWidth="1.3" />
    <text x="12" y="164" fontSize="10.5" fill="var(--ink-muted)" fontFamily="var(--font-ui)">Open</text>
    <rect x="110" y="154" width="22" height="11" rx="2" fill="url(#lw-h)" stroke="var(--ink-muted)" strokeWidth="1.3" />
    <text x="78" y="164" fontSize="10.5" fill="var(--ink-muted)" fontFamily="var(--font-ui)">Full</text>
  </svg>
);

/** Points: earned by turning up, spent by not. */
export const PlateLedger = () => (
  <svg viewBox="0 0 260 172" className="plate" role="img"
    aria-label="A points ledger: ten at the start of term, plus one for each hour attended, minus three for not turning up.">
    <path d="M12 12 H248 Q252 12 252 16 V154 Q252 158 248 158 H16 Q12 158 12 154 Z"
      fill="#fff" stroke="var(--ink-2)" strokeWidth="1.5" />
    <path d="M12 36 H252" stroke="var(--ink-2)" strokeWidth="1.2" />
    <path d="M196 12 V158" stroke="var(--rule-blue)" strokeWidth="1.1" />
    <text x="24" y="29" fontSize="10" fill="var(--ink-muted)" fontFamily="var(--font-ui)" letterSpacing="0.08em">REASON</text>
    <text x="240" y="29" fontSize="10" textAnchor="end" fill="var(--ink-muted)" fontFamily="var(--font-ui)" letterSpacing="0.08em">BALANCE</text>
    {([['Start of term', '+10', '10'], ['Attended', '+1', '11'], ['Attended', '+1', '12'], ['Did not turn up', '\u22123', '9']] as const).map(
      ([what, delta, bal], i) => (
        <g key={what + i}>
          <text x="24" y={58 + i * 25} fontSize="12" fill="var(--ink)" fontFamily="var(--font-ui)">{what}</text>
          <text x="186" y={58 + i * 25} fontSize="12" textAnchor="end"
            fill={delta.startsWith('\u2212') ? 'var(--danger)' : 'var(--ink-muted)'} fontFamily="var(--font-display)">{delta}</text>
          <text x="240" y={58 + i * 25} fontSize="13" textAnchor="end" fill="var(--ink)" fontFamily="var(--font-display)" fontWeight="600">{bal}</text>
          <path d={`M24 ${64 + i * 25} H240`} stroke="var(--rule-blue)" strokeWidth="1" />
        </g>
      ),
    )}
  </svg>
);
