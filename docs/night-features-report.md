# Night features report (2026-11-05)

> Historical report. The suite has grown since; the current count is in the build/test output (400 tests on 2026-12-10).

Branch `goal/night-features`, merged into `main` by fast-forward (the repo has no remote). Every feature was built test-first-ish, committed on its own, then read by a separate review agent; blockers and should-fix items went into a "review fix" commit before the next feature began. The suite grew from 257 to 279 tests (all passing) over the diagram and export work; every earlier feature added its own.

Live app: https://ai103-study-pack.ljournllagas.workers.dev

## Features shipped

| # | Feature | What it does | Commits (feature, review fix) |
|---|---------|--------------|-------------------------------|
| 1 | Keyboard shortcuts overlay | `?` or the footer link lists every key, split by mode | 215fa65, 1c504c3 |
| 2 | Study streak | Per-day answer log, current and best streak, 12-week calendar on Progress | f5ee113, 3491fae |
| 3 | Study-coach prompt | Copies a progress snapshot plus a plan request for any AI chat | f5d966b, d43e0b8 |
| 4 | Anki export | Cheat-sheet rows as `.csv`, honouring section and search filters | 1e96f56, 2b66bb7 |
| 5 | Readiness trend | Per-day weighted readiness, 30-day chart under Domain readiness | 0aee0d9, 9e274d4 |
| 6 | Daily goal | Answers-a-day target with a progress bar in the streak panel | 455ef8f |
| 7 | Review forecast | Reviews due per day for a week and the Leitner box spread | ed85b9d, d6fd4a4 |
| 8 | Jump to (Ctrl+K) | Palette for screens, chapters and practise-by-words; later also "Practise starred questions / mistakes / trouble spots" when you type `star`, `mist` or `trouble` | 4e9b2cd, 0e27ca7, 556a15d |
| 9 | Starred questions | Star for later after an answer, Starred filter chip | 2b0c841, f7bf6db |
| 10 | Answered correctly (exam results) | Right answers listed with explanations, inspired by Tutorials Dojo style review | 6e97ea1 |
| 11 | Streak week totals | Answers this week (from Monday) beside last week | c23ee46 |
| 12 | Diagrams | Mermaid flowchart subset drawn at build time as inline SVG, in chapters and in a `diagram` field on questions shown after the answer. Five drawn: RAG query path (ch 03), CI/CD flow (ch 02), Content Understanding pipeline (ch 05), agentic retrieval call (ch 07), and question GEN-10 | ab9161a, 134578b, ae18f6d and the chapter 07 commit |
| 13 | Export starred (.md) | Starred questions as Markdown, sharing the mistakes export code | d0118f1 |

## Decisions worth knowing

- **Grilling was skipped on purpose.** The grill-me skill is user-only, so I took the recommended option for each question myself.
- **No Mermaid library.** A 1.1 MB offline single file should not grow by several MB, so diagrams are a small subset (`flowchart LR|TD`, `A`, `A[box]`, `A(round)`, `A{decision}`, `-->` with optional label, at most 24 nodes). Anything outside it fails the build. Arrows must go to the next step, edge labels are at most 9 characters, case-study questions take no diagram.
- **Progress fields** added this session (`activity`, `trend`, `goal`, `stars`) all pass through `sanitizeProgress`, `mergeProgress` and `resetAllProgress`, so they export, sync and merge with the rest of the progress.
- **Content added:** a RAG query-path diagram in chapter 03 and one on question `GEN-10`. No new exam facts were written.

## Not done

- Wrong-option notes for the non-genai domains (the standing roadmap item) need sourced writing and were not started.
- No browser check of every feature. The real-browser checks covered Home, Jump to, and the chapter diagrams (also at the narrowest window Chrome allows, 500 px, with no sideways scroll).
- Cloud-sync headroom: a worst-case progress record (450 questions each with a 500-character note, all cards, 400 days of activity and trend, every question starred) is about 579 KB against the Worker's 640 KB cap. Fine now, but raise the cap before the bank grows much past 450 questions.
- A whole-branch review found no blockers; its one should-fix (README said keys 1–4, the app accepts 1–9) is fixed.
