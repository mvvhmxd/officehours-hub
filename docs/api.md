# API reference

Written from the route files in `server/src/` and checked by calling a running server (seeded database, 2026-12-16). Examples are real responses; ids, timestamps and the CSRF token differ on every run. Where the code differs from [CONTRACTS.md](CONTRACTS.md) it is noted under "Differences from the contract".

Statements taken from the code but **not** run against the server: cancelling a slot twice, allocating a cancelled slot, the link/room dropping on mode mismatch, the unique-key race behind `ALREADY_REQUESTED`, `RED_LIMIT`, `INTERNAL`, and the list of Fastify client errors. Everything else below was run.

Base path: `/api`. All bodies are JSON, field names camelCase, enum values lowercase in JSON. In development the Vite client proxies `/api` to the server (port 3001 by default).

## Authentication, cookie and CSRF

- `POST /api/auth/login` sets the cookie `ohh_session`: a random 64-character hex token, `HttpOnly; SameSite=Lax; Path=/; Max-Age=28800` (8 hours), and `Secure` when `NODE_ENV=production`. The database stores only the SHA-256 hash of the token.
- The login response also returns `csrfToken`. `GET /api/auth/me` returns the same token again.
- Every request that is not `GET`, `HEAD` or `OPTIONS` must send the header `x-csrf-token: <csrfToken>`, except `POST /api/auth/login`. A missing or wrong token on a signed-in session gives `403 CSRF`. The check runs before the route handler, so a bad token is reported before validation errors or permission errors.
- With no valid session the CSRF check is skipped and the route answers `401 UNAUTHENTICATED`.
- Logout deletes the session row and clears the cookie.

Example with curl:

```bash
curl -s -c jar -H 'content-type: application/json' \
  -d '{"email":"s.mona@demo.msa.test","password":"Demo!2026"}' localhost:3001/api/auth/login
curl -s -b jar -X POST -H "x-csrf-token: $TOKEN" -H 'content-type: application/json' \
  -d '{"slotId":"...","priority":"green","reason":"I need help with my layout."}' localhost:3001/api/requests
```

## Error format

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Please check the highlighted fields.", "fields": { "reason": "The reason must be at most 50 words." } } }
```

`fields` appears only for validation errors. A Zod error on a body or query uses the field name as key; an unknown body key is reported under `_`. Unknown routes return `404 NOT_FOUND` in the same shape. Malformed JSON and other Fastify client errors return `400 VALIDATION_ERROR` with message `Invalid request.`. An unexpected failure returns `500 INTERNAL` with the message `Something went wrong.`; details go only to the server log.

### Error codes

| Code | Status | Trigger |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Body or query fails its schema; bad reason or group questions; invalid slot fields; malformed JSON; allocating a cancelled slot. |
| `REQUEST_WINDOW_CLOSED` | 400 | Request for a slot that is already allocated or starts in 6 hours or less. |
| `WEEKLY_COURSE_LIMIT` | 400 | Second personal request for the same course in the ISO week of the slot (PENDING, ALLOCATED and WAITLISTED count). |
| `GROUP_WEEKLY_LIMIT` | 400 | Second group request for the same course in that week. |
| `RED_LIMIT` | 400 | Third red request in that week (across courses). Not reproduced with the seed data, which has one course per student. |
| `TOO_EARLY` | 400 | Marking attendance before the booking's `endsAt`. |
| `UNAUTHENTICATED` | 401 | No valid session ("Please sign in."), or wrong email or password at login ("Incorrect email or password."; identical for unknown emails). |
| `FORBIDDEN` | 403 | Wrong role; staff acting on a slot they can see but do not own; staff creating a slot for a course they are not assigned to. |
| `CSRF` | 403 | Missing or wrong `x-csrf-token` on a signed-in non-GET request. |
| `SUSPENDED` | 403 | Student with `suspendedUntil` in the future sends a request. |
| `NOT_REPRESENTATIVE` | 403 | `onBehalfOfGroup: true` by a student who is not the group's representative. |
| `NOT_FOUND` | 404 | Unknown route; slot not visible to the caller (never 403, so existence is not revealed); request not owned by the caller; booking id unknown. |
| `ALREADY_MARKED` | 409 | Booking is not in `booked` status. |
| `SLOT_NOT_EMPTY` | 409 | Deleting a slot that has any request (including withdrawn ones). |
| `SLOT_LOCKED` | 409 | Changing times or appointment length after allocation, or any edit of a cancelled slot. |
| `REQUEST_NOT_PENDING` | 409 | Withdrawing a request that is not pending. |
| `ALREADY_REQUESTED` | 409 | A non-withdrawn request by this student already exists for the slot (also on a database unique-key race). |
| `RATE_LIMITED` | 429 | Account is locked after 5 failed logins; lasts 15 minutes. |
| `INTERNAL` | 500 | Unexpected server error. |

## Endpoints

Roles: "any" needs no session; "authed" needs a session; "student" and "staff" (TA or professor) are checked from the session.

### GET /api/health
Any. `200 {"ok":true}`.

### POST /api/auth/login
Any, no CSRF header. Body (strict not enforced; extra keys are ignored):

| Field | Type | Constraint |
|---|---|---|
| `email` | string | trimmed, 1-200 chars; lowercased before lookup |
| `password` | string | 1-200 chars |

Success `200`, with `Set-Cookie: ohh_session=...; Max-Age=28800; Path=/; HttpOnly; SameSite=Lax`:

```json
{"user":{"id":"cmxq64nte000dy4nwoyv11huc","name":"Mona Ezzat","email":"s.mona@demo.msa.test","role":"student","points":10,"suspendedUntil":null},"csrfToken":"a039ad028db124ca6aa641d1fe364fbd632e4e6ed72db541"}
```

Errors: 400 `VALIDATION_ERROR` (for example `{"fields":{"password":"Required"}}` when the password is missing); 401 `UNAUTHENTICATED`; 429 `RATE_LIMITED`. The 5th wrong password returns 401 and sets the lock; the 6th attempt returns `429 {"error":{"code":"RATE_LIMITED","message":"Too many failed attempts. Try again in 15 minutes."}}`, even with the correct password. A successful login resets the counter.

### POST /api/auth/logout
Authed, CSRF. `204` with no body and a cookie-clearing `Set-Cookie`. Afterwards `GET /api/auth/me` returns `401 {"error":{"code":"UNAUTHENTICATED","message":"Please sign in."}}`.

### GET /api/auth/me
Authed. `200` with `{user, csrfToken}`, `user` = `{id, name, email, role, points, suspendedUntil}` where `role` is `student`, `ta` or `professor`.

### GET /api/courses
Authed. Students get courses of their enrolled groups, with only those groups; staff get their assigned courses with all groups.

```json
[{"id":"cmxq62vx40003y4dek5yckn8p","code":"CSE362c","name":"Web Design Concepts","groups":[{"id":"cmxq62vxa000jy4devx3w5w49","name":"CSE362c-A"}]}]
```

### GET /api/slots
Authed. Returns `{items: SlotSummary[]}`, at most 200, ordered by `startsAt`. Students see only OPEN slots of their enrolled groups that start in the future. Staff see their own slots and all slots of their assigned courses, including past and cancelled ones. Slots that are due (start within 6 hours, not yet allocated) are allocated before the list is built.

Query parameters (unknown parameters are ignored; invalid values give 400):

| Param | Constraint | Effect |
|---|---|---|
| `q` | trimmed, max 100 | case-insensitive match on owner name, course code or course name |
| `course` | max 32 | course code, case-insensitive exact |
| `mode` | `online` or `in_person` | filter |
| `day` | `YYYY-MM-DD`, real date | UTC calendar day of `startsAt` |
| `available` | `true` or `false` | `true`: OPEN, not allocated, starts more than 6 hours from now. `false` has no effect. |

Success example (`GET /api/slots?mode=online&available=true&q=hana`, as `s.ali`):

```json
{"items":[{"id":"cmxq62vxd000ry4der6hiwhh3","owner":{"id":"cmxq62vx50008y4dezp37rnqb","name":"Hana Mostafa","role":"ta"},"course":{"code":"CSE362c","name":"Web Design Concepts"},"group":{"id":"cmxq62vxa000jy4devx3w5w49","name":"CSE362c-A"},"startsAt":"2026-12-17T08:00:00.000Z","endsAt":"2026-12-17T09:00:00.000Z","mode":"online","room":null,"whatToBring":"Your wireframe draft.","capacity":4,"remaining":4,"requested":0,"requestDeadline":"2026-12-17T02:00:00.000Z","allocated":false}]}
```

`remaining` = capacity minus bookings made (allocated), so it does not drop while requests are only pending; `requested` is the number of non-withdrawn requests. `meetingLink` is never in a summary.

Error: `GET /api/slots?day=2026-13-99` gives `400 {"error":{"code":"VALIDATION_ERROR","message":"Please check the highlighted fields.","fields":{"day":"Invalid date"}}}`.

### GET /api/slots/:id
Authed. A visible slot returns the summary, plus `meetingLink` when the slot is online and the caller is the owner or a student with a `booked` booking. The slot is allocated first if it is due. Not visible or unknown id: `404 {"error":{"code":"NOT_FOUND","message":"Slot not found."}}`.

Example for a student with an allocated booking on an online slot:

```json
{"id":"cmxq63xam000xy4aiiwrssqkq","owner":{"id":"cmxq63xag000ay4aivxv1ixje","name":"Prof. Nadia Fouad","role":"professor"},"course":{"code":"CSE362c","name":"Web Design Concepts"},"group":{"id":"cmxq63xai000jy4aiu3vivywd","name":"CSE362c-A"},"startsAt":"2026-12-21T11:00:00.000Z","endsAt":"2026-12-21T12:00:00.000Z","mode":"online","room":null,"whatToBring":null,"capacity":4,"remaining":3,"requested":1,"requestDeadline":"2026-12-21T05:00:00.000Z","allocated":true,"meetingLink":"https://meet.demo.msa.test/nadia-office-hours"}
```

### POST /api/slots
Staff, CSRF. Strict body (unknown keys give 400 with `fields._`):

| Field | Type | Constraint |
|---|---|---|
| `courseId` | string | required; caller must be assigned to the course (else 403 `FORBIDDEN`, "You are not assigned to this course.") |
| `groupId` | string | required; must belong to the course (else 400 with `fields.groupId`) |
| `mode` | `online` or `in_person` | required |
| `room` | string or null | max 80; required for `in_person` |
| `meetingLink` | string or null | max 300; required for `online`; must be a valid `https` URL |
| `startsAt`, `endsAt` | date-time string | required; `endsAt` after `startsAt`; `startsAt` in the future |
| `appointmentMinutes` | integer | required, 5-120; slot must fit at least one appointment |
| `whatToBring` | string or null | max 300 |

Success `201`:

```json
{"id":"cmxq62y1w0001y4exkv6wbzwd","owner":{"name":"Hana Mostafa","role":"ta"},"course":{"code":"CSE362c","name":"Web Design Concepts"},"group":{"name":"CSE362c-A"},"startsAt":"2027-01-20T10:00:00.000Z","endsAt":"2027-01-20T11:00:00.000Z","mode":"in_person","room":"C3.300","whatToBring":"Laptop","capacity":4,"remaining":4,"requestDeadline":"2027-01-20T04:00:00.000Z","allocated":false,"status":"open","appointmentMinutes":15,"meetingLink":null}
```

Validation example (online slot without link, end before start, start in the past): `400` with `"fields":{"meetingLink":"An online slot needs a meeting link.","endsAt":"End time must be after the start time.","startsAt":"Start time must be in the future."}`. A student calling this route gets `403 FORBIDDEN` ("You are not allowed to do this."); a TA of another course gets `403 FORBIDDEN` ("You are not assigned to this course.").

### PATCH /api/slots/:id
Staff owner, CSRF. Same fields as the create body except `courseId` and `groupId`, all optional, strict (a `status` key is rejected with 400). Not visible: 404. Visible but not owned: 403 `FORBIDDEN` ("You can only manage your own slots."). Changing `startsAt`, `endsAt` or `appointmentMinutes` after allocation: `409 SLOT_LOCKED` ("Times cannot be changed after allocation."). Editing a cancelled slot: `409 SLOT_LOCKED` ("A cancelled slot cannot be edited."). The future-start check applies only when `startsAt` is in the body. Success `200` returns the same shape as the create response; the room is cleared for online slots and the link for in-person slots.

### POST /api/slots/:id/cancel
Staff owner, CSRF, no body. `200` returns the slot with `"status":"cancelled"`. Same 404 and 403 rules as PATCH. Cancelling an already cancelled slot is accepted again (no error). Cancelling does not touch existing requests or bookings.

### DELETE /api/slots/:id
Staff owner, CSRF. `204`. `409 SLOT_NOT_EMPTY` ("This slot has requests and cannot be deleted. Cancel it instead.") when any request exists, including withdrawn ones.

### POST /api/slots/:id/allocate
Staff owner, CSRF, no body. Allocates in one transaction with a row lock on the slot. `200 {"allocated":2,"waitlisted":2}`. Calling it again returns the stored counts without changing anything. A cancelled slot gives `400 VALIDATION_ERROR`. The route does not check the request window, so the owner can allocate before the cutoff; requests are closed afterwards.

Example (allocation scenario slot, capacity 2, four pending requests): `{"allocated":2,"waitlisted":2}`.

### POST /api/requests
Student, CSRF. Strict body:

| Field | Type | Constraint |
|---|---|---|
| `slotId` | string | required, 1-64; slot must be visible (else 404) |
| `priority` | `red` or `green` | required |
| `reason` | string | max 2000 raw; after trimming: 1-50 words, one line, `. ? !` only as the last character |
| `onBehalfOfGroup` | boolean | optional; representative only (403 `NOT_REPRESENTATIVE`) |
| `groupQuestions` | string | optional, max 3000 raw, at most 150 words, only with `onBehalfOfGroup: true` (else 400 with `fields.groupQuestions`) |

Checks run in this order inside a transaction: suspension, request window, duplicate for the slot, representative, group or personal weekly limit, red limit. Score and breakdown are computed on the server. Re-requesting a slot after withdrawing revives the same row (same `id`, new `createdAt`).

Success `201`:

```json
{"id":"cmxq63ylo0001y4c2jdkqhae3","slot":{"id":"cmxq63xam000xy4aiiwrssqkq","owner":{"id":"cmxq63xag000ay4aivxv1ixje","name":"Prof. Nadia Fouad","role":"professor"},"course":{"code":"CSE362c","name":"Web Design Concepts"},"group":{"id":"cmxq63xai000jy4aiu3vivywd","name":"CSE362c-A"},"startsAt":"2026-12-21T11:00:00.000Z","endsAt":"2026-12-21T12:00:00.000Z","mode":"online","room":null,"whatToBring":null,"capacity":4,"remaining":4,"requested":1,"requestDeadline":"2026-12-21T05:00:00.000Z","allocated":false},"priority":"green","reason":"I would like feedback on my navigation layout.","isGroup":false,"groupQuestions":null,"status":"pending","score":20,"scoreBreakdown":[{"rule":"Green priority","points":20}],"waitlistPosition":null,"booking":null,"createdAt":"2026-12-16T13:30:10.284Z"}
```

Errors seen in testing: 400 `VALIDATION_ERROR` for `{"priority":"blue","score":99}` (`fields.priority`, `fields._`: "Unrecognized key(s) in object: 'score'"), for "Two sentences. Here." (`fields.reason`: "Use a single sentence: . ? ! may only appear at the very end."), for 51 words (`fields.reason`: "The reason must be at most 50 words."); 400 `REQUEST_WINDOW_CLOSED` for a slot starting in 3 hours; 400 `WEEKLY_COURSE_LIMIT` and `GROUP_WEEKLY_LIMIT`; 403 `NOT_REPRESENTATIVE`; 403 `SUSPENDED` (`s.youssef`); 403 `FORBIDDEN` (staff caller); 404 for a slot of another group (`s.layla` on a CSE slot); 409 `ALREADY_REQUESTED`; 403 `CSRF`.

### GET /api/requests/mine
Student. Returns `{items: RequestView[]}`, newest first. Pending requests whose slot is past the cutoff are allocated first. `RequestView` fields: `id, slot (SlotSummary), priority, reason, isGroup, groupQuestions, status (pending|allocated|waitlisted|withdrawn), score, scoreBreakdown [{rule, points}], waitlistPosition, booking, createdAt`. `booking` is null or `{startsAt, endsAt, status, meetingLink?}`; `meetingLink` is present only for online slots with a `booked` booking.

Example after allocation (online slot):

```json
{"id":"cmxq63ylo0001y4c2jdkqhae3","status":"allocated","score":20,"scoreBreakdown":[{"rule":"Green priority","points":20}],"waitlistPosition":null,"booking":{"startsAt":"2026-12-21T11:00:00.000Z","endsAt":"2026-12-21T11:15:00.000Z","status":"booked","meetingLink":"https://meet.demo.msa.test/nadia-office-hours"}}
```

(Other fields as in the create example; shortened here.) A score breakdown with history looks like `[{"rule":"Red priority","points":50},{"rule":"Not served in 1 previous round (red)","points":30}]`.

### DELETE /api/requests/:id
Student, CSRF. Withdraws the caller's own pending request: `204`. Another student's or unknown id: `404 NOT_FOUND` ("Request not found."). A request that is not pending (allocated, waitlisted, already withdrawn): `409 REQUEST_NOT_PENDING` ("Only pending requests can be withdrawn.").

### GET /api/slots/:id/bookings
Staff owner. `{bookings, waitlist}`. Not visible: 404; visible, not owner: 403; student: 403. Bookings are sorted by score descending, then request creation time.

```json
{"bookings":[{"id":"cmxq62y4j0003y4exgqwsadsz","requestId":"cmxq62vxj001ly4deuuf0s0jb","student":{"id":"cmxq62vx8000cy4dethg1yuv2","name":"Ali Hassan"},"priority":"red","reason":"I am stuck on responsive layout decisions.","isGroup":true,"groupQuestions":"How should we split the navigation work between us?","score":90,"status":"booked","note":null,"startsAt":"2026-12-18T07:00:00.000Z","endsAt":"2026-12-18T07:15:00.000Z","markedAt":null}],"waitlist":[{"requestId":"cmxq62vxj001ry4dewjazrcsn","student":{"id":"cmxq62vx9000fy4dequf3wle0","name":"Sara Nabil"},"priority":"red","reason":"I am stuck on responsive layout decisions.","isGroup":false,"groupQuestions":null,"score":50,"position":1}]}
```

(Second booking, Mona with score 80, and second waitlist entry, Omar with score 30 at position 2, omitted for length; the scores 90, 80, 50, 30 match the reference scenario.)

### PATCH /api/bookings/:id/status
Staff owner of the booking's slot, CSRF. Strict body: `status` (`attended` or `no_show`, required), `note` (string, max 500, optional). Order of checks: booking exists (404), slot visible (404), caller owns it (403), booking is `booked` (409 `ALREADY_MARKED`), now is at or after `endsAt` (400 `TOO_EARLY`). Then, in one transaction, the booking is updated, a points ledger entry is appended, and the balance and suspension are updated.

Success `200` (student already at 10 points, so applied 0):

```json
{"id":"cmxq62vxg0017y4de24cf9bo5","slotId":"cmxq62vxf0011y4deqjwrra7w","requestId":"cmxq62vxf0013y4deatsc983c","studentId":"cmxq62vx9000dy4deu51wb5mz","startsAt":"2026-12-13T07:00:00.000Z","endsAt":"2026-12-13T07:15:00.000Z","status":"attended","note":null,"markedAt":"2026-12-16T13:29:23.154Z","pointsApplied":0,"balanceAfter":10}
```

Errors seen: 400 `VALIDATION_ERROR` for `{"status":"present"}` and for an extra key like `appliedDelta`; 400 `TOO_EARLY`; 403 `FORBIDDEN` for a student and for `ta.karim` (same course, not owner); 404 for `ta.lina` (other course) and for an unknown booking id; 409 `ALREADY_MARKED` on a second mark.

### GET /api/me/points
Student only (staff get 403 `FORBIDDEN`). Newest entry first.

```json
{"balance":10,"suspendedUntil":null,"history":[{"id":"cmxq62y8k0007y4excjvb42os","reason":"attended","requestedDelta":1,"appliedDelta":0,"balanceAfter":10,"bookingId":"cmxq62vxg0017y4de24cf9bo5","createdAt":"2026-12-16T13:29:23.157Z"},{"id":"cmxq62vxk001vy4dezpb6ve2n","reason":"semester_start","requestedDelta":10,"appliedDelta":10,"balanceAfter":10,"bookingId":null,"createdAt":"2026-11-16T13:29:20.151Z"}]}
```

### Project matchmaker (student only)
Staff get 403 `FORBIDDEN`; a course the student is not enrolled in (any group) gets 404 `NOT_FOUND`. Skills come from a fixed list: `frontend, backend, database, ui_design, testing, security, devops, documentation`.

- `GET /api/matchmaker/:courseCode/profile` returns the caller's profile or `null`.
- `PUT /api/matchmaker/:courseCode/profile` with `{skills, note?, lookingForTeam}` upserts and returns the profile (200). `skills` has 1 to 5 unique entries, `note` is at most 30 words with no line breaks, extra keys are rejected. Bad input gives 400 `VALIDATION_ERROR` with `fields` (`skills`, `note`, `lookingForTeam`) and stores nothing.
- `GET /api/matchmaker/:courseCode/suggestions` returns `{items:[{student:{id,name}, skills, note, score, breakdown}]}`: other students of the same course with a profile and `lookingForTeam=true`, best match first. Score is +2 per skill they have that you lack, +1 per shared skill (at most 2 counted); ties by name. No email or points are returned. 409 `PROFILE_REQUIRED` if the caller has no profile yet.

## Identity, portfolio, devices, teams and sign-up

Added on this branch for the five surfaces the frozen contract does not cover.
[API-ADDITIONS.md](API-ADDITIONS.md) is the full specification; this is the short list.
Unlike the sections above, **these were not checked against a running server.** They are
written from the route files, and `server/tests/` covers them, but no test database was
reachable on the machine this branch was assembled on, so neither the suite nor curl has
been run against them. Treat the statuses below as what the code does, not as observed
responses.

| Method + path | Who | Answers |
|---|---|---|
| `GET /api/me/profile` | authed | `{ userId, identity, student, staff, updatedAt }` |
| `PUT /api/me/profile` | authed | the stored profile; 400 with `fields` keyed by path |
| `GET /api/users/:id/profile` | authed | the same shape without `age`; 404 for an unknown id |
| `POST /api/me/avatar` | authed | `{ avatarUrl }`; multipart or `{ dataUrl }`, 1 MB |
| `DELETE /api/me/avatar` | authed | 204 |
| `POST /api/me/achievements` | student | 201, always `state: "claimed"` |
| `PATCH /api/me/achievements/:id` | student, own | 200; editing a decided claim resets it to `claimed`; 409 `PIN_LIMIT` past three pinned |
| `DELETE /api/me/achievements/:id` | student, own | 204; 404 for another student's |
| `GET /api/verification/queue` | TA, professor | `{ items }` for the caller's own courses; 403 for a student |
| `POST /api/achievements/:id/verify` | TA, professor | 200; 404 when the student is not on the caller's courses |
| `GET /api/me/devices` | authed | `{ items, max: 2, trustDays: 90 }` |
| `POST /api/me/devices` | authed | 201; 409 `DEVICE_LIMIT` at two |
| `DELETE /api/me/devices/:id` | authed | 204; also ends the session when it is this device |
| `GET /api/teams` | authed | `{ items }`, `?kind=` filter; 400 on an unknown kind |
| `POST /api/teams` | authed | 201; `needsStaffApproval` true for a student |
| `GET /api/teams/:id` | authed | 404 while a student call is unlisted |
| `PATCH` / `DELETE /api/teams/:id` | owner (DELETE also staff, declining) | 200 / 204; 403 otherwise |
| `POST /api/teams/:id/approve` | TA, professor | 200; 409 `ALREADY_LISTED` |
| `POST /api/teams/:id/applications` | student | 201; 403 `NOT_ELIGIBLE`, 409 `CLOSED` / `FULL` / `ALREADY_APPLIED` / `ALREADY_MEMBER` |
| `POST /api/applications/:id/decision` | owner | 200; 409 `FULL` past `maxSize`, 409 `ALREADY_DECIDED` |
| `POST /api/teams/:id/picture` | owner | `{ pictureUrl }` |
| `GET /api/teams/:id/export` | owner | `text/csv;charset=utf-8` with a BOM |
| `POST /api/auth/signup/start` | anyone | **always 202**; 400 for a malformed or personal address |
| `POST /api/auth/signup/verify` | anyone | 200; 400 `BAD_CODE`, 429 after five tries |
| `POST /api/auth/signup/complete` | anyone | 201 `{ user, csrfToken, deviceTrusted }`, signed in; 409 `NOT_VERIFIED` before the code is confirmed |

New error codes: `PIN_LIMIT`, `DEVICE_LIMIT`, `NOT_ELIGIBLE`, `NOT_LISTED`, `CLOSED`,
`FULL`, `ALREADY_APPLIED`, `ALREADY_MEMBER`, `ALREADY_DECIDED`, `ALREADY_LISTED`,
`TEAM_TOO_SMALL`, `BAD_CODE`, `NOT_VERIFIED`, `EMAIL_TAKEN`, `TOO_LARGE`.

Sign-up and the avatar upload are the only new routes that do not need a session. The CSRF
rule is unchanged: with no valid session the check is skipped, so the three `signup` routes
are reachable; a signed-in caller must still send `x-csrf-token`. `ohh_device` is a second
`HttpOnly` cookie, set only by a successful device trust, `Max-Age` 90 days.

## Differences from the contract

- `POST /api/slots`, `PATCH`, `POST /cancel` return a slot detail with `status` (`open` or `cancelled`), `appointmentMinutes` and `meetingLink` (null for in-person), and **without** `owner.id`, `group.id` and `requested`. The contract lists a full `SlotDetail`. The `GET` routes return the full summary (with ids and `requested`) and no `status` or `appointmentMinutes`. The client needs to take this into account.
- `GET /api/slots` accepts `available=false` but does nothing with it.
- `q` is matched with a "contains" filter; `%` and `_` are not escaped, so `q=%` returns every visible slot. This is a filter quirk, not an injection (queries are parameterised).
- A slot detail for a **staff** user always includes `meetingLink` for the owner only; for a staff non-owner the link is hidden, as for students.
- `PATCH /api/slots/:id` on an online slot silently drops a `room` value (and on an in-person slot a `meetingLink`) instead of rejecting it.
- Cancelling a slot twice returns 200 both times.
- `POST /api/slots/:id/allocate` can be called before the request cutoff; the contract says the owner may call it at any time, but requests are then closed for that slot.
- The suspension threshold is `balanceAfter <= 3`; at balance 0 `suspendedUntil` is set 100 years ahead (see [known-issues.md](known-issues.md)).
- Everything else (paths, roles, status codes, error codes, cookie and CSRF rules) matches the contract in the cases we ran.
