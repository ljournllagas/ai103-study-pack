# Exam history and review

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

The README tells the learner to quiz until they score above 85% in every domain, but a finished exam vanishes on reload, so that trend cannot be seen. Three small changes make the exam simulation useful as a study signal:

1. Finished attempts are kept, with per-domain scores and the missed questions.
2. Review lists show the option text, not just letters, so a missed question can be studied from the screen.
3. The last question leads to a review step instead of ending the exam, as the real exam does.

## Requirements

- **R1** `finishExam` appends one attempt to `saved.exams`, for a normal finish, a deadline reached in the app, and a deadline passed while away. An abandoned exam adds nothing. Calling `finishExam` on an already finished exam adds nothing.
- **R2** An attempt is `{ at, correct, total, answered, domains, missed, expiredAway }`. `at` is `Date.now()`. `domains` maps each domain id in the attempt to `[correct, total]`. `missed` is the ids of questions unanswered or answered wrongly. `expiredAway` is a boolean.
- **R3** `sanitizeProgress` keeps a valid `exams` array, sorted oldest first, newest 20 only. A non-object entry is dropped. An entry is also dropped when `at` is not a finite number in `0..8.64e15` (the valid `Date` range), or `total` is not a positive integer, or `correct` is not an integer in `0..total`. A non-numeric `answered` becomes 0, and `answered` is clamped to `0..total`. A missing or non-object `domains` becomes `{}`. A domain pair is dropped unless its id is known and it is two integers with `0 <= correct <= total` and `total > 0`. A non-array `missed` becomes `[]`, and unknown question ids are removed from it. `expiredAway` is coerced to a boolean. A missing or non-array `exams` becomes `[]`. `v` stays 1.
- **R4** `recordExam` applies the same cap of 20, dropping the oldest.
- **R5** **Export progress**, **Import** and second-tab sync carry `exams`. **Merge import** takes the union, with entries that have the same `at` and `correct` counted once, then applies R3's order and cap. **Reset** clears `exams`, and its dialog text names exam history.
- **R6** `examHistoryPanel()` renders a panel titled **Past attempts**:
  - The header shows **n attempts** (with **newest 20 kept** once there are 20), and **Best** and **Latest** percentages across the kept attempts. Every percentage is `Math.round(correct / total * 100)`, as `examResult` computes it, so the badge agrees with the results screen.
  - It lists the newest 5 attempts, newest first. Each row shows the local date, `YYYY-MM-DD` via `toLocaleDateString('en-CA')`, the percentage, a badge reading **Pass** when the percentage is at least `PASS_MARK` and otherwise **Below pass**, and a line with each domain's label and percentage.
  - A row with `expiredAway` also shows **time expired**.
  - A row with a non-empty `missed` has a **Practise n missed** `btn sm` button, never primary, using the existing `practise-missed` action with `data-ids`. It is omitted if no id in `missed` still exists, and omitted on every row while an exam is live. It replaces any active Practice queue without confirming, as weak-skill links do through `startSkill`.
- **R7** The panel appears on Exam home, with the title and only this message when there are no attempts: **Finish a simulation and it appears here, with per-domain scores.** It appears on Progress in the main column after **Skills to revisit**, and only when at least one attempt exists. It also appears on the exam results screen, at the end of the main column, including the attempt just finished.
- **R8** The panel never shows a predicted score or a pass likelihood, per the contract. Its footer reads **Each attempt describes that attempt only. It is not a prediction of your official exam score.**
- **R9** `reviewDetails` lists, under each summary, the learner's selected options and the correct options as `letter. full option text`, with **Not answered** when nothing was picked. It keeps the explanation, source link and **Copy re-learn prompt** button. This applies everywhere `reviewDetails` is used.
- **R10** On the last exam question the primary button reads **Review and finish** and opens the question grid. `Enter` on the last question does the same. Neither finishes the exam. Exam keys (`1`–`9`, `F`, `Enter`) act only when `ex.view === 'question'`, so they do nothing on the grid or the results screen, and `Enter` on a focused grid button activates that button. `Escape` on the grid still returns to the question, as it does today. On the question view, `Enter` on a focused button other than an option or the primary button activates that button; focused options and the primary button keep advancing.
- **R11** The main panel of the question grid has a **Finish exam** primary button, below the question buttons and above the legend, visible on every visit, which calls `finishExam`. Beside it the grid shows **n unanswered** and **n flagged**, with text saying unanswered questions count wrong when n > 0. **Return to current question** in the side panel stops being primary. The grid's head shows the same live `#clock` block as the question screen, replacing the static **Time left** stat. No confirmation dialog is added, because the contract's closed list of confirmations does not include finishing.
- **R12** Leaving the last question for the grid calls `syncExamProgress`, `pauseDwell` and `saveExam`, sets the view to `grid`, and focuses `#gridHeading`.
- **R13** `README.md` describes attempt history and the review step in the destinations table and under the `ai103.progress.v1` description.

## Decisions

- Stored in the progress key: the contract keeps `ai103.exam.v1` for the live snapshot only and says it is cleared on finish, and history should travel with an export. (default)
- History keeps missed question ids, not the learner's picks. Option positions are rebalanced at build time, so stored indices can point to the wrong text after questions are added. "Practise missed" gives the study value without that risk. (default)
- Cap of 20 attempts: more than anyone needs for a trend, and it keeps exports small. (default)
- Show the newest 5 only, not a chart: a short list answers "am I improving, and where?" without new visual components. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers. The spec cleared review at 8/10 with zero blockers in round 2; approval was automatic under that same instruction, so the user has not read it.

## Out of scope

- Reopening an old attempt's full review screen.
- Trend charts, per-skill exam history, and time-per-attempt history.
- Counting attempts toward Exam readiness.
- A confirmation dialog on Finish exam.
- Fixing the same stale-index risk in `lastPicked`, which already exists for questions.
- Two tabs resumed from one snapshot can each finish at the deadline and record two attempts. Accepted: rare, and only one history row is extra.

## Existing state

`ai103.progress.v1` gains one optional key, defaulted to `[]`, with no migration. An older app build drops `exams` on its next save, as it does for `cards`; question history is unaffected. The grid and last-question change affects a live exam only in the button shown, and restored snapshots behave the same.

## Implementation notes

**Order and files**, all in `practice/quiz.template.html` except where stated:

After any template edit, run `node practice/build-quiz.mjs`, because `app.test.mjs` reads the built `quiz.html`.

1. `sanitizeProgress`, `mergeProgress`, initial `saved`, `resetAllProgress`, the reset dialog text, `recordExam` (R2–R5).
2. `finishExam` calls `recordExam` before `render()`, so the results panel includes this attempt, computed from `examResult()` and the queue (R1).
3. `reviewDetails` (R9).
4. `examHistoryPanel`, in `examHome`, `progressView` and `examResults` (R6–R8).
5. `examQuestion`, `examGrid`, a new `finish-exam` click action, and the `next` click and `Enter` key branches (R10–R12). The click and key branches share one `advanceExam()` function. A new `examKey(e)` function holds the exam key logic, so the test can reach it.
6. `practice/app.test.mjs`, then `README.md` (R13).

**How each R is tested**

- R1, R2, R4: `app.test.mjs` finishes an exam with mixed answers and asserts the attempt, a second `finishExam` adding nothing, an abandon adding nothing, and the cap.
- R3, R5: `app.test.mjs` round-trips `sanitizeProgress` and `mergeProgress` with bad entries, a missing key, and duplicates, and calls `resetAllProgress()`.
- R6–R8: `app.test.mjs` asserts panel HTML for empty, one attempt, more than five, expired, a missing question id, and the footer text, that `progressView()` omits it when empty, and that `examResults` includes the attempt just finished.
- R11: `app.test.mjs` asserts `examGrid()` HTML: the Finish button, the counts, and the unanswered warning only when n > 0.
- R9: `app.test.mjs` asserts option text in `reviewDetails` for a picked, an unanswered, and a multi-select question.
- R10–R12: `app.test.mjs` calls `advanceExam()` on the last question and asserts the grid view, the unfinished exam, and a recorded answer. `examKey` is asserted to do nothing on the grid and results views, and to leave `Enter` on the grid to the focused button. A browser check covers the buttons, the live clock and the `Enter` key.
