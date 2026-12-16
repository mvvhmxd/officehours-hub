# Clean-clone dry run

- Date: 2026-12-16 16:39 +03 on macOS, Node v22.24.0, PostgreSQL 16
- Cloned commit: 5fbb88b from https://github.com/mvvhmxd/officehours-hub into an empty folder
- Two new EMPTY databases (officehours_clean, officehours_clean_test); .env from .env.example with only the three values changed
- npm install: 231 packages in 8 s

```text
$ npm run db:migrate

$ npm run db:seed
Seeded demo data.

🌱  The seed command has been executed.
$ npm test
 Test Files  9 passed (9)
      Tests  145 passed (145)
$ npm run lint
> tsc --noEmit

$ npm run build
✓ built in 307ms
```

After migrate on the empty database: `_prisma_migrations` has 1 row; after seed: 10 users, 8 slots.

API from the clone (PORT=3401): `GET /api/health` → `{"ok":true}`; login as s.ali → 200 with user; `GET /api/slots` → 200 with CSE362c items. Server stopped by its PID.

Result: every README step worked as written on an empty database.
