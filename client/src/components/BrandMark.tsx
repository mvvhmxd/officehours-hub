/**
 * The mark: an exercise-book page, its margin rule, and a name signed across it.
 *
 * It replaces a CSS box filled with a repeating-linear-gradient — a striped square
 * that said "generic app" and drew nothing anyone wrote. This is the product in one
 * shape: the book is the authority, and you are in it because you signed.
 *
 * Drawn with the same pen as Icon.tsx — 24 box, round caps, no fill, off-grid
 * geometry — but it is a logo, not an icon, so it carries two tones rather than
 * inheriting one currentColor: the page recedes and the signature is the ballpoint.
 *
 * `pathLength={120}` on the signature normalises it to the ink-sign keyframes, so
 * the authored countersignature moment animates this mark without a second timing.
 */
export function BrandMark({ size = 24, dark = false, signing = false }: {
  size?: number;
  /** On the dark top bar the page is paper-tinted and the signature is paper-white. */
  dark?: boolean;
  /** Draw the signature once on mount. Login only — the moment is arrival. */
  signing?: boolean;
}) {
  const page = dark ? 'rgba(252,252,253,.62)' : 'var(--ink-muted)';
  const rule = dark ? 'rgba(252,252,253,.34)' : 'var(--rule-blue)';
  const margin = dark ? 'rgba(252,252,253,.34)' : 'var(--margin-red)';
  const pen = dark ? 'var(--on-inverse)' : 'var(--accent)';
  /* At 24px the ruled lines and the signature collapse into one grey smudge. Below the
     threshold the page keeps only its margin and the name: the two marks that say what
     this is. Detail is earned by size, not spent at every size. */
  const detailed = size >= 32;

  return (
    <svg
      className={`brand-svg${signing ? ' is-signing' : ''}`}
      width={size} height={size} viewBox="0 0 24 24"
      fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    >
      {/* the page: corners uneven, because a book is not a rounded rectangle */}
      <path
        d="M5.3 3.7 L18.2 3.2 Q19.5 3.3 19.5 4.6 L19.7 19.3 Q19.6 20.6 18.3 20.7 L5.5 20.9 Q4.3 20.8 4.3 19.5 L4.2 4.8 Q4.2 3.8 5.3 3.7 Z"
        stroke={page} strokeWidth="1.5"
      />
      {/* the margin rule — the one line on the page nobody writes on */}
      <path d="M8.2 3.5 L8.5 20.8" stroke={margin} strokeWidth="1.25" />
      {/* two ruled lines, waiting */}
      {detailed && <path d="M10.9 8.3 L16.8 8.1" stroke={rule} strokeWidth="1.5" />}
      {detailed && <path d="M10.8 11.6 L17.1 11.4" stroke={rule} strokeWidth="1.5" />}
      {/* the name, written across them */}
      <path
        className="brand-sign" pathLength={120}
        d={detailed
          ? 'M6.6 17.6 C8.9 13.9 10.4 18.9 12.3 16.2 C13.6 14.3 14.7 17.8 16.2 15.6 C17 14.4 17.8 14.9 18.4 15.9'
          : 'M10.6 14.6 C12.3 11.2 13.6 16.4 15.4 13.4 C16.3 11.9 17.2 12.8 17.9 13.9'}
        stroke={pen} strokeWidth={detailed ? 1.65 : 2.1}
      />
    </svg>
  );
}
