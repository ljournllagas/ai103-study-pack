# Live exam pace

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

The exam clock says how much time is left, but not whether the answer rate is on track. A learner can spend 8 minutes on question 3 and only discover the problem in the results screen. The live pace line turns the absolute clock into an actionable signal while there is still time to change it.

## Requirements

- **R1** `examPace(ex, now = Date.now())` returns `null` when `ex` or `ex.endsAt` is missing; otherwise
  `{ label, detail, cls, delta }`:
  - `total = EXAM_MINUTES * 60`; `remaining = min(total, max(0, (ex.endsAt - now) / 1000))`;
    `elapsed = total - remaining`; `answered = Object.keys(ex.picks || {}).length`;
    `left = max(0, ex.queue.length - answered)`.
  - When `left > 0`: `detail = Math.round(remaining / left) + ' s per unanswered question'`.
    `delta = answered * (total / ex.queue.length) - elapsed`.
    `|delta| < 60` gives `label = 'On pace'` and `cls = 'good'`. A positive `delta` gives
    `label = '+' + Math.round(delta / 60) + ' min'` and `cls = 'good'`; a negative one gives
    `label = '−' + Math.round(-delta / 60) + ' min'` and `cls = 'warn'`.
  - When `left === 0`: `label = 'All answered'`, `detail = fmtClock(remaining * 1000) + ' left'`,
    `cls = 'good'`, `delta = 0`.
- **R2** `examPaceBlock(ex)` returns the empty string when `examPace(ex)` is null; otherwise a row
  **Pace** with `<span class="badge {cls}" id="paceBadge">{label}</span>` and a
  `<p class="tiny muted" id="paceDetail">{detail}</p>`. It is placed in the Exam status panel of
  the question view (below the answered/flagged stats) and in the Exam progress panel of the
  grid.
- **R3** `paintClock()` calls `paintPace(ex)` after the clock paint. `paintPace` rewrites the
  badge class to `'badge ' + cls`, its text, and the detail text. Missing elements are a no-op.
  Pace changes are never announced: the clock is `aria-live="off"` and pace stays visual text.
- **R4** No stored data changes, no new key, no change to the clock, deadline, finishing,
  results, or the exam draw.
- **R5** The README Exam row mentions the live pace line.
- **R6** Tests cover ahead, behind, on pace, all answered, a missing exam, and the panel markup.

## Decisions

- Answer count, not question index, is the progress measure: jumping to question 40 with 2 answers
  should not read as on pace.
- One minute is the tolerance before claiming ahead or behind; second-by-second movement would be
  noise.
- The badge is `warn` behind and `good` otherwise, matching existing badge vocabulary; no red
  "bad" state, because being behind is recoverable.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- Per-domain pace during the exam.
- A pace warning announcement or sound.
- Pausing or adjusting the deadline.
- Changing the results-screen pacing summary.

## Existing state

No stored data changes; pace is derived from the live snapshot on every tick.

## Implementation notes

1. `practice/quiz.template.html`: `examPace`, `examPaceBlock`, `paintPace`, the `paintClock` call, and
   `examPaceBlock` in `examQuestion` and `examGrid`.
2. `practice/app.test.mjs`: pure `examPace` cases with a fixed `now`, the rendered badge, and the
   in-place update through `paintClock`.
3. `README.md` (R5). Rebuild with `node practice/build-quiz.mjs` before tests.
