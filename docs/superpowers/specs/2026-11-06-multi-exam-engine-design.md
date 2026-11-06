# Multi-exam engine

**Tier:** Full · **Status:** reviewed (8/10, round 3/3, last fixes unreviewed) · **Branch:** feature/multi-exam-engine (from main)

## Goal

The study app is built for one exam (AI-103). The owner will sit AI-103 around January 2027, then AI-200 (Azure AI Cloud Developer Associate), then GH-300 (GitHub Copilot). This spec makes the app serve several exams from one engine, without changing AI-103 in any way the owner can see. It covers engine work only: no AI-200 or GH-300 content is written here.

Today the exam is hard-wired: storage keys are `ai103.*`, the sync code must match `AI103-XXXX-…`, `build-quiz.mjs` expects exactly 12 chapters and a fixed domain list, the scripts read `questions.json` and the chapters by fixed relative paths, and `practice/` is both the engine's folder and the folder Cloudflare serves.

## Vocabulary

- **Exam**: one certification the app supports, identified by an `id` such as `ai103`.
- **Engine**: code shared by all exams (template, build, scripts, tests, Worker).
- **Exam folder**: `exams/<id>/`, everything specific to one exam.
- **Parity**: an AI-103 rebuild that matches the baseline captured before any change (R2).
- **Site**: `site/`, the built output Cloudflare serves.

## Layout

```
engine/       quiz.template.html, build-quiz.mjs, every script, tests, worker
exams/ai103/  exam.json, NN-*.md chapters, README, q-*.json, case-studies,
              source-evidence, page-dates.json, page-changes.json, icons
exams/ai200/  same shape; only a placeholder scaffold in this work
site/         built output of published exams. AI-103 at the root (/quiz, /sw.js,
              unchanged URLs); other published exams under /<id>/
.draft/       built output of draft exams (gitignored, never deployed)
exams/<id>/generated/   questions.json, question-bank.md, case-studies.md
tailwind/     stays; its @source path is updated (R23)
```

## Requirements

**Foundation**

- **R1.** The repo has `engine/`, `exams/ai103/` and `site/` (layout above). Moving AI-103's files is a pure rename: no content line in a chapter, `q-*.json`, case study or evidence file changes except where a path inside it has to.
- **R2.** Before the first move, the baseline is captured: SHA-256 of AI-103's `questions.json`, `quiz.html`, `manifest.webmanifest` and `sw.js`, each hashed after normalising line endings to LF and replacing the `generated` date the build writes into the payload with a fixed string. Parity has two stages:
  - *Byte parity* holds after the move (R1) and after the config extraction (R4, R5, R6): all four hashes equal the baseline, because the template change is build-time substitution only (R6).
  - *Behavioural parity* holds after every step that adds behaviour (R7 onward): `questions.json` and `manifest.webmanifest` hashes still equal the baseline, the full AI-103 test suite passes, and a sample AI-103 progress file still loads. For `questions.json` to stay equal, every field a later requirement adds to the payload (lab cost and cleanup in R13, the outline flag in R15, and any others) is omitted when absent or empty, so AI-103's payload is unchanged. A diff of `quiz.html` against the baseline shows only code that a named requirement calls for: R10 and R24 (presence checks that hide a view whose data is absent, so AI-103, which has all parts, renders exactly as before), R12, R13, R14 (the "page text changed" display), R15, R21 (export and import) and R22; and `sw.js` differs only by R9. R11's accent override is not emitted for AI-103 (its accent is `null` in config), so it adds nothing there.
- **R3.** All existing tests pass after every step. The test count never decreases. Tests take the exam from an `EXAM` environment variable, default `ai103`.
- **R4.** Each exam has `exam.json`, validated by the engine: required fields present, `id`, sync-code prefix and URL base unique across exams, prefix shaped `^[A-Z0-9]{4,8}$`. An unknown `--exam` prints the valid ids and exits 1. A duplicate prefix or URL base fails the build.
- **R5.** Every engine script (build, audit, coverage, bullet-coverage, exam-alignment, length-bias, similarity, verify-sources, page-dates, make-video-audit) accepts `--exam <id>`, defaulting to `ai103`, and resolves paths through one shared `engine/exam.mjs`.

**Per-exam behaviour**

- **R6.** `quiz.template.html` contains no hard-coded exam name, key, prefix or URL. The build substitutes them into the template as text before writing `quiz.html`, so every one resolves before the page runs, including the `<title>`, the meta description and the pre-paint preferences script that run before `DATA` exists. The substituted values are: display name, short name, the four storage keys, the sync-code pattern and placeholder, install and coach and re-learn prompt text, download filenames, exam minutes, question count, pass mark (a percentage, as `PASS_MARK = 70` is today; a score such as 700 of 1000 is stored as 70), the per-domain exam draw (`DRAW`), the domain-to-chapter map (`DOMAIN_PAGES`), the outline-date and full exam titles used in the footer and in the coach and re-learn prompts, the sync-code generator's prefix and the invalid-code message, and every URL the page uses (manifest link, icon links, service-worker registration, the cached page path), each built from the exam's URL base. For `ai103` the substituted result is byte-identical to today's template output, and the storage keys are exactly `ai103.progress.v1`, `ai103.exam.v1`, `ai103.prefs.v1`, `ai103.sync.v1`. `DATA` gains no `exam` field.
- **R7.** The Worker accepts a sync code only if its prefix is in a known list. The list is exactly the prefixes of the `exam.json` files that exist, and a test fails if the two differ, so adding an exam adds a prefix. The payload shape and the D1 schema are unchanged, and existing AI-103 records and codes keep working. The 60-code cap stays shared. Each page's code pattern accepts only its own prefix, so another exam's code cannot be entered in it. A test checks that the Worker's redirect list equals the base URLs of the published exams.
- **R8.** The build writes published exams to `site/`, which stays committed (as the built files are under `practice/` today). AI-103's URLs are unchanged: `/quiz`, `/sw.js`, `/manifest.webmanifest`, icons. A published second exam is served under `/<id>/` and `/<id>/` redirects to `/<id>/quiz`, like `/` does for AI-103. `wrangler.json` serves `./site`. The generated study files (`questions.json`, `question-bank.md`, `case-studies.md`) are written to `exams/<id>/generated/`, not `site/`, so they are no longer publicly served.
- **R9.** `sw.js` and the manifest are generated per exam, each with its own scope, `id`, cache name and start URL. AI-103's cache name stays `ai103-v2`, its manifest `id` stays `/quiz`, and its scope stays `/`. A service worker's activate step deletes only caches whose name starts with `<id>-` (so `ai103-v2` for AI-103), never another exam's, because Cache Storage is shared by the whole origin. For AI-103 this changes nothing observable, as its caches are all named `ai103-v*`. Once a second *published* exam exists, AI-103's service worker also ignores that exam's URL base. Another exam's service worker is scoped to its own base, so offline fallback never serves one exam's page for another.
- **R10.** `exam.json` lists the allowed question types and whether case studies exist. The build rejects a question whose type is not allowed for that exam. Stand-ins for item types we cannot reproduce (for example hot-area as rows) are recorded in config and printed in the build summary. There is one switch for case studies, the `parts.caseStudies` field of R24. When it is false, the build does not read `case-studies.json` and the page hides the case-study views.
- **R11.** Each exam has its own display name, icons and accent colour, applied through a CSS variable. AI-103's accent is `null` in config, which emits no override, so its look and its `quiz.html` are unchanged.

**Tooling**

- **R12.** The code-question validator accepts `yaml`, `kql`, `sql` and `dockerfile` alongside `python`, `json` and `xml`. The checks are light: JSON through `JSON.parse`; the others reject empty input, tab indentation (yaml, dockerfile) and unbalanced quotes or brackets. No new dependency. Each language has tests with a good and a bad sample, and a `shortcut:` comment states the limit.
- **R13.** The lab format accepts optional `**Cost:**` and `**Cleanup:**` lines. When an exam's config sets `requireCostCleanup`, the build fails on a lab missing either. Both lines show in the labs tracker. AI-103 sets `requireCostCleanup: false` and its labs are not edited.
- **R14.** `page-dates` supports two adapters chosen by `exam.json`: `learn-date` (current behaviour, unchanged) and `text-hash`. With `text-hash`, the page's text is the contents of its `<main>` element (the whole body if there is none) with tags removed and whitespace collapsed, and `--save` stores a SHA-256 of it. A later run flags a page whose hash differs. A hash change is stored in `page-changes.json` as an entry with `kind: "hash"` and no dates. The build's check of `page-changes.json` (which today requires string `was` and `now`) accepts such an entry, and the `kind` field reaches the payload only for hash entries, so AI-103's payload is unchanged. The app shows it as "page text changed" where a date change shows "updated <date>". Each exam has its own baseline file, and a unit test covers both adapters and the display of both kinds.
- **R15.** Each exam's study-guide URL (the `outline.url` field of `exam.json`, with its last-known `outline.lastUpdated`) is a tracked page, added to the set of cited pages that `page-dates` checks. When its last-updated value moves, `page-changes.json` includes the outline, and Home shows a notice that the exam outline changed and the coverage list needs a re-check. A test covers the flag appearing and clearing.
- **R16.** `bullet-coverage` parses the chapter-01 checklist per exam and lists any bullet touched by fewer questions than the minimum in `exam.json` (default 3). "Touched" keeps the existing word-overlap heuristic; the stop-word list is shared, not per exam. The report is advisory, not a build gate. `exam-alignment` reads the exam's allowed types from config.

**Scaffold and process**

- **R17.** An `exams/ai200/` placeholder (exam.json with `draft: true`, small limits per R20, optional parts switched off per R24, a chapter set that meets those limits, a few placeholder questions) builds to `.draft/ai200/` (gitignored), never to `site/`, so a later deploy of `site/` cannot ship it. Draft exams are excluded from AI-103's service-worker ignore list (R9) and from the Worker redirects (R8), but their prefix is in the Worker's list (R7). With the placeholder present: the full AI-103 test suite passes with `EXAM=ai103`, and a separate smoke test builds `ai200` and checks it produces a page, a manifest and a service worker with their own scope and cache name. The UI tests that assume a 51-question exam are not run against `ai200`. It contains no real study content and is not deployed or linked.
- **R18.** `docs/new-exam.md` is a checklist for adding an exam, written from the AI-200 scaffold. The repo root `README.md` is a short pointer to `exams/` and `docs/new-exam.md`. AI-103's README moves into its exam folder.
- **R19.** Nothing is pushed or deployed. `verify-sources.mjs` keeps working per exam, so every future question still needs a verbatim evidence quote from an official page.

**Added in review**

- **R20.** The build's size limits come from `exam.json`: the minimum question count (51 for `ai103`), the exam draw per domain (`plan 14, genai 17, vision 7, text 7, info 6` for `ai103`) and the chapter count (12 for `ai103`, with the `13-` audit file still excluded from chapters). AI-103's values equal today's, so its build behaves the same. A draft exam may set small values.
- **R21.** The progress export file gains the exam id, written into the exported file only and never into the stored `saved` object, so the synced payload shape stays as R7 says. Import rejects a file whose exam id is present and differs from the page's exam, with a clear message. A file with no exam id is accepted only by AI-103 (existing exports). The "not an AI-103 progress file" message uses the exam's name.
- **R22.** The source host, search URL and labels come from `exam.json` (`source.host`, `source.searchUrl`, `source.label`): the build's source-URL check uses the host (`learn.microsoft.com` for `ai103`), and the page's "Microsoft source" link text, its source-changed badge, the open-book text, the `LEARN_SEARCH` URL and the coach and re-learn prompts use the label and search URL. AI-103's values equal today's strings.
- **R24.** The study-material parsers are configured per exam instead of fixed to AI-103. `exam.json` names the file for each role (decision tables, README, conflicts, labs, exam day), the recall-card section list, the minimum counts (conflicts, right-claim rows, labs) and which optional parts exist (case studies, conflicts, labs, final week). A part that is switched off is not read and is not shown in the page; an empty card-section list likewise skips reading the decision-tables and README files, so a draft exam need not have them. AI-103's values equal today's, so its build is unchanged. The draft placeholder switches the optional parts off and keeps chapters and questions, so it needs no fake AI-103-shaped content. When a real exam later switches a part on, that part's parser enforces the exam's own minimums.
- **R23.** Every file in the repo that names the old paths and is still run or built is updated: `tailwind/input.css` (`@source` points at `engine/quiz.template.html`), `design-system/tools/*.mjs`, `wrangler.json` and the scripts. Historical logs (`.audit/`, `design-system/AUDIT-LOG.md` and similar) are left as written. `13-question-audit.md` moves into the exam folder.

## Decisions

- Approach A: move into `engine/`, `exams/<id>/`, `site/` rather than parameterising in place. **(user)** AI-103 is then not a special case in any script.
- One shared engine with per-exam content folders, not a copy of the repo. **(user)**
- Progress, streak, daily goal, sync and readiness are fully separate per exam; `ai103.*` keys unchanged. **(user)**
- Engine split happens now, before the AI-103 sit; AI-200 content waits until after it. **(user)**
- One Worker and one D1; each exam under its own path; the sync code carries the exam. **(user)** The existing code format `PREFIX-XXXX-XXXX-XXXX-XXXX` already names the exam, so the prefix is the carrier and no table changes. **(default)**
- Each exam has its own service worker, scope, manifest, cache, name, icon and accent colour; AI-103's current URLs and cache are unchanged. **(user)**
- Exam time, question count, pass mark, domain weights, case studies and allowed types live in per-exam config. AI-200 starts at 120 minutes, pass 700 of 1000 (stored as 70%), and a placeholder question count marked unconfirmed (the guide states none); no case studies. **(user)**
- The study-material parsers (card sections, minimums, optional parts, file roles) are per-exam config, not copied AI-103 shape (R24). **(default)** Chosen over making each new exam fake the AI-103 file set, which would force empty sections and sham content.
- `site/` stays committed, like the built files under `practice/` today. **(default)**
- Acceptance gate: identical AI-103 build, saved progress loads, tests pass, before any AI-200 scaffold. **(user)**
- Add `yaml`, `kql`, `sql`, `dockerfile` code languages with cheap checks only, no execution. **(user)**
- Every lab carries a cost note and a teardown step for exams that require it. **(user)**
- AI-200 material, when written, goes: blueprint, domain chapters, decision tables and cookbook, then questions and cards, sourced from documentation pages. **(user)**
- Microsoft's practice assessment and sandbox are linked, never copied, with a manual score entry. **(user)**
- Questions are original, drafted from official public pages, each with a verified evidence quote. No real-exam or dump content is ever collected. **(user)**
- The structure is vendor-neutral but built only for AI-103, AI-200 and GH-300. **(user)**
- Item types we cannot reproduce use the closest existing format, recorded in config; live labs are not simulated. **(user)**
- Coverage is manifest-driven with at least 3 sourced questions per bullet and item types checked per domain. **(user)**
- GH-300 is the third exam (open to change). **(user)**
- `text-hash` fallback for source sites with no last-updated date; source site set per exam. **(user)**
- Each study guide is a tracked page, and a changed outline flags the exam. **(user)**
- `docs/new-exam.md` checklist first; a `new-exam` script only if adding GH-300 shows the steps are mechanical. **(user)**
- Exam-specific strings in the template are substituted at build time, not read from `DATA` at runtime, so AI-103 stays byte-identical until a feature adds behaviour; parity is two-staged (R2). **(default)** Chosen over runtime lookup because the title, meta and pre-paint script run before `DATA` exists.
- The sync payload carries no exam field and the Worker checks only the code prefix (R7): the client's own code pattern already isolates exams, and a payload field would change the synced record. **(default)** This replaces an earlier draft idea of a server-side exam check.
- The placeholder exam is marked draft and builds to `.draft/`, so a deploy of `site/` cannot ship it. **(default)**
- Generated study files move to `exams/<id>/generated/` and stop being served publicly. **(default)**
- Service-worker cleanup deletes only its own exam's caches (R9). **(default)**
- Progress export/import carries the exam id (R21), so one exam's file cannot be loaded into another. **(default)**
- Code-language checks need no new dependency (R12). **(default)**
- The chapter-01 checklist stays the skills manifest; there is no separate JSON copy. **(default)**
- The AI-200 placeholder is not deployed or linked. **(default)**
- AI-103's labs are not edited; its config sets `requireCostCleanup: false`. **(default)**
- Order of work: baseline, mechanical move, config extraction, storage and sync, `site/` and PWA, source tooling, placeholder scaffold, docs. Each step ends on the parity check. **(default)**

## Out of scope

- Any AI-200 or GH-300 chapter, question, card, case study or lab content.
- Deploying or pushing; any change to the live Worker or D1.
- A `new-exam` script.
- Simulating lab or interactive exam items.
- Any collection of real exam questions or dump content.
- Questions shared across exams.
- Support for other vendors' exams (AWS, Google, CompTIA).
- Case studies for AI-200.
- Any change to AI-103's content, look or behaviour.
- Raising the shared 60-code cap or splitting it per exam.
- A real YAML or KQL parser.
- Updating historical audit logs (`.audit/`, `design-system/AUDIT-LOG.md`) for the new paths.
- Running the full 51-question UI test suite against any exam other than AI-103.
