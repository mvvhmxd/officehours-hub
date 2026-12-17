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
