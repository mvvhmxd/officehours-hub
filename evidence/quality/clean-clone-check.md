# Clean-clone dry run

- Date: 2026-12-16 21:50 +03 on macOS, Node v22.24.0, PostgreSQL 16
- Cloned commit: 4ac8d12 from https://github.com/mvvhmxd/officehours-hub into an empty folder
- Two new EMPTY databases (officehours_clean, officehours_clean_test); .env from .env.example with only the three values changed

```text
$ npm install
added 231 packages in 5s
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
✓ built in 290ms
```

API from the clone (PORT=3401): `GET /api/health` → `{"ok":true}`; login as s.ali → 200; `GET /api/slots` → 200; `GET /api/matchmaker/CSE362c/profile` → 200 with the seeded profile. Server stopped by its PID.

Result: every README step worked as written on empty databases.

An earlier dry run on commit 5fbb88b (before the matchmaker) also passed, with 145/145 tests.
