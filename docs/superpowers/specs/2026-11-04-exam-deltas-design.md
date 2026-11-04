# Exam results compared with the previous attempt

**Tier:** Spec-only · **Status:** draft · **Branch:** study-enhancements (from main)

## Purpose

Exam history now keeps per-domain scores, but the results screen of a finished exam shows only that attempt and all-time accuracy. A learner cannot see at a glance whether the last study cycle moved each domain. This adds the change since the previous attempt.

## Requirements

- **R1** `recordExam` stores the new entry's `at` on the exam as `ex.recordedAt`. `previousAttempt(ex)` returns the newest entry in `saved.exams` with `at < ex.recordedAt`, `answered > 0` and a non-empty `domains`, or null. Anchoring on the shown attempt's own timestamp means a storage sync, a merge import adding newer attempts, or a replace import cannot change what the open results screen compares with. When the shown attempt itself has nothing answered, no comparison is shown.
- **R2** When a previous attempt exists, the results score panel adds, as a `<p class="small">` directly after the unanswered and flagged line, **<sign>n points since your attempt on YYYY-MM-DD.**, where n is this attempt's percentage minus the previous attempt's percentage, each `Math.round(correct / total * 100)`; the sign is **+** for a rise, **−** (U+2212) for a fall, and the line reads **Same score as your attempt on YYYY-MM-DD.** when equal. The date is `todayKey(new Date(at))`.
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

1. `practice/quiz.template.html`: `ex.recordedAt` in `recordExam`, `previousAttempt(ex)`, a `pointsDelta(now, before)` formatter returning the signed string (for example `+12` or `−8`) or `''` when equal, the score-panel line, and the domain-row suffix in `examResults`.
2. `practice/app.test.mjs`: finish an exam with a previous attempt in history and assert the overall line for a rise, a fall and equal, the domain suffixes, a domain absent from the previous attempt, an unanswered previous attempt being skipped, no change with no history, no comparison for an untouched shown attempt, and an unchanged comparison after a newer attempt is added while the results are open. Run `node practice/build-quiz.mjs` first.
3. `README.md` (R6).
