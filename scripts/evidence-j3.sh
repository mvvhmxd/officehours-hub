#!/usr/bin/env bash
# J3 evidence: TA marks attendance; points ledger; ownership/scope/idempotency/time rules.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
ev_init J3 "J3 — Mark no-show, points ledger, and refusals" "bash scripts/evidence-j3.sh"
reseed
start_server "$WORK/server.log"
for u in ta.hana ta.karim ta.lina s.sara; do login $u; done

PAST="$(sqlv "SELECT id FROM \"Slot\" WHERE room='C3.204' AND \"startsAt\" < now() AND \"endsAt\" < now() AND \"whatToBring\" IS NULL AND \"startsAt\" < now() - interval '2 days' LIMIT 1")"
BK_OMAR="$(sqlv "SELECT b.id FROM \"Booking\" b JOIN \"User\" u ON u.id=b.\"studentId\" WHERE b.\"slotId\"='$PAST' AND u.email='s.omar@demo.msa.test'")"
BK_MONA="$(sqlv "SELECT b.id FROM \"Booking\" b JOIN \"User\" u ON u.id=b.\"studentId\" WHERE b.\"slotId\"='$PAST' AND u.email='s.mona@demo.msa.test'")"
STATE="SELECT u.email, b.status, u.points, b.\"markedAt\" IS NOT NULL AS marked, (SELECT count(*) FROM \"PointsEntry\" p WHERE p.\"studentId\"=u.id) AS ledger_rows FROM \"Booking\" b JOIN \"User\" u ON u.id=b.\"studentId\" WHERE b.\"slotId\"='$PAST' ORDER BY u.email;"
LEDGER="SELECT u.email, p.reason, p.\"requestedDelta\" AS requested, p.\"appliedDelta\" AS applied, p.\"balanceAfter\" AS balance, p.\"bookingId\" IS NOT NULL AS has_booking FROM \"PointsEntry\" p JOIN \"User\" u ON u.id=p.\"studentId\" WHERE u.email IN ('s.omar@demo.msa.test','s.mona@demo.msa.test') ORDER BY u.email, p.\"createdAt\";"

say "1. Owner views the past slot's bookings"
api 200 list-bookings ta.hana GET "/api/slots/$PAST/bookings"
check "two BOOKED bookings, mona and omar" '(.bookings|length)==2 and all(.bookings[]; .status=="booked")'
sql "BEFORE: booking status, points, ledger row count" "$STATE"
sql "BEFORE: ledger" "$LEDGER"
P_BEFORE="$(sqlv "SELECT points FROM \"User\" WHERE email='s.omar@demo.msa.test'")"

say "2. ta.hana (owner) marks omar no_show"
api 200 mark-omar-no-show ta.hana PATCH "/api/bookings/$BK_OMAR/status" '{"status":"no_show","note":"Did not attend"}'
check "BookingView status no_show" '.status=="no_show"'
sql "AFTER: booking status, points, ledger row count" "$STATE"
sql "AFTER: ledger" "$LEDGER"
P_AFTER="$(sqlv "SELECT points FROM \"User\" WHERE email='s.omar@demo.msa.test'")"
expect_sql "booking is NO_SHOW" "SELECT status FROM \"Booking\" WHERE id='$BK_OMAR'" NO_SHOW
expect_sql "new ledger row: NO_SHOW requested -3 applied -3" "SELECT reason||' '||\"requestedDelta\"||' '||\"appliedDelta\"||' '||\"balanceAfter\" FROM \"PointsEntry\" WHERE \"bookingId\"='$BK_OMAR'" "NO_SHOW -3 -3 $((P_BEFORE-3))"
expect_sql "points dropped by exactly 3 ($P_BEFORE -> $P_AFTER)" "SELECT $P_BEFORE - points FROM \"User\" WHERE email='s.omar@demo.msa.test'" 3
expect_sql "exactly one ledger row for that booking" "SELECT count(*) FROM \"PointsEntry\" WHERE \"bookingId\"='$BK_OMAR'" 1

# refuse EXPECT LABEL USER BOOKING-ID : the whole J3 state (bookings + points + ledger) must be unchanged
snap() { psql "$DB" -X -At -c "SELECT coalesce(string_agg(b.id||b.status||coalesce(b.\"markedById\",''),',' ORDER BY b.id),'') FROM \"Booking\" b" -c "SELECT string_agg(id||points,',' ORDER BY id) FROM \"User\"" -c "SELECT count(*) FROM \"PointsEntry\"" | md5; }
refuse() {
  local exp="$1" label="$2" user="$3" bk="$4" body="$5" before after
  before="$(snap)"; sql "BEFORE $label" "$STATE"
  api "$exp" "$label" "$user" PATCH "/api/bookings/$bk/status" "$body"
  after="$(snap)"; sql "AFTER $label" "$STATE"
  [ "$before" = "$after" ] && v=PASS || { v=FAIL; FAILS=$((FAILS+1)); }
  printf '**State fingerprint (all bookings + all user points + ledger count): before=%s after=%s → unchanged: %s**\n\n' "$before" "$after" "$v" >> "$T"
}
say "3. Refusals — stored data must not change"
refuse 403 other-ta-same-course ta.karim "$BK_MONA" '{"status":"no_show"}'
check "FORBIDDEN" '.error.code=="FORBIDDEN"'
refuse 404 unassigned-ta ta.lina "$BK_MONA" '{"status":"no_show"}'
check "NOT_FOUND" '.error.code=="NOT_FOUND"'
refuse 409 already-marked ta.hana "$BK_OMAR" '{"status":"no_show"}'
check "ALREADY_MARKED" '.error.code=="ALREADY_MARKED"'

say "4. Too early: a booking whose appointment has not ended"
W="$(week_monday 3)"; D="$(date -j -v+2d -f %Y-%m-%d "$W" +%F)"
C362="$(sqlv "SELECT id FROM \"Course\" WHERE code='CSE362c'")"; G362="$(sqlv "SELECT id FROM \"CourseGroup\" WHERE name='CSE362c-A'")"
note "Setup through the API only: ta.hana creates a future slot, s.sara requests it, ta.hana allocates it. This yields a real BOOKED booking in the future."
api 201 create-future-slot ta.hana POST /api/slots "{\"courseId\":\"$C362\",\"groupId\":\"$G362\",\"mode\":\"in_person\",\"room\":\"J3-F\",\"startsAt\":\"${D}T10:00:00.000Z\",\"endsAt\":\"${D}T10:15:00.000Z\",\"appointmentMinutes\":15}"
FS="$(jq -r .id "$WORK/last.body")"
api 201 sara-requests-future-slot s.sara POST /api/requests "{\"slotId\":\"$FS\",\"priority\":\"green\",\"reason\":\"Quick question on grids.\"}"
api 200 allocate-future-slot ta.hana POST "/api/slots/$FS/allocate"
BK_F="$(sqlv "SELECT id FROM \"Booking\" WHERE \"slotId\"='$FS'")"
sql "future booking is BOOKED and ends in the future" "SELECT b.status, b.\"endsAt\" > now() AS ends_in_future FROM \"Booking\" b WHERE b.id='$BK_F';"
refuse 400 too-early ta.hana "$BK_F" '{"status":"no_show"}'
check "TOO_EARLY" '.error.code=="TOO_EARLY"'
expect_sql "future booking still BOOKED" "SELECT status FROM \"Booking\" WHERE id='$BK_F'" BOOKED
finish
