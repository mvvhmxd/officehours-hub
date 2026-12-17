# Where the project stands against what was promised

Re-read on 2026-12-17, after the backend returned to this branch and the Neon deployment
went up. There is no rubric document in the repository, so this is measured against the
three things that do exist: the proposal's scope as recorded in `report/report.md` §3, the
report's own section structure (§1-§18 and the appendices, which the assignment fixed), and
the handwritten product brief in `client/PRODUCT.md`.

## The proposal

Everything §3.1 promised is built and was built before this branch: login and roles, the
scope rules, slots, requests with their validation, scoring and allocation, attendance with
the points ledger, slot CRUD, the project matchmaker, Postgres with migrations and seed
data. §3.2's exclusions still hold — no dean dashboards, surveys, group sessions, appeals or
PWA.

Two places where this branch and the proposal now disagree, both of them deliberate:

1. **Email was excluded in the proposal** ("Email and SMS, calendar sync, video
   integrations, real university sign-in and ratings were already excluded"), and the
   handwritten brief asks for two email-dependent features: the sign-up verification code
   and the post-deadline spreadsheet. Both are built, both run end to end, and neither
   delivers mail: `server/src/mail.ts` logs the message and keeps it in `outbox`. The
   deadline mail was observed in the deployed Function's log with its CSV attached. This is
   the one promise in the brief that is not kept, and it cannot be kept from here: it needs
   an SMTP account or a provider key, and a decision about sending mail to real addresses.
2. **Scope grew.** Identity, portfolio with staff verification, trusted devices, team
   formation and self-service sign-up are five surfaces the proposal never listed. They come
   from the brief, not from nowhere, but they are beyond what was assessed.

## The report

The report describes `main`. It does not describe this branch, and that is the largest gap
in the submission as it stands:

| Report section | State |
|---|---|
| §4 Requirements and journeys | J1-J3 and the matchmaker only. The five new surfaces have no journey, no evidence folder and no entry in Appendix A. |
| §6 API and validation | §6.1's endpoint table predates the new routes. `docs/api.md` has them; the report does not. |
| §7 Data design | The ER diagram (`report/diagrams/er.mmd`) predates `Profile`, `Achievement`, `TrustedDevice`, `TeamCall`, `TeamMember`, `TeamApplication` and `PendingSignup`. |
| §8 Security | Still accurate — the new surfaces reuse the same session, CSRF, scope and ownership rules — but says nothing about the Function's public URL or the private bucket. |
| §9 Quality and testing | Counts `main`'s tests. The new suites are not in it, though they do run: CI is green on 20 files and 267 tests. |
| §13 Limitations | Does not mention the three live gaps: no mail transport, the e2e suite not covering the new surfaces, and the deployed demo running `main`. |

Everything that section 13 and `docs/known-issues.md` already record is unchanged and still
true. `evidence/`, `report/`, `presentation/` and the e2e suite are present on this branch,
byte-identical to `main`, so nothing is lost; they are simply out of date with respect to
the code beside them.

## The deployment

Decision D8 says the assessed setup is the local one, so the hosted copy is extra. It is
worth knowing that the two have diverged: `https://officehours-hub-mvvhmxds-projects.vercel.app`
still serves `main`'s backend, where `/api/me/profile`, `/api/teams`,
`/api/verification/queue` and `/api/auth/signup/start` answer 404. Redeploying it is not
something this repository can do by itself; it needs the Vercel project's credentials.

## What to do before submitting

1. ~~Run the database-backed suite.~~ **Done**: CI runs it on every push and is green —
   20 files, 267 tests, 83 s. It found two real bugs on its first complete run (a PATCH
   that blanked the fields it was not given, and a client import of local-only files that
   broke every clean build); both are fixed.
2. Decide the mail question — wire a transport, or state in §13 that the two email features
   stop at a logged message, which is what the code does today.
3. Bring §4, §6.1, §7 and §9 up to the code, regenerate the ER diagram, and add evidence
   folders for the new surfaces, or say plainly in §13 that they have none.
4. Extend the e2e suite to the new surfaces, or record that it covers J1-J3 only.
5. Redeploy the hosted demo from this branch, or drop the live-demo link from the report.
