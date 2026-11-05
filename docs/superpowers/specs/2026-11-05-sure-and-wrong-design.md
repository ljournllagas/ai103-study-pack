# Sure & wrong practice filter

**Tier:** Spec-only · **Status:** reviewed (8/10, round 2/3) · **Branch:** feature/sure-and-wrong (from main)

## Purpose

A wrong answer marked **I'm guessing** is a known gap. A wrong answer given without that mark is a
misconception: the learner believed something false, and the exam will exploit it. Today the app
cannot tell them apart, because `recordAnswer` stores `lastGuessed = guessed && correct` and drops
the guess mark on a miss. A **Sure & wrong** filter isolates the confident misses so they can be
practised first.

## Requirements

- **R1** Each question record gains a boolean `lastSure`. `recordAnswer(qid, picked, correct, guessed = null)`
  sets `r.lastSure = guessed === false`, so it is `true` only when the caller knew the guess mark and it
  was off. Practice and Drill (`submitAnswer`) pass `!!sess.guessed`; Exam (`syncExamProgress`, and
  `amendAnswer`'s first-record fallback) pass nothing, so exam answers store `lastSure = false`.
  Because the default becomes `null`, the existing line `r.lastGuessed = guessed && correct` changes to
  `r.lastGuessed = guessed === true && correct`, so `lastGuessed` stays a strict boolean (`false`, not
  `null`) for calls that omit the argument.
- **R2** `amendAnswer` sets `r.lastSure = false` on every amendment it applies.
- **R3** `lastSure: false` is part of every newly created record (the `recordAnswer` default and the
  note-only record in the note setter) and `resetHistory` sets it to `false`.
- **R4** `sanitizeProgress` keeps `lastSure: r.lastSure === true`, so records saved before this change
  (no field) load as `false` and never count. `mergeProgress` takes `lastSure` from the newer record
  (`newer.lastSure === true`), the same rule as `lastGuessed`. No Worker or D1 change.
- **R5** A question is **sure & wrong** when `hasHistory(r) && r.lastCorrect === false && r.lastSure === true`.
  `sureCount()` returns how many questions are sure & wrong.
- **R6** The Practice filter panel's *Question set* group shows a chip **Sure & wrong (N)** with
  `data-act="sure"`, placed directly after **My mistakes**, with `aria-pressed` reflecting the filter and
  `disabled` when `N` is 0 and the filter is off — the same markup pattern as its neighbours.
- **R7** `S.filters` gains `sure: false` in all four places the filters object is built: the initial
  state (`:1133`), `practiseIds` (`:1968`), `startSkill` (`:1991`) and **Clear all** (`:4320`). The `sure` toggle handler flips
  `S.filters.sure`, rebuilds the Practice set, sets `S.mode = 'practice'`, focuses `#filterToggle` and
  renders, exactly like the `mistakes` handler. `filteredPool` applies the R5 test when the filter is on.
- **R8** When on, the filter adds `sure & wrong` to the active-filter summary directly after
  `my mistakes` and counts in `activeCount` (the Filters badge). The empty-state sentence at `:3015`
  is unchanged. In the markup the chip label is written `Sure &amp;amp; wrong`, like `Build list &amp;amp; rows`,
  and the summary entry `sure & wrong` passes through `esc()`, so tests matching raw HTML assert `&amp;amp;`.
- **R9** **My mistakes**, **My guesses**, `lastGuessed`, the Leitner box and due date, solid,
  readiness, Drill, Exam, Case study and Progress behave exactly as before; the existing suite stays
  green, including the upload-limit test "the largest realistic progress record fits the upload limit"
  (`app.test.mjs:2473`), which now carries `lastSure` on every question. If that test fails, stop and
  ask the user: a Worker cap change is out of scope.
- **R10** The README Practice row describes **Sure & wrong**: the latest answer was wrong and was not
  marked **I'm guessing**, counted from Practice and Drill only.
- **R11** Tests cover: an unguessed Practice miss counts; a guessed Practice miss does not; a Drill
  miss counts the same way; an exam miss does not; an exam miss after a sure miss sets `lastSure`
  to `false`; a correct answer takes the question off the list through `lastCorrect` (an unguessed
  correct answer stores `lastSure = true`, per R1); omitting `guessed` stores `lastGuessed === false`; an old record without the field loads as `false`; sanitize, merge (newer
  wins both ways) and reset keep or clear the field; the chip label, count, disabled state and
  filter result; Clear all turns it off.

## Decisions

- One chip in Practice beside **My mistakes**; no other surface. (user)
- Counted from now on only: old misses have no guess information. (user)
- Leaves the list on the next correct answer, the same rule as **My mistakes**. (user)
- **My guesses** keeps meaning correct-and-guessed; guessed misses appear only under **My mistakes**;
  solid and readiness maths unchanged. (user)
- Exam misses never count, because Exam has no guess button and mirrors the real exam UI. (user)
- The latest answer decides: an exam answer after a sure miss clears `lastSure`. (user)
- Store one `lastSure` field rather than the raw guess mark, so there is one guess field per meaning. (user)
- `guessed` defaults to `null` ("not asked") so the exam call sites need no change. (default)
- The field is always written as a boolean, like `lastGuessed`, rather than omitted when false. It adds
  about 16 bytes a question (~7.6 KB at 475 questions) to the synced payload. (default)
- The empty-state sentence stays as it is: it already omits Trouble spots and Build list & rows, and
  two existing tests (`app.test.mjs:734`, `:923`) pin its text. (default)

## Out of scope

- Reordering Drill to put sure & wrong questions first.
- A Progress panel, count or chart for sure & wrong.
- A guess button in Exam mode or Case study.
- Marking sure & wrong questions in **Export mistakes (.md)** or in the re-learn prompt.
- Any Worker, D1 schema or payload-cap change. The worst-case payload (a 500-character note on every
  question) was already near the 640 KB cap before this change, per `cloudflare/worker.mjs:5`; that is
  a pre-existing limit, not this feature's.

## Existing state

- `practice/quiz.template.html:799` `recordAnswer` — the only place a miss is recorded outside Exam
  amendments; stores `lastGuessed = guessed && correct`.
- `:1443` `amendAnswer`, `:1464` `syncExamProgress` — Exam's recording path, no guess argument.
- `:1896` `submitAnswer` — Practice and Drill, passes `!!sess.guessed`.
- `:307` sanitize, `:2138` merge, `:877` note-only record, `:884` `resetHistory`.
- `:1609` `filteredPool`, `:2935`–`:2966` filter summary and chips, `:4278` toggle handlers.
- `practice/app.test.mjs:568`–`:617` — the `lastGuessed` tests this feature mirrors.

## Implementation notes

Files: `practice/quiz.template.html`, `practice/app.test.mjs`, `README.md`. Rebuild with
`node practice/build-quiz.mjs` before every test run; tests are `node --test practice/app.test.mjs`.

Order:
1. Tests for R1–R4 (record, amend, defaults, sanitize, merge, reset), then the recording changes.
2. Tests for R5–R8 (count, chip, filter, summary, Clear all), then `sureCount`, the filter key, the
   handler and the chip.
3. README row (R10). R9 is covered by the existing suite staying green.

Testing per R: R1–R3 drive `recordAnswer`, `submitAnswer` in Practice and Drill, and
`syncExamProgress`/`amendAnswer` through the vm harness and read `saved.questions[id].lastSure`;
R4 calls `sanitizeProgress` and `mergeProgress` directly, as the `lastGuessed` test at `:600` does;
R5–R8 set `saved.questions`, render Practice, and assert the chip text, `disabled`, `aria-pressed`,
`filteredPool()` ids, the summary text and the badge count; R10 is checked by reading the README.
