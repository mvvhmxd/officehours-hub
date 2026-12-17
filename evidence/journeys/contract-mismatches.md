# Contract mismatches (docs/CONTRACTS.md vs observed behaviour)

none

Basis: all four scripted runs (J1, J2, J3, restart) finished with "0 failing assertion(s)", i.e. every status code, error code, SQL count/score/points/allocation check matched docs/CONTRACTS.md. The UI session also matched the contract (valid request 201 with score 60 = red 50 + rep personal 10; U+0085 in the reason -> 400 VALIDATION_ERROR; no-show PATCH 200, points 10 -> 7).
Test-method notes (not contract mismatches): s.ali's enrolment in CSE341-A (needed to reach RED_LIMIT) is inserted by SQL because enrolment has no API; the 400 in the UI run was produced by setting the textarea value (U+0085) through the DOM, because the client mirrors the server's validation and blocks every other invalid reason before sending.
