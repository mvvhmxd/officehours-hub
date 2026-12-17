# Diagnosis 01 — a test that passed locally and failed in CI (insufficient initial evidence)

**Date:** 16 December 2026 · **Found by:** GitHub Actions CI run `49673270976` (commit `f7439e5`) · **Status:** fixed and verified

## 1. Symptom

The full test suite passed on the developer's Mac (145/145), but the first CI run on GitHub failed one test:

```
× PATCH / cancel / DELETE > deleting a slot with a request returns 409 SLOT_NOT_EMPTY and keeps the slot
PrismaClientKnownRequestError: Unique constraint failed on the fields: (`slotId`,`studentId`)
Tests  1 failed | 144 passed (145)
```

Raw log: [`insufficient-evidence-01-ci-failure.log`](insufficient-evidence-01-ci-failure.log).

## 2. Why the first evidence was not enough

The CI log shows *where* it failed (the test's own setup step that inserts a request for student `s.sara`) and *what* the database refused (a duplicate `(slotId, studentId)` pair). It does not show *which slot* the test had picked, and the same commit, seed and test passed locally. From the log alone the cause could have been any of:

1. a seed difference between machines (CI runs in UTC, the Mac in Africa/Cairo; seed slots are placed at fixed local hours);
2. leftover data from an earlier test (state leaking between tests);
3. a race between tests running in parallel;
4. the test selecting a different slot on each machine.

## 3. Further evidence gathered

| Question | Evidence collected | Result |
|---|---|---|
| Do tests share state? | `beforeEach(resetDb)` in the file; `fileParallelism: false` in `vitest.config.ts` | No: the database is reset and re-seeded before every test, files run one at a time → rules out (2) and (3) |
| Which slots can the test's query return? | SQL on the seeded DB: future, unallocated, in-person slots owned by `ta.hana`, with a count of `s.sara`'s requests on each | **Two** rows match. One (`2026-12-18 07:00`) is the allocation-scenario slot, where the seed already gives `s.sara` a pending request |
| Does the query fix an order? | `prisma.slot.findFirstOrThrow({ where: … })` in `server/tests/slotsAdmin.test.ts:97` | **No `orderBy`.** PostgreSQL may return either row; which one depends on physical row order and the query plan, which differ between machines |
| Is it consistently CI vs local? | CI history: run `49673270976` (commit `f7439e5`) failed; run `49673892625` (commit `0bddb10`, same test code, not yet fixed) **passed** | Intermittent even within CI → points to non-deterministic selection, not a fixed machine difference (weakens hypothesis 1) |
| Can the CI failure be reproduced on demand? | Forced the order to `startsAt asc` so the scenario slot is chosen first, re-ran the file locally | **Same failure, same error** — [`insufficient-evidence-01-reproduced.log`](insufficient-evidence-01-reproduced.log) |

## 4. Root cause

The test helper `futureSlot()` assumed "any future slot of ta.hana" was empty. The query had no `ORDER BY` and no "has no requests" condition, so on the CI database it returned the scenario slot that already holds Sara's request, and inserting a second request for the same student violated the `@@unique([slotId, studentId])` constraint. Hypothesis (1) was a contributing factor at most; the defect is the non-deterministic selection.

This was a **test defect, not an application defect**: the unique constraint did exactly what the design intends (one request per student per slot).

## 5. Fix

`server/tests/slotsAdmin.test.ts:96-97` — select deterministically and only slots without requests:

```ts
prisma.slot.findFirstOrThrow({
  where: { owner: { email: email(owner) }, startsAt: { gt: new Date() }, allocatedAt: null,
           mode: 'IN_PERSON', requests: { none: {} } },
  orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
});
```

## 6. Verification

- Locally, with the forced order that reproduced the bug: 23/23 pass — [`insufficient-evidence-01-fixed.log`](insufficient-evidence-01-fixed.log).
- Full suite locally: see `evidence/quality/`.
- CI: run `49674392115` on commit `ddf9721` (the fix) — **success** (145/145).

## 7. Lesson and follow-up

Any query that picks "a" row in a test must state an order and the exact property the test relies on. Remaining unordered `findFirst` calls in `tests/permissions.test.ts` and `tests/j3.test.ts` were reviewed: their filters match one row each in the seed, or the assertions hold for every matching row. They are listed in `docs/known-issues.md` to add explicit `orderBy` as a hardening step.

> Note on commit hashes: on 16 December 2026 the commit messages were rewritten to remove an automated co-author line, which changed every hash but not the code (identical tree). This file uses the new hashes; the GitHub Actions run pages still show the original ones (f7439e5 was 615c881, 0bddb10 was 06ed5c8, ddf9721 was 96a1447).
