# Source-changed badge

**Tier:** Spec-only · **Status:** approved · **Branch:** feature/source-changed-badge (from main)

## Purpose

Every answer is verified against a Microsoft Learn page, and Learn pages change. `page-dates.mjs`
already prints the cited pages whose "Last updated on" date moved since the `page-dates.json`
baseline, but only to the console. The learner should see, on the question itself, that its source
moved and the answer needs re-checking, until they re-verify it and re-baseline.

## Requirements

- **R1** `page-dates.mjs` exports a pure `pageChanges(base, now, prev = {})` that returns
  `{ [url]: { was, now } }`, built as follows:
  - A URL in `base` whose `now` value differs from `base` and is either a `YYYY-MM-DD` date or
    `HTTP 404` is listed with `was = base[url]`.
  - A URL whose `now` is a transient failure (another HTTP status, or `null`) keeps its `prev` entry if it
    has one. A badge never disappears because one run could not read the page.
  - Pages missing from `base` and pages whose `now` equals `base` are not listed. Neither is a `prev`
    entry for a page this run read successfully, since that page is re-judged.
  - A `base` value that is not a date is never compared, so its page is not listed.
  Keys are returned in sorted order.
- **R2** Run without `--save`, `page-dates.mjs` writes `practice/page-changes.json` with
  `pageChanges(base, now, prev)` (`prev` is the existing `page-changes.json`, `{}` if absent; 2-space
  JSON, trailing newline), in addition to its current console output and exit code. Run with `--save`, it
  re-baselines and writes `{}` to `page-changes.json`. The new baseline stores a page's `now` only when it
  is a date or `HTTP 404`. Otherwise it keeps the page's old baseline value, or leaves the page out when
  it had none, so a failed read never becomes a baseline. If the run throws before all pages are fetched, the file is not written.
- **R3** `build-quiz.mjs` reads `page-changes.json` when it exists (absent means `{}`; invalid JSON is a
  build error) and sets `q.sourceChanged = { was, now }` on every main-bank and case-study question
  whose `source` is a key. Other questions are emitted without the key. No option or answer moves.
- **R4** A shared `sourceLink(q)` in `quiz.template.html` renders the existing "Microsoft source ↗" link
  and, when `q.sourceChanged` is set, a `<span class="badge warn source-changed">` after it reading
  "Source changed — re-check", with a `title` of "Microsoft Learn page updated <was> → <now> since the
  answer was verified" (escaped), or, when `now` is `HTTP 404`, "Microsoft Learn page no longer found
  (last updated <was>)". It replaces the three existing source-link sites: the Practice/Drill
  feedback, the scored case-study feedback and the exam review details. Without `sourceChanged` the
  markup is exactly today's link.
- **R5** The build log prints how many questions carry `sourceChanged`, so a rebuild shows the count.
- **R6** README's maintenance section says that `page-dates.mjs` writes `page-changes.json`, that a
  rebuild bakes the badge in, and that `--save` after re-verifying clears it. The current
  `page-changes.json` (from one real run) is committed.
- **R7** Tests: unit tests of `pageChanges` for each R1 case in `page-dates.test.mjs`; a vm test that
  `sourceLink` renders the badge with its title for a question with `sourceChanged` and no badge for
  one without; a test that the built questions carry `sourceChanged` exactly for the sources listed in
  the committed `page-changes.json`, each equal to that source's `{ was, now }` entry.

## Decisions

- `page-dates.mjs` writes the list of moved pages and the build bakes it into the app; the app cannot
  check Learn live. (user)
- The badge stays until the question is re-verified and `--save` is run. (user)
- A 404 counts as a change (the page is gone); other HTTP statuses and unreadable dates do not, so a rate
  limit during a run cannot badge half the bank. They are still printed to the console. (default)
- The badge shows only where the source link already shows — after feedback and in reviews — not on the
  unanswered question, so it never interrupts an attempt and Exam mode stays unchanged until results.
  (default)
- Transient failures carry the previous entry forward rather than dropping it or skipping the write, so
  the (user) badge-lifetime decision holds even on a rate-limited run. (default, review round 1)
- `page-changes.json` is committed: the deployed build bakes it in, and the build must work offline. (default)
- `--save` writes `{}` rather than deleting the file, so the file always exists in the repo. (default)

## Out of scope

- A filter chip or count in the app for changed questions; the console output of `page-dates.mjs` is the
  re-check list.
- Badging chapters or recall cards built on a changed page.
- Re-verification itself (`verify-sources.mjs`) and the re-learn prompt text.
- Saved progress: nothing is stored, so no sync or D1 change.

## Existing state

- `practice/page-dates.mjs` (37 lines): fetches each cited `source` 8 at a time, compares to
  `page-dates.json` (101 pages, all dates), prints CHANGED lines, `--save` rewrites the baseline, exits 1
  on changes or unreadable pages. Tested in `practice/page-dates.test.mjs` (`lastUpdated` only).
- `practice/quiz.template.html` source links at `:2423` (review details), `:3088` (feedback),
  `:3546` (case-study feedback). `.badge.warn` exists (`tailwind/input.css:167`).
- `practice/build-quiz.mjs` writes `questions.json` after the balance passes and an answer-index guard.

## Implementation notes

Files: `practice/page-dates.mjs`, `practice/page-dates.test.mjs`, `practice/page-changes.json` (new),
`practice/build-quiz.mjs`, `practice/quiz.template.html`, `practice/app.test.mjs`, `README.md`.

Order: (1) `pageChanges` tests, then the function and the file write in `page-dates.mjs`;
(2) build test, then reading `page-changes.json` and stamping `sourceChanged` plus the log line;
(3) `sourceLink` test, then the helper and the three call sites; (4) one real `page-dates.mjs` run,
commit its `page-changes.json`, rebuild; (5) README.

Testing per R: R1 `node --test practice/page-dates.test.mjs`; R2 by the real run in step 4 (file written,
sorted) and reading the code path for `--save`; R3/R7 app tests over the built `questions.json`; R4 vm
render test; R5 the build log; R6 reading the README.
