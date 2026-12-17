# OfficeHours Hub — frontend branch, with the backend to match

This branch started as the client alone. It now carries **the backend that the new client
needs**: `server/` and `api/` are back from `main`, and the five surfaces the frontend built
against `localStorage` — identity, portfolio with verification, trusted devices, teams and
sign-up — have real endpoints, tables, rules and tests behind them.

It is also a **superset of `main`**: the Playwright e2e suite, the evidence tree, the report
and the presentation are all present, restored unchanged, so merging this branch into the
submission branch adds work and removes none. `git diff --name-status main..frontend` lists
no deletions — a property worth re-checking before any merge, because `main` is an ancestor
of this branch and a merge therefore fast-forwards, taking whatever this branch removed.

## Run

Against your own Postgres:

```bash
cp .env.example .env    # set DATABASE_URL, DATABASE_URL_UNPOOLED and TEST_DATABASE_URL
npm install
npm run db:migrate      # apply migrations
npm run db:seed         # synthetic demo data
npm run dev             # server on :3001 and Vite on :5173
```

Against Neon, where this backend is deployed (see [Neon](#neon)):

```bash
npm install
neon link               # links the project and pulls the branch's env into .env.local
npm run db:migrate:deploy
npm run db:seed
npm run dev
```

```bash
npm run dev:client   # the client alone, against whatever is on :3001
npm run dev:server   # the API alone
npm run build        # typecheck + production build into client/dist
npm run preview      # serve the build
npm run typecheck    # server and client
npm test             # server test suite (needs TEST_DATABASE_URL)
```

## What changed on this branch

Everything below is new or rebuilt since the frontend was split off `main` at
`84a1771`. `main` itself is untouched.

### The client

### Replaced

| Before | Now |
|---|---|
| Unicode glyphs injected by CSS `content` as icons — `U+25D4 U+2713 U+29D7 U+25A3 U+2715 U+25B2 U+25CF U+2605 U+26A0` | 50 authored SVG icons in one pen (24 box, 1.75 stroke, round caps, `currentColor`). Those glyphs rendered as a different shape on every OS and said nothing to a screen reader |
| A logo made of a CSS box filled with a repeating gradient | An authored mark: an exercise-book page, its margin rule, and a name signed across it. Detail is dropped below 32px, where four marks collapse into one smudge |
| Initial-in-a-circle avatars | `Avatar.tsx` — photo, or initials on ruled paper in one of five inks chosen deterministically from the name, inside a hand-drawn four-arc ring |
| Sign-in: a bulleted list of demo accounts to retype | Each is a control: one press fills both fields and moves focus to Sign in |
| `/` redirected to `/find` | `/` is the front door — the landing when signed out, the dashboard when signed in |

### Added

- **Landing page** (`/`, signed out) — what the hub is, how allocation works, the rules
  it enforces, what staff get, and what is not real yet. Header and footer. Proof is
  three pen-and-ink plates, not screenshots.
- **Home** (`/`, signed in) — name and picture centred, then two bands: assigned slots
  above, projects and hackathons below. Each advances itself **only when its items
  overrun the box**, and stops on hover, on focus, on its pause control and under
  `prefers-reduced-motion`.
- **Profiles** — student card (level, CGPA, top 3 achievements) and staff card (faculty
  and department marks, courses, office hours tallied in fives), with an editor that
  previews the real card.
- **Portfolio with verification** — `claimed` / `verified` / `rejected` differ by fill,
  border style and drawn mark, never by colour alone. Editing a verified claim sends it
  back for checking.
- **Teams** — announce a project or hackathon, per-rule eligibility, applications,
  staff approval of student-raised calls, CSV export.
- **Sign-up** — email, six-digit code, ID and password with a live rule checklist,
  portfolio, identity.
- **Trusted devices** — 2 per account, 90 days.
- **First-run tour** — five plates, each pairing one feature with one rule.
- **Motion** — one authored moment, the countersignature: a verified seal is drawn in
  ink rather than switched on, and the mark signs itself once on arrival.
- **`DESIGN.md`** — the design system, written from the shipped code.

### Held to

Measured on every build, at 390 / 768 / 1280:

- axe-core (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`): **0 violations**
  across 17 routes at both shipped widths
- **0** horizontal overflow, **0** console errors, **0** undersized targets
- `prefers-reduced-motion` verified by computed style, not by inspection: every
  entrance off, every end state correct
- `tsc --noEmit` and `vite build` clean; impeccable detector: 0 findings in new code

---

## The backend behind it

`server/` and `api/` are back from `main` unchanged, and the frozen contract
(`docs/CONTRACTS.md`) still covers slots, requests, bookings, points and the matchmaker —
those screens talk to it exactly as before.

**The six features that had no server behind them now have one.**
`docs/API-ADDITIONS.md` is the full specification — every endpoint, payload, status code and
rule, and what is still open. In summary:

| Area | Endpoints | Storage |
|---|---|---|
| Identity | `GET/PUT /api/me/profile`, `GET /api/users/:id/profile`, `POST/DELETE /api/me/avatar` | `Profile` |
| Portfolio | `POST/PATCH/DELETE /api/me/achievements`, `GET /api/verification/queue`, `POST /api/achievements/:id/verify` | `Achievement` with `state`, `verifiedById`, `verifiedAt` |
| Trusted devices | `GET/POST /api/me/devices`, `DELETE /api/me/devices/:id` | `TrustedDevice`, 90-day expiry, **409 at 2** |
| Teams | `GET/POST/PATCH/DELETE /api/teams`, `POST /api/teams/:id/approve`, `POST /api/teams/:id/applications`, `POST /api/applications/:id/decision`, `POST /api/teams/:id/picture`, `GET /api/teams/:id/export` | `TeamCall`, `TeamMember`, `TeamApplication` |
| Sign-up | `POST /api/auth/signup/start`, `/verify`, `/complete` | `PendingSignup` (hashed code, 10 minutes, 5 attempts) + `User.universityId` |
| Deadline mail | hourly job in `server/src/jobs/deadlineDigest.ts` | `TeamCall.digestSentAt` |

**The four rules a client cannot be trusted with are decided on the server:**

1. **Editing a `verified` achievement resets it to `claimed`** — and clears who signed it.
   Pinning alone is not an edit, so it does not.
2. **Team eligibility is re-checked on apply.** The client's panel is advice to the student;
   this is the gate. A rule the data cannot decide stays *unknown* and does not block.
3. **Approving an application past `maxSize` is refused**, inside a transaction, so two
   approvals racing for one place cannot both land.
4. **`signup/start` always returns 202**, so the endpoint cannot be used to discover who has
   an account. A malformed or personal address is still a 400: that is the sender's own
   mistake to fix.

Two more things the server took over because the client should not own them: the device
label is derived from the user agent, and which browser is *current* is decided by an
`HttpOnly` cookie the server set — not by anything the browser claims about itself.

### What is still open

- **The client still reads `localStorage`.** `features/local/store.ts` is untouched and is
  still the only seam: replacing its exported functions with `fetch`, dropping the
  `localStorage` layer and removing `components/LocalNote.tsx` with its five usages is the
  remaining client work. Nothing above that line changes. Two field names differ and are
  listed in `docs/API-ADDITIONS.md`; `PUT /api/me/profile` already accepts the client's
  `avatarDataUrl` spelling.
- **The mailer has no transport.** `server/src/mail.ts` writes the message to the log and
  keeps the last fifty in `outbox`. Sign-up codes and the deadline spreadsheet run end to
  end against it; what is missing is a transport, not a feature.
- **`minPreviousProjectMark` still cannot be evaluated** — there are no course marks in the
  data model. The rule reports *unknown* and never blocks. Add marks or drop the rule.
- ~~Avatars and team pictures are data URLs on the row~~ — **done**: they go to a private
  Neon Object Storage bucket, the row keeps the key, and the API signs a one-hour URL on
  read. Without storage credentials the data-URL fallback still applies, so a clean clone
  and CI keep working.

### Tested

Proven against the deployed Neon project: all three migrations applied, the seed loaded, and
— through the running API — sign-in, the profile with its derived course codes, the
verification queue, the team CSV export, and the picture lifecycle (upload to the bucket,
signed read, anonymous read refused with 403, delete removing the object). The Function was
invoked for real: it mailed one closed call and then reported `mailed: 0` on a second run.

New in `server/tests/`: `eligibility`, `credentials`, `teamsCsv`, `identityRules` (pure
rules), and `profile`, `portfolio`, `devices`, `teams`, `signup` (the endpoints, each of the
four rules above, and the deadline mail). The 22 pure tests pass. **The database-backed
tests have not been run on this branch**: no `TEST_DATABASE_URL` was reachable on the
machine it was assembled on. They now do: CI runs the whole suite against a Postgres service
on every push — **20 files, 267 tests, green in 83 s** — and that is the authoritative run.
Locally, `npm test` with `TEST_DATABASE_URL` pointing at a database of its own (on Neon: a
branch) runs the same suite, though a remote database is slow enough that the per-test
timeout can bite. `npm run typecheck` and `npm run build` are clean.

## Neon

The backend runs on [Neon](https://neon.com): Lakebase Postgres, Object Storage for
pictures, and one Function for the deadline spreadsheet. `neon.ts` is the declaration of
all of it and `neon deploy` applies it. Nothing in the app is Neon-specific beyond
`server/src/storage.ts` and `server/functions/`; the same code runs against any Postgres.

| Service | Used for | Where |
|---|---|---|
| **Postgres** | every row the hub has | `server/prisma/`, pooled `DATABASE_URL` for queries, `DATABASE_URL_UNPOOLED` for `prisma migrate` |
| **Object Storage** | profile and team pictures, in a private `pictures` bucket | `server/src/storage.ts` — the row keeps the object key, the API signs a one-hour URL on read |
| **Functions + a trigger** | the deadline spreadsheet, hourly | `server/functions/digest.ts`, declared with its cron in `neon.ts` |

```bash
neon link                      # pull the branch's env into .env.local
npm run db:migrate:deploy      # prisma migrate deploy, over the direct URL
npm run db:seed
npm run neon:deploy            # apply neon.ts: the function, its trigger and the bucket
neon logs query --branch production --source function --since 1h
```

**The deadline job runs in two places and that is deliberate.** `npm run dev` keeps the
hourly in-process runner (`startDeadlineDigest`), which no serverless host can offer; on
Neon the Function Trigger POSTs to `digest` every hour instead. `TeamCall.digestSentAt` is
written in the same pass as the mail, so whichever runs first, a professor is mailed once.
Both call the same `src/jobs/deadlineDigest.ts` — one SQL statement, one CSV builder, two
drivers (Prisma in the API, `pg` in the Function).

The Function's URL is public, so it authenticates every caller: Neon's own trigger delivery
(verified with `parseTriggerDelivery`, which the Functions proxy makes forgery-proof by
stripping client `x-neon-*` headers), or a human holding `DIGEST_SECRET`. Anything else gets
401 or 403.

### Declared but not wired

`neon.ts` also enables **Auth**, the **AI Gateway** and **Realtime**, because the setup asked
for them. None is wired into the app, and each for a reason rather than for lack of time:

- **Auth** (Managed Better Auth) would replace sessions this hub already owns — cookie,
  CSRF, bcrypt, lockout, trusted devices, and a sign-up flow with its own rules and tests.
  Swapping identity providers is a product decision with a migration behind it.
- **AI Gateway** — the hub has nothing to ask a model. Allocation, eligibility and the
  matchmaker are all deterministic rules, and that is the point of them.
- **Realtime** — nothing on screen has to change without a reload. The staff bookings table
  is the only candidate, and it is read once per visit.

Each is reachable (the JWKS endpoint answers, the gateway lists models), so wiring any of
them later is application work, not setup.

## Talking to an API

`client/src/api/client.ts` calls relative `/api/*` paths. The Vite dev server proxies
`/api` to `http://localhost:${API_PORT}` (default `3001`), so the app needs a backend
running there:

```bash
API_PORT=3001 npm run dev     # proxy target
WEB_PORT=5173 npm run dev     # dev server port
```

`npm run dev` starts both, so the default already lines up. To point at a deployed backend
instead, change the `proxy` target in `client/vite.config.ts`. With no API reachable,
requests fail with the `NETWORK` ApiError ("Could not reach the server").

## Layout

```
client/
  index.html
  vite.config.ts
  tsconfig.json          -> extends ../tsconfig.base.json
  src/
    main.tsx App.tsx
    api/                 fetch wrapper + shared types
    components/          AppShell, Badges, ConfirmDialog, PageTitle, ScoreBreakdown
    design/              tokens.css, specimen.html
    features/            auth, find, slots, staffSlots, request, myRequests,
                         bookings, matchmaker (api/state/selectors per feature)
    pages/               Login, FindSlots, SlotDetail, SlotBookings,
                         StaffSlots, MyRequests, Matchmaker
    lib/                 format, hooks
    styles/app.css

server/
  prisma/
    schema.prisma        slots, requests, bookings, points, matchmaker
                         + Profile, Achievement, TrustedDevice,
                           TeamCall, TeamMember, TeamApplication, PendingSignup
    migrations/          init, project_matchmaker,
                         identity_portfolio_devices_teams_signup
    seed.ts              synthetic demo data, now with profiles, claims and calls
  src/
    app.ts index.ts      Fastify app and its entry point
    auth/                session, login, signup
    domain/              pure rules: allocation, attendance, requestRules, slotView,
                         matchmaker, identity, eligibility, credentials, teamsCsv, teams
    jobs/                deadlineDigest — the spreadsheet mail
    routes/              slots, slotsAdmin, requests, allocate, bookings, courses, me,
                         matchmaker, profile, achievements, devices, teams
    mail.ts              the mailer seam (no transport yet)
    storage.ts           Neon Object Storage: keys in, signed URLs out
  functions/
    digest.ts            the deadline spreadsheet, as a Neon Function
  tests/                 the suite, one file per surface

api/index.ts             the same app as one serverless function (Vercel)
neon.ts                  Neon services as code: Postgres, bucket, function, trigger
```

## Keeping in sync with `main`

File paths match `main` exactly, so the branch still diffs and merges against it:

```bash
git diff main..frontend -- client     # the new client work
git diff main..frontend -- server     # the new endpoints, tables and tests
git merge main                        # pull changes from main
```

`server/`, `api/`, `vercel.json`, `.env.example`, the CI workflow and the backend docs came
back from `main` and are extended here, not forked: the restored files are byte-identical to
`main` apart from the additions described above. The e2e suite, `evidence/`, `report/`,
`presentation/` and the evidence scripts are byte-identical to `main`, so the submission
material is intact; the e2e suite still exercises `main`'s journeys, not the new surfaces.

### Before merging into the submission branch

```bash
git diff --name-status main..frontend | awk '$1=="D"'   # must print nothing
npm ci && npm run typecheck && npm run build            # lockfile, types, bundle
npm test                                                # needs TEST_DATABASE_URL
```
