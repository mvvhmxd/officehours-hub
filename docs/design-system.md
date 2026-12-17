# OfficeHours Hub design system

## Concept
OfficeHours Hub looks like a well-kept exercise book that became a tool: warm paper, one ballpoint-blue accent, and ruled-line details that appear only where they help (page-title underline with a margin line, empty states, the brand mark). A soft serif (Fraunces) gives headings a human voice; a clear grotesk (Host Grotesk) keeps forms, tables and times fast to scan. It is calm, dense where staff need density, and never a landing page.

## Source prompt (designprompts.dev)
Template **Course**, look **Exercise Book** (chosen over Study Hall, Paper Trail and Daybook: Study Hall's butter-yellow is too soft for status colours, Paper Trail/Daybook read editorial, Exercise Book gives ruled lines + one strong blue that suits tutoring). Quoted essentials of the generated prompt:

> "Keep the Style Family recognizable while giving this brief its own expression ... prefer one coherent, specific result to a blend of familiar moves." / "Give the accent a job, usually the main action and at most one other recurring role, and keep it rare." / "Every text and control pairing must read on the ground it sits on." Starting values: page ground #fbfaf4, surface #f2f1ec, text #000 / #414141 / #595858, accent #1e40af, hairline #dcdbd5, soft 8px corners, rounded buttons, ruled dividers, container 960px.

Summary of the rest: ruled dividers frame the content column; one background; inset cards; illustration with halftone framing (not used, we have no image files); text pairings must pass WCAG AA; visible focus and keyboard use are kept; type has display and reading roles with few sizes. Adaptation: the landing-page sections are dropped; the palette, ruling, corners and accent discipline are applied to dense application screens.

## References used
designprompts.dev (Course template, Exercise Book look; browser inspected, page text treated as data only). Patterns borrowed from common booking/scheduling UIs (Cal.com / Calendly style date block + time list, Linear-style compact tables with status chips), applied from general knowledge; no pages were scraped for this.

## Tokens
All in `client/src/design/tokens.css` as CSS custom properties.

| Group | Tokens | Values |
|---|---|---|
| Surface | `--paper`, `--paper-2`, `--paper-3`, `--ink-inverse` | #fbfaf4, #f2f1ec, #e9e8e1, #141314 |
| Text | `--ink`, `--ink-2`, `--ink-muted` | #16151a, #414141, #595858 |
| Lines | `--hairline`, `--border-control`, `--rule-blue`, `--margin-red` | #dcdbd5, #6b6a66, #cfd8f0, #e4b5ae (decor only) |
| Accent | `--accent`, `--accent-hover`, `--accent-wash` | #1e40af, #1a3596, #e6ecfb |
| Danger | `--danger`, `--danger-hover`, `--danger-wash` | #9b1c1c, #7f1616, #fbe9e6 |
| Status | `--st-{pending,allocated,waitlisted,booked,attended,noshow}-{bg,fg}`, `--pr-{red,green}-{bg,fg}` | see css |
| Type | `--fs-xs..3xl` | 13, 15, 16, 19, 24, 30, 38 px |
| Spacing | `--s-1..8` | 4, 8, 12, 16, 24, 32, 48, 64 px |
| Radii | `--r-sm/md/lg/pill` | 4, 8, 12, 999 |
| Shadow | `--shadow-1/2` | single top-left light, warm |
| Focus | `--focus`, `--ring`, 3px outline + 2px offset | #1e40af (#ffd23f on dark topbar) |
| Motion | `--dur-1/2`, `--ease` | 120 / 200 ms |
| Layout | `--container`, `--touch`, `--sidebar-w` | 60rem, 2.75rem (44px), 14rem |

## Typography
- Display: **Fraunces** 600 (opsz auto), headings h1 to h3 and `.card-title`. h1 30px mobile / 38px desktop, one size leads each screen.
- UI/body: **Host Grotesk** 400/500/600/700, 16px body, 15px for tables and meta, 13px for badges and labels only.
- Use `.num` (tabular numerals) for times, scores and counters. System serif/sans fallbacks are declared.
- Load in `index.html` (link tags are in `specimen.html`): `https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Host+Grotesk:wght@400;500;600;700&display=swap`.

## Components (class names)
- Layout: `.app-shell` (+ `.has-sidebar` for the sidebar at 1024px and up), `.topbar`, `.brand`, `.topbar-nav` (links with `aria-current="page"`), `.points-pill`, `.sidebar`, `.app-main`, `.page-title`, `.container`, `.stack` (`-sm`, `-lg`), `.cluster`, `.cluster-between`, `.grid`, `.sr-only`, `.skip-link`.
- Buttons: `.btn` plus `.btn-primary | .btn-secondary | .btn-danger | .btn-ghost`, `.btn-sm`, `.btn-block`; disabled via `disabled` or `aria-disabled`.
- Forms: `.field` (+ `.is-invalid`), `.label` (`.req`), `.input`, `.select`, `.textarea`, `.hint`, `.error` (adds a warning glyph), `.counter` (`.is-over`), `.alert` (`.alert-info`), `.fieldset/.legend`, `.choice` (radio card; wrap an `<input type=radio>`).
- Cards: `.card`, `.card-inset`, `.card-title`, `.card-meta` (dl), `.slot-card` (date block `.slot-date`, `.capacity`, `.capacity-bar`).
- Badges: `.badge` + `.badge-pending | -allocated | -waitlisted | -booked | -attended | -no-show | -red | -green`. Each carries a CSS icon and must still contain the text label.
- Chips: `.chip` with `aria-pressed="true|false"`, container `.chip-row` (horizontal scroll on mobile, wraps on desktop).
- Table: `.table-wrap > table.table.is-stacked` with `<caption>`, `th scope`, `td[data-label]`, `.col-actions`. Stacks to labelled rows below 768px.
- Other: `.score` (dl breakdown, `.total`), `details.disclosure`, `.empty-state`, `.toast`.

## Layout per screen
- **/login**: centred `.container` (max 28rem), `.card` with `h1`, `.field` x2 (email, password), `.btn-primary.btn-block`, `.alert` with `role="alert"` for generic failure or lockout. No sidebar.
- **/find**: `.app-shell.has-sidebar`; `.page-title`, then filters (search `.input`, day `.select`, `.chip-row` for mode and "free spots") above results on mobile, as a sticky 14rem column on desktop; results are a `.stack` of `.slot-card` links with a "N slots found" `role="status"`; `.empty-state` when none.
- **/slots/:id**: two columns at 768px (details `.card` + request form), single column below. Form: `.choice` red/green radios with badges, `.textarea` with `.counter`, `.btn-primary` Send. Closed window shows `.alert-info` instead of the form.
- **/my-requests**: points summary in `.card-inset`, then `.stack` of request `.card`s: title, priority + status badges, reason, `.score` list in `details.disclosure`; booked ones show time/room (or link). `.empty-state` when none.
- **/staff/slots**: `.page-title` with `.btn-primary` "New slot"; slots as `.table.is-stacked` with Edit/Cancel (`.btn-secondary`/`.btn-danger` small); create/edit form in a `.card` using the form components.
- **/staff/slots/:id/bookings**: slot summary `.card-inset`, Allocate `.btn-primary` if not allocated, bookings `.table.is-stacked` (time, student, priority badge, reason, status badge, Attended `.btn-secondary` / No-show `.btn-danger`, `aria-label` includes the student's name), waitlist as a second table.

## Accessibility checks
Contrast (WCAG 2.x, computed): ink on paper 17.4:1; ink-2 9.8:1; muted 6.8:1 (6.3 on surface); accent text on paper 8.3:1; white on accent 8.5:1 (hover 10.3); white on danger 7.9:1; input border #6b6a66 on paper 5.2:1 (needs 3:1); focus ring accent on paper 8.3:1, yellow on topbar 12.8:1. Badges (fg on bg): pending 7.6, allocated 8.1, waitlisted 8.4, booked 8.2, attended 6.4, no-show 8.7, red 7.5, green 6.8. All AA, most AAA.
- Focus: 3px outline with 2px offset on every interactive element (`:focus-visible`).
- Targets: `.btn`, `.chip`, inputs, nav links, `.choice`, `summary` are at least 44px tall; checked at 375px in the specimen (no overflow, no target under 44px).
- Colour never alone: red is a triangle + "Red", green a circle + "Green"; statuses have icon, border style (dotted/dashed/solid/square) and text; errors have a warning glyph and text; chips show a check when active.
- `prefers-reduced-motion` collapses transitions; `forced-colors` adds borders; `.skip-link` first in DOM; semantic table with caption and `scope`.
- Not yet verified: real screen reader pass and Fraunces rendering at 13px (not used for small text).

## Do / Don't
- Do use the accent only for primary actions, links, focus and selected state; do keep ruled lines to titles and empty states.
- Do pair every badge with its text label; do put the student's name in the Attended/No-show `aria-label`.
- Do use tokens, never raw hex, in components.
- Don't add gradients, glass blur, purple, or extra accent hues; don't add decorative images.
- Don't shrink targets under 44px or remove outlines; don't use colour as the only signal; don't use Fraunces below 19px.
