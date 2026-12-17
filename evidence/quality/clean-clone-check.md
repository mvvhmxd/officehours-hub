# Clean-clone dry run

- Date: 2026-12-16 23:49 +03 on macOS, Node v22.24.0, PostgreSQL 16
- Cloned commit: 4e6df83 (dependency upgrades) from https://github.com/mvvhmxd/officehours-hub into an empty folder
- Two new EMPTY databases (officehours_clean, officehours_clean_test); .env from .env.example with only the three values changed

```text
$ npm install
added 180 packages in 5s
$ npm audit
found 0 vulnerabilities
$ npm run db:migrate
Applying migration `20261215231017_init`
Applying migration `20261216182657_project_matchmaker`
The following migration(s) have been applied:
$ npm run db:seed
Seeded demo data.
$ npm test
 Test Files  10 passed (10)
      Tests  167 passed (167)
$ npm run lint

$ npm run build
✓ built in 475ms
```

API from the clone (PORT=3401): `GET /api/health` → `{"ok":true}`; login as s.ali → 200; `GET /api/slots` → 200; `GET /api/matchmaker/CSE362c/profile` → 200. Server stopped by its PID.

Result: every README step worked as written on empty databases.

Earlier dry runs: 4ac8d12 (v1.0.0 code, 167/167) and 5fbb88b (before the matchmaker, 145/145) also passed.
