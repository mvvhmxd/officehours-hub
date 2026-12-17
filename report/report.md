# OfficeHours Hub: fair, scope-aware office-hours booking

- Anas Mohamed, Student ID 232877, anas.mohmed7@msa.edu.eg
- Mahmoud Balash, Student ID 233111, mahmoud.mohamed102@msa.edu.eg
- Mohamed Mostafa, Student ID 233309, 233309@msa.edu.eg

CSE5531/CSE362c | Web Design Concepts | Dr. Ahmed Ayoub
Department of Computer Systems Engineering, MSA University
Fall 2026

Repository: https://github.com/mvvhmxd/officehours-hub (private; access on request)
Live demo (optional, decision D8): https://officehours-hub-mvvhmxds-projects.vercel.app (synthetic data only)

Tagged version: v1.0.1, commit bc31153 (https://github.com/mvvhmxd/officehours-hub/tree/v1.0.1). v1.0.0 (f6a4ed3) was the same code before the dependency upgrades. Commits after the v1.0.1 tag change documentation only; no code or tests.

---

# 1 Executive Summary

OfficeHours Hub is a web application for booking office hours with teaching assistants (TAs) and professors. A student sees only the office hours of the course groups they are enrolled in, asks for an appointment with a priority and a one-sentence reason, and learns the outcome. When more students ask than a slot can hold, the server ranks the requests with a rule-based score and puts the rest on a waitlist. After the appointment, the slot owner marks each booking as attended or no-show, and the student's reliability points change in the same database transaction.

The report covers the three required journeys: J1 browse, J2 create with server validation and persistence, and J3 authorised update. The stack is React with TypeScript, Fastify, Prisma and PostgreSQL, as approved in the proposal. We deliberately left out the larger proposal items (dean dashboards, surveys, group sessions, appeals, notifications, PWA) so that the core could be built, tested and explained properly.

Beyond the three journeys we added one small feature, a project matchmaker that suggests teammates by complementary skills (section 4.1).

Results: 167 of 167 server tests pass locally and in GitHub Actions (run 49901531913 on the tagged commit), including 19 security tests that each attempt an attack, the 90/80/50/30 allocation scenario and two concurrency tests. Scripted journey evidence for J1, J2, J3 and a server restart finished with 0 failing assertions, each checked against the stored data with SQL. In the browser, 165 Playwright tests pass (0 failed) across Chromium, Firefox and WebKit at 375 px and 1280 px, and 42 axe scans report 0 accessibility violations. Known limitations are in section 13.

# 2 Introduction

## 2.1 Problem

At MSA, office hours are managed informally. Students do not know which slots are free, and staff cannot see who is coming or why. First-come booking rewards the fastest student, not the one who needs help most, and the same students can be served repeatedly. No-shows are not recorded.

## 2.2 Users

- **Students** browse the slots of their enrolled groups, request appointments, and track requests and reliability points.
- **Student representatives** (one per course group) can make a group request, which scores higher.
- **TAs** publish their own office hours, see requests, and mark attendance.
- **Professors** do the same, and can also see the slots of TAs on their courses.

Deans and faculty leadership appear in the proposal but are outside this project (section 3).

# 3 Scope

## 3.1 Included

- Login with email and password; roles Student, TA, Professor; representative tag.
- Server-side scope rules: records outside the user's scope return 404; visible records the user does not own return 403.
- Slots (in person with room, online with an https meeting link) split into fixed appointment times, with a "what to bring" note.
- Booking requests with red or green priority, a reason of 1-50 words in one sentence, weekly limits, a 6-hour cutoff and suspension checks.
- Rule-based scoring, allocation and waitlist.
- Attendance marking with an append-only reliability-points ledger and automatic suspension.
- Slot management for staff: create, read, edit, cancel, delete when empty (full CRUD).
- Project matchmaker: a per-course skills profile and ranked teammate suggestions (section 4.1, decision D10).
- PostgreSQL persistence, migrations and synthetic seed data.

## 3.2 Excluded

Dean and faculty dashboards, minimum weekly hours rule, surveys, group sessions, appeals, notifications, staff-absence reports, PWA, React Native app, Redis and BullMQ, k6 load tests, Docker Compose. Email and SMS, calendar sync, video integrations, real university sign-in and ratings were already excluded in the proposal. The reasons are recorded in decision D1 (`docs/decisions.md`, decisions D1-D9).

# 4 Requirements and User Journeys

| Journey | User | Action | Server and data behaviour | Evidence |
|---|---|---|---|---|
| J1 Browse | Student | Opens "Find office hours", searches by staff or course, filters by course, day, mode and availability, opens a slot | `GET /api/slots` returns only slots of enrolled groups and never the meeting link; `GET /api/slots/:id` returns 404 outside the scope | `evidence/journeys/J1/` (transcript, JSON, screenshots at 1280 and 375 px, network log) |
| J2 Create | Student | Fills the request form: priority, reason with live word counter, optional group request | `POST /api/requests` validates every rule and stores the request with its score breakdown; allocation creates bookings or waitlist positions | `evidence/journeys/J2/` (201 and every refusal with row counts unchanged; 90/80/50/30 allocation) |
| J3 Update | TA or professor who owns the slot | Opens the slot's bookings after the appointment and marks attended or no-show | `PATCH /api/bookings/:id/status` checks ownership, end time and status; one transaction updates the booking and appends a `PointsEntry` | `evidence/journeys/J3/` (200 with points 10 → 7; 403, 404, 409, 400 with data unchanged) |

## 4.1 Additional feature: project matchmaker

Students often look for project teammates in the same course. On the Matchmaker page a student picks a course they are enrolled in, chooses 1-5 skills from a fixed list (frontend, backend, database, UI design, testing, security, DevOps, documentation), adds an optional note of up to 30 words and says whether they are looking for a team. They then see classmates from the same course who are looking, ranked by a pure function `rankTeammates` (`server/src/domain/matchmaker.ts`): +2 for each skill the classmate has that the student lacks, +1 for each shared skill (at most two counted), ties by name. Each suggestion shows its breakdown, for example "Complements you: Frontend, UI design (+4)".

It follows the same rules as the rest of the system (decision D10): a course the student is not enrolled in returns 404, staff get 403, `PUT` needs the CSRF token, unknown fields and invalid skills return 400, suggestions require the student's own profile (409 `PROFILE_REQUIRED`), and responses never contain email or points. Evidence: 22 tests in `server/tests/matchmaker.test.ts`, `evidence/journeys/matchmaker/transcript.md` (0 failing assertions, SQL before and after) and screenshots at 375 and 1280 px.

![Figure 5. Project matchmaker: profile form and ranked suggestions with their score breakdown.](evidence/journeys/matchmaker/matchmaker-1280.jpg)

Non-functional requirements: semantic, responsive and keyboard-accessible interface; modular client code with explicit state; correct status codes with one error format; data that survives a restart.

# 5 System Design

## 5.1 Architecture

![Figure 1. Architecture: every request passes validation, the central permission module and the domain rules before it reaches the database.](report/diagrams/architecture.png)

In local development, Vite serves the client on port 5173 and proxies `/api` to the Fastify process on port 3001. Sessions are stored in PostgreSQL, so the API keeps no state in memory (decision D3). An optional hosted demo runs the client as static files and the API as one serverless function (decision D8, `vercel.json`, `api/index.ts`).

## 5.2 Module structure

- `client/src/features/{auth,bookings,find,myRequests,request,slots,staffSlots}`: each feature has `state.ts` (reducer and actions), `selectors.ts` (derived values) and `api.ts`; one `api/client.ts` adds the CSRF header and maps the error format.
- `client/src/pages/`: the routes `/login`, `/find`, `/slots/:id`, `/my-requests`, `/staff/slots`, `/staff/slots/:id/bookings`.
- `server/src/`: `app.ts` (`buildApp()`), `index.ts` (listener), `routes/*.ts`, `permissions.ts` (scope and ownership), `domain/allocation.ts` (pure scoring and allocation), `domain/attendance.ts`, `auth/session.ts`, `errors.ts`.
- `server/prisma/`: `schema.prisma`, migration, `seed.ts`. Tests: `server/tests/` (Vitest with `app.inject()`) and `e2e/` (Playwright with axe).

## 5.3 State management plan

Each feature follows the same flow, documented in `docs/state-plan.md`, so the screen always shows what the state holds.

| Step | Example (J2 request form) |
|---|---|
| Event | User types in the reason field; presses Submit; the server responds |
| State (reducer) | `{ priority, reason, onBehalfOfGroup, groupQuestions, status: idle/submitting/success/error, serverError }` |
| Derived values | Word count, over-limit flag, whether Submit is enabled, field error text, computed in `selectors.ts` on each render, not stored |
| Render | Form, live counter (announced to assistive technology), error summary, confirmation panel with the score breakdown |

Filters on the J1 page are state too and are mirrored in the URL query, so the address bar, the HTTP request and the list stay consistent.

![Figure 2. J2 cross-layer sequence: browser event → reducer → API client → route → validation and rules → database → response → state → render.](report/diagrams/j2-sequence.png)

# 6 API and Validation

## 6.1 Endpoints

The full reference with captured examples is `docs/api.md`.

| Method and path | Who | Success | Notes |
|---|---|---|---|
| POST /api/auth/login | any | 200 `{user, csrfToken}` | generic 401; 5 failures lock 15 min (429) |
| POST /api/auth/logout, GET /api/auth/me | signed in | 204, 200 | |
| GET /api/courses | signed in | 200 | courses and groups in the user's scope |
| GET /api/slots | signed in | 200 `{items}` | `q`, `course`, `mode`, `day`, `available`; never `meetingLink` |
| GET /api/slots/:id | visible | 200 | 404 if not visible; link only for owner or booked student |
| POST /api/slots | TA, professor | 201 | must be assigned to the course |
| PATCH /api/slots/:id | owner | 200 | 409 `SLOT_LOCKED` for time edits after allocation |
| POST /api/slots/:id/cancel | owner | 200 | |
| DELETE /api/slots/:id | owner | 204 | 409 `SLOT_NOT_EMPTY` if any request exists |
| POST /api/slots/:id/allocate | owner | 200 | idempotent; row lock |
| POST /api/requests | student | 201 | 409 `ALREADY_REQUESTED` for the same slot |
| GET /api/requests/mine | student | 200 | |
| DELETE /api/requests/:id | owner of request | 204 | 409 `REQUEST_NOT_PENDING` |
| GET /api/slots/:id/bookings | slot owner | 200 | ordered by score |
| PATCH /api/bookings/:id/status | slot owner | 200 | `attended` or `no_show` |
| GET /api/me/points | student | 200 | balance, suspension, history |
| GET, PUT /api/matchmaker/:courseCode/profile | student enrolled in the course | 200 | 404 other course; 400 invalid skills or note |
| GET /api/matchmaker/:courseCode/suggestions | student enrolled in the course | 200 `{items}` | 409 `PROFILE_REQUIRED` |

## 6.2 Error format

Every error uses `{ "error": { "code", "message", "fields"? } }`. Codes: `VALIDATION_ERROR`, `REQUEST_WINDOW_CLOSED`, `WEEKLY_COURSE_LIMIT`, `RED_LIMIT`, `GROUP_WEEKLY_LIMIT`, `TOO_EARLY` (400); `UNAUTHENTICATED` (401); `FORBIDDEN`, `CSRF`, `SUSPENDED`, `NOT_REPRESENTATIVE` (403); `NOT_FOUND` (404); `ALREADY_MARKED`, `SLOT_NOT_EMPTY`, `SLOT_LOCKED`, `ALREADY_REQUESTED`, `REQUEST_NOT_PENDING`, `PROFILE_REQUIRED` (409); `RATE_LIMITED` (429); `INTERNAL` (500, generic message, details only in the server log). Test SEC-16 forces an internal error and checks that no stack trace, SQL or file path is returned.

## 6.3 Validation rules

- **Reason:** trimmed, no line breaks, 1-50 words, `.`, `?` or `!` only as the last character. Failure returns `VALIDATION_ERROR` with `fields.reason`. The client shows a live counter and blocks obvious errors, but the server is the authority: the UI evidence shows a server 400 field error rendered under the field (`evidence/journeys/J2/ui-server-field-error-400-1280.jpg`).
- **Priority:** `red` or `green`.
- **Request window:** open until `startsAt − 6 h` and only while the slot is not allocated.
- **Limits per ISO week of the slot:** one personal request per course; at most two red requests across courses; one group request per course; group requests only by the group representative.
- **Suspension:** a future `suspendedUntil` returns 403 `SUSPENDED`.
- **Attendance:** owner only, booking `BOOKED`, `now ≥ endsAt`.
- **Unknown body fields** (for example `score: 999`) are rejected by Zod `.strict()` schemas (SEC-13).

Every endpoint has at least one positive and one negative API test; the full list with names is `evidence/quality/server-tests.txt`.

# 7 Data Design

## 7.1 Entity-relationship diagram

![Figure 3. Main entities and relationships (simplified; Department, Session details and audit fields omitted).](report/diagrams/er.png)

Key constraints: `Request` unique on (slotId, studentId); `Booking` unique on `requestId` and on (slotId, startsAt); one representative per group; `PointsEntry` is append-only (SEC-14 checks that the source code never updates or deletes it). Slot capacity is `floor((endsAt − startsAt) / appointmentMinutes)`.

## 7.2 Seed data

`server/prisma/seed.ts` creates synthetic data with times relative to the run time, the domain `@demo.msa.test` and one documented demo password. Courses CSE362c, CSE341 and LANG101; staff ta.hana, ta.karim, prof.nadia, ta.lina; students s.ali (representative), s.mona, s.omar, s.sara, s.youssef (suspended) and s.layla (LANG101 only). It includes a LANG101 slot for the scope proof, a past slot with two bookings for J3 and an allocation scenario slot of capacity 2 whose seeded scores are 90, 80, 50 and 30. No real personal data is used.

## 7.3 Persistence and restart

All state, including sessions, is in PostgreSQL. `scripts/restart-proof.sh` creates a J2 request and a J3 mark through the API, captures `GET /api/requests/mine`, `GET /api/me/points` and an SQL snapshot, kills the server process and shows that `curl` fails, starts a new process (different PID), and captures the same data again. All four diffs (three API responses and the SQL snapshot) show no differences, and the old session cookies still work (`evidence/journeys/restart/transcript.md`).

# 8 Security

The threat model with 19 threats, controls and tests is `docs/security.md`. In summary:

| Threat | Control | Verified by |
|---|---|---|
| Seeing or changing other users' records (IDOR, scope bypass) | `permissions.ts`; invisible → 404, visible but not owned → 403; owner taken from the session | SEC-01 to SEC-05 |
| SQL injection | Prisma parameterised queries; Zod validation | SEC-06 (`' OR 1=1 --`, `DROP TABLE`) |
| Stored XSS | React escaping; JSON responses; no raw HTML rendering | SEC-07 |
| CSRF | per-session token in `x-csrf-token`; SameSite=Lax cookie | SEC-08 on every mutating route |
| Brute force and enumeration | lockout after 5 failures (429); identical errors for unknown email and wrong password | SEC-09, SEC-10 |
| Session theft and fixation | random token stored hashed; HttpOnly, 8 h expiry, Secure in production; new token at login | SEC-11, SEC-12 |
| Score and points tampering | server-only scores; unknown fields rejected; append-only ledger | SEC-13, SEC-14 |
| Information leakage | meeting link only for owner and booked student; generic 500; secrets outside Git | SEC-15 to SEC-17 |

All 19 security tests pass (`evidence/quality/server-tests.txt`). Residual risks (lockout usable for denial of service against a known email, shared demo password, no external penetration test) are listed in `docs/security.md` and section 13.

# 9 Quality and Testing

| Layer | Tool | What it covers |
|---|---|---|
| Unit | Vitest | `allocation.ts` scoring, caps, tie-breaks, purity; reason validator |
| API positive and negative | Vitest with `app.inject()` on a separate test database | Each endpoint: success, 400, 401, 403, 404, 409, 429; stored data checked unchanged on failure |
| Business rule | Vitest | 90/80/50/30 scenario with capacity 2; idempotent re-run; two negative controls; tampered score recomputed |
| Concurrency | Vitest | Two simultaneous allocate calls produce one set of bookings; two simultaneous attendance marks give one 200, one 409 and one ledger row |
| Security | Vitest | SEC-01 to SEC-19 |
| End-to-end | Playwright | J1, J2, J3 and the matchmaker in Chromium, Firefox and WebKit, each at 375 × 812 and 1280 × 800 |
| Accessibility | @axe-core/playwright and a keyboard-only spec | WCAG 2.2 A/AA rules on seven pages; keyboard-only login, J1 and J2 with visible focus and skip link |
| Journey evidence | bash, curl, psql | Every response compared with the stored data before and after |
| Regression | GitHub Actions | Type check and the full server suite with PostgreSQL on every push |

Test data uses a separate `TEST_DATABASE_URL`; the database is reset and re-seeded before every test, and test files run one at a time.

# 10 Diagnosis

## 10.1 Defect with before and after: stacked table caption at 375 px

- **Symptom:** at a 375 px viewport, `/staff/slots` showed the table caption "Office-hour slots you can see" one word per line, pushing the content down by about 300 px.
- **Reproduction:** with the fix rule disabled, sign in as ta.hana, open `/staff/slots` at 375 × 812 (Figure 4, left).
- **Root cause:** below 48 rem `.table.is-stacked` becomes `display: block` so each row turns into a card, but the `<caption>` kept its default `display: table-caption`. Outside a table box it is wrapped in an anonymous table whose width is the caption's min-content, so every word wraps.
- **Fix:** `client/src/styles/app.css:100-102`: `.table.is-stacked caption { display: block; width: 100%; }` inside the mobile media query.
- **After:** the caption fits on one line and the card layout is normal (Figure 4, right). The file was restored byte-identically after the "before" capture (`evidence/diagnosis/defect-01-restore-diff.txt`). A regression test now guards it: `e2e/responsive.spec.ts` "defect-01 regression" checks on every mobile project that the caption is under 80 px high and spans the table width; it passes on all three engines.

![Figure 4a. Before: caption wraps one word per line at 375 px.](evidence/diagnosis/defect-01-before-375.jpg)

![Figure 4b. After the fix: caption on one line.](evidence/diagnosis/defect-01-after-375.jpg)

## 10.2 Insufficient evidence: a test that failed only in CI

- **Symptom:** the full suite passed on the developer's machine (145/145), but GitHub Actions run 49673270976 failed one test, "deleting a slot with a request returns 409 SLOT_NOT_EMPTY", with `Unique constraint failed on the fields: (slotId, studentId)`.
- **Why the first evidence was not enough:** the CI log shows where the test failed (its own setup step, inserting a request for s.sara) and what the database refused, but not which slot the test had picked. From the log alone the cause could have been a seed difference between time zones (CI runs in UTC), state leaking between tests, parallel tests, or the test picking a different slot on each machine.
- **Further evidence gathered:** (1) `beforeEach(resetDb)` and `fileParallelism: false` rule out leaking state and parallel runs. (2) An SQL query on the seeded database showed that two slots match the test's query; one is the allocation scenario slot where s.sara already has a request. (3) The query used `findFirstOrThrow` with no `orderBy`, so PostgreSQL may return either row. (4) The next CI run on the same test code passed, so the failure was intermittent, not a fixed machine difference. (5) Forcing the order locally reproduced exactly the same error.
- **Root cause:** a test defect, not an application defect: non-deterministic selection of "any future slot". The unique constraint behaved as designed.
- **Fix and verification:** select only slots without requests, with an explicit order (`server/tests/slotsAdmin.test.ts:96-97`, commit ddf9721). With the forced order that reproduced the failure, 23/23 pass locally, and CI run 49674392115 passed 145/145.
- **What remains uncertain:** other unordered `findFirst` calls in tests currently match one row each; they are listed in `docs/known-issues.md` to harden with an explicit order.

Full write-up and logs: `evidence/diagnosis/insufficient-evidence-01.md`.

# 11 Results and Discussion

| Measure | Result |
|---|---|
| Server tests passed / total | 167 / 167 (10 files) locally and in CI (run 49901531913 on the tagged commit); 145 before the matchmaker was added |
| of which security tests | 19 / 19 in `security.test.ts`, plus SEC cases in the J1/J2 files |
| Business-rule scenario | s.ali 90 and s.mona 80 allocated; s.sara 50 waitlisted 1; s.omar 30 waitlisted 2 (API test and SQL in `evidence/journeys/J2`) |
| J3 points change | s.omar no-show: booking `NO_SHOW`, ledger −3, points 10 → 7; ta.karim 403, ta.lina 404, second mark 409, future booking 400, data unchanged each time |
| Journey scripts (J1, J2, J3, restart, matchmaker) | 0 failing assertions each |
| Restart persistence | pass: no differences in API responses or SQL snapshot after a new server process |
| End-to-end matrix | 165 passed, 0 failed, 3 skipped (a mobile-only check on the desktop projects): 27-28 per project for Chromium, Firefox and WebKit at 1280 × 800 and 375 × 812 (`evidence/quality/e2e-summary.md`) |
| axe violations | 0 violations of any impact in 42 scans (7 pages × 6 projects), WCAG 2.2 A/AA rules (`evidence/quality/axe/`) |
| Keyboard-only J1 and J2 | Yes: `keyboard.spec.ts` completes login, J1 filters and the J2 form with the keyboard only and checks visible focus and the skip link, in all six projects |
| CI on the tagged commit | Green: GitHub Actions run 49901531913 on `bc31153` (type check, 167/167 tests, build) |
| Setup from README | Fresh clone into an empty folder with two empty databases: install, both migrations, seed, 167/167 tests, type check, build, API login, slot list and matchmaker profile all worked (`evidence/quality/clean-clone-check.md`, `setup-check.md`) |

**Discussion.** The numbers show that the rules are enforced by the server and not only by the interface: every refusal in the J2 and J3 transcripts leaves the database unchanged, which a status code alone would not prove. The hardest journey to verify was J2, because the weekly and red limits depend on ISO weeks and on the seeded history; the evidence script had to create its slots in a clean ISO week two weeks ahead so the limits started from zero. The seeded allocation produced an order we consider fair: the representative's group request ranks first, the student who was not served last round comes before a new requester, and the student served last round comes last. What surprised us was that the most instructive failure was in a test rather than the application (section 10.2).

# 12 Challenges and Solutions

- **Keeping meeting links private.** Lists never include `meetingLink`; the detail view adds it only for the owner and a booked student. SEC-15 checks unbooked, waitlisted and withdrawn students.
- **Allocation without a background worker (D4).** Allocation runs on the owner's "Allocate now" or on the first read after the cutoff, inside one transaction with `SELECT … FOR UPDATE`; a concurrency test runs two allocations at once and gets one set of bookings.
- **403 or 404 (D6).** The proposal promised 403 for another TA of the same course. We made scope decide visibility: staff of the same course can see the slot (read-only) and get 403 on changes; staff of another course get 404.
- **Reducing scope (D1).** With one day left we built only J1-J3 and their rules, and spent the rest of the time on evidence.
- **A tooling failure.** A cleanup line in an evidence script (`pkill -f … -P 1`) stopped every process of the user session on macOS, including the database and the editor, several times. We found it from the PostgreSQL shutdown log and replaced it with stopping only the recorded server process.

# 13 Limitations and Known Issues

The full list with impact and next action is `docs/known-issues.md`. The main points:

- Only J1-J3 and their rules exist; dean roles, dashboards, surveys, group sessions, appeals, notifications, PWA and the mobile app are not built.
- Allocation happens on "Allocate now" or on the first read after the cutoff, not exactly at the cutoff.
- A student at 0 points stays suspended; there is no restore screen.
- Remaining places count bookings, not pending requests (the request count is shown separately).
- Day filters use UTC day boundaries.
- Account lockout can be triggered by anyone who knows an email address.
- Slot create and edit responses have a different shape from the list item.
- No testing on physical phones; mobile behaviour was tested with WebKit and Chromium at 375 px.
- The seed data and shared demo password are for demonstration only.
- Dependencies: `npm audit` on v1.0.0 reported 7 known vulnerabilities (6 high) in react-router 6, zod 3 and Prisma CLI tooling. v1.0.1 upgrades to react-router 7, zod 4, Vite 8 and Vitest 5 and pins patched Prisma sub-dependencies; `npm audit` now reports 0, and all server, browser and clean-clone checks were re-run on the upgraded code (known issue #19, resolved). Dependencies are not audited automatically in CI.

# 14 Future Work

- Waitlist promotion on cancellation with all rules re-checked, and cancellation penalties.
- Dean and faculty dashboards, the minimum weekly office-hours rule, adjustable allocation weights.
- Group sessions, appeals, surveys and in-app notifications.
- Installable PWA, then a mobile app on the same API.
- Per-IP rate limiting, password reset and university sign-in.

# 15 Recommendations

- For staff: publish slots at least a day ahead so students can plan around the 6-hour cutoff, and fill in "what to bring".
- For the department: decide how points are restored before a real rollout.
- For a pilot: use one course, connect university sign-in, and review the scoring weights with staff and student representatives.
- For the next team: keep `allocation.ts` pure and keep the 90/80/50/30 test green before changing any weight.

# 16 Conclusion

OfficeHours Hub implements the three required journeys with server-enforced scope, a rule-based allocation and a transactional attendance update. The acceptance checks for J1-J3 passed, with each result verified against the stored data, a restart proof, 167 passing server tests in CI and a browser matrix across three engines and two widths; the evidence is indexed in `EVIDENCE_INDEX.md`. The system is smaller than the proposal by choice, so that every part could be tested and explained.

# 17 Individual Contributions

| Member | Area owned | Main files |
|---|---|---|
| Mahmoud Balash (233111) | API, data model, allocation and scoring, security, CI | `server/src/routes/*`, `server/src/domain/allocation.ts`, `server/src/permissions.ts`, `server/src/auth/session.ts`, `server/prisma/schema.prisma`, `docs/security.md`, `.github/workflows/ci.yml` |
| Anas Mohamed (232877) | User interface, state management, accessibility, responsive design, live demo | `client/src/pages/*`, `client/src/features/*` (`state.ts`, `selectors.ts`), `client/src/styles/app.css`, `client/src/design/tokens.css`, `docs/state-plan.md`, `presentation/demo-script.md` |
| Mohamed Mostafa (233309) | Testing and evidence: browser tests, journey evidence, both diagnoses, report and slides | `e2e/*`, `scripts/*`, `evidence/*`, `report/`, `presentation/slides.pptx` |

Shared: the scope decisions D1-D9 (`docs/decisions.md`), review of the frozen contract (`docs/CONTRACTS.md`) and defense rehearsal.

# 18 AI-Use Statement

We used Claude (Anthropic), an AI coding assistant, throughout the project. It drafted most of the code, tests, scripts and documentation, including this report, from our approved proposal and our instructions. We set the scope, the business rules and the decisions D1-D9, reviewed the output, ran the tests and the three journeys, and checked every result in this report against the stored data and the evidence files. No result was written without a real run behind it. Each member can explain the part of the system listed under their name in section 17.

# Appendix A Evidence Index

`EVIDENCE_INDEX.md` in the repository root maps every course requirement to the file, test name or command that proves it. `evidence/README.md` lists every evidence file and what it shows.

# Appendix B Setup

Prerequisites: Node.js 22, npm 10, PostgreSQL 16, Git. Full steps are in `README.md`.

```bash
git clone https://github.com/mvvhmxd/officehours-hub.git
cd officehours-hub
npm install
cp .env.example .env && cp .env.example server/.env   # set DATABASE_URL, TEST_DATABASE_URL, SESSION_SECRET
createdb officehours && createdb officehours_test
npm run db:migrate
npm run db:seed
npm run dev          # http://localhost:5173 (API on :3001)
npm test             # server unit, API and security tests
npm run e2e          # Playwright: 3 engines x 2 widths, axe, keyboard
```
