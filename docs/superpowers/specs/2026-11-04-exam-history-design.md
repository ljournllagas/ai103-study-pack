# Exam history and review

**Tier:** Spec-only · **Status:** draft · **Branch:** study-enhancements (from main)

## Purpose

The README tells the learner to quiz until they score above 85% in every domain, but a finished exam vanishes on reload, so that trend cannot be seen. Three small changes make the exam simulation useful as a study signal:

1. Finished attempts are kept, with per-domain scores and the missed questions.
2. Review lists show the option text, not just letters, so a missed question can be studied from the screen.
3. The last question leads to a review step instead of ending the exam, as the real exam does.

## Requirements

- **R1** `finishExam` appends one attempt to `saved.exams`, for a normal finish, a deadline reached in the app, and a deadline passed while away. An abandoned exam adds nothing. Calling `finishExam` on an already finished exam adds nothing.
- **R2** An attempt is `{ at, correct, total, answered, domains, missed, expiredAway }`. `at` is `Date.now()`. `domains` maps each domain id in the attempt to `[correct, total]`. `missed` is the ids of questions unanswered or answered wrongly. `expiredAway` is a boolean.
- **R3** `sanitizeProgress` keeps a valid `exams` array, sorted oldest first, newest 20 only. An entry is dropped when `at` is not finite, or `total` is not a positive integer, or `correct` is not an integer in `0..total`. `answered` is clamped to `0..total`, unknown domain ids and malformed domain pairs are dropped, unknown question ids are removed from `missed`, and `expiredAway` is coerced to a boolean. Data with no `exams` key gets `[]`. `v` stays 1.
- **R4** `recordExam` applies the same cap of 20, dropping the oldest.
- **R5** **Export progress**, **Import** and second-tab sync carry `exams`. **Merge import** takes the union, with entries that have the same `at` and `correct` counted once, then applies R3's order and cap. **Reset** clears `exams`, and its dialog text names exam history.
- **R6** `examHistoryPanel()` renders a panel titled **Past attempts**:
  - The header shows the attempt count, the best percentage, and the latest percentage.
  - It lists the newest 5 attempts, newest first. Each row shows the date (`YYYY-MM-DD`), the percentage, a badge reading **Pass** when the percentage is at least `PASS_MARK` and otherwise **Below pass**, and a line with each domain's label and percentage.
  - A row with `expiredAway` also shows **time expired**.
  - A row with a non-empty `missed` has a **Practise n missed** button using the existing `practise-missed` action with `data-ids`. It is omitted if no id in `missed` still exists.
- **R7** The panel appears on Exam home, with an empty message when there are no attempts: **Finish a simulation and it appears here, with per-domain scores.** It appears on Progress in the main column after **Skills to revisit**, and only when at least one attempt exists.
- **R8** The panel never shows a predicted score or a pass likelihood, per the contract. Its footer reads **Each attempt describes that attempt only. It is not a prediction of your official exam score.**
- **R9** `reviewDetails` lists, under each summary, the learner's selected options and the correct options as `letter. full option text`, with **Not answered** when nothing was picked. It keeps the explanation, source link and **Copy re-learn prompt** button. This applies everywhere `reviewDetails` is used.
- **R10** On the last exam question the primary button reads **Review and finish** and opens the question grid. `Enter` on the last question does the same. Neither finishes the exam.
- **R11** The question grid has a primary **Finish exam** button, visible on every visit to the grid, which calls `finishExam`. Above it the grid shows **n unanswered** and **n flagged**, with text that says unanswered questions count wrong when n > 0. No confirmation dialog is added, because the contract's closed list of confirmations does not include finishing.
- **R12** `syncExamProgress` and `saveExam` run when leaving the last question for the grid, as they do for the existing grid action, so the last answer is recorded.
- **R13** `README.md` describes attempt history and the review step in the destinations table and under the `ai103.progress.v1` description.

## Decisions

- Stored in the progress key: the contract keeps `ai103.exam.v1` for the live snapshot only and says it is cleared on finish, and history should travel with an export. (default)
- History keeps missed question ids, not the learner's picks. Option positions are rebalanced at build time, so stored indices can point to the wrong text after questions are added. "Practise missed" gives the study value without that risk. (default)
- Cap of 20 attempts: more than anyone needs for a trend, and it keeps exports small. (default)
- Show the newest 5 only, not a chart: a short list answers "am I improving, and where?" without new visual components. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers.

## Out of scope

- Reopening an old attempt's full review screen.
- Trend charts, per-skill exam history, and time-per-attempt history.
- Counting attempts toward Exam readiness.
- A confirmation dialog on Finish exam.
- Fixing the same stale-index risk in `lastPicked`, which already exists for questions.

## Existing state

`ai103.progress.v1` gains one optional key, defaulted to `[]`, with no migration. An older app build drops `exams` on its next save, as it does for `cards`; question history is unaffected. The grid and last-question change affects a live exam only in the button shown, and restored snapshots behave the same.

## Implementation notes

**Order and files**, all in `practice/quiz.template.html` except where stated:

1. `sanitizeProgress`, `mergeProgress`, initial `saved`, `resetAllProgress`, the reset dialog text, `recordExam` (R2–R5).
2. `finishExam` calls `recordExam`, computed from `examResult()` and the queue (R1).
3. `reviewDetails` (R9).
4. `examHistoryPanel`, in `examHome` and `progressView` (R6–R8).
5. `examQuestion`, `examGrid`, and the `next` click and `Enter` key branches (R10–R12). The click and key branches share one `advanceExam()` function.
6. `practice/app.test.mjs`, then `README.md` (R13).

**How each R is tested**

- R1, R2, R4: `app.test.mjs` finishes an exam with mixed answers and asserts the attempt, a second `finishExam` adding nothing, an abandon adding nothing, and the cap.
- R3, R5: `app.test.mjs` round-trips `sanitizeProgress` and `mergeProgress` with bad entries, a missing key, and duplicates, and calls `resetAllProgress()`.
- R6–R8: `app.test.mjs` asserts panel HTML for empty, one attempt, more than five, expired, a missing question id, and the footer text, and that `progressView()` omits it when empty.
- R9: `app.test.mjs` asserts option text in `reviewDetails` for a picked, an unanswered, and a multi-select question.
- R10–R12: `app.test.mjs` calls `advanceExam()` on the last question and asserts the grid view, the unfinished exam, and a recorded answer. A browser check covers the buttons and the `Enter` key.
