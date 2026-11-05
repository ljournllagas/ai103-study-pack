# Wrong-option notes

**Tier:** Spec-only · **Status:** approved · **Branch:** feature/wrong-option-notes (from main)

## Purpose

Only 137 of 450 explanations say why the wrong options are wrong. On AI-103 the hard part is ruling
out the near-miss service, so after an answer the learner should see, under each wrong option, one
line saying why it does not fit this scenario.

## Requirements

- **R1** A single or multiple-choice question (main bank or case study) may carry `why`: an array the
  same length as `options`, in the author's option order. `why[i]` is a non-empty string (at most 220
  characters, no newline) for every wrong option and `null` for every correct option.
- **R2** `build-quiz.mjs` fails validation when `why` is present on an `order` or `rows` question, has
  the wrong length, has a note on a correct option, misses a note on a wrong option, has a note that is
  empty, over 220 characters or multi-line, or sits on a question whose option texts are not unique.
  A `why` that is not an array, or an entry that is neither a string nor `null`, also fails.
- **R3** The build keeps each note attached to its option through every shuffle and rotation: before
  the shuffles it records option text → note, and after all balancing it rebuilds
  `q.why = q.options.map(text => note or null)`. Questions without `why` are emitted without the key.
  No option, answer index or balance position changes for any question.
- **R4** `optionRows` with `feedback: true` (Practice, Drill and scored case studies) renders
  `q.why[i]` inside each wrong option as `<span class="opt-why">…</span>` as the last child of that
  option's `.opt-text` span (so it sits under the text, and the tag stays where it is), escaped with
  `esc()`. The picked wrong option keeps its existing `incorrect` class and "Your answer"
  tag, which is the highlight. Correct options and questions without `why` render exactly as before.
  Before feedback (an unanswered question) no note is rendered.
- **R5** `.opt-why` is styled in `tailwind/input.css` as a block line in the muted foreground colour,
  smaller than the option text and scaling with the text-size setting (`calc(13px * var(--ts))`), and
  works in both themes.
- **R6** The first batch of notes covers every single and multiple-choice question in `q-genai.json`
  (the Generative AI and agents core file, 32 questions). Each note is supported by the question's own
  verified Microsoft Learn source page or by the question's explanation, and the batch is fact-checked
  by an independent agent before commit.
- **R7** `audit.mjs` reports how many single and multiple-choice questions carry notes, per domain, so
  coverage of later batches is visible. Case-study questions have no domain and are counted on their
  own `case studies` line.
- **R8** README's Practice row and `13-question-audit.md` mention the notes and the first batch.
- **R9** Tests cover: notes render under wrong options only after feedback; the picked wrong option
  keeps "Your answer"; a correct option and a question without `why` render no `.opt-why`; the
  built `why` lines up with the built options for every question that has it (each note's option is a
  wrong option, and `why[i]` equals the source file's note for the option text `options[i]`); build validation rejects each R2 defect (via a pure validation helper exported from a
  module, not by running the whole build).

## Decisions

- Notes cover single and multiple-choice only; order and rows explanations already walk the sequence. (user)
- Show a note under every wrong option, picked one highlighted. (user)
- Notes are held to the bank's sourcing standard. (user)
- Synced progress is empty (D1 has no rows), so there are no misses to start from; the first batch is the
  highest-weight domain's core file, `q-genai.json`. (user: "misses first, then domain by exam weight")
- Notes live inline in the question files as `why`, in author order, not in a separate file, so editing
  a question and its notes happens in one place. (default)
- Notes are keyed to option text across the shuffles rather than permuted at each of the six
  permutation sites in the build, so a new permutation site cannot silently desynchronise them. (default)
- A note is backed by the question's own source page or explanation; no per-note evidence quote is added
  to `source-evidence.json`. The independent fact-check is the sourcing gate. (default)
- 220-character cap: one line on a phone, and keeps `questions.json` growth to about 60 KB for the whole bank. (default)
- The validation rules live in a small exported helper so tests can call it directly. (default)
- The README says "a one-line reason under each wrong option", not "notes", so it is not confused with
  the learner's own "Your note". (default, review round 1)

## Out of scope

- Notes in the exam review list, the mistakes export, the re-learn prompt or `question-bank.md`.
- Notes for questions outside `q-genai.json` in this batch; later batches go domain by domain.
- Rewriting existing explanations.
- Case-study notes: the batch has none, so the case-study build path runs the same helper but is
  exercised by data only from a later batch. (default, review round 1)

## Existing state

- `practice/build-quiz.mjs:139-153` main shuffle, `:174-184` main balance, `:224-243` case-study
  shuffle and balance, `:270-300` code and late balance sequences, `:315` writes `questions.json`.
- `practice/quiz.template.html:2358` `optionRows` — feedback tags for single/multi at `:2375-2381`.
- `tailwind/input.css:218` `.opt-tag` styles.
- Saved progress stores option indices; this change must not move any option (checked by diffing the
  built `questions.json` options and answers against `main`).

## Implementation notes

Files: `practice/option-notes.mjs` (new: `validateWhy(q)` returning error strings), `practice/build-quiz.mjs`,
`practice/quiz.template.html`, `tailwind/input.css`, `practice/audit.mjs`, `practice/q-genai.json`,
`practice/app.test.mjs`, `README.md`, `13-question-audit.md`.

Order: (1) tests for `validateWhy`, then the helper and its call in the build for main and case
questions; (2) the text-keyed carry-through and a test that built notes sit on wrong options; (3)
render test, then `optionRows` and the style; (4) audit count; (5) the `q-genai.json` batch, fact-check,
then a diff of built options/answers against `main` showing zero moved; (6) docs.

Testing per R: R1/R2 unit tests on `validateWhy`; R3 a test over the built `QUESTIONS` that every
`why` note sits on a non-answer index and that `why.length === options.length`, plus the zero-moved
diff; R4 render `optionRows(q, picked, { feedback: true })` and `{ feedback: false }` in the vm harness
with a question that has `why`; R5 by reading the built CSS and one browser check; R6 the fact-check
report; R7 by running `node practice/audit.mjs`; R8 by reading the docs.
