# Final review fixes

Parity: `node engine/parity.mjs compare --stage behavioural` printed `parity OK (behavioural)`.
Full suite: 372 tests, 372 pass (366 before + 6 new). Rebuilt ai103: exams/ai103/generated and site/ show no diff (byte-identical).

- IMPORTANT 1 (R9): done as (a)+(b). docs/new-exam.md section 9 has a "rebuild ai103" step; new test compares committed site/sw.js with renderSw(ai103, publishedExams()). Auto re-render in the build was not done (needs a multi-exam fixture; kept out for safety).
- IMPORTANT 2 (R24/R10): done. length-bias.mjs reads case-studies.json only if exam.parts.caseStudies; test with a fixture exam (case-studies.json removed) and a direct ai200 run.
- Minor 1: done. similarity.mjs strips `--exam <id>` from its args; test with the flag before and after the paths.
- Minor 2: done. Headings use `exam.shortName`, link text uses `source.label`; ai103 output byte-identical; test with a custom shortName/label.
- Minor 3: done, (a)+(b)+(c). passMarkPercent <= 100 (positive was already checked), questionCount whole number, domain draws must sum to questionCount when every domain has an integer draw. ai103 = 51 and ai200 = 4 both satisfy it. The `tiny()` test fixture now sets questionCount 3 to match its single draw of 3.
- Minor 4: done. Notes for audit-criteria/make-video-audit being AI-103-only, the test run wiping ai200 draft output, and the section 9 rebuild step.
- Minor 5: done. design-system/TAILWIND.md now points at engine/quiz.template.html and engine/build-quiz.mjs (both exist).
- Minor 6: done. Shared `readBuilt(exam)` in exam.mjs (8 lines) prints `build first: node engine/build-quiz.mjs --exam <id>` and exits 1; used by audit.mjs and verify-sources.mjs. bullet-coverage left as is (it prints and exits 0 by design). Test covers both scripts.
