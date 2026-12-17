/**
 * The institution's mark: a department stamp, pressed onto the page.
 *
 * It was a CSS box with a 2px border and the initials inside — a square, not a stamp.
 * Drawn now in the same pen as the icons and the brand mark: a double-ruled frame with
 * uneven corners, pressed slightly off square, because a stamp is applied by hand.
 *
 * It carries information rather than decorating: the initials are the faculty's or
 * department's own, so the mark differs between one and the next. A mark that repeated
 * identically beside every row would be ornament, which this world refuses.
 */
export function initialsOf(text: string) {
  return text
    .split(/[\s&/-]+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

export function Monogram({ text, caption, size = 'md' }: {
  text: string;
  caption: string;
  /** `sm` sits inline next to other text; `md` heads a profile band. */
  size?: 'sm' | 'md';
}) {
  const initials = initialsOf(text) || '—';
  return (
    <span className={`monogram monogram-${size}`} title={`${caption}: ${text}`}>
      <span className="monogram-mark" aria-hidden="true">
        <svg viewBox="0 0 48 48" className="monogram-frame" fill="none" strokeLinejoin="round">
          {/* outer press, corners uneven */}
          <path d="M4.6 5.2 L43.1 4.4 Q44.8 4.5 44.8 6.2 L45.4 42.6 Q45.4 44.3 43.7 44.4 L5.2 45.1 Q3.5 45 3.5 43.3 L3 6.6 Q3 5.3 4.6 5.2 Z"
            stroke="currentColor" strokeWidth="2.4" />
          {/* inner rule: the second pass of a real stamp */}
          <path d="M8.4 9 L39.4 8.5 Q40.6 8.5 40.6 9.7 L41 39.2 Q41 40.4 39.8 40.5 L9 40.9 Q7.8 40.9 7.8 39.7 L7.5 10.1 Q7.5 9.1 8.4 9 Z"
            stroke="currentColor" strokeWidth="1.1" opacity="0.65" />
        </svg>
        <span className="monogram-initials">{initials}</span>
      </span>
      <span className="monogram-text">
        <span className="monogram-caption">{caption}</span>
        <span className="monogram-value">{text}</span>
      </span>
    </span>
  );
}
