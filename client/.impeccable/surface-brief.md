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
Fraunces 30px beside it on a wide screen and directly under it on a narrow one — amended
from "directly under" once built: under the avatar on desktop pushed Top 3 below the fold
for no gain, and the card is a record card, which reads across. The profile card and the
home identity block differ on purpose: home is a centred portrait, the card is a record.
Level and CGPA sit on one baseline as tabular figures with the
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

---

# Surfaces: Landing (`/`, signed out) and Home (`/`, signed in)

Scope: two new surfaces inside the established world. No new colours, faces or radii.
Modes: Landing is **Persuade**; Home is **Operate**.
Audience: students and staff first, then an examiner assessing the project.
Constraints: no backend for teams; `/api/requests/mine` supplies assigned slots.

## Direction contract

**THESIS** — The landing is the inside cover of the book: it shows the mechanism working
instead of claiming the product is good. It refuses the SaaS hero — gradient wash, three
same-size feature cards, logo wall — because this product's whole argument is that a
written reason and a shown calculation beat a first-come scramble, and that argument can
only be made by showing the calculation.

**OWN-WORLD** — Inherited whole: paper `#fbfaf4` under grain, ballpoint `#1e40af` as the
strong hue, rule-blue and margin-red, Fraunces for anything named and Host Grotesk for
anything operated, one-pen icons, pen-and-ink plates where tone is hatching and colour is
a translucent wash.

**STORY** — A student understands that a slot is won by writing a real reason, believes
the allocation is fair because the arithmetic is printed on the page rather than asserted,
and creates an account. Staff see that publishing hours costs them one form. An examiner
reads the rules the system enforces and the contract it is built against.

**FIRST VIEWPORT (Landing)** — Left: the claim in Fraunces at 3.4rem, one sentence of what
this is, then the two actions, Create your account solid and Sign in ghost. Right: a live
score plate — a real request, its written reason, and the three lines of arithmetic that
allocated it, totalled. The mechanism is on screen before any scrolling.

**FIRST VIEWPORT (Home)** — Centred: the avatar at 104px, the name in Fraunces under it,
course and level beneath that, on the ruled band. Then two stacked bands, each full width:
**Assigned slots** above, **Projects and hackathons** below. Each band scrolls horizontally
and advances itself when its items overrun the box, with a pause control in the band
header — stopped by hover, by focus, by that button, and by `prefers-reduced-motion`.

**FORM** — Home: `seed: none (pinned)` by the author's words — "the home page after log in
must have the student name and pic in middel then dashbord divided horizontally up is the
current assinged slots and down is enrolled project/hacathon with small detailes the
dashdord must be moving to show all items if it exeed the box size". Landing:
`seed: none (unavailable)` — concept-seed is not in this install, so the structure is
derived rather than dealt.

**FINISH** — "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
