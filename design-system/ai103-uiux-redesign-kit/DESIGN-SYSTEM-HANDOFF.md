# AI-103 Study Desk --- Design System & UX Handoff Guide

Version: 1.0\
Purpose: Practical design and implementation guide for refining the
existing AI-103 certification preparation application.

## 1. Product experience principle

The product should feel like a calm, reliable study desk. The interface
should reduce cognitive load, make progress understandable, and help
learners take the next useful action. It should not behave like a game
or engagement-optimised consumer app.

**Experience promise:** At any point, learners can understand where they
are, what they have learned, what needs attention, and what to do
next---without losing their work.

## 2. Design principles

### 2.1 Clarity before density

Show the information needed for the current task first. Supporting
metrics and tools should remain available but not compete with the main
action.

### 2.2 Feedback that teaches

Answer feedback must preserve question context and explain the
reasoning. Correctness is communicated with an icon, text label, and
styling---not colour alone.

### 2.3 Trust and recoverability

Progress is honest and explainable. Local persistence, export/import,
sync status, and destructive actions are transparent. An interrupted
exam must not silently disappear.

## 3. Recommended information architecture

Start with five primary destinations, subject to verification against
the current product:

  -----------------------------------------------------------------------
  Destination             Responsibility          Secondary areas
  ----------------------- ----------------------- -----------------------
  Home                    Progress, readiness,    Domain coverage, weak
                          next action             skills, activity, data
                                                  status

  Practice                Learn from individual   Filters, mistakes,
                          questions               notes, explanations

  Exam                    Timed simulation        Active attempt,
                                                  navigator, results,
                                                  review

  Case Study              Scenario-based          Case switcher,
                          rehearsal               requirements, linked
                                                  questions

  Study                   Retention and learning  Drill, reading, cheat
                          resources               sheets, hands-on labs
  -----------------------------------------------------------------------

Do not remove a feature to achieve this structure. Group it under a
clearer destination. If the current implementation's usage patterns
support another structure, document the reason.

## 4. Layout and spacing

Use a 4px base unit. Prefer multiples of 4px.

  Token        Value Typical use
  ---------- ------- ----------------------------
  space-1        4px Icon/text gap
  space-2        8px Tight control gap
  space-3       12px Compact component padding
  space-4       16px Standard component padding
  space-5       20px Card padding
  space-6       24px Section gap
  space-8       32px Major section separation
  space-10      40px Page rhythm
  space-12      48px Large separation

Recommended content widths: - Long-form question reading: 720--820px. -
General dashboard content: 1100--1200px. - Main reading measure:
approximately 65--85 characters per line. - Avoid stretching long
question text across a full ultrawide viewport.

Breakpoints and behaviour: - 320--359px: single-column; compact header;
no multi-column data tables. - 360--767px: mobile layout; stack cards;
use compact navigation; sticky primary action only when it does not
cover content. - 768--1023px: tablet; two columns only for short,
independent panels. - 1024--1279px: desktop; primary content plus
optional supporting sidebar. - 1280px+: wider dashboard grid; preserve
readable content measure rather than expanding text lines.

## 5. Typography

Use a system stack only:
`system-ui, -apple-system, "Segoe UI", sans-serif`

  Role                                           Size   Line height     Weight
  --------------- ----------------------------------- ------------- ----------
  Page title                                 28--32px           1.2        700
  Section title                              18--20px           1.3   650--700
  Question stem     19--20px desktop; 17--18px mobile      1.5--1.6   500--600
  Option text                                15--16px    1.45--1.55   400--500
  Explanation                                15--16px           1.6        400
  Body                                       14--16px           1.5        400
  Label                                      12--13px           1.4        600
  Metadata                                   11--12px           1.4        500
  Numeric KPI                                24--30px           1.2        700

Use tabular numerals for timers, scores, percentages, and counts. Avoid
using small metadata typography for essential instructions.

## 6. Semantic colour guidance

Use the supplied `design-tokens.css` as a starter, not as a claim of
verified contrast. The final implementation must measure every actual
foreground/background pair, including hover, selected, disabled,
success, danger, warning, borders, and focus states.

Rules: - Background and surface should be distinguishable without
excessive contrast. - Text should carry hierarchy; don't rely on colour
alone. - Accent colour is for primary actions, selected navigation,
links, and meaningful focus---not decoration on every card. - Success
and danger colours must be paired with words/icons. - Disabled controls
must remain legible enough to understand why an action is unavailable. -
Focus rings must be visible in both themes and against adjacent
surfaces. - Forced-colours mode must retain borders, outlines, and state
labels.

## 7. Component specifications

### 7.1 App shell and navigation

-   One clear page title per screen.
-   Active destination has a filled/outlined state plus accessible
    current-page semantics.
-   Keep secondary settings and data utilities out of primary
    navigation.
-   On mobile, navigation must remain reachable without pushing the main
    task far below the fold.
-   A live exam must never be abandoned by a navigation click without an
    explicit, informative guard.

### 7.2 Cards and panels

Use three levels: 1. Page background 2. Primary content surface 3.
Nested surface for grouped details

Do not put a border around every paragraph or every small metadata
group. Reserve strong borders for interactive controls, state panels,
and meaningful grouping.

### 7.3 Buttons

-   Primary: one per main task region where possible.
-   Secondary: alternate safe action.
-   Ghost/text: low-emphasis navigation or utility action.
-   Destructive: visually distinct and always paired with clear wording.
-   Icon-only: accessible name and adequate target size.
-   Disabled: explain the condition nearby when it isn't self-evident.

### 7.4 Chips and filters

-   Distinguish selected, unselected, disabled, and count states.
-   Long domain names must wrap or use a compact select; never force
    horizontal page scrolling.
-   Show active-filter summary, result count, and Clear all.
-   Don't use a row of many chips as the only way to navigate a large
    taxonomy.

### 7.5 Question option

Required states: - Rest - Hover - Focus-visible - Selected - Correct -
Incorrect - Correct answer not selected - Disabled

Use letter/checkbox affordance, border, and a text status. In
multi-select, make it obvious whether the instruction is "Select one" or
"Choose all that apply." Ensure the entire row is keyboard operable.

### 7.6 Feedback panel

Order: 1. Outcome label and icon 2. Correct answer 3. Explanation 4.
Source 5. Optional note 6. Secondary learning actions 7. Primary Next
action

Keep the question visible or provide a clear anchor back to it. On
submit, focus the feedback heading and announce outcome through a polite
live region. Do not unexpectedly move focus to the bottom of the page.

### 7.7 Progress and readiness

-   Label the metric and explain its calculation.
-   Separate coverage from mastery/readiness.
-   Use text values alongside bars.
-   Do not imply a predicted exam score unless the product has a
    validated model and the product scope permits it.
-   Ensure bars remain understandable in grayscale and forced-colours
    mode.

### 7.8 Exam timer and question navigator

-   Timer must be readable but subordinate to question content.
-   Provide normal, warning, critical, and expired states with
    labels/icons.
-   Do not announce every second; announce meaningful milestones.
-   Navigator states must distinguish current, answered, unanswered,
    flagged, and flagged-current without colour alone.
-   Use touch targets that are comfortable on mobile.
-   Provide a legend and a concise status summary.

### 7.9 Case-study navigator

-   Keep the scenario and requirements accessible.
-   Provide question anchors or a compact numbered navigator.
-   Mark answered/current/pending with text or symbols.
-   Preserve partial answers.
-   If the scenario can collapse, provide a persistent "Show scenario"
    control and do not hide it by default before the user has reviewed
    it.

### 7.10 Empty, loading, and error states

Every empty state should explain: - What is empty - Why it matters - One
next action

Avoid blame-oriented copy. Provide recovery steps for storage, import,
and sync errors.

## 8. Core interaction patterns

### Submit → feedback → advance

1.  Validate that an answer is selected.
2.  Save the answer.
3.  Render feedback without losing the question.
4.  Announce outcome and correct answer.
5.  Move focus to feedback heading.
6.  Keep the Next action obvious and reachable.
7.  On advance, focus the next question heading and announce its
    position.

### Exam interruption

1.  Persist answer/flag/current item changes.
2.  Persist the absolute deadline, not merely remaining seconds.
3.  Restore the attempt on reload if it is still valid.
4.  Explain remaining time and restored state.
5.  Confirm before abandoning or replacing the attempt.
6.  Handle expiry deterministically.

### Import/export/reset

-   Explain which data is included.
-   Validate imported data before mutating current data.
-   Distinguish replace from merge.
-   Report success and errors in plain language.
-   Confirm reset and state what cannot be recovered.
-   Keep export discoverable.

### Synchronization, if present

-   Clearly identify local-only, pending, synced, and error states.
-   Explain which fields leave the device.
-   Make conflict resolution understandable.
-   Preserve a local-first path when offline.
-   Do not label a local save as a cloud backup.

## 9. Accessibility acceptance criteria

Target WCAG 2.2 AA and test, rather than assume: - Text contrast at
least 4.5:1 for normal text. - Large text contrast at least 3:1. -
Meaningful UI boundaries and focus indicators meet applicable 3:1
contrast requirements. - Full keyboard operation for all core
workflows. - Logical focus order and visible focus. - Correct names,
roles, values, and labels. - Result, save, import, reset, timer
milestone, and navigation announcements. - No colour-only status. -
Reflow at 320px and 360px. - 200% zoom without clipping or horizontal
page scrolling. - Reduced motion. - Forced-colours mode. - Useful print
output. - Touch targets preferably 44×44px for primary actions.

## 10. Responsive and content stress tests

Test actual longest content, not placeholder text: - Longest question
stem - Longest answer option - Longest explanation - Long personal
note - Long domain and skill labels - Case scenario plus all
requirements - Full exam navigator - Results with all domain breakdowns

Verify no clipping, overflow, awkward wrapping, or hidden primary
actions.

## 11. UX scorecard for release

Score each area from 1--10 only after testing:

  -----------------------------------------------------------------------
  Area                                Evidence required
  ----------------------------------- -----------------------------------
  Navigation                          User can locate each major task
                                      quickly

  Dashboard                           User understands readiness,
                                      coverage, and next action

  Practice                            Learner can answer, understand
                                      feedback, note, and advance

  Exam                                No silent loss; timer and navigator
                                      states are clear

  Case study                          Scenario context and five linked
                                      questions are navigable

  Drill                               Due vs new material is unambiguous

  Data trust                          Local save, export/import, reset,
                                      and sync are understandable

  Visual consistency                  Tokens and components are
                                      consistent across themes

  Accessibility                       Contrast, keyboard, screen reader,
                                      zoom, reduced motion tested

  Responsive                          320--1440px tested in both themes
  -----------------------------------------------------------------------

A 10/10 is not a visual opinion. It requires successful task-based
validation, accessibility checks, and no unresolved high-severity
defects. If user testing has not happened, report "design review
complete; user validation pending."

## 12. Test scenarios

At minimum, test these journeys: 1. New learner opens Home and finds the
best first action. 2. Learner filters by a weak skill, answers
incorrectly, understands the explanation, adds a note, and advances. 3.
Learner starts an exam, answers, flags, reloads, and resumes with the
correct remaining time. 4. Learner attempts to leave an active exam and
understands the consequences. 5. Learner completes a case study using
the question navigator. 6. Learner starts a drill, misses an item, and
understands when it will reappear. 7. Learner exports progress, imports
it on another browser, and verifies counts. 8. Learner uses the
application at 360px with keyboard and touch. 9. Learner uses 200% zoom
and Windows forced-colours mode. 10. Learner prints a question,
feedback, results, and mistakes notebook.

## 13. Release checklist

-   [ ] Current application and data model inspected.
-   [ ] Old brief conflicts identified and resolved against current
    source.
-   [ ] No feature or scoring behaviour accidentally removed.
-   [ ] Navigation and information architecture validated.
-   [ ] Dashboard metrics are explained and truthful.
-   [ ] Practice filters show active state and result count.
-   [ ] Feedback is instructional and accessible.
-   [ ] Exam autosave, resume, deadline, and abandonment guard tested.
-   [ ] Case-study navigation tested.
-   [ ] Drill due/new distinction tested.
-   [ ] Export/import/merge/reset tested.
-   [ ] Sync disclosure and conflict handling tested if applicable.
-   [ ] Both themes checked.
-   [ ] Contrast measured.
-   [ ] Keyboard and screen reader tested.
-   [ ] 320px/360px/768px/1024px/1280px/1440px checked.
-   [ ] 200% zoom checked.
-   [ ] Reduced motion and forced colours checked.
-   [ ] Print output checked.
-   [ ] Before/after screenshots captured.
-   [ ] Known limitations and unverified items documented.
