# Exam date and today's plan

**Tier:** Spec-only · **Status:** draft · **Branch:** study-enhancements (from main)

## Purpose

The README's study plans depend on how long is left ("2 days", "1 week", "3–4 weeks"), and `12-exam-day.md` has a final-week plan from day −7 to day 0, but the app never asks when the exam is. A learner with 160 questions and 173 recall cards cannot see how much to do today. This adds an exam date and a **Today's plan** panel on Progress.

## Requirements

- **R1** Progress's side column gains an **Exam date** panel with a native date input (`type="date"`, `min` = today) and **Save date** and **Clear date** buttons. Saving a valid date at or after today stores it; an empty or earlier date is rejected with **Choose today or a later date.** and nothing is stored. **Clear date** removes it with no confirmation.
- **R2** The date is stored in `ai103.progress.v1` as `plan: { examDate: 'YYYY-MM-DD', day: 'YYYY-MM-DD', unseenAtStart, freshCardsAtStart }`. `sanitizeProgress` keeps `examDate` only if it matches `YYYY-MM-DD` and is a real calendar date, keeps `day` the same way, and keeps the two counts only as non-negative integers; anything else is dropped, and data without `plan` gets `{}`. `v` stays 1. Export, Import and second-tab sync carry it. **Merge import** takes the incoming `examDate` when it has one, otherwise keeps the current one, and drops the day snapshot so it is retaken. **Reset** clears it, and its dialog names the exam date.
- **R3** Days left is the whole number of local calendar days from today to the exam date, so the exam day itself is 0. It is computed from local midnights and rounded, so a daylight-saving change cannot make it off by one.
- **R4** On the first render of Progress on a new local day while an exam date is set, the app records the day snapshot: `day` = today, `unseenAtStart` = questions with no history, `freshCardsAtStart` = cards with no record. It is saved once per day and not changed again that day.
- **R5** With more than 7 days left, the **Today's plan** panel shows:
  - **n days to your exam** with the date.
  - **New questions: done of target**, where target = `ceil(unseenAtStart / (daysLeft − 7))` and done = `unseenAtStart` minus questions with no history now, capped at target. All new material is planned to be seen by day −7, as `12-exam-day.md`'s final-week plan expects.
  - **New recall cards: done of target**, computed the same way from `freshCardsAtStart`.
  - **Due reviews: n**, the current `drillDue()` count, with no target.
  - **Practise new questions**, which starts a Practice set of up to `target − done` questions with no history, through `practiseIds`. It is hidden when that is 0.
  - When a target's `done` reaches it, that line shows **✓**. When every question has history, the questions line reads **Every question seen. Keep Drill and recall cards due-free.**
- **R6** With 1 to 7 days left, the panel shows **n days to your exam**, then that day's row from the **Final week plan** table in `12-exam-day.md`, labelled with its day (for example **Day −3**), then **Due reviews: n**. On day 0 it shows the **Day 0** row. No targets are shown.
- **R7** When the exam date has passed, the panel shows **Your exam date has passed.** with **Clear date** and the date input to set a new one. With no exam date, the panel shows only **Set your exam date to get a daily plan.** and the Exam date controls.
- **R8** `practice/cards.mjs` exports its table reader. `build-quiz.mjs` parses the first table under `## Final week plan` in `12-exam-day.md` into `finalWeek: [{ day: -7, text }, …, { day: 0, text }]` in the payload. It fails validation unless exactly the days −7 to −1 and 0 are present, each with non-empty text. Rows render through `inlineMd`.
- **R9** The plan never shows a predicted score or pass likelihood, and never changes readiness, Drill, or the exam. It is not added to `nextAction()`.
- **R10** `README.md` documents the exam date and **Today's plan** in the Progress row and in the `ai103.progress.v1` description.

## Decisions

- Stored in progress rather than preferences: an exam date is study data and should follow the learner to another machine through export; preferences are device-only by contract. (default)
- New material is planned to finish by day −7, because the pack's own final-week plan uses the last seven days for exams, weak domains, and review rather than first sightings. (default)
- A start-of-day snapshot rather than a live target: a live `ceil(unseen / days)` barely moves as you answer, so it never shows progress. A snapshot gives a fixed target for the day without adding a field to every question record. (default)
- Final-week text is parsed from `12-exam-day.md`, not copied, so the study page stays the only copy, as recall cards do. (default)
- Not added to `nextAction()`: due reviews already lead there, and the plan panel sits beside it on the same screen. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers.

## Out of scope

- Reminders or notifications.
- Plans by domain or by weak skill.
- A calendar view of past days.
- Targets for exams or case studies.

## Existing state

`ai103.progress.v1` gains one optional key, defaulted to `{}`, with no migration. An older build drops `plan` on its next save, as it does for `cards` and `exams`; nothing else is affected.

## Implementation notes

**Order and files**

1. `practice/cards.mjs`: export `tableAfter`. `practice/build-quiz.mjs`: parse and validate `finalWeek`, add it to the payload (R8).
2. `practice/quiz.template.html`:
   - `sanitizeProgress`, `mergeProgress`, the initial `saved`, `resetAllProgress` and the reset dialog (R2).
   - `todayKey()`, `daysLeft()`, `takeDaySnapshot()` and `planState()`, which returns the panel's mode and numbers (R3–R7).
   - `planPanel()` in `progressView`'s side column, above **Recommended next step**, and `plan-save`, `plan-clear` and `plan-new` click actions (R1, R5–R7).
3. `practice/app.test.mjs`, then `README.md` (R10). Run `node practice/build-quiz.mjs` before the tests.

**How each R is tested**

- R1, R2: `app.test.mjs` saves valid, past and empty dates through the click handler, round-trips `sanitizeProgress` with good and bad plans, merges, and resets.
- R3: `app.test.mjs` asserts `daysLeft` for today, tomorrow, and a date across a daylight-saving change, by passing a fixed "now".
- R4, R5: `app.test.mjs` sets a date 17 days out with known unseen counts, asserts the target, answers questions and asserts `done` rises while the target stays, and that **Practise new questions** starts a set of the right size.
- R6, R7: `app.test.mjs` asserts the panel for 3 days left, day 0, a past date, and no date.
- R8: `app.test.mjs` asserts the eight `finalWeek` rows; a parser test with a missing day reports an error.
- R9: `app.test.mjs` asserts `weightedReadiness()` and `nextAction()` are unchanged by setting a date.
- A browser check covers the date input, both themes, and narrow width.
