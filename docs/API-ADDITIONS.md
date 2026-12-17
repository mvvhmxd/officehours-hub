# API additions the client is already built against

The frozen contract (`docs/CONTRACTS.md` on `main`) covers slots, requests, bookings,
points and the matchmaker. The handwritten brief asks for five things it does not cover:
**identity, portfolio with verification, trusted devices, team formation, and sign-up.**

Those surfaces are built and working in the client. They read and write
`client/src/features/local/store.ts`, which keeps everything in this browser under one
`localStorage` key and is the only module that knows the data is not server truth. Every
screen that uses it says so on its face.

This file is the handover: implement these endpoints and the client changes in one place.
`client/src/features/local/types.ts` is the TypeScript shape of every payload below.

---

## 1. Identity — `Profile.identity`

| Method + path | Who | Body / returns |
|---|---|---|
| `GET /api/me/profile` | authed | `{ identity, student, staff, updatedAt }` |
| `PUT /api/me/profile` | authed | same shape, upsert |
| `GET /api/users/:id/profile` | authed | the public subset: no email, no age |
| `POST /api/me/avatar` | authed | `multipart/form-data`, returns `{ avatarUrl }` |
| `DELETE /api/me/avatar` | authed | 204 |

```
identity: {
  displayName: string          // optional override of User.name
  avatarUrl:   string | null   // the client currently holds a data URL
  age:         number | null   // 15..99
  faculty:     string
  department:  string
  motivation:  string          // <= 15 words. The client enforces it; the server must too
  background:  'ruled' | 'graph' | 'dotted' | 'margin' | 'ledger' | 'plain'
}
```

New tables: `Profile` (one per user) and a `Faculty` / `Department` pair if these should be
selected rather than typed. The client types them today and would switch to a `<select>`
with no layout change.

## 2. Portfolio and verification

```
studentPortfolio: { cgpa: number | null, level: 1..5 | null, enrolledCourseCodes: string[], achievements: Achievement[] }
staffPortfolio:   { courseCodes: string[], officeHoursPerWeek: number | null }

Achievement: {
  id, kind: 'course' | 'hackathon' | 'project' | 'research',
  title, detail, year, evidenceUrl,
  state: 'claimed' | 'verified' | 'rejected',
  verifiedBy: string | null, verifiedAt: ISO | null,
  pinned: boolean             // at most 3 per student
}
```

| Method + path | Who | Notes |
|---|---|---|
| `POST /api/me/achievements` | student | created as `claimed`; the client never sends another state |
| `PATCH /api/me/achievements/:id` | student, own | **editing a `verified` claim must reset it to `claimed`** — the client already does this, and the server has to be the one that enforces it |
| `DELETE /api/me/achievements/:id` | student, own | |
| `GET /api/verification/queue` | TA, professor, admin | claims awaiting a countersignature on their courses |
| `POST /api/achievements/:id/verify` | TA, professor, admin | `{ state: 'verified' \| 'rejected' }`; records who and when |

The client's verification UI (`features/profile/PortfolioForm.tsx`) already renders the
three states and the "this will go back for checking" warning.

## 3. Trusted devices

The notebook: *"after verifying authority asm this device to be logged in 3 months"* and
*"each account can have 2 devices logged"*.

| Method + path | Who | Notes |
|---|---|---|
| `GET /api/me/devices` | authed | live devices only; expired ones are not listed |
| `POST /api/me/devices` | authed | trust the current device; **409 when the account already trusts 2** |
| `DELETE /api/me/devices/:id` | authed | revoking the current device ends that session |

`{ id, label, trustedAt, expiresAt, isCurrent }`, `expiresAt = trustedAt + 90 days`.
The label is derived from the user agent; the server should derive it, not the client.

## 4. Teams

| Method + path | Who | Notes |
|---|---|---|
| `GET /api/teams` | authed | filter `kind`; a student-raised call is hidden until approved |
| `POST /api/teams` | authed | staff publish immediately; a student's needs approval |
| `GET /api/teams/:id` | authed | |
| `PATCH /api/teams/:id` | owner | |
| `DELETE /api/teams/:id` | owner, or staff declining a student call | |
| `POST /api/teams/:id/approve` | TA, professor | lists a student-raised call |
| `POST /api/teams/:id/applications` | student | `{ pitch }`; **the server must re-check eligibility**, not trust the client |
| `POST /api/applications/:id/decision` | owner | `{ state: 'approved' \| 'declined' }`; approving adds a member and must refuse past `maxSize` |
| `POST /api/teams/:id/picture` | owner | as the avatar upload |
| `GET /api/teams/:id/export` | owner | the spreadsheet below |

Eligibility is `{ minCgpa, minYearLevel, minPreviousProjectMark }`, each nullable and each
not applied when null. **`minPreviousProjectMark` cannot be evaluated today** — no course
marks exist in the data model. The client reports that rule as *unknown* rather than failed.
Either add marks to the model or drop the rule.

**After the deadline**, the notebook asks for an email to the owning professor or TA with a
spreadsheet of *teams, names, IDs, groups, and the titles selected or created*. That is a
scheduled job plus a mailer. The client ships the same rows as a CSV download today and
says plainly that the mail is server work.

## 5. Sign-up

The flow is built in `client/src/pages/Signup.tsx`: university email → six-digit code →
university ID and password → portfolio → identity.

| Method + path | Notes |
|---|---|
| `POST /api/auth/signup/start` | `{ email, role }`; rejects non-university domains; mails a 6-digit code; always 202, so the endpoint cannot be used to discover who has an account |
| `POST /api/auth/signup/verify` | `{ email, code }`; short expiry, attempt limit |
| `POST /api/auth/signup/complete` | `{ email, code, universityId, password, trustDevice }` |

The client validates the ID as 4–10 digits and the password as ≥10 characters with upper,
lower, digit and symbol. **Validate all of it again server-side.** Until these exist, the
sign-up screen generates the code in the browser and shows it inside a panel that says no
mail was sent.

---

## What changes in the client

`features/local/store.ts` is the seam. Replace each exported function with a `fetch`, delete
the `localStorage` layer, and remove `components/LocalNote.tsx` along with its five usages.
No screen, component or type below that line has to change.
