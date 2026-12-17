# OfficeHours Hub — frontend only

This branch (`frontend`) holds **only the client** of
[officehours-hub](https://github.com/mvvhmxd/officehours-hub): `client/` plus the root
configs it needs. The backend (`server/`, `api/`), e2e suite, docs, evidence, report and
presentation live on `main` and are untouched here.

## Run

```bash
npm install
npm run dev        # Vite dev server on http://localhost:5173
```

```bash
npm run build      # typecheck + production build into client/dist
npm run preview    # serve the build
npm run typecheck
```

## What changed on this branch

Everything below is new or rebuilt since the frontend was split off `main` at
`84a1771`. `main` itself is untouched.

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

## To be done in the backend

The frozen contract (`docs/CONTRACTS.md` on `main`) covers slots, requests, bookings,
points and the matchmaker — and those screens talk to it unchanged.

**Six features on this branch have no server behind them.** They read
`client/src/features/local/store.ts`, a single module that keeps them in one
`localStorage` key, and every screen using them says so on its face. That module is the
only seam: replace its exported functions with `fetch` calls and no page, component or
type above it changes.

`docs/API-ADDITIONS.md` is the full specification — every endpoint, payload, status code
and rule. In summary:

| Area | Endpoints needed | New storage |
|---|---|---|
| Identity | `GET/PUT /api/me/profile`, `GET /api/users/:id/profile`, `POST/DELETE /api/me/avatar` | `Profile` table; avatar file storage (the client holds a data URL) |
| Portfolio | `POST/PATCH/DELETE /api/me/achievements`, `GET /api/verification/queue`, `POST /api/achievements/:id/verify` | `Achievement` table with `state`, `verifiedBy`, `verifiedAt` |
| Trusted devices | `GET/POST /api/me/devices`, `DELETE /api/me/devices/:id` | `TrustedDevice` table; 90-day expiry; **409 at 2 devices** |
| Teams | `GET/POST/PATCH/DELETE /api/teams`, `POST /api/teams/:id/approve`, `POST /api/teams/:id/applications`, `POST /api/applications/:id/decision`, `GET /api/teams/:id/export` | `TeamCall`, `TeamMember`, `TeamApplication` |
| Sign-up | `POST /api/auth/signup/start`, `/verify`, `/complete` | Pending-signup records with a short-lived code and an attempt limit |
| Deadline mail | scheduled job + mailer | — |

**Four rules the server has to own, because a client cannot be trusted with them:**

1. **Editing a `verified` achievement resets it to `claimed`.** The client already does
   this; it must not be the only thing that does.
2. **Team eligibility is re-checked on apply.** The client reports eligibility to help
   the student decide — it is not a gate.
3. **Approving an application must refuse past `maxSize`.**
4. **`signup/start` always returns 202**, so the endpoint cannot be used to discover who
   has an account.

**One rule cannot be built as specified.** `minPreviousProjectMark` has no course marks
anywhere in the data model. The UI reports that rule as *unknown* rather than *failed*.
Either add marks to the model or drop the rule.

**Also still open:** the notebook asks that, after a team deadline passes, the owning
professor or TA is emailed a spreadsheet of teams, names, IDs, groups and titles. The
client ships those exact rows as a CSV download today and says plainly that the mail is
server work.

## Talking to an API

`client/src/api/client.ts` calls relative `/api/*` paths. The Vite dev server proxies
`/api` to `http://localhost:${API_PORT}` (default `3001`), so the app needs a backend
running there:

```bash
API_PORT=3001 npm run dev     # proxy target
WEB_PORT=5173 npm run dev     # dev server port
```

To point at a deployed backend instead, change the `proxy` target in
`client/vite.config.ts`. With no API reachable, requests fail with the
`NETWORK` ApiError ("Could not reach the server").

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
```

## Keeping in sync with `main`

File paths match `main` exactly, so the branch still diffs and merges against it:

```bash
git diff main..frontend -- client     # should be empty unless you changed the client
git merge main                        # pull client changes from main (re-deletes come back as conflicts you resolve by keeping the deletion)
```
