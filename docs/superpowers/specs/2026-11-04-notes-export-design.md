# Export notes as Markdown

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

Notes are readable on Progress but only on the device. A printed or offline notebook of your own
words is useful in the last week and on the way to the test centre. **Export mistakes (.md)**
already covers wrong answers; this covers notes.

## Requirements

- **R1** `exportNotes()` writes `ai103-notes-YYYY-MM-DD.md` with
  `# AI-103 — notes to review`, a generated-date line with the note count, then one `##` section
  per domain that has notes, and one `### id · skill` block per note containing
  **My note:** followed by the note as a blockquote with every line prefixed `> `, the stem, the
  code block when the question has code, **Correct:** the answer letters, the explanation, and
  `[Microsoft source](url)`. The blockquote keeps a note's own `#` or fence lines from creating a
  new section or swallowing the rest of the file. The order follows `notesList()` (recent first)
  inside each domain. With no notes it sets `S.status = 'No notes to export.'` and writes no file.
- **R2** After a successful export it sets `S.status = 'Notes exported.'`, renders, and
  announces it.
- **R3** The **Your notes** panel gains a button **Export notes (.md)** with
  `data-act="export-notes"`, next to **Practise noted questions**. The empty panel is unchanged
  (it does not render).
- **R4** No stored data changes, no new key, and no change to Export progress, Export mistakes,
  Import, or the note text.
- **R5** The README Progress row mentions the notes export.
- **R6** Tests cover the file body, the note and source, the code block, the empty no-op, and the
  button.

## Decisions

- One file per export, dated, like Export mistakes: no settings and no archive.
- Group by domain so a printed copy follows the study pages.
- Notes are blockquoted: they are free text and often contain code or heading-like lines, which
  must not restructure the notebook.
- No re-learn prompt or wrong-answer language: a note is not necessarily a mistake.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- Importing notes from Markdown.
- A separate export for recall cards or exam history.
- Changing Export mistakes.

## Existing state

No stored data changes; the file is generated from `notesList()`.

## Implementation notes

1. `practice/quiz.template.html`: `exportNotes()`, the `export-notes` action, and the button in
   `notesPanel`.
2. `practice/app.test.mjs`: body, source, code, empty, button.
3. `README.md` (R5). Rebuild with `node practice/build-quiz.mjs` before tests.
