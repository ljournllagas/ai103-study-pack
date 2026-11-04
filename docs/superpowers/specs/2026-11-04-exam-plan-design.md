# Exam date and today's plan

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

The README's study plans depend on how long is left ("2 days", "1 week", "3–4 weeks"), and `12-exam-day.md` has a final-week plan from day −7 to day 0, but the app never asks when the exam is. A learner with 160 questions and 197 recall cards cannot see how much to do today. This adds an exam date and a **Today's plan** panel on Progress.

## Requirements

- **R1** Progress's side column gains one panel, **Today's plan**, built by `planPanel()` and placed above **Recommended next step**. In every state its last part is the date controls: a native date input labelled **Exam date** (`type="date"`, `min` = today, prefilled with the stored date), **Save date**, and, when a date is stored, **Clear date**. Saving a date at or after today stores it and retakes today's snapshot (R4); an empty or earlier date is rejected with the visible status **Choose today or a later date.** and nothing is stored. **Clear date** sets `plan` to `{}`, with no confirmation.
- **R2** The date is stored in `ai103.progress.v1` as `plan: { examDate: 'YYYY-MM-DD', day: 'YYYY-MM-DD', unseenAtStart, freshCardsAtStart }`. `sanitizeProgress` keeps `examDate` only if it matches `YYYY-MM-DD` and is a real calendar date, and keeps the day snapshot (`day`, `unseenAtStart`, `freshCardsAtStart`) only as a whole: `day` a valid date and both counts non-negative integers, otherwise all three are dropped. Anything else is dropped, and data without `plan` gets `{}`. `v` stays 1. Export, Import and second-tab sync carry it. **Merge import** takes the incoming `examDate` when it has one, unless it has passed and the current one has not (amended after the whole-branch review), otherwise keeps the current one, and drops the day snapshot so it is retaken. **Reset** clears it, and its dialog text becomes **Deletes every saved answer, note, recall card history, exam history, exam date, and Drill schedule on this device. Export a backup first if you need it. This cannot be undone.**
- **R3** Days left is the whole number of local calendar days from today to the exam date, so the exam day itself is 0. It is computed from local midnights and rounded, so a daylight-saving change cannot make it off by one.
- **R4** ~~On the first render of Progress on a new local day~~ The first time a new local day is seen while an exam date is set, whether by recording an answer, grading a recall card, or computing the plan, and before that answer is recorded, the app records the day snapshot: `day` = today, `unseenAtStart` = questions with no history, `freshCardsAtStart` = cards with no record. It is saved once per day and not changed again that day.
- **R5** With more than 7 days left, the panel shows:
  - **n days to your exam (YYYY-MM-DD)**, with **day** in the singular for 1 here and in R6. The date is shown as the stored `YYYY-MM-DD` string, never re-parsed, so it cannot shift by a time zone.
  - **New questions: done of target**, where target = `ceil(unseenAtStart / (daysLeft − 7))` and done = `unseenAtStart` minus questions with no history now, clamped to `0..target`, so a **Reset history**, an import, or a rebuild mid-day can never show negative progress. All new material is planned to be seen by day −7, as `12-exam-day.md`'s final-week plan expects.
  - **New recall cards: done of target**, computed the same way from `freshCardsAtStart`.
  - **Due reviews: n**, the current `drillDue()` count, with no target.
  - **Practise new questions**, which starts a Practice set through `practiseIds` from a random sample of up to `target − done` questions with no history. A random sample lands close to the bank's own domain mix, rather than the bank's storage order, which runs one domain at a time. It is hidden when `target − done` is 0 or no question is unseen.
  - When `done` reaches the target, including a target of 0, the line shows **✓**. When no question is unseen, the questions line instead reads **Every question seen. Keep Drill due-free.** When no card is unseen, the cards line reads **Every recall card seen.**
- **R6** With 1 to 7 days left, the panel shows **n days to your exam (YYYY-MM-DD)**, then that day's row from the **Final week plan** table in `12-exam-day.md`, labelled with its day (for example **Day −3**) and followed by the caption **From the final week plan in 12-exam-day.md.**, then **Due reviews: n**. If any question has no history, it adds **n questions not seen yet.** (**question** for 1)** This close to the exam, favour your weakest domains over new material.** On day 0 the first line is **Your exam is today.** and the **Day 0** row is shown the same way. No targets are shown.
- **R7** When the exam date has passed, the panel shows **Your exam date has passed.** with **Clear date** and the date input to set a new one. With no exam date, the panel shows only **Set your exam date to get a daily plan.** and the Exam date controls.
- **R8** `practice/cards.mjs` exports its table reader. `build-quiz.mjs` parses the first table under `## Final week plan` in `12-exam-day.md` into `finalWeek: [{ day: -7, text }, …, { day: 0, text }]` in the payload. It fails validation unless exactly the days −7 to −1 and 0 are present, each with non-empty text. Rows render through `inlineMd`.
- **R9** The plan never shows a predicted score or pass likelihood, and never changes readiness, Drill, or the exam. It is not added to `nextAction()`.
- **R10** `README.md` documents the exam date and **Today's plan** in the Progress row and in the `ai103.progress.v1` description.

## Decisions

- Stored in progress rather than preferences: an exam date is study data and should follow the learner to another machine through export; preferences are device-only by contract. (default)
- New material is planned to finish by day −7, because the pack's own final-week plan uses the last seven days for exams, weak domains, and review rather than first sightings. (default)
- A start-of-day snapshot rather than a live target: a live `ceil(unseen / days)` barely moves as you answer, so it never shows progress. A snapshot gives a fixed target for the day without adding a field to every question record. (default)
- Final-week text is parsed from `12-exam-day.md`, not copied, so the study page stays the only copy, as recall cards do. (default)
- R4 amended after code review: the snapshot was only taken when Progress rendered, so morning work in a tab left open overnight never counted towards today. It now runs before any answer and in `planState()`. (default)
- With 8 days left the questions target is every unseen question in one day. That is the honest arithmetic for planning to finish new material by day −7; the README's "2 days" and "1 week" plans cover short runways. (default)
- Not added to `nextAction()`: due reviews already lead there, and the plan panel sits beside it on the same screen. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers. The spec cleared review at 8/10 with zero blockers in round 2; approval was automatic under that same instruction, so the user has not read it.

## Out of scope

- Reminders or notifications.
- Plans by domain or by weak skill.
- A calendar view of past days.
- Targets for exams or case studies.

## Existing state

`ai103.progress.v1` gains one optional key, defaulted to `{}`, with no migration. An older build drops `plan` on its next save, as it does for `cards` and `exams`; nothing else is affected.

## Implementation notes

**Order and files**

1. `practice/cards.mjs`: export `tableAfter` and add `parseFinalWeek(md)`, returning `{ finalWeek, errors }`. `practice/build-quiz.mjs`: call it, fail on its errors with the card errors, add `finalWeek` to the payload (R8).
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
