# Setup check

Date: 2026-12-16. Machine: macOS, Node v22.24.0, npm 10.9.9, PostgreSQL 16 (Homebrew). Database: `officehours_docs` (existing, empty of other agents' use). API on port 3301, client on port 5373, so no clash with other runs.

Environment variables were passed on the command line, which overrides `.env`:

```
export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/opt/postgresql@16/bin:$PATH"
export DATABASE_URL=postgresql://balash@localhost:5432/officehours_docs
```

## Steps and results

| README step | Command | Result |
|---|---|---|
| install | `npm install` | Not re-run in this check; `node_modules` was already present from the build. |
| create databases | `createdb ...` | Not re-run; `officehours_docs` already existed (`psql -h localhost -l` listed it). |
| migrate | `npm run db:migrate` | Exit 0. Output: `Datasource "db": PostgreSQL database "officehours_docs", schema "public" at "localhost:5432"` then `Already in sync, no schema change or pending migration was found.` Then `Generated Prisma Client (v6.19.3)`. |
| migrate (deploy form) | `npx prisma migrate deploy --schema server/prisma/schema.prisma` | `1 migration found in prisma/migrations` / `No pending migrations to apply.` |
| seed | `npm run db:seed` | Exit 0 (run four times): `Seeded demo data.` |
| API | `PORT=3301 npm run dev -w server` | Listens on port 3301. |
| client | `API_PORT=3301 WEB_PORT=5373 npm run dev -w client` | Vite listens on `http://localhost:5373/`. |

Limits of this check:

- The migration was **not** tested on an empty database. `npm run db:reset` is blocked for AI agents by a Prisma safety guard that asks for the user's explicit consent, and the only database we may use already had the migration applied. A fresh-database migrate was therefore not run here; CI applies the same migration to an empty Postgres 16 with `prisma migrate deploy` on every push.
- `npm run dev` (the combined script) was not run; the two parts were started separately on the check ports, as the task specified.
- No browser was used; the client was checked only by requesting `/` and by proxying API calls.

## Health, login, and a proxied API call

```
$ curl -s localhost:3301/api/health
{"ok":true}

$ curl -s -c jar -H "content-type: application/json" -d {email,password} localhost:3301/api/auth/login
{"user":{"id":"cmxq64nte000dy4nwoyv11huc","name":"Mona Ezzat","email":"s.mona@demo.msa.test","role":"student","points":10,"suspendedUntil":null},"csrfToken":"a039ad028db124ca6aa641d1fe364fbd632e4e6ed72db541"}

$ curl -s -b jar localhost:5373/api/slots        # through the Vite proxy on 5373
{"items":[{"id":"cmxq64ntk000ry4nw9ukec767","owner":{"id":"cmxq64ntb0008y4nwwfa6k97x","name":"Hana Mostafa","role":"ta"},"course":{"code":"CSE362c","name":"Web Design Concepts"},"group":{"id":"cmxq64ntg000jy4nw140s5tct","name":"CSE362c-A"},"startsAt":"2026-12-17T08:00:00.000Z","endsAt":"2026-12-17T09:00:00.000Z","mode":"online","room":null,"whatToBring":"Your wireframe draft.","capacity":4,"remaining":4,"requested":0,"requestDeadline":"2026-12-17T02:00:00.000Z","allocated":false},{"id":"cmxq64ntu001jy4nwaloilguc", ... (output cut to 700 characters)
HTTP 200

$ curl -s -i localhost:5373/ | head -4
HTTP/1.1 200 OK
Vary: Origin
Content-Type: text/html
Cache-Control: no-cache
```

The Vite proxy on 5373 forwarded the session cookie and returned the student's slots (5 items for `s.ali` in an earlier run of the same seed).

## Problems found and fixed in the README

- The server reads `server/.env` (its working directory is `server/`), while the test runner reads the root `.env`. The README now copies `.env.example` to both places.
- `e2e/env.ts` hard-codes the e2e database URL with the developer's PostgreSQL user, and the e2e setup does not migrate that database. The README says to edit the user name and migrate once. Not run in this check.

## Stopped

Both servers were stopped by the PID listening on ports 3301 and 5373 (no `pkill`). `lsof` showed nothing listening on either port afterwards.
