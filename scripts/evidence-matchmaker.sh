#!/usr/bin/env bash
# Project matchmaker evidence: save a profile, refuse invalid input, scope (404), suggestions order.
# Run against the matchmaker database: EV_DB=postgresql://balash@localhost:5432/officehours_mm EV_API_PORT=3501 bash scripts/evidence-matchmaker.sh
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
ev_init matchmaker "Project matchmaker — profile, validation, scope, suggestions" "bash scripts/evidence-matchmaker.sh"
reseed
start_server "$WORK/server.log"
ALI="(SELECT id FROM \"User\" WHERE email='s.ali@demo.msa.test')"
Q="SELECT skills::text||' | '||coalesce(note,'-')||' | '||\"lookingForTeam\" FROM \"ProjectProfile\" WHERE \"userId\"=$ALI"
login s.ali; login s.layla

say "1. Valid PUT: s.ali updates the profile in CSE362c"
sql "BEFORE: s.ali's stored profile" "SELECT skills, note, \"lookingForTeam\" FROM \"ProjectProfile\" WHERE \"userId\"=$ALI;"
api 200 put-valid s.ali PUT /api/matchmaker/CSE362c/profile '{"skills":["backend","database","testing"],"note":"I want to build a booking tool.","lookingForTeam":true}'
check "profile returned with the 3 skills" '.courseCode=="CSE362c" and (.skills|length)==3 and .lookingForTeam==true'
sql "AFTER: the stored row" "SELECT skills, note, \"lookingForTeam\" FROM \"ProjectProfile\" WHERE \"userId\"=$ALI;"
expect_sql "stored skills, note, flag" "$Q" '{backend,database,testing} | I want to build a booking tool. | true'

say "2. Invalid PUT: six skills is refused and the stored row is unchanged"
BEFORE="$(sqlv "$Q")"
sql "BEFORE six skills" "SELECT skills FROM \"ProjectProfile\" WHERE \"userId\"=$ALI;"
api 400 put-six-skills s.ali PUT /api/matchmaker/CSE362c/profile '{"skills":["frontend","backend","database","ui_design","testing","security"],"lookingForTeam":true}'
check "VALIDATION_ERROR with fields.skills" '.error.code=="VALIDATION_ERROR" and (.error.fields.skills|length>0)'
sql "AFTER six skills" "SELECT skills FROM \"ProjectProfile\" WHERE \"userId\"=$ALI;"
expect_sql "row unchanged" "$Q" "$BEFORE"

say "3. Scope: s.layla (LANG101 only) cannot use CSE362c"
LB="$(sqlv 'SELECT count(*) FROM "ProjectProfile"')"
api 404 layla-put-other-course s.layla PUT /api/matchmaker/CSE362c/profile '{"skills":["testing"],"lookingForTeam":true}'
check "NOT_FOUND" '.error.code=="NOT_FOUND"'
expect_sql "no profile row added ($LB)" 'SELECT count(*) FROM "ProjectProfile"' "$LB"

say "4. Suggestions for s.ali: Mona (4) before Sara (3, after the PUT above ali also has testing); Omar is not looking; no email or points"
api 200 suggestions s.ali GET /api/matchmaker/CSE362c/suggestions
check "order mona, sara" '[.items[].student.name]==["Mona Ezzat","Sara Nabil"]'
check "scores 4 and 3" '[.items[].score]==[4,3]'
check "no email or points keys" '[.items[]|keys[]]|index("email")==null and index("points")==null'
sql "who is looking for a team (the data behind the list)" "SELECT u.name, p.skills, p.\"lookingForTeam\" FROM \"ProjectProfile\" p JOIN \"User\" u ON u.id=p.\"userId\" ORDER BY u.name;"
finish
