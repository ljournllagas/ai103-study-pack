# Pace practice

**Tier:** Spec-only · **Status:** draft · **Branch:** study-enhancements (from main)

## Purpose

`12-exam-day.md` says: "If a question takes > 90 seconds, flag it and move on." The exam budget is 120 minutes for 51 questions, about 141 seconds each. Only a full exam measures time today, and only per domain. Pace practice lets a learner build the 90-second habit in any Practice set.

## Requirements

- **R1** Practice's filter panel gains a chip **Pace (90 s)**, with `aria-pressed`, stored as `S.pace` (a session flag, default false, not persisted and not part of `S.filters`, so **Clear all** leaves it alone). Toggling it does not rebuild or reorder the current set.
- **R2** With Pace on, an unanswered Practice question shows a timer block in its question panel, beside the progress line: **0:45** in `m:ss`, labelled **Time on this question**. It counts from when the question is first shown, ticks once a second, is not announced every second, and stops when the answer is submitted. Above 90 seconds the timer uses the existing `warning` style and its label becomes **Over 90 s: answer and move on**, announced once per question.
- **R3** Time is counted only while the Practice question is visible: switching mode, opening another destination, or the page being hidden pauses it, and returning resumes it. Time already counted is kept when Pace is turned off and on again for the same question.
- **R4** On submit with Pace on, the answer record in the session (`sess.answers[id]`) gains `secs`, the whole seconds counted. Nothing about time is written to `ai103.progress.v1`.
- **R5** The Practice summary, when at least one answer has `secs`, adds a **Pace** line: **Average n s per question · k over 90 s · exam budget is 141 s per question.** When k > 0 it lists those questions by id with their seconds, slowest first, each with a **Practise** link that starts a set of that one question through `practiseIds`.
- **R6** Drill, Exam and Case study are unchanged. The exam keeps its own dwell pacing.
- **R7** `README.md` documents **Pace (90 s)** in the Practice row.

## Decisions

- A session flag, not a saved preference: pace is a drill for a sitting, and the contract keeps preferences to theme and text size. (default)
- Practice only: Drill is about recall on a schedule, and the exam has its own clock. (default)
- Time is not saved to progress: it says how this sitting went, and storing it would add a field to every record for little value. (default)
- The threshold is 90 seconds, from `12-exam-day.md`; the 141-second budget is shown as context. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers.

## Out of scope

- Auto-skipping or auto-flagging at 90 seconds.
- Time history across sessions.
- Pace in Drill, Exam or Case study.

## Existing state

No stored data changes.

## Implementation notes

1. `practice/quiz.template.html`:
   - State: `S.pace`, and on the Practice session `paceStart` (ms timestamp while running, else 0) and `paceSpent` (ms counted for the current question), reset wherever `picked` is reset.
   - `paceBegin()`, `pacePause()`, `paceSeconds()`; a one-second interval running only while Pace is on and the Practice question is visible and unanswered, which repaints `#paceClock` in place without `render()` and announces the 90-second message once.
   - Call `pacePause()` in `setMode` when leaving Practice and on `visibilitychange` hidden; call `paceBegin()` when Practice renders an unanswered question with Pace on.
   - `submitAnswer` stores `secs` (R4); `practiceSummary` adds the Pace line (R5); the chip and a `pace` click action in the filter panel (R1); the timer block in `practiceView` (R2).
2. `practice/app.test.mjs`: drive with a fake `Date.now` to assert counting, pausing on mode switch, the 90-second label, `secs` on submit, the summary line and slowest-first list, that **Clear all** keeps Pace, and that progress has no time field. Run `node practice/build-quiz.mjs` first.
3. A browser check of the live tick, the warning style, and the announcement.
4. `README.md` (R7).
