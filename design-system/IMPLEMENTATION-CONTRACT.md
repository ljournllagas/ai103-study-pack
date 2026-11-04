# Final implementation contract — confirmed product decisions

Treat these as authoritative. They supersede any conflicting assumptions in older notes or designs.

1. **Exam persistence:** Store independently in `ai103.exam.v1`. Snapshot: question IDs, picks, flags, current index, `recorded` set, per-domain dwell, absolute `endsAt`. Save after each answer, flag, and jump. Clear on finish or abandon. Never include in progress export/import.
2. **Exam clock:** Absolute deadline continues while the app is closed. Resume with remaining time if reopened before deadline. If deadline passed, finalise on return, count unanswered wrong, and show exactly **“time expired while you were away”**. Never silently start a new exam. Dwell pauses while closed. Warn before leaving and provide explicit **Abandon exam**.
3. **Navigation:** Switching modes/tabs is non-destructive. Preserve Practice queue/index/filters, Drill queue, and partial Case Study answers. Active Drill shows **Resume drill (n left)** and separate **End drill**. Confirm only for **New exam**, **New set**, **Start over**, **Retry case**, **Reset**, and **Abandon exam**.
4. **Reset history:** Rename “Forget this question” to **Reset history**. Clear attempts, wrongs, box, due, and last-correct using the exact existing schema field names. Remove the question from Drill. Preserve the note. Exact confirmation: **“Resets your answer history and Drill schedule. Your note is kept.”** Deleting a note is separate. Note-only records (`attempts === 0`) do not count toward tracked/due/readiness/accuracy.
5. **Preferences:** Store separately in `ai103.prefs.v1`, including theme (`system` / `dark` / `light`) and any text-size choice. Device-local only; progress import must not overwrite it. First run follows OS, explicit choice wins, and **Use system** is available. If storage is blocked, use defaults for the session.

## Storage boundaries
- `ai103.progress.v1`: progress and notes; only this data is exported/imported.
- `ai103.exam.v1`: live exam snapshot; never exported/imported.
- `ai103.prefs.v1`: device preferences; never exported/imported.

Do not add a predicted exam score. Preserve the exam rules (51 questions, 120 minutes, 70% pass, 14/17/7/7/6 domain draw) and Drill rules (maximum 25; intervals 1/3/7/21 days; a missed item re-enters once later in the set).
