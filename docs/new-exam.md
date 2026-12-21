# Adding an exam

A checklist for a new exam, built from the AI-200 draft scaffold in `exams/ai200/` and the rules in `engine/exam.mjs` (`validateExamConfig` is the authority on fields). Run every command from the repository root. Every script takes `--exam <id>`; the default is `ai103`.

Nothing here pushes or deploys. Publishing is a separate step you approve (see "Publish").

## 1. Folder

- [ ] Create `exams/<id>/`. `<id>` is lower-case letters and digits only (no hyphen: the service-worker cache cleanup matches `<id>-`). It must equal the folder name.
- [ ] Start by copying `exams/ai200/` (chapter `01`, `q-plan.json`, `source-evidence.json`, `exam.json`, the icons) and replace the placeholders.
- [ ] `exams/<id>/generated/` is built output. A draft's is git-ignored (`exams/ai200/generated/` is listed in `.gitignore`; add the same line for a new draft). AI-103's is tracked because parity hashes its `questions.json`.

## 2. `exam.json`

`node engine/build-quiz.mjs --exam <id>` validates every exam's `exam.json` first and exits 1 with a list of problems. Required: `id name shortName prefix urlBase examMinutes questionCount passMarkPercent domains limits parts files cards types source outline texts`.

**Core**

- [ ] `id`: as above. `name`: page title, for example "AI-200 Study Desk". `shortName`: short label, for example "AI-200".
- [ ] `prefix`: 4 to 8 capital letters or digits. It starts the sync code (`<PREFIX>-XXXX-XXXX-XXXX-XXXX`). Unique across exams.
- [ ] `urlBase`: starts and ends with `/`, for example `/ai200/`. Unique. `/` is the root exam (AI-103 only). The quiz is served at `<urlBase>quiz`.
- [ ] `examMinutes`, `questionCount`, `passMarkPercent`: positive numbers, taken from the official exam page. `questionCountNote: "unconfirmed"` is the only allowed value; set it while the count is a guess, drop it once confirmed.
- [ ] `accent`: `null` for the default theme, or a hex colour such as `#7c3aed`.
- [ ] `draft`: `true` builds to `.draft/<id>/` and never to `site/`. A published exam builds to `site/<urlBase>`.

**Domains and limits**

- [ ] `domains`: non-empty list of `{ id, label, weight, file, chapters, draw }`. `weight` is the display string (for example `"25–30%"`), `file` the `q-*.json` that holds the domain's questions, `chapters` the chapter files that teach it, `draw` the number of questions drawn for an exam paper (a whole number). The build fails if a domain has fewer questions than its `draw`.
- [ ] `limits`: `minQuestions` (build fails below it), `chapterCount` (the number of numbered chapter files the build must find), `minPerBullet` (default for `bullet-coverage.mjs`). All positive whole numbers.
- [ ] `parts`: `caseStudies`, `conflicts`, `labs`, `finalWeek`, each `true` or `false`. A part that is off is not read. `caseStudies` reads `case-studies.json`.
- [ ] `files`: names of the files for the parts that are on: `conflicts`, `labs`, `examDay` (for `finalWeek`), and `decisionTables` plus `readme` when `cards.sections` is not empty. `{}` when everything is off.
- [ ] `cards`: `sections` (recall-card sections read from the decision tables and README; each needs `id`, `label` and either `n` or `heading`; `[]` skips both files) and the minimum counts `minConflicts`, `minRightClaims`, `minLabs` (whole numbers, 0 allowed).
- [ ] `requireCostCleanup`: `true` makes the build fail on any lab without the lines below (AI-103 is `false`; it predates the rule).
- [ ] `types`: the allowed question `type` values (`single`, `multi`, `order`, `rows`, ...). Code questions are `type: "single"` plus a `code` field.
- [ ] `standIns`: `{}` or an object mapping an exam item type the app cannot reproduce to the closest format it uses instead; printed at build.

**Source and outline**

- [ ] `source`: `host` (bare host such as `learn.microsoft.com`; question `source` URLs must be on it), `searchUrl`, `label` (shown in the app), `adapter`: `learn-date` (the page's "Last updated on" date) or `text-hash` (a hash of the page text, for sites with no date).
- [ ] `outline`: `url` (the study guide, https) and `lastUpdated` (`YYYY-MM-DD`). It is tracked like a cited page.
- [ ] `texts`: `outlineDate`, `fullTitle`, `coachTitle`. They are written into the page: no quotes, backslashes, `$`, `<`, `>` or line breaks.

**Not an `exam.json` setting: legacy import.** Progress files with no exam id are accepted only for `ai103` (`legacyImport` in `engine/substitute.mjs` is `String(id === "ai103")`). Every other exam rejects them, so exports from a new exam always carry its `exam` id.

**Unconfirmed values in the AI-200 scaffold.** `examMinutes: 120`, `passMarkPercent: 70` and `questionCount: 4` are placeholders, as are the domain labels and weights, `outline.url` and `outline.lastUpdated`. Confirm each against the official exam page before publishing; do not publish on the scaffold's values.

## 3. Worker prefix list

The Worker is deployed without `exams/`, so its lists are literals in `engine/worker.mjs`.

- [ ] Add the new `prefix` to `EXAM_PREFIXES`, kept sorted. Drafts are included: a draft's sync codes must work too.
- [ ] `REDIRECT_BASES` lists the `urlBase` of every published non-root exam (it sends `<urlBase>` to `<urlBase>quiz`). Leave a draft out. Add it only when you publish.
- [ ] `engine/engine.test.mjs` compares both lists with every `exam.json` and fails if they drift.

## 4. Icons

- [ ] Put `icon-180.png`, `icon-192.png`, `icon-192-maskable.png`, `icon-512.png`, `icon-512-maskable.png` and `icon.svg` in `exams/<id>/`. Copy them from `exams/ai200/` and replace the artwork.
- [ ] Edit `icon.svg`: its `aria-label` and `<title>` still read "AI-103 Study Desk" in the scaffold and must name the new exam.
- [ ] The build copies every `icon*.png|svg` in the folder to the output folder.

## 5. Outline URL and baseline

- [ ] Set `outline.url` to the official study guide. `node engine/page-dates.mjs --exam <id>` (needs internet) reads each cited page and the study guide.
- [ ] `page-dates.json` is the baseline of each page's last-updated date (or `sha256:` text hash with `text-hash`). The study guide is seeded from `outline.lastUpdated` when absent.
- [ ] A plain run compares with the baseline, rewrites `page-changes.json` (the pages to re-check; the next build marks those questions "Source changed - re-check") and exits 1 if a page moved. A page that could not be read (for example HTTP 429) is a warning that keeps its baseline; the run still exits 0, so read the log before treating it as a clean pass.
- [ ] `--save` rewrites only `page-dates.json` from the live pages and clears `page-changes.json` to `{}`. Run it after you have re-checked the changed pages, and once for a new exam.

## 6. Content files

- [ ] Chapters are `NN-name.md` (two digits). The build expects exactly `limits.chapterCount` of them, each with a title.
- [ ] Chapter 01 is the skills manifest: the official skill bullets as `- [ ] ...` lines under `### ` headings. `engine/bullet-coverage.mjs` reads the first numbered chapter file, so keep the checklist there.
- [ ] Questions go in `q-*.json` (any mix of domains; `late: true` questions are balanced on their own sequence, so add new ones in a new file with a higher number). Each needs a `source` URL on `source.host`.
- [ ] `source-evidence.json` maps each question id to one verbatim quote from its cited page. A missing quote, or one for an unknown id, fails `verify-sources.mjs`.
- [ ] Optional `glossary.json`: a list of `{ "term", "aliases"?, "meaning" }` in plain English. The build stops on a bad or repeated entry; without the file the app shows no word list.
- [ ] Optional `plain.json`: `{ "ID": "note" }`, a reason in everyday words for a question, 45 words at most. The build stops on an unknown id; a question without a note shows none.
- [ ] Optional `"fix": true` on a code question whose options are changes to broken code. These questions fill the "Fix the code" drill; without any, the app shows no drill.
- [ ] Optional `pairs.json`: groups of 2–3 look-alike services for the "Which service?" drill, `{ "title", "source", "options": [{ "name", "use" }], "cases": [{ "ask", "answer" }] }` (`answer` is the option's position, from 0). Every option must be the answer at least once. Without the file the app shows no drill.
- [ ] Optional `coverage-topics.json`: a list of `{ "name", "pattern" }` (pattern is a case-insensitive regex). `engine/coverage.mjs` finds it by name; without it, it prints that there is nothing to check and exits 0.
- [ ] Labs, when `parts.labs` is on: each lab carries a `**Cost:**` line and a `**Cleanup:**` line. They are required when `requireCostCleanup` is `true`.

## 7. Sources and ethics

- [ ] Questions are original, written from official public pages (Microsoft Learn and the like). Link Microsoft's practice assessment and sandbox; never copy them.
- [ ] One verbatim evidence quote per question in `source-evidence.json`; a human still judges that the quote backs the marked answer.
- [ ] No real exam content and no exam dumps, ever: do not collect, paste, paraphrase or compare against them.

## 8. Build, test, audit

```
node engine/build-quiz.mjs --exam <id>      # validate and build (draft: .draft/<id>/, published: site/<urlBase>)
node --test engine/app.test.mjs engine/page-dates.test.mjs engine/engine.test.mjs engine/parity.test.mjs
node engine/audit.mjs --exam <id>           # answer-key consistency
node engine/coverage.mjs --exam <id>        # topic table (needs coverage-topics.json)
node engine/bullet-coverage.mjs --exam <id> # chapter 01 bullets with too few questions (advisory)
node engine/verify-sources.mjs --exam <id>  # internet: each evidence quote is still on its page
node engine/page-dates.mjs --exam <id>      # internet: cited pages that changed
node engine/parity.mjs compare --stage behavioural   # AI-103 output still matches the committed baseline
```

Also available: `engine/length-bias.mjs` and `engine/exam-alignment.mjs` (`--exam <id>`). `engine/audit-criteria.mjs` and `engine/make-video-audit.mjs` also take `--exam` but are AI-103-only: they hold AI-103's audit criteria and video notes. Tests take the exam from the `EXAM` environment variable (default `ai103`); tests that need a different exam build a throwaway root with `makeFixtureRoot` in `engine/testkit.mjs`.

The engine test run deletes `.draft/ai200` and `exams/ai200/generated` (git-ignored output), so a manual draft build of ai200 is wiped by the next test run; rebuild it afterwards.

Build exams one at a time, not concurrently. A draft never writes to `site/`; check with `git status` that nothing appears under `site/<id>`, and that `.draft/` stays git-ignored.

## 9. Publish

A separate step, taken only when the user approves.

- [ ] Every unconfirmed value in section 2 is confirmed; remove `questionCountNote`.
- [ ] Real chapters, questions and evidence are in place and the checks in section 8 pass, including `verify-sources.mjs`.
- [ ] Set `draft` to `false` in `exam.json`, rebuild (output moves to `site/<urlBase>`), and add the `urlBase` to `REDIRECT_BASES` in `engine/worker.mjs` (kept sorted; the test checks it).
- [ ] Rebuild the root exam too: `node engine/build-quiz.mjs --exam ai103`. A build writes the service worker of only the exam it builds, and AI-103's `site/sw.js` must now ignore the new base, or it would serve the cached AI-103 page for the new exam offline. `engine.test.mjs` fails if the committed `site/sw.js` is out of date. Do this after the new exam's own published build; the order of the two builds does not matter, but both must run after `draft` is `false` and the `urlBase` is final.
- [ ] Run the full test suite and parity again.
- [ ] Deploy with `npx wrangler deploy` only when asked. This work never deploys or pushes.
