# Multi-exam engine

**Tier:** Full · **Status:** draft · **Branch:** feature/multi-exam-engine (from main)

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
site/         built output. AI-103 at the root (/quiz, /sw.js, unchanged URLs);
              other exams under /<id>/ (/ai200/quiz, /ai200/sw.js)
```

## Requirements

**Foundation**

- **R1.** The repo has `engine/`, `exams/ai103/` and `site/`. Moving AI-103's files is a pure rename: no content line in a chapter, `q-*.json`, case study or evidence file changes except where a path inside it has to.
- **R2.** Before the first move, the baseline is captured: SHA-256 of AI-103's `questions.json`, `quiz.html` (line endings normalised to LF), `manifest.webmanifest` and `sw.js`. After every later step the AI-103 rebuild matches the baseline. The one allowed difference is the `sw.js` ignore rule, and only once a second exam exists (R9).
- **R3.** All existing tests pass after every step. The test count never decreases. Tests take the exam from an `EXAM` environment variable, default `ai103`.
- **R4.** Each exam has `exam.json`, validated by the engine: required fields present, `id`, sync-code prefix and URL base unique across exams, prefix shaped `^[A-Z0-9]{4,8}$`. An unknown `--exam` prints the valid ids and exits 1. A duplicate prefix or URL base fails the build.
- **R5.** Every engine script (build, audit, coverage, bullet-coverage, exam-alignment, length-bias, similarity, verify-sources, page-dates, make-video-audit) accepts `--exam <id>`, defaulting to `ai103`, and resolves paths through one shared `engine/exam.mjs`.

**Per-exam behaviour**

- **R6.** `quiz.template.html` contains no hard-coded exam name, key or prefix. These come from `DATA.exam`: display name, short name, storage keys, sync-code pattern and placeholder, install and coach and re-learn prompt text, download filenames, `<title>` and meta description, exam minutes, question count, pass mark. For `ai103`, the storage keys are exactly `ai103.progress.v1`, `ai103.exam.v1`, `ai103.prefs.v1`, `ai103.sync.v1`.
- **R7.** The Worker accepts a sync code only if its prefix is in a known list (`AI103`, `AI200`, `GH300`). A test fails if that list differs from the prefixes in the `exam.json` files. A payload that names an exam must match the code's prefix, else 400. A payload with no exam field is accepted, so existing records still work. There is no D1 schema change. The 60-code cap stays shared.
- **R8.** The build writes to `site/`. AI-103's URLs are unchanged: `/quiz`, `/sw.js`, `/manifest.webmanifest`, icons. Other exams are served under `/<id>/`. `wrangler.json` serves `./site`.
- **R9.** `sw.js` and the manifest are generated per exam, each with its own scope, `id`, cache name and start URL. AI-103's cache name stays `ai103-v2`, its manifest `id` stays `/quiz`, and its scope stays `/`. Once a second exam exists, AI-103's service worker ignores that exam's URL base. Another exam's service worker is scoped to its own base, so offline fallback never serves one exam's page for another.
- **R10.** `exam.json` lists the allowed question types and whether case studies exist. The build rejects a question whose type is not allowed for that exam. Stand-ins for item types we cannot reproduce (for example hot-area as rows) are recorded in config and printed in the build summary.
- **R11.** Each exam has its own display name, icons and accent colour, applied through a CSS variable. AI-103's look is unchanged.

**Tooling**

- **R12.** The code-question validator accepts `yaml`, `kql`, `sql` and `dockerfile` alongside `python`, `json` and `xml`. The checks are light: JSON through `JSON.parse`; the others reject empty input, tab indentation (yaml, dockerfile) and unbalanced quotes or brackets. No new dependency. Each language has tests with a good and a bad sample, and a `shortcut:` comment states the limit.
- **R13.** The lab format accepts optional `**Cost:**` and `**Cleanup:**` lines. When an exam's config sets `requireCostCleanup`, the build fails on a lab missing either. Both lines show in the labs tracker. AI-103 sets `requireCostCleanup: false` and its labs are not edited.
- **R14.** `page-dates` supports two adapters chosen by `exam.json`: `learn-date` (current behaviour, unchanged) and `text-hash`. With `text-hash`, `--save` stores a hash of each page's extracted text and a later run flags a page whose hash changed. Each exam has its own baseline file, and a unit test covers both adapters.
- **R15.** Each exam's study-guide URL is a tracked page. When its last-updated value moves, `page-changes.json` includes the outline, and Home shows a notice that the exam outline changed and the coverage list needs a re-check. A test covers the flag appearing and clearing.
- **R16.** `bullet-coverage` parses the chapter-01 checklist per exam and lists any bullet with fewer than 3 sourced questions (minimum read from config, default 3). `exam-alignment` reads the exam's allowed types from config.

**Scaffold and process**

- **R17.** An `exams/ai200/` placeholder (exam.json, a one-line chapter set, one placeholder question) builds to `site/ai200/` and the full test suite passes with it present. It contains no real study content and is not deployed or linked.
- **R18.** `docs/new-exam.md` is a checklist for adding an exam, written from the AI-200 scaffold. The repo root `README.md` is a short pointer to `exams/` and `docs/new-exam.md`. AI-103's README moves into its exam folder.
- **R19.** Nothing is pushed or deployed. `verify-sources.mjs` keeps working per exam, so every future question still needs a verbatim evidence quote from an official page.

## Decisions

- Approach A: move into `engine/`, `exams/<id>/`, `site/` rather than parameterising in place. **(user)** AI-103 is then not a special case in any script.
- One shared engine with per-exam content folders, not a copy of the repo. **(user)**
- Progress, streak, daily goal, sync and readiness are fully separate per exam; `ai103.*` keys unchanged. **(user)**
- Engine split happens now, before the AI-103 sit; AI-200 content waits until after it. **(user)**
- One Worker and one D1; each exam under its own path; the sync code carries the exam. **(user)** The existing code format `PREFIX-XXXX-XXXX-XXXX-XXXX` already names the exam, so the prefix is the carrier and no table changes. **(default)**
- Each exam has its own service worker, scope, manifest, cache, name, icon and accent colour; AI-103's current URLs and cache are unchanged. **(user)**
- Exam time, question count, pass mark, domain weights, case studies and allowed types live in per-exam config. AI-200 starts at 120 minutes, pass 700, and a placeholder question count marked unconfirmed (the guide states none); no case studies. **(user)**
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
