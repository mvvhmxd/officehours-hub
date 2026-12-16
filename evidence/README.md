# Evidence index

All artifacts come from real runs (curl + psql scripts in `scripts/`, the built-in browser, real `diff`). Secrets (cookie, CSRF token) are redacted by the scripts. Database: `officehours_evidence`; API :3201, web :5273.

| File / folder | What it proves | Course requirement |
|---|---|---|
| `journeys/J1/transcript.md` + `NN-*.json` | Student search with filters (course, mode, day, available) returns the right slots; the list never contains `meetingLink`; a LANG101 slot exists in the DB but is 404 for s.ali (scope); anonymous and post-logout requests get 401; session row removed. SQL beside each response. | Working journey; authentication/authorisation; server-side checks; verification against stored data |
| `journeys/J1/ui-results-online-filter-1280.jpg`, `-375.jpg`, `network.json` | The UI shows the filtered result at desktop and mobile widths; the click triggers `GET /api/slots?mode=online` -> 200. | UI evidence, responsive design, browser action -> HTTP -> response |
| `journeys/J2/transcript.md` + `NN-*.json` | Valid request stored with score = sum of breakdown; refusals (51 words, missing priority, mass-assigned score, third red, out-of-scope slot, suspended, non-representative, no CSRF) each with SQL row count unchanged; allocation on the scenario slot: ali 90 / mona 80 allocated, sara 50 / omar 30 waitlisted 1 / 2, consecutive booking times, non-owner 403, second allocate idempotent. | Validation, business rules, security (CSRF, scope), "200 is not proof: check stored data" |
| `journeys/J2/ui-*.jpg`, `ui-db-check-after-ui-submit.txt`, `network.json` | Client validation message (no request), server 400 field error shown in the form, confirmation with score breakdown (60 = 50 + 10), My requests page; the stored rows match. | Error handling in UI, UI <-> API <-> DB consistency |
| `journeys/J3/transcript.md` + `NN-*.json` | Owner marks no-show: booking NO_SHOW, points -3 exactly, one ledger row (requested -3, applied -3); other TA of the course 403, TA of another course 404, second mark 409, too early 400, each with an unchanged-state fingerprint. | Authorisation (ownership), data integrity, idempotency |
| `journeys/J3/ui-bookings-before/after-marking-1280.jpg`, `ui-db-before/after.txt`, `network.json` | UI marking triggers `PATCH /api/bookings/:id/status` -> 200; DB: omar 10 -> 7, mona unchanged. | UI evidence matched with stored data |
| `journeys/restart/transcript.md`, `before-*.json`, `after-*.json` | Data written through the API survives killing and restarting the server: curl fails while down, same cookies still work, identical GET responses and SQL snapshot (diff: no differences). | Persistence (no in-memory state), deployment readiness |
| `journeys/contract-mismatches.md` | Result of comparing behaviour to docs/CONTRACTS.md: none. | Contract/test traceability |
| `diagnosis/defect-01.md`, `defect-01-before/after-375.jpg`, `defect-01-restore-diff.txt` | A real UI defect (caption one word per line at 375 px), reproduced by disabling the fix, restored byte-identically, verified fixed. | Debugging evidence, regression guard |
| `diagnosis/insufficient-evidence-01*` | Earlier diagnosis of an evidence/CI problem (logs before/after fix). | Debugging process |
| `quality/` | Server test output, setup check, axe results folder. | Testing / accessibility |
