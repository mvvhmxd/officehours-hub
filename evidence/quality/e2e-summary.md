# End-to-end summary

- Command: `npm run e2e` (Playwright, workers 1, retries 0), run on 2026-12-16 23:49 on commit 4e6df83 (dependencies upgraded: react-router 7, zod 4, vite 8)
- Result: **165 passed, 0 failed, 3 skipped** in 15.1 min (full log: `e2e-run.txt`, JSON: `playwright-results.json`, HTML: `playwright-report/`)
- Skipped: the defect-01 caption check runs on mobile projects only, so it is skipped on the 3 desktop projects.
- Earlier runs: 165 passed on the pre-upgrade code (v1.0.0); 147 passed before the matchmaker was added.

| Project | Viewport | Passed |
|---|---|---|
| chromium-desktop | 1280 × 800 | 27 |
| chromium-mobile | 375 × 812 | 28 |
| firefox-desktop | 1280 × 800 | 27 |
| firefox-mobile | 375 × 812 | 28 |
| webkit-desktop | 1280 × 800 | 27 |
| webkit-mobile | 375 × 812 | 28 |

Specs: j1, j2, j3, matchmaker (journeys), a11y (axe WCAG 2.2 A/AA on 7 pages), keyboard (login, J1, J2 by keyboard only, visible focus, skip link), responsive (no horizontal scroll + full-page screenshots in `evidence/ui/`, defect-01 caption regression).

## axe

42 scans (7 pages × 6 projects): **0 violations** of any impact (critical 0, serious 0, moderate 0, minor 0). Per-page JSON in `axe/`.
