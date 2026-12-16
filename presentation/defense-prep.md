# Individual defense prep

Read the code you point at before you say it. Every answer below was written from the source in this repository; every number quoted is in a file under `evidence/`. Say "I would have to check" rather than guess.

Paths are relative to the project root. `S:` = `server/src/`, `C:` = `client/src/`.

---

# Part A: Mahmoud (API, data, allocation, security)

## A1. Two-minute walkthrough: J2, "s.sara sends a red request"

Say it in your own words, pointing at each file as you go:

1. **Browser event.** Sara presses Submit in `C:features/request/RequestForm.tsx`, function `onSubmit`. It runs `clientErrors` (a mirror of the server rules, only for convenience). If clean it dispatches `submit/started`.
2. **State.** `requestReducer` in `C:features/request/state.ts` sets `submit: 'submitting'`; the button shows "Sending...".
3. **api/client.** `createRequest` in `C:features/request/api.ts` calls `post('/requests', body)` from `C:api/client.ts`. `api()` adds `credentials: 'include'` and the `x-csrf-token` header (stored by `setCsrfToken` after login).
4. **HTTP.** `POST /api/requests` with the `ohh_session` cookie. Vite proxies `/api` to port 3001.
5. **Fastify.** `S:app.ts` registers the global `preHandler` hook `csrfHook` (`S:auth/session.ts`): loads the session by the sha256 of the cookie, compares the header to the session's `csrfToken`, else 403 `CSRF`. Then `requireRole('STUDENT')` in the route's `preHandler`.
6. **Zod.** `createBody.parse(req.body)` in `S:routes/requests.ts`, `.strict()`: unknown keys such as `score` give 400. Then `validateReason` (`S:domain/requestRules.ts`): trim, one line, 1 to 50 words, `.?!` only at the end; failure throws `AppError(400,'VALIDATION_ERROR',…,{reason})`.
7. **Permissions.** `assertSlotVisible(user, slotId)` in `S:permissions.ts` uses `visibleSlotWhere`; not visible gives 404.
8. **Domain + SQL transaction.** `prisma.$transaction` in the same route: `SELECT … FOR SHARE` on the Slot (an allocation, which takes `FOR UPDATE`, cannot slip between our window check and insert), `SELECT … FOR UPDATE` on the User (serialises this student's own requests so weekly limits cannot be raced), then `assertRequestAllowed` (suspension, window, duplicate, representative, weekly limits, red limit), `computePreviousRounds` and `scoreRequest` (`S:domain/allocation.ts`), then `request.create`. A unique-constraint error (P2002) is mapped to 409 `ALREADY_REQUESTED`.
9. **Response.** 201 with `toRequestView`: status pending, score, `scoreBreakdown`.
10. **State and render.** Back in `onSubmit`: `dispatch({type:'submit/succeeded', request})`; `SlotDetail.tsx` shows `Confirmation` and moves focus to it (`useEffect` on `state.submit`). On a 4xx: `submit/rejected` with `friendlyMessage(code)` and `fields` from the server.

Proof to quote: `evidence/journeys/J2/transcript.md` (all steps, 0 failing assertions): valid request 201 with score 80 and a stored breakdown whose sum equals the score; 51 words gives 400 and the row count unchanged; `score: 999` in the body gives 400.

## A2. Fifteen likely questions

**1. Why 404 in one place and 403 in another?**
Decision D6. If the record is outside your scope (`visibleSlotWhere`), the answer is 404 so existence is not leaked: a student asking for a LANG101 slot, or an unassigned TA. If you can see it but may not change it (`assertSlotOwner` in `S:permissions.ts`), 403: ta.karim is assigned to the same course, so he sees Hana's slot read-only and gets 403 on her booking. The tests are SEC-01 and SEC-05.

**2. How does CSRF protection work here?**
At login the server makes a random `csrfToken`, stores it in the Session row and returns it in the JSON. The client keeps it in memory (`setCsrfToken`) and sends `x-csrf-token` on every non-GET. `csrfHook` (`S:auth/session.ts`) rejects any non-GET except login whose header is missing or different: 403 `CSRF`. A foreign page can make the browser send the cookie but cannot read our token, so it cannot add the header. SameSite=Lax is a second layer. Test: SEC-08.

**3. How are sessions stored, and why in PostgreSQL?**
Cookie `ohh_session` holds 32 random bytes in hex; the table stores only `sha256(token)` as the id, so a database leak does not give usable cookies. 8-hour expiry is checked on every request. Reasons (D3): survives restarts, works on serverless where memory is not shared, logout deletes the row. Cost: one extra query per request.

**4. What happens when the server restarts?**
Nothing is lost: requests, bookings, ledger and sessions are all rows. `scripts/restart-proof.sh` writes data, kills the server, shows it down while the rows remain, restarts and compares: `evidence/journeys/restart/transcript.md`, 0 failing assertions. There is no in-memory lockout or session state by design.

**5. Why is the J3 update atomic, and how is that proved?**
`markAttendance` (`S:domain/attendance.ts`) does everything in one `prisma.$transaction`: `booking.updateMany WHERE id AND status='BOOKED'` (if count is 0 then 409), lock the student row `FOR UPDATE`, compute `applyPoints`, `pointsEntry.create`, `user.update` points and suspension. If any step throws, all roll back. Proof: (a) `server/tests/j3.test.ts` "ATOMICITY: two concurrent PATCHes on one booking give exactly one 200, one 409, one ledger row"; (b) `evidence/journeys/J3/transcript.md` SQL assertions: booking NO_SHOW, exactly one ledger row `NO_SHOW -3 -3 7`, points 10 to 7; (c) failed attempts (403, 404, 409) leave a state fingerprint of all bookings, points and ledger count unchanged. We did not inject a fault in the middle of the transaction, so rollback on a mid-way crash is relied on from PostgreSQL, not separately tested.

**6. How are scores computed?**
`scoreRequest` (pure, `S:domain/allocation.ts`): red 50, green 20; if the last allocated earlier round for the course was WAITLISTED, +30 per consecutive round for red (max 60), +10 for green (max 20); if ALLOCATED, -20; representative +40 for a group request, +10 personal. Stored with a breakdown at submit and recomputed at allocation. Example from the evidence: Ali 50+40=90, Mona 50+30=80, Sara 50, Omar 50-20=30.

**7. How does allocation avoid double booking?**
`runAllocation` (`S:domain/runAllocation.ts`) runs in one transaction that first locks the slot row (`SELECT … FOR UPDATE`). It is idempotent: if `allocatedAt` is set it only returns counts. Backup: database unique `(slotId, startsAt)` on Booking (D9). Test: `allocation.test.ts` fires two concurrent allocate calls; the second call changes nothing. The real diagnosis we wrote up is the CI-only test failure (report 10.2, Q12).

**8. How do you prevent SQL injection?**
Prisma builds parameterised queries; Zod validates query params (`listQuery` in `S:routes/slots.ts`); the only raw SQL is `$queryRaw` tagged templates for `FOR UPDATE/SHARE`, which bind parameters. Test SEC-06 sends `' OR 1=1 --` and `'; DROP TABLE users; --` as `q`, gets normal results, and checks the tables exist.

**9. How do you stop a client from sending its own score or points?**
Request and booking schemas are `.strict()`: extra keys give 400 and nothing is stored (SEC-13, transcript J2 step 13 with `score: 999`). Score and points are only written server-side; the ledger has no write route and the code only calls `pointsEntry.create` (SEC-14 greps the source).

**10. Why does the ledger have both requested and applied delta?**
D7. Attending at 10 points requests +1 but applies 0 (cap 10); no-show at 1 point requests -3 but applies -1 (floor 0). `balanceAfter` is stored, so the cap and floor are visible in an append-only audit trail. `User.points` is a cache updated in the same transaction. SEC-14 tests that balance equals the sum of applied deltas.

**11. How does login resist brute force and enumeration?**
`S:auth/routes.ts`: five failures set `lockedUntil` for 15 minutes, then 429 even with the right password (SEC-09). Unknown email and wrong password give the same 401 and message, and bcrypt compares against a dummy hash for unknown emails to equalise timing (SEC-10). Residual risk: anyone who knows an email can lock that account; stated in `docs/security.md`.

**12. What was the "insufficient evidence" diagnosis?**
Full note: `evidence/diagnosis/insufficient-evidence-01.md`. Symptom: 145/145 locally, but the first CI run failed 1 test with a unique-constraint error on `(slotId, studentId)`. The log did not show which slot the test had picked, so four causes were open (seed or timezone difference, leftover data, parallel tests, different slot chosen). We gathered: DB reset before each test and `fileParallelism: false` (rules out two causes); SQL showing two slots match the test query, one already holding Sara's request; the query had no `orderBy`; a later CI run on the same test code passed (intermittent); forcing `startsAt asc` reproduced the exact failure locally. Root cause: a test defect, not an application defect. Fix: `orderBy` and `requests: { none: {} }` at `server/tests/slotsAdmin.test.ts:96-97`; CI run 49674392115 passed 145/145.

**13. What did you defer and why?**
D1: dashboards, surveys, group sessions, appeals, notifications, PWA, mobile app, Redis, k6, Docker. Each adds a role, a data model or infrastructure we could not test before the deadline. Also known gaps: allocation runs on "Allocate now" or first read after cutoff (D4, no worker), no points restore, no waitlist promotion on cancel.

**14. Why no background worker for allocation?**
D4: it needs extra infrastructure and does not run on serverless. Allocation is triggered by the owner, or lazily by `maybeAutoAllocate`/`autoAllocateDue` on reads after the cutoff (`startsAt - 6h`), both through the same locked, idempotent `runAllocation`. Trade-off: it happens at first read, not at the exact cutoff; requests are closed by then, so the result is the same.

**15. What was AI used for and how did you check it?**
We used Claude (Anthropic) to draft most of the code, tests, scripts and documents from our approved proposal and instructions. We set the scope, rules and decisions, ran the tests and the journeys, and checked every reported result against the evidence files. Say only what is true for you personally. Safe structure for the answer: name the tasks (for example drafting code, tests and documentation), then the checks: we ran the full test suite (167 pass locally and in CI), read the code we claim to understand, ran the scripted journeys against a real database and read the transcripts, and we can explain each file listed under "things to read tonight". If you cannot explain a part, say so.

Extra short answers: **Why Fastify and Prisma?** Approved stack (D2, D5). **Why one error shape?** `registerErrorHandler` in `S:errors.ts` maps AppError, Zod errors and unknown errors to `{error:{code,message,fields?}}`; unknown errors give a generic 500 with details only in the log (SEC-16). **How is a meeting link protected?** `SlotSummary` never has it; `SlotDetail` includes it only for the owner or a booked student (SEC-15).

---

# Part B: Anas (UI, state, accessibility, responsive, demo)

## B1. Two-minute walkthrough: J3, "ta.hana marks s.omar no-show"

1. **Browser event.** Hana presses **No-show** in `C:pages/SlotBookings.tsx`, the button's `onClick` calls `mark(b.id, b.studentName, 'no_show')`.
2. **State.** `mark` first dispatches `{type:'mark/started', id, status}`; `bookingsReducer` (`C:features/bookings/state.ts`) puts the id in `saving`; the selector `isSaving` disables that row's buttons and shows "Saving...".
3. **api/client.** `markBooking` in `C:features/bookings/api.ts` calls `patch('/bookings/:id/status', {status, note})`; `api()` in `C:api/client.ts` adds the CSRF header and cookie.
4. **HTTP.** `PATCH /api/bookings/:id/status`.
5. **Fastify.** `csrfHook`, then `requireRole('TA','PROFESSOR')` in `S:routes/bookings.ts`.
6. **Zod.** `statusSchema.parse(req.body)`, strict: `status` must be `attended` or `no_show`, note up to 500 characters.
7. **Permissions.** `markAttendance` in `S:domain/attendance.ts`: `assertSlotVisible` (404) then `assertSlotOwner` (403).
8. **Domain.** Booking must be BOOKED (else 409 `ALREADY_MARKED`) and `now >= endsAt` (else 400 `TOO_EARLY`).
9. **Prisma transaction.** Conditional `updateMany`, lock student row, `applyPoints`, ledger `create`, user update, possibly suspension. Returns the booking with `pointsApplied: -3`, `balanceAfter: 7`.
10. **Response to state.** `toBookingRow` normalises the JSON; `mark/succeeded` replaces that row's status, note and `markedAt`. On error: `mark/failed` stores `rowErrors[id]` using `friendlyBookingError` (TOO_EARLY, ALREADY_MARKED, FORBIDDEN); ALREADY_MARKED also reloads the list.
11. **Render.** Selectors `markedText`, `progressText` ("1 of 2 marked") feed the JSX; the status badge shows icon plus text; a live region announces the change.

Evidence: `evidence/journeys/J3/transcript.md`: no-show gives 200, points 10 to 7; other TA 403, unassigned TA 404, again 409, too early 400.

## B2. Fifteen likely questions

**1. What is your state plan and how does it map to the code?**
`docs/state-plan.md`: event, action, state, derived data, rendered interface. Each feature in `C:features/<name>/` has `state.ts` (types, initial state, reducer with named actions like `submit/rejected`), `selectors.ts` (pure derived values), `api.ts` (calls through `C:api/client.ts`) and components. Pages in `C:pages/` own `useReducer`, run effects and pass `state` + `dispatch` down. The tables in the plan list every event with its action; I can open `RequestForm.tsx` and show `form/reasonChanged`.

**2. Why `useReducer` and not many `useState` calls?**
Several values change together (for example `submit/rejected` sets `formError`, `fieldErrors` and `submit` at once). A reducer makes every transition a named action and testable as a pure function; the state plan can be audited line by line.

**3. What is "derived data" and where is it?**
Values computed from state on each render, never stored: `reasonWords`, `reasonCounterText`, `reasonIsOver` (`features/request/selectors.ts`), `deadlinePassed`, `remainingText`, `progressText`, `canMark`. Components call selectors rather than computing inline.

**4. How does the 50-word counter work and is it the real rule?**
The counter is derived from `form.reason`; the client check `clientErrors` mirrors the server for convenience and turns red above 50 (`aria-live="polite"` on the counter). The real rule is on the server (`validateReason`); the demo shows a 51-word reason refused by the server with curl.

**5. How is the CSRF token handled in the browser?**
`AuthProvider` calls `GET /auth/me` on load and `setCsrfToken` with the returned token (also on login); `api()` adds it to every non-GET; it is cleared on logout. The token lives in memory only, not in localStorage.

**6. How do you handle server errors in the UI?**
`ApiError` (`C:api/client.ts`) carries `status`, `code`, `message`, `fields`. Forms map `fields` to the field errors and `code` to a friendly sentence (`friendlyMessage`, `friendlyBookingError`). 404 on a slot shows a "could not find that slot" state, not a blank page; network failure gives code `NETWORK` with a retry message.

**7. How was accessibility verified?**
Design: contrast ratios computed in `docs/design-system.md` (ink on paper 17.4:1, white on accent 8.5:1, all text pairings AA); visible 3px focus outline; 44px minimum targets. Behaviour: `AppShell` moves focus to `main h1` on route change and has a skip link; errors form a summary with links and focus on the first invalid field; dialogs are `<dialog>` with Esc and focus return; status and counters use `aria-live`; badges use icon plus text, not colour alone. Automated: `e2e/a11y.spec.ts` (axe) and `e2e/keyboard.spec.ts`. Results: axe 0 violations of any impact in 42 scans (7 pages × 6 projects, `evidence/quality/axe/`); the keyboard spec passed in all six projects (`evidence/quality/e2e-summary.md`).

**8. How is it responsive and how was that checked?**
Mobile-first CSS in `C:styles/app.css` and tokens in `C:design/tokens.css`; tables stack on phones; top bar becomes a tab bar. `e2e/responsive.spec.ts` and the Playwright projects use 375x812 and a wide viewport. Matrix: Chromium, Firefox and WebKit at 1280 × 800 and 375 × 812, 165 passed, 0 failed, 3 skipped (`evidence/quality/e2e-summary.md`). Real phones: not tested on physical devices; say so.

**9. Why does the filter state also live in the URL?**
`filtersFromParams(URL)` builds initial state, so a link restores the same filters; the effect watches the derived `apiQuery` and fetches. Typing is debounced 300 ms; the URL updates at once.

**10. What stops stale responses from overwriting newer ones?**
Effects use a `live` flag in cleanup (see `SlotDetail.tsx`: `return () => { live = false; }`), so a response for an earlier slot or query is ignored.

**11. Why is the 404 shown as a friendly page and how does the UI know?**
`ApiError.status === 404` dispatches `slot/notFound`. The server returns the same 404 for "does not exist" and "not yours", so the UI wording covers both: "may have been cancelled, or belongs to a group you are not in".

**12. How do role guards work in the client, and are they security?**
`RequireAuth` redirects anonymous users to `/login` and wrong-role users to `homePath(user)`. It is only navigation convenience; the real checks are on the server (`requireRole`, `permissions.ts`). I can show that curl as a student to a staff route gives 403 (SEC-04).

**13. How does XSS get prevented in the UI?**
React escapes text output, and there is no `dangerouslySetInnerHTML` anywhere in `client/src` (show it live: `grep -rn dangerouslySetInnerHTML client/src` prints nothing). On the server, the SEC-07 tests in `server/tests/security.j1j2.test.ts` store `<script>alert(1)</script>` and return it verbatim as `application/json` text, so the browser never treats it as markup. We do not have a browser test that renders the payload; say so if asked.

**14. What did you defer and why? What would you do next?**
D1 list (dashboards, notifications, PWA, etc.). UI-specific: no real-device testing (WebKit and Chromium at 375 px instead), no notifications, no waitlist promotion UI. Next: waitlist promotion, points restore path, per-IP rate limit.

**15. How did you use AI and check it?**
We used Claude (Anthropic) to draft most of the code, tests, scripts and documents from our approved proposal and instructions. We set the scope, rules and decisions, ran the tests and the journeys, and checked every reported result against the evidence files. Say only what is true for you personally. Structure: tasks it helped with; then your checks: ran the app, ran tests (167 pass, CI green), read the diffs, can explain each file in the list below, and verified behaviour in the browser with the keyboard. If you did not check something, say so.

Extra short answers: **Why Georgia/Fraunces and blue?** The "Exercise Book" identity in `docs/design-system.md`: paper background, ballpoint-blue accent used only for actions, links, focus. **What does the demo prove that tests do not?** The journeys end to end in a real browser with a real database, and the restart.

---

# Part C: Mohamed Mostafa (testing, evidence, diagnosis, report, slides)

## C1. Two-minute walkthrough: how we prove J3 worked, not just that it returned 200

1. "The rule from the course is that a 200 does not prove the business result, so every journey script checks the database too." Open `scripts/lib.sh`: `api()` sends the real curl request, saves the response next to the transcript and records PASS/FAIL against the expected status; `sql()` and `expect_sql()` run psql and compare a value.
2. Open `scripts/evidence-j3.sh`. It re-seeds the evidence database, starts the API on its own port, logs in ta.hana, ta.karim and ta.lina, and finds the past slot and s.omar's booking with SQL.
3. Before the change it prints the booking status, the student's points and the number of ledger rows. Then `PATCH /api/bookings/:id/status {"status":"no_show"}` as ta.hana → 200.
4. After: booking is `NO_SHOW`, a new `PointsEntry` with −3, and points dropped by exactly 3 (10 → 7). That is `expect_sql`, not a screenshot.
5. Then the refusals, each followed by the same SQL to show nothing changed: ta.karim (same course, not owner) 403, ta.lina (other course) 404, marking twice 409, a booking that has not ended 400 `TOO_EARLY`.
6. Show `evidence/journeys/J3/transcript.md` ending with "Summary: 0 failing assertion(s)", and `restart/transcript.md`, where the server is killed and restarted and the diffs show no differences.
7. Browser side: `e2e/j3.spec.ts` does the same journey through the UI and reloads the page to check persistence; `playwright.config.ts` runs every spec in Chromium, Firefox and WebKit at 375 and 1280 px.

## C2. Fifteen likely questions

1. **What is the difference between your server tests and your e2e tests?** Server tests (`server/tests/*`, Vitest) call the API in-process with `app.inject()` against a test database and check status, body and stored rows. E2E tests (`e2e/*`, Playwright) drive a real browser against the running client and API, so they also cover the UI, routing, state and rendering.
2. **How do tests avoid affecting each other?** Server: `beforeEach(resetDb)` re-seeds the test database before every test, and `fileParallelism: false` runs files one at a time. E2E: its own database `officehours_e2e`, re-seeded in `global-setup.ts`, one worker.
3. **Why separate databases?** So tests never touch the dev or demo data, and the evidence scripts use `officehours_evidence`; `lib.sh` refuses to run against any other database.
4. **Which test proves the business rule?** `allocation.test.ts` "BUSINESS RULE: reference scenario": capacity 2, scores 90/80/50/30, ali and mona allocated, sara and omar waitlisted 1 and 2, checked in the DB. Two negative controls change mona's history and her score changes to 30 and 50, which shows the test would fail if the rule were wrong.
5. **How did you test concurrency?** Two simultaneous allocate calls with `Promise.all` give one set of bookings (row lock), and two simultaneous attendance marks give one 200, one 409 and one ledger row.
6. **What does axe check, and what does it not check?** Automated WCAG 2.2 A/AA rules (contrast, labels, roles, landmarks) on seven pages; results in `evidence/quality/axe/`. It cannot judge whether text makes sense or whether focus order is logical, so `keyboard.spec.ts` completes login, J1 and J2 with only the keyboard and checks visible focus and the skip link.
7. **Why three engines?** Chromium covers Chrome and Edge, Firefox its own engine, WebKit is Safari's engine. We did not test on physical phones; that is stated in the report.
8. **Describe defect 01.** At 375 px the stacked table caption wrapped one word per line, because the table became `display:block` while the caption kept `display: table-caption`. Fix: `app.css:100-102`. We reproduced it by disabling that rule, took the before screenshot, restored the file byte-identically (`defect-01-restore-diff.txt`) and took the after screenshot.
9. **What was the insufficient-evidence case?** A test that failed only in CI with a unique-constraint error. The log did not show which slot the test picked. Extra evidence: reset per test and serial files ruled out leaking state, SQL showed two matching slots, the query had no `orderBy`, and the next CI run passed. Forcing the order reproduced it locally. Fix: pick only slots without requests, with an explicit order (commit ddf9721).
10. **How do you know the transcripts are real and not edited?** Each one is generated by a script you can re-run (`bash scripts/evidence-j2.sh`); the PASS/FAIL lines are computed from the responses and SQL. Only the session cookie and CSRF token are redacted, by `sed`/`jq`.
11. **What is in network.json?** The browser's own list of `/api` requests captured during the UI session: the action, the request and the status. It links the click to the HTTP request.
12. **What is regression evidence here?** GitHub Actions runs the type check and all 167 server tests on every push; the run history shows the failing run and the fixed run.
13. **How was the setup tested?** A fresh clone into an empty folder, two empty databases, only the README steps: install, migrate, seed, tests, build, login (`evidence/quality/clean-clone-check.md`).
14. **What would you test next?** A dedicated assertion for the caption width (added to `responsive.spec.ts`), physical devices, load on allocation, and the hardening of unordered `findFirst` calls in two test files.
15. **How did you use AI, and how did you check it?** Claude drafted most code, tests and documents. We ran every test and script ourselves and compared each claim in the report with a file in `evidence/`; claims without a run behind them were not written.


## C3. Matchmaker questions (any member)

1. **How are suggestions ranked?** `rankTeammates` in `server/src/domain/matchmaker.ts`, a pure function: +2 for each skill the classmate has that you lack, +1 per shared skill with at most two counted, ties by name. Tested without a database in `server/tests/matchmaker.test.ts`.
2. **Who can see a profile?** Only students enrolled in the same course (any group). Another course returns 404, staff get 403, and the response has no email or points (D10).
3. **Why 409 PROFILE_REQUIRED?** Suggestions are computed from your own skills; without a profile there is nothing to compare, so the server refuses rather than guessing.
4. **Why not chat or invitations?** They need notifications, which are out of scope (D1); the feature stays small so it is fully tested.

5. **Are your dependencies safe?** As of v1.0.1, `npm audit` reports 0 known vulnerabilities. v1.0.0 had 7 (6 high) in react-router 6, zod 3 and Prisma tooling; we upgraded to react-router 7, zod 4, Vite 8 and Vitest 5, changed the zod error options in two route files, and re-ran every test (`evidence/security/npm-audit-before.txt`, `-after.txt`). The audit is not in CI yet, so new advisories would be missed until someone runs it.

# Things to read tonight (the 10 most important files)

1. `docs/CONTRACTS.md`: the frozen rules, error codes and endpoints. Know every code and status.
2. `server/src/permissions.ts`: `visibleSlotWhere`, `assertSlotVisible`, `assertSlotOwner` (404 vs 403).
3. `server/src/auth/session.ts`: sessions, cookie flags, `csrfHook`.
4. `server/src/routes/requests.ts`: J2 route, the locks, P2002 mapping.
5. `server/src/domain/allocation.ts` and `server/src/domain/runAllocation.ts`: scoring, `allocate`, locked idempotent transaction.
6. `server/src/domain/attendance.ts`: J3 transaction, `applyPoints`, suspension rule.
7. `server/src/domain/requestRules.ts`: reason validator, ISO week, limits, cutoff.
8. `client/src/api/client.ts` and `client/src/features/request/state.ts` (+ `RequestForm.tsx`): the client side of J2 and the state plan in practice (with `docs/state-plan.md`).
9. `docs/security.md` and `docs/decisions.md`: the threat table and D1 to D9; examiners ask "why" from these.
10. `evidence/diagnosis/insufficient-evidence-01.md`, then the four `evidence/journeys/*/transcript.md`: the diagnosis story and the real numbers (90/80/50/30, 10 to 7, 167/167).
