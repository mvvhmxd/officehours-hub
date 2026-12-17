# Identity, portfolio, devices, teams and sign-up — the server side

The frozen contract ([CONTRACTS.md](CONTRACTS.md)) covers slots, requests, bookings, points
and the matchmaker. The handwritten brief asks for five things it does not cover:
**identity, portfolio with verification, trusted devices, team formation, and sign-up.**

This file used to be the handover describing what a server would have to do. It is now the
record of what the server **does**: every endpoint below is implemented in `server/src/` on
this branch, with the rules the client cannot be trusted with decided here.

`client/src/features/local/types.ts` is still the shape the client reads. Two field names
differ, and only two:

| Client (`localStorage`) | Server |
|---|---|
| `identity.avatarDataUrl` | `identity.avatarUrl` |
| `TeamCall.pictureDataUrl` | `pictureUrl` |

Both are data URLs today either way (see *Pictures* below), so the swap is a rename inside
`features/local/store.ts`. `PUT /api/me/profile` accepts `avatarDataUrl` as well, so a
client that has not been renamed yet still round-trips.

**What is still open** is listed at the bottom: the client still reads `localStorage`, the
mailer has no transport, and `minPreviousProjectMark` still has no course marks to read.

---

## 1. Identity — `Profile`

| Method + path | Who | Body / returns |
|---|---|---|
| `GET /api/me/profile` | authed | `{ userId, identity, student, staff, updatedAt }` |
| `PUT /api/me/profile` | authed | same shape, upsert |
| `GET /api/users/:id/profile` | authed | the public subset: no age (and no email anywhere) |
| `POST /api/me/avatar` | authed | `multipart/form-data` **or** `{ dataUrl }`; returns `{ avatarUrl }` |
| `DELETE /api/me/avatar` | authed | 204 |

```
identity: {
  displayName: string          // optional override of User.name, <= 80 chars
  avatarUrl:   string | null
  age:         number | null    // 15..99; omitted from another user's profile
  faculty:     string
  department:  string
  motivation:  string          // <= 15 words, enforced here as well as in the form
  background:  'ruled' | 'graph' | 'dotted' | 'margin' | 'ledger' | 'plain'
}
```

**Course codes are derived, not stored.** `student.enrolledCourseCodes` comes from
`Enrollment` and `staff.courseCodes` from `StaffAssignment`, so nobody awards themselves a
course by editing their own card. A `PUT` carrying those arrays is accepted and they are
ignored, which keeps the client's current payload valid. `student.achievements` is likewise
read-only here: claims have their own endpoints below.

Validation failures return `400 VALIDATION_ERROR` with `fields` keyed by path
(`identity.motivation`, `identity.age`, `student.cgpa`, …), which is what the forms already
render.

## 2. Portfolio and verification

```
Achievement: {
  id, kind: 'course' | 'hackathon' | 'project' | 'research',
  title, detail, year, evidenceUrl,
  state: 'claimed' | 'verified' | 'rejected',
  verifiedBy: string | null,   // the verifier's name
  verifiedAt: ISO | null,
  pinned: boolean              // at most 3 per student
}
```

| Method + path | Who | Notes |
|---|---|---|
| `POST /api/me/achievements` | student | always created as `claimed`; a `state` in the body is ignored |
| `PATCH /api/me/achievements/:id` | student, own | **editing a `verified` or `rejected` claim resets it to `claimed`** and clears the verifier. Pinning alone is not an edit |
| `DELETE /api/me/achievements/:id` | student, own | 404 for someone else's |
| `GET /api/verification/queue` | TA, professor | `claimed` claims by students on the caller's **own** courses |
| `POST /api/achievements/:id/verify` | TA, professor | `{ state: 'verified' \| 'rejected' }`; records who and when |

There is no `ADMIN` role in the model, so "Admin or TA" is TA and professor. A staff member
who is not assigned to any course the student is enrolled in gets `404`, not `403`: they
learn nothing about students who are not theirs. A fourth pinned claim gets `409 PIN_LIMIT`.

## 3. Trusted devices

| Method + path | Who | Notes |
|---|---|---|
| `GET /api/me/devices` | authed | `{ items, max: 2, trustDays: 90 }`; live devices only |
| `POST /api/me/devices` | authed | trusts this browser (201); **409 `DEVICE_LIMIT` at 2**; idempotent for a browser already trusted |
| `DELETE /api/me/devices/:id` | authed | 204; revoking **this** device also ends its session |

`{ id, label, trustedAt, expiresAt, isCurrent }`, `expiresAt = trustedAt + 90 days`.

Which browser is the current one is decided by `ohh_device`, an `HttpOnly` cookie the server
sets when the trust is granted and whose SHA-256 hash is what the row stores — not by
anything the client says about itself. The label is derived from the user agent for the same
reason. An expired trust is over whether or not the row is still there: it is not listed, and
it does not count against the two.

## 4. Teams

| Method + path | Who | Notes |
|---|---|---|
| `GET /api/teams` | authed | `{ items }`, filter `?kind=`; a student-raised call is hidden until listed, except from its owner and from staff |
| `POST /api/teams` | authed | staff publish immediately; a student's needs approval. The owner becomes the first member |
| `GET /api/teams/:id` | authed | a student sees only their own pitch; the owner sees every application |
| `PATCH /api/teams/:id` | owner | cannot set `maxSize` below the members already in |
| `DELETE /api/teams/:id` | owner, or staff declining a student call | |
| `POST /api/teams/:id/approve` | TA, professor | lists a student-raised call; 409 if already listed |
| `POST /api/teams/:id/applications` | student | `{ pitch }`; **eligibility is decided again here** |
| `POST /api/applications/:id/decision` | owner | `{ state: 'approved' \| 'declined' }`; approving adds a member and **refuses past `maxSize`** |
| `POST /api/teams/:id/picture` | owner | as the avatar upload |
| `GET /api/teams/:id/export` | owner | the spreadsheet, as CSV with a BOM |

Eligibility is `{ minCgpa, minYearLevel, minPreviousProjectMark }`, each nullable and each
not applied when null. `server/src/domain/eligibility.ts` decides them the same way
`client/src/features/teams/eligibility.ts` reports them, with one difference that matters: a
rule the data cannot decide is `unknown`, and **`unknown` does not block an application** —
only a decided failure does. A blocked application gets `403 NOT_ELIGIBLE` naming the rule.

Applying is also refused when the call is unlisted (`404`), past its deadline (`409 CLOSED`),
full (`409 FULL`), already applied to (`409 ALREADY_APPLIED`) or already joined
(`409 ALREADY_MEMBER`). Approving two applications into one remaining place is decided inside
a transaction, so the second gets `409 FULL` rather than a team of `maxSize + 1`.

**The deadline mail is built.** `server/src/jobs/deadlineDigest.ts` runs hourly from
`src/index.ts`: every call whose deadline has passed and whose owner has not been written to
is mailed to the owning TA or professor with `teams.csv` attached — teams, names, university
IDs, group roles and titles, the same rows `GET /api/teams/:id/export` returns and the same
rows the client downloads, from one module (`domain/teamsCsv.ts`). `digestSentAt` records
that it went, so a restart does not mail the same professor twice. What it does **not** have
is a transport: see *Still open*.

## 5. Sign-up

| Method + path | Notes |
|---|---|
| `POST /api/auth/signup/start` | `{ email, role }`; rejects malformed and personal domains (`400`), mails a 6-digit code, and **always answers 202**, so the endpoint cannot be used to discover who has an account |
| `POST /api/auth/signup/verify` | `{ email, code }`; 10-minute expiry, 5 attempts, then `429` |
| `POST /api/auth/signup/complete` | `{ email, code, universityId, password, displayName?, trustDevice? }` → `201 { user, csrfToken, deviceTrusted }`, signed in |

The ID is 4–10 digits and the password at least 10 characters with upper, lower, digit and
symbol — checked again here, in `server/src/domain/credentials.ts`, which is the same set of
rules as `client/src/features/signup/validation.ts`. Only the hash of the code is stored,
never the code. `User.universityId` is new and unique; it is what the team export prints.
With no `displayName`, the account is named from the local part of the address.

## Pictures

`POST /api/me/avatar` and `POST /api/teams/:id/picture` take either `multipart/form-data`
(one file, 1 MB) or `{ dataUrl }`.

With **Neon Object Storage** configured — the four `AWS_*` variables, which `neon env pull`
writes and a Neon Function gets injected — the bytes go into the `pictures` bucket and the
row keeps the **object key**. The API signs a one-hour GET URL on every read, so what the
client receives in `identity.avatarUrl` and `TeamCall.pictureUrl` is a URL either way. The
bucket is private: without the signature the object answers `403 AccessDenied`. Replacing a
picture writes a new key and deletes the old object only once the row points elsewhere;
`DELETE /api/me/avatar` and withdrawing a team call delete the object too.

With no credentials in the environment — a clean clone, CI, a developer who has not run
`neon env pull` — the row keeps the data URL, exactly as before. `server/src/storage.ts` is
the only module that knows the difference.

## Still open

1. **The client still reads `localStorage`.** `features/local/store.ts` is unchanged and
   remains the seam: replacing its exported functions with `fetch` calls against the
   endpoints above, deleting the `localStorage` layer and removing `components/LocalNote.tsx`
   with its five usages is the remaining client work. No page, component or type above that
   line has to change.
2. **The mailer has no transport.** `server/src/mail.ts` logs the message and keeps the last
   fifty in `outbox`; nothing reaches an inbox. Sign-up and the deadline digest run end to
   end against it — the digest's log line on Neon carries the whole spreadsheet — so what is
   missing is a transport, not a feature.
3. **`minPreviousProjectMark` still cannot be evaluated.** No course marks exist in the data
   model, so the rule reports `unknown` and never blocks. Either add marks to the model or
   drop the rule — that decision is still the owner's.
