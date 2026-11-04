# Next due date on Drill

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

When nothing is due, Drill says only that it unlocks on its own schedule. A learner deciding
whether to come back tonight or tomorrow has to guess. The earliest future `due` timestamp is
already stored; showing it costs one scan.

## Requirements

- **R1** `nextDue()` returns the earliest `due` timestamp strictly after `Date.now()` among bank
  questions with history (`hasHistory`), or `null` when none is future.
- **R2** The **Drill schedule** panel adds a row **Next due** whose value is
  `YYYY-MM-DD (in N day(s))` using `todayKey(new Date(due))` and `daysUntil(due)`, **today** when
  `daysUntil` is 0, or **—** when `nextDue()` is null. Singular is **1 day**.
- **R3** No stored data changes, no new key, and no change to the drill set, schedule, or start
  button.
- **R4** The README Drill row mentions the next due date.
- **R5** Tests cover a future date, the singular, an empty schedule, and that a past `due` is not
  reported.

## Decisions

- Future only: an overdue question is already handled by the due count and the start button.
- Read-only: the row is derived on each render, so it stays correct after an answer.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- A notification or reminder.
- Per-domain next due dates.
- Changing the 1 / 3 / 7 / 21-day schedule.

## Existing state

No stored data changes; `saved.questions[*].due` already exists.

## Implementation notes

1. `practice/quiz.template.html`: `nextDue()` and the Drill schedule row.
2. `practice/app.test.mjs`: future, singular, empty, past.
3. `README.md` (R4). Rebuild with `node practice/build-quiz.mjs` before tests.
