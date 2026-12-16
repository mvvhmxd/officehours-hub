# OfficeHours Hub: live demo script (about 6 min 50 s)

Roles: **Anas** drives the browser; **Mahmoud** drives the terminal (curl, psql) and narrates the data. Every account: `<key>@demo.msa.test` with password `Demo!2026`.
Ports: web `http://localhost:5173`, API `http://localhost:3001`. Database name from `.env.example`: `officehours` (use your own `DATABASE_URL` if different).
Rule: stop processes with Ctrl-C in the terminal that started them. Never use `pkill` or `killall`.

## Before the audience arrives (not timed)

1. Fresh data, because the scenario slot, the past J3 slot and all times are relative to seed time:
   ```bash
   npm run db:reset        # prisma migrate reset --force; runs the seed
   npm run dev             # leave running in terminal A
   ```
2. Pick the J2 slot for s.sara. She already has a pending request on the scenario slot (seed), and the rule allows one personal request per course per ISO week, so her new request must be on a slot in a **different ISO week** than the scenario slot:
   ```sql
   SELECT s.id, to_char(s."startsAt",'Dy DD Mon HH24:MI') AS starts, to_char(s."startsAt",'IYYY-"W"IW') AS iso_week,
          s."mode", s."whatToBring"
   FROM "Slot" s JOIN "Course" c ON c.id=s."courseId"
   WHERE c.code='CSE362c' AND s."startsAt" > now() ORDER BY s."startsAt";
   ```
   The scenario slot has `whatToBring = 'Allocation scenario slot (capacity 2).'`. Choose a row with a different `iso_week` (seeded Wed 16 Dec, the slot 5 days out, Mon 21 Dec, is next week). Write that id down as `$SARA_SLOT`. If every slot is in the same week, create one next week as ta.hana (Staff slots, New slot) before starting, as `scripts/evidence-j2.sh` does.
3. Open three browser windows (normal, private 1, private 2) so three accounts can stay signed in: Anas uses window 1 for students, window 2 for ta.hana, window 3 for ta.karim.
4. Terminal B ready in the project root with `psql officehours` available and a note of: the LANG101 slot id, `$SARA_SLOT`, and the past slot id:
   ```sql
   SELECT s.id, c.code, s."room", s."startsAt" FROM "Slot" s JOIN "Course" c ON c.id=s."courseId" WHERE c.code='LANG101' OR s."endsAt" < now();
   ```
5. Fallback files open in a tab: `evidence/journeys/J1/transcript.md`, `J2/transcript.md`, `J3/transcript.md`, `restart/transcript.md`, and the CI page `https://github.com/mvvhmxd/officehours-hub/actions/runs/49674392115` (private repo: be signed in to GitHub).

---

## 0. Setup check (0:00 to 0:30) - Mahmoud, terminal B

Say: "One command starts both server and client. The data is seeded and synthetic."

```bash
curl -s localhost:3001/api/health
```
Audience sees: `{"ok":true}`. Then in `psql officehours`:
```sql
SELECT role, count(*) FROM "User" GROUP BY role ORDER BY role;
```
Audience sees one row per role (PROFESSOR, STUDENT, TA) with counts; read the numbers from the screen.
**Fallback:** server not up: `npm run dev` again in terminal A; if the database is missing, show `evidence/journeys/J1/transcript.md` step 01 and say the demo uses the recorded run.

## 1. J1 Browse as s.ali (0:30 to 1:45) - Anas browser, Mahmoud terminal

1. Window 1, `http://localhost:5173/login`, sign in `s.ali@demo.msa.test`. Lands on **Find office hours**.
2. Say: "Ali is in CSE362c-A only." Count the cards (the J1 run shows 5 slots).
3. Type `hana` in Search; wait for the 300 ms pause. The URL gets `?q=hana`. Click **Reset filters**.
4. Choose mode chip **Online** and **Has free spots**. Audience sees fewer cards and the live text "N slots found" (the J1 run: 2 for online + available).
5. Open one card. Detail page shows staff, room or link, deadline, what to bring.
6. Open DevTools, Network tab, reload `/find`: click `GET /api/slots?...`, Response tab: show the JSON has **no `meetingLink`** in the list.
7. Terminal B, scope proof (404 for a LANG101 slot):
   ```bash
   curl -s -c /tmp/ali.txt -H 'Content-Type: application/json' -d '{"email":"s.ali@demo.msa.test","password":"Demo!2026"}' localhost:3001/api/auth/login >/dev/null
   curl -i -b /tmp/ali.txt localhost:3001/api/slots/<LANG101_SLOT_ID>
   ```
   Audience sees `HTTP/1.1 404` and `{"error":{"code":"NOT_FOUND","message":"Slot not found."}}`. Say: "Not 403, so the server does not even confirm the slot exists."

**Fallback:** if the UI misbehaves, show `evidence/journeys/J1/transcript.md` (steps 02, 05) and `evidence/journeys/J1/ui-results-online-filter-1280.jpg`.

## 2. J2 Request as s.sara (1:45 to 3:15) - Anas browser, Mahmoud terminal

1. Anas: log out; sign in `s.sara@demo.msa.test`. Open `$SARA_SLOT` from the list.
2. Type a reason of 51 words (generate: `python3 -c "print(' '.join(['word']*51))"` and paste). Audience sees the counter "51 / 50 words" turn red and the form refuse locally. Say: "The browser checks first, but that is only convenience; the server decides."
3. Mahmoud proves the **server** rule with curl (bypassing the UI):
   ```bash
   curl -s -c /tmp/sara.txt -H 'Content-Type: application/json' -d '{"email":"s.sara@demo.msa.test","password":"Demo!2026"}' localhost:3001/api/auth/login | tee /tmp/sara.json
   CSRF=$(jq -r .csrfToken /tmp/sara.json)
   REASON=$(python3 -c "print(' '.join(['word']*51))")
   curl -i -b /tmp/sara.txt -H "x-csrf-token: $CSRF" -H 'Content-Type: application/json' \
     -d "{\"slotId\":\"$SARA_SLOT\",\"priority\":\"red\",\"reason\":\"$REASON\"}" localhost:3001/api/requests
   ```
   Audience sees `HTTP/1.1 400` and `VALIDATION_ERROR` with `fields.reason` ("at most 50 words").
4. Anas: replace the reason with `I need feedback on my page layout.`, choose **Red**, Submit. Audience sees the confirmation panel: status Pending and the score table. For a new student with no earlier round on this course: **Red priority 50**, total 50.
5. Mahmoud, DB proof (psql):
   ```sql
   SELECT r.status, r.priority, r.score, r."scoreBreakdown", r."waitlistPosition"
   FROM "Request" r JOIN "User" u ON u.id=r."studentId"
   WHERE u.email='s.sara@demo.msa.test' AND r."slotId"='<SARA_SLOT>';
   SELECT count(*) AS total_requests FROM "Request";
   ```
   Audience sees one PENDING row, score = sum of breakdown. Say: "The 51-word attempt left no row."

**Fallback:** show `evidence/journeys/J2/transcript.md` steps 10 and 11 (201 with score and 400 with row count unchanged). If sara gets `WEEKLY_COURSE_LIMIT`, the slot is in the same week as her scenario request: that is itself a rule demonstration, then pick the other-week slot.

## 3. Allocation as ta.hana (3:15 to 4:00) - Anas browser, Mahmoud terminal

1. Window 2: sign in `ta.hana@demo.msa.test`; **Staff slots**. Find the row "Allocation scenario slot (capacity 2)" (room C3.101). It has 4 pending requests (ali, mona, omar, sara). Press **Allocate now** in that row.
2. Audience sees the notice: "Allocated 2, waitlisted 2."
3. Open the slot's bookings: s.ali first, s.mona second, waitlist s.sara (1) and s.omar (2).
4. Mahmoud, psql proof:
   ```sql
   SELECT u.email, r.score, r.status, r."waitlistPosition" AS wl_pos, r."scoreBreakdown"
   FROM "Request" r JOIN "User" u ON u.id=r."studentId"
   JOIN "Slot" s ON s.id=r."slotId"
   WHERE s."whatToBring" LIKE 'Allocation scenario%' ORDER BY r.score DESC;
   SELECT u.email, to_char(b."startsAt",'HH24:MI') AS starts, b.status
   FROM "Booking" b JOIN "User" u ON u.id=b."studentId" JOIN "Slot" s ON s.id=b."slotId"
   WHERE s."whatToBring" LIKE 'Allocation scenario%' ORDER BY b."startsAt";
   ```
   Audience sees **90 ALLOCATED (ali), 80 ALLOCATED (mona), 50 WAITLISTED 1 (sara), 30 WAITLISTED 2 (omar)** and two consecutive 15-minute bookings.
5. Click **Allocate now** again (or re-run curl): same numbers, no change. Say: "Idempotent."

**Fallback:** `evidence/journeys/J2/transcript.md` steps 23 and 24 (same numbers, recorded).

## 4. J3 Attendance as ta.hana, refusal for ta.karim (4:00 to 5:00)

1. Window 2 (ta.hana): Staff slots, the past slot in room C3.204 (started 3 days ago), **Bookings**. Say what the audience should see: two BOOKED rows, s.mona and s.omar.
2. Mahmoud, BEFORE:
   ```sql
   SELECT u.email, u.points, (SELECT count(*) FROM "PointsEntry" p WHERE p."studentId"=u.id) AS ledger_rows
   FROM "User" u WHERE u.email IN ('s.omar@demo.msa.test','s.mona@demo.msa.test');
   ```
   Expect omar 10 / 1 ledger row, mona 10 / 1.
3. Anas: type note `Did not show`, press **No-show** on s.omar. Audience sees status badge No-show and "Marked hh:mm".
4. Mahmoud, AFTER (same query + ledger):
   ```sql
   SELECT u.email, u.points, (SELECT count(*) FROM "PointsEntry" p WHERE p."studentId"=u.id) AS ledger_rows FROM "User" u WHERE u.email='s.omar@demo.msa.test';
   SELECT p.reason, p."requestedDelta", p."appliedDelta", p."balanceAfter" FROM "PointsEntry" p JOIN "User" u ON u.id=p."studentId" WHERE u.email='s.omar@demo.msa.test' ORDER BY p."createdAt";
   ```
   Audience sees points **7** (10 minus 3), a new ledger row `NO_SHOW -3 -3 7`.
5. Refusal: Window 3, sign in `ta.karim@demo.msa.test` (same course, not owner). Mahmoud runs the same call as karim on mona's booking:
   ```bash
   curl -s -c /tmp/karim.txt -H 'Content-Type: application/json' -d '{"email":"ta.karim@demo.msa.test","password":"Demo!2026"}' localhost:3001/api/auth/login | tee /tmp/karim.json >/dev/null
   BK=$(psql officehours -At -c "SELECT b.id FROM \"Booking\" b JOIN \"User\" u ON u.id=b.\"studentId\" WHERE u.email='s.mona@demo.msa.test' AND b.status='BOOKED' AND b.\"endsAt\" < now()")
   curl -i -b /tmp/karim.txt -H "x-csrf-token: $(jq -r .csrfToken /tmp/karim.json)" -H 'Content-Type: application/json' -X PATCH -d '{"status":"no_show"}' localhost:3001/api/bookings/$BK/status
   ```
   Audience sees `HTTP/1.1 403` `FORBIDDEN`. Re-run the BEFORE query: mona still 10 points, 1 ledger row.
   (Optional: karim opens `/staff/slots/<past slot id>/bookings` in the browser and sees the forbidden state.)

**Fallback:** `evidence/journeys/J3/transcript.md` steps 06 (200, balance 10 to 7), 07 (403) and 08 (404, unassigned TA).

## 5. Restart proof (5:00 to 5:45) - Mahmoud

1. Terminal A: Ctrl-C (stops the dev server; the client stops with it). Terminal B:
   ```bash
   curl -sS --max-time 3 localhost:3001/api/health; echo "exit $?"
   ```
   Audience sees the connection refused. In psql the rows are still there: `SELECT count(*) FROM "Request"; SELECT count(*) FROM "PointsEntry";`
2. Terminal A: `npm run dev` again. In window 1 (s.sara) reload **My requests**: still signed in (sessions are rows in PostgreSQL) and the pending request is still there. Window 2: Omar's no-show still shown.

**Fallback:** `evidence/journeys/restart/transcript.md` (BEFORE and AFTER snapshots identical, 0 failing assertions).

## 5b. Project matchmaker as s.ali (about 40 s) - Mohamed browser

1. Logged in as `s.ali@demo.msa.test`, click **Matchmaker** in the nav (bottom tab bar on a phone).
2. Course **CSE362c**, tick Backend and Database (already saved in the seed), press **Save profile**.
3. Audience sees **Suggested teammates**: Mona Ezzat 4 ("Complements you: Frontend, UI design (+4)"), then Sara Nabil 4; s.omar is absent because he is not looking for a team.
4. Tick more skills until six are chosen: the counter shows "6 / 5 skills chosen" and Save is disabled; say "the server also rejects it with 400, see `evidence/journeys/matchmaker/transcript.md`."
5. Fallback: show `evidence/journeys/matchmaker/matchmaker-1280.jpg` and the transcript.

## 6. Tests and CI (5:45 to 6:30) - Mahmoud

```bash
npm test
```
It uses `TEST_DATABASE_URL`, not the demo database. Audience sees Vitest finish with **167 passed**. Then show the CI page `https://github.com/mvvhmxd/officehours-hub/actions/runs/49674392115`: green, 145/145. If asked about the earlier red run, point to `evidence/diagnosis/insufficient-evidence-01.md`.
E2E matrix and axe results: 147 passed, 0 failed, 3 skipped across 3 engines × 2 widths; axe 0 violations in 36 scans (`evidence/quality/e2e-summary.md`).
**Fallback:** if `npm test` is slow, show `evidence/diagnosis/insufficient-evidence-01-fixed.log` and the CI page only.

## 7. Close (6:30 to 6:50) - both

"Three journeys, the server decides every rule, and every claim here has a transcript in `evidence/`. Deferred: dashboards, notifications, waitlist promotion; see limitations. Questions?"

## If something breaks mid-demo

Say what you expected, switch to the matching transcript (paths above), and carry on. Do not retry the same step more than once.
