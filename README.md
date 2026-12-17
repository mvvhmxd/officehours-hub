# OfficeHours Hub — frontend branch, with the backend to match

This branch started as the client alone. It now carries **the backend that the new client
needs**: `server/` and `api/` are back from `main`, and the five surfaces the frontend built
against `localStorage` — identity, portfolio with verification, trusted devices, teams and
sign-up — have real endpoints, tables, rules and tests behind them.

Still only on `main`: the Playwright e2e suite, the evidence tree, the report and the
presentation. Everything else needed to run the whole app is here.

## Run

```bash
cp .env.example .env    # set DATABASE_URL and TEST_DATABASE_URL
npm install
npm run db:migrate      # apply migrations
npm run db:seed         # synthetic demo data
npm run dev             # server on :3001 and Vite on :5173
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
- **Avatars and team pictures are data URLs on the row**, capped at 1 MB, because the
  deployed server is serverless and has no writable filesystem. Both handlers return a URL,
  so object storage is a change to two handlers.

### Tested

New in `server/tests/`: `eligibility`, `credentials`, `teamsCsv`, `identityRules` (pure
rules), and `profile`, `portfolio`, `devices`, `teams`, `signup` (the endpoints, each of the
four rules above, and the deadline mail). The 22 pure tests pass. **The database-backed
tests have not been run on this branch**: no `TEST_DATABASE_URL` was reachable on the
machine it was assembled on. `npm test` with a Postgres URL runs all of them, old and new.
`npm run typecheck` is clean across server and client.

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
  tests/                 the suite, one file per surface

api/index.ts             the same app as one serverless function (Vercel)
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
`main` apart from the additions described above. The e2e suite, evidence tree, report and
presentation are still only on `main`.
