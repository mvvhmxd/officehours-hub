# OfficeHours Hub: fair, scope-aware office-hours booking

**Authors**

- Anas Mohamed, Student ID 232877, anas.mohmed7@msa.edu.eg
- Mahmoud Balash, Student ID 233111, mahmoud.mohamed102@msa.edu.eg

Team Sema (official identifier to be assigned)

CSE5531/CSE362c | Web Design Concepts | Dr. Ahmed Ayoub
Department of Computer Systems Engineering, MSA University
Fall 2026

Repository: https://github.com/Forzanmo/scarlet-.git
Tagged version: [[EVIDENCE: git tag name and commit hash]]

> Drafting note: every `[[EVIDENCE: ...]]` marker must be replaced with a real result, screenshot reference or file path from the `evidence/` folders before submission. Do not leave a result claim without evidence.

---

## 1 Executive Summary

OfficeHours Hub is a web application for booking office hours with teaching assistants (TAs) and professors. A student sees only the office hours of the courses and groups they are enrolled in, asks for an appointment with a priority and a short reason, and learns the outcome. When more students ask than a slot can hold, the server ranks the requests by a rule-based score and puts the rest on a waitlist. After the appointment, the slot owner marks each booking as attended or no-show, and the student's reliability points change in the same database transaction.

This report covers the three required journeys: J1 browse, J2 create with server validation and persistence, and J3 authorised update. The stack is React with TypeScript, Fastify, Prisma and PostgreSQL, as approved in the proposal. We deliberately left out the larger proposal items (dean dashboards, surveys, group sessions, appeals, notifications, PWA) so that we could test the core properly.

Results: [[EVIDENCE: one-sentence summary of test counts and pass rate from the CI run]]. Security controls were each checked by a test that attempts the attack: [[EVIDENCE: number of SEC tests passed out of planned]]. Known limitations are in section 13.

## 2 Introduction

### 2.1 Problem

At MSA, office hours are managed informally. Students do not know which slots are free, and staff cannot see who is coming or why. First-come booking rewards the fastest student, not the one who needs help most, and the same students can be served repeatedly. No-shows are not recorded.

### 2.2 Users

- **Students** browse the slots of their enrolled groups, request appointments, and track requests and reliability points.
- **Student representatives** (one per course group) can make a group request, which scores higher.
- **TAs** publish their own office hours, see requests, and mark attendance.
- **Professors** do the same, and can also see the slots of TAs on their courses.

Deans and faculty leadership appear in the proposal but are outside this project (section 3).

## 3 Scope

### 3.1 Included

- Login with email and password; roles Student, TA, Professor; representative tag.
- Server-side scope rules: out-of-scope records return 404.
- Slots (in person with room, online with meeting link) split into fixed appointment times, with a "what to bring" note.
- Booking requests with red or green priority, a reason of 1-50 words, weekly limits, a 6-hour cutoff and suspension checks.
- Rule-based scoring, allocation and waitlist.
- Attendance marking with an append-only reliability-points ledger and automatic suspension.
- Slot management for staff: create, edit, cancel, delete when empty.
- PostgreSQL persistence, migrations, seed data.

### 3.2 Excluded

Dean and faculty dashboards, minimum weekly hours rule, surveys, group sessions, appeals, notifications, staff-absence reports, PWA, React Native app, Redis and BullMQ, k6 load tests, Docker Compose. Email and SMS, calendar sync, video integrations, real university sign-in and ratings were already excluded in the proposal.

The reasons are recorded in decision D1 (`docs/decisions.md`). The full decision list is D1-D9; the ones used most in this report are D3 (sessions), D4 (allocation trigger), D6 (404 versus 403), D7 (points ledger) and D9 (double-booking protection).

## 4 Requirements and User Journeys

| Journey | User | Action | Server and data behaviour | Visible result | Evidence |
|---|---|---|---|---|---|
| J1 Browse | Student | Opens "Find office hours", searches by staff name or course, filters by course, day, mode, availability, opens a slot | `GET /api/slots` returns only OPEN slots of enrolled groups; `GET /api/slots/:id` returns 404 for anything out of scope; the meeting link is never in the list | Results list on mobile and desktop widths, empty state, detail page showing staff, course, time, mode, room, remaining places, deadline, what to bring | [[EVIDENCE: screenshots narrow and wide; GET response JSON; 404 for LANG101 slot; keyboard-only run]] |
| J2 Create | Student | Fills the request form: priority, reason with live word counter, optional group tick and questions | `POST /api/requests` validates priority, reason (1-50 words, single sentence), enrolment, window, weekly and red limits, suspension, representative rule; stores the request with its score breakdown; allocation later creates bookings or waitlist positions | Confirmation with status and score explanation; "My requests" shows pending, allocated with time, or waitlist position | [[EVIDENCE: 201 response; each 400/403/404/409 case with row count unchanged; 90/80/50/30 scenario; row still present after restart]] |
| J3 Update | TA or professor who owns the slot | Opens the slot's bookings after the appointment, marks attended or no-show with optional note | `PATCH /api/bookings/:id/status` checks ownership, `now >= endsAt`, status BOOKED; in one transaction updates the booking and appends a `PointsEntry`; suspends at balance 3 or less | Status badge for staff; student sees new status, balance and history | [[EVIDENCE: 200 response; before/after SQL for booking and ledger; 404 (staff of another course), 403 (another TA of the same course), 400 TOO_EARLY and 409 ALREADY_MARKED cases with data unchanged; state after restart]] |

Non-functional requirements: semantic, responsive and keyboard-accessible interface; modular client code with explicit state; correct status codes with one error format; data that survives a restart.

## 5 System Design

### 5.1 Architecture

```mermaid
flowchart LR
  B[Browser: React + TypeScript SPA] -->|JSON over HTTPS, cookie ohh_session + x-csrf-token| API[Fastify API]
  subgraph Server
    API --> V[Zod validation]
    V --> P[permissions.ts scope and ownership]
    P --> D[domain: allocation.ts, points rules]
    D --> PR[Prisma client]
  end
  PR --> DB[(PostgreSQL 16)]
  B -. dev only: Vite proxy /api to :3001 .-> API
```

In local development, Vite serves the client and proxies `/api` to the Fastify process on port 3001. In the optional hosted demo, the client is static and the API runs as one function (decision D8).

### 5.2 Module structure

- `client/`: feature modules (slots, requests, bookings, points, auth), each with its reducer, one `api/client.ts` that adds the CSRF header and maps the error shape, and pages for the routes `/login`, `/find`, `/slots/:id`, `/my-requests`, `/staff/slots`, `/staff/slots/:id/bookings`.
- `server/src/`: `app.ts` (`buildApp()`), `index.ts` (local listener), routes, `domain/permissions.ts`, `domain/allocation.ts` (pure), points rules, error handler.
- `server/prisma/`: `schema.prisma`, migrations, `seed.ts`.
- `server/tests/` (Vitest with `app.inject()`) and `e2e/` (Playwright with axe).

### 5.3 State management plan

Each feature follows the same flow, so the screen always shows what the state holds.

| Step | Example (J2 request form) |
|---|---|
| Event | User types in the reason field; user presses Submit; server responds |
| State (reducer) | `{ priority, reason, onBehalfOfGroup, groupQuestions, status: idle/submitting/success/error, serverError }` |
| Derived values | Word count, "over limit" flag, whether Submit is enabled, field error text; computed from state on each render, not stored |
| Render | Form, live counter (announced to assistive technology), error summary, confirmation panel |

Server data (slot lists, requests) is loaded through `api/client.ts` and stored in the feature reducer; filters are state too, so the URL, the request and the list stay consistent. [[EVIDENCE: link to the state plan diagram or file in docs/]]

## 6 API and Validation

### 6.1 Endpoints

| Method and path | Who | Success | Notes |
|---|---|---|---|
| GET /api/health | any | 200 | |
| POST /api/auth/login | any | 200 `{user, csrfToken}` | bad credentials 401 (generic); 5 failures lock 15 min (429) |
| POST /api/auth/logout | authed | 204 | |
| GET /api/auth/me | authed | 200 | |
| GET /api/courses | authed | 200 | courses in the user's scope |
| GET /api/slots | authed | 200 `{items}` | query `q`, `course`, `mode`, `day`, `available`; never contains `meetingLink` |
| GET /api/slots/:id | visible | 200 | 404 if not visible; link only for owner or booked student |
| POST /api/slots | TA, professor | 201 | must be assigned to the course; online needs link, in person needs room |
| PATCH /api/slots/:id | owner | 200 | time fields locked after allocation |
| POST /api/slots/:id/cancel | owner | 200 | |
| DELETE /api/slots/:id | owner | 204 | 409 `SLOT_NOT_EMPTY` if any request exists |
| POST /api/slots/:id/allocate | owner | 200 `{allocated, waitlisted}` | idempotent |
| POST /api/requests | student | 201 | 409 `ALREADY_REQUESTED` for the same slot |
| GET /api/requests/mine | student | 200 | |
| DELETE /api/requests/:id | own, pending | 204 | status becomes withdrawn |
| GET /api/slots/:id/bookings | owner | 200 `{bookings, waitlist}` | ordered by score |
| PATCH /api/bookings/:id/status | owner | 200 | `attended` or `no_show`, optional note |
| GET /api/me/points | student | 200 | balance, suspension, history |

### 6.2 Error format

Every error uses `{ "error": { "code", "message", "fields"? } }`. Codes and statuses: `VALIDATION_ERROR`, `REQUEST_WINDOW_CLOSED`, `WEEKLY_COURSE_LIMIT`, `RED_LIMIT`, `GROUP_WEEKLY_LIMIT`, `TOO_EARLY` (400); `UNAUTHENTICATED` (401); `FORBIDDEN`, `CSRF`, `SUSPENDED`, `NOT_REPRESENTATIVE` (403); `NOT_FOUND` (404); `ALREADY_MARKED`, `SLOT_NOT_EMPTY`, `ALREADY_REQUESTED` (409); `RATE_LIMITED` (429); `INTERNAL` (500, generic message, details only in the server log).

### 6.3 Validation rules

- **Reason:** trimmed, no line breaks, 1-50 words, sentence-ending punctuation (`.`, `?`, `!`) only as the last character. Failure returns `VALIDATION_ERROR` with `fields.reason`.
- **Priority:** `red` or `green`.
- **Request window:** accepted until `startsAt - 6h` and only while `allocatedAt` is null.
- **Limits per ISO week of the slot:** one personal request per course; at most two red requests across courses; one group request per course; group requests only by the group representative; `groupQuestions` (up to 150 words) only with `onBehalfOfGroup`.
- **Suspension:** `suspendedUntil` in the future returns 403.
- **Attendance:** owner only, booking BOOKED, `now >= endsAt`.
- **Unknown body fields** are rejected (SEC-13).

[[EVIDENCE: link to the Vitest output showing one positive and one negative case per endpoint]]

## 7 Data Design

### 7.1 Entity-relationship diagram

```mermaid
erDiagram
  Department ||--o{ Course : has
  Course ||--o{ CourseGroup : has
  User ||--o| CourseGroup : "represents"
  User ||--o{ Enrollment : "student in"
  CourseGroup ||--o{ Enrollment : has
  User ||--o{ StaffAssignment : "staff on"
  Course ||--o{ StaffAssignment : has
  User ||--o{ Slot : owns
  Course ||--o{ Slot : for
  CourseGroup ||--o{ Slot : for
  Slot ||--o{ Request : receives
  User ||--o{ Request : makes
  Request ||--o| Booking : "becomes"
  Slot ||--o{ Booking : holds
  User ||--o{ Booking : "booked by"
  User ||--o{ PointsEntry : earns
  Booking ||--o{ PointsEntry : causes
  User ||--o{ Session : has

  User { string id PK string email UK string role int points datetime suspendedUntil int failedLogins datetime lockedUntil }
  Slot { string id PK string mode datetime startsAt datetime endsAt int appointmentMinutes string status datetime allocatedAt }
  Request { string id PK string priority string reason boolean isGroup string status int score json scoreBreakdown int waitlistPosition }
  Booking { string id PK string requestId UK string status datetime startsAt datetime endsAt }
  PointsEntry { string id PK int requestedDelta int appliedDelta string reason int balanceAfter }
  Session { string id PK string csrfToken datetime expiresAt }
```

Key constraints: `Request` unique on (slotId, studentId); `Booking` unique on `requestId` and on (slotId, startsAt); `CourseGroup` unique on (courseId, name) and one representative per group; `PointsEntry` is append-only. Slot capacity is `floor((endsAt - startsAt) / appointmentMinutes)`.

### 7.2 Seed data

Synthetic data with times relative to the run time, domain `@demo.msa.test`, and one documented demo password for all accounts. Departments CSE and LANG; courses CSE362c, CSE341, LANG101; groups CSE362c-A, CSE362c-B, CSE341-A, LANG101-A. Staff: ta.hana, ta.karim, prof.nadia, ta.lina. Students: s.ali (representative), s.mona, s.omar, s.sara, s.youssef (suspended, 3 points), s.layla (LANG101 only). The seed includes open CSE362c-A slots, one LANG101 slot (scope proof), a past slot with two booked bookings (J3 demo) and an allocation scenario slot with capacity 2 whose scores come out as 90, 80, 50 and 30.

### 7.3 Persistence and restart

All state is in PostgreSQL, including sessions. After a server restart, requests, bookings, ledger and sessions are still there. [[EVIDENCE: restart proof, before/after API responses and SQL query output]]

## 8 Security

The full threat model is in `docs/security.md`. In summary:

- **Scope and ownership:** a central permission module; invisible records return 404, visible-but-not-owned return 403. Owner identity comes from the session, never from the request body (SEC-01 to SEC-05).
- **Injection:** Prisma parameterised queries and Zod validation (SEC-06).
- **XSS:** React escaping, no `dangerouslySetInnerHTML`, payloads returned and shown as plain text (SEC-07).
- **CSRF:** per-session token in the `x-csrf-token` header and SameSite=Lax cookies (SEC-08).
- **Authentication:** sha256-hashed session tokens, HttpOnly cookie, 8-hour expiry, new token on login, lockout after five failures, generic login errors (SEC-09 to SEC-12).
- **Tampering:** server-only scores and points, unknown fields rejected, append-only ledger (SEC-13, SEC-14).
- **Leakage:** meeting links only for the owner and booked students; generic 500 responses; secrets kept out of Git (SEC-15 to SEC-17).

Residual risks (lockout used as denial of service, serverless hosting, shared demo password, no penetration test) are listed in `docs/security.md` and in section 13.

Test results: [[EVIDENCE: count of SEC-01..SEC-19 passed, link to server/tests/security.test.ts output]]

## 9 Quality and Testing

| Layer | Tool | What it covers |
|---|---|---|
| Unit | Vitest | Pure functions: `allocation.ts` scoring and tie-breaks, reason validator, week calculation, points cap and floor |
| API positive and negative | Vitest and `app.inject()` on a test database | Each endpoint: success, validation failure, 401, 403, 404, 409, 429; stored data checked unchanged on failure |
| Business rule | Vitest | The 90/80/50/30 scenario with capacity 2: first two allocated, others waitlisted at positions 1 and 2; idempotent re-run |
| Security | Vitest, Playwright | SEC-01 to SEC-19 in `docs/security.md` |
| End-to-end | Playwright | J1, J2, J3 in Chromium, Firefox and WebKit, each at a narrow and a wide viewport (six combinations) |
| Accessibility | @axe-core/playwright and manual keyboard run | Automated rules on each page and state; keyboard-only completion of J1 and J2; focus order and error announcements |
| Regression | GitHub Actions | Full test suite on every push and pull request; run history kept as evidence |

Browser coverage differs from the proposal: the automated matrix uses the three Playwright engines (Chromium for Chrome and Edge, Firefox, WebKit for Safari). Real Android Chrome and iOS Safari devices are [[EVIDENCE: manual check results, or state "not tested on physical devices"]].

Test data uses a separate `TEST_DATABASE_URL`. Evidence is stored in named folders and listed in `EVIDENCE_INDEX.md` (Appendix A).

Results are in section 11.

## 10 Diagnosis

### 10.1 Defect with before and after

[[EVIDENCE: choose one real defect found during development. Describe: symptom as observed; how it was reproduced; the test that failed (name and output); the root cause in code (file and line); the fix (commit hash); the same test passing after the fix. Include before and after output.]]

Structure to fill:

- **Symptom:** [[EVIDENCE: ...]]
- **Reproduction steps and failing test (before):** [[EVIDENCE: output]]
- **Root cause:** [[EVIDENCE: ...]]
- **Fix and commit:** [[EVIDENCE: commit hash and diff summary]]
- **Passing test (after):** [[EVIDENCE: output]]

### 10.2 Insufficient evidence: concurrent last-place booking

The case: two students claim the last place of a slot at the same moment, and we need to know whether double booking can happen. Logs alone cannot answer this, because a single request log looks correct whether or not another request ran at the same time. We need controlled timing.

Protections in place: allocation runs in one transaction with a row lock on the slot (`SELECT ... FOR UPDATE`), and the database enforces a unique (slotId, startsAt) on bookings (decision D9).

- **What the logs showed:** [[EVIDENCE: log excerpt and why it is inconclusive]]
- **Hypotheses:** [[EVIDENCE: e.g. lock missing, unique constraint missing, allocation not idempotent]]
- **Controlled test:** [[EVIDENCE: test name, how requests were forced to overlap (for example parallel `Promise.all` calls and a deliberate delay inside the transaction), number of repetitions]]
- **Outcome without the protections (if tested):** [[EVIDENCE: result with the lock and constraint disabled in a test branch]]
- **Outcome with the protections:** [[EVIDENCE: number of runs, number of bookings per appointment time, constraint errors handled]]
- **Conclusion and what remains uncertain:** [[EVIDENCE: honest statement of what the test does and does not prove]]

## 11 Results and Discussion

| Measure | Result |
|---|---|
| Unit tests passed / total | [[EVIDENCE: n / n]] |
| API tests passed / total (positive and negative) | [[EVIDENCE: n / n]] |
| Business-rule scenario: scores and order | [[EVIDENCE: 90, 80, 50, 30; allocated and waitlisted users]] |
| Security tests passed / total | [[EVIDENCE: n / n]] |
| End-to-end tests per engine and width | [[EVIDENCE: matrix of pass/fail]] |
| axe violations (critical, serious) per page | [[EVIDENCE: counts]] |
| Keyboard-only completion of J1 and J2 | [[EVIDENCE: yes/no and notes]] |
| CI runs on the tagged commit | [[EVIDENCE: link and status]] |
| Restart persistence check | [[EVIDENCE: pass/fail]] |
| Clean setup from README on a fresh machine | [[EVIDENCE: who ran it, time taken, result]] |

Discussion: [[EVIDENCE: what the numbers show; which journeys were hardest to verify; what surprised us; whether the scoring produced outcomes we consider fair in the seeded scenario]].

## 12 Challenges and Solutions

Fill with real events from the project. Candidate topics, to be kept only if they happened:

- Deciding how to keep list responses free of meeting links while the detail view shows them to booked students. [[EVIDENCE: what we did and the test that covers it]]
- Making allocation safe without a background worker (decision D4). [[EVIDENCE: ...]]
- Keeping week and time calculations correct across ISO weeks and time zones. [[EVIDENCE: ...]]
- Deciding between 403 and 404 (decision D6) and updating the proposal's J3 evidence accordingly. [[EVIDENCE: ...]]
- Reducing scope to finish with evidence (decision D1). [[EVIDENCE: ...]]

## 13 Limitations and Known Issues

- Only J1-J3 and their supporting rules exist. Deans, dashboards, surveys, group sessions, appeals, notifications, PWA and mobile app are not built.
- Allocation happens when the owner presses "Allocate now" or on the first read after the cutoff, not at the exact cutoff time.
- Points are not restored automatically; a student at zero points stays suspended until restored, and restoring is out of scope.
- Cancellation penalties and waitlist promotion on cancellation are not implemented. A withdrawn pending request simply leaves the queue.
- Account lockout can be triggered by anyone who knows an email (see `docs/security.md`).
- The seed data and the shared demo password are for demonstration only.
- Physical device testing: [[EVIDENCE: state what was and was not tested]].
- Known open defects: [[EVIDENCE: list from the issue tracker, or "none known"]].

## 14 Future Work

- Waitlist promotion on cancellation with all rules re-checked, and cancellation penalties.
- Dean and faculty dashboards, minimum weekly office-hours rule, adjustable allocation weights.
- Group sessions, appeals, surveys and in-app notifications.
- Staff-absence reports feeding a reliability metric.
- Installable PWA, then the React Native app on the same API.
- Redis for caching and rate limits, background allocation jobs, k6 load tests, Docker Compose.
- Per-IP rate limiting and password reset.

## 15 Recommendations

- For staff: publish slots at least one day ahead so students can plan around the 6-hour cutoff; fill in "what to bring".
- For the department: decide in advance how points are restored, because suspension at zero has no recovery path in this version.
- For a real rollout: connect to university sign-in instead of local passwords, run a pilot in one course, and review the scoring weights with staff and student representatives before widening it.
- For the next team: keep the allocation function pure and covered by the 90/80/50/30 test before changing any weight.

## 16 Conclusion

OfficeHours Hub implements the three required journeys with server-enforced scope, a rule-based allocation and a transactional attendance update. [[EVIDENCE: one or two sentences stating which acceptance checks passed and where the evidence is]]. The system is smaller than the proposal, and we chose that to be able to test and explain every part. The deferred items are described in sections 3 and 14.

## 17 Individual Contributions

*Confirm with team before submission.*

| Member | Contribution |
|---|---|
| Anas Mohamed (232877) | Web UI, UX, accessibility, demo. [[CONFIRM: specific pages, components, tests and commits]] |
| Mahmoud Balash (233111) | API, data model, allocation, security tests. [[CONFIRM: specific modules, tests and commits]] |

Shared: documentation, decisions and review of each other's pull requests. [[CONFIRM against git history: commit counts or links per member]]

## 18 AI-Use Statement

[[CONFIRM against the course AI-use rule]] AI coding assistants were used for [[CONFIRM: list tasks, e.g. drafting code, tests, documentation]]; every member reviewed, ran and can explain the code.

---

## Appendix A Evidence Index

See `EVIDENCE_INDEX.md` in the repository root. It lists each evidence file by folder, the claim it supports and the report section that cites it.

## Appendix B Setup

Prerequisites: Node.js 22, PostgreSQL 16, Git. [[EVIDENCE: confirm exact commands against the final README]]

```bash
git clone https://github.com/Forzanmo/scarlet-.git
cd scarlet-
cp .env.example .env        # set DATABASE_URL, TEST_DATABASE_URL, SESSION_SECRET
npm install
npm run db:migrate
npm run db:seed
npm run dev                 # client via Vite, API on http://localhost:3001
npm test                    # unit and API tests
npm run e2e                 # Playwright and axe
```

Demo accounts use the domain `@demo.msa.test`; the demo password is documented in the README. The assessed setup is local; the Vercel and Neon deployment is an optional demo (decision D8).
