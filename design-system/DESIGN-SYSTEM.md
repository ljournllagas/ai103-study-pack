# AI-103 Study Desk — Design System & Screen Specification

**Status:** implementation reference · **Product:** offline Microsoft AI-103 practice app · **Direction:** calm study desk, dark-first, one accent, user-selectable light theme.

> This bundle is a visual and interaction reference for an implementation agent. The HTML is a self-contained, responsive mockup with illustrative content and demonstrator interactions. It is not the production question bank or a replacement for the existing application logic.

## 1. Design brief

### Product and audience
An offline-first exam-preparation app for Microsoft Exam AI-103: Developing AI Apps and Agents on Azure. It contains 148 original practice items (133 standalone questions and 3 case studies with 5 linked questions each), five exam domains, and 73 skill labels. The audience is a technical learner preparing over days or weeks, often on desktop, sometimes on a phone, and occasionally interrupted mid-session.

### Interface promise
**Know what to study next, practise without losing your place, and simulate the exam without losing control of your progress.**

### Principles
1. **Legible before decorative.** Long question stems, answer choices, explanations, notes, and source links are first-class content. The reading measure is capped at 72ch.
2. **Honest state.** No predicted score, streaks, fake urgency, or colour-only status. The UI makes saved, due, flagged, correct, and destructive states explicit.
3. **Resumable by default.** Switching modes is non-destructive. Sessions and preferences have separate storage boundaries. Destructive actions are explicit and confirmed.

## 2. Information architecture

### Top-level navigation (five items)

| Item | Job | Primary destination |
|---|---|---|
| Progress | Diagnose readiness and choose next action | Readiness, weakest skills, coverage, backup status |
| Practice | Learn and inspect mistakes | Filtered question queue and feedback |
| Exam | Simulate the timed test | Resumable 51-question session |
| Case study | Rehearse linked scenario questions | One scenario with five requirements and five questions |
| Drill | Retain previously answered questions | Due queue and spaced-repetition session |

**Decision:** Promote Progress to a first-class navigation item rather than burying it inside Drill. It is a diagnostic destination, not a study mode. Five items is the maximum and keeps the information scent clear. The same Progress destination is available from the mobile bottom action row.

### Sitemap

```text
AI-103 Study Desk
├── Progress
│   ├── Weighted readiness by domain
│   ├── Weakest skills → filtered Practice
│   ├── Coverage / solid counts
│   └── Export, import, mistakes export, reset
├── Practice
│   ├── Filters: mistakes, domain, skill, text
│   ├── Question → answer → feedback → next
│   └── End-of-set summary
├── Exam
│   ├── Start / resume
│   ├── Question ↔ 51-item wayfinding grid
│   └── Results → missed review / retry missed / new exam
├── Case study
│   ├── Scenario and requirements R1–R5
│   ├── Five linked questions
│   └── Scored result / retry / next case
└── Drill
    ├── Due count and domain spread
    ├── Resume active drill / start new drill
    └── Drill question → requeue on miss → summary
```

## 3. Authoritative persistence and session decisions

These decisions are fixed requirements, not implementation suggestions.

| Concern | Required behaviour |
|---|---|
| Progress | Keep existing versioned key `ai103.progress.v1`. It stores question history and notes. Export/import operates on this progress data only. |
| Exam | Separate key `ai103.exam.v1`. Snapshot includes question IDs, picks, flags, current index, `recorded` set, per-domain dwell, and absolute `endsAt`. |
| Exam save | Save after every answer, flag, and jump. Persist `recorded` so resume cannot double-count attempts. |
| Exam resume | On launch, validate and resume an existing snapshot with remaining time. Clear snapshot on finish or abandon. Never merge it into progress export/import. |
| Deadline | Countdown is absolute and does not pause. If deadline passes while closed, finalise on return, count unanswered items wrong, and show exactly: **“time expired while you were away”**. Never silently create a new exam. |
| Dwell | Per-question reading time pauses while the app is closed, although the exam countdown continues. |
| Exam exit | Warn before leaving the page and provide explicit **Abandon exam**. |
| Preferences | Separate key `ai103.prefs.v1`; theme is `system` / `dark` / `light`, plus any text-size choice. Preferences are device-local and excluded from progress import. |
| Theme precedence | First run follows OS. An explicit user selection wins. Provide **Use system**. If storage is blocked, use defaults for this session. |
| Mode switching | Switching modes/tabs never restarts or discards a session. Preserve Practice queue/index/filters, Drill queue, and partial Case Study selections. |
| Resume labels | Active Drill shows **Resume drill (n left)** and a separate **End drill**. Practice returns to the same queue and position. |
| Confirmed destructive actions | Only **New exam**, **New set**, **Start over**, **Retry case**, **Reset**, and **Abandon exam** discard relevant state; each requires confirmation. |
| Reset history | Label the action **Reset history**. Clear attempts, wrongs, box, due, and last-correct using the exact existing schema property names. Remove the question from Drill. Preserve the note. Confirmation: **“Resets your answer history and Drill schedule. Your note is kept.”** |
| Note-only records | Exclude records with `attempts === 0` from tracked counts, due counts, readiness, and accuracy. Deleting a note is a separate action that clears only the note field. |

### Storage boundaries

```text
localStorage
├── ai103.progress.v1  ← progress, attempts, history, notes
├── ai103.exam.v1      ← resumable live exam snapshot only
└── ai103.prefs.v1     ← theme and text-size preferences only

Progress export/import: ai103.progress.v1 only
Never export/import:    ai103.exam.v1 or ai103.prefs.v1
```

## 4. Foundations

### 4.1 Semantic tokens

Primitive palette is translated into semantic tokens. Use the semantic names in CSS; do not hard-code one-off colours in components.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#10151D` | `#F4F6F9` | Page canvas |
| `--surface` | `#171F2A` | `#FFFFFF` | Main cards |
| `--surface-2` | `#202B39` | `#EDF1F6` | Nested panels, selected surfaces |
| `--surface-3` | `#273445` | `#E4EAF2` | Progress tracks, tertiary fill |
| `--border` | `#354457` | `#C7D0DC` | Boundaries and dividers |
| `--text` | `#F1F5F9` | `#172232` | Main text |
| `--muted` | `#B1BDCA` | `#455468` | Supporting text |
| `--subtle` | `#8493A5` | `#64748B` | Low-priority metadata; not for essential instructions |
| `--accent` | `#8DB9FF` | `#175DB5` | Primary action, current state, links |
| `--accent-ink` | `#0B1C34` | `#FFFFFF` | Text on accent fill |
| `--success` | `#79D5A6` | `#176B43` | Correct/saved state with icon and label |
| `--success-bg` | `#142C25` | `#E3F4EB` | Success surface |
| `--danger` | `#FF9A9A` | `#A32B37` | Incorrect/destructive state with label |
| `--danger-bg` | `#351E23` | `#FBEAEC` | Error surface |
| `--warning` | `#F2C879` | `#805400` | Timer warning / due |
| `--warning-bg` | `#332A1B` | `#FFF4D8` | Warning surface |
| `--focus` | `#F5C96B` | `#9A5B00` | 3px focus ring, 3px offset |

**Contrast qualification:** The HTML reference uses the above palette, but it does not claim WCAG certification. Before release, run automated contrast checks on every actual foreground/background pairing, including badges, selected controls, disabled states, focus rings, and forced-colours rendering. Target 4.5:1 normal text, 3:1 large text and non-text UI boundaries/focus. Do not promote `--subtle` to essential text without measuring it.

### 4.2 Typography

System stack only: `Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`. No remote font dependency.

| Style | Size / line-height | Weight | Intended use |
|---|---:|---:|---|
| Display | 32 / 38 px (fluid down to 26 px) | 740–800 | Screen title, result score |
| Heading 1 | 22 / 29 px | 700 | Card / section heading |
| Question | 17 / 28 px desktop; 16 / 26 px narrow | 450–550 | Question stem |
| Body | 15 / 23 px | 400 | Explanations, scenario text |
| Small | 13 / 19 px | 400–600 | Metadata, table cells |
| Label | 11 / 16 px | 700 | Eyebrow, field label |
| Numeric | inherit + tabular numerals | 650–800 | Timer, score, counts |

Maximum reading measure: `72ch`. Question and explanation text wraps naturally; do not clamp or truncate. The sample PLAN-29 stem (294 characters), options up to 179 characters, explanation up to 385 characters, and note up to 500 characters must remain readable at 360 px.

### 4.3 Spacing, geometry, motion

- 4 px base: `4, 8, 12, 16, 20, 24, 32, 40, 48`.
- Radius: 8 px small controls, 12 px cards/inputs, 16 px major panels, 999 px pills.
- Borders: 1 px. Focus: 3 px with 3 px offset.
- Elevation: no heavy dark-mode shadows; use surface contrast and border first. Dialog may use a restrained shadow.
- Motion: 140 ms control feedback; 220 ms normal panel/route transition; easing `cubic-bezier(.2,.7,.2,1)`. Disable non-essential animation and smooth scrolling under `prefers-reduced-motion`.

### 4.4 Responsive behaviour

| Width | Layout behaviour |
|---|---|
| 360 px | Single content column; compact horizontal top navigation; persistent bottom actions; cards stack; tables become cards; jump grid uses 6 columns; primary action full-width. |
| 768 px | Two-region layout where helpful; side panels may become a two-card row; jump grid uses 7 columns. |
| 1024 px | Main reading column + 260–280 px utility rail; nav remains top-aligned. |
| 1280 px | Centered shell max 1120 px; reading measure remains 72ch; utility rail remains fixed-width rather than stretching content. |

No horizontal scroll at 320 px or 200% zoom. Breakpoints describe behaviour, not just CSS viewport labels.

### 4.5 Iconography and data visualisation

Use a minimal inline-SVG icon set, 16/20/24 px, 1.75 px stroke, rounded caps. No icon font or external asset. Every icon-only control has an accessible name. Progress bars always have a text label and numeric value. Domain readiness uses simple bars, not a chart library. No chart should imply a predicted exam score.

## 5. Component library

| Component | Anatomy / variants | States and behaviour | Accessibility / sizing |
|---|---|---|---|
| App shell/header | Brand mark, five-item nav, theme control, skip link, footer | Active destination, due count, mobile nav; sticky header | Skip link first; nav labelled; 44px preferred touch target |
| Primary navigation | Desktop horizontal tabs; mobile horizontally scrollable top nav plus compact bottom shortcuts | Active, inactive, focus; never destructive | `aria-current="page"`; all links keyboard reachable |
| Filter/case chip | Text + optional count | Selected, unselected, disabled, count; wrap to next line | 32–36px visual height, target ≥24px; selected state includes border and text |
| Select/search | Label + control + optional clear | Empty, populated, focus, disabled, no results | Persistent label; search has clear action and active-filter summary |
| Card/panel | Header, content, optional footer/actions | Default, soft, nested, loading/empty | Semantic heading; no nested interactive controls without clear focus order |
| Badge | Short label, optional icon | Domain, ID, correct, incorrect, due, saved, warning | Never colour-only; wrap long domain labels; no forced one-line overflow |
| Option row | Letter/checkbox affordance + full option text | Rest, hover, focus, selected, correct, incorrect, selected-correct, unselected-correct, disabled | Full row clickable; radio for single, checkbox for multi; explicit ✓ Correct / × Your answer labels in feedback; text wraps |
| Buttons | Primary, secondary, ghost, text/link, destructive, icon | Default, hover, focus, pressed, disabled, loading | 42px desktop min-height; 44px mobile preferred; disabled state still explained |
| Progress bar | Track + fill + adjacent label/value | 0, partial, complete | `role=progressbar`, min/max/now and accessible name; do not rely on fill alone |
| Countdown timer | Numeric time + status text/icon | Normal >10m; warning ≤10m; critical ≤5m; expired 0 | Tabular numerals; milestone announcements only; timer does not dominate title |
| Exam jump grid | 51 numbered targets | Unanswered, answered, current, flagged, current+flagged | ≥38px on mobile; corner marker plus flag label; grouped/labelled; keyboard accessible |
| Feedback panel | Result heading, correct letters, explanation, source, note, actions | Correct, incorrect, partial multi-select | Live region announces result; preserve question context; focus feedback heading |
| Note field | Label, textarea, count | Empty, filled, 500-char limit | Enforce max length; counter; note independent of history reset |
| Data table | Header + rows | Desktop table; mobile stacked row cards | Header associations; mobile cards preserve field labels; no horizontal scroll |
| Stat/readiness tile | Number, label, optional trend/bar | Normal, zero, unavailable | Numeric value plus plain label; no predicted score |
| Empty state | Explanation + one next action | No results, nothing due, no tracked answers, storage blocked | Clear cause, safe next step; never blame user |
| Dialog/sheet | Title, impact summary, actions | Confirm, import, clipboard fallback, error, success | Focus trap only while modal; Escape; return focus to trigger; announce result |
| Toast/inline status | Icon + concise message | Saved, imported, reset, error, storage blocked | `role=status` or `role=alert`; persist critical storage warning until resolved |
| Footer | Disclaimer + local/offline status | Default / print | Exact disclaimer: “Original questions aligned to the April 2026 AI-103 skills outline. Not exam content.” |

### Option feedback semantics

- Correct option: check icon + “Correct answer”.
- Incorrect selected option: x icon + “Your answer”.
- Correct option not selected: check icon + “Correct answer”.
- Partial multi-select: “Partially correct” plus selected/correct breakdown.
- Disabled options after submission retain visible labels and are not conveyed by colour alone.

## 6. Screen layouts and responsive annotations

The interactive HTML contains the visual layouts. Use this table as the implementation checklist; the same content hierarchy must survive at 360, 768, and 1280 px.

| ID / surface | 360 px | 768 px | 1280 px | Primary action / state notes |
|---|---|---|---|---|
| S0 App shell | Compact nav + bottom shortcuts; footer below content | Top nav, content width fluid | Centered 1120px shell | Progress is one tap away; skip link and footer disclaimer |
| S1 Practice question | Single column; wrapped chips; full-width options/actions | Filter card + question card | Filters and question in reading column | Submit; preserve filter state and queue position |
| S2 Practice feedback | Feedback directly below options; note full width | Same column; source and actions grouped | Question and feedback share reading measure | Correct/incorrect/partial; copy prompt and Reset history |
| S3 Practice summary | Stacked summary metrics and actions | 2-column summary | Summary + review panel | Restart is confirmed as New set; preserve previous set until confirmed |
| S4 Exam question | Timer in compact panel; actions full-width | Question + status rail | Question + 280px exam rail | Save & next; save every answer/flag/jump |
| S5 Exam wayfinding | 6-column grid, 38px targets | 7-column grid | 9-column grid | Answered/current/flagged distinguishable in grayscale |
| S6 Exam results | Score first; domain cards; review accordion | Score + domain breakdown | Review list + side action rail | One primary action: Practise N missed; no predicted score |
| S7 Case study | Scenario then requirements then five stacked question cards | Scenario/requirements followed by question list | Reading column with compact case switcher | Score case study; partial picks survive mode switch |
| S8 Drill home / dashboard | Stat cards; stacked skills; backup actions | Two-column cards | Dashboard + utility rail | Start drill (n); nothing-due/no-tracked/storage-blocked variants |
| S9 Drill question | Same question pattern as Practice, due metadata | Same | Same | Miss re-enters queue once; active drill can be resumed |
| S10 Drill summary | First-try/requeued stats stacked | Summary cards | Summary + due/next actions | End drill; do not clear until explicit action |
| S11 Dialogs/messages | Full-width sheet with stacked buttons | Centered modal | Centered modal | Import/merge/reset; errors preserve existing data |
| S12 Clipboard fallback | Full-width textarea, select all | Modal | Modal | Text preselected; Ctrl/Cmd+C instructions; Escape; focus return |
| S13 Print/export | Print reflows to one column | Print removes controls | Print uses light palette | Questions, feedback, results, mistakes notebook readable in grayscale |
| S14 Progress/Home | Three stats then domain cards and skill cards | Dashboard grid | Main readiness + utility rail | Weak skill click starts filtered Practice; no predicted score |

### Screen-specific UX decisions

- **S1 filters:** keep the mistake toggle, domain chips, skill select, and text search. Add result count, active-filter summary, and Clear all. Long domain names wrap.
- **S2 feedback:** keep the question visible above the feedback; do not replace the question card. On submit, focus the feedback heading and scroll only enough to reveal it.
- **S4 timer:** use a compact timer block; do not make it the page hero. Warning and critical states include text labels.
- **S5 grid:** numbered cells use a visible corner flag and answered marker. The current cell uses an outline, not fill alone.
- **S6 results:** score/pass state first, domain breakdown second, review third. “Practise N missed” is primary; New exam and Switch to practice are secondary.
- **S7 case study:** group requirements separately from question cards; preserve answers when navigating away.
- **S8/S14:** Progress is top-level. Drill remains the due-question action surface. Empty and storage-blocked states explain one next action.
- **S11:** destructive action copy names exactly what is lost and preserved.
- **S12:** clipboard fallback is a labelled dialog with preselected text and explicit keyboard instructions.

## 7. Key flows

### 7.1 Practice submit → feedback → advance
1. Learner selects one option (or the required multi-select set).
2. Submit remains disabled until a valid selection exists.
3. On submit, record the attempt once; show correct/incorrect/partial state with labels and explanation.
4. Announce the result and correct answer through a polite live region.
5. Move focus to the feedback heading; scroll minimally to reveal it.
6. On Next, preserve filters and queue; focus the next question heading and announce “Question n of total”.
7. At the end, show summary; “New set” requires confirmation before replacing the active set.

### 7.2 Exam start → flag/jump → finish → review
1. New exam creates the 51-question domain draw (14/17/7/7/6) and absolute `endsAt` 120 minutes in the future.
2. Persist snapshot to `ai103.exam.v1` immediately.
3. Save after every answer, flag, and jump. Persist `recorded` so a resumed attempt cannot double-count an answer.
4. Flag and jump preserve answer picks and index; grid state remains visible and labelled.
5. If app closes, timer continues but dwell clock pauses. On reopen, resume if deadline remains.
6. If deadline has passed, finalise automatically; unanswered count wrong; show exact text “time expired while you were away”.
7. Finish clears exam snapshot, then presents score, pass/fail at 70%, domain breakdown, pacing, flagged count, and missed-question review.
8. Primary next action is Practise N missed. New exam requires confirmation.

### 7.3 Case study → score
1. Display scenario background and R1–R5 requirements.
2. Show five linked question cards on one navigable page.
3. Preserve partial picks on mode switch and case switch.
4. Enable Score case study once at least one answer exists, per current product rule.
5. Score once; show feedback for each question and retain best score per case.
6. Retry this case requires confirmation; next case is non-destructive to stored best score.

### 7.4 Drill due → miss → requeue
1. Drill home reports due count and domain spread; max 25 in a set.
2. Start drill creates queue; an active queue returns as Resume drill (n left).
3. Correct answer advances schedule through 1/3/7/21-day intervals. Exception: a correct answer marked **I'm guessing** caps the box at 1 and returns the next day.
4. Missed question is reinserted once later in the same set.
5. Switching modes preserves queue; End drill is explicit.

### 7.5 Export → import on another machine
1. Export progress JSON from Progress/Drill utilities.
2. Export contains progress data only (`ai103.progress.v1` shape); excludes exam and preferences.
3. Import validates file/version before mutating data.
4. Merge import sums attempts and keeps the most recently answered schedule as already defined by the app.
5. Device theme/text-size preference remains local and is not overwritten.
6. Invalid/newer/unreadable file shows clear error; existing data remains unchanged.

### 7.6 Clipboard denied
1. User activates Copy re-learn prompt.
2. Attempt clipboard write.
3. If denied, open fallback dialog, focus and select textarea content.
4. Explain Ctrl+C / Cmd+C; Escape closes; focus returns to the copy action.

## 8. Accessibility specification

| Requirement | Component / implementation rule | Verification |
|---|---|---|
| Contrast | 4.5:1 normal text; 3:1 large text, boundaries, focus | Automated pair audit + manual review in dark/light |
| Keyboard | 1–9 select; Enter submit/advance; F flag; all controls tab reachable | Complete flow without pointer |
| Focus | Feedback heading after submit; next question heading after advance; modal returns focus to trigger | Keyboard walkthrough and focus assertions |
| Touch | ≥24×24 CSS px AA floor; prefer 44×44 primary mobile actions | Measure at 360px |
| Status | Text/icon plus colour for correctness, flag, due, timer, storage | Grayscale and colour-vision simulation |
| Screen reader | Announce result, correct letters, next question, timer milestones, import/reset outcomes | NVDA/VoiceOver walkthrough |
| Timer | No per-second live announcements; announce threshold milestones | Inspect live-region output |
| Zoom/reflow | 320px width and 200% zoom, no clipping or horizontal scroll | Browser zoom + viewport test |
| Reduced motion | Disable nonessential animation/scroll motion | Emulate OS preference |
| Forced colours | Use system colours/borders/outlines for option and status states | Windows High Contrast mode |
| Print | Light output, controls hidden, links include URLs | Print preview and grayscale print |

### Keyboard map

| Key | Action | Scope |
|---|---|---|
| `1`–`9` | Select corresponding option | Focused question; do not intercept while typing in a field |
| `Enter` | Submit or advance when action is available | Question screen |
| `F` | Toggle flag for review | Exam question |
| `G` | Toggle **I'm guessing** | Unanswered Practice or Drill question |
| `Space` or `Enter` | Show answer | Recall card, before reveal |
| `1` / `2` | Missed it / Got it | Recall card, after reveal |
| `Tab` / `Shift+Tab` | Move through controls | All screens |
| `Escape` | Close dialog/sheet | Modal only |

## 9. Handoff for engineering

### Token names
Use CSS custom properties from section 4. Do not duplicate theme colours inside component selectors. Keep the theme selector values `system`, `dark`, `light` in `ai103.prefs.v1`; system resolves from `prefers-color-scheme` at runtime.

### Suggested component boundaries
`AppShell`, `PrimaryNavigation`, `ThemePreference`, `ProgressDashboard`, `DomainReadiness`, `WeakestSkillsList`, `QuestionFilters`, `QuestionCard`, `OptionList`, `OptionRow`, `FeedbackPanel`, `PersonalNote`, `PracticeSummary`, `ExamSession`, `CountdownTimer`, `ExamJumpGrid`, `ExamResults`, `CaseStudyView`, `DrillHome`, `DrillSession`, `DrillSummary`, `ConfirmDialog`, `ImportDialog`, `ClipboardFallbackDialog`, `InlineStatus`, `AppFooter`.

### Redlines
- Reading column max 72ch; do not widen to fill desktop.
- Card padding 16px mobile / 22–24px desktop.
- Option row min-height grows with content; never fixed-height or ellipsized.
- Primary button min-height 42px desktop, 44px preferred mobile.
- Focus ring 3px with 3px offset.
- Jump target ≥38px mobile; flag marker not colour-only.
- Timer remains secondary to question content.
- Domain labels wrap; no horizontal chip overflow.

### Engineering must not change
1. Exam rule: 51 questions, 120 minutes, 70% pass, domain draw 14/17/7/7/6.
2. Drill intervals: 1/3/7/21 days; maximum 25; one reinsert after miss.
3. Separate storage keys and export/import boundary.
4. Absolute exam deadline and exact expired-away message.
5. `recorded` deduplication behaviour on resume.
6. Mode switching is non-destructive; only named destructive actions confirm.
7. Reset history preserves the note; note-only records do not count as tracked.
8. No predicted score, external network, account, cloud sync, analytics, or gamification.

## 10. Verification checklist

- [ ] Every screen S0–S14 has an implemented state and responsive layout.
- [ ] PLAN-29 294-character stem, 179-character option, 385-character explanation, and 500-character note fit without clipping.
- [ ] Long domain labels wrap at 360px.
- [ ] 51 jump cells remain tappable and distinguish current/answered/flagged in grayscale.
- [ ] Timer has normal / warning / critical / expired states and uses absolute deadline.
- [ ] Reopening after deadline finalises attempt and counts unanswered wrong.
- [ ] `recorded` prevents attempt double-count after resume.
- [ ] Practice, Drill, and Case Study resume exact state after mode switch.
- [ ] Destructive actions named in section 3 require confirmation; mode switches do not.
- [ ] Reset history preserves note and removes item from Drill.
- [ ] Note-only record excluded from tracked/due/readiness/accuracy counts.
- [ ] Progress import cannot overwrite exam snapshot or device preferences.
- [ ] Clipboard denied path is keyboard-operable and returns focus.
- [ ] Storage blocked state remains understandable and app usable for session.
- [ ] No horizontal scroll at 320px / 200% zoom; forced colours and reduced motion verified.
- [ ] Print layout includes URLs and hides controls.

## 11. Assumptions and user testing

### Assumptions
- The mockup uses illustrative questions, counts, domain percentages, and scores where the source brief did not provide a complete production data set. They are visual examples, not canonical app state.
- Existing progress schema property names remain authoritative; implementation must use the exact schema already present rather than infer renamed fields.
- The sample domain readiness percentages are illustrative only; calculation logic must follow the existing exam-domain weighting model.
- This reference does not include the actual 148-item content bank or production business logic.

### What to test with users (maximum five)
1. Can a learner find their weakest skill and start a filtered practice set in under 20 seconds?
2. Can a learner distinguish answered, current, and flagged questions in the 51-item grid at phone width and grayscale?
3. Does the absolute timer/resume rule feel predictable after closing and reopening the file?
4. Can learners understand exactly what Reset history removes and what it preserves?
5. Can a learner finish export/import and recover from a malformed file without losing current progress?

### Open questions
None blocking the design reference. Confirm exact progress schema fields and production source URLs against the existing code/content before implementation.
