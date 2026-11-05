# Open-book exam

**Tier:** Spec-only · **Status:** draft · **Branch:** feature/open-book-exam (from main)

## Purpose

The real AI-103 exam lets candidates open Microsoft Learn during the exam, but every lookup costs clock
time. The learner should be able to sit an exam the same way: search Learn from the question, see how
long each question kept them away, and learn afterwards which lookups actually changed an answer and
what they cost.

## Requirements

- **R1** Exam home has an **Open book** toggle (`data-act="open-book"`, `aria-pressed`), off by default
  and not persisted, that applies to both **Start new exam** and **Start weak-spot exam**. Starting with it
  on sets `ex.openBook = true`; the draw, size, clock and domain weights are unchanged.
- **R2** In an open-book exam the question panel shows an "Open book" badge in its meta row and a search
  form under the options: a text input (`id="lookupTerms"`, label "Search Microsoft Learn", maxlength 200)
  and a **Search Learn** button (`data-act="lookup"`). Submitting trimmed, non-empty terms opens
  `https://learn.microsoft.com/en-us/search/?terms=<encodeURIComponent(terms)>` in a new tab with
  `noopener`, clears the input and records the lookup (R3). Empty terms open nothing and set the status
  line to "Type what to search for". The exam question view never renders the question's `source` URL,
  in open-book or closed-book exams, and the input does not trigger the exam's 1–9 / F / Enter keys.
- **R3** Lookups are kept per question as `ex.lookups[qid] = { terms: [string…], before: [index…] }`:
  `terms` appends each search, `before` is a copy of the question's pick at its first lookup (empty if
  unanswered then). Searching the same terms twice records them twice.
- **R4** Time away is counted per question in open-book exams only: it starts when the window blurs or
  the document becomes hidden while a question is on screen (`ex.awayFrom = Date.now()`,
  `ex.awayQ = qid`), and ends at the next window focus, visible document, or finish, adding
  `(min(now, endsAt) − awayFrom) / 1000` seconds to `ex.away[qid]`. A second start while already away is
  ignored. Closed-book exams never set these fields.
- **R5** The exam snapshot saves and restores `openBook`, `lookups`, `away`, `awayFrom` and `awayQ`.
  Restore keeps `openBook` only when `=== true`; keeps lookups and away entries only for question ids in
  the paper, with `terms` filtered to strings (each cut to 200 characters), `before` filtered like picks,
  and `away` values clamped to non-negative finite numbers; drops `awayFrom` unless finite and `awayQ` is
  in the paper. A restored open-book exam that is away ends the away period on load, so time the app
  was closed counts as away. Old snapshots without these fields restore as closed-book.
- **R6** An open-book exam does not record answers to practice progress while it runs. On finish
  (including time expiry), every answered question is recorded once with `recordAnswer`: questions with a
  lookup pass `guessed = true` (a right answer is not counted as learned and comes back tomorrow), others
  pass `null`. Abandoning records nothing. Closed-book exams keep recording as today.
- **R7** Open-book results add a **Lookups** panel:
  - A summary line: searches made, questions searched, total time away, and how many answers changed
    after a lookup (wrong→right, right→wrong, other changes).
  - One row per question with a lookup or time away, in paper order, showing:
    - the id
    - the search terms, joined with " · "
    - the time away, as `m min s s` or `s s`
    - the pick before its first lookup and the final pick, as letters with ✓/✕, or "Answer unchanged"
  - A question with time away but no lookup reads "No search".

  The panel replaces nothing that is already on the page.
- **R8** The exam history entry carries `openBook: true` for open-book attempts (kept by `sanitizeExams`
  only when `=== true`). History rows show an "Open book" badge. Open-book attempts are compared only
  with other open-book attempts (as weak-spot papers are), and are left out of the trend chart, the Best /
  Latest figures and `weakestDomains`.
- **R9** README's Exam row describes the toggle, the lookup timing and the Lookups panel.
- **R10** Tests (vm harness) cover:
  - R1: the toggle starts an open-book exam, and an exam started with it off is closed-book.
  - R2: the form renders only in open-book, the search URL is built from the typed terms, empty terms set
    the status line, and `q.source` is absent from the question view.
  - R3: the lookup record.
  - R4: away start, end, ignored double start and the cap at `endsAt`, with `Date.now` stubbed.
  - R5: a snapshot round-trip, damaged fields being dropped, and an old snapshot restoring as closed-book.
  - R6: no records before finish, records with `lastGuessed` on finish, and none after abandon.
  - R7: the panel's summary counts and row outcomes.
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
- The toggle is session-only, so a reload never silently starts the next exam open-book. (default)

## Out of scope

- Embedding Learn in the app, or any check of what the learner read.
- A cap on lookups or a time penalty beyond the clock already running.
- Changes to Practice, Drill, Quick 10 or case studies.
- Exporting the lookups or including them in the re-learn prompt.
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
2. Lookup form, handler and `examKey` guard (R2, R3).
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
