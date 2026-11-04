# Source traps recall section

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

The README says to read `10-source-conflicts.md` "before memorising anything", because community sources state some things that are wrong or out of date. That page can only be read. This adds a **Source traps** section to recall cards: each card shows a community claim and asks whether it is right, wrong, or outdated, and the back gives the ruling. Half the cards are claims the community got right, so answering "wrong" every time does not work.

## Requirements

- **R1** `practice/cards.mjs` exports `parseTraps(md)`, returning `{ cards, section, errors }`. `build-quiz.mjs` reads `10-source-conflicts.md`, appends the cards to `cards` and the section to `cardSections`, and fails with the existing `VALIDATION FAILED` output on any error, before writing files.
- **R2** One card per `## Conflict N — title <emoji> verdict` section. `front` = **Claim: «claim» What does the audit rule?**, where the claim is the text after the `**Claim (…):**` label on that section's first line starting with `**Claim`. `back` = the verdict words after the emoji with a capital first letter and a full stop (for example **Wrong.**, **Outdated names, right idea.**), then the text after `**Ruling:**` on the line starting with `**Ruling:**` with its first letter capitalised, then **(Conflict N in 10-source-conflicts.md)**, joined by single spaces. If the ruling ends with a sentence ending in `:`, which introduces a table the card cannot show, that sentence is dropped and the pointer reads **(the full ruling has a table: Conflict N in 10-source-conflicts.md)**.
- **R3** One card per row of the table under `## Where the community sources are *right* and worth keeping`. `front` uses the same wording with the row's Claim cell. `back` = **Right. Verified against <Verified against cell>.**
- **R4** The section has id `traps` and label **Source traps**. Card ids are ~~`traps-<FNV-1a hash of the front>`~~ `traps-<FNV-1a hash of the claim>`, so a change to the prompt wording cannot drop progress. A claim made of `*"…"*` quotes shows only the quoted words, joined by ` … `, in plain text; a claim with no quotes shows as written. A ruling is read to the next blank line. `parseTraps` reports an error if the conflicts heading pattern matches fewer than 12 sections, if any conflict has no claim, no ruling or no verdict, if the right-claims table is missing or has fewer than 12 body rows (excluding the header and separator), if a right-claims row has an empty Claim or Verified against cell, or if two cards share an id.
- **R5** Source traps cards behave exactly as other recall cards: they appear as a chip on Recall home, count towards **Due today**, **New** and **Solid**, are scheduled on the same intervals, and are included in **All sections**, in **Today's plan** recall targets, and in export and merge. No app logic changes beyond the data.
- **R6** Copy that says recall cards are only decision-table rows is updated: in `practice/quiz.template.html`, the Drill home panel line **The decision tables as flashcards.** and the Recall home lead **Each card is a row of the decision tables.**; in `README.md`, the pack table's `quiz.html` row and the **Drill → Recall cards** row. Both README places name the new section, its source file and the new total card count.

## Decisions

- Self-graded like other recall cards: "right, wrong, or outdated" with a written ruling does not reduce to an option pick. (default)
- The prompt is the open **What does the audit rule?**, because nine of the twelve verdicts (successor, imprecise, misleading, unverifiable, unverified, plausible, minor, will be stale) are not right, wrong, or outdated. The label is **Claim:**, not "Community claim:", because Conflict 4's claim is from Microsoft's own study guide. Conflicts 5 and 12 keep their claim lines as written, including the audit's description, because the ruling refers to them. (default)
- Include the community claims that were right, so the section cannot be passed by assuming every claim is a trap. (default)
- The verdict comes from the heading's own words, so the card says exactly what the audit says. (default)
- Only the `**Ruling:**` paragraph goes on the back, not tables that follow it; the back names the conflict number so the full page is one step away. (default)
- Amended after code review: italic quotes on every trap, plain text on every confirmed claim, and Conflict 5's audit commentary let the front give the answer away; and hashing the whole front tied ids to the prompt wording. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers. The spec cleared review at 7/10 with zero blockers in round 1; approval was automatic under that same instruction, so the user has not read it.

## Out of scope

- The sources table and the "How to resolve a conflict" section.
- Changes to recall card behaviour.

## Existing state

New card ids only; existing card records are untouched. Readiness is unaffected, because cards never count towards it. **Today's plan** recall targets grow by the new cards on the next day's snapshot.

## Implementation notes

1. `practice/cards.mjs`: `parseTraps` (R1–R4).
2. `practice/build-quiz.mjs`: read the file, call it, merge errors with the card errors, append to `cards` and `cardSections` (R1).
3. `practice/app.test.mjs`: assert the section, counts, one conflict card and one right card exactly, the absence of raw `**Claim` text, and `parseTraps` errors on a removed ruling, a removed table row and a missing heading (R1–R4). Assert the chip renders on Recall home (R5). The existing assertion that there are 11 card sections becomes 12. Run `node practice/build-quiz.mjs` first.
4. `README.md` (R6).
