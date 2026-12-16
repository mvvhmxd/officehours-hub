# OfficeHours Hub

A web app where students find office-hour slots and request a time, and teaching staff publish slots, get a fair allocation, and record attendance.

[![CI](https://github.com/mvvhmxd/officehours-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/mvvhmxd/officehours-hub/actions/workflows/ci.yml)

## What it does

- **J1, find office hours.** A signed-in student browses the open slots of the groups they are enrolled in and filters them by course, day, mode (online or in person), free spots, and a text search on staff or course name. Slots outside their groups are never returned.
- **J2, request a time.** A student sends a request for a slot with a priority (red or green) and a one-sentence reason. The server checks the rules (request window, weekly limits, suspension, group representative), scores the request, and stores it. After the request window closes (6 hours before the start) or when the owner presses "Allocate now", the server allocates the free appointment times by score and waitlists the rest.
- **J3, mark attendance.** The owner of a slot marks each booking as attended or no-show once the appointment has ended. Other staff get 403 or 404. Each mark appends one entry to the student's points ledger (+1 attended, capped at 10; -3 no-show, floored at 0). A balance of 3 or less suspends the student for 7 days.
- **Project matchmaker.** A student saves a skills profile (1-5 skills) for a course they are enrolled in and sees classmates who are looking for a team, ranked by complementary skills (+2 each) and shared skills (+1 each, at most two). Another course returns 404; staff get 403.

Scope is limited to these three journeys; see [docs/decisions.md](docs/decisions.md) (D1) and [docs/known-issues.md](docs/known-issues.md).

## Prerequisites

- Node.js 22 (`.nvmrc` says 22) and npm 10
- PostgreSQL 16

macOS with Homebrew:

```bash
brew install node@22 postgresql@16
brew services start postgresql@16
export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/opt/postgresql@16/bin:$PATH"   # Apple silicon; add to your shell profile
```

Windows or Linux: install Node 22 (nvm, nvm-windows, or nodejs.org) and PostgreSQL 16 from your package manager or postgresql.org, and make sure the server is running and you can create databases with `createdb`/`psql`. We developed and ran everything on macOS only; the Windows and Linux steps are not tested by us (CI runs the server tests on Ubuntu).

## Setup

```bash
git clone https://github.com/mvvhmxd/officehours-hub.git
cd officehours-hub
npm install

# environment: the server reads server/.env, the test runner reads the root .env
cp .env.example .env
cp .env.example server/.env
# edit both files: replace USER in the two database URLs with your PostgreSQL user
# and set SESSION_SECRET to any long random string

createdb officehours
createdb officehours_test

npm run db:migrate     # applies the migration to the DATABASE_URL database
npm run db:seed        # loads the synthetic demo data (wipes every table first)
npm run dev            # API on http://localhost:3001, client on http://localhost:5173
```

Open <http://localhost:5173> and sign in with a demo account below.

Notes:

- `npm run db:seed` deletes all rows in the database it points at. Never run it against real data.
- The seed creates times relative to the moment you run it. If you run it days before a demo, re-run it right before.
- `npm run db:reset` drops and recreates the schema of the `DATABASE_URL` database.

## Demo accounts

Password for every account: `Demo!2026` (synthetic demo value). Email domain: `@demo.msa.test`.

| Email | Role | What it demonstrates |
|---|---|---|
| `s.ali@demo.msa.test` | Student, representative of CSE362c-A | Group request (+40 score), highest score (90) on the allocation scenario slot |
| `s.mona@demo.msa.test` | Student | Past booking to review, waitlisted last round (80 on the scenario slot) |
| `s.omar@demo.msa.test` | Student | Past booking, served last round (30 on the scenario slot) |
| `s.sara@demo.msa.test` | Student | New red request (50 on the scenario slot) |
| `s.youssef@demo.msa.test` | Student, suspended (3 points) | `SUSPENDED` error when requesting |
| `s.layla@demo.msa.test` | Student, LANG101-A only | Scope: sees only the LANG101 slot, gets 404 for CSE slots |
| `ta.hana@demo.msa.test` | TA, CSE362c | Owner of most slots, the allocation scenario and the past slot to mark |
| `ta.karim@demo.msa.test` | TA, CSE362c | Same course, not owner: 403 when marking Hana's bookings |
| `prof.nadia@demo.msa.test` | Professor, CSE362c and CSE341 | Owns two future slots; 403 on Hana's slots |
| `ta.lina@demo.msa.test` | TA, LANG101 | Different course: 404 on CSE362c slots |

## The three journeys

Each step lists what you click, who you are, what you should see, and the API call behind it. Full request and response details are in [docs/api.md](docs/api.md). The API calls and results were run with curl against a seeded database; the button names are taken from the client source and were not clicked through in a browser while writing this file, so a label may differ slightly.

### J1: find office hours (account `s.ali`)

1. Sign in at `/login`. You land on `/find`. (`POST /api/auth/login`, then `GET /api/auth/me`)
2. The list shows the open CSE362c-A slots. (`GET /api/slots`)
3. Click the "Online" chip, then "Has free spots", or type `hana` in the search box. The list narrows to matching slots. (`GET /api/slots?mode=online&available=true&q=hana`)
4. Click "View slot". The detail page shows time, room or mode, capacity and the request deadline; the meeting link is not shown. (`GET /api/slots/:id`)
5. Scope check: sign in as `s.layla`. Only the LANG101 slot appears. As `s.ali`, opening that slot's URL gives "We could not find that slot" (HTTP 404).

### J2: request a time (account `s.sara`, then `ta.hana`)

1. As `s.sara`, open `/find` and "View slot" on a slot. Seeded students already hold a request for the allocation scenario slot, and the weekly limit is one personal request per course per ISO week. Pick a slot in a **different ISO week** than the scenario slot (the seed's slots 4 and 5 days ahead often are; see [known issues](docs/known-issues.md)). If all fall in one week, create one as `ta.hana` first (J3 steps use the same form).
2. Under "Request a time" choose Green or Red, type one sentence (up to 50 words, `. ? !` only at the end), click send. You see "Request sent". (`POST /api/requests`, 201)
3. Open `/my-requests`. The request shows as pending with its score breakdown. (`GET /api/requests/mine`)
4. Sending a second request for the same slot, or a second personal request for the course in the same week, shows an error message: `ALREADY_REQUESTED` or `WEEKLY_COURSE_LIMIT`.
5. Click "Withdraw request" to withdraw a pending request. (`DELETE /api/requests/:id`, 204)
6. Allocation: sign in as `ta.hana`, go to `/staff/slots`, press "Allocate now" on the allocation scenario slot (capacity 2). Expected: 2 allocated and 2 waitlisted; bookings are Ali (90) and Mona (80); the waitlist is Sara (50, position 1) and Omar (30, position 2). (`POST /api/slots/:id/allocate` returns `{"allocated":2,"waitlisted":2}`, then `GET /api/slots/:id/bookings`)
7. Sign in as `s.mona` and open `/my-requests`: the request is allocated with a booking time. (`GET /api/requests/mine`)

### J3: mark attendance (account `ta.hana`)

1. Sign in as `ta.hana`, open `/staff/slots`, and open the bookings of the past slot (about 3 days ago, bookings for Mona and Omar). (`GET /api/slots/:id/bookings`)
2. Click "Mark Mona Ezzat attended" or "Mark Mona Ezzat no-show". The row changes to the new status. (`PATCH /api/bookings/:id/status` with `{"status":"attended"}`)
3. With 10 points, attended applies 0 (cap). Sign in as `s.mona` and open `/my-requests`: the points history shows requested +1, applied 0, balance 10. (`GET /api/me/points`)
4. Marking the same booking again returns `ALREADY_MARKED` (409).
5. Authorisation: as `ta.karim` (same course) marking returns 403; as `ta.lina` (other course) it returns 404; as a student it returns 403. Nothing changes in the database.

### Project matchmaker (account `s.ali`)

1. Click **Matchmaker**, choose **CSE362c**, keep Backend and Database ticked and press **Save profile**.
2. Expected: Mona Ezzat (score 4) and Sara Nabil (score 4) with their breakdowns; s.omar is not listed because he is not looking for a team.
3. API behind it: `PUT /api/matchmaker/CSE362c/profile`, then `GET /api/matchmaker/CSE362c/suggestions`. Evidence: `EV_DB=postgresql://<user>@localhost:5432/officehours_mm EV_API_PORT=3501 bash scripts/evidence-matchmaker.sh` (a separate, migrated database).

## Tests

```bash
npm test         # server unit, API and security tests (Vitest, uses TEST_DATABASE_URL)
npm run e2e      # Playwright end-to-end tests plus axe accessibility checks
```

- `npm test` runs `vitest` in `server/` against the `officehours_test` database. It applies the migration to that database itself, so the database must exist (`createdb officehours_test`).
- `npm run e2e` runs the browser tests in Chromium, Firefox and WebKit at 1280 and 375 pixel widths (six projects), and starts its own server (port 3101) and client (port 5174). It uses a separate database named `officehours_e2e`, hard-coded in `e2e/env.ts` with a PostgreSQL user name that you must change to yours. Create the database and migrate it before the first run: `createdb officehours_e2e && DATABASE_URL=postgresql://YOURUSER@localhost:5432/officehours_e2e npx prisma migrate deploy --schema server/prisma/schema.prisma`. Install browsers once with `npx playwright install`.
- CI (`.github/workflows/ci.yml`) runs on every push and pull request: install, Prisma generate, migrate, `npm test`, and the client build. It does not run the e2e suite.

We ran the setup, migration, seed, login and the API calls in [docs/api.md](docs/api.md) ourselves (see [evidence/quality/setup-check.md](evidence/quality/setup-check.md)). The test results are in `evidence/`.

## Project layout

```
officehours-hub/
  client/            React 18 + TypeScript + Vite 8 single-page app (pages/, features/, api/)
  server/            Fastify 5 + Prisma 6 API
    src/routes/      HTTP routes     src/domain/  allocation, request rules, attendance
    src/auth/        sessions, CSRF   prisma/      schema, migration, seed
    tests/           Vitest API and security tests
  api/index.ts       Vercel function that forwards to the Fastify app
  e2e/               Playwright specs and axe checks
  docs/              contract, decisions, security, state plan, API, known issues
  evidence/          test logs, journey transcripts, screenshots
  report/            report draft
  scripts/           evidence capture scripts
```

## Live demo

https://officehours-hub-mvvhmxds-projects.vercel.app (synthetic demo data; demo accounts as listed above).

The hosted copy (Vercel and Neon) is optional; the assessed setup is the local one above ([decision D8](docs/decisions.md)).

## Documentation

- [docs/api.md](docs/api.md): every endpoint with examples and error codes
- [docs/CONTRACTS.md](docs/CONTRACTS.md): frozen build contract (data model, rules, API)
- [docs/decisions.md](docs/decisions.md): decision log
- [docs/security.md](docs/security.md): threat model and verifying tests
- [docs/state-plan.md](docs/state-plan.md): client state plan
- [docs/design-system.md](docs/design-system.md): design system
- [docs/known-issues.md](docs/known-issues.md): open defects and limitations
- [evidence/README.md](evidence/README.md) and [EVIDENCE_INDEX.md](EVIDENCE_INDEX.md): index of evidence files (to be added by the evidence step; may not exist yet)
- [report/](report/): written report

## Version

`v1.0.1` (commit bc31153): the release to assess. `v1.0.0` (f6a4ed3) is the same code before the dependency upgrades.

## Team

- Mahmoud Balash (233111): API, data model, allocation and scoring, security, CI
- Anas Mohamed (232877): user interface, state management, accessibility, responsive design, live demo
- Mohamed Mostafa (233309): testing and evidence (browser tests, journey evidence, diagnoses), report and slides
