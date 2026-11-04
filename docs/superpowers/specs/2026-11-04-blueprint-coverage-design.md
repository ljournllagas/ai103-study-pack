# Blueprint coverage and gap practice

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

`Skills to revisit` only lists a skill after two answers, and `Domain readiness` only counts questions seen. Nothing says which of the 77 blueprint skills have **never been tested**, so a learner can look ready while whole skills are untouched. This panel makes the gaps visible and starts a set that closes them.

## Requirements

- **R1** `skillCoverage()` returns one row per distinct `domain + '|' + skill` in `QUESTIONS`:
  `{ domain, skill, total, seen, attempts, wrongs }`. `total` counts questions in the skill;
  `seen` counts those with history (`hasHistory`); `attempts` and `wrongs` are summed from those
  records. Rows are sorted by `DOMAINS` order, then skill name by `localeCompare`.
- **R2** `gapQueue(n = 20)` returns up to `n` **unseen** questions (`!hasHistory`), chosen
  breadth-first: skills are ordered by seen ratio `seen / total` ascending, then by exam weight
  descending (`weightPct`), then by `DOMAINS` order, then by skill name. Each pass takes one
  unseen question from each skill that still has one, in that order, until `n` is reached or no
  unseen question remains. Within a skill, questions are taken in `id` order. The result has no
  duplicates and every item is unseen. With no unseen question it returns `[]`.
- **R3** Progress gains a **Blueprint coverage** panel in the main column, after
  `Skills to revisit`. It shows:
  - `X of Y skills practised`, where practised means `seen > 0`, and a progress bar with
    `aria-valuenow` rounded to a whole percent.
  - One row per domain: label, `s/t skills` and `q/Q questions`, where `q` is the sum of `seen`.
  - A `<details>` block whose summary is **Never tried (N skills)** when `N > 0`, containing the
    untested skills grouped by domain, each a `chip` button with `data-act="skill"` and the text
    `skill (n)`, where `n` is the skill's `total`. When `N` is 0 the panel says
    **Every skill in the bank has at least one answer.** and no details block appears.
  - A primary button **Practise N gap question(s)** when unseen questions exist, where `N` is
    `min(20, unseen count)`, with `data-act="gap-set"`.
  - The panel keeps the existing no-prediction footer: **A coverage gap is not a score. It is a
    list of what the bank has not asked you yet.**
- **R4** `data-act="gap-set"` calls `practiseIds(gapQueue().map(q => q.id))`, sets
  `S.status = 'Gap set: N question(s) from your least-covered skills.'` (singular for 1), renders,
  scrolls to top, and announces the same sentence. It does nothing when the queue is empty.
- **R5** No stored data changes, no new storage key, and no change to readiness, `skillStats`,
  `nextAction`, Drill, Recall, Exam, Case study, or the final-week plan.
- **R6** The README Progress row mentions the coverage panel and the gap set.

## Decisions

- Untested skills, not low accuracy, define the panel: `Skills to revisit` already owns accuracy.
- Breadth-first gap set: twenty questions spread across twenty gaps beat twenty from one big skill.
- The summary keeps the word "skills" so the count is not mistaken for questions, and the skill
  controls reuse the `chip` style for a larger tap target and a consistent look beside the
  filter chips elsewhere in the app.
- The status says "least-covered" rather than "not tried": R2 lets a partially tried skill
  contribute its remaining unseen questions, so "not tried" could be false for that question.
- The details block is collapsed by default so a fresh install does not push the rest of Progress
  off the first screen; the count and the button carry the actionable signal.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- Blueprint bullets that have no question in the bank.
- Per-skill scheduling or a new storage key.
- Changing `Skill to revisit`'s two-attempt threshold.
- Coverage for case-study questions.

## Existing state

No stored data changes; the panel derives from `QUESTIONS` and `saved.questions` only.

## Implementation notes

1. `practice/quiz.template.html`: `skillCoverage()`, `gapQueue(n)`, `coveragePanel()`, the
   `gap-set` click action, and `coveragePanel()` in `progressView()` after `weakSkillsPanel()`.
2. `practice/app.test.mjs`: assert the 77-row shape and totals, the round-robin order, the unseen
   filter, the empty case, the panel text and button count, and the click action's queue.
3. `README.md` (R6). Rebuild with `node practice/build-quiz.mjs` before running tests.
