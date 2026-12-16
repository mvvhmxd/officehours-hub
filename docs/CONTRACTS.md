# OfficeHours Hub — frozen build contract (v1)

This file is the single source of truth for every builder. Do not change it without the advisor. Scope = the approved proposal's J1–J3 only. No notifications, dashboards, deans, surveys, group sessions, appeals, Redis, PWA.

## Stack

- npm workspaces: `client/` (React 18 + TypeScript + Vite + react-router), `server/` (Node 22, Fastify 5, TypeScript, Zod, Prisma 6 → PostgreSQL 16).
- Tests: Vitest + `app.inject()` for API (server/tests), Playwright + @axe-core/playwright for e2e (e2e/).
- Root scripts: `dev`, `build`, `test`, `e2e`, `db:migrate`, `db:reset`, `db:seed`, `lint`.
- Env (`.env.example`): `DATABASE_URL`, `TEST_DATABASE_URL`, `SESSION_SECRET`, `NODE_ENV`, `CLIENT_ORIGIN`.
- Vercel: client built to `client/dist` (static), server exposed as one function `api/index.ts` that forwards to the Fastify app (`server/src/app.ts` exports `buildApp()`; `server/src/index.ts` listens locally on port 3001; Vite dev proxies `/api` → 3001).

## Data model (Prisma, `server/prisma/schema.prisma`)

- `User` id (cuid), email (unique), passwordHash, name, role `STUDENT|TA|PROFESSOR`, points Int default 10, suspendedUntil DateTime?, failedLogins Int default 0, lockedUntil DateTime?, createdAt.
- `Department` id, code (unique), name. `Course` id, code (unique), name, departmentId.
- `CourseGroup` id, name, courseId, representativeId String? (unique, → User). `@@unique([courseId, name])`.
- `Enrollment` userId + groupId (composite id). Students only.
- `StaffAssignment` userId + courseId (composite id). TAs and professors.
- `Slot` id, ownerId, courseId, groupId, mode `IN_PERSON|ONLINE`, room String?, meetingLink String?, startsAt, endsAt, appointmentMinutes Int (default 15), whatToBring String?, status `OPEN|CANCELLED`, allocatedAt DateTime?, createdAt, updatedAt. Capacity = floor((endsAt − startsAt) / appointmentMinutes).
- `Request` id, slotId, studentId, priority `RED|GREEN`, reason, isGroup Boolean default false, groupQuestions String?, status `PENDING|ALLOCATED|WAITLISTED|WITHDRAWN`, score Int, scoreBreakdown Json (array of `{rule, points}`), waitlistPosition Int?, createdAt. `@@unique([slotId, studentId])`.
- `Booking` id, requestId (unique), slotId, studentId, startsAt, endsAt, status `BOOKED|ATTENDED|NO_SHOW`, note String?, markedById String?, markedAt DateTime?. `@@unique([slotId, startsAt])` (no two bookings in the same appointment time).
- `PointsEntry` id, studentId, bookingId String?, requestedDelta Int, appliedDelta Int, reason `ATTENDED|NO_SHOW|SEMESTER_START`, balanceAfter Int, createdAt. Append-only (never updated or deleted).
- `ProjectProfile` id (cuid), userId, courseId, skills String[], note String?, lookingForTeam Boolean default true, updatedAt. `@@unique([userId, courseId])`.
- `Session` id (sha256 of the cookie token), userId, csrfToken, expiresAt, createdAt.

## Business rules (server-side, `server/src/domain/`)

- **Scope (`permissions.ts`)**: a student sees only OPEN slots of groups they are enrolled in; staff (TA or professor) see their own slots and the slots of any course they are assigned to (read-only for slots they do not own) — so another TA of the same course gets **403** on the J3 update, exactly as the proposal states; staff not assigned to the course get **404**. Anything not visible → **404** (never 403, never leak existence). Staff can act (edit/cancel/delete/allocate/mark) only on slots they **own**; a visible-but-not-owned slot → **403**.
- **Request window**: requests accepted until `startsAt − 6h` and only while `allocatedAt` is null → else 400 `REQUEST_WINDOW_CLOSED`.
- **Reason**: trimmed, no line breaks, 1–50 words (split on whitespace), sentence-ending punctuation `.?!` allowed only as the last character → else 400 `VALIDATION_ERROR` with `fields.reason`.
- **Limits (week = ISO week of slot.startsAt, statuses PENDING/ALLOCATED/WAITLISTED count)**: one personal request per student per course per week → 400 `WEEKLY_COURSE_LIMIT`; at most 2 RED requests per student per week across courses (3rd → 400 `RED_LIMIT`); group request only by the group's representative → 403 `NOT_REPRESENTATIVE`; one group request per course per week → 400 `GROUP_WEEKLY_LIMIT`; `groupQuestions` (≤150 words) allowed only when `onBehalfOfGroup` is true → 400.
- **Suspension**: `suspendedUntil > now` → 403 `SUSPENDED`.
- **Scoring (`allocation.ts`, pure)**: red +50, green +20; "previous round" = the student's most recent earlier request for the same course on a slot that has been allocated: if it was WAITLISTED → red +30 per consecutive unserved round (max +60), green +10 per round (max +20); if it was ALLOCATED → −20; representative group request +40, representative personal request +10. Score and breakdown are computed and stored at submission and recomputed at allocation. Ties → earlier `createdAt` first. **Reference scenario** (capacity 2): rep group red = 90, red unserved last round = 80, new red = 50, red served last round = 30 → first two ALLOCATED, others WAITLISTED positions 1, 2.
- **Allocation**: runs inside one transaction with `SELECT … FOR UPDATE` on the slot row, when the owner calls `POST /api/slots/:id/allocate` or lazily on the first read after the cutoff. Allocated requests get consecutive appointment times from `startsAt`; a Booking row per allocated request. Idempotent: does nothing if `allocatedAt` is set.
- **Attendance (J3)**: only the owner; booking must be BOOKED (else 409 `ALREADY_MARKED`); `now ≥ booking.endsAt` (else 400 `TOO_EARLY`). One transaction: conditional update `WHERE status = 'BOOKED'`, then a PointsEntry: attended +1 (cap 10, applied may be 0), no_show −3 (floor 0); then if balance ≤ 3 → `suspendedUntil = now + 7 days` (balance 0 → +100 years, "until restored"; restoring is out of scope).

## HTTP API (all JSON, camelCase, enums lowercase in JSON)

Errors always: `{ "error": { "code": "…", "message": "…", "fields": { … }? } }`. Codes: `VALIDATION_ERROR` 400, `REQUEST_WINDOW_CLOSED` 400, `WEEKLY_COURSE_LIMIT` 400, `RED_LIMIT` 400, `GROUP_WEEKLY_LIMIT` 400, `TOO_EARLY` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `CSRF` 403, `SUSPENDED` 403, `NOT_REPRESENTATIVE` 403, `NOT_FOUND` 404, `ALREADY_MARKED` 409, `SLOT_NOT_EMPTY` 409, `SLOT_LOCKED` 409 (edit after allocation or on a cancelled slot), `REQUEST_NOT_PENDING` 409 (withdraw a non-pending request), `ALREADY_REQUESTED` 409, `PROFILE_REQUIRED` 409 (matchmaker suggestions without an own profile), `RATE_LIMITED` 429, `INTERNAL` 500 (generic message, details only in server log).

Auth: cookie `ohh_session` (HttpOnly, SameSite=Lax, Secure in production, 8h). Every non-GET except login requires header `x-csrf-token` equal to the session's csrfToken → else 403 `CSRF`. Login: 5 failed attempts → `lockedUntil = now + 15 min` → 429 `RATE_LIMITED`.

| Method + path | Who | Success | Body / notes |
|---|---|---|---|
| GET /api/health | any | 200 `{ok:true}` | |
| POST /api/auth/login | any | 200 `{user, csrfToken}` | `{email, password}`; 401 on bad creds (generic) |
| POST /api/auth/logout | authed | 204 | |
| GET /api/auth/me | authed | 200 `{user, csrfToken}` | user = `{id,name,email,role,points,suspendedUntil}` |
| GET /api/courses | authed | 200 `[{id,code,name,groups:[{id,name}]}]` | courses in the user's scope; students get only their own groups |
| GET /api/slots | authed | 200 `{items:[SlotSummary]}` | query: `q` (staff name or course code/name), `course` (code), `mode` (online/in_person), `day` (YYYY-MM-DD), `available` (true) |
| GET /api/slots/:id | visible | 200 `SlotDetail` | 404 if not visible |
| POST /api/slots | TA/prof | 201 `SlotDetail` | `{courseId, groupId, mode, room?, meetingLink?, startsAt, endsAt, appointmentMinutes, whatToBring?}`; must be assigned to the course; online needs meetingLink, in_person needs room |
| PATCH /api/slots/:id | owner | 200 | same fields, partial; not after allocation for time fields |
| POST /api/slots/:id/cancel | owner | 200 | status → cancelled |
| DELETE /api/slots/:id | owner | 204 | 409 `SLOT_NOT_EMPTY` if any request exists |
| POST /api/slots/:id/allocate | owner | 200 `{allocated:n, waitlisted:m}` | |
| POST /api/requests | student | 201 `RequestView` | `{slotId, priority:"red"|"green", reason, onBehalfOfGroup?, groupQuestions?}`; 409 `ALREADY_REQUESTED` for same slot |
| GET /api/requests/mine | student | 200 `{items:[RequestView]}` | |
| DELETE /api/requests/:id | own, pending | 204 | status → withdrawn |
| GET /api/slots/:id/bookings | owner | 200 `{bookings:[…], waitlist:[…]}` | bookings by score desc, include student name, priority, reason, isGroup |
| PATCH /api/bookings/:id/status | owner | 200 `BookingView` | `{status:"attended"|"no_show", note?}` |
| GET /api/me/points | student | 200 `{balance, suspendedUntil, history:[…]}` | |
| GET /api/matchmaker/:courseCode/profile | student | 200 profile or `null` | 404 if not enrolled in the course |
| PUT /api/matchmaker/:courseCode/profile | student | 200 profile (upsert) | `{skills: 1..5 unique of the fixed SKILLS list, note?: ≤30 words, no line breaks, lookingForTeam: boolean}`, strict |
| GET /api/matchmaker/:courseCode/suggestions | student | 200 `{items:[{student:{id,name}, skills, note, score, breakdown}]}` | same-course students with `lookingForTeam`; 409 `PROFILE_REQUIRED`; never email or points |

`SlotSummary` = `{id, owner:{id, name, role}, course:{code,name}, group:{id, name}, startsAt, endsAt, mode, room, whatToBring, capacity, remaining, requested, requestDeadline, allocated}` — **never** `meetingLink`. `SlotDetail` = summary + `meetingLink` only for the owner or a student with a BOOKED booking on an online slot. `RequestView` = `{id, slot:SlotSummary, priority, reason, isGroup, status, score, scoreBreakdown, waitlistPosition, booking: {startsAt, endsAt, status, meetingLink?} | null, createdAt}`.

## Seed (`server/prisma/seed.ts`, synthetic, times relative to now)

Password for every demo account: `Demo!2026` (demo value only). Domain `@demo.msa.test`.
- Departments CSE, LANG. Courses CSE362c Web Design Concepts, CSE341 Databases (CSE); LANG101 Academic English (LANG). Groups CSE362c-A, CSE362c-B, CSE341-A, LANG101-A.
- Staff: `ta.hana` (TA, CSE362c), `ta.karim` (TA, CSE362c — the "other TA"), `prof.nadia` (Professor, CSE362c + CSE341), `ta.lina` (TA, LANG101).
- Students (CSE362c-A unless noted): `s.ali` (representative of CSE362c-A), `s.mona`, `s.omar`, `s.sara`, `s.youssef` (suspended, 3 points), `s.layla` (LANG101-A only).
- Slots: several future OPEN CSE362c-A slots over the next 5 days by ta.hana / prof.nadia, mixed online/in-person; one LANG101 slot (scope proof); one past slot by ta.hana with BOOKED bookings for s.mona and s.omar (J3 demo); an "allocation scenario" slot by ta.hana with capacity 2 and prior-round history that produces scores 90/80/50/30.

## Client routes

`/login`, `/find` (J1), `/slots/:id` (detail + J2 form), `/my-requests` (J2 result, waitlist, points), `/matchmaker` (students: project profile + suggested teammates), `/staff/slots` (staff list + create/edit/cancel/delete), `/staff/slots/:id/bookings` (J3). Feature modules with `useReducer` state, one `api/client.ts` (adds CSRF header, maps error shape), derived values computed from state.
