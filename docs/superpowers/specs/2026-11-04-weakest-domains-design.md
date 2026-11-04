# Weakest domains in the final week

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

The final-week plan in `12-exam-day.md` says on day −6 "Re-read the two weakest domain pages" and on day −5 "Labs for the weakest domain only", but **Today's plan** shows those rows without saying which domains they mean. This names them, with the page to read and the labs to do.

## Requirements

- **R1** `weakestDomains(n)` returns `{ ids, basis }`, plus `perfect: true` when every candidate domain is at 100%. `ids` holds up to `n` domain ids, weakest first, compared on the unrounded ratio `correct / total`; a domain at 100% is never included. `basis` is the plain string `from your exam on YYYY-MM-DD` or `from all your answers so far`, without bold or a full stop:
  - If an exam attempt with `answered > 0` and a non-empty `domains` exists, from the newest such attempt's `domains`; an unanswered attempt, such as one that expired untouched, is skipped: percentage `correct / total`, lowest first. Domains missing from that attempt are skipped. Basis: **from your exam on YYYY-MM-DD**, the attempt's local date as `todayKey(new Date(at))` gives it.
  - Otherwise, from each domain's unrounded lifetime share right, `(attempts − wrongs) / attempts`, for domains with history. (`lifetimeAccuracy` rounds to a 0–100 percentage, so it is not used here.) Basis: **from all your answers so far**.
  - Ties are broken by the order of `DOMAINS`. With no exam attempt and no answered question, it returns no domains and the basis `from all your answers so far`.
- **R2** Each domain has a study page: `plan` → `02-foundry-platform.md`, `genai` → `03-generative-ai-apps.md` and `04-agents.md`, `vision` → `05-computer-vision.md`, `text` → `06-language-speech.md`, `info` → `07-information-extraction.md`. Each domain also has a number, 1 to 5, in `DOMAINS` order, matching the labs' "domain N" notes.
- **R3** In **Today's plan** on day −6, under the day's row, the panel adds **Your two weakest: <label> (<pages>), <label> (<pages>), <basis>.**, with a domain's two pages joined by **and** using `weakestDomains(2)`. With one domain it says **Your weakest: <label> (<pages>), <basis>.** With none it adds **Answer some questions or sit an exam to see your weakest domains.**; when `perfect` is set it adds **Every domain you answered was fully right, <basis>. Use today for your weakest skills on Progress.**
- **R4** On day −5 it adds **Your weakest: <label>, <basis>. Labs that cover it: Lab a, Lab b.** using `weakestDomains(1)`, where the labs are those whose `domains` text contains that domain's number as a whole number. Labs already done show **✓** after their number. If no lab covers it, the second sentence is **No lab in 11-labs.md covers it.** With no domain, or when `perfect` is set, the same messages as R3.
- **R5** No other day, mode, or screen changes; nothing is stored.
- **R6** `README.md`'s Progress row mentions that the final week names the weakest domains.

## Decisions

- The newest exam attempt wins over lifetime accuracy, because an exam is drawn at the real domain weights and is closest to the real paper. (default)
- Matching is by day number, not by the row's text, so editing the wording in `12-exam-day.md` does not silently drop the hint. If those rows are moved to other days, the spec needs updating. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers. Round 1's blocker (unstated return shape) and its notes were fixed in the spec and the code; approval was automatic under the same instruction, so the user has not read it.

## Out of scope

- Naming weakest skills, not domains.
- Links that open the Markdown pages.
- Changing `nextAction()`.

## Existing state

No stored data changes.

## Implementation notes

1. `practice/quiz.template.html`: `DOMAIN_PAGES`, `weakestDomains(n)`, and a `weakHint(days)` helper called from the final-week branch of `planPanel()`. Labs come from `DATA.labs`, matching `/\d+/g` in their `domains` text.
2. `practice/app.test.mjs`: the R1, R3 and R4 tests already committed define the return shape and text; add cases for an unanswered newest attempt, all domains at 100%, and the genai page join. Assert R1 with an exam attempt, with only answers, with ties, and with nothing; R3 and R4 panel text for one, two and no domains, lab ticks, and an uncovered domain; and that day −3 adds nothing. Run `node practice/build-quiz.mjs` first.
3. `README.md` (R6).
