#!/usr/bin/env bash
# Restart proof: data written through the API survives a server process kill + restart (stored in PostgreSQL).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
ev_init restart "Restart proof — state survives a server restart" "bash scripts/restart-proof.sh"
reseed
start_server "$WORK/server-1.log"; PID1="$SERVER_PID"
for u in ta.hana s.mona s.omar; do login $u; done

say "1. Create a J2 request and a J3 mark (server PID $PID1)"
W="$(week_monday 4)"; D="$(date -j -v+1d -f %Y-%m-%d "$W" +%F)"
C362="$(sqlv "SELECT id FROM \"Course\" WHERE code='CSE362c'")"; G362="$(sqlv "SELECT id FROM \"CourseGroup\" WHERE name='CSE362c-A'")"
api 201 create-slot ta.hana POST /api/slots "{\"courseId\":\"$C362\",\"groupId\":\"$G362\",\"mode\":\"in_person\",\"room\":\"R-1\",\"startsAt\":\"${D}T10:00:00.000Z\",\"endsAt\":\"${D}T11:00:00.000Z\",\"appointmentMinutes\":15}"
SL="$(jq -r .id "$WORK/last.body")"
api 201 j2-request s.mona POST /api/requests "{\"slotId\":\"$SL\",\"priority\":\"red\",\"reason\":\"Restart proof request.\"}"
PAST="$(sqlv "SELECT id FROM \"Slot\" WHERE room='C3.204' AND \"whatToBring\" IS NULL AND \"endsAt\" < now() - interval '2 days' LIMIT 1")"
BK="$(sqlv "SELECT b.id FROM \"Booking\" b JOIN \"User\" u ON u.id=b.\"studentId\" WHERE b.\"slotId\"='$PAST' AND u.email='s.omar@demo.msa.test'")"
api 200 j3-mark ta.hana PATCH "/api/bookings/$BK/status" '{"status":"no_show"}'

SNAP="SELECT 'req' k, r.id, u.email, r.status::text, r.score, r.\"scoreBreakdown\"::text v FROM \"Request\" r JOIN \"User\" u ON u.id=r.\"studentId\"
UNION ALL SELECT 'booking', b.id, u.email, b.status::text, 0, coalesce(b.\"markedById\",'') FROM \"Booking\" b JOIN \"User\" u ON u.id=b.\"studentId\"
UNION ALL SELECT 'points', p.id, u.email, p.reason::text, p.\"appliedDelta\", p.\"balanceAfter\"::text FROM \"PointsEntry\" p JOIN \"User\" u ON u.id=p.\"studentId\"
UNION ALL SELECT 'user', u.id, u.email, u.points::text, 0, coalesce(u.\"suspendedUntil\"::text,'') FROM \"User\" u ORDER BY 1,3,2"
capture() { # phase
  say "$1: captured state"
  api 200 "$1-requests-mine-mona" s.mona GET /api/requests/mine; cp "$WORK/last.body" "$WORK/$1-mine.json"
  api 200 "$1-points-omar" s.omar GET /api/me/points;   cp "$WORK/last.body" "$WORK/$1-points-omar.json"
  api 200 "$1-points-mona" s.mona GET /api/me/points;   cp "$WORK/last.body" "$WORK/$1-points-mona.json"
  sql "$1 database snapshot" "$SNAP;"
  psql "$DB" -X -At -F '|' -c "$SNAP" > "$WORK/$1-sql.txt"
}
capture BEFORE-RESTART

say "2. STOP the server (kill PID $PID1) and prove it is down"
stop_server
{ printf '```text\n$ kill %s\n$ curl -sS --max-time 3 %s/api/health\n' "$PID1" "$BASE"
  set +e; curl -sS --max-time 3 "$BASE/api/health" 2>&1; echo "curl exit code: $?"; set -e
  printf '$ lsof -i tcp:%s -sTCP:LISTEN\n' "$API_PORT"; lsof -i tcp:$API_PORT -sTCP:LISTEN || echo "(nothing listening)"; printf '```\n\n'; } >> "$T"
if curl -s -o /dev/null --max-time 3 "$BASE/api/health"; then FAILS=$((FAILS+1)); echo "server still up" >&2; fi
sql "data is still in PostgreSQL while the API is down" 'SELECT count(*) AS requests, (SELECT count(*) FROM "PointsEntry") AS points_rows FROM "Request";'

say "3. START the server again (new process)"
start_server "$WORK/server-2.log"; PID2="$SERVER_PID"
note "Old PID $PID1, new PID $PID2. The cookie jars were NOT recreated: sessions live in the Session table, so the same cookies keep working."
[ "$PID1" != "$PID2" ] && v=PASS || { v=FAIL; FAILS=$((FAILS+1)); }
note "**New process has a different PID → $v**"
capture AFTER-RESTART

say "4. Diff of before vs after"
for f in mine points-omar points-mona; do
  if diff <(jq -S . "$WORK/BEFORE-RESTART-$f.json") <(jq -S . "$WORK/AFTER-RESTART-$f.json") >/dev/null; then v=PASS; else v=FAIL; FAILS=$((FAILS+1)); fi
  { printf '**diff <(jq -S . before) <(jq -S . after) for %s → %s**\n```text\n' "$f" "$v"; diff <(jq -S . "$WORK/BEFORE-RESTART-$f.json") <(jq -S . "$WORK/AFTER-RESTART-$f.json") && echo "(no differences)"; printf '```\n\n'; } >> "$T"
done
if diff "$WORK/BEFORE-RESTART-sql.txt" "$WORK/AFTER-RESTART-sql.txt" >/dev/null; then v=PASS; else v=FAIL; FAILS=$((FAILS+1)); fi
{ printf '**diff of the SQL snapshot → %s**\n```text\n' "$v"; diff "$WORK/BEFORE-RESTART-sql.txt" "$WORK/AFTER-RESTART-sql.txt" && echo "(no differences)"; printf '```\n\n'; } >> "$T"
check_ok() { :; }
for f in mine points-omar points-mona; do cp "$WORK/BEFORE-RESTART-$f.json" "$OUT/before-$f.json"; cp "$WORK/AFTER-RESTART-$f.json" "$OUT/after-$f.json"; done
finish
