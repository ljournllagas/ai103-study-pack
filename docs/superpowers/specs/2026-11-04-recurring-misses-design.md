# Skills you keep missing

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

`Past attempts` shows each paper's score and domain split. `Skills behind the misses` shows one
attempt. Neither answers the question a retake candidate actually has: *which skill do I keep
missing across papers?* Saved attempts already hold the missed ids, so the answer is one
aggregation away.

## Requirements

- **R1** `recurringMisses()` aggregates `saved.exams`:
  - For each attempt, take each distinct missed id that exists in `QUESTIONS` (case ids and unknown
    ids are ignored), map it to its `domain|skill`, and count one occurrence per question per
    attempt.
  - Return rows `{ domain, skill, misses, exams }`, where `misses` is the number of missed question
    occurrences and `exams` is the number of distinct attempts that missed at least one question in
    that skill. Sort by `misses` descending, then `exams` descending, then `DOMAINS` order, then
    skill name. Rows with no miss are absent.
- **R2** Progress shows a **Skills you keep missing** panel after `Past attempts`, only when
  `saved.exams.length >= 2` and `recurringMisses()` is non-empty. It lists the 8 most-missed rows:
  the skill as a `linkbtn` with `data-act="skill"`, the domain and
  **missed N time(s) in M attempt(s)**, and the miss count as the row value. When more rows exist
  it adds **Showing the 8 most-missed of N skills.** The footer is
  **Counted from your last 20 finished exams. Choose a skill to practise it.**
- **R3** No stored data changes, no new key, and no change to exam history, exam results, the
  single-attempt skill panel, or Practice.
- **R4** The README Progress row mentions the recurring-miss panel.
- **R5** Tests cover the aggregation, dedupe within one attempt, unknown ids, sorting, the
  two-attempt gate, the 8-row cap, and the skill link.

## Decisions

- Two attempts is the minimum for "keep missing": one attempt is already covered by the results
  screen, and calling a single miss a pattern would be dishonest.
- Count question occurrences, not attempts only: a skill that contributed three misses in one
  paper is a bigger gap than one miss in each of two papers.
- Bank questions only: every exam miss is a bank question; a stale or hand-edited id is ignored.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- Storing a per-skill history.
- A date range or per-domain filter.
- Changing the 20-attempt history cap.
- Recurring misses on Exam home (Progress owns the overview).

## Existing state

No stored data changes; the panel derives from `saved.exams[*].missed` and the question bank.

## Implementation notes

1. `practice/quiz.template.html`: `recurringMisses()`, `recurringMissesPanel()`, the panel call in
   `progressView` after `examHistoryPanel()`.
2. `practice/app.test.mjs`: aggregation, dedupe, unknown ids, gate, cap, link.
3. `README.md` (R4). Rebuild with `node practice/build-quiz.mjs` before tests.
