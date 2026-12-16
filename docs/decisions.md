# Decision log

Short ADR-style records. Source of truth for behaviour is `docs/CONTRACTS.md`.

## D1. Course scope is limited to proposal journeys J1-J3

**Status:** accepted. The approved proposal describes a large system. The course assesses three journeys (browse, create with server validation and persistence, authorised update) plus quality, security and diagnosis evidence. We build J1-J3 with their scope rules, the allocation rule that J2 depends on, and the points ledger that J3 writes to. We defer dean and faculty dashboards, surveys, group sessions, appeals, notifications, staff-absence reports, the minimum weekly office-hours rule, the PWA shell, the React Native app, Redis/BullMQ and k6 load tests, and Docker Compose. Each of these adds a role, a data model or infrastructure that we could not test properly before the deadline, and none is needed to demonstrate J1-J3. A smaller system with real evidence is better than a larger one with untested claims. The deferred items are listed as Future Work in the report.

## D2. Keep the approved TypeScript / React / Fastify / PostgreSQL stack

**Status:** accepted. We considered writing the server in Rust. We rejected it because the proposal approved this stack, the defense questions will be asked against it, and the time left does not allow learning a new language and its test tooling. Shared TypeScript types and Zod schemas also reduce client/server drift.

## D3. Sessions live in PostgreSQL, with an HttpOnly SameSite cookie and a per-session CSRF token

**Status:** accepted. The cookie `ohh_session` holds a random token; the database stores only its sha256 hash, a `csrfToken` and an expiry (8 hours). The cookie is HttpOnly and SameSite=Lax, and Secure in production. Every non-GET request except login needs the `x-csrf-token` header to match. A database-backed session survives server restarts and works on serverless hosting, where in-process memory does not persist. It also lets us delete a session on logout and issue a fresh token on every login. The cost is one extra query per request, which is acceptable at this scale.

## D4. Allocation is a pure function, run on owner request or lazily after the cutoff

**Status:** accepted. `allocation.ts` takes requests, history and capacity and returns scores, allocations and waitlist positions, with no database or clock access, so the 90/80/50/30 scenario is a plain unit test. It runs when the owner calls "Allocate now" (`POST /api/slots/:id/allocate`) or on the first read of the slot after the request cutoff. Both paths use the same transaction and are idempotent through `allocatedAt`. We did not add a background worker because it needs extra infrastructure and does not run on serverless functions. The trade-off is that allocation happens at first read, not exactly at the cutoff; the result is the same because requests are closed by then.

## D5. Prisma for all database access

**Status:** accepted. Prisma sends parameterised queries, which removes string-built SQL from the code and is our main SQL-injection control. It also gives migrations and typed models. The one place we need raw SQL is `SELECT ... FOR UPDATE` on the slot row (D9); it uses tagged-template parameters, never concatenation. Search input `q` goes through Prisma filters only.

## D6. Out of scope returns 404; visible but not owned returns 403

**Status:** accepted. If a record is outside the caller's scope, the server answers 404, so the response does not reveal that it exists. If the caller may see the record but may not change it (for example a professor acting on a TA's slot), the answer is 403. This follows the proposal's J2 evidence (404 for out-of-scope slots) and J3 evidence (403 for another user). Staff assigned to a course can see (read-only) every slot of that course, so another TA of the same course gets 403 on the J3 update, as the proposal states. Staff not assigned to the course get 404.

## D7. Append-only points ledger with requested and applied delta

**Status:** accepted. `PointsEntry` rows are only inserted. Each row stores the `requestedDelta` (+1 or -3), the `appliedDelta` after the cap of 10 and floor of 0, and `balanceAfter`. This keeps the rule visible: attending at 10 points requests +1 and applies 0. The balance on `User` is a cache written in the same transaction; the ledger is the audit trail and cannot be edited through the API.

## D8. Vercel and Neon are an optional live demo; the assessed setup is local

**Status:** accepted. The graded setup is local: PostgreSQL 16, `npm install`, migrate, seed, `npm run dev`. A hosted copy on Vercel (static client plus one function) and Neon (PostgreSQL) is a convenience for the demo. The code must not depend on it, and a failure of the hosted copy must not affect the assessed setup. This is also why D4 avoids background workers.

## D9. Unique (slotId, startsAt) constraint plus a row lock against double booking

**Status:** accepted. Allocation locks the slot row with `SELECT ... FOR UPDATE` inside one transaction, so two concurrent allocations serialise. The database also enforces `@@unique([slotId, startsAt])` on `Booking`, so even if application logic had a fault, two bookings in the same appointment time cannot be stored. The lock prevents the race; the constraint is the last line of defence. A concurrency test checks the result (see report section 10.2).

## D10. Project matchmaker: small scope, pure ranking, same scope rules

**Status:** accepted. Students can publish a small project profile (1 to 5 skills from a fixed list, a short note, a "looking for a team" switch) per course and see ranked teammate suggestions. We kept it small on purpose: one table (`ProjectProfile`), three endpoints, one page. The ranking is a pure function (`rankTeammates` in `domain/matchmaker.ts`: +2 per complementary skill, +1 per shared skill with at most 2 counted, ties by name), so it is a plain unit test with no database or clock, like D4. It reuses the scope rule of D6: a student reaches only courses they are enrolled in (any group), anything else is 404, staff get 403, and suggestions never contain email or points. We did not add chat, invitations or team formation, because they need notifications, which are out of scope.
