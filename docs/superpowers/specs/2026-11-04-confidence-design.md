# Confidence marking

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

On a four-option question a blind guess is right one time in four, and the app treats that exactly like knowing the answer: Drill pushes the question out by days, and two lucky guesses make it "solid", which raises Exam readiness. The learner has no way to say "I got this right but I don't know why".

Confidence marking adds one control before submitting: **I'm guessing**. A correct answer marked as a guess is not treated as learned.

## Requirements

- **R1** Practice and Drill show a toggle button **I'm guessing** beside the submit control while a question is unanswered, with `aria-pressed`, styled as a `chip` that gains the `active` class when on. It is off for each new question and hidden after submitting. Exam and Case study do not show it.
  - Toggling updates the existing button in place with `setAttribute` and `className`, with no `render()`, so focus stays where it was for both key and click.
  - Key `G` toggles it while unanswered, and is ignored when Ctrl, Cmd or Alt is held, on Drill home, and on a finished set's summary. Both key and click announce **Marked as a guess.** or **Guess mark removed.**
  - `Enter` on the focused toggle toggles it and does not submit. After clicking the toggle, the learner submits with the button or by moving focus; this is accepted, because the focused control owns `Enter`.
  - The on-screen key hints in Practice and Drill add **G to mark a guess** while unanswered.
- **R2** `recordAnswer(qid, picked, correct, guessed = false)` stores `lastGuessed` on the record: true when `guessed && correct`, otherwise false. Existing three-argument callers, including Exam, behave as today apart from also storing `lastGuessed: false`.
- **R3** A correct answer marked as a guess sets `box` to `Math.min(box, 1)` and `due` to `fromToday(1)`, so the question leaves solid (`box >= 2`) and returns tomorrow. A wrong answer marked as a guess is recorded as any wrong answer is. An unmarked answer is recorded as today.
- **R4** `sanitizeProgress` keeps `lastGuessed` only when it is exactly `true`, otherwise false, so stored data and files without it load as false. `v` stays 1. **Merge import** takes `lastGuessed` from the record with the later `lastAnswered`, as `box` and `due` are taken. **Reset history** clears it. Export and second-tab sync carry it through `saved`.
- **R5** After a correct answer marked as a guess, the feedback panel shows a `warn` badge reading **✓ Correct · guess** in place of the `good` badge, and **Answer: X** as usual. When the record's `lastGuessed` is true, it adds **You marked this as a guess. It comes back tomorrow and does not count as solid.** After **Reset history** that sentence is gone, because the record no longer says so. The explanation, source link, note and **Reset history** remain. **Copy re-learn prompt** is not offered here, because its text says the answer was wrong. The announcement is **Correct, marked as a guess. Correct answer X.**
- **R6** Scores still count a correct guess as correct, because they report what was answered.
  - The Practice summary adds **n correct answer(s) were guesses** when n > 0, counted from the set's answers.
  - The Drill summary adds **n first-try answer(s) were guesses** when n > 0, counting questions whose first attempt in the set was a correct guess. A question missed first and then answered correctly as a guess is not counted.
  - **Practise n missed** and the Drill requeue are unchanged: a correct guess is not requeued in the same set.
- **R7** Practice gains a chip **My guesses (n)** next to **My mistakes**, counting questions whose latest answer was a correct guess. It filters by `lastGuessed === true`, is disabled at zero unless active, and behaves like **My mistakes**: it rebuilds the set, combines with domain, skill and search filters, appears in the active-filter summary as **my guesses**, and is cleared by **Clear all**. If both chips are on, a question must match both, so the set is empty. The no-match message becomes **Nothing in the bank matches the current domain, skill, mistake, guess, and search combination.** `practiseIds` and `startSkill` clear the chip, as they clear **My mistakes**.
- **R8** The first sentence of Progress's Domain readiness note becomes **Solid = answered correctly twice in a row. Marking an answer as a guess takes the question out of solid until you get it right unmarked.** The second sentence, and the readiness formula, stay as they are: R3's `box` change is what keeps guesses out of solid.
- **R9** `exportMistakes` is unchanged and does not include correct guesses. They are not mistakes.
- **R10** `README.md` documents **I'm guessing**, its key, and **My guesses** in the keys sentence and the Practice and Drill rows. The Drill row and the Drill home schedule panel state that a correct answer marked as a guess comes back the next day. `design-system/DESIGN-SYSTEM.md` adds `G`, and the recall keys `Space`, `Enter`, `1`, `2`, to its keyboard map, and notes the guess exception at §7.4's "Correct answer advances schedule" step.

## Decisions

- One toggle, default off, rather than a required sure/unsure choice on every answer: a required step on 144 questions would be skipped mindlessly, and a learner only needs it when they actually guessed. (default)
- Marked before submitting: once the answer is shown, a learner cannot judge honestly whether they knew it. (default)
- A correct guess caps `box` at 1 rather than holding it or resetting to 0. Holding would leave an already solid question counted as solid, which defeats the feature. Resetting to 0 would treat honesty like a miss. (default)
- A correct guess returns tomorrow, one step of the contract's existing intervals, not a new interval. (default)
- Exam is excluded: the exam records the answer on pick, once per question, and adding a control changes the simulation. Flags already serve that purpose there. (default)
- No re-learn prompt on a correct guess: the prompt is written around a wrong answer, and a second prompt variant is more than this needs. The explanation is on screen. (default)
- Stored as a new field on the existing question record. Contract item 4 names the fields Reset history clears, and this one gets the same treatment. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers. The spec cleared review at 9/10 with zero blockers in round 3; approval was automatic under that same instruction, so the user has not read it.

## Out of scope

- Treating flagged exam answers as guesses.
- Confidence on case studies or recall cards, which are already self-graded.
- A separate stat or panel for guess counts on Progress beyond the note.
- Guess-aware ordering of Drill.
- A re-learn prompt variant for correct guesses.
- Changing `lifetimeAccuracy` or `skillStats`: a correct guess still counts as right there, because those report answers given, and Skills to revisit is about misses.

## Existing state

Records gain one optional boolean, defaulted to false, with no migration. An older build drops the field on its next save and treats all answers as unmarked, which matches today's behaviour.

## Implementation notes

**Order and files**, all in `practice/quiz.template.html` unless stated. Run `node practice/build-quiz.mjs` after template edits, because the tests read the built `quiz.html`.

1. `recordAnswer`, `sanitizeProgress`, `mergeProgress`, `resetHistory` (R2–R4).
2. Session state: `guessed: false` on the Practice and Drill session objects, reset wherever `picked` is reset (`advance`, `start-over`, `buildPracticeSet`, `practiseIds`, `startDrill`). `firstGuessed: {}` on the Drill session, set beside `firstTry`. Answers keep `{ picked, correct, guessed }`. `submitAnswer` passes `guessed` to `recordAnswer` (R1, R2).
3. A `guessToggle(sess)` helper used by `practiceView` and `drillQuestion`; a `toggleGuess()` function holding the state change, the in-place button update, the guards, and the announcement; a `guess` click action calling it; key `G` in the Practice and Drill key branch; and an early return in that branch's `Enter` handling when the target is `[data-act="guess"]`. `G` acts only while unanswered, enforced by `toggleGuess()` (R1).
4. `practiceFeedback`, `practiceSummary`, `drillSummary`, and the announcement in `submitAnswer` (R5, R6).
5. `filteredPool`, `guessCount`, the `active` list, the empty message, and the chip in `practiceView`. The filter key is `S.filters.guesses`, set to `false` in all four `S.filters` object literals, and toggled by a `guesses` click action (R7).
6. `progressView` note (R8), the `drillHome` schedule panel, `practice/app.test.mjs`, `README.md`, `design-system/DESIGN-SYSTEM.md` (R10).

**How each R is tested**

- R2, R3: `app.test.mjs` asserts `box`, `due` and `lastGuessed` for a correct guess from boxes 0, 1 and 3, a wrong guess, and unmarked, including a three-argument call.
- R4: `app.test.mjs` round-trips `sanitizeProgress`, `mergeProgress`, and `resetHistory`.
- R1, R5, R6: `app.test.mjs` drives `toggleGuess` and `submitAnswer`, then asserts feedback and summary HTML, that no re-learn button appears, the Drill sequence miss-then-correct-guess, and that a correct guess is not requeued. `toggleGuess()` is asserted to do nothing on Drill home with an active drill or on a finished set's summary. A browser check covers the toggle's focus, key `G`, `Enter` on the toggle, and that Exam shows no toggle.
- R7: `app.test.mjs` asserts `filteredPool` with the flag, combined with a domain, and the chip's disabled state and `aria-pressed`.
- R8, R9, R10: `app.test.mjs` asserts the note text, the schedule panel text, that a question at box 3 stops counting in `solidCount()` after a correct guess, and that `mistakeCount()` skips a correct guess.
