#!/usr/bin/env bash
# J2 evidence: request an appointment (validation, limits, scope, CSRF) + allocation business rule.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
ev_init J2 "J2 — Request an appointment, refusals, and allocation" "bash scripts/evidence-j2.sh"
reseed
start_server "$WORK/server.log"
Q='SELECT count(*) FROM "Request"'
q() { printf '%s' "$1"; }

W="$(week_monday 2)"   # a clean ISO week two weeks ahead (UTC) so limits start from zero
say "0. Setup (documented): create slots in ISO week starting $W via the API as staff"
login ta.hana; login prof.nadia
C362="$(sqlv "SELECT id FROM \"Course\" WHERE code='CSE362c'")"; G362="$(sqlv "SELECT id FROM \"CourseGroup\" WHERE name='CSE362c-A'")"
C341="$(sqlv "SELECT id FROM \"Course\" WHERE code='CSE341'")"; G341="$(sqlv "SELECT id FROM \"CourseGroup\" WHERE name='CSE341-A'")"
mk() { printf '{"courseId":"%s","groupId":"%s","mode":"in_person","room":"%s","startsAt":"%sT%s:00:00.000Z","endsAt":"%sT%s:00:00.000Z","appointmentMinutes":15,"whatToBring":"%s"}' "$1" "$2" "$3" "$4" "$5" "$4" "$6" "$7"; }
D1="$(date -j -v+1d -f %Y-%m-%d "$W" +%F)"; D2="$(date -j -v+2d -f %Y-%m-%d "$W" +%F)"; D3="$(date -j -v+3d -f %Y-%m-%d "$W" +%F)"
api 201 create-slot-SA ta.hana POST /api/slots "$(mk "$C362" "$G362" J2-A "$D1" 10 11 "J2 slot A")"; SA="$(jq -r .id "$WORK/last.body")"
api 201 create-slot-SB ta.hana POST /api/slots "$(mk "$C362" "$G362" J2-B "$D2" 10 11 "J2 slot B")"; SB="$(jq -r .id "$WORK/last.body")"
api 201 create-slot-SC-cse341 prof.nadia POST /api/slots "$(mk "$C341" "$G341" J2-C "$D3" 10 11 "J2 slot C (CSE341)")"; SC="$(jq -r .id "$WORK/last.body")"
note "Test setup via SQL (enrolment has no API in scope): enrol s.ali in CSE341-A so a third red on a different course is reachable. Without it RED_LIMIT can never be hit because the weekly per-course limit fires first."
sql "enrol s.ali in CSE341-A" "INSERT INTO \"Enrollment\"(\"userId\",\"groupId\") SELECT u.id,'$G341' FROM \"User\" u WHERE u.email='s.ali@demo.msa.test';"
LANG_ID="$(sqlv "SELECT s.id FROM \"Slot\" s JOIN \"Course\" c ON c.id=s.\"courseId\" WHERE c.code='LANG101' LIMIT 1")"
for u in s.mona s.ali s.omar s.youssef; do login $u; done

say "1. Valid request: s.mona, red, slot A"
sql "BEFORE: mona's requests" 'SELECT count(*) AS requests_total, count(*) FILTER (WHERE "studentId"=(SELECT id FROM "User" WHERE email='"'"'s.mona@demo.msa.test'"'"')) AS mona FROM "Request";'
api 201 valid-request s.mona POST /api/requests "{\"slotId\":\"$SA\",\"priority\":\"red\",\"reason\":\"I need feedback on my navigation wireframe.\"}"
check "RequestView: pending, score and breakdown present" '.status=="pending" and (.score|type=="number") and (.scoreBreakdown|length>0) and .priority=="red"'
RID="$(jq -r .id "$WORK/last.body")"
sql "AFTER: the stored row" "SELECT r.id, u.email, r.priority, r.status, r.score, r.\"scoreBreakdown\", r.\"waitlistPosition\", r.\"isGroup\" FROM \"Request\" r JOIN \"User\" u ON u.id=r.\"studentId\" WHERE r.id='$RID';"
expect_sql "stored status" "SELECT status FROM \"Request\" WHERE id='$RID'" PENDING
expect_sql "stored score equals the sum of the stored breakdown" "SELECT (r.score = (SELECT sum((e->>'points')::int) FROM jsonb_array_elements(r.\"scoreBreakdown\") e))::text FROM \"Request\" r WHERE r.id='$RID'" true

# refuse EXPECT LABEL USER BODY  (posts to /api/requests; the Request table row count must not change)
refuse() {
  local exp="$1" label="$2" user="$3" body="$4" b a
  b="$(sqlv "$Q")"; sql "BEFORE $label: total Request rows" "$Q AS total;"
  api "$exp" "$label" "$user" POST /api/requests "$body"
  a="$(sqlv "$Q")"; sql "AFTER $label: total Request rows" "$Q AS total;"
  expect_sql "$label: row count unchanged ($b)" "$Q" "$b"
}
W51="$(python3 -I -c "print(' '.join(['word']*51))")"
say "2. Refusals (each: SQL count before, HTTP, SQL count after)"
refuse 400 reason-51-words s.mona "{\"slotId\":\"$SB\",\"priority\":\"red\",\"reason\":\"$W51\"}"
check "VALIDATION_ERROR with fields.reason" '.error.code=="VALIDATION_ERROR" and (.error.fields.reason|length>0)'
refuse 400 missing-priority s.mona "{\"slotId\":\"$SB\",\"reason\":\"Please help with layout.\"}"
check "VALIDATION_ERROR (priority required)" '.error.code=="VALIDATION_ERROR"'
refuse 400 mass-assignment-score s.mona "{\"slotId\":\"$SB\",\"priority\":\"green\",\"reason\":\"Short reason.\",\"score\":999}"
check "client-supplied score rejected" '.error.code=="VALIDATION_ERROR"'
note "Third red: s.ali creates two reds in the same week through the API (personal on A, group on B), then a third red on the CSE341 slot."
api 201 ali-red-1-personal s.ali POST /api/requests "{\"slotId\":\"$SA\",\"priority\":\"red\",\"reason\":\"Need help structuring my CSS.\"}"
api 201 ali-red-2-group s.ali POST /api/requests "{\"slotId\":\"$SB\",\"priority\":\"red\",\"reason\":\"Our group is blocked on navigation.\",\"onBehalfOfGroup\":true,\"groupQuestions\":\"How do we split the work?\"}"
refuse 400 third-red s.ali "{\"slotId\":\"$SC\",\"priority\":\"red\",\"reason\":\"One more question about databases.\"}"
check "RED_LIMIT" '.error.code=="RED_LIMIT"'
refuse 404 out-of-scope-slot s.mona "{\"slotId\":\"$LANG_ID\",\"priority\":\"green\",\"reason\":\"Can I book this?\"}"
check "NOT_FOUND" '.error.code=="NOT_FOUND"'
refuse 403 suspended-student s.youssef "{\"slotId\":\"$SA\",\"priority\":\"red\",\"reason\":\"Please let me book.\"}"
check "SUSPENDED" '.error.code=="SUSPENDED"'
sql "youssef is suspended in the DB" 'SELECT email, points, "suspendedUntil" > now() AS suspended FROM "User" WHERE email='"'"'s.youssef@demo.msa.test'"'"';'
refuse 403 non-rep-group-request s.omar "{\"slotId\":\"$SA\",\"priority\":\"red\",\"reason\":\"We need group help.\",\"onBehalfOfGroup\":true}"
check "NOT_REPRESENTATIVE" '.error.code=="NOT_REPRESENTATIVE"'
NOCSRF=1 refuse 403 no-csrf-header s.mona "{\"slotId\":\"$SB\",\"priority\":\"green\",\"reason\":\"No token sent.\"}"
check "CSRF" '.error.code=="CSRF"'

say "3. Business rule: allocation on the seeded scenario slot (capacity 2) as the owner ta.hana"
SCN="$(sqlv "SELECT id FROM \"Slot\" WHERE \"whatToBring\" LIKE 'Allocation scenario%'")"
VIEW="SELECT u.email, r.score, r.status, r.\"waitlistPosition\" AS wl_pos, r.\"scoreBreakdown\" AS breakdown FROM \"Request\" r JOIN \"User\" u ON u.id=r.\"studentId\" WHERE r.\"slotId\"='$SCN' ORDER BY r.score DESC, r.\"createdAt\";"
sql "BEFORE allocate: requests on the scenario slot" "$VIEW"
sql "BEFORE: slot + bookings" "SELECT s.\"allocatedAt\", (SELECT count(*) FROM \"Booking\" b WHERE b.\"slotId\"=s.id) AS bookings FROM \"Slot\" s WHERE s.id='$SCN';"
login ta.karim
api 403 allocate-by-non-owner ta.karim POST "/api/slots/$SCN/allocate"
expect_sql "non-owner did not allocate" "SELECT count(*) FROM \"Booking\" WHERE \"slotId\"='$SCN'" 0
api 200 allocate ta.hana POST "/api/slots/$SCN/allocate"
check "allocated 2, waitlisted 2" '.allocated==2 and .waitlisted==2'
sql "AFTER allocate: requests" "$VIEW"
sql "AFTER allocate: bookings (consecutive times)" "SELECT u.email, to_char(b.\"startsAt\",'HH24:MI') AS starts, to_char(b.\"endsAt\",'HH24:MI') AS ends, b.status, to_char(s.\"startsAt\",'HH24:MI') AS slot_start FROM \"Booking\" b JOIN \"User\" u ON u.id=b.\"studentId\" JOIN \"Slot\" s ON s.id=b.\"slotId\" WHERE b.\"slotId\"='$SCN' ORDER BY b.\"startsAt\";"
for pair in "s.ali:90:ALLOCATED:" "s.mona:80:ALLOCATED:" "s.sara:50:WAITLISTED:1" "s.omar:30:WAITLISTED:2"; do
  IFS=: read -r e sc st wp <<<"$pair"
  expect_sql "$e => score $sc, $st, position '${wp:-none}'" "SELECT r.score||' '||r.status||' '||coalesce(r.\"waitlistPosition\"::text,'') FROM \"Request\" r JOIN \"User\" u ON u.id=r.\"studentId\" WHERE r.\"slotId\"='$SCN' AND u.email='$e@demo.msa.test'" "$sc $st $wp"
done
expect_sql "two bookings, second starts exactly appointmentMinutes after the first" "SELECT count(*)||' '||(max(\"startsAt\")-min(\"startsAt\"))::text||' '||(min(\"startsAt\")=(SELECT \"startsAt\" FROM \"Slot\" WHERE id='$SCN'))::text FROM \"Booking\" WHERE \"slotId\"='$SCN'" "2 00:15:00 true"
api 200 allocate-again-idempotent ta.hana POST "/api/slots/$SCN/allocate"
sql "AFTER second allocate call: still exactly 2 bookings" "SELECT count(*) AS bookings FROM \"Booking\" WHERE \"slotId\"='$SCN';"
expect_sql "idempotent: still 2 bookings" "SELECT count(*) FROM \"Booking\" WHERE \"slotId\"='$SCN'" 2
finish
