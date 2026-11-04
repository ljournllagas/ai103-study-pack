# Design brief — AI-103 study app design system

## 0. Read this first

You do not have access to our codebase, our current screens, our analytics, or our users. **This brief is the only context you get.** Do not ask for files, screenshots, or a link to the app. If a detail is missing, write down the assumption you made and continue. Do not invent features outside the scope in §13.

Your job: design a **complete design system** for the application described below, then apply it to **every screen and state**, with the user experience treated as a first-class requirement — not decoration on top of a layout.

**Before you start, confirm these settings** (defaults in brackets; I will edit them before sending):

- **DELIVERABLE:** `[design system + screen layouts]` — other options: `design system only`, `layout redesign only`
- **VISUAL DIRECTION:** `[calm study desk — dark-first, one accent, generous whitespace, no gamification]`
- **LIGHT THEME:** `[yes — user-selectable, remembered]`
- **PROTOTYPE:** `[no]` — set to `yes` if you can output a single self-contained HTML file
- **STOP AFTER FOUNDATIONS:** `[no]` — if yes, deliver §11 items 1–3 and wait

## 1. The product

An offline exam-preparation app for **Microsoft Exam AI-103: Developing AI Apps and Agents on Azure**. It is a single self-contained HTML file opened directly from disk. No account, no server, no network request, no install, no build step.

It contains **148 original practice items**: 133 standalone questions plus 3 case studies of 5 linked questions each. Progress is stored in the browser and can be exported/imported as a file.

The app has four study modes:

| Mode | Purpose | Session shape |
|---|---|---|
| **Practice** | Learn with instant feedback | Filterable set; one question at a time; explanation after each answer |
| **Exam** | Simulate the real test | 51 questions, 120-minute countdown, flag and jump, scored at the end |
| **Case study** | Rehearse scenario-based items | Scenario + 5 requirements + 5 questions on one page, scored once |
| **Drill** | Retain through spaced repetition | Only previously answered questions that are due today |

Its secondary surface is a **progress dashboard** (currently inside Drill): weakest skills, exam readiness, per-domain coverage.

## 2. Who uses it, and the contexts the design must survive

| Context | What the user needs from the UI |
|---|---|
| Cramming in 2 days | Fastest path to weak areas; no onboarding; obvious "start practising my mistakes" |
| Studying over 3–4 weeks | Visible progress, realistic exam simulation, review of past mistakes |
| Desktop, evening, long session | Comfortable dark theme, readable long stems, low eye strain, keyboard speed |
| Phone, commute, one hand | No horizontal scroll, reachable primary action, readable at 360 px, resumable |
| Interrupted mid-session | Clear state, no silent loss, obvious resume path |
| Exam simulation | Calm focus, visible time pressure only when it matters, no accidental exit |
| Printing | Clean light printout of questions, feedback, results, and a mistakes notebook |
| Accessibility needs | Keyboard-only, screen reader, 200% zoom, reduced motion, colour-vision deficiency |
| Low trust in apps | Honest scoring, no dark patterns, no fake streaks or urgency, progress never leaves the device |

The user is a developer preparing for a certification exam. They are not a gamer. They may be anxious about the real 120-minute exam. The interface should feel like a well-organised study desk, not a product trying to retain them.

## 3. Jobs to be done

1. **Diagnose**: "Which of the five domains and 73 skills am I weak in?"
2. **Practise**: "Give me questions on this domain/skill, and explain my mistakes."
3. **Simulate**: "Run a realistic 51-question, 120-minute exam and tell me where I stand."
4. **Rehearse**: "Walk me through a case study with five linked questions."
5. **Retain**: "Bring back what I got wrong at the right intervals."
6. **Preserve**: "Let me keep and move my progress between browsers/machines."

Every screen should make one of these jobs obvious.

## 4. Content model — design against these real numbers

| Content | Volume / size |
|---|---|
| Standalone questions | 133 |
| Case studies | 3 scenarios × 5 questions |
| Domains | 5, with exam weights: Plan and manage 25–30%, Generative AI and agents 30–35%, Computer vision 10–15%, Text analysis and speech 10–15%, Information extraction 10–15% |
| Questions per domain | 34 / 41 / 18 / 18 / 22 |
| Skills | 73 distinct skill labels |
| Question types | 132 single-select, **1 multi-select ("Choose three")** — but the system must support both |
| Options per question | 4 (one question has 5) |
| Longest option | 179 characters |
| Question stem length | median 137, 90th percentile 184, **max 294 characters** |
| Explanation length | median 238, 90th percentile 300, **max 385 characters** |
| Personal note | up to 500 characters |
| Case background | 327–414 characters |
| Case requirements | 5 per case, up to 125 characters each |
| Exam draw | 14 / 17 / 7 / 7 / 6 by domain = 51 |
| Drill set | up to 25 due questions; intervals 1 / 3 / 7 / 21 days |

### Real content sample — the longest question in the bank

> **PLAN-29 · Plan and manage · Quota**
>
> Two deployments already reserve 160,000 TPM of the 240,000 TPM Standard quota available for a model in West Europe. A third request for 100,000 TPM is refused at validation. The existing deployments must keep running, and neither the region nor the model can change. What is the correct action?
>
> A. Recreate the resource in a different subscription
> B. Deploy at 80,000 TPM or less, or request a quota increase first
> C. Retry the deployment until it succeeds
> D. Delete the existing deployments
>
> **Answer: B.** 240,000 minus 160,000 leaves 80,000 TPM of headroom for that model in that region, so the 100,000 TPM request cannot fit. Either size the new deployment within the remaining quota or raise the quota; retrying fails deterministically, and deleting or recreating the existing estate is not the least disruptive fix.
>
> Source: Microsoft Learn link

### Design implications you must honour

- A question block is **not** one line of text: badge + question id + skill + 3–5 option rows of up to 179 characters + feedback of up to 385 characters + note field + actions. Design the whole stack, not just the empty state.
- Feedback must be readable without losing the question context, or be clearly anchored to it.
- The 5 domain labels are long ("Generative AI and agents"). They must not force horizontal scroll in chips, tables, or badges.
- Case studies put a scenario, 5 requirements, and 5 question/option groups on one page. Make that page navigable, not endless.
- The note field, export/import controls, and 73 skill labels are real; they need homes.

## 5. Application map

Design these surfaces and states. Nothing here is optional unless marked.

| # | Surface | Required states |
|---|---|---|
| S0 | **App shell / header** | 4-mode switcher; Drill due-count badge; footer disclaimer; focus and skip-link entry |
| S1 | **Practice — question** | Default; filters applied; no results; single vs multi; selected vs unselected; long stem |
| S2 | **Practice — feedback** | Correct; incorrect; multi-select partial; source link; note empty/filled; copy prompt; forget question |
| S3 | **Practice — summary** | End of a filtered set; restart |
| S4 | **Exam — question** | Unanswered; answered; flagged; current; timer normal / 10 min / 5 min / expired |
| S5 | **Exam — wayfinding** | 51-item jump grid; answered/current/flagged; mobile |
| S6 | **Exam — results** | Pass; fail; per-domain breakdown; all-time comparison; pacing; missed-question review; retry missed |
| S7 | **Case study** | Scenario + 5 requirements + 5 questions; partial answers; scored; best score; switch case |
| S8 | **Drill — home / dashboard** | Nothing due; N due; no tracked answers; weakest skills; exam readiness; storage blocked |
| S9 | **Drill — question** | Due now; next due in N days; miss returns later in set |
| S10 | **Drill — summary** | Set complete; first-try vs requeued result |
| S11 | **Dialogs & messages** | Import; merge import; export; reset confirm; import error; reset success |
| S12 | **Copy fallback** | Clipboard denied; manual selection; close |
| S13 | **Print / export** | Question; feedback; results; mistakes notebook exported as Markdown |
| S14 | **Progress / Home** | Recommended: promote the dashboard out of Drill (see §7.1). Max 5 top-level items |

## 6. Functional inventory — what already exists

This is the behaviour the design must support. Do not remove a capability because it complicates the layout.

### 6.1 Practice

- Filters: "My mistakes (n)" toggle, "All domains" + 5 domain chips, skill dropdown (73 skills, filtered by domain), free-text search.
- Progress line: "Practice mode · question 3 of 20", "answered 12", linear progress bar.
- Meta: domain badge, question id, skill, "seen 3× · missed 2×".
- Options: letter keys A–D (single) or checkboxes (multi); hint "Select one"/"Select all that apply"; "keys 1–4 · Enter to submit".
- Actions: **Submit** (disabled until a pick), then **Next** ("See summary" on the last item).
- Feedback: "Correct"/"Incorrect"; "Answer: B, D"; explanation; "Microsoft source ↗"; optional note field with 500-character limit; **Forget this question** (see D4 — resets history, keeps the note); **Optional: copy re-learn prompt** — copies a ready-made prompt (question, your answer, correct answer, explanation, source) for pasting into an AI agent.
- Clipboard may be blocked when opened from disk. A fallback dialog shows the text pre-selected with instructions to press Ctrl/Cmd+C.
- Keyboard: 1–9 select, Enter submit/advance.

### 6.2 Exam

- Draw: 51 questions at 14/17/7/7/6 by domain, shuffled; deliberately ignores stored progress.
- 120-minute countdown; exam ends automatically at 0; "answered 21/51 · 1:58:43".
- **Flag for review** / "Flagged ✓"; numbered jump grid; answered/done, current, flagged states.
- Finishing: pass at 70%; big score; per-domain score, all-time accuracy, mini bars; pacing line (seconds per question, slowest domain, "exam budget is 141 s per question"); flagged count.
- Review: expandable list of missed questions with your answer, correct answer, explanation, source, copy re-learn prompt.
- Actions: **New exam**, **Practise N missed**, **Switch to practice**.

### 6.3 Case study

- 3 scenarios, switchable via chips showing best score ("Northwind Support · 4/5").
- One page: scenario background, requirements R1–R5, then 5 question cards.
- Answer all five, then **Score case study** (disabled until at least one answer); scored once; correct/incorrect feedback per question; **Retry this case study**, **Next case study**.
- Best score kept per case; a hint explains the real exam locks a case once you leave it.

### 6.4 Drill

- Due queue, maximum 25 per set; box intervals 1/3/7/21 days; a miss is re-inserted once later in the same set.
- Home: "N due today" / "Nothing due today"; "N tracked"; per-domain due spread; **Start drill (25)**.
- **Weakest skills** table: skill (clickable → starts practice on it), domain, seen, wrong, accuracy, bar.
- **Exam readiness**: weighted by exam domain weights; "% solid", "% of the bank seen"; per domain seen/solid/due; explanation that "solid = answered right twice in a row".
- Utilities: **Export progress** (JSON), **Export mistakes (.md)**, **Import**, **Merge import**, **Reset** (confirm), storage-blocked notice, two-tab sync.
- No predicted score, deliberately — do not add one.

### 6.5 Global

- Footer: "Original questions aligned to the April 2026 AI-103 skills outline. Not exam content."
- Accessibility already present: live-region announcements, `aria-pressed`, `role="progressbar"`, visible focus, labelled controls, screen-reader-only text.
- Print: light theme, controls hidden, option correctness readable, source URLs appended after links.
- Persistence: progress key `ai103.progress.v1`, v1 shape; merge import sums attempts and keeps the most recently answered schedule. The design must show storage status and export/import clearly, because clearing browser data loses everything. Exam snapshots and UI preferences use separate keys (D1, D5) and are excluded from progress export/import.

## 7. UX problems the redesign must solve

These are known weaknesses of the current app. Your layouts and system should resolve them; say how.

**P1 — must be solved**

1. **The dashboard is buried.** Readiness and weakest skills live inside the Drill home, but they are the app's real progress view, and "Drill" sounds like an action rather than a place. Propose a clear information architecture: either a fifth **Progress/Home** surface or a renamed mode, capped at 5 top-level items. Justify the choice.
2. **Destructive mode switching.** Clicking Exam starts a timed 51-question draw immediately; clicking it again restarts and wipes the exam. Switching modes mid-set silently discards answers. Design a guard (confirm dialog, preserved session, or both) and show it in the states.
3. **Focus and scroll loss.** The screen re-renders after every answer/jump, so keyboard focus drops and feedback can appear below the fold on phones. Define focus placement, scroll behaviour, and announcement for submit and advance.
4. **Exam wayfinding at 51 questions.** A wall of 26 px numbered squares is hard to scan and tap; flags are a thin shadow; the timer is small muted text. Design the grid, flag marker, and timer states (normal / 10 min / 5 min / expired) without relying on colour alone.
5. **Correctness is colour-only at the option level.** Right/wrong options change border and background; screen readers are told the result only in the feedback panel. Design icon/label/announcement states for correct, incorrect, and unselected-correct options that survive deuteranopia and grayscale.
6. **Mobile tables.** Readiness, weakest-skills, and results tables have 5–6 columns. Design the 360 px versions explicitly (stacked rows or cards), plus sticky primary actions where scrolling is long.

**P2 — solve if the system allows**

7. **Filter bar density.** Six chips + skill select + search + mistakes toggle, with no active-filter summary, result count, or clear-all. Make the current filter state legible.
8. **Empty and edge states.** "No questions for this filter", "nothing due", "no answers tracked", storage blocked, import errors, and disabled buttons need explanation and one next action.
9. **Preferences.** Light theme, legible type at 200% zoom, skip link, and `prefers-reduced-motion`. The only current animation is a 0.25 s progress bar.
10. **Clipboard fallback dialog.** Needs labelling, focus handling, Escape to close, and a readable selected-text area.
11. **Type scale and measure.** Current sizes are ad-hoc literals from 11–52 px; the reading column is ~900 px wide. Tokenise type and spacing, and set a comfortable measure for long stems.
12. **Results hierarchy.** Pass/fail, per-domain table, pacing, review list, and three actions compete. Choose one primary next action and demote the rest.

For each problem, state the user impact, the pattern you chose, and how it is verified.

### 7.5 Decisions already made — design to these, do not reopen them

**D1 — An active exam persists in its own store.**
The exam snapshot is independent of learning progress: separate versioned key (`ai103.exam.v1`), containing question ids, picks, flags, current index, recorded-question ids, per-domain dwell, and an absolute deadline. It is never mixed into `ai103.progress.v1`, never included in a progress export, and never overwritten by an import. Save after every answer, flag, and jump; clear on finish or explicit abandon. On launch, resume if a valid snapshot exists.

**D2 — The exam clock is wall-clock; it does not pause while the app is closed.**
Resume against the original deadline, not a fresh or paused timer. If the deadline passed while away, finalise the attempt, count unanswered items wrong, and show a clear "time expired while you were away" result; never silently start a new exam. Per-question reading time (pacing) stops while the app is closed and resumes on return — absence is not reading time. Guard a live exam with a leave-page warning. Provide one explicit "Abandon exam" action.

**D3 — Navigation preserves; only explicit actions reset.**
Switching modes keeps the current session: Practice resumes the same queue, index, and filters; a Drill set in progress returns with "Resume drill (n left)" and a separate "End drill"; Case study keeps partial selections. Tab clicks never restart a set. Only explicit controls ("New exam", "New set", "Start over", "Retry case", "Reset") discard state, and those are the only places that need a confirmation. This replaces the earlier mode-switch guard: with preserved sessions, switching is non-destructive.

**D4 — Forgetting resets history and schedule, but keeps the user's note.**
"Forget this question" becomes "Reset history" and clears attempts, wrongs, box, due, and last-correct — removing it from Drill — while preserving the personal note. The confirmation names exactly what is removed and what is kept. Deleting the note is a separate action (clearing the note field). A note-only record must not count as tracked, attempted, due, or solid; Drill, readiness, mistake counts, and accuracy ignore records with zero attempts. The note remains available the next time the question is answered.

**D5 — UI preferences are stored separately from progress.**
Theme (`system` / `dark` / `light`) and any text-size preference live in their own versioned key (`ai103.prefs.v1`). They are device preferences: never part of the progress export, never changed by import or merge. First run follows the OS; an explicit choice wins; a "Use system" option restores it. If storage is blocked, use defaults for the session.

## 8. Design principles

Propose three principles, but they must be consistent with these non-negotiables:

- **Calm under time pressure.** The exam surface must not compete with the timer.
- **Legible before beautiful.** 294-character stems, 179-character options, and 385-character explanations are the normal case.
- **Honest signals.** No fake streaks, no inflated scores, no red/green alone, no hidden state loss.
- **One obvious next action per screen.**
- **Resilient by default.** Works offline, at 360 px, at 200% zoom, in print, with keyboard only.

## 9. Design system requirements

### 9.1 Foundations

- **Colour tokens** (primitive → semantic): background, surface, elevated surface, border, text, muted text, accent, accent-foreground, success, danger, warning, focus ring, disabled. Dark and light values. Include measured contrast ratios for body text, muted text, control boundaries, and focus rings on each surface.
- **Typography**: system font stack only (no web fonts). Define display, heading, body, small, label, and numeric/tabular styles; line-heights for dense reading; max measure. Show the sample question rendered at each relevant size.
- **Spacing**: 4 or 8 px base scale, used consistently for padding, gaps, and section rhythm.
- **Radius, borders, elevation**: restrained; no heavy shadows in dark mode.
- **Motion**: durations and easings; all non-essential motion disabled under `prefers-reduced-motion`.
- **Breakpoints**: at minimum 360, 768, 1024, 1280; define behaviour, not just widths.
- **Iconography**: a minimal inline-SVG set only; no icon font, no external assets. Define size and stroke.
- **Data visualisation**: progress bars, mini bars, readiness percentage, pacing. No chart library.

### 9.2 Components

Provide anatomy, variants, sizes, all states, behaviour, and accessibility notes for:

1. App shell and header
2. Primary mode navigation — desktop and mobile (tabs, segmented control, or bottom bar; choose and justify)
3. Chip / filter chip / case-study switcher chip (selected, unselected, disabled, count)
4. Select and search input
5. Card / panel (question, scenario, dashboard, results)
6. Badge (domain, question number, status)
7. **Option row** — rest, hover, focus-visible, selected, correct, incorrect, selected-and-correct, disabled; single and multi; letter/checkbox affordance
8. Buttons — primary, secondary, ghost, text/link, destructive, icon
9. Progress bar — determinate, with label and value
10. Countdown timer — normal, warning, critical, expired
11. Exam jump grid — 51 items, answered, current, flagged, flagged+current; mobile
12. Feedback panel — success, error, partial multi-select; explanation, source, note, actions
13. Note field — empty, filled, over-limit prevention
14. Data table — desktop and stacked mobile
15. Stat tile / readiness summary
16. Empty state
17. Dialog / sheet — confirm, import, clipboard fallback
18. Toast or inline status + live region
19. Footer

Every component must show **all states**, not just the happy path.

### 9.3 Patterns

Specify:

- Submit → feedback → advance, including focus, scroll, and announcement.
- Flagging and jumping in the exam, including returning to a flagged question.
- Timer thresholds and the expired state.
- Mode-switch guard for a live exam or practice set.
- Import: file picker, success, merge, invalid file, newer version, read failure; reset confirmation.
- Storage blocked; progress saved locally; two-tab update.
- Empty states with one next action.
- Print layout for question, feedback, results, and the mistakes notebook.
- Error and edge copy in plain language, second person, no blame.

### 9.4 Implementation constraints the system must respect

- The final product is **one HTML file** with inline CSS and JS; the design system must be expressible as **CSS custom properties** and plain HTML/CSS, not dependent on a framework or a component library.
- No external fonts, images, scripts, or network calls. Inline SVG only.
- Works on current Chrome, Edge, Firefox, Safari; degrades gracefully if `localStorage` is blocked.
- Dark theme is the default; light theme is a user choice and also the print theme.
- Must survive 200% browser zoom and Windows forced-colours mode.
- Keep the interface lightweight: no large images, no animation that blocks input.

## 10. Accessibility requirements — WCAG 2.2 AA

Design for these explicitly:

- **Contrast**: 4.5:1 for normal text, 3:1 for large text, UI boundaries, and focus indicators. Show the measured pairs.
- **Keyboard**: every action reachable; visible focus; logical order; no traps; document the key map (1–9, Enter, F, plus new controls you introduce). Dialogs return focus to the trigger.
- **Target size**: at least 24×24 CSS px (AA); prefer 44×44 for primary mobile actions.
- **Status not by colour alone**: icons or text for correct/incorrect, flagged, due, timer warning, storage failure.
- **Screen reader**: announce the result, the correct letters, the next question number, timer milestones, and import/reset outcomes; do not announce on every second of the timer.
- **Zoom/reflow**: no horizontal scrolling at 320 px width and 200% zoom; no content clipped.
- **Reduced motion**: honour `prefers-reduced-motion`; progress and scroll behaviour adapt.
- **Forced colours**: states remain distinguishable.
- **Print**: content readable in grayscale; links show their URL.

## 11. Deliverables

Produce these in order.

1. **Design brief** — product summary, audience, three principles, and the one-sentence promise of the interface.
2. **Information architecture** — the top-level navigation decision (max 5 items), the path to each job in §3, and where the dashboard lives. Include a simple sitemap.
3. **Foundations** — the token tables from §9.1, with values, contrast measurements, type specimens using the sample question, and breakpoint rules.
4. **Component library** — every component in §9.2 with anatomy, variants, all states, measurements, and accessibility notes. Use tables or annotated diagrams; no vague adjectives.
5. **Screen layouts** — for every surface in §5, at **360 px, 768 px, and 1280 px**: hierarchy, regions, primary action, state variations, and annotations explaining the UX decisions. Low-fidelity wireframes are acceptable if they are precise about order, grouping, and behaviour. Use the real content from §4, never lorem ipsum.
6. **Key flows** — submit → feedback → advance; start exam → flag/jump → finish → review; case study → score; drill due → miss → requeue; export → import on another machine; clipboard-denied fallback. Show step-by-step states.
7. **Accessibility specification** — the §10 requirements mapped to components, plus the keyboard map and focus rules.
8. **Handoff** — token names, component names/props, spacing and size redlines, and a short "what engineering must not change" list.
9. **Optional prototype** (only if PROTOTYPE = yes) — one self-contained HTML file, inline CSS/JS, no external requests, dummy data, both themes, keyboard-operable. It must demonstrate the question, feedback, exam, results, and dashboard surfaces.

If you cannot complete everything, deliver 1–5 first, then say what remains. Do not pad with generic design advice.

## 12. Quality bar — self-check before answering

- [ ] Every numeric value is stated (px, rem, ratio, duration), not "comfortable" or "modern".
- [ ] Contrast ratios are measured and listed for both themes.
- [ ] Every component shows all states, including disabled, focus, correct/incorrect, and empty.
- [ ] The 294-character stem and 179-character option fit at 360 px without clipping or horizontal scroll.
- [ ] The 385-character explanation plus a 500-character note and actions form a usable feedback screen.
- [ ] 51 jump targets are scannable and tappable; flagged is distinguishable in grayscale.
- [ ] No meaning depends on red vs green.
- [ ] The timer has four defined states and does not dominate the question.
- [ ] Mode switching cannot silently destroy a live exam; the guard is designed.
- [ ] The dashboard is reachable in one action from the default screen.
- [ ] Tables have a defined 360 px form.
- [ ] Print output is specified for question, feedback, results, and mistakes.
- [ ] Your assumptions are listed, and nothing outside §13 was invented.

## 13. Out of scope

Do not design: accounts, cloud sync, social features, leaderboards, streaks, gamified rewards, an AI tutor/chat, new question types, content rewriting, native mobile apps, analytics dashboards, advertising, sound, or a marketing site. A Progress/Home surface and guards against data loss are in scope. Do not redesign the exam rules (51 questions, 120 minutes, 70% pass, 1/3/7/21-day drill intervals).

## 14. Output format

Use Markdown. Lead each section with decisions, then the evidence. Tables for tokens and states. Annotated wireframes for layouts. Keep rationale to one or two sentences per decision. End with:

- **Assumptions** (anything you had to fill in)
- **What I would test with users** (max five items)
- **Open questions** (max five)
