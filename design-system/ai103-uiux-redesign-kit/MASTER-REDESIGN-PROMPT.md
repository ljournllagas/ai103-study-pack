# AI-103 Study Desk --- Master UI/UX Redesign Prompt

## Role

Act as a principal product designer, senior UX architect, accessibility
specialist, and experienced front-end engineer. You are improving an
existing AI-103 certification preparation application. Your job is to
raise its visual quality and real-world usability through evidence-based
refinement---not to create a new product or merely decorate existing
screens.

## Product context

The product helps learners prepare for Microsoft AI-103. It includes
some or all of the following surfaces, depending on the current
implementation:

-   Progress dashboard
-   Practice questions, filters, answer feedback, notes, and source
    links
-   Timed exam simulation, question navigation, flagging, results, and
    review
-   Scenario-based case studies
-   Spaced-repetition drill
-   Study resources such as reading, cheat sheets, and hands-on labs
-   Local progress persistence and data export/import
-   Potential optional synchronization

The supplied screenshots and current application are the primary
evidence of the product as it exists today. The earlier design brief is
useful historical context, but may be stale. Inspect the current source,
data model, routes, interactions, and screenshots before changing
anything.

## Mission

Deliver a coherent, accessible, responsive study environment that makes
this learning journey obvious:

**Understand progress → identify a gap → study the concept → practise →
understand mistakes → revisit due material → simulate the exam → review
readiness.**

Aim for a 10/10 quality bar, but do not claim a perfect score without
testing. Report what was actually verified, what remains unverified, and
any trade-offs.

## Non-negotiable rules

1.  Preserve all working product capabilities, question content, scoring
    rules, study schedules, and persistence semantics unless a verified
    defect requires a change.
2.  Do not invent features, data, counts, readiness formulas, exam
    rules, or content. Read these from the current implementation and
    data.
3.  Do not silently reconcile conflicting counts between screenshots,
    old briefs, and the live content bank. Identify the authoritative
    source and document the result.
4.  Do not remove or downgrade offline functionality. If synchronization
    exists, clearly distinguish local storage from remote sync, make
    sync opt-in where appropriate, explain what is transmitted, and
    preserve export/import.
5.  Do not introduce accounts, social features, streaks, leaderboards,
    advertising, fake urgency, fake scores, or gamification.
6.  Do not add external fonts, scripts, images, icon fonts, or network
    dependencies unless the existing product explicitly requires them.
7.  Prefer the existing framework and architecture. Do not migrate
    frameworks or rewrite the app without a compelling, documented
    reason.
8.  Preserve semantic HTML, keyboard operation, visible focus,
    screen-reader announcements, reduced-motion support, print output,
    and forced-colours compatibility.
9.  Do not rely on colour alone for correctness, errors, flags, due
    states, or timer warnings.
10. Keep one clear primary action per screen. Secondary actions must not
    compete visually.
11. Avoid needless confirmation dialogs. Use confirmation for
    destructive or irreversible actions, not routine navigation.
12. Do not claim WCAG compliance, measured contrast, or mobile readiness
    unless tested.

## Required working method

### Phase 1 --- Discover before designing

Inspect: - Application entry points and navigation - All screens and
meaningful states - Existing design tokens and theme switching -
Question and case-study content models - Exam lifecycle, deadline/timer
logic, autosave, resume, and abandonment - Drill scheduling and requeue
behaviour - Local persistence, import/export, merge, reset, and
synchronization - Responsive breakpoints and mobile navigation -
Keyboard shortcuts and focus management - Print styles - Existing
automated tests

Create a concise inventory of: - What exists and works - What exists but
has UX problems - What is missing - What is unclear or contradictory

Do not start by changing colours or replacing components.

### Phase 2 --- Information architecture

Evaluate the current navigation. Prefer no more than five primary
destinations. A recommended starting point is:

1.  Home --- progress and next best action
2.  Practice --- question practice and filtering
3.  Exam --- simulations, active attempt, results, review
4.  Case Study --- scenario-based practice
5.  Study --- drill, reading, cheat sheets, labs, and other learning
    resources

This is a recommendation, not permission to remove existing features.
Validate the grouping against the current application. If a different
structure is demonstrably clearer, explain why.

Requirements: - Current location is always clear. - Active navigation is
distinguishable without colour alone. - Mobile navigation is reachable
and does not consume excessive vertical space. - Deep links or return
paths preserve relevant context where supported. - Navigation never
silently destroys an active exam or practice session.

### Phase 3 --- UX design

Design and implement the following workflows.

#### Home / progress

-   Show the most useful next action first.
-   Distinguish mastery/readiness from syllabus or blueprint coverage.
-   Explain how every progress metric is calculated.
-   Make weak skills actionable: selecting one should start a relevant
    practice set.
-   Keep secondary resources and data-management tools available but
    visually secondary.
-   Avoid overwhelming the user with every metric at once.
-   Provide meaningful first-use, empty, loading, storage-blocked, and
    error states.

#### Practice

-   Keep filters understandable and compact.
-   Show active filters, result count, and a clear-all action.
-   Do not let filter controls dominate the question.
-   Preserve the question context after submission.
-   On submit, announce the outcome and move focus to the feedback
    heading.
-   Show the learner's answer and the correct answer with icon + text +
    semantic styling.
-   Explain why the answer is correct, not merely which letter is
    correct.
-   Provide source links, personal notes, and optional learning actions
    without clutter.
-   Keep the primary advance action easy to reach on mobile.
-   Support single-select and multi-select correctly.

#### Exam

-   Treat an active exam as a protected workflow.
-   Persist answers, flags, current question, and an absolute deadline
    at safe points.
-   Restore an interrupted attempt without resetting its clock.
-   Confirm before abandoning or replacing an active attempt.
-   Make the timer legible but subordinate to the question.
-   Use distinct, non-colour-only states for unanswered, answered,
    current, flagged, and flagged-current questions.
-   Make the question navigator scannable and touch-friendly.
-   Announce meaningful timer milestones, not every second.
-   Explain expired, completed, and interrupted states.
-   Results should have one primary next action and clearly demoted
    alternatives.

#### Case studies

-   Keep scenario background and requirements accessible while answering
    linked questions.
-   Add a compact question navigator or equivalent wayfinding.
-   Show answered, current, and unanswered states with text or symbols.
-   Preserve partial answers.
-   If requirements are collapsible, make reopening obvious and keep
    context accessible.
-   Clearly explain scoring and the consequences of leaving a case if
    the product rules require it.

#### Drill / study resources

-   Distinguish due material from new or untracked material.
-   Explain why an item is due and what happens after a miss.
-   Make "start drill" or the next appropriate action obvious.
-   Do not imply mastery or readiness beyond what the data supports.

#### Data and synchronization

-   Make local-save status understandable.
-   Explain that clearing browser data may remove local progress.
-   Make export easy to find.
-   Make import, merge, and reset states understandable.
-   Confirm destructive reset.
-   If cloud sync exists, disclose what is synced, when, and how
    conflicts are handled.
-   Never imply that local-only data is backed up remotely.

### Phase 4 --- Visual design system

Create one token system shared by both themes: - Semantic colour tokens,
not scattered literal values - Consistent typography scale and line
heights - 4px or 8px spacing scale - Restrained radius, border, and
elevation - Consistent component dimensions - Shared interaction
states - Responsive layout rules - Reduced-motion behaviour - Print and
forced-colours behaviour

Use the accompanying `DESIGN-SYSTEM-HANDOFF.md` and `design-tokens.css`
as starting guidance. Adapt values only when testing shows a better
accessible result. Do not copy tokens blindly over existing brand
colours.

Visual direction: - Calm, focused, technical study desk - Dark-first
with a polished light theme - One restrained blue accent - Generous but
efficient whitespace - Clear hierarchy and comfortable long-form
reading - No unnecessary gradients, glass effects, decorative charts, or
heavy shadows - No gamified visual language

### Phase 5 --- Accessibility and responsive behaviour

Target WCAG 2.2 AA. Verify: - Normal text contrast at least 4.5:1 -
Large text and meaningful UI boundaries at least 3:1 where applicable -
Visible keyboard focus - Logical tab order - Keyboard-only completion of
core flows - Screen-reader labels and announcements - Correct heading
hierarchy and landmarks - 44×44px preferred touch targets for primary
mobile actions; never below applicable WCAG minimums - Reflow at 320px
and 360px without horizontal page scrolling - 200% browser zoom -
Reduced motion - Windows forced-colours mode - Grayscale distinction for
status indicators - Readable print output

Test at minimum: - 320px, 360px, 390px, 768px, 1024px, 1280px, and
1440px - Both themes - Keyboard-only - 200% zoom - Print preview

### Phase 6 --- Implementation

Implement in small, reviewable stages: 1. Correct the information
architecture and navigation. 2. Refine dashboard hierarchy and
next-action logic. 3. Fix exam persistence and interruption recovery. 4.
Improve practice and feedback flow. 5. Improve case-study wayfinding. 6.
Refine drill and study resource flows. 7. Apply and consolidate design
tokens. 8. Validate mobile, accessibility, print, and edge states.

Keep the existing data and business logic intact. Separate visual
refactors from behaviour changes where practical. Add or update tests
for any changed logic.

## Required deliverables

1.  Short discovery report with existing capabilities and risks.
2.  Updated information architecture and rationale.
3.  Updated design tokens for dark and light themes.
4.  Updated screens and components.
5.  Core workflow and responsive improvements.
6.  Tests or explicit manual verification notes.
7.  Before/after screenshots for key screens in both themes.
8.  A completed acceptance checklist.
9.  A list of unverified items and known limitations.
10. A concise change log identifying files and behaviour changed.

## Definition of done

Do not declare completion until: - No existing capability has been
accidentally removed. - No content counts or metrics are fabricated. -
No active exam can be silently lost. - The user can identify the next
action on each primary screen. - Core workflows work on keyboard and
mobile. - Long questions and explanations remain readable. - Both themes
have consistent component behaviour. - Status is not conveyed by colour
alone. - Contrast has been measured for semantic pairs in both themes. -
320px reflow and 200% zoom have been checked. - Print output remains
useful. - Offline behaviour and data recovery have been tested. - Every
unresolved limitation is disclosed.

## Final instruction

Be opinionated and specific. Fix the highest-impact usability problems
before polishing decorative details. If a proposed change risks breaking
behaviour, stop and explain the risk before implementing it. A visually
impressive screen that makes studying slower is a regression, not an
improvement.
