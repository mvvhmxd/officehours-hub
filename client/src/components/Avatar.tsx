import { useId } from 'react';

/**
 * A person, drawn the way this product draws everything else.
 *
 * With a picture: the photo sits inside a hand-inked ring, clipped by the same wobbling
 * circle the ring is drawn from, so a square snapshot never reads as a sticker.
 * Without one: initials in the display face on ruled paper, inked in one of five biro
 * colours chosen from the name — so the same person is the same colour on every screen and
 * in every session, and two people in a list are told apart before either name is read.
 */

/** Five pens, all of them things you would actually find in a pencil case. */
const PENS = [
  { ink: '#1e40af', wash: '#e6ecfb' }, // ballpoint blue
  { ink: '#1f3b2e', wash: '#e2eee4' }, // green biro
  { ink: '#8a1c12', wash: '#fbe0dc' }, // red biro
  { ink: '#46327a', wash: '#e8e4f2' }, // purple biro
  { ink: '#2b2a28', wash: '#e9e8e1' }, // pencil graphite
] as const;

function penFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PENS[h % PENS.length]!;
}

export function initialsOf(name: string): string {
  const parts = name.replace(/^(Prof\.?|Dr\.?)\s+/i, '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

/**
 * Not `<circle>`: a circle drawn with a pen closes a little past where it started and
 * bulges where the hand slowed. Four arcs with uneven radii do that; a perfect circle
 * would be the only machine-made shape in the product.
 */
const RING = 'M50 6.5c23.6-.6 44 19.2 43.4 43.8C92.8 73.4 73.8 93.3 50 93.5 26.2 93.8 6.4 73.6 6.6 49.6 6.8 26.2 26.4 6.2 50 6.5Z';

export interface AvatarProps {
  name: string;
  src?: string | null;
  /** Rendered diameter in px. */
  size?: number;
  /** Role mark in the corner: staff get a mortarboard nib, students nothing. */
  staff?: boolean;
  className?: string;
}

export function Avatar({ name, src, size = 40, staff = false, className }: AvatarProps) {
  const pen = penFor(name || 'unknown');
  const id = useId().replace(/[:]/g, '');
  const clipId = `av-clip-${id}`;
  const ruleId = `av-rule-${id}`;
  const initials = initialsOf(name);

  return (
    <span className={className ? `avatar ${className}` : 'avatar'} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" focusable="false">
        <defs>
          <clipPath id={clipId}><path d={RING} /></clipPath>
          <pattern id={ruleId} width="100" height="15" patternUnits="userSpaceOnUse">
            <line x1="0" y1="14.4" x2="100" y2="14.4" stroke="#cfd8f0" strokeWidth="1.4" />
          </pattern>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          {src ? (
            <image href={src} x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice" />
          ) : (
            <>
              <rect x="0" y="0" width="100" height="100" fill={pen.wash} />
              <rect x="0" y="0" width="100" height="100" fill={`url(#${ruleId})`} />
              <text
                x="50" y="50" dy="0.34em" textAnchor="middle" fill={pen.ink}
                fontSize="42" fontWeight="600" letterSpacing="0.5"
                fontFamily="var(--font-display)"
              >
                {initials}
              </text>
            </>
          )}
        </g>

        <path d={RING} fill="none" stroke={src ? '#16151a' : pen.ink} strokeWidth="3.2" strokeLinecap="round" />
        {staff && (
          // a nib of the mortarboard, tucked into the lower-right of the ring
          <g transform="translate(64 67) scale(0.6)" stroke="#16151a" strokeWidth="4.4" fill="#fbfaf4" strokeLinejoin="round" strokeLinecap="round">
            <path d="M-2 12 14 4.5 30 12 14 19.5Z" />
            <path d="M3 15v6.5c0 2.3 4.9 4.1 11 4.1s11-1.8 11-4.1V15" fill="none" />
          </g>
        )}
      </svg>
    </span>
  );
}
