# Exam results skill breakdown

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

Exam results break the score down by domain, but a domain with two skills can hide which one caused
the misses. The per-question review is long and unordered. This panel groups the attempt by skill,
weakest first, and links each one to a practice set for that skill.

## Requirements

- **R1** `examSkillRows(ex)` returns one row per distinct `domain|skill` in `ex.queue`:
  `{ domain, skill, total, correct, missed }`. `correct` counts questions with a pick that
  `sameSet`s the answer; every other question counts as `missed`. Rows are sorted by
  `correct / total` ascending, then `missed` descending, then `DOMAINS` order, then skill name.
- **R2** The results screen shows a **Skills behind the misses** panel after **Performance by
  domain** and before **Questions to review**:
  - With no answered question it says **No answers were recorded in this attempt.**
  - With answered questions and no miss it says **Every skill in this attempt was fully correct.**
  - Otherwise it lists the 8 weakest rows with at least one miss: the skill as a `linkbtn` with
    `data-act="skill"`, its domain and `x/y correct`, the rounded percentage, and a progress bar.
    When more than 8 rows have a miss it adds **Showing the 8 weakest of N skills with a miss.**
  - The footer is **Choose a skill to practise every question the bank has for it.**
- **R3** No change to the score, pass/fail, history, storage, or results comparison. The panel is
  derived from the live `ex` only.
- **R4** The README Exam row mentions the per-skill breakdown.
- **R5** Tests cover the row counts, sorting, unanswered-as-missed, the three panel states, the
  8-row cap, and the skill link.

## Decisions

- Skill names are reused as the link target: `startSkill(domain, skill)` already builds the right
  filtered practice set, so no new action is needed.
- Eight rows keeps the panel readable on a phone; the count sentence names the rest.
- Unanswered questions count as misses here, matching the score, which also counts them wrong.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- Changing the domain breakdown or the score.
- Storing a per-skill history.
- Skill breakdown on Progress (the all-time `Skills to revisit` panel already covers that).

## Existing state

No stored data changes; the panel derives from `ex.queue` and `ex.picks`.

## Implementation notes

1. `practice/quiz.template.html`: `examSkillRows(ex)`, `examSkillPanel(ex)`, and the panel call in
   `examResults`.
2. `practice/app.test.mjs`: row counts, sorting, unanswered, panel states, cap, and link.
3. `README.md` (R4). Rebuild with `node practice/build-quiz.mjs` before tests.
