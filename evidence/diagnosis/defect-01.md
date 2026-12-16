# Defect 01 — stacked table caption renders one word per line at 375 px

## Symptom
At a 375 px viewport, `/staff/slots` (logged in as `ta.hana`) shows the card heading "Office-hour slots you can see" broken into one word per line ("Office- / hour / slots / you / can / see"), pushing all content down by ~300 px.
Image: `diagnosis/defect-01-before-375.jpg`.

## Reproduction (performed for real, this session)
1. Copy `client/src/styles/app.css` to the scratchpad (`app.css.orig`).
2. Comment out the single rule at `client/src/styles/app.css:102` (`@media (max-width: 47.99rem) { .table.is-stacked caption { display: block; width: 100%; } }`).
3. Vite dev server (:5273) + API (:3201), sign in as `ta.hana`, resize the browser pane to 375x812, open `/staff/slots`, take a screenshot -> `defect-01-before-375.jpg`.
4. Restore the file from the copy; `diff` against the copy printed no difference (`defect-01-restore-diff.txt`: IDENTICAL; `cmp` also equal).
5. Reload the page, screenshot -> `defect-01-after-375.jpg` (caption on one line, normal card layout).

## Cause
Below 48 rem `.table.is-stacked` turns the table into `display: block` (each row becomes a card). The `<caption>` element however keeps its UA `display: table-caption`; outside a table box it becomes an anonymous, shrink-wrapped table box whose width is its min-content, so every word wraps.

## Fix
`client/src/styles/app.css:100-102` (comment + rule): `.table.is-stacked caption { display: block; width: 100%; }` inside the `max-width: 47.99rem` media query.

## Before / after
| Before (rule disabled) | After (rule restored) |
|---|---|
| `defect-01-before-375.jpg` | `defect-01-after-375.jpg` |

## Regression guard
`e2e/responsive.spec.ts` visits every route at the mobile viewport, asserts there is no horizontal scroll and writes a full-page screenshot per page (`${def.name}-${project}.png`, line 13-20), so a squashed layout is visible in the screenshots and an overflow fails the test. Note: the one-word-per-line caption itself does not cause horizontal overflow, so the guard for this exact symptom is the screenshot review; a dedicated assertion on caption width would be a sensible addition.
