# Gap set as the recommended next step

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

The Progress page recommends the next action, but a learner with no due reviews is sent to a
160-question Practice queue in bank order. The blueprint coverage panel and its 20-question gap
set exist one scroll below the recommendation. This makes the gap set the recommendation whenever
it is the best next move.

## Requirements

- **R1** `nextAction()` keeps its current order through a resumable Practice session, then, before
  the generic practice fallbacks, returns a gap recommendation when `gapQueue()` is non-empty:
  `{ title: 'Close a coverage gap', copy, label: 'Practise N gap question(s)', act: 'gap-set' }`,
  where `N = gapQueue().length` and `copy` names the queue size and the number of distinct skills
  in it: **`N` question(s) from `S` skill(s) you have not fully covered. A short set spreads
  across them.**
- **R2** The Progress recommendation button renders `data-act="gap-set"` when `next.act` is set,
  and `data-act="go" data-mode="{next.mode}"` otherwise. Every existing recommendation keeps its
  current action.
- **R3** The gap recommendation ranks below a live exam, a resumable drill, due drill questions,
  a resumable recall set, due recall cards, and a resumable Practice session; it ranks above the
  no-history and generic practice fallbacks.
- **R4** No stored data changes and no change to the gap set itself, the gap-set handler, the
  coverage panel, or any other recommendation.
- **R5** Tests cover the fresh-learner recommendation, the button markup, the presence of a
  resumable Practice session ahead of it, and the fallback when every question is seen.
- **R6** The README Progress row says the recommended next step uses the gap set.

## Decisions

- Unseen questions outrank generic practice even after the first session: seeing something new is
  worth more than a second random pass, and the gap set is capped at 20.
- A resumable Practice session still wins: discarding a queue the learner already started is worse
  than starting a new set.
- The button reuses the existing `gap-set` action, so there is no second code path.
- The copy counts this queue, not every gap in the bank: saying "77 skills have questions" next to
  a 20-question set would read as a promise the set does not keep.
- All decisions were made by the implementer under the user's standing instruction to auto-accept
  recommended answers.

## Out of scope

- Changing `gapQueue` or the coverage panel.
- Recommending notes or skills over gaps.
- Any new action or storage key.

## Existing state

No stored data changes; the branch derives from the live `saved.questions`.

## Implementation notes

1. `practice/quiz.template.html`: the gap branch in `nextAction`, the `next.act` button markup in
   `progressView`.
2. `practice/app.test.mjs`: fresh recommendation, button, resumable practice priority, all-seen
   fallback.
3. `README.md` (R6). Rebuild with `node practice/build-quiz.mjs` before tests.
