#!/usr/bin/env bash
# J1 evidence: student finds office hours (filters, scope, auth). Run: bash scripts/evidence-j1.sh
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
ev_init J1 "J1 — Find a slot (filters, course scope, authentication)" "bash scripts/evidence-j1.sh"
reseed
start_server "$WORK/server.log"

say "0. Database state (fresh seed)"
sql "slots by course" 'SELECT c.code AS course, s.mode, s.status, to_char(s."startsAt",'"'"'YYYY-MM-DD HH24:MI'"'"') AS starts_utc, u.name AS owner
FROM "Slot" s JOIN "Course" c ON c.id=s."courseId" JOIN "User" u ON u.id=s."ownerId"
WHERE s."startsAt" > now() ORDER BY c.code, s."startsAt";'
sql "s.ali is enrolled only in CSE362c-A" 'SELECT u.email, g.name AS "group" FROM "Enrollment" e JOIN "User" u ON u.id=e."userId" JOIN "CourseGroup" g ON g.id=e."groupId" WHERE u.email='"'"'s.ali@demo.msa.test'"'"';'

LANG_ID="$(sqlv "SELECT s.id FROM \"Slot\" s JOIN \"Course\" c ON c.id=s.\"courseId\" WHERE c.code='LANG101' LIMIT 1")"
DAY="$(sqlv "SELECT to_char(s.\"startsAt\" AT TIME ZONE 'UTC','YYYY-MM-DD') FROM \"Slot\" s JOIN \"Course\" c ON c.id=s.\"courseId\" WHERE c.code='CSE362c' AND s.mode='ONLINE' AND s.\"startsAt\" > now() ORDER BY s.\"startsAt\" LIMIT 1")"

say "1. Login as s.ali (student)"
login s.ali

say "2. Filtered list: course=CSE362c, mode=online, available=true"
api 200 slots-course-online-available s.ali GET '/api/slots?course=CSE362c&mode=online&available=true'
check "only CSE362c slots" '.items | length > 0 and all(.[]; .course.code=="CSE362c")'
check "only online slots (room is null)" '.items | all(.[]; .room == null)'
check "no meetingLink leaked in the list" '[.items[] | has("meetingLink")] | any | not'
check "every slot still has free capacity" '.items | all(.[]; .remaining > 0)'
sql "DB count of future OPEN online CSE362c slots (must equal list length)" 'SELECT count(*) FROM "Slot" s JOIN "Course" c ON c.id=s."courseId" WHERE c.code='"'"'CSE362c'"'"' AND s.mode='"'"'ONLINE'"'"' AND s.status='"'"'OPEN'"'"' AND s."startsAt" > now();'

say "3. Day filter variant: course=CSE362c&mode=online&day=$DAY"
api 200 slots-day-filter s.ali GET "/api/slots?course=CSE362c&mode=online&day=$DAY"
check "day filter returns that day's slot only" ".items | length > 0 and all(.[]; .startsAt | startswith(\"$DAY\"))"
api 200 slots-all-visible s.ali GET '/api/slots'
check "unfiltered list contains no LANG101 slot (scope)" '.items | all(.[]; .course.code != "LANG101")'

say "4. Scope proof: a LANG101 slot EXISTS in the database but is invisible to s.ali"
sql "LANG101 slot exists" 'SELECT s.id, c.code, s.mode, s.room, s.status FROM "Slot" s JOIN "Course" c ON c.id=s."courseId" WHERE c.code='"'"'LANG101'"'"';'
api 404 lang-slot-detail s.ali GET "/api/slots/$LANG_ID"
check "error body is NOT_FOUND (not 403: existence is not leaked)" '.error.code=="NOT_FOUND"'

say "5. Authentication: logged-out requests"
api 401 slots-anonymous - GET '/api/slots?course=CSE362c'
check "UNAUTHENTICATED" '.error.code=="UNAUTHENTICATED"'
api 204 logout s.ali POST /api/auth/logout
api 401 slots-after-logout-old-cookie s.ali GET '/api/slots'
check "old cookie no longer works" '.error.code=="UNAUTHENTICATED"'
sql "session row removed/expired for s.ali" 'SELECT count(*) AS sessions_of_ali FROM "Session" s JOIN "User" u ON u.id=s."userId" WHERE u.email='"'"'s.ali@demo.msa.test'"'"';'
finish
