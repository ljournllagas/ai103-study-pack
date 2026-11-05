# Open-book exam

**Tier:** Spec-only · **Status:** approved · **Branch:** feature/open-book-exam (from main)

## Purpose

The real AI-103 exam lets candidates open Microsoft Learn during the exam, but every lookup costs clock
time. The learner should be able to sit an exam the same way: search Learn from the question, see how
long each question kept them away, and learn afterwards which lookups actually changed an answer and
what they cost.

## Requirements

- **R1** Exam home and the exam results page each have an **Open book** toggle (`data-act="open-book"`, `aria-pressed`) backed by the
  session flag `S.openBook`. The flag is off at boot and is not persisted. `startExam(focus)` reads it, so
  it applies to every start path: **Start new exam** and **Start weak-spot exam** on Exam home, and both
  **New exam** buttons on the results page. The results page's toggle sits beside its first **New exam**
  button, so the next paper can switch either way without a reload. While the flag is on, those buttons read
  "… (open book)". Starting with it on sets `ex.openBook = true`; the draw, size, clock and domain
  weights are unchanged.
- **R2** In an open-book exam the question panel shows an "Open book" badge in its meta row and a search
  form under the options: `<form data-lookup-form>` holding a text input (`id="lookupTerms"`, label
  "Search Microsoft Learn", maxlength 200) and a `type="submit"` **Search Learn** button with no
  `data-act`. The existing `submit` listener gets a `[data-lookup-form]` branch that calls
  `preventDefault()` and then `lookup(terms)`, so a click and Enter take the same path, once. Submitting
  trimmed, non-empty terms opens
  `https://learn.microsoft.com/en-us/search/?terms=<encodeURIComponent(terms)>` in a new tab with
  `noopener`, clears the input and records the lookup (R3). Empty terms open nothing and set the status
  line to "Type what to search for". The exam question view never renders the question's `source` URL,
  in open-book or closed-book exams. Typing in the input does not trigger the exam's 1–9 / F / Enter
  keys. The existing keydown listener already ignores INPUT targets, so no new guard is needed.
- **R3** Lookups are kept per question as `ex.lookups[qid] = { terms: [string…], before: [index…] }`:
  `terms` appends each search, `before` is a copy of the question's pick at its first lookup (empty if
  unanswered then). Searching the same terms twice records them twice. Each lookup calls `saveExam()`.
- **R4** Time away is counted per question in open-book exams only: it starts when the window blurs or
  the document becomes hidden while a question is on screen (`ex.awayFrom = Date.now()`,
  `ex.awayQ = qid`), and ends at the next window focus, visible document, or finish, adding
  `(min(now, endsAt) − awayFrom) / 1000` seconds to `ex.away[qid]`. A second start while already away is
  ignored. In `finishExam` the away period ends before `ex.finished` is set and before any answer is
  recorded (R6), so the question on screen at the deadline gets its last away time. Away start and away
  end each call `saveExam()`. Closed-book exams never set these fields.
- **R5** The exam snapshot saves and restores `openBook`, `lookups`, `away`, `awayFrom` and `awayQ`.
  Restore keeps `openBook` only when `=== true`; keeps lookups and away entries only for question ids in
  the paper, with `terms` filtered to strings (each cut to 200 characters), `before` filtered with the pick rules (an empty `before` is kept; an entry whose `terms` ends up empty
  is dropped),
  and `away` values clamped to non-negative finite numbers; drops `awayFrom` unless finite and `awayQ` is
  in the paper. Only `boot()` ends a restored away period, so time the app was closed counts as away.
  The cross-tab adopt in the storage listener replaces `S.exam` wholesale, as it does today. When the
  adopting tab is visible and focused (`!document.hidden && document.hasFocus()`), it then ends the
  adopted away period, because the learner is back on the exam
  in that tab. Old snapshots without these fields restore as closed-book.
- **R6** An open-book exam does not record answers to practice progress while it runs. On finish
  (including time expiry), every question with a non-empty pick is recorded once with `recordAnswer`.
  Questions with a lookup, or with `away[qid] >= 10` seconds, pass `guessed = true`: a right answer is
  not counted as learned and comes back tomorrow. Others pass `null`. Abandoning records nothing. Closed-book exams keep recording as today.
- **R7** Open-book results add a **Lookups** panel. For each question with a lookup, its state before
  and after is one of three:
  - **unanswered**: `pickComplete` is false, which covers an empty or partial order/rows pick
  - **right**: `isRight` is true
  - **wrong**: any other pick

  "Before" is `before`, and "after" is the final pick.

  The panel has:
  - A summary line: searches made, questions searched, total time away.
  - An outcome line with three counts. Every looked-up question falls into exactly one:
    - "Unchanged": the same pick (`samePick`), or unanswered both before and after.
    - "Answered after searching": unanswered before, right or wrong after. It also says how many were right.
    - "Changed after a lookup": answered before, then a different pick. The count is split into
      wrong → right, right → wrong, wrong → other wrong, and "cleared" (answered → unanswered). The
      cleared part is shown only when it is not zero.
  - One row per question with a lookup, or with at least 1 s of time away after rounding, in paper
    order, showing:
    - the id
    - the search terms, joined with " · "
    - the time away, rounded to whole seconds and shown as `m min s s` or `s s` (`0 s` when there is none)
    - the pick before its first lookup and the final pick, each written with `ansStr` plus ✓ or ✕, or
      "Not answered" when unanswered; "Answer unchanged" whenever the question counts as Unchanged
  - A question with time away but no lookup reads "No search" in place of the terms and shows no pick
    column.

  The panel replaces nothing that is already on the page.
- **R8** The exam history entry carries `openBook: true` for open-book attempts (kept by `sanitizeExams`
  only when `=== true`). Rules for these attempts:
  - History rows (the five newest) and the "N attempts" count still include them, with an "Open book" badge.
  - `previousAttempt` matches on the same `focus` and the same `openBook`.
  - They are left out of the trend chart, the Best and Latest figures, and `weakestDomains`.
  - When no closed-book attempt exists, the Best / Latest text is omitted, never `-Infinity%`.
  - `recurringMisses` still counts their misses: a miss with the book open is still a miss.
- **R9** README's Exam row describes the toggle, the lookup timing and the Lookups panel.
- **R10** Tests (vm harness) cover:
  - R1: the toggle starts an open-book exam, also from the results page, and an exam started with it off
    is closed-book.
  - R2: the form renders only in open-book, the search URL is built from the typed terms, empty terms set
    the status line, and `q.source` is absent from the question view.
  - R3: the lookup record.
  - R4: away start, end, ignored double start and the cap at `endsAt` on finish, with `Date.now` stubbed.
  - R5: a snapshot round-trip, damaged fields being dropped, an old snapshot restoring as closed-book,
    boot ending a restored away period, and a visible tab ending an adopted one.
  - R6: no records before finish, records with `lastGuessed` on finish, and none after abandon.
  - R7: the panel's summary counts, including the cleared and unanswered-both cases, and row outcomes.
  - R8: the sanitize keep/drop, previous-attempt matching, and exclusion from `weakestDomains`.

## Decisions

- An option on Exam mode, not a new mode. (user)
- A Search Learn button that searches the typed words; never the question's own source link, which would
  give the answer away. (user)
- Time away is counted per question. (user)
- Results show which lookups changed the answer and what they cost in time. (user)
- Away time starts on window blur as well as on a hidden document, so a lookup that opens a separate
  window still counts. Alt-tabbing to anything else also counts, which is accurate time off the exam.
  (default)
- Away time is not capped per period, unlike dwell (600 s), because the real cost of a long lookup is the
  point. Away time is cut at the deadline. (default)
- Open-book answers reach practice progress only on finish, and a looked-up question is recorded as a
  guess. A lookup made after answering would otherwise leave an amended answer counted as recall.
  (default)
- Open-book scores are kept out of trend, Best/Latest and weakest-domain advice. They would overstate
  readiness, and the exam-readiness views assume closed-book. (default)
- The toggle is session-only, so a reload never silently starts the next exam open-book. "New exam" on
  the results page follows the same flag, so a run of open-book papers needs one click each. (default,
  review round 1)
- 10 or more seconds away on a question also makes it a guess, so checking an already-open Learn tab
  without the search box still counts as open-book. (default, review round 1)

## Out of scope

- Embedding Learn in the app, or any check of what the learner read.
- A cap on lookups or a time penalty beyond the clock already running.
- Changes to Practice, Drill, Quick 10 or case studies.
- Exporting the lookups or including them in the re-learn prompt.
- Old cached builds: `sanitizeExams` on a build from before this change would strip `openBook` when it
  merges. Accepted risk. It is a single user, and the service worker moves every device to the deployed
  build.
- Sync or D1 schema changes: the history field rides inside the existing opaque progress blob; the exam
  snapshot is local only.

## Existing state

- `practice/quiz.template.html`:
  - The exam state is `S.exam` (comment at `:1146`). `saveExam`/`loadExamSnapshot` are at `:1174`/`:1192`,
    and `startExam(focus)` is at `:1503`.
  - `finishExam` is at `:1528`, `syncExamProgress` at `:1474` and `abandonExam` at `:1594`.
  - `recordExam` is at `:842`, `sanitizeExams` around `:380–404`, `previousAttempt` at `:3314`, and
    `weakestDomains` at `:1349`.
  - `examHistoryPanel` is at `:2601`, with the trend from `examTrend`. `examHome` is at `:3149`,
    `examQuestion` at `:3203` and `examResults` at `:3388`.
  - `examKey` is at `:1572`, the `visibilitychange` handler at `:5015`, and the `act` dispatch around `:4426`.
- `recordAnswer(qid, picked, correct, guessed)`: `guessed === true && correct` sets `lastGuessed`, with box ≤ 1
  and due tomorrow.
- Line numbers are from `main` after the wrong-option notes and source-changed badge merges, and may
  shift by a few lines.

## Implementation notes

Files: `practice/quiz.template.html`, `practice/app.test.mjs`, `README.md`. Rebuild with
`node practice/build-quiz.mjs`.

Order:
1. Toggle and `startExam` (R1).
2. Lookup form, its submit branch and `lookup(terms)` (R2, R3).
3. Away start/end helpers wired to blur/focus/visibility and `finishExam` (R4).
4. Snapshot fields (R5).
5. Deferred recording (R6).
6. Lookups panel (R7).
7. History flag and exclusions (R8).
8. README (R9).

Each step is written test-first in `app.test.mjs`.

Testing: as R10, using the existing harness helpers. `startExamWith`-style setup sets `S.exam` fields
directly. `Date.now` is stubbed inside the vm with `app.run`. One browser check of the form and the
Lookups panel.
