# Evidence index

Every course requirement → the file, test or command that proves it. All evidence comes from real runs; how to reproduce each item is given in the last column.

## Journeys (browser → HTTP → validation → database → response → UI)

| Requirement | Evidence | Reproduce |
|---|---|---|
| J1 browse, search, filter; scope enforced | `evidence/journeys/J1/transcript.md` (filters, LANG101 slot exists in SQL but returns 404, 401 when logged out); `J1/ui-results-online-filter-1280.jpg`, `-375.jpg`; `J1/network.json` | `bash scripts/evidence-j1.sh` |
| J2 form → server validation → persistent record | `evidence/journeys/J2/transcript.md`: 201 with stored row; 400 (51 words, missing priority, third red, `score: 999`), 403 (suspended, non-representative, no CSRF), 404 (out of scope), each with SQL count unchanged | `bash scripts/evidence-j2.sh` |
| J2 business rule (score, allocation, waitlist) | same transcript, steps 22-24: non-owner 403, allocate → ali 90 / mona 80 allocated, sara 50 / omar 30 waitlisted 1/2, idempotent re-run | `bash scripts/evidence-j2.sh` |
| J2 in the UI | `J2/ui-client-validation-error-1280.jpg`, `ui-server-field-error-400-1280.jpg`, `ui-confirmation-score-breakdown-1280.jpg`, `ui-my-requests-1280.jpg`, `ui-db-check-after-ui-submit.txt`, `network.json` | demo script, J2 |
| J3 authorised update | `evidence/journeys/J3/transcript.md`: no-show 200, ledger −3, points exactly −3; other TA 403, other-course TA 404, second mark 409, future booking 400 TOO_EARLY, data unchanged each time | `bash scripts/evidence-j3.sh` |
| J3 in the UI | `J3/ui-bookings-before-marking-1280.jpg`, `ui-bookings-after-marking-1280.jpg`, `ui-db-before.txt`, `ui-db-after.txt` (10 → 7 points), `network.json` | demo script, J3 |
| Project matchmaker (extra feature) | `evidence/journeys/matchmaker/transcript.md` (PUT 200 + SQL row, 6 skills 400 unchanged, other course 404, ranked suggestions); `matchmaker-1280.jpg`, `-375.jpg`; `server/tests/matchmaker.test.ts` (22) | `bash scripts/evidence-matchmaker.sh` |
| Data survives a restart | `evidence/journeys/restart/transcript.md`: kill server, curl fails, new PID, API responses and SQL snapshot identical | `bash scripts/restart-proof.sh` |
| Behaviour matches the contract | `evidence/journeys/contract-mismatches.md` (none) | — |

## Front end

| Requirement | Evidence |
|---|---|
| Semantic, labelled, accessible UI | `e2e/a11y.spec.ts` (axe WCAG 2.2 A/AA on seven pages); per-page results `evidence/quality/axe/`; `client/src/pages/*` (landmarks, labels, skip link) |
| Keyboard operation, visible focus | `e2e/keyboard.spec.ts` |
| Responsive layout 375 px and 1280 px | `e2e/responsive.spec.ts`; screenshots `evidence/ui/`; journey screenshots at both widths |
| Design system | `docs/design-system.md`, `client/src/design/tokens.css` |
| Events, explicit state, derived values, modular code | `docs/state-plan.md`; `client/src/features/*/state.ts`, `selectors.ts`, `api.ts`; report §5.3 and Figure 2 |

## Back end and data

| Requirement | Evidence |
|---|---|
| Routes, methods, status codes, one error format | `docs/api.md`; `server/src/routes/*.ts`; `server/src/errors.ts`; SEC-16 tests |
| Validation on the server | `server/src/routes/requests.ts`, `domain/requestRules.ts`; `server/tests/j2.test.ts` (29 tests) |
| CRUD | `server/src/routes/slotsAdmin.ts`; `server/tests/slotsAdmin.test.ts` (23 tests) |
| Schema, migration, seed | `server/prisma/schema.prisma`, `server/prisma/migrations/`, `server/prisma/seed.ts` |

## Quality

| Requirement | Evidence |
|---|---|
| Positive and negative tests | `evidence/quality/server-tests.txt` (167/167, every test name) |
| Business-rule test | `server/tests/allocation.test.ts` "BUSINESS RULE: reference scenario" (90/80/50/30) with two negative controls |
| Concurrency | `allocation.test.ts` "two simultaneous allocate calls"; `j3.test.ts` "ATOMICITY: two concurrent PATCHes" |
| Final-version run, v1.0.2 (Chromium, 2 widths) | `evidence/quality/v1.0.2-server-tests.txt` (167/167), `evidence/quality/v1.0.2-e2e-chromium.txt` (75 passed, 1 skipped, 0 failed) |
| Reflow 320 px, 200% zoom, text spacing, language and titles | `e2e/a11y-extra.spec.ts`; per-page results in `evidence/quality/a11y-extra/*.json` |
| Compatibility (3 engines × 2 widths) | `evidence/quality/e2e-summary.md`, `evidence/quality/playwright-report/`, `playwright-results.json` |
| Regression | GitHub Actions `.github/workflows/ci.yml`; run history on GitHub (failure 49673270976 → fix → success 49674392115 and later) |
| Tested setup | `README.md`; `evidence/quality/setup-check.md` |

## Security

| Requirement | Evidence |
|---|---|
| Threats, controls, verification | `docs/security.md` (SEC-01 … SEC-19) |
| Stored markup in a real browser (SEC-07b) | `e2e/security.spec.ts` (6/6 in `evidence/quality/v1.0.2-e2e-chromium.txt`) |
| Attack tests | `server/tests/security.test.ts` (19), `security.j1j2.test.ts` (9), SEC cases in `j1`/`j2` tests; results in `evidence/quality/server-tests.txt` |
| No secrets in the repository | `.gitignore` (`.env*`, except `.env.example`); SEC-17 test |

## Diagnosis

| Requirement | Evidence |
|---|---|
| Defect diagnosed and fixed, before/after | `evidence/diagnosis/defect-01.md`, `defect-01-before-375.jpg`, `defect-01-after-375.jpg`, `defect-01-restore-diff.txt` |
| Insufficient-evidence diagnosis | `evidence/diagnosis/insufficient-evidence-01.md` with `-ci-failure.log`, `-reproduced.log`, `-fixed.log`; fix commit ddf9721 |
| Open defects and next actions | `docs/known-issues.md` (20 items, incl. #19 dependency audit: `evidence/quality/npm-audit-prod.txt`) |

## Project management and submission

| Requirement | Evidence |
|---|---|
| Decisions | `docs/decisions.md` (D1-D9) |
| Frozen contract | `docs/CONTRACTS.md` |
| Report | `OfficeHours_Hub_Project_Report.pdf` / `.docx`, submitted with this repository (course template) |
| Slides, demo script | `presentation/slides.pptx`, `presentation/demo-script.md` |
| Individual defense | `presentation/defense-prep.md` |
| Tagged version | `v1.0.2` (`git rev-parse v1.0.2`); the report cover and the slides name the same tag |
