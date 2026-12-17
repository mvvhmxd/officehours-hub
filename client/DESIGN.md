# OfficeHours Hub — design system

Written from the shipped code, not from intentions. Every value below is in
`src/design/tokens.css` unless stated otherwise.

## The world

**Exercise book.** Warm paper under a faint grain, one ballpoint blue, and stationery for
components: slots are tear-off tickets, a profile is a countersigned index card, a team
call is a notice pinned to a board, an unverified claim is cut along a dotted line.

The idea the system exists to carry: **a claim and a countersigned fact must never wear the
same face.** Verified, claimed and rejected each get a different fill, a different border
style and a different drawn mark — three channels, so the distinction survives greyscale,
forced colours and colour blindness.

## Colour

Light only. The scene is a lecture building: daylight and fluorescent, phones at arm's
length, laptops on desks. There is no dark variant and none is implied.

| Role | Token | Value |
|---|---|---|
| Page | `--paper` | `#fbfaf4` + a 7px radial grain |
| Raised surface | `#fff` | cards, inputs, rows |
| Inset surface | `--paper-2` / `--paper-3` | `#f2f1ec` / `#e9e8e1` |
| Body text | `--ink` / `--ink-2` / `--ink-muted` | `#16151a` / `#414141` / `#595858` |
| Accent (the only strong hue) | `--accent` | `#1e40af` |
| Rule line | `--rule-blue` | `#cfd8f0` |
| Margin rule | `--margin-red` | `#e4b5ae` — decoration only, never meaning |
| Danger | `--danger` | `#9b1c1c` |

Strategy: **restrained.** Neutrals tinted from paper plus one accent. Status colours are
paired `bg`/`fg` tokens (`--st-*`, `--pr-*`), each pair contrast-checked, and never used
alone to carry meaning.

## Type

- Display: **Fraunces** (`--font-display`) — names, numbers that matter, headings.
- UI: **Host Grotesk** (`--font-ui`) — anything operated.
- Scale: 13 / 15 / 16 / 19 / 24 / 30 / 38px. Line height 1.15 tight, 1.55 body.
- `.num` sets tabular figures; every figure that is compared down a column uses it.
- Prose measure is capped at 68ch (`.prose`).

## The mark

An exercise-book page, its margin rule, and a name signed across it — the product in one
shape: the book is the authority, and you are in it because you signed. Drawn with the
same pen as the icons, but it carries four tones rather than one `currentColor`, so the
page recedes and the signature is the ballpoint.

Detail is earned by size, not spent at every size: below 32px the ruled lines are dropped
and the signature thickens, because at 24px all four marks collapse into one grey smudge.
`src/components/BrandMark.tsx`.

## The institution's mark

A department stamp, pressed onto the page: a double-ruled frame with uneven corners,
set slightly off square because a stamp is applied by hand. It replaces a CSS box with a
2px border, and keeps the same footprint, so nothing around it moves.

It carries information rather than decorating — the initials are the faculty's or
department's own, so no two marks are alike. A mark that repeated identically beside
every row would be ornament, which this world refuses. It appears wherever faculty and
department are actually known: both profile cards, the editor's live preview, and the
home identity block, where it replaces a clause in a dot-separated line rather than
adding to it. `src/components/Monogram.tsx`.

## Icons

`src/components/Icon.tsx`. One pen draws all 48: a 24px box, **1.75 stroke**, round caps
and joins, no fill, `currentColor`. Geometry is drawn rather than generated — lines land
slightly off the grid and arcs sit slightly off-circular. Stroke weight is corrected per
size (`.icon[width="16"]` → 1.9, 40/48 → 1.4) so optical weight holds.

Icons are hidden from assistive tech by default and take a `label` only when no
neighbouring text says the same thing. **No Unicode glyph or emoji is ever used as an
icon.** Where a pseudo-element must draw one (`.error`, the active `.chip`, the `.select`
chevron) it masks the same authored SVG through `--icon-warning`, `--icon-check`,
`--icon-chevron`.

## Avatars

`src/components/Avatar.tsx`. A photo, or initials in the display face on ruled paper, inked
in one of five pens chosen deterministically from the name — the same person is the same
colour on every screen, in every session. The ring is four uneven arcs, not a `<circle>`;
it is the one shape in the product a machine did not draw. Staff carry a mortarboard nib.

## Spacing and shape

4px base: `--s-1` 4 … `--s-8` 64. Container 960px, gutter 16/24px. Radii 4 / 8 / 12 / pill.
More space above a heading than below it. One light source, top-left: `--shadow-1` and
`--shadow-2` both carry an offset and a soft blur.

## Motion

One authored moment: **the countersignature.** It is spent twice, both times on arrival: the mark signs itself on the sign-in page, and a verified seal is drawn when a claim is countersigned.
`@keyframes ink-sign`, 620ms, `cubic-bezier(.16,1,.3,1)`), not switched on. Everything else
is feedback (140–180ms) or continuity (240–320ms). Nothing animates layout, nothing loops,
nothing runs offscreen.

Dash properties live only inside the keyframes, so an icon whose animation never runs is
drawn complete rather than invisible. Under `prefers-reduced-motion` every entrance is
switched off by name and each end state is verified correct — the seal is complete, rows
are in place, the badge still reads "Verified". Movement goes; meaning stays.

## Accessibility, held

- Focus: 3px accent outline with a 2px paper gap; `--focus-on-dark` on the dark top bar.
- Controls: `--border-control` `#6b6a66`, 5.2:1 on paper (WCAG 1.4.11).
- Targets: `--touch` 44px minimum; standalone controls meet WCAG 2.2 SC 2.5.8 on their own.
- `forced-colors` block restores borders on badges, chips, buttons, inputs and cards.
- Status is colour **plus** a drawn icon **plus** a word, with a distinct border style.
- Verified by axe-core across 15 routes × 2 viewports: **0 violations, 0 horizontal
  overflow.**

## Where the new surfaces sit

Profiles, portfolio, teams, sign-up and the first-run tour are built in the system above
and add no new colours, faces or radii. They read `src/features/local/store.ts`, which is
the single module that knows this data is held in the browser rather than on the server;
`docs/API-ADDITIONS.md` is the handover. Each such screen carries one `LocalNote` saying so.

## Known drift (pre-existing, not introduced here)

- `src/design/specimen.html` has a `.table-wrap` whose children sit flush against the
  border.
- `.sidebar` styles in `tokens.css` are dead: no component renders a sidebar. The
  `a[aria-current]` rule there uses a one-sided inset bar, which this system otherwise
  avoids. Left in place because removing incumbent code was out of scope.
