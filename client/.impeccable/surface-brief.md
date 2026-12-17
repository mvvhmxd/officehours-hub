# Surface brief — OfficeHours Hub client

Scope: the whole client on branch `frontend`. Existing surfaces (Login, Find, Slot detail,
My requests, Staff slots, Slot bookings, Matchmaker) are refined in place. New surfaces
(Sign up, Profile, Portfolio, Teams, Tour) are created inside the incumbent world.

Mode: **Operate** throughout. People arrive to finish a task — get a seat at office hours,
mark attendance, form a team. Scanability and state legibility lead; ambition shows as
precision.

Audience: students, TAs and professors in one faculty, on campus, on a phone between
classes and on a laptop in a lab. Light rooms, daylight and fluorescent. The incumbent
light ground is correct for the scene and is kept.

Job: see the rules a decision depends on without hunting, and never be surprised by an
outcome the system already knew.

Proof: the allocator's score breakdown, the points ledger, and verification state on every
portfolio claim. Nothing is asserted that the server has not decided.

Constraints:
- The frozen API contract is law. New surfaces read and write a local store that mirrors a
  proposed contract extension; none of it is presented as server truth.
- Reason 50 words, motivation 15 words, red priority demands a reason.
- WCAG 2.2 AA, `prefers-reduced-motion`, `forced-colors`, 44px targets — all already held
  by the incumbent and not to be regressed.

## Direction contract

**THESIS:** The exercise book is the authority, not the decoration — every record a student
or TA depends on is drawn as something written down and countersigned, so verified fact and
personal claim never wear the same face. It refuses the dashboard default, where every
number arrives with equal confidence inside an identical rounded tile.

**OWN-WORLD:** Warm paper `#fbfaf4` under a 7px grain, ballpoint `#1e40af` as the only
strong hue, faint rule-blue `#cfd8f0` and a red margin `#e4b5ae`. Fraunces for anything
named, Host Grotesk for anything operated. Components are stationery: tear-off tickets for
slots, a countersigned index card for a profile, pinned-up notices for team calls, a dotted
cut-line for anything not yet verified. One pen draws every icon — 1.75px stroke, round
caps and joins, 24px box, no fill.

**STORY:** The visitor understands at a glance which of their records are countersigned and
which are still their own word; believes the allocator is arithmetic rather than favour,
because its working is shown; and acts by stating a real reason, trusting a device, and
turning up.

**FIRST VIEWPORT:** Profile — a 7.5rem customised paper band bleeding to the card edges
with the avatar sitting half on it and half below, 96px, in a hand-inked ring; name in
Fraunces 30px directly under, level and CGPA on one baseline as tabular figures with the
CGPA struck through a ruled underline; then "Top 3 achievements" as three numbered index
rows, each carrying a verification mark at its right edge. Primary action — "Edit profile"
— sits top-right of the band, ghost on paper, never over the avatar.

**FORM:** Pinned whole by the author's six notebook photographs and their words — "lets work
on same theme but with enhansment", "icons be authintic", "use it to just enhanch on same
structure", "add for each a profile". seed: none (pinned)

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions

- Profile background band: a small set of authored paper patterns, since no upload
  endpoint exists for backgrounds.
- Spreadsheet export after the team deadline is server work; the client offers CSV of what
  it holds locally and says so.
