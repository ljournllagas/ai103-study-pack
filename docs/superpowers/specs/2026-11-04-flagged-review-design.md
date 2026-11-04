# Flagged questions after the exam

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

A flag during the exam means "I am not sure". After finishing, results list only the questions
answered wrong or left blank. A flagged question answered correctly disappears, even though the
uncertainty is exactly what the next study pass should address.

## Requirements

- **R1** `reviewDetails(items)` accepts an optional `tag` string and an optional `copy` boolean
  (default `true`) on each item. When `tag` is set, the summary starts with a
  `<span class="badge accent">{tag}</span>` before the id and stem. When `copy` is false, that
  item has no **Copy re-learn prompt** button. Existing callers are unchanged.
- **R2** `examResults` computes flagged-correct items: questions with an entry in `ex.flags` that
  are **not** in the missed set (a flagged wrong or unanswered question stays in the missed list
  and is not repeated). Each item carries `tag: 'Flagged · correct'` and `copy: false`.
- **R3** When flagged-correct items exist, results show a **Flagged for review** panel after
  **Questions to review** and before the history panel. It has the count, the sentence
  **You flagged these during the exam and answered them correctly. They are still worth a second
  look.**, `reviewDetails` for each item, and a button
  **Practise flagged (N)** with `data-act="practise-missed"` and the flagged ids in `data-ids`.
  With no flagged-correct items the panel is absent.
- **R4** The score, pass/fail, domain and skill breakdowns, history, exam snapshot, and storage
  are unchanged. A flagged question already in the missed list appears once, in **Questions to
  review**, not twice.
- **R5** The README Exam row mentions the flagged review.
- **R6** Tests cover the tag rendering, the missing copy button when `copy` is false, the
  flagged-correct panel, deduplication of a flagged miss, the empty case, and the practice action.

## Decisions

- A separate panel, not a mixed list: missed questions and "I was unsure but right" questions need
  different framing, and the existing missed panel's "Practise missed" action must keep its
  meaning.
- No copy prompt on a correct answer: the prompt text is built around a wrong answer.
- Flags are not cleared by finishing; the panel reads the live `ex.flags`, as the score does.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- Flagging questions in Practice or Drill (only Exam has flags).
- A flag filter on Progress.
- Changing the exam grid or flag control.

## Existing state

No stored data changes; the panel derives from the live `ex` only.

## Implementation notes

1. `practice/quiz.template.html`: `reviewDetails` tag/copy, the flagged computation and panel in
   `examResults`.
2. `practice/app.test.mjs`: tag/copy, panel presence, dedupe, empty, practice action.
3. `README.md` (R5). Rebuild with `node practice/build-quiz.mjs` before tests.
