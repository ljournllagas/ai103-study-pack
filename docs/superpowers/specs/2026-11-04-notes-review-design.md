# Your notes review

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

Notes are written per question and then never appear again. In the last week, a learner's own
words are the cheapest revision material in the app, and there is no way to read them without
reopening each question. This panel lists them on Progress and starts a practice set from them.

## Requirements

- **R1** `notesList()` returns `{ q, rec }` for every bank question whose record has a non-empty
  `note`, sorted by `rec.lastAnswered` descending, then `q.id` ascending. A record with
  `attempts === 0` (note only) is included. Ids that are not in `QUESTIONS` are ignored.
- **R2** Progress shows a **Your notes** panel in the main column, after `Blueprint coverage` and
  before `Hands-on labs`, only when `notesList()` is non-empty. It shows:
  - a count `N note(s)` beside the heading.
  - the **10 most recent** notes, each with the domain label, question id, the note text, and the
    question stem truncated to 110 characters plus `…` when longer. All text is escaped.
  - `Showing the 10 most recent of N.` when `N > 10`.
  - a button **Practise noted questions (N)** with `data-act="notes-set"`.
  - the footer **Notes stay on this device and travel with Export progress.**
- **R3** `data-act="notes-set"` calls `practiseIds(notesList().map(x => x.q.id))`, sets
  `S.status = 'Notes set: N question(s).'` (singular for 1), renders, scrolls to top, and
  announces the same sentence. It does nothing when the list is empty.
- **R4** No stored data changes, no new storage key, and no change to notes, Reset history,
  export/import, readiness, Drill, Recall, Exam, Case study, or the plan.
- **R5** The README Progress row mentions the notes panel and its practice action.
- **R6** Tests cover the ordering, note-only records, escaping, the 10-note cap, the empty case,
  the button markup and the started queue.

## Decisions

- Ten notes, not all: the panel is a reminder surface, and the practice button covers the full
  set. The count and the truncation sentence keep the rest discoverable.
- Recent answers first, then unanswered note-only records in id order: the note you wrote after a
  miss is the one you most likely need again.
- Bank questions only: notes are only written from Practice, Drill and exam review, which are all
  bank questions; case questions have no note control.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- Editing a note from the panel.
- Exporting notes as a separate Markdown file (Export progress already carries them).
- Notes on recall cards or case-study questions.
- Pinning or tagging notes.

## Existing state

No stored data changes; the panel derives from `saved.questions[*].note`.

## Implementation notes

1. `practice/quiz.template.html`: `notesList()`, `notesPanel()`, the `notes-set` click action,
   and `notesPanel()` in `progressView()` after `coveragePanel()`.
2. `practice/app.test.mjs`: ordering, note-only, escaping, cap, empty, and click-queue tests.
3. `README.md` (R5). Rebuild with `node practice/build-quiz.mjs` before tests.
