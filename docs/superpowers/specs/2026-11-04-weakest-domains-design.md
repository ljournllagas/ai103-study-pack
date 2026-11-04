# Weakest domains in the final week

**Tier:** Spec-only · **Status:** draft · **Branch:** study-enhancements (from main)

## Purpose

The final-week plan in `12-exam-day.md` says on day −6 "Re-read the two weakest domain pages" and on day −5 "Labs for the weakest domain only", but **Today's plan** shows those rows without saying which domains they mean. This names them, with the page to read and the labs to do.

## Requirements

- **R1** `weakestDomains(n)` returns up to `n` domain ids, weakest first, with the basis it used:
  - If at least one exam attempt exists, from the newest attempt's `domains`: percentage `correct / total`, lowest first. Domains missing from that attempt are skipped. Basis: **from your exam on YYYY-MM-DD**, the attempt's local date as `todayKey(new Date(at))` gives it.
  - Otherwise, from `lifetimeAccuracy(domain)` for domains with a non-null value. Basis: **from all your answers so far**.
  - Ties are broken by the order of `DOMAINS`. With no exam attempt and no answered question, it returns no domains.
- **R2** Each domain has a study page: `plan` → `02-foundry-platform.md`, `genai` → `03-generative-ai-apps.md` and `04-agents.md`, `vision` → `05-computer-vision.md`, `text` → `06-language-speech.md`, `info` → `07-information-extraction.md`. Each domain also has a number, 1 to 5, in `DOMAINS` order, matching the labs' "domain N" notes.
- **R3** In **Today's plan** on day −6, under the day's row, the panel adds **Your two weakest: <label> (<pages>), <label> (<pages>), <basis>.** using `weakestDomains(2)`. With one domain it says **Your weakest: …**. With none it adds **Answer some questions or sit an exam to see your weakest domains.**
- **R4** On day −5 it adds **Your weakest: <label>, <basis>. Labs that cover it: Lab a, Lab b.** using `weakestDomains(1)`, where the labs are those whose `domains` text contains that domain's number as a whole number. Labs already done show **✓** after their number. If no lab covers it, the second sentence is **No lab in 11-labs.md covers it.** With no domain, the same message as R3.
- **R5** No other day, mode, or screen changes; nothing is stored.
- **R6** `README.md`'s Progress row mentions that the final week names the weakest domains.

## Decisions

- The newest exam attempt wins over lifetime accuracy, because an exam is drawn at the real domain weights and is closest to the real paper. (default)
- Matching is by day number, not by the row's text, so editing the wording in `12-exam-day.md` does not silently drop the hint. If those rows are moved to other days, the spec needs updating. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers.

## Out of scope

- Naming weakest skills, not domains.
- Links that open the Markdown pages.
- Changing `nextAction()`.

## Existing state

No stored data changes.

## Implementation notes

1. `practice/quiz.template.html`: `DOMAIN_PAGES`, `weakestDomains(n)`, and a `weakHint(days)` helper called from the final-week branch of `planPanel()`. Labs come from `DATA.labs`, matching `/\d+/g` in their `domains` text.
2. `practice/app.test.mjs`: assert R1 with an exam attempt, with only answers, with ties, and with nothing; R3 and R4 panel text for one, two and no domains, lab ticks, and an uncovered domain; and that day −3 adds nothing. Run `node practice/build-quiz.mjs` first.
3. `README.md` (R6).
