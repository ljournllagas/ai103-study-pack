# Multi-exam engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. In a new session, invoke /planning first — it re-enters the right checkout and resumes the executor from its ledger.

**Goal:** Serve several exams from one engine, with AI-103 unchanged to the user, and a draft AI-200 scaffold that builds but ships nowhere.

**Architecture:** Move code into `engine/`, AI-103's content into `exams/ai103/`, and built output into `site/`. A shared `engine/exam.mjs` resolves paths and validates a per-exam `exam.json`; every script takes `--exam <id>` (default `ai103`). Exam-specific strings in the page are substituted at build time, so AI-103 stays byte-identical until a task adds behaviour. Each task ends on a parity check against a baseline captured before anything moves.

**Tech Stack:** Node 24 ESM (`.mjs`), `node:test`, Cloudflare Worker + D1, Tailwind build in `tailwind/`. No new dependencies.

**Spec:** docs/superpowers/specs/2026-11-06-multi-exam-engine-design.md
**Branch:** feature/multi-exam-engine (from main) — final review MERGE_BASE: git merge-base main HEAD (if origin/main exists and main is behind it, use origin/main)

**When you write "Rulings I made" (before deleting this plan's workspace):** amend the spec for every ledger Ruling that changes what an R or a Decision says — append or strike, confirmed with the user — and commit as `spec(multi-exam-engine): rulings reconciled — <changes, or "none change the spec">`, `--allow-empty` if nothing changed, with the full "Rulings I made" list in the commit body. If the Branch line's base isn't the default branch, first follow `~/.claude/skills/planning/retarget-base.md`, including its squash-merge check. A Ruling the user rejects is a defect, not a spec change: before the menu, fix the code back to the spec test-first, run `requesting-code-review` with `BASE_SHA` = the HEAD before that fix, and list it in this commit's body as reverted.

## Global Constraints

- Every commit message ends with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Nothing is pushed or deployed (R19).
- AI-103 values never change: storage keys `ai103.progress.v1`, `ai103.exam.v1`, `ai103.prefs.v1`, `ai103.sync.v1`; sync-code pattern `^AI103(-[A-Z0-9]{4}){4}$`; cache name `ai103-v2`; manifest `id` `/quiz`, scope `/`; URLs `/quiz`, `/sw.js`, `/manifest.webmanifest`, `/icon*`, `/api/*`; 120 exam minutes; pass mark 70 (percent); 51 questions minimum; draw `{ plan: 14, genai: 17, vision: 7, text: 7, info: 6 }`; 12 chapters (the `13-` audit file excluded).
- Any field a task adds to the payload (`questions.json`, `DATA`) is omitted when absent or empty, so AI-103's payload is unchanged (R2).
- Parity: *byte* stage through Task 5 (all four hashes equal the baseline); *behavioural* stage from Task 6 on (R2). Normalisation: LF line endings, and the `generated` date replaced by a fixed string.
- The test count never decreases (R3). Tests take the exam from the `EXAM` environment variable, default `ai103`.
- No dependency is added. Old audit logs (`.audit/`, `design-system/AUDIT-LOG.md`) are not edited.
- Command forms (after Task 3): build `node engine/build-quiz.mjs --exam ai103`; tests `node --test engine/app.test.mjs engine/page-dates.test.mjs engine/engine.test.mjs engine/parity.test.mjs`; parity `node engine/parity.mjs compare` (Task 2 repoints its defaults to `site/quiz.html`, `site/sw.js`, `site/manifest.webmanifest`, `exams/ai103/generated/questions.json` and the committed baseline path).
- Tests that need a different exam use `makeFixtureRoot` from `engine/testkit.mjs` (Task 3): it writes a temp root holding `exams/<id>/` copied from ai103 with `exam.json` overrides, and scripts run against it through the `EXAM_ROOT` environment variable that `engine/exam.mjs` honours: `exams/`, `site/` and `.draft/` resolve from `ROOT` (= `EXAM_ROOT` when set), while engine-owned files (`quiz.template.html`, `tailwind/`, `sw.template.js`, …) resolve from `ENGINE_ROOT`, derived from `import.meta.url`. No new test copies the whole repo.
- `exam.json` fields (each task adds its block to `exams/ai103/exam.json` with today's values, and to the validator): `id, name, shortName, prefix, urlBase, accent, draft, examMinutes, questionCount, passMarkPercent, domains[{id,label,weight,file,chapters,draw}], types, standIns, limits{minQuestions,chapterCount,minPerBullet}, parts{caseStudies,conflicts,labs,finalWeek}, files{decisionTables,readme,conflicts,labs,examDay}, cards{sections,minConflicts,minRightClaims,minLabs}, requireCostCleanup, source{host,searchUrl,label,adapter}, outline{url,lastUpdated}, texts{...}`.

## Review Focus

- An AI-103 sync code and a saved progress file made before this work still work after it (Tasks 1, 6, 9).
- Opening `/ai200/quiz` offline never shows the AI-103 page, and activating one exam's service worker never deletes the other's cache (Task 7).
- `--exam nope`, two exams sharing a prefix or URL base, and a missing required `exam.json` field each fail with a message and exit 1, not a stack trace (Task 3).
- A `page-changes.json` hash entry does not crash the build or change AI-103's payload (Task 12).
- A draft exam never lands in `site/`, so deploying `site/` cannot ship it (Task 14).

---

### Task 1: Parity baseline and progress fixture

**Covers:** R2, R3

**Files:**
- Create: `practice/parity.mjs`, `practice/parity.test.mjs`, `practice/fixtures/ai103-progress.json`, `practice/fixtures/ai103-manifest.json` (copy of `practice/manifest.webmanifest`), `docs/superpowers/plans/2026-11-06-multi-exam-engine-baseline.json`
- Modify: `practice/app.test.mjs` (one test)

**Interfaces:**
- Produces: `node practice/parity.mjs capture|compare [--stage byte|behavioural] [--out <dir> --questions <file> --baseline <file>]`. `normalise(text: string): string` (LF; every `"generated"\s*:\s*"YYYY-MM-DD"` → a fixed string, matching both `questions.json`'s spaced form and the unspaced copy inlined in `quiz.html`). Baseline JSON `{ questions, quiz, manifest, sw, testCount }` (SHA-256 hex; `testCount` a number). `compare` exits 1 and names the differing file; `--stage behavioural` ignores `quiz` and `sw`.

- [ ] **Step 1: Rebuild and record.** Run `node practice/build-quiz.mjs` then `node --test practice/app.test.mjs practice/page-dates.test.mjs`; write the pass count into the baseline as `testCount`. If `git status` shows only line-ending noise on `quiz.html`, `git checkout -- practice/quiz.html`.
- [ ] **Step 2: Write the failing test** `parity normalises the generated date and CRLF` in a new `practice/parity.test.mjs`: two strings differing only by CRLF and by `"generated":"2026-01-01"` vs `"generated": "2026-11-06"` (both spacings) normalise equal; a string differing in one other character does not.
- [ ] **Step 3: Implement `parity.mjs`** per the Interfaces block. Defaults point at `practice/` outputs; later tasks pass paths.
- [ ] **Step 4: Fixture.** In `app.test.mjs`, add test `imports a saved AI-103 progress file unchanged`: in the vm harness answer a few questions, read the stored `ai103.progress.v1` string (what `exportProgress` downloads: `JSON.stringify(saved, null, 1)`) and write it to `practice/fixtures/ai103-progress.json` with a one-off snippet and commit it (the test only reads the committed file); then in a fresh harness call `importProgress({ text: () => Promise.resolve(fixtureText) }, 'replace')`, await a tick, and assert the stored progress equals the fixture's parsed JSON and the status starts with `Imported`.
- [ ] **Step 5: Capture** `node practice/parity.mjs capture --baseline docs/superpowers/plans/2026-11-06-multi-exam-engine-baseline.json`; then run `compare`. Expected: OK. Run tests: PASS.
- [ ] **Step 6: Commit** `plan(multi-exam-engine): task 1 — parity baseline and progress fixture`.

---

### Task 2: Move to engine/, exams/ai103/, site/ with a path resolver

**Covers:** R1, R5, R8 (output locations only), R23

**Files:**
- Create: `engine/exam.mjs`, `exams/ai103/exam.json` (id and name only for now), `.gitignore` entry `.draft/`
- Move (`git mv`, no content edits beyond paths): `practice/*.mjs`, `practice/quiz.template.html`, `practice/fixtures/` → `engine/`; `cloudflare/worker.mjs`, `cloudflare/schema.sql` → `engine/`; `NN-*.md` (incl. `13-question-audit.md`), `README.md`, `practice/q-*.json`, `case-studies.json`, `source-evidence.json`, `page-dates.json`, `page-changes.json`, `video-ai103-50-extract.*`, `icon*`, `manifest.webmanifest`, `sw.js` → `exams/ai103/`; built `quiz.html` → `site/quiz.html`; `questions.json`, `question-bank.md`, `case-studies.md` → `exams/ai103/generated/`
- Modify: every moved script and `engine/app.test.mjs` (resolve every `dir`-relative read, about 20 of them, including the `sw.js` and `manifest.webmanifest` reads near lines 3555-3704 which now read `site/`, through `exam.mjs`); `wrangler.json` (`main` → `engine/worker.mjs`, assets directory → `./site`); `tailwind/input.css` (`@source` → `../engine/quiz.template.html`); `design-system/tools/*.mjs` and `verify.json` where they name `practice/` paths

**Interfaces:**
- Produces (`engine/exam.mjs`): `ROOT: string`, `examDir(id: string): string`, `generatedDir(id): string`, `siteDir(id): string`. For this task only, the id is fixed to `"ai103"` and `siteDir` is `site/`; Task 3 generalises.

- [ ] **Step 1: Move** with `git mv` in the order above; commit the pure renames alone as `plan(multi-exam-engine): task 2a — rename only` (content unchanged, so history follows).
- [ ] **Step 2: Resolver and path fixes.** Implement `exam.mjs`; replace each script's `dir`/`..` path arithmetic with it. `build-quiz.mjs` writes `site/quiz.html` and copies `sw.js`, `manifest.webmanifest`, and the icons from `exams/ai103/` into `site/` unchanged; generated files go to `exams/ai103/generated/`.
- [ ] **Step 3: Build and compare.** `node engine/build-quiz.mjs`; `node engine/parity.mjs compare --out site --questions exams/ai103/generated/questions.json`. Expected: OK at byte stage. Fix any path left over; grep the repo for `practice/` in tracked non-log files and update.
- [ ] **Step 4: Tests.** Edit the three places in `engine/app.test.mjs` that name old paths: the `import worker from "../cloudflare/worker.mjs"` (line 15 → `./worker.mjs`), the build-from-a-repo-copy test (~line 1924), and the wrangler test (~line 2220) asserting `cfg.main === "cloudflare/worker.mjs"` and assets `practice/` (→ `engine/worker.mjs`, `./site`). The existing build-from-a-repo-copy test keeps copying the repo (exempt from the fixture rule). Also repoint `parity.mjs` defaults (Global Constraints). `node --test engine/app.test.mjs engine/page-dates.test.mjs engine/parity.test.mjs` passes with count ≥ `testCount`. Parse `wrangler.json` with `node -e "JSON.parse(require('fs').readFileSync('wrangler.json','utf8'))"`.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 2b — resolver and path fixes`.

---

### Task 3: exam.json core, `--exam`, validation

**Covers:** R3, R4, R5

**Files:**
- Modify: `engine/exam.mjs`, `exams/ai103/exam.json`, every script that reads data (arg parsing)
- Create: `engine/engine.test.mjs`, `engine/testkit.mjs`

**Interfaces:**
- Produces: `parseExamArg(argv: string[]): string` (`--exam <id>`, default `"ai103"`); `listExamIds(): string[]` (folders under `exams/` holding `exam.json`); `validateExamConfig(cfg: object, all: object[]): string[]` (errors; checks required core fields `id,name,shortName,prefix,urlBase,examMinutes,questionCount,passMarkPercent,domains`, prefix `^[A-Z0-9]{4,8}$`, `urlBase` starts and ends with `/`, id/prefix/urlBase unique); `loadExam(id: string): Exam` (first runs `validateExamConfig` over every `exams/*/exam.json` and throws one `Error` joining all problems; then returns the config plus `dir, generatedDir, siteDir`, where `siteDir` is `site/` + `urlBase` minus the leading slash, or `.draft/<id>/` when `draft`; an unknown id throws listing the valid ids); `publishedExams(): Exam[]`; `runScript(main: (exam: Exam) => Promise<void>): Promise<void>` (parses `--exam`, calls `loadExam`, catches the throw, prints only the message, `process.exit(1)`). Every script's top level is wrapped in `runScript`, so a bad config never prints a stack trace. `ROOT` is `process.env.EXAM_ROOT` when set, else the repo root; `ENGINE_ROOT` is always the real repo root.
- `engine/testkit.mjs` produces `makeFixtureRoot(id: string, overrides?: object): string` (temp dir holding `exams/<id>/`, copied from `exams/ai103/`, with `exam.json` merged with `overrides` and `id` rewritten) and `runEngine(script: string, args: string[], root: string): { status: number, stdout: string, stderr: string }` (spawns `node <ENGINE_ROOT>/engine/<script>` by absolute path, cwd `root`, with `EXAM_ROOT=root`).
- `exams/ai103/exam.json` now carries the core fields with today's values (name `AI-103 Study Desk`, shortName `AI-103`, prefix `AI103`, urlBase `/`, 120, 51, 70, the five domains with `file`).

- [ ] **Step 1: Failing tests** in `engine.test.mjs`: unknown id throws a message containing `ai103`; two configs with the same prefix → error naming both; same urlBase → error; a config missing `examMinutes` → error naming the field; `parseExamArg(["--exam","x"])` is `"x"`, `parseExamArg([])` is `"ai103"`. Exit behaviour, through `runEngine("build-quiz.mjs", …)`: `--exam nope` → status 1, stderr lists `ai103`, no `at ` stack line; a fixture root with two exams sharing a prefix → status 1 naming both ids; one missing `examMinutes` → status 1 naming the field.
- [ ] **Step 2: Run** `node --test engine/engine.test.mjs`. Expected: FAIL (not implemented).
- [ ] **Step 3: Implement** the Interfaces. `app.test.mjs` and `page-dates.test.mjs` read `process.env.EXAM || "ai103"` and load that exam's built page and `generated/questions.json`.
- [ ] **Step 4: Verify** each script with `--exam nope` exits 1 with the valid ids printed; with no flag behaves as before. Rebuild; parity compare (byte stage) OK; all tests pass.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 3 — exam.json core and --exam`.

---

### Task 4: Build-side config (limits, parts, types, source host)

**Covers:** R10 (build side), R20, R22 (build side), R24 (build side)

**Files:**
- Modify: `engine/build-quiz.mjs`, `engine/cards.mjs`, `engine/audit-criteria.mjs` (line 57 source host), `engine/exam.mjs` (validator), `exams/ai103/exam.json`, `engine/engine.test.mjs`

**Interfaces:**
- Consumes: `loadExam`. Adds to `exam.json` for ai103: `domains[].draw` and `domains[].chapters` (from `DRAW` and the page's `DOMAIN_PAGES`), `limits {minQuestions: 51, chapterCount: 12, minPerBullet: 3}`, `parts` (all true), `files {decisionTables:"08-decision-tables.md", readme:"README.md", conflicts:"10-source-conflicts.md", labs:"11-labs.md", examDay:"12-exam-day.md"}`, `cards {sections: [the 11 objects of cards.mjs SECTIONS verbatim — s1…s10 with `id, n, label`, `flip` on s10, and `naming` with `heading, label, readme`], minConflicts:12, minRightClaims:12, minLabs:12}`, `types ["single","multi","order","rows","code"]`, `standIns {}`, `source {host:"learn.microsoft.com", searchUrl:"https://learn.microsoft.com/en-us/search/?terms=", label:"Microsoft", adapter:"learn-date"}`.
- Produces: `parseCards(decisionTables, readme, cfg)`, `parseTraps(md, cfg)`, `parseLabs(md, cfg)`, `parseFinalWeek(md)` take the section list and minimums from the exam; a `parts.X` false skips reading that file; an empty `cards.sections` skips decision tables and README.

- [ ] **Step 1: Failing tests** in `engine.test.mjs` (each through `makeFixtureRoot` + `runEngine`): a fixture whose `q-*.json` hold 3 questions (chapters and draw trimmed to match) with `limits.minQuestions: 3` builds without the 51 error, and with `limits.minQuestions: 999` fails with an error containing `999`; a question whose `type` is not in `types` fails with its id; `parts.caseStudies: false` with `case-studies.json` deleted from the fixture builds with status 0; `source.host` other than the question's source host fails with the question id; an empty `cards.sections` does not read the decision-tables file.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Replace the build's `DOMAINS`, `DRAW`, `EXAM_SIZE`, the 12-chapter check, the fixed file reads, the `learn.microsoft.com/` checks (`build-quiz.mjs` lines 104 and 227, `audit-criteria.mjs` line 57), and `cards.mjs`' fixed section list and minimums with `loadExam(...)` values. Print `standIns` in the build summary when non-empty.
- [ ] **Step 4: Verify.** Rebuild AI-103; parity byte stage OK (its values equal today's); all tests pass.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 4 — build-side exam config`.

---

### Task 5: Build-time substitution into the template

**Covers:** R6, R11 (null accent), R22 (page side), R3

**Files:**
- Modify: `engine/quiz.template.html`, `engine/build-quiz.mjs`, `engine/exam.mjs`, `exams/ai103/exam.json`, `engine/engine.test.mjs`
- Create: `engine/substitute.mjs`

**Interfaces:**
- Produces: `substitute(template: string, exam: Exam): string` in `engine/build-quiz.mjs`'s helper module `engine/substitute.mjs`. The template holds `{{token}}` placeholders. Tokens (all read from the exam): `examId, name, shortName, keyProgress, keyExam, keyPrefs, keySync, syncRe, syncPlaceholder, syncPrefix, examMinutes, questionCount, passMark, draw, domainPages, urlBase, manifestHref, iconHrefs, swHref, pagePath, sourceLabel, learnSearch, outlineDate, fullTitle, accentCss`. It throws on any `{{...}}` left unreplaced.
- Adds `texts {outlineDate, fullTitle, coachTitle}` to ai103 (April 2026 outline date; "Developing AI Apps and Agents on Azure"; "Azure AI Apps and Agents Developer Associate" — the coach prompt, template line ~3163), with matching tokens `outlineDate`, `fullTitle`, `coachTitle`; the existing footer/prompt wording stays.
- `accentCss` is the empty string when `accent` is null.

- [ ] **Step 1: Failing tests**: `substitute` replaces every token and throws on an unknown token; for ai103 the keys equal the four literals in Global Constraints and `syncRe` equals `^AI103(-[A-Z0-9]{4}){4}$`; a non-null accent produces a `:root` override and null produces none; the substituted template for ai103 contains no `{{`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Replace** each hard-coded exam value in the template (name in `<title>`, meta, footer, brand, install and coach and re-learn prompts, download filenames, `KEY_*`, `SYNC_RE`, code generator prefix and invalid-code message, `EXAM_MINUTES`, `PASS_MARK`, `DRAW`, `DOMAIN_PAGES`, `LEARN_SEARCH`, "Microsoft" source labels, the pre-paint prefs key, manifest/icon/sw/page URLs) with its token; run `substitute` in the build before writing `quiz.html`. Find every one with `grep -n "AI-103\|AI103\|ai103\|learn.microsoft.com\|Microsoft" engine/quiz.template.html`.
- [ ] **Step 4: Verify byte parity.** Rebuild; `node engine/parity.mjs compare --out site --questions exams/ai103/generated/questions.json` at byte stage. Expected: OK, all four hashes. Any difference is a missed or reworded string; fix the config value, not the baseline. All tests pass.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 5 — build-time substitution`.

---

### Task 6: Worker prefix list and redirects

**Covers:** R7, R8, R3

**Files:**
- Modify: `engine/worker.mjs`, `engine/engine.test.mjs`, `engine/app.test.mjs` (worker imports)

**Interfaces:**
- Produces in `engine/worker.mjs`: `EXAM_PREFIXES: string[]` (exported), `REDIRECT_BASES: string[]` (exported; `urlBase` of every published non-root exam). `CODE_RE` is built from `EXAM_PREFIXES` as `^(AI103|…)(-[A-Z0-9]{4}){4}$`. `fetch` redirects `<base>` to `<base>quiz`, as `/` does to `/quiz`. Payload shape, D1 schema and the 60-code cap are unchanged.

- [ ] **Step 1: Failing tests**: `EXAM_PREFIXES` equals the sorted prefixes of every `exam.json`; `REDIRECT_BASES` equals the published non-root `urlBase`s (empty today); an `AI103-` code is accepted and a `ZZZZ-` code gets 400; an existing-shape payload with no exam field is accepted.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the Interfaces. Keep the list a literal in the Worker (it deploys without `exams/`), checked by the test.
- [ ] **Step 4: Verify.** Existing sync tests pass; rebuild; `parity compare --stage behavioural` OK.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 6 — Worker prefixes and redirects`.

---

### Task 7: Per-exam PWA files

**Covers:** R9, R11, R8

**Files:**
- Create: `engine/sw.template.js`, `engine/manifest.template.json`
- Modify: `engine/build-quiz.mjs`, `engine/engine.test.mjs`; delete the static `exams/ai103/sw.js` and `exams/ai103/manifest.webmanifest` once generated

**Interfaces:**
- Produces: `renderSw(exam: Exam, others: Exam[]): string` and `renderManifest(exam: Exam): object` in `engine/pwa.mjs`. The cache name is `<id>-v2` for ai103 (`<id>-v1` for new exams); `activate` deletes only caches starting with `<id>-` other than its own; `others` are the *published* exams, and each adds an ignore rule for its `urlBase`; manifest `id`, `start_url`, `scope` and shortcuts derive from `urlBase` (ai103: `/quiz`, `/quiz#progress`, `/`).

- [ ] **Step 1: Failing tests**: with only ai103 published, `renderSw` contains `CACHE = "ai103-v2"` and no ignore rule; given a second published exam with `urlBase` `/ai200/`, ai103's output ignores `/ai200/`, and that exam's output has scope `/ai200/` and cache `ai200-v1`; neither `activate` can delete the other's cache (evaluate both service workers' activate handler against a fake `caches` containing both names); `renderManifest(ai103)` deep-equals the manifest JSON captured in Task 1 (`engine/fixtures/ai103-manifest.json`).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** from the current `sw.js` and manifest; icons stay per-exam files copied to `site/<base>`.
- [ ] **Step 4: Verify.** Rebuild; `parity compare --stage behavioural` OK (`questions.json` and manifest equal; `sw.js` may differ only by the scoped cleanup line). Tests pass.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 7 — per-exam PWA files`.

---

### Task 8: Hide switched-off parts in the page

**Covers:** R10, R24 (page side)

**Files:**
- Modify: `engine/quiz.template.html`, `engine/build-quiz.mjs`, `engine/app.test.mjs` (`load()` gains an option to use an alternative built page, built through `makeFixtureRoot` + `runEngine`; Task 9 reuses it)

**Interfaces:**
- Consumes: `parts` from the exam. Produces: the payload carries `parts` only when any part is false (omitted for ai103); the page treats an absent `parts` as all on.

- [ ] **Step 1: Failing tests** in `app.test.mjs` (using a built fixture page whose `DATA` has `parts: {caseStudies:false, conflicts:false, labs:false, finalWeek:false}`): the case-study, labs, source-trap and final-week views are not rendered or reachable, and no console error is raised. For the default page, all remain.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** presence checks at each view's entry point and navigation list.
- [ ] **Step 4: Verify.** Rebuild AI-103; behavioural parity OK; payload unchanged (`questions.json` hash equals baseline); tests pass.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 8 — hide switched-off parts`.

---

### Task 9: Exam id in progress export and import

**Covers:** R21

**Files:**
- Modify: `engine/quiz.template.html`, `engine/app.test.mjs`

**Interfaces:**
- Produces: in `exportProgress` the file text is `JSON.stringify({ ...saved, exam: '{{examId}}' }, null, 1)` — the exported file gets an `exam` string field (the exam id) written only into the export, never into the stored progress object. Import rejects a file whose `exam` is present and differs from the page's exam with a message that names both; a file with no `exam` is accepted only by ai103; the existing "not an AI-103 progress file" message uses the exam's short name.

- [ ] **Step 1: Failing tests**: an export contains `exam: "ai103"`; the stored progress object has no `exam` key after an import; importing a file with `exam: "ai200"` into the ai103 page leaves progress unchanged and shows the message; importing the Task 1 fixture (no `exam`) into ai103 succeeds; importing the same into a page built for another exam is rejected.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** in the page's export and import routines.
- [ ] **Step 4: Verify.** Behavioural parity OK; the synced payload shape test still passes; all tests pass.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 9 — export and import exam guard`.

---

### Task 10: More code languages

**Covers:** R12

**Files:**
- Modify: `engine/validate-code.mjs`, `engine/engine.test.mjs`

**Interfaces:**
- Produces: `CODE_LANGS = ["python","json","xml","yaml","kql","sql","dockerfile"]`. `validateCode(q)` checks: `json` via `JSON.parse`; `yaml` and `dockerfile` reject tab indentation; `yaml`, `kql`, `sql`, `dockerfile` reject empty input and unbalanced quotes or brackets. A `// shortcut: syntax sanity only, not a parser; upgrade if a bad snippet slips through` comment sits above the checks.

- [ ] **Step 1: Failing tests**: for each new language one good and one bad sample (a tab-indented yaml, an unbalanced bracket in kql, an unterminated quote in sql, an empty dockerfile) — good returns `[]`, bad returns an error naming the question id and language.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** in `validate-code.mjs`; the build already calls `validateCode`.
- [ ] **Step 4: Verify.** AI-103 build and parity OK; tests pass.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 10 — code languages`.

---

### Task 11: Lab cost and cleanup

**Covers:** R13

**Files:**
- Modify: `engine/cards.mjs` (`parseLabs`), `engine/build-quiz.mjs`, `engine/quiz.template.html` (labs tracker), `engine/exam.mjs`, `exams/ai103/exam.json`, `engine/engine.test.mjs`

**Interfaces:**
- Produces: `parseLabs(md, cfg)` reads optional `**Cost:**` and `**Cleanup:**` lines into `lab.cost` and `lab.cleanup`, set only when present. With `cfg.requireCostCleanup` true a lab missing either is an error naming the lab. ai103 sets `requireCostCleanup: false`; its labs are not edited. The tracker shows both lines when present.

- [ ] **Step 1: Failing tests**: a lab with both lines parses them; with `requireCostCleanup` true a lab missing `Cleanup` errors by name; with it false nothing errors; ai103's payload labs have no `cost` or `cleanup` keys.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** parser, build check and tracker rendering.
- [ ] **Step 4: Verify.** `questions.json` hash equals the baseline; behavioural parity OK; tests pass.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 11 — lab cost and cleanup`.

---

### Task 12: Text-hash adapter and outline tracking

**Covers:** R14, R15

**Files:**
- Modify: `engine/page-dates.mjs`, `engine/page-dates.test.mjs`, `engine/build-quiz.mjs`, `engine/quiz.template.html`, `engine/exam.mjs`, `exams/ai103/exam.json`, `engine/app.test.mjs`

**Interfaces:**
- Consumes: `source.adapter` (`"learn-date"` | `"text-hash"`), `outline {url, lastUpdated}` (ai103: the AI-103 study guide URL and its current last-updated date, read live once and written in). Each exam has its own baseline `exams/<id>/page-dates.json` (values: a date, `"HTTP 404"`, or `"sha256:<hex>"`) and `exams/<id>/page-changes.json`; `outline.lastUpdated` seeds the outline URL's baseline when `page-dates.json` lacks it, and `--save` writes only `page-dates.json`.
- Produces: `textHash(html: string): string` (`"sha256:" +` hex of the `<main>` text, tags removed, whitespace collapsed; whole body if no `<main>`). `pageChanges(base, now, prev = {}, adapter = "learn-date")` is unchanged for dates; with `"text-hash"` a differing hash yields `{ kind: "hash" }` (no dates). The set of pages checked is the cited source URLs plus `outline.url`.
- Build (`build-quiz.mjs` lines ~327-338): an entry is valid when it is `{was: string, now: string}` or `{kind: "hash"}`. A matching question gets `q.sourceChanged = { was, now }` as today, or `{ kind: "hash" }`; the payload gets top-level `outlineChanged` (the outline URL's entry, same two shapes) only when `page-changes.json` has an entry for `outline.url`, so AI-103's payload is unchanged.
- Page: `sourceLink` renders "page text changed" for `{kind:"hash"}` where a date change renders "updated <date>"; Home shows the notice "Exam outline changed — re-check the coverage list" while `DATA.outlineChanged` is set.

- [ ] **Step 1: Failing tests.** `page-dates.test.mjs`: `textHash` ignores markup and whitespace changes and differs when text changes; `pageChanges` with hash baselines flags exactly the changed page as `{kind:"hash"}`; date baselines behave as before; the outline URL appears in the checked set. `engine.test.mjs` (via `makeFixtureRoot`): a fixture exam whose `page-changes.json` holds one `{kind:"hash"}` entry for a cited source builds with status 0, that question's payload `sourceChanged` deep-equals `{kind:"hash"}` and no other question has the key; an entry for `outline.url` puts `outlineChanged` in the payload; ai103's payload has neither key. `app.test.mjs`: a question with `sourceChanged:{kind:"hash"}` renders "page text changed"; a payload with `outlineChanged` renders the Home notice and the notice is absent when the key is absent.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** adapter, baseline handling per exam file, build check, and page display.
- [ ] **Step 4: Verify.** AI-103's `page-changes.json` still builds; its payload hash equals the baseline; tests pass.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 12 — text-hash adapter and outline tracking`.

---

### Task 13: Per-exam coverage

**Covers:** R16

**Files:**
- Modify: `engine/bullet-coverage.mjs`, `engine/exam-alignment.mjs`, `engine/coverage.mjs`, `engine/engine.test.mjs`

**Interfaces:**
- Produces: `bullet-coverage` parses the exam's chapter-01 checklist, lists bullets touched by fewer questions than `limits.minPerBullet` (default 3; an `N` argument overrides), uses a shared stop-word list, and always exits 0 (advisory). `exam-alignment` reads allowed types from `types`.

- [ ] **Step 1: Failing test**: `bullet-coverage` (via `makeFixtureRoot` + `runEngine`) on a tiny fixture exam lists a bullet with 2 touching questions and not one with 3; exit code 0.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement** the changes.
- [ ] **Step 4: Verify.** `node engine/bullet-coverage.mjs --exam ai103` runs; tests pass.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 13 — per-exam coverage`.

---

### Task 14: Draft AI-200 scaffold

**Covers:** R17, R3

**Files:**
- Create: `exams/ai200/exam.json`, `exams/ai200/01-exam-blueprint.md` and the minimum further chapters its `limits.chapterCount` requires, `exams/ai200/q-plan.json` (a few placeholder questions with evidence entries), `exams/ai200/source-evidence.json`, placeholder icons copied from ai103
- Modify: `engine/build-quiz.mjs`, `engine/engine.test.mjs`, `.gitignore` (add `exams/ai200/generated/`: a draft exam's generated study files are scratch, not committed)

**Interfaces:**
- `exams/ai200/exam.json`: `draft: true`, prefix `AI200`, `urlBase` `/ai200/`, 120 minutes, pass mark 70, `questionCount` a placeholder marked `unconfirmed`, `parts` all false, empty `cards.sections`, small `limits`, `texts` placeholders, `accent` a distinct hex. Builds to `.draft/ai200/` and never to `site/`.

- [ ] **Step 1: Failing tests** in `engine.test.mjs`: building `ai200` writes `.draft/ai200/quiz.html`, `sw.js`, `manifest.webmanifest` with scope `/ai200/` and cache `ai200-v1`, and writes nothing under `site/ai200`; `site/` contains no file from the draft build; AI-103's `sw.js` has no ignore rule for `/ai200/` (draft exams are not published); `EXAM_PREFIXES` includes `AI200`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the scaffold; no real study content.
- [ ] **Step 4: Verify.** `node engine/build-quiz.mjs --exam ai200` succeeds; `--exam ai103` still passes byte-stage checks except Task 7's allowed `sw.js` difference; the full suite passes with `ai200` present; `EXAM=ai200` UI tests are not run.
- [ ] **Step 5: Commit** `plan(multi-exam-engine): task 14 — draft AI-200 scaffold`.

---

### Task 15: Docs and final verification

**Covers:** R18, R19

**Files:**
- Create: `docs/new-exam.md`
- Modify: `README.md` (short pointer), `exams/ai103/README.md` (already moved; fix relative links)

- [ ] **Step 1: Write `docs/new-exam.md`** as a checklist built from the AI-200 scaffold: folder, `exam.json` fields, prefix list in the Worker, icons, outline URL and baseline, sources (official public pages only, an evidence quote per question, no real exam or dump content), build/test/audit commands.
- [ ] **Step 2: Root `README.md`** becomes a pointer to `exams/` and `docs/new-exam.md`.
- [ ] **Step 3: Final checks.** Full build for both exams; `node engine/parity.mjs compare --stage behavioural` OK; full test suite with count ≥ the baseline's `testCount`; `node engine/verify-sources.mjs` exit code 0 for ai103 (skip if Learn rate-limits; rerun later); `git status` clean; confirm nothing under `site/ai200` and `.draft/` is untracked-ignored.
- [ ] **Step 4: Commit** `plan(multi-exam-engine): task 15 — docs and final verification`.
