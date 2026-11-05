# AI-103 Study Desk — UI/UX Redesign Report

**Date:** 2026-11-05
**Scope:** information architecture, dashboard, practice, exam, case studies, study surfaces, design tokens, responsive and accessibility work.
**Authoritative source:** `practice/quiz.template.html` (built into `practice/quiz.html`). All counts are read from that build or from `practice/questions.json`, not from screenshots.

---

## 1. Discovery summary

### What exists and works

| Capability | Evidence |
|---|---|
| 450 original questions, 5 domains, 144 skills | `questions.json`, build output |
| 5 case studies with 25 linked questions | `questions.json`, build output |
| 208 recall cards in 12 sections | build output |
| 12 study chapters and 12 hands-on labs | build output |
| Practice: filters, single/multi/order/rows questions, feedback, notes, sources, pace, quick set | `practiceView()`, tests |
| Exam: 51 questions, 120 minutes, 70% pass, flags, jump grid, absolute deadline, resume, abandon guard | `examView()`, tests |
| Case study: scenario, R1–R5, five linked questions, best score | `caseView()`, tests |
| Drill: due queue, 1/3/7/21-day intervals, one requeue after a miss | `drillView()`, tests |
| Recall, cheat sheet, in-app reader, labs | `recallView()`, `cheatView()`, `studyView()` |
| Local progress, export/import/merge/reset, optional D1 sync | existing tests and panels |
| Themes, text size, reduced motion, forced colours, print | CSS tokens and media queries |

### Problems found before the redesign

1. **Seven primary destinations**, two hidden behind a horizontal swipe at 320–390px. Drill, Cheat sheet, and Study were split even though they are one learning library.
2. **The next action was buried**. At ≤1024px the sidebar collapsed last, putting “Recommended next step” 2,600–4,100px down the Home page.
3. **Practice filters owned the first screen**. Fourteen chips plus two fields pushed the question to y≈960 at 390px. The default session was all 450 questions, with no closure.
4. **Case studies had no question navigator** and scoring sat below five long cards.
5. **Control boundaries measured 1.56:1 (light) and 1.67:1 (dark)**, below the 3:1 required for meaningful UI boundaries. Disabled chips were 2.35:1 in light.
6. **Text-size control was hidden below 560px**, and the exam timer was visually larger than the question.
7. **Exam “Finish” was one click** with 51 unanswered questions; results put the next action at the bottom.
8. **The note placeholder asked “Why did you miss it?” after a correct answer.**
9. Long chip labels caused a 320px overflow on the cheat sheet; the cheat sheet page was 23,000px tall.
10. No page-specific `document.title`, no hash/Back navigation, and `Saved` was shown for storage availability rather than a write.

The independent baseline audit scored the shipped app **5/10** (navigation 4, dashboard 3, practice 5, exam 5, case study 4, drill 6, data trust 7, visual consistency 7, accessibility 5, responsive 3).

---

## 2. Information architecture

### Decision: five primary destinations

| Destination | Mode | Responsibility |
|---|---|---|
| **Home** | `progress` | Readiness, coverage, weak skills, next action, plan, data status |
| **Practice** | `practice` | Filtered practice, feedback, notes, sources, pace |
| **Exam** | `exam` | Exam home, live attempt, question map, results, review |
| **Cases** (Case studies on desktop) | `case` | Scenario, requirements, five linked questions, score |
| **Study** | `study`, `drill`, `recall`, `cheat` | Chapters, drill, recall cards, cheat sheet, labs |

Drill, recall, and the cheat sheet are now pages inside the **Study** destination. The Study landing page exposes them as three clear cards with live due/new counts, then the chapter list, then labs. The nav keeps `aria-current="page"` on Study for all four sub-modes, so location is never ambiguous.

### Why this grouping

- It matches the learning journey: diagnose on Home, practise in Practice, simulate in Exam, rehearse Cases, retain and read in Study.
- Every existing capability is reachable; nothing was removed.
- Five destinations fit at 320px without horizontal scrolling (verified: `navScrollWidth === navClientWidth` at every tested width).
- Secondary tools (data, sync, theme, text size) moved out of primary navigation: data and sync live in Home’s “Your data” rail; theme and text size live in one Settings dialog reachable on every screen.

---

## 3. What changed

### Home / progress

- **Next action is a hero** directly under the page title, before metrics, on every breakpoint. At 320px the action button is at y≈447 in a 760px viewport.
- First use now recommends **“Start 20 questions”** before it recommends a coverage-gap set. The gap recommendation appears after there is at least one tracked answer.
- Added a plain-language explanation of readiness (“solid = answered correctly twice in a row… not a predicted exam score”) and kept coverage deliberately separate.
- Reading and labs are compact/collapsible; labs are also available in Study.
- “Your data” combines export, import, merge, reset, and cloud sync. It states that clearing browser site data removes progress. Export is labelled `(.json)`; mistakes export remains `(.md)`.
- Removed the duplicate coverage-gap primary action (now a secondary button) and the old sidebar recommendation.
- Removed the duplicated theme/text controls; one Settings dialog owns them.

### Practice

- Filters are a **collapsed tray** behind `Filters (n)`; active filters, result count, and set length remain on one summary line with Clear all.
- Filters are grouped into **Question set**, **Domain**, and **Set length**, separating state from actions. Pace and Quick 10 sit in the toolbar, not among filters.
- The default set is **20 questions**, with explicit `First 20`, `First 50`, and `All 450` choices. The queue header now reads “question 1 of 20”.
- Question text is 19px desktop / 17.5px mobile, with a 70ch measure.
- On mobile, the page lead is suppressed for question screens, bringing the question to y≈531 at 320px.
- After submit, focus moves to the feedback heading, the outcome is announced, options show icon + text + border (`✓ Correct answer` / `✕ Your answer`), and a sticky action bar exposes Next/See summary. The bar appears only after submission, so it never covers the question while reading.
- Note placeholder changes with outcome: “What made this hard?” vs “What should you remember?”.

### Exam

- Exam home now shows four facts (51 / 120 / 70% / 141s), what happens to saved answers, and a two-column “Before you start”/“Scoring” rail.
- Timer reduced to 18px (17px mobile) and moved below the page title; the question remains the largest reading element.
- Question map is reachable from the question action bar on mobile; flag state uses a `⚑` glyph, answered uses `✓`, current uses an outline. Legend matches the rendered shapes.
- **Finish exam confirms when questions are unanswered**, naming the count and remaining time.
- “Saved” badges replaced with **“Autosave on” / “Storage blocked”** (availability, not a write claim).
- Results put **Practise N missed** in the score card as the single primary action; New exam and Switch to practice are secondary. The old bottom next-action panel is gone.
- Review rows remain expandable and printable.

### Case studies

- Added a five-question navigator with `Q1…Q5`, answered/unanswered text and symbols, current outline, and direct jump/focus.
- The navigator is sticky below the header, so it remains available while reading any question.
- It includes **↑ Scenario and requirements** (opens and focuses the scenario) and a **Score n/5** action, enabled after one answer.
- Scenario and requirements are a collapsible panel, open by default; partial answers persist; per-question cards show `✓ Answered` / `○ Unanswered` and keep their answers visible after scoring.
- After scoring, a **result hero** sits directly under the page title with the score, **Retry this case study** (primary), and **Next case study**; no action is buried below the five cards.
- On mobile, jumps land below the sticky topbar and navigator via scroll margins.

### Study / drill / recall / cheat sheet

- Study landing page: three live cards (Drill due, Recall due/new, Cheat sheet rows), chapter search + 12 chapters, then labs. The drill and recall cards open their **homes**, not a due-only empty session.
- Drill home: the due/start/resume action is a hero above stats and the domain breakdown; the first-use copy (“No answers tracked yet…”) precedes the button.
- Recall home: the Start/Resume action is a hero above stats and the section chips; “Start recall (20)” is visible at 320px without scrolling.
- Drill home no longer repeats readiness/weak skills; it explains the due queue, next due date, the 25-item cap, and one next action. Readiness lives on Home.
- Cheat sheet sections are collapsible, so the 208-row page is scannable; searches and section filters open matching groups.
- Long chips wrap; 320px has no horizontal scroll.

### Navigation and orientation

- `document.title` now identifies the view (`Practice · question 1 of 20 · AI-103 Study Desk`, `Exam results · …`, chapter titles in Study).
- Hash routing: `#practice`, `#exam`, `#case`, `#study`, `#drill`, `#recall`, `#cheat`; browser Back returns to the prior view and sessions are preserved.
- Nav targets are 44px high; all primary buttons are 44–46px.

---

## 4. Design tokens

Tokens are semantic CSS custom properties in `quiz.template.html`; components use them instead of literal colours.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#10151d` | `#f4f6f9` | Page canvas |
| `--surface` | `#171f2a` | `#ffffff` | Cards |
| `--surface-2` | `#202b39` | `#edf1f6` | Nested surfaces, options |
| `--surface-3` | `#273445` | `#e4eaf2` | Progress tracks |
| `--border` | `#354457` | `#c7d0dc` | Decorative card boundaries |
| `--border-strong` | `#657d9c` | `#708299` | Interactive control boundaries (≥3:1) |
| `--text` | `#f1f5f9` | `#172232` | Main text |
| `--muted` | `#b1bdca` | `#455468` | Supporting text |
| `--subtle` | `#93a3b7` | `#5b6b80` | Metadata; disabled text |
| `--accent` | `#8db9ff` | `#175db5` | Primary action, links, current state |
| `--accent-ink` | `#0b1c34` | `#ffffff` | Text on accent |
| `--success` / `--success-bg` | `#79d5a6` / `#142c25` | `#176b43` / `#e3f4eb` | Correct, with labels |
| `--danger` / `--danger-bg` | `#ff9a9a` / `#351e23` | `#a32b37` / `#fbeaec` | Incorrect/destructive, with labels |
| `--warning` / `--warning-bg` | `#f2c879` / `#332a1b` | `#805400` / `#fff4d8` | Warnings, timer, flags |
| `--focus` | `#bcd7ff` | `#0b4a9c` | 3px focus ring, 3px offset |

### Measured contrast (rendered values)

| Pair | Dark | Light | Requirement |
|---|---:|---:|---|
| Text on page | 16.71 | 14.79 | 4.5:1 |
| Text on surface | 15.14 | 16.01 | 4.5:1 |
| Muted on surface | 8.69 | 7.72 | 4.5:1 |
| Subtle metadata on surface | 6.45 | 5.44 | 4.5:1 |
| Accent on page | 9.17 | 5.93 | 4.5:1 |
| Accent-ink on accent | 8.55 | 6.42 | 4.5:1 |
| Success on success-bg | 8.39 | 5.72 | 4.5:1 |
| Danger on danger-bg | 7.60 | 6.11 | 4.5:1 |
| Warning on warning-bg | 8.95 | 6.02 | 4.5:1 |
| Focus on page | 12.47 | 7.84 | 3:1 |
| Border-strong on surface | 3.92 | 3.93 | 3:1 |
| Border-strong on surface-2 | 3.39 | 3.47 | 3:1 |

### Typography and spacing

- System stack only: `system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`. No web fonts.
- H1 26–32px/1.2; H2 20px/1.3; question 19px desktop / 17.5px mobile/1.6; options 15.5px; body 15px; metadata 11–13px.
- 4px spacing scale (`--space-1…--space-12`); 8/12/14/16px radii; 1px borders; restrained shadows only on dialogs.
- Reading measure 70ch; dashboard width 1200px.

---

## 5. Accessibility and responsive verification

**Automated/measured evidence** (reproducible with `design-system/tools/verify.mjs`):

| Check | Result |
|---|---|
| Lighthouse accessibility / best practices / SEO | **100 / 100 / 100**, zero failures on Home, Case, and Settings dialog |
| Keyboard focus | Tab focus on a nav button shows `outline: 3px solid rgb(188,215,255)`, offset 3px |
| Target sizes at 320px | No button/chip/input/link below 24×24; nav and primary actions 44px |
| 320px reflow | No horizontal overflow on home, practice, exam, case, study, cheat, recall, drill |
| 360 / 768 / 1024 / 1280 / 1440 | No horizontal overflow on any tested view |
| 200% zoom proxy (720 CSS px) | No horizontal overflow on any tested view |
| Reduced motion | `transition-duration: 0s`, `animation-duration: 0s` |
| Forced colours (emulated) | Option/chip/button borders remain `solid 1px`; focus remains 3px |
| Print media | Topbar, filters, and action bars hidden; question/feedback visible; links include URLs; notes hidden to avoid empty fields |
| Live announcements | Submit announces “Incorrect. Correct answer …”; focus lands on `#fbHeading` |
| Navigation/dialog semantics | `aria-current`, labelled nav/dialog, native `<dialog>` focus trap; no label/name mismatch |

**Tests:** `node --test app.test.mjs` — **200 passing, 0 failing** (includes new tests for five destinations, the 20-question default, the case navigator/score, the scored-case result actions, the Study drill/recall entry points, and settings persistence).

**Screenshots:** `screenshots/after/{dark,light}` at 1440 and 390 for every key screen; `screenshots/before` contains the pre-redesign screenshots.

---

## 6. Files changed

| File | Change |
|---|---|
| `practice/quiz.template.html` | Tokens, shell (five-destination nav, Settings dialog), Home hero/dashboard, compact/bounded Practice, exam home/guard/results, case navigator and scoring, Study hub, drill focus, collapse/print/forced-colour rules, hash routing and per-view titles |
| `practice/quiz.html` | Rebuilt from the template (self-contained build) |
| `practice/app.test.mjs` | Updated expectations for five destinations and bounded sets; added acceptance tests for nav, set length, case navigator, and settings |
| `design-system/tools/shoot.mjs` | Headless Chrome screenshot/overflow harness (7 widths × 2 themes × 16 views) |
| `design-system/tools/verify.mjs` | Reduced-motion, forced-colours, focus, target, zoom, print, and first-screen probes |
| `screenshots/before/**`, `screenshots/after/**` | Before/after evidence |

---

## 7. Known limitations and unverified items

- **No manual screen-reader session** (NVDA/VoiceOver) was run; Lighthouse and DOM/ARIA checks passed, but real AT verbosity was not heard.
- **Touch testing** was measured programmatically at 320/360/390; no physical phone was used.
- **Forced colours** was emulated with Chromium media emulation, not Windows High Contrast on a desktop session.
- **200% zoom** was verified as a 720 CSS-px reflow; browser zoom UI itself was not driven.
- **Print** was checked with print media and PDF output, not a physical printer.
- **Cloud sync/D1** behavior was not re-exercised in this redesign; its client code and tests are unchanged. Local export/import/merge/reset remains covered by the existing suite.
- **User validation** has not happened. This is a design review with measured evidence, not usability testing with learners.
- The content bank is large; the exam-results review can still be long by design because it lists every missed question.

---

## 8. Acceptance checklist

- [x] Five or fewer primary destinations; all visible at 320px.
- [x] Active destination uses fill, border, weight, and `aria-current`, not colour alone.
- [x] Every former destination is reachable under Study or Home.
- [x] Next action is in the first viewport at 320/390/768/1024/1280/1440.
- [x] Readiness and coverage are separate and explained.
- [x] Weak-skill actions open the relevant filtered practice set.
- [x] Practice shows active filters, result count, set length, and Clear all.
- [x] Default practice set is bounded at 20; All 450 is explicit.
- [x] Feedback keeps the question visible, labels answers with icon/text/border, and moves focus to the feedback heading.
- [x] Next/See summary is sticky on mobile after submission.
- [x] Exam answers/flags/current item persist; deadline is absolute; resume is tested by the existing suite.
- [x] Finish exam confirms unanswered questions; abandon confirms.
- [x] Exam map distinguishes unanswered, answered, current, flagged with shape + text + label.
- [x] Results has one primary action above the review list.
- [x] Case study has a five-question navigator, answered/current/unanswered states, scenario access, partial answers, and a visible score action.
- [x] Case scoring with unanswered questions confirms; the scored result and Retry/Next actions sit above the scenario.
- [x] Drill distinguishes due material, explains requeue, links readiness back to Home, and puts its primary action above the fold.
- [x] Recall opens its home with due/new counts and a visible Start action, not a due-only dead end.
- [x] Practice feedback provides a persistent “↑ Question” anchor in the sticky action bar after submission.
- [x] Export is labelled, import/merge/reset remain, and clearing browser data is disclosed.
- [x] Both themes use the same component states.
- [x] Browser Back returns to the prior view; hash routes work for all primary transitions and preserve sessions.
- [x] Contrast measured for text, muted, subtle, status, focus, and control boundaries in both themes.
- [x] 320/360/768/1024/1280/1440 checked; 200% reflow proxy checked.
- [x] Keyboard focus visible; target sizes measured.
- [x] Reduced motion, forced colours, and print checked.
- [x] Before/after screenshots captured.
- [x] Known limitations listed above.

**Independent final audit:** a separate UX auditor re-ran the app against the master brief and this evidence at 320/390/1440 in both themes. The progression was **5/10 → 7/10 → 9/10 → 10/10**. The full log is in `design-system/AUDIT-LOG.md`. The final pass verified the recall/drill entry points, the case scoring guard and top result actions, Back/hash preservation, the persistent question anchor, target sizes, contrast, focus, reduced motion, forced colours, print, and 200 passing tests. It reported **no remaining blocker or high-severity defects**.

**Overall self-assessment:** design review complete; measured UI/UX evidence above. User validation pending.
