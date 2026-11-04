# AI-103 Study Desk design handoff

## Contents
- `index.html` — self-contained responsive HTML mockup; open directly in a modern browser. Use the top navigation or the reference-screen strip to switch screens. Theme button toggles dark/light for visual review.
- `DESIGN-SYSTEM.md` — complete design and engineering specification, responsive layouts, components, flows, accessibility, and authoritative persistence/session decisions.
- `design-system-prompt.md` — the brief the system was designed against, including the D1–D5 decisions the implementation must not reopen.

## Run
No install, build, server, or network connection is required. Open `index.html` from disk. It is a reference mockup with sample data, not the production question bank or production persistence implementation.

## Navigation
The reference screen selector exposes Progress, Practice, Exam, Exam wayfinding, Results, Case study, Drill, Dialogs, Clipboard fallback, Print, and Foundations. The global navigation exposes the five product destinations: Progress, Practice, Exam, Case study, Drill.

## Important implementation constraints
Use the exact existing progress schema. Keep `ai103.progress.v1`, `ai103.exam.v1`, and `ai103.prefs.v1` separate. Progress export/import must never include exam snapshots or preferences. Switching modes preserves active sessions. See `DESIGN-SYSTEM.md` section 3 for the final behavioural contract.
