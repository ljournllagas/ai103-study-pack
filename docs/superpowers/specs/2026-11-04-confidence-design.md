# Confidence marking

**Tier:** Spec-only · **Status:** draft · **Branch:** study-enhancements (from main)

## Purpose

On a four-option question a blind guess is right one time in four, and the app treats that exactly like knowing the answer: Drill pushes the question out by days, and two lucky guesses make it "solid", which raises Exam readiness. The learner has no way to say "I got this right but I don't know why".

Confidence marking adds one control before submitting: **I'm guessing**. A correct answer marked as a guess is not treated as learned.

## Requirements

- **R1** Practice and Drill show a toggle button **I'm guessing** beside the submit control while a question is unanswered, with `aria-pressed`. Key `G` toggles it. It is off for each new question. It is hidden after submitting. Exam and Case study do not show it.
- **R2** `recordAnswer(qid, picked, correct, guessed = false)` stores `lastGuessed` on the record: true when `guessed && correct`, otherwise false. Existing callers that pass three arguments, including Exam, behave as today.
- **R3** A correct answer marked as a guess leaves `box` unchanged and sets `due` to `fromToday(1)`, so the question returns tomorrow. A wrong answer marked as a guess is recorded as any wrong answer is. An unmarked answer is recorded as today.
- **R4** `sanitizeProgress` keeps `lastGuessed` only when it is exactly `true`, otherwise false, so stored data and files without it load as false. `v` stays 1. **Merge import** takes `lastGuessed` from the record with the later `lastAnswered`, as `box` and `due` are taken. **Reset history** clears it. Export and second-tab sync carry it through `saved`.
- **R5** The feedback panel reads **Correct, but you marked it a guess** with a `warn` badge instead of the `good` one, and adds **It comes back tomorrow, and does not count as solid yet.** The explanation, source link, note, and **Reset history** remain. **Copy re-learn prompt** is also offered for this case, using the existing button. The announcement says **Correct, marked as a guess.**
- **R6** The Practice summary and Drill summary count a correct guess as correct, because the score reports what was answered, and add **n correct answer(s) were guesses** when n > 0. Practice's **Practise n missed** is unchanged, and the Drill requeue is unchanged: a correct guess is not requeued in the same set.
- **R7** Practice gains a chip **My guesses (n)** next to **My mistakes**, counting questions whose latest answer was a correct guess. It filters by `lastGuessed === true`, is disabled at zero unless active, and behaves like **My mistakes**: it rebuilds the set, can be combined with domain and skill filters, and is cleared by **Clear all**. **My mistakes** and **My guesses** can both be on; a question must match both, so the result is empty, and the existing empty state explains it. `practiseIds` and `startSkill` clear it, as they clear **My mistakes**.
- **R8** Progress's Domain readiness note says **Solid = answered correctly twice in a row without guessing.** No readiness formula changes: holding `box` under R3 is what keeps guesses out of solid.
- **R9** `exportMistakes` is unchanged and does not include correct guesses. They are not mistakes.
- **R10** `README.md` documents **I'm guessing**, its key, and **My guesses** in the keys sentence and the Practice and Drill rows.

## Decisions

- One toggle, default off, rather than a required sure/unsure choice on every answer: a required step on 144 questions would be skipped mindlessly, and a learner only needs it when they actually guessed. (default)
- Marked before submitting: once the answer is shown, a learner cannot judge honestly whether they knew it. (default)
- A correct guess holds `box` rather than resetting it: the learner may have known it before, and a reset would penalise honesty. Tomorrow's return checks it soon anyway. (default)
- Exam is excluded: the contract's exam records the answer on pick, once per question, and adding a control changes the simulation. Flags already serve that purpose there. (default)
- Stored as a new field on the existing question record; the contract's Reset history field list names the fields to clear, and this adds one more with the same treatment. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers.

## Out of scope

- Treating flagged exam answers as guesses.
- Confidence on case studies or recall cards, which are already self-graded.
- A separate stat or panel for guess counts on Progress beyond the note.
- Guess-aware ordering of Drill.

## Existing state

Records gain one optional boolean, defaulted to false, with no migration. An older build drops the field on its next save and treats all answers as unmarked, which matches today's behaviour.

## Implementation notes

**Order and files**, all in `practice/quiz.template.html` unless stated. Run `node practice/build-quiz.mjs` after template edits, because the tests read the built `quiz.html`.

1. `recordAnswer`, `sanitizeProgress`, `mergeProgress`, `resetHistory` (R2–R4).
2. Session state: `guessed: false` on the Practice and Drill session objects, reset wherever `picked` is reset (`advance`, `start-over`, `buildPracticeSet`, `practiseIds`, `startDrill`). Answers keep `{ picked, correct, guessed }`. `submitAnswer` passes it to `recordAnswer` (R1, R2).
3. A `guessToggle(sess)` helper used by `practiceView` and `drillQuestion`, a `guess` click action, and key `G` in the Practice and Drill key branch, acting only while unanswered (R1).
4. `practiceFeedback`, `practiceSummary`, `drillSummary`, and the announcement in `submitAnswer` (R5, R6).
5. `filteredPool`, `guessCount`, and the chip in `practiceView` (R7). The filter key is `S.filters.guesses`, absent or false by default, set by a `guesses` click action.
6. `progressView` note (R8), `practice/app.test.mjs`, `README.md` (R10).

**How each R is tested**

- R2, R3: `app.test.mjs` asserts box, due and `lastGuessed` for correct guess, wrong guess, and unmarked, including a three-argument call.
- R4: `app.test.mjs` round-trips `sanitizeProgress`, `mergeProgress`, and `resetHistory`.
- R1, R5, R6: `app.test.mjs` drives `submitAnswer` with `S.practice.guessed` set, then asserts feedback and summary HTML, and that a correct guess is not requeued in Drill. A browser check covers the toggle and key `G`, and that `Exam` shows no toggle.
- R7: `app.test.mjs` asserts `filteredPool` with the flag, combined with a domain, and the chip's disabled state.
- R8, R9: `app.test.mjs` asserts the note text, and that `exportMistakes` skips a correct guess by checking `mistakeCount`.
