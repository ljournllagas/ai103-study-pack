# Exam results compared with the previous attempt

**Tier:** Spec-only · **Status:** draft · **Branch:** study-enhancements (from main)

## Purpose

Exam history now keeps per-domain scores, but the results screen of a finished exam shows only that attempt and all-time accuracy. A learner cannot see at a glance whether the last study cycle moved each domain. This adds the change since the previous attempt.

## Requirements

- **R1** `previousAttempt()` returns the newest entry in `saved.exams` before the last one that has `answered > 0` and a non-empty `domains`, or null. The last entry is the attempt being shown, because `finishExam` records it before rendering.
- **R2** When a previous attempt exists, the results score panel adds **<sign>n points since your attempt on YYYY-MM-DD.**, where n is this attempt's percentage minus the previous attempt's percentage, each `Math.round(correct / total * 100)`; the sign is **+** for a rise, **−** (U+2212) for a fall, and the line reads **Same score as your attempt on YYYY-MM-DD.** when equal. The date is `todayKey(new Date(at))`.
- **R3** Each domain row on the results screen adds, after the all-time figure, **· <sign>n vs last** using the same rounding and signs, or **· same as last** when equal. A domain absent from the previous attempt's `domains` shows no change. Rises and falls are told apart by the sign and the words, not colour alone.
- **R4** With no previous attempt, the results screen is unchanged.
- **R5** Nothing is stored, and the results of an exam abandoned or never finished are not affected. The text never predicts a score.
- **R6** `README.md`'s Exam row mentions the comparison.

## Decisions

- Compare with the previous answered attempt only, skipping one that expired untouched, as weakest domains do. (default)
- Whole percentage points, rounded per attempt, so the numbers match what each attempt displayed. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers.

## Out of scope

- Comparing with any attempt other than the previous answered one.
- Charts.

## Existing state

No stored data changes.

## Implementation notes

1. `practice/quiz.template.html`: `previousAttempt()`, a `pointsDelta(a, b)` formatter, the score-panel line, and the domain-row suffix in `examResults`.
2. `practice/app.test.mjs`: finish an exam with a previous attempt in history and assert the overall line for a rise, a fall and equal, the domain suffixes, a domain absent from the previous attempt, an unanswered previous attempt being skipped, and no change with no history. Run `node practice/build-quiz.mjs` first.
3. `README.md` (R6).
