# AI-103 Study Desk --- UX Acceptance Checklist

Use this as a release gate. Mark each item only after testing the actual
application.

## Navigation and orientation

-   [ ] Five or fewer primary destinations, or documented evidence for
    the chosen alternative.
-   [ ] Active destination is obvious in both themes and not
    colour-only.
-   [ ] User can reach every existing feature without losing access.
-   [ ] Active exam navigation is guarded against accidental
    abandonment.

## Dashboard

-   [ ] Readiness and content coverage are separate and explained.
-   [ ] Metrics match the authoritative content inventory.
-   [ ] Recommended next action is visible without scrolling on common
    desktop sizes.
-   [ ] Weak-skill actions open the relevant practice set.
-   [ ] First-use and no-data states have a useful next action.
-   [ ] Local-save and backup status are understandable.

## Practice

-   [ ] Active filters and result count are visible.
-   [ ] Clear-all works.
-   [ ] Long stems and options wrap without clipping.
-   [ ] Single-select and multi-select behave correctly.
-   [ ] Feedback preserves question context.
-   [ ] Correct/incorrect status uses icon, label, and styling.
-   [ ] Focus moves to feedback heading after submit.
-   [ ] Next action is reachable on mobile.
-   [ ] Notes, source links, and optional actions work.

## Exam

-   [ ] Answers and flags persist at safe points.
-   [ ] Deadline is absolute and survives reload.
-   [ ] Interrupted attempt resumes with correct remaining time.
-   [ ] Expired attempt is handled deterministically.
-   [ ] Abandon/restart requires clear confirmation.
-   [ ] Navigator distinguishes all states without colour alone.
-   [ ] Timer warnings are understandable and not excessively
    distracting.
-   [ ] Results hierarchy has one primary next action.

## Case study and drill

-   [ ] Scenario and requirements remain accessible.
-   [ ] Case question navigator works by keyboard and touch.
-   [ ] Partial answers are preserved.
-   [ ] Due and new drill material are clearly distinguished.
-   [ ] Miss/requeue timing is explained accurately.

## Accessibility and responsive

-   [ ] Contrast measured for text, muted text, boundaries, status, and
    focus in both themes.
-   [ ] Keyboard-only completion tested.
-   [ ] Screen-reader labels and announcements tested.
-   [ ] 320px and 360px reflow tested.
-   [ ] 768px, 1024px, 1280px, and 1440px tested.
-   [ ] 200% zoom tested.
-   [ ] Reduced motion tested.
-   [ ] Forced-colours mode tested.
-   [ ] Grayscale status recognition tested.
-   [ ] Print output tested.

## Data safety

-   [ ] Export, import, merge, and reset tested.
-   [ ] Invalid import does not corrupt existing progress.
-   [ ] Storage blocked state is explained.
-   [ ] Sync disclosure and conflict handling tested if sync exists.
-   [ ] Offline workflows tested.

## Evidence

-   [ ] Before/after screenshots captured for dashboard, practice, exam,
    case study, drill.
-   [ ] Screenshots captured in dark and light themes.
-   [ ] Test results and unresolved issues documented.
-   [ ] No unverified compliance or "10/10" claim presented as fact.
