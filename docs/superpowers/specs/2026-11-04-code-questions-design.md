# Code-reading questions

**Tier:** Spec-only · **Status:** approved · **Branch:** study-enhancements (from main)

## Purpose

`12-exam-day.md` lists **code comprehension** ("a Python snippet: what is missing?") as an exam archetype, and `09-code-cookbook.md` opens with "the exam shows code and asks what it does or what is missing". The bank has no question containing code, so the learner can read the cookbook but never practise the format. This adds 16 original code-reading questions, the rendering they need, and a way to practise them as a set.

## Requirements

- **R1** Questions may have an optional `code` string and a `lang` string, one of `python`, `json`, `xml`. `build-quiz.mjs` fails validation if `code` is present and empty or not a string, if `lang` is missing or unknown while `code` is present, or if `lang` is present without `code`. The case-study validation loop rejects `code` and `lang`, because the case-study view does not render them. The checks live in `practice/validate-code.mjs`, which exports `validateCode(q, { caseStudy })` returning a list of error strings, and the build calls it for every question.
- **R2** `practice/q-code.json` holds 16 questions with ids `CODE-01` to `CODE-16`, each single-answer with 4 options, passing the existing validation, and each with a `code` block the stem depends on: a learner cannot answer from the stem alone. Each has an evidence quote in `source-evidence.json` that `verify-sources.mjs` finds on its cited page. No stem, option or code block is copied from a practice dump. Code in a question may adapt Microsoft's samples, with different names and values.
- **R3** Adding these questions leaves the option order and answer index of all 144 existing questions and all 15 case-study questions byte-identical. Saved `lastPicked` values and live exam snapshots store option indices, so a shift would silently point at the wrong text. The build skips `code` questions in its main balancing step and balances them on their own seeded sequence, in id order, where each block of four uses every letter once, so later additions anywhere never move any question's options.
- **R4** A `codeBlock(q)` helper renders `<pre class="code" tabindex="0" role="region" aria-label="Code (<lang>)"><code>…</code></pre>` with escaped text when `q.code` exists, and an empty string otherwise. Its font size is `calc(13.5px * var(--ts))`, so it follows Text size. It is not a control, so `Enter` while it is focused does what `Enter` does on the question heading. It appears directly after the question stem in Practice, Exam and Drill, and in `reviewDetails` under the summary. The block scrolls horizontally on narrow screens, without horizontal page scroll at 320 px. It uses a monospace font and existing theme tokens, works in both themes, and wraps when printed.
- **R5** `buildLearnPrompt` adds a `CODE` section with the code before `OPTIONS` when `q.code` exists. `exportMistakes` and `question-bank.md` include it as a fenced block with its `lang`, after the stem and before the options. Practice search also matches text in `q.code`.
- **R6** Practice gains a chip **Code reading (n)**, counting all questions with `code`, which filters to them, combines with the other filters, appears in the active-filter summary as **code reading**, and is cleared by **Clear all**. The no-match message becomes **Nothing in the bank matches the current domain, skill, mistake, guess, code, and search combination.**, because **Code reading** with **My mistakes** can be empty. The filter key is `S.filters.code`, set to `false` in all four `S.filters` object literals.
- **R7** Code questions enter the normal pools: Practice, Drill and the exam draw, at the existing 14 / 17 / 7 / 7 / 6 weights. No other exam rule changes.
- **R8** `README.md`, `13-question-audit.md` and `build-quiz.mjs` output state the new counts: 160 questions, 175 items with case studies, the updated cited-URL count, and the updated answer spread. The audit gets a section naming how these 16 were validated and that they have not been through the 1–10 scoring rounds.
- **R9** An independent reviewer with no part in writing them reads each of the 16 questions against its cited page, and also checks that each cannot be answered from the stem without the code, and that exactly one option is defensible. Any answer key, stem or distractor the page does not support is corrected before merge, and the outcome is summarised in the audit section. `node practice/audit.mjs` runs, and a check confirms no stem, option or code block shares an eight-word run with any other question in the bank.

## The 16 questions

| Id | Domain | Skill | Tests | Source page |
|---|---|---|---|---|
| CODE-01 | plan | Identity | Replacing a stored key with an Entra token provider | foundry/openai/how-to/responses |
| CODE-02 | genai | Responses API | `previous_response_id` chains turns | foundry/openai/how-to/responses |
| CODE-03 | genai | Structured output | Strict mode: all fields must be required | foundry/openai/how-to/structured-outputs |
| CODE-04 | genai | Function calling | The app returns `function_call_output` with `call_id` | foundry/agents/how-to/tools/function-calling |
| CODE-05 | genai | Tools | `mcp_approval_response` in the same conversation | foundry/agents/how-to/tools/model-context-protocol |
| CODE-06 | info | Query modes | `search` plus `vectorQueries` is hybrid | search/hybrid-search-how-to-query |
| CODE-07 | info | Semantic ranker | `search: "*"` applies no semantic ranking | search/semantic-how-to-query-request |
| CODE-08 | info | Vector index | `dimensions` must match the embedding model | search/vector-search-how-to-create-index |
| CODE-09 | info | Indexer mappings | Enriched nodes need `outputFieldMappings` | search/search-indexer-field-mappings |
| CODE-10 | info | Index fields | A security filter field must be `filterable` | search/search-security-trimming-for-azure-search |
| CODE-11 | vision | Inpainting | Mask: fully transparent pixels are edited | foundry/openai/how-to/dall-e |
| CODE-12 | vision | Video generation | Asynchronous job: create, poll, download | foundry/openai/concepts/video-generation |
| CODE-13 | info | Content Understanding | `generate` versus `extract` and `classify` | ai-services/content-understanding/tutorial/create-custom-analyzer |
| CODE-14 | text | Speech to text | `recognize_once` is single-shot | ai-services/speech-service/how-to-recognize-speech |
| CODE-15 | text | Speech synthesis | `prosody rate` versus other SSML elements | ai-services/speech-service/speech-synthesis-markup-voice |
| CODE-16 | info | Integrated vectorization | A vectorizer embeds the query at query time | search/vector-search-how-to-configure-vectorizer |

## Decisions

- A `code` field rather than code inside `stem`: the stem renders as an escaped heading and is searched and truncated, and a separate field keeps formatting intact. (default)
- Balance code questions on their own sequence rather than rebalancing all: it protects saved indices (R3), and gives the code set an exact 4/4/4/4 spread. Found by code review: continuing the main sequence left the code set at 2/5/6/3 and would have moved them on any later addition. (default)
- The code block scrolls horizontally inside itself at narrow widths. This is a deliberate exception to the design system's no-horizontal-scroll rule (§4.4 and §8): code is two-dimensional content, WCAG 1.4.10 exempts it, and wrapping would break Python indentation. The page itself never scrolls horizontally. (default)
- Single-answer only: the point is the format of reading code, and it keeps this content change small. (default)
- 16 questions: one per checklist item in the cookbook's section 14 that the pages can support, plus search and media shapes. Not every item has a page that states it directly. (default)
- All decisions were made by the implementer under the user's standing instruction to auto-accept recommended answers. The spec cleared review at 8/10 with zero blockers in round 1; approval was automatic under that same instruction, so the user has not read it.

## Out of scope

- Ordering (drag and drop) and hot-area questions, which need new interaction types.
- Syntax highlighting. Plain monospace is what the exam interface is closest to, and it needs no new code.
- Code in case studies.
- A separate exam quota for code questions.

## Existing state

Progress and snapshots are unaffected because of R3. Existing progress records keep working, since they key on question ids, and new ids simply start untracked. `Exam readiness` denominators grow with the larger pools, so a learner's readiness percentage may drop slightly on the first load after this ships. Accepted: it reflects a larger bank.

## Implementation notes

**Order and files**

1. `practice/build-quiz.mjs`: validate R1; skip `code` questions in the main balance loop and balance them after the case studies (R3); add the fenced block to `question-bank.md` (R5).
2. `practice/q-code.json` and `practice/source-evidence.json` (R2).
3. `practice/quiz.template.html`: `.code` CSS including print; `codeBlock`; `practiceView`, `examQuestion`, `drillQuestion`, `reviewDetails`, `buildLearnPrompt`, `exportMistakes`, `filteredPool`; the chip in `practiceView`; and a `code` action in the delegated click handler beside `guesses`, which toggles the flag and calls `buildPracticeSet()` (R4–R6).
4. `practice/app.test.mjs`. Run `node practice/build-quiz.mjs` first, because the tests read the built `quiz.html`.
5. `README.md`, `13-question-audit.md` (R8), after the independent read (R9).

**How each R is tested**

- R1: `app.test.mjs` runs a small exported validation function with good and bad shapes. `build-quiz.mjs` exports nothing today, so this check lives in `practice/cards.mjs`'s sibling module `practice/validate-code.mjs`, imported by the build.
- R2: `node practice/verify-sources.mjs` passes with 175 items. `app.test.mjs` asserts 16 questions, ids, 4 options, and non-empty `code`.
- R3: a one-off script compares `options` and `answer` for all existing ids between `main:practice/questions.json` and the new build, and reports zero differences. `app.test.mjs` also pins one existing question's option order.
- R4: `app.test.mjs` asserts `codeBlock` output and escaping, and its presence in each view's HTML. A browser check covers both themes, 320 px width, and keyboard scrolling.
- R5: `app.test.mjs` asserts the prompt section, `question-bank.md` fence, and search match.
- R6: `app.test.mjs` asserts the chip, its count, the combination with a domain, and clearing.
- R7: `app.test.mjs` asserts the exam draw still gives 14/17/7/7/6.
- R8: read by the reviewer of the final diff. R9: the reviewer's report.
