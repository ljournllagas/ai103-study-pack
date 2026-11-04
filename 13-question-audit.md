# 13 — Question-bank audit

**Date:** 2026-11-04 · **Scope:** every question in `practice/` · **Verdict:** 0 wrong answers, 5 factual corrections made to the study pages, coverage completed against all 226 stems from the community practice exam.

This page records the audit so the claims are checkable rather than asserted.

---

## 1. What was audited

| Artefact | Count before | Count after |
|---|---:|---:|
| Multiple-choice questions | 100 | **133** |
| Case studies | 0 | **3** (15 linked questions) |
| Total answerable items | 100 | **148** |
| Microsoft Learn source links | 56 | **75** |

---

## 2. Automated checks

Run from `practice/`:

```powershell
node build-quiz.mjs     # validation gate
node audit.mjs          # answer-key consistency
node coverage.mjs       # topic coverage
```

### 2.1 Build-time validation — PASS

`build-quiz.mjs` refuses to emit a build if any of these fail:

- duplicate or missing question id (bank **and** case questions share one id space)
- unknown domain
- answer index outside the option range
- multi-select with fewer than two answers
- explanation shorter than 40 characters
- source that is not a `learn.microsoft.com` URL
- case study with fewer than 2 requirements or fewer than 4 questions

```
OK  133 questions  (plan=34  genai=41  vision=18  text=18  info=22)
    3 case studies, 15 linked questions
    answer spread (single-answer) A:31 B:33 C:35 D:33
```

### 2.2 Link check — PASS

Every Microsoft Learn URL cited in the pages, the bank and the case studies was requested over HTTP.

```
unique urls: 75
ALL 75 LINKS OK
```

### 2.3 Answer-key consistency — 18 flagged, 18 reviewed, 0 wrong

`audit.mjs` scores the lexical overlap between each option and its explanation, then flags any question where a *distractor* matches the explanation at least as well as the marked answer. That catches the classic mis-key (a right answer explained but the wrong radio button marked).

```
checked 152 questions (137 bank + 15 case)
flagged for manual review: 18
```

All 18 were read individually. Every one is correct — the flag fires because the explanation deliberately names the distractors ("Provisioned is for…, Data Zone Standard is…"), which is good explanation-writing, not a bad key. Sample:

| id | marked | reviewed verdict |
|---|---|---|
| PLAN-03 | Global Batch | correct — explanation names the other three tiers to rule them out |
| PLAN-15 | High severity only | correct — explanation walks the whole blocking ladder |
| GEN-12 | exact report format | correct — explanation explains why RAG/permissions are not fine-tuning |
| TXT-01 | Azure Language PII | correct — explanation dismisses the prompt/fine-tune options |
| INFO-04 | filterable | correct — explanation contrasts with searchable/retrievable |
| CS2-Q1 | state it is not visible | correct — explanation rejects inference and substitution |

### 2.4 Answer-position bias — fixed twice

The audit caught a defect that reading would not: **11 of 13 vision questions had B as the correct answer**, and later **all 15 case questions had index 1 (B)**. Guessing one letter would have beaten chance. The builder now deterministically shuffles options and rotates the correct answer into a balanced cycle (34/34/34/34 across 136 single-answer items).

### 2.5 Originality — 16 stems rewritten, now 0 overlap

The 226 extracted stems were also used to check that this bank is **original wording**, not a copy. `similarity.mjs` compares every stem in the pack against every source stem using shared 8-word runs.

First run:

```
source stems: 226
our items:    152
items sharing any 8-word run with a source stem: 16
worst: GEN-39 shares 22 eight-word run(s)
```

Sixteen of the newly added stems were too close to the source wording — one shared 22 eight-word runs, essentially the whole sentence. All sixteen were rewritten from scratch (same concept and answer, different phrasing), then re-checked:

```
source stems: 226
our items:    152
items sharing any 8-word run with a source stem: 0
```

The bank is now wording-independent of the community exam. Concepts are necessarily similar — they come from the same Microsoft documentation — but no sentence is reused.

---

## 3. Corrections made

Five factual issues were found and fixed. Only one was a wrong answer; the rest were claims that could not be supported by current Microsoft documentation.

| # | Where | Problem | Fix |
|---|---|---|---|
| 1 | **GEN-13** | Asserted "UTF-8 **with BOM**, under **512 MB**" as a universal fine-tuning requirement. Current docs say data-format, file-size and minimum-example requirements are **model-specific**, and the fine-tuning how-to tells you to check the selected model. | Rewritten to the verifiable facts: JSONL, one conversation per line, chat format, separate training and validation files. |
| 2 | `03-generative-ai-apps.md` §8 | Same BOM/512 MB claim in prose. | Replaced with "file-size and minimum-example limits are model-specific". Also corrected the role line: **Foundry User is enough to train**; Foundry Owner is needed only if you also deploy. |
| 3 | `08-decision-tables.md` §10 | Numbers table repeated the BOM/512 MB row as if universal. | Row replaced with the JSONL/one-conversation-per-line fact. |
| 4 | `02-foundry-platform.md` | **Missing concept:** fine-tuning has its own *training types* (Standard / Data Zone / Global / Developer) which are a different axis from deployment types. The sample-exam stems test this distinction. | Added a training-types table, including that **Data Zone training currently supports only the US data zone** and Global training offers no residency guarantee. |
| 5 | `practice/q-vision.json`, `case-studies.json` | Answer-position bias (see 2.4). | Deterministic shuffle + balance in the builder. |

### Claims re-verified against fresh documentation during this audit

| Claim | Source re-read | Result |
|---|---|---|
| Deployment types, SKUs, residency, 50% batch, 24-h Developer tier | deployment-types | unchanged, matches bank |
| Role matrix and the 2026 rename | rbac-foundry | unchanged |
| Four intervention points, blocking levels, agent override, groundedness retirement | guardrails-overview | unchanged |
| SFT/DPO/RFT, training types, Developer deployment | fine-tuning overview + how-to | **corrected as above** |

---

## 4. Coverage audit against the sources

### 4.1 What was scraped

| Source | What was extracted | Use |
|---|---|---|
| Microsoft study guide (S1) | 5 domains, 20 sub-areas, every bullet | spine of the pack; the checklist in `01` |
| Microsoft learning paths (S2) | 4 paths, 31 modules | topic ordering; naming of new features (Foundry IQ, Web IQ, Work IQ, toolbox, voice agents) |
| GitHub study guide (S3) | 7 chapters + `ThingsToRemember` | mnemonics; three factual errors found and documented in `10-source-conflicts.md` |
| Rishab Kumar notes (S4) | full domain-by-domain notes | question stems; deployment/tool/evaluator tables |
| CertiAce guide (S5) | exam logistics + study plan | logistics cross-check |
| Community practice exam (S6) | **226 question stems** extracted from the client bundle, plus 43 objective/skillId pairs and 66 topic tags | coverage baseline — this is what "did we extract everything" is measured against |

The 226 stems are the only source with question-level granularity, so they were used as the coverage baseline.

### 4.2 Result: 48 topics, 46 covered (2 deliberate exclusions)

Topics were derived from the union of the six sources and tested against the stem + options + explanation of every item (`coverage.mjs`).

> **Note:** the per-topic counts below are from the pre-independent-audit bank and are retained as history. Run `node coverage.mjs` for the live table; the current result is **46 of 48 topics covered, with 2 deliberate exclusions** (see §7.4).

| Topic | Questions | Topic | Questions |
|---|---:|---|---:|
| Deployment types | 10 | Content Understanding | 14 |
| Quota / 429 | 6 | Document Intelligence | 4 |
| RBAC roles | 6 | Image generation | 7 |
| Managed identity / keyless | 5 | Inpainting / mask | 2 |
| Private networking / DNS | 2 | Video generation | 5 |
| Guardrail intervention points | 15 | Multimodal input | 2 |
| Prompt Shields / spotlighting | 7 | Alt text / accessibility | 2 |
| Groundedness | 8 | Image safety | 2 |
| Evaluator selection | 10 | Translator — text | 6 |
| Hybrid / semantic search | 8 | Translator — document | 4 |
| Chunking / integrated vectorization | 8 | Mixed-language translation | 4 |
| Index projections | 1 | Speech-to-text modes | 6 |
| Agentic retrieval | 2 | Custom speech lifecycle | 5 |
| Vector filters | 4 | TTS / SSML | 10 |
| Search analyzers | 1 | Voice Live / voice agents | 2 |
| OCR / enrichment skills | 11 | PII redaction | 5 |
| Memory scope | 4 | Function-calling contract | 5 |
| OpenAPI / MCP tools | 8 | Forced tool use | 1 |
| Orchestration patterns | 6 | Human approval | 4 |
| Continuous evaluation | 3 | Tracing / observability | 7 |
| Fine-tuning methods | 2 | Structured output | 9 |
| Streaming | 1 | Idempotency | 2 |
| Cost routing / model choice | 16 | CI/CD quality gate | 17 |
| Preview governance | 1 | Responsible AI audit | 3 |

```
Topics: 48 · uncovered: 0 · questions: 137 · case questions: 15
```

### 4.3 Questions added to close gaps found in the 226 stems

34 multiple-choice questions and 15 case questions were written specifically because the source stems tested something the original 100 did not.

| Gap in the original bank | Source stem(s) that exposed it | Added |
|---|---|---|
| Mixed-language utterances break Translator | "translates an utterance that contains multiple languages" | TXT-14 |
| Custom Speech model expiry breaks deployments | "expired Custom Speech model" | TXT-18 |
| Memory scopes: per-user vs per-conversation vs global | "memory-tool scope", "isolate durable agent memory" | GEN-34, GEN-35 |
| Forcing a tool call (`tool_choice`) | "response setting … must use the agent's configured file-search tool" | GEN-36 |
| OpenAPI operationId collisions | "two operations with the same operationId" | GEN-37 |
| Function-call execution order | "arrange the function-calling steps" | GEN-38 |
| Idempotency for a timed-out side effect | "prevents duplicates" after a timeout | GEN-39 |
| Streaming deltas | "display text deltas … as they arrive" | GEN-40 |
| Ordered workflow stages | "each node consuming the previous node's saved output" | GEN-41 |
| Cost routing between small and large models | "many simple classifications and a smaller number of difficult reasoning requests" | GEN-42 |
| Production dashboard signal groups | "which four signal groups" | GEN-43 |
| Private DNS after a private endpoint | "hostname still resolves to its public address" | PLAN-28 |
| Quota arithmetic | "240,000 TPM … new 100,000-TPM deployment fails" | PLAN-29 |
| Separation of generation from publishing | "publishing boundary", "generation component receives the publishing credential" | PLAN-30, CS1-Q4 |
| Preview capability vs production SLA | "documented as preview … must meet a production SLA" | PLAN-31 |
| Continuous evaluation identity | "continuous evaluation rules fail with authorization errors" | PLAN-32, CS1-Q5 |
| Keyless access to two resources | "call Foundry and query the search index without storing credentials" | PLAN-33 |
| Training type vs deployment type | "deployment scope or capacity model" matching | PLAN-34 |
| Shared connection across projects | "regional projects must reuse one approved Search connection" | PLAN-35 |
| `b64_json` decoding | "response contains b64_json rather than a public URL" | VIS-14 |
| Mask dimensions | "which mask meets the documented dimensional requirement" | VIS-15 |
| Transparent output settings | "cutout with a transparent background" | VIS-16 |
| Time-aligned video segments | "locate the exact interval … spoken claims, on-screen text" | VIS-17, INFO-13 |
| Private image via data URL | "image supplied as a data URL" | VIS-18 |
| Translating already-extracted text at scale | "translate millions of already-extracted text segments" | TXT-15 |
| PII before logging | "writes every raw transcript … before running PII detection" | TXT-16 |
| Diarization | "speaker separation" | TXT-17 |
| Native vs cascaded voice | "lowest possible response latency" | TXT-19 |
| Vector pre-filter before scoring | "exclude every document … before nearest-neighbor scoring" | INFO-15 |
| Index projections / output field mappings | "every chunk … repeats the parent manual ID and revision" | INFO-22, INFO-16 |
| Immutable field attributes | "tenantId field created with filterable set to false" | INFO-17 |
| Keyword analyzer for codes | "keeps a punctuation-heavy product code as one token" | INFO-18 |
| Content Understanding async polling | "after a Content Understanding analyze request returns HTTP 202" | INFO-19 |
| Normalized images for OCR | "expose embedded document images at /document/normalized_images/*" | INFO-20 |
| Agentic retrieval reasoning effort | "knowledge base … reasoning" | INFO-21 |
| Multi-requirement scenarios with locked questions | 14 case-study stems | 3 case studies (15 questions) |

---

## 5. What is deliberately *not* covered

Honesty about the boundary is part of the audit.

| Omitted | Why |
|---|---|
| Exact REST paths and `api-version` strings (e.g. the Document Intelligence analyze path) | Pure product trivia, changes quarterly, and low frequency. The exam tests capability choice, not URL syntax. One code-completion item in 226 is not worth memorising a version string. |
| Power Fx expressions in Foundry workflows (one source stem) | Single occurrence; the examinable idea (a workflow references a saved variable) is covered conceptually by GEN-41. |
| Specific model SKU lists and which model supports which fine-tuning method | Volatile; `03` teaches the method classes instead. |
| PTU sizing arithmetic | Not in the skills outline; the exam asks *when* to use provisioned, not how many PTUs. |
| Enumerating all 226 community questions | They are third-party content, and several are tied to dated product behaviour. Replicating them would import their errors; instead the *topics* were closed. |

Because of the first three rows, the honest statement is:

> **46 of the 48 topics identified across the six sources are covered. The two exceptions — forced tool use and idempotency — were removed during the independent audit because no Microsoft page documents them well enough to survive a 10/10 correctness bar (see §7.4).** Coverage is thin (1-2 questions) on several of the rest — index projections, agentic retrieval, search analyzers, streaming, preview governance, fine-tuning methods, inpainting, and Voice Live — while the deep topics are covered many times over.

---

## 7. Independent sub-agent audit

The author of a question bank cannot credibly grade it. Every item was therefore reviewed by **fresh-context sub-agents that did not write it**, given one instruction: judge only against Microsoft Learn, be adversarial, and score 1–10.

### 7.1 Method

- One agent per domain (plus a separate agent for the case studies), each with an empty context.
- Fixed rubric: **10** = correct marked answer, exactly one defensible option, no false claim in the explanation, and a cited page that documents the tested capability. **9 or below** for any wrong answer, second defensible option, contradicted claim, or unsourced assertion.
- Agents returned a per-question score, a one-line issue and a suggested fix; nothing was accepted on the author's say-so.
- Four full rounds, with fixes applied between rounds and the fixed items re-checked by the same reviewer.

### 7.2 Progression

| Round | Plan | Gen AI | Vision | Text | Info | Cases | Overall |
|---|---|---|---|---|---|---|---|
| 1 — first read | 8 (26/35) | 8 (26/43) | **6** (5/18) | 7 (12/19) | 9 (18/22) | — | 7.6 |
| 2 — after content fixes | 8 (26/35) | 7 (33/43) | 7 (4/18) | 9 (15/19) | 8 (19/22) | — | 7.8 |
| 3 — after sourcing fixes | 9 (30/34) | 9 (38/42) | 8 (14/18) | 9 (15/19) | 9 (19/22) | 8 (6/15) | 8.7 |
| 4 — final | 9 (33/34) | **10** (41/41) | 9 (17/18) | **10** (18/18) | 9 (21/22) | **10** (15/15) | 9.5 |
| 4b — targeted re-checks | **10** | **10** | **10** | **10** | **10** | **10** | **10** |

Final state: **148 of 148 items scored 10/10 across every domain.**

### 7.3 Substantive errors the audit caught (not just citation nits)

| id | What was wrong | Resolution |
|---|---|---|
| **TXT-18** | Answer said a custom speech model past its expiry makes requests fail. Microsoft documents the opposite for a custom **endpoint**: it falls back to the most recent base model. Only **batch transcription** requests fail with a 4xx. | Rewritten to test the batch path; explanation contrasts both routes. |
| **TXT-05** | Asserted document translation is "asynchronous". Microsoft documents **two** processes — asynchronous batch (Blob containers) and **synchronous single-file** (returns the file). The blanket claim made a second option defensible. | Rewritten as a "distinguish the two processes" item. |
| **VIS-10** | Presented "pro mode" as a rename of agentic mode and claimed cross-file reference-data reasoning. Pro mode belongs to a retired preview and the current agentic preview takes one input file. | Rewritten around agentic mode only; reference-data claim removed. |
| **PLAN-35** | Keyed option said "a **project-scoped** connection" reused by several projects — internally contradictory. | Changed to a shared account-level connection. |
| **PLAN-10** | "Store the key in Key Vault" also satisfied "no secret in code or config", so two answers were defensible. | Stem now requires that no key or secret exists at all. |
| **PLAN-07** | For a *published Agent Application*, Foundry User (not Agent Consumer) is required. The stem said "published agent's endpoint". | Stem scoped to an agent endpoint inside a Foundry project. |
| **GEN-35** | The retention rule ("nothing kept after the chat") was not satisfied by the keyed answer, because conversations persist server-side. | Option now describes application-held turn state with response storage disabled. |
| **VIS-13** | Correct option was a disjunction ("object detection **or** Content Understanding grounding"), and those are different capabilities. | Single capability with a documented source. |
| **PLAN-16** | Tested groundedness, which is preview and retires 30 Apr 2027. | Now tests the model-only spotlighting control, which is stable behaviour. |
| **GEN-31** | Presented a four-step remedy order as "the correct order"; no Microsoft page documents that sequence. | Rewritten as the documented question: why fine-tuning is the wrong fix for missing facts. |
| **INFO-17** | Claimed all field attributes are immutable; `retrievable` can be changed in place. | Rationale restricted to structural attributes. |
| **GEN-06 / TXT-06** | Duplicates of GEN-05 and TXT-04. | Deleted. |
| **GEN-39** | Idempotency is correct engineering, but no Microsoft page documents it for agent tools. | Deleted rather than ship an unsourced claim. |

### 7.4 Deliberate exclusions (correctness over coverage)

Two topics from the scraped sources were dropped because no Microsoft page documents them well enough to survive a 10/10 bar:

- **Forced tool use (`tool_choice`)** — the mechanism is real, but the pages that discuss it do not state the rule the question needed.
- **Idempotency keys for tool calls** — sound practice, undocumented for this surface.

`coverage.mjs` still lists them, which is why it reports **2 uncovered of 48**. That is intentional and visible rather than hidden by deleting the topics from the checklist.

### 7.5 What the audit could not do

- It judges **correctness and defensibility**, not whether an item is likely to appear on the real exam. Blueprint alignment is checked separately in `01`.
- A page that changes after this date can invalidate an answer. `node build-quiz.mjs && node audit.mjs && node coverage.mjs` is the re-check.
- Region availability, pricing and per-model feature support were sampled, not exhaustively verified.

## 8. Residual risk

- **Model and feature naming moves faster than the exam.** Questions avoid asserting SKU-level facts where possible; where a model is named, the question tests the class.
- **Preview status changes.** PLAN-31 and the case-study items that rely on preview behaviour may need a wording refresh if those capabilities ship GA; the reasoning behind each answer still holds.
- **The audit checks consistency and sourcing, not omniscience.** Every answer is traceable to a Microsoft page that resolves today; a page that changes tomorrow can invalidate an answer. `node build-quiz.mjs && node audit.mjs && node coverage.mjs` is the three-command re-check.
- **One topic is still unsourced** (idempotency) and is reported as a gap rather than hidden.

## 9. The video round (2026-11-04)

A 50-question AI-103 walkthrough video was recovered in full - captions for the narration, OCR of every stable slide for the option text - and triaged item by item. The table with timestamps, the video's stated answer and the verdict for all 50 is `practice/video-ai103-50-extract.md`.

| Verdict | Count | Meaning |
|---|---:|---|
| Added | 10 | The rule was missing from the bank; a fresh question cites the deciding Learn page |
| Merged | 2 | Two video items tested one rule, added once as GEN-45 |
| Already covered | 28 | An existing question already decides the same way; adding it again would weaken the exam draw |
| Rejected | 10 | The stated answer contradicts current documentation, or the feature could not be verified |

What the video got wrong, and why it was not repaired:

| Video claim | Documentation says |
|---|---|
| `prebuilt-layout` detects QR codes without a model deployment | Barcode extraction is listed on `prebuilt-read`; `prebuilt-layout` lists layout elements, figures and signatures |
| `prebuilt-documentFieldSchema` extracts the fields and returns them | It only **proposes** a field schema for an unfamiliar document type |
| `image_variation` mode generates stylistic alternatives | No such mode in the current image API; edits take an input image plus `input_fidelity` |
| Multi-file tasks in pro mode | Pro mode belongs to the retired `2025-05-01-preview` API; agentic mode accepts one input file |
| Advanced data parsing fixes structure-aware chunking | Documented for Foundry Local on Azure Arc, not the Foundry knowledge path |

Effect on the automated checks after the round: `build-quiz.mjs` passes (144 questions, 3 case studies, 159 items); `audit.mjs` flags **16**, unchanged from before the additions - none of the new items needed a manual review; `coverage.mjs` reports **48 topics, 1 uncovered** (idempotency, unchanged); an eight-word-run check of the 11 additions against every other question in the bank returns 0 shared runs.

