# Search your notes in Practice

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

Practice search covers the stem, id, skill, options, and code. A learner who wrote "this is the
one about retry-after" cannot find the question again by that phrase. Notes are already stored;
including them in the search costs one field.

## Requirements

- **R1** `filteredPool()` includes `saved.questions[q.id].note` (when present) in the searchable
  text, alongside stem, id, skill, options, and code. Matching stays case-insensitive substring.
- **R2** The search field placeholder becomes
  **Question text, id, skill, note, or code**. The active-filter summary, Clear all, empty message,
  and filter combination behavior are unchanged.
- **R3** No stored data changes, no new key, and no change to notes, note saving, or any other
  filter.
- **R4** The README Practice row says search includes notes.
- **R5** Tests cover a note-only match, a note that does not match, and a note combined with a
  domain filter.

## Decisions

- Notes join the same single search box: a second notes-only search field would split a familiar
  control for one extra field.
- No ranking change: results are still the filtered pool, shuffled into a set.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- Searching recall cards, case studies, or exam history.
- Highlighting the matching note text.
- Fuzzy matching.

## Existing state

No stored data changes; `saved.questions[*].note` already exists.

## Implementation notes

1. `practice/quiz.template.html`: the search string in `filteredPool`, the placeholder in
   `practiceView`.
2. `practice/app.test.mjs`: note match, no match, domain combination.
3. `README.md` (R4). Rebuild with `node practice/build-quiz.mjs` before tests.
