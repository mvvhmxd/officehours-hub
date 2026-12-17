# OfficeHours Hub — product truth

> Drafted from the author's handwritten notebook (6 photographs, 2026-12-10) plus the
> frozen API contract on `main`. Product truth only: no visual decisions here.

## What it is

A university office-hours exchange for one faculty. Students request a finite number of
appointment slots held by TAs and professors; a priority-and-points allocator decides who
gets each seat. Around that core sit identity (who you are on campus), portfolio (what
you have earned), and team formation (who you build with).

## Who uses it

- **Student** — finds a slot, states why they need it, waits for allocation, shows up.
  Carries reliability points; attendance adds, no-shows subtract, and a deficit suspends.
- **TA** — holds slots for assigned courses, marks attendance, verifies student portfolio
  claims, announces projects and hackathons.
- **Professor ("Doctor" in the notes)** — as TA, plus authority over course-wide
  announcements.
- **Admin** — verifies portfolio claims alongside TAs. No UI in this pass.

## The jobs

1. **Sign in / sign up.** University email → emailed verification code → student/staff ID
   and password → portfolio build-up → personal identity. A verified device stays trusted
   for 3 months; an account may trust 2 devices at once.
2. **Personal identity (every role).** Name, profile picture, age, faculty, department,
   and a motivation sentence capped at 15 words.
3. **Portfolio build-up (student).** CGPA, enrolled courses, and extracurricular
   achievements in four kinds — courses, hackathons, production projects, academic
   research. Every achievement is *claimed* by the student and must be **checked and
   verified by an admin or a TA** before it counts.
4. **Portfolio build-up (TA / professor).** Courses involved in, and office hours per week.
5. **Request a slot.** Home → courses → pick a course → pick a TA or professor → pick
   in-person or online → pick an available slot → the allocator checks priority → within
   12 hours an acceptance or rejection reaches the student with the time. A **red**
   (urgent) priority request cannot be submitted without a written reason.
6. **Team build-up (project / hackathon).** A course TA or professor announces a project
   with details and team specification; or any TA or professor announces an independent
   hackathon or project; or a student searches for teammates for extracurricular work,
   subject to approval. Every announcement carries a project picture, description, a
   source or rubric link, the team specification, and who is authorised to join —
   minimum GPA, year level, and minimum previous-course project marks. After the team
   deadline the owning professor or TA receives a spreadsheet of teams, names, IDs,
   groups, and the titles selected or created.
7. **First run.** After the first sign-up, an illustrated tour of the features and rules.

## Profiles, as sketched

- **Student profile:** a customised background band, profile picture, name, level and
  CGPA, then the top 3 achievements.
- **Doctor / TA profile:** faculty and department marks flanking the picture, name, the
  courses they teach, then their office-hours slots.

## Rules that constrain the UI

- Reason text on a request: 50 words maximum (server-enforced).
- Motivation sentence: 15 words maximum.
- Red priority requires a reason before submit.
- An achievement is never shown as fact until verified; claimed and verified are
  visually distinct states.
- Points, suspension, and allocation outcomes are the server's to decide. The client
  never computes or predicts them.

## What the API actually provides today

`docs/CONTRACTS.md` on `main` freezes: `id`, `name`, `email`, `role`, `points`,
`suspendedUntil`, plus courses, slots, requests, bookings, points history, and the
matchmaker. **Nothing in jobs 1–4, 6 and 7 above exists in the contract.** Those surfaces
are built here against a local, clearly-isolated store, and `docs/API-ADDITIONS.md`
lists every endpoint and field the server must add to make them real.
