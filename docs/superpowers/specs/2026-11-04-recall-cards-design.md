# Recall cards

**Tier:** Spec-only · **Status:** draft · **Branch:** study-enhancements (from main)

## Purpose

`08-decision-tables.md` is the pack's "highest value per minute" page, but it can only be read. Multiple-choice questions show the answer among the options, so they test recognition. Recall cards add a new mode, **Recall**, that shows the left side of a decision-table row and asks the learner to produce the right side from memory, then schedules the row with the same spaced intervals as Drill.

The cards are generated from the Markdown tables at build time, so the study page stays the only copy of those facts.

## Requirements

- **R1** `build-quiz.mjs` parses cards from `08-decision-tables.md` sections 1–10 and from the `## Naming you must know` table in `README.md`, and adds them to the payload as `cards` and `cardSections`, in `questions.json` and in the data inlined into `quiz.html`.
- **R2** Each card has `id`, `section`, `front`, `back`. The `id` is derived from the section number and the front text, so it is stable across rebuilds. The build fails with the existing `VALIDATION FAILED` output if two cards share an id, if a section yields zero cards, or if a named section heading is missing.
- **R3** Two-column tables become `front` = left cell, `back` = right cell. Tables with three or more columns become `front` = first cell, `back` = each other non-empty cell as `Header: value`, joined by ` · `. A blank first header is allowed. Section 10 (numbers) is flipped: `front` = meaning, `back` = number. A row whose right-hand cell starts with `*(legacy` is skipped.
- **R4** The navigation gains a **Recall** tab after Drill, with a badge showing the count of due cards, hidden when zero. Selecting it preserves any active session, as Drill does.
- **R5** Recall home shows three stats (Due today, New, Solid), one chip per section plus **All sections**, each with its card count, and a primary button **Start recall (n)**, where n = min(20, due + new) for the chosen section. When n = 0 the button is disabled and reads **Nothing due today**, and the page says when the next card is due.
- **R6** A session is drawn from the chosen section: due cards first, most-missed first, then new cards shuffled, capped at 20.
- **R7** A card shows only its section label and front, with **Show answer**. Revealing shows the back with **Missed it** and **Got it**. Keys: `Space` or `Enter` reveals; once revealed `1` = Missed it and `2` = Got it. Keys are ignored while a dialog is open, while typing in a field, and when `Enter` or `Space` lands on a focused button, which activates that button instead.
- **R8** **Got it** moves the card up one box and sets `due` to today + `BOX_DAYS[box]`, using the same 1/3/7/21 intervals as Drill. **Missed it** sets box 0 and `due` to now, increments `wrongs`, and shows the card once more later in the same session. A second miss in one session does not requeue it again.
- **R9** The session summary shows first-try accuracy, the count still due, every card missed on the first try with its answer, **New session**, and **Recall home**. **New session** asks for confirmation, as other New set actions do. An active session is shown on Recall home as **Resume recall (n left)** and a separate **End recall**; ending needs no confirmation and leaves schedules as they are.
- **R10** Card progress is stored in `ai103.progress.v1` as `cards: { id: { box, due, attempts, wrongs, lastAnswered } }`. Files and stored data with no `cards` key load unchanged and get `{}`. Records with unknown ids or a non-finite `due` are dropped, and the numeric fields are clamped as question records are. `v` stays 1.
- **R11** **Export progress**, **Import**, **Merge import** and the second-tab sync carry cards. Merge sums `attempts` and `wrongs` and takes `box`, `due` from the record with the later `lastAnswered`, as questions do. **Reset** clears cards and any active session.
- **R12** Card activity does not change Exam readiness, Questions seen, or Drill due counts. `nextAction()` recommends Recall only when no drill, due question, exam, or practice action applies and due cards exist: an active recall session returns **Resume recall**, and otherwise due cards return **Review n recall cards**.
- **R13** Fronts and backs are rendered as escaped HTML with only `**bold**`, `` `code` `` and `*italic*` converted. Raw HTML in the Markdown is displayed as text.
- **R14** The page works with storage blocked, as other modes do: the session runs in memory and `storageBanner()` is shown on Recall home.
- **R15** `README.md` documents Recall under **Run the quiz app** and in the destinations table.

## Decisions

- Self-grading, not typed answers: fronts have long free-text backs, so string matching would produce false misses. (default)
- Reuse the Drill intervals and box model rather than a new algorithm: one schedule to explain and test, and the design contract already fixes those intervals. (default)
- Stored in the progress key, not a new key: the contract says progress is the exported data, and card history must survive a machine switch. (default)
- Card ids hash the front text, so editing a row's front resets that card's history. That is correct: the prompt changed. (default)
- Session cap 20: long enough for a sitting, and it stops 175 new cards arriving at once. (default)
- `nextAction()` puts Recall last because questions are the closer simulation of the exam. (default)
- All decisions above were made by the implementer under the user's standing instruction to auto-accept recommended answers.

## Out of scope

- Browsing or searching the card list: the Markdown page already does that.
- Reverse-direction cards and user-written cards.
- Section 11 (elimination heuristics): it is a numbered list of rules, not a mapping.
- Counting cards toward Exam readiness: the contract defines readiness by questions, and self-grading is a softer signal.
- A session-size setting.

## Existing state

Progress in `ai103.progress.v1` gains one optional key. No migration is needed: `sanitizeProgress` defaults it to `{}`. An older copy of the app reading a newer file drops `cards` silently, because it rebuilds the object from known fields, and keeps everything else. Rolling back the code leaves the extra key harmless.

## Implementation notes

**Order and files**

1. `practice/build-quiz.mjs`: add the table parser and section list (R1–R3); add `cards` and `cardSections` to `payload`.
2. `practice/quiz.template.html`:
   - `sanitizeProgress`, `mergeProgress`, the initial `saved`, and the `reset-all` handler (R10, R11)
   - `recordCard`, `cardsDue`, `startRecall`, `endRecall`, `gradeCard` (R6, R8)
   - `recallView`, `recallHome`, `recallCard`, `recallSummary`, `inlineMd` (R5, R7, R9, R13)
   - `render`, `paintNav`, `setMode`, the nav markup, `nextAction`, the click handler, and the keydown handler (R4, R7, R12)
3. `practice/app.test.mjs`: new, run with `node --test practice/app.test.mjs` after a build. It loads the built `quiz.html` script in `node:vm` with a stubbed DOM and `localStorage`.
4. `README.md` (R15).

**How each R is tested**

- R1–R3: `app.test.mjs` asserts on `DATA.cards`: section coverage, a known master-table row, a three-column row, a flipped row, and no `*(legacy` card. A bad heading fails the build by construction.
- R6, R8, R9: `app.test.mjs` drives `startRecall` and `gradeCard` and asserts order, schedule, and single requeue.
- R10, R11: `app.test.mjs` round-trips `sanitizeProgress` and `mergeProgress`, including a file with no `cards` key.
- R12: `app.test.mjs` asserts `weightedReadiness()` and `drillDue()` are unchanged after grading, and checks `nextAction()`.
- R13: `app.test.mjs` asserts `inlineMd` on markup and on raw HTML.
- R4, R5, R7, R14: exercised in a real browser with the Chrome DevTools tools, including keyboard use and both themes.
