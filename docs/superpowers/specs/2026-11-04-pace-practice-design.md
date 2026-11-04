# Pace practice

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

`12-exam-day.md` says: "If a question takes > 90 seconds, flag it and move on." The exam budget is 120 minutes for 51 questions, about 141 seconds each. Only a full exam measures time today, and only per domain. Pace practice lets a learner build the 90-second habit in any Practice set.

## Requirements

- **R1** Practice's filter panel gains a chip **Pace (90 s)**, with `aria-pressed`, stored as `S.pace` (a session flag, default false, not persisted and not part of `S.filters`, so **Clear all** leaves it alone). Toggling it does not rebuild or reorder the current set. It re-renders, keeps focus on the chip, and announces **Pace on.** or **Pace off.**; turning it off pauses the timer first.
- **R2** With Pace on, an unanswered Practice question shows a timer block in its question panel, beside the progress line: **0:45** in `m:ss`, labelled **Time on this question**. It counts time spent on the question while Pace is on, so turning Pace on mid-question starts at **0:00**. It ticks once a second, is not announced every second, and stops when the answer is submitted; the timer block is then hidden, and the time appears in the summary. When the whole seconds exceed 90 (from **1:31**) the timer uses the existing `warning` style and its label becomes **Over 90 s: answer and move on**. That message goes through `announce()` once per question, tracked by `paceWarned` on the session; any re-render shows the current seconds and state without announcing again. The timer block has `aria-live="off"`, as the exam clock's does.
- **R3** Time is counted only while the Practice question is visible: switching mode, opening another destination, or the page being hidden pauses it, and returning resumes it. Time already counted is kept when Pace is turned off and on again for the same question.
- **R4** On submit with Pace on, the answer record in the session (`sess.answers[id]`) gains `secs`, the whole seconds counted. Nothing about time is written to `ai103.progress.v1`.
- **R5** The Practice summary, when at least one answer has `secs`, adds a **Pace** line: **Average n s per question · k over 90 s · exam budget is 141 s per question.**, where the average is over answers that have `secs`, rounded to whole seconds. When k > 0 it lists those questions by id with their seconds, slowest first and then by id, each with a **Practise** button, `aria-label` **Practise &lt;id&gt; again**,  **Practise <id> again**, reusing the existing `practise-missed` action with `data-ids` set to that one id.
- **R6** Drill, Exam and Case study are unchanged. The exam keeps its own dwell pacing.
- **R7** `README.md` documents **Pace (90 s)** in the Practice row.

## Decisions

- A session flag, not a saved preference: pace is a drill for a sitting, and the contract keeps preferences to theme and text size. (default)
- Practice only: Drill is about recall on a schedule, and the exam has its own clock. (default)
- Time is not saved to progress: it says how this sitting went, and storing it would add a field to every record for little value. (default)
- The threshold is 90 seconds, from `12-exam-day.md`; the 141-second budget is shown as context. (default)
- `pacePause` and `paceSeconds` accept a missing Practice session; the reset in `advance` and the `secs` stamp in `submitAnswer` run only in Practice, never Drill. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers. The spec cleared review at 8/10 with zero blockers in round 2; approval was automatic under the same instruction, so the user has not read it.

## Out of scope

- Auto-skipping or auto-flagging at 90 seconds.
- Time history across sessions.
- Pace in Drill, Exam or Case study.

## Existing state

No stored data changes.

## Implementation notes

1. `practice/quiz.template.html`:
   - State: `S.pace`; on the Practice session `paceStart` (ms timestamp while running, else 0), `paceSpent` (ms counted for the current question) and `paceWarned`; a module-level `paceHandle`, separate from the exam's `clockHandle`. Wherever `picked` is reset (`advance`, `start-over`, `buildPracticeSet`, `practiseIds`), call `pacePause()` first, then reset all three.
   - `paceBegin()`: does nothing unless `S.pace`, mode is Practice, the page is visible, and the current question is unanswered; does nothing if `paceStart` is already set; otherwise sets `paceStart = Date.now()`, clears any old `paceHandle` and starts a one-second `setInterval(paceTick)`.
   - `pacePause()`: if `paceStart` is set, adds `Date.now() − paceStart` to `paceSpent` and sets `paceStart = 0`; always clears `paceHandle`.
   - `paceSeconds()`: whole seconds of `paceSpent` plus any running span. `paceTick()`: repaints `#paceClock` and `#paceLabel` in place without `render()`, applies the warning style above 90 s, and announces once. A new `fmtPace(secs)` formats `m:ss`.
   - `render()` calls `paceBegin()` after drawing an unanswered Practice question with Pace on, and `practiceView` draws the current `paceSeconds()` and warning state. `setMode` calls `pacePause()` when leaving Practice. The `visibilitychange` handler runs its pace step before the exam guard: hidden calls `pacePause()`; visible in Practice calls `paceBegin()` and `paceTick()`.
   - `submitAnswer` calls `pacePause()` and stores `secs = paceSeconds()` when Pace is on (R4); `practiceSummary` adds the Pace line (R5); the chip and a `pace` click action in the filter panel (R1); the timer block in `practiceView` (R2).
2. `practice/app.test.mjs`: replace `Date.now` inside the sandbox with a controllable clock and call `paceTick()` directly, since the harness's `setInterval` never fires. Add a small helper that calls the document's `visibilitychange` listeners. Assert counting, that an option pick keeps the elapsed time, pausing on mode switch and on hide, resuming on visible, that off and on keeps time on the same question, the 90-second label and single announcement, `secs` on submit, the summary average and slowest-first list, that **Clear all** keeps Pace, that the exam's `clockHandle` is untouched, and that progress has no time field. Run `node practice/build-quiz.mjs` first.
3. A browser check of the live tick, the warning style, and the announcement.
4. `README.md` (R7).
