# Hands-on labs tracker

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

`11-labs.md` says AI-103 may include labs and that configurations "you only recognise if you have seen them" decide questions. It defines 12 labs, each with what to observe and an exam link. The app never mentions them, so there is no record of which have been done. This adds a **Hands-on labs** panel to Progress.

## Requirements

- **R1** `practice/cards.mjs` exports `parseLabs(md)`, returning `{ labs, errors }`. Each `## Lab N — title (domain…)` heading in `11-labs.md` becomes `{ id: 'lab-N', n: N, title, domains, examLink }`: `title` is the text between `— ` and the final ` (`, `domains` is the parenthesised text with its first letter capitalised (for example **Domains 2 and 5**), and `examLink` is the text after `**Exam link:**`, from the line starting with `**Exam link:**` to the next blank line, joined with spaces. `parseLabs` reports an error if fewer than 12 labs are found, if lab numbers are not 1 to N in order, or if a lab has no title, domains or exam link. `build-quiz.mjs` adds `labs` to the payload and fails with `VALIDATION FAILED` on any error before writing files.
- **R2** Progress's main column gains a **Hands-on labs** panel after **Skills to revisit** and before **Past attempts**. Its header shows **n of N done**, where N is the number of parsed labs. Each lab is an `li.rowcard` in a `ul.rows` with a `<label>` wrapping the checkbox and **Lab N — title**, so the text is part of the click target, the domains, and **Exam link:** with the exam link text rendered through `inlineMd`. A done lab also shows **Done YYYY-MM-DD**. The checkbox's `aria-describedby` names the domains and exam-link line and, when done, the date.
- **R3** Ticking a lab stores today's local date (`todayKey()`) and unticking removes it, reading the new state from the checkbox's `checked`. Each change announces **Lab N marked done.** or **Lab N marked not done.** Neither asks for confirmation. The change saves at once and keeps focus on that checkbox. The panel ends with **The steps and what to observe are in 11-labs.md.**
- **R4** Progress stores `labs: { 'lab-N': 'YYYY-MM-DD' }` in `ai103.progress.v1`. `sanitizeProgress` keeps an entry only if its id is a known lab and its value passes `isDateKey`; data without `labs` gets `{}`. `v` stays 1. Export, Import and second-tab sync carry it; a sync while a lab checkbox has focus re-renders and keeps focus on it. **Merge import** takes the union, and for a lab done in both keeps the earlier date. **Reset** clears it, and its dialog text becomes **Deletes every saved answer, note, recall card history, exam history, exam date, lab checklist, and Drill schedule on this device. Export a backup first if you need it. This cannot be undone.**
- **R5** Labs never change readiness, Drill, the exam, recall cards, **Today's plan**, or `nextAction()`.
- **R6** `README.md` mentions the labs panel in the Progress row and the `ai103.progress.v1` description.

## Decisions

- On Progress rather than a new destination: the design system caps navigation at five items, and labs are a checklist, not a study mode. (default)
- A date rather than a boolean: it answers "when did I last do this", at no extra cost. (default)
- No confirmation on untick: it reverts with one more click, and the contract's closed confirmation list does not include it. (default)
- The lab steps stay in `11-labs.md`; the panel shows the exam link because that is the examinable part to recall. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers. The spec cleared review at 8/10 with zero blockers in round 1; the implementation was written alongside the review and its notes were then applied. Approval was automatic under the same instruction, so the user has not read it.

## Out of scope

- Lab steps and observations in the app.
- The suggested schedule table.
- Links that open the Markdown file.

## Existing state

`ai103.progress.v1` gains one optional key, defaulted to `{}`, with no migration. An older build drops it on its next save, as it does for the other added keys.

## Implementation notes

1. `practice/cards.mjs`: `parseLabs` (R1). `practice/build-quiz.mjs`: read `11-labs.md`, add `labs` to the payload, merge errors (R1).
2. `practice/quiz.template.html`: `sanitizeProgress`, `mergeProgress`, initial `saved`, `resetAllProgress` and the reset dialog text (R4); `labsPanel()` in `progressView` (R2); a `change` handler branch for `[data-lab]` checkboxes that updates `saved.labs`, saves, sets `pendingFocus` to that checkbox, and re-renders (R3).
3. `practice/app.test.mjs`: parse assertions and error cases (R1); panel HTML for none done and one done (R2); ticking and unticking through a dispatched change (R3); sanitize, merge and reset (R4); readiness and `nextAction()` unchanged (R5). Run `node practice/build-quiz.mjs` first.
4. `README.md` (R6).
