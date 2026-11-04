# Recall cards

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

`08-decision-tables.md` is the pack's "highest value per minute" page, but it can only be read. Multiple-choice questions show the answer among the options, so they test recognition. Recall cards add a new view, **Recall**, inside the Drill destination. It shows the left side of a decision-table row, asks the learner to produce the right side from memory, then schedules the row with the same spaced intervals as Drill.

The cards are generated from the Markdown tables at build time, so the study page stays the only copy of those facts.

## Requirements

- **R1** `practice/cards.mjs` exports `parseCards(tablesMd, readmeMd)`, returning `{ cards, sections, errors }`. It reads `08-decision-tables.md` sections 1–10, found by the heading prefix `## <n>. `, and the first table under the heading prefix `## Naming you must know` in `README.md`. `build-quiz.mjs` calls it and adds `cards` and `cardSections` to the payload, in `questions.json` and in the data inlined into `quiz.html`. `cardSections` is `[{ id, label, count }]` with ids `s1`…`s10` and `naming`, and labels from a table in `cards.mjs`: Stem → answer, Deployment types, Roles, Agent tools, Evaluators, Search query modes, Speech, Content Understanding vs Document Intelligence, Responsible AI controls, Numbers, Naming.
- **R2** Each card has `id`, `section`, `front`, `back`. The `id` is `<section id>-<FNV-1a hash of the front, in hex>`, so it is stable across rebuilds. `parseCards` reports an error if two cards share an id, if a section yields zero cards, if a named heading is missing, or if a kept row has an empty front or back. The build checks those errors before writing any file and fails with the existing `VALIDATION FAILED` output. The payload is inlined with every `<` replaced by its six-character JSON escape (backslash, `u`, `003c`) and through a replacer function, so no cell can break the script tag or trigger `String.replace` patterns.
- **R3** Two-column tables become `front` = left cell, `back` = right cell. Tables with three or more columns become `front` = first cell, `back` = each other non-empty cell as `Header: value`, joined by ` · `. A blank first header is allowed. Section 10 (numbers) is flipped: `front` = meaning, `back` = number. A row whose right-hand cell starts with `*(legacy` is skipped.
- **R4** The navigation keeps its five items. Recall is reached from a **Recall cards** panel on Drill home and through `nextAction()`, and while it is showing the **Drill** nav item is marked current. The panel shows due and new card counts and an **Open recall cards** button, which goes to Recall home. When a session is active it also shows **Resume recall (n left)**, which goes straight to the current card. The nav badge keeps counting due questions only. Leaving and coming back preserves an active session.
- **R5** Recall home shows one chip per section plus **All sections** (the default), each with its card count, and three stats for the chosen section: Due today, New (no attempts yet), Solid (`box >= 2`, as questions use). Its primary button is **Start recall (n)**, where n = min(20, due + new) for the chosen section. When n = 0 the button is disabled and reads **Nothing due today**, and the page says how many days until the next card is due. During an active session the primary button is replaced by **Resume recall (n left)** and **End recall**; chips still work, but only affect the next session.
- **R6** A session is drawn from the chosen section: due cards first, ordered by `wrongs` descending then `id` ascending, then new cards shuffled, capped at 20. A session started from `nextAction()` uses All sections and due cards only.
- **R7** Before reveal, the card's content is its section label, its seen and missed counts, a key hint, and its front, with **Show answer**, and nothing from its back. Revealing shows the back with **Missed it** and **Got it**. The card view's action bar also has **End recall** in both states, as `drillQuestion()` has **End drill**. Keys: `Space` or `Enter` reveals; once revealed `1` = Missed it and `2` = Got it. Keys act only while the card view is showing, so they cannot grade a card from Recall home or another mode. They are ignored while a dialog is open, while typing in a field, and when `Enter` or `Space` lands on a focused button, which activates that button instead. `Space` calls `preventDefault` so the page does not scroll. Showing a card focuses `#cardHeading` and announces its position; revealing focuses `#cardAnswer` and announces that the answer is shown; grading moves to the next card or to `#summaryHeading`.
- **R8** **Got it** moves the card up one box and sets `due` to today + `BOX_DAYS[box]`, using the same 1/3/7/21 intervals as Drill. **Missed it** sets box 0 and `due` to now, increments `wrongs`, and shows the card once more later in the same session. A second miss in one session does not requeue it again.
- **R9** The session summary shows first-try accuracy, the count still due in the session's section, every card missed on the first try with its answer, **New set**, and **Recall home**. **New set** asks for confirmation, as the contract requires for that label, always uses the standard R6 draw from the session's own section (due then new, even after a due-only session), and is disabled when that draw is empty. A session started from `nextAction()` has section All sections and does not change the chosen chip. **Open recall cards** discards a finished session, so its summary is not shown again. An active session is shown on Recall home as **Resume recall (n left)** and a separate **End recall**; ending needs no confirmation and leaves schedules as they are.
- **R10** Card progress is stored in `ai103.progress.v1` as `cards: { id: { box, due, attempts, wrongs, lastAnswered } }`. Files and stored data with no `cards` key load unchanged and get `{}`. Records with unknown ids or a non-finite `due` are dropped, and the numeric fields are clamped as question records are. `v` stays 1.
- **R11** **Export progress**, **Import**, **Merge import** and the second-tab sync carry cards. Merge sums `attempts` and `wrongs` and takes `box`, `due` from the record with the later `lastAnswered`, as questions do. **Reset** clears cards and any active session, and its dialog text names recall card history.
- **R12** Card activity does not change Exam readiness, Questions seen, or Drill due counts. `nextAction()` checks, in order: active drill, due questions, active exam, **active recall session**, **due cards**, unfinished practice, first run, fallback. The two new branches return `mode: 'recall'` with `{ title: 'Continue your recall', copy: 'Your card queue is exactly where you left it.', label: 'Resume recall (n left)' }` and `{ title: 'Review n recall card(s)', copy: 'Bring back the decision-table rows that are ready for another pass.', label: 'Start recall (min(n, 20))' }`. The `go` click handler resumes the active session or starts a due-only session (R6) directly, as it does for Drill.
- **R13** Fronts and backs are rendered as escaped HTML with only `**bold**`, `` `code` `` and `*italic*` converted. Raw HTML in the Markdown is displayed as text.
- **R14** The page works with storage blocked, as other modes do: the session runs in memory and `storageBanner()` is shown on Recall home.
- **R15** `README.md` documents Recall in the pack table's `quiz.html` row, in the description of `ai103.progress.v1`, and in the destinations table under Drill, and adds the test command to the rebuild block.

## Decisions

- Self-grading, not typed answers: backs are long free text, so string matching would produce false misses. (default)
- Reuse the Drill intervals and box model rather than a new algorithm: one schedule to explain and test, and the design contract already fixes those intervals. (default)
- Stored in the progress key, not a new key: the contract says progress is the exported data, and card history must survive a machine switch. (default)
- Card ids hash the front text, so editing a row's front resets that card's history. That is correct: the prompt changed. (default)
- A section renumbered in `08-decision-tables.md` changes its card ids and resets that history. Accepted: sections are stable, and the cost is only a schedule restart. (default)
- Session cap 20: long enough for a sitting, and it stops 173 new cards arriving at once. (default)
- Recall sits inside the Drill destination, not in a sixth nav item, because `DESIGN-SYSTEM.md` sets five items as the maximum and Drill is already the "review what is due" destination. (default)
- `nextAction()` puts due cards after due questions, active exams and active recall, because questions simulate the exam more closely, but before unfinished practice, because a due card is time-sensitive and an open practice queue is not. (default)
- All decisions above were made by the implementer under the user's standing instruction to auto-accept recommended answers. The spec cleared review at 9/10 with zero blockers in round 3; approval was automatic under that same instruction, so the user has not read it.

## Out of scope

- Browsing or searching the card list: the Markdown page already does that.
- Reverse-direction cards and user-written cards.
- Section 11 (elimination heuristics): it is a numbered list of rules, not a mapping.
- Counting cards toward Exam readiness: the contract defines readiness by questions, and self-grading is a softer signal.
- A session-size setting.
- A nav badge for due cards.

## Existing state

Progress in `ai103.progress.v1` gains one optional key. No migration is needed: `sanitizeProgress` defaults it to `{}`. An older copy of the app rebuilds the object from known fields, so it drops `cards`, and its next save erases them from storage, including through the `storage` handler if an old tab stays open beside a new one. Question history, notes and case scores are untouched. This loss is accepted: reverting the feature also retires the data, and only card schedules are affected.

## Implementation notes

**Order and files**

1. `practice/cards.mjs` (new): the parser and section table (R1–R3). `practice/build-quiz.mjs`: call it, check its errors before any write, add `cards` and `cardSections` to `payload`, and inline with the safe replacer.
2. `practice/quiz.template.html`:
   - `sanitizeProgress`, `mergeProgress`, the initial `saved`, and the `reset-all` handler (R10, R11)
   - `recordCard`, `cardsDue`, `startRecall`, `endRecall`, `gradeCard` (R6, R8)
   - `recallView`, `recallHome`, `recallCard`, `recallSummary`, a Recall panel on `drillHome`, `inlineMd` (R4, R5, R7, R9, R13)
   - `render`, `paintNav`, `nextAction`, the click handler, and the keydown handler (R4, R7, R12)
3. `practice/app.test.mjs`: extend the committed harness, run with `node --test practice/app.test.mjs` after a build. It loads the built `quiz.html` script in `node:vm` with a stubbed DOM and `localStorage`. The `reset-all` click branch moves its state changes into a `resetAllProgress()` function so the test can call it.
4. `README.md` (R15).

**How each R is tested**

- R1–R3: `app.test.mjs` asserts on `DATA.cards`: section coverage, a known master-table row, a three-column row, a flipped row, and no `*(legacy` card. It also calls `parseCards` with a missing heading, a duplicate row and an empty cell, and asserts each reports an error.
- R6, R8, R9: `app.test.mjs` drives `startRecall` and `gradeCard` and asserts due-before-new order, the `wrongs` then `id` tie-break, schedule, single requeue, and summary content.
- R10, R11: `app.test.mjs` round-trips `sanitizeProgress` and `mergeProgress`, including a file with no `cards` key, and calls `resetAllProgress()`. Export and second-tab sync are checked in the browser.
- R12: `app.test.mjs` asserts `weightedReadiness()` and `drillDue()` are unchanged after grading, and checks `nextAction()` order.
- R13: `app.test.mjs` asserts `inlineMd` on markup and on raw HTML.
- R4, R5, R7, R14, R9's **New set**, and the R12 `go` behaviour: exercised in a real browser with the Chrome DevTools tools, including keyboard use and both themes.
