# Quick 10 practice set

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

Practice always builds a queue from every question matching the filters — up to 160. That is right
for browsing, but wrong for a ten-minute session: there is no finish line and no score to react to.
A capped set turns the same filters into a short, scored session.

## Requirements

- **R1** The Practice filter panel shows a button **Quick 10 (N)** with `data-act="quick10"`,
  where `N = min(10, filteredPool().length)`. It is disabled when the pool is empty.
- **R2** `startQuickSet(n = 10)` builds `shuffle(filteredPool()).slice(0, n)` and, when non-empty,
  replaces the Practice session with that queue at index 0 and empty answers, pauses Pace, sets
  `S.mode = 'practice'`, `S.status = 'Quick set: N question(s).'`, renders, scrolls to the top,
  and announces the same sentence. It leaves `S.filters` untouched, so the active-filter summary
  and the next **New set** still describe the same filters. With an empty pool it does nothing.
- **R3** The set behaves exactly like any other Practice session: instant feedback, notes, guesses,
  Pace, `recordAnswer`, the summary score, and **New set** (which rebuilds the full filtered pool,
  not another ten) are unchanged.
- **R4** No stored data changes, no new key, and no change to Practice defaults, Drill, Recall,
  Exam, Case study, or Progress.
- **R5** The README Practice row mentions **Quick 10**.
- **R6** Tests cover the button label and disabled state, the cap, filter preservation, a pool
  smaller than ten, the status sentence, and the empty no-op.

## Decisions

- Ten, not a configurable length: a short session is the point, and a number picker would be
  another control to explain.
- Reuse the current filters instead of clearing them: filtering to a domain and pressing Quick 10
  is the obvious targeted session.
- The button is a one-shot action, not a toggle, so it carries no `aria-pressed`.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- A timer or exam rules for the set.
- A separate history for quick sets.
- A length choice or saved preference.
- Changing the default Practice queue.

## Existing state

No stored data changes; the session lives in memory like the existing Practice queue.

## Implementation notes

1. `practice/quiz.template.html`: `startQuickSet`, the `quick10` click action, and the button in
   `practiceView`'s filter panel.
2. `practice/app.test.mjs`: label, cap, filters, small pool, status, empty.
3. `README.md` (R5). Rebuild with `node practice/build-quiz.mjs` before tests.
