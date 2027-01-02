# 13 — Question-bank audit

**Date:** 2026-11-04 · **Scope:** every question in `practice/` · **Verdict:** 0 wrong answers, 5 factual corrections made to the study pages, coverage completed against all 226 stems from the community practice exam.

This page records the audit so the claims are checkable rather than asserted.

**Current state (2026-12-16):** 463 bank questions + 25 case questions = **488 items**. A fresh independent audit of all 488 items against today's live Microsoft Learn pages passed **488/488** with 0 fail, 0 warn, 0 unsupported answers, 0 ambiguous distractors, 0 misfiled domains and 0 duplicates — see §46. All five exam-alignment criteria pass, and the automated gates are green. The sections below are the historical audit log, kept as it was written at each round.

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

Historical command block: `practice/` was renamed to `engine/`, and the question files now live in `exams/ai103/`; the current commands run from the repository root as `node engine/build-quiz.mjs`, `node engine/audit.mjs`, and `node engine/coverage.mjs`.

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
| 5 | `exams/ai103/q-vision.json`, `case-studies.json` | Answer-position bias (see 2.4). | Deterministic shuffle + balance in the builder. |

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

> **Current coverage: `node engine/coverage.mjs` reports 50 topics, 0 uncovered.** Forced tool use was restored in 14 and idempotency is closed by GEN-136 (42), so the historical 46-of-48 note no longer applies. Coverage on a few topics is still thin (1-2 questions); the topic table is the current source of truth.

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


---

## 10. Per-question source verification (2026-11-04)

Every one of the 159 items (144 bank + 15 case) was read in full, with its options, marked answer and explanation, and checked against the text of the Microsoft Learn page it cites, as downloaded that day. **Result: no answer key was wrong and no key changed, but 14 items had text the source does not support, and 14 cited a page that did not establish the answer. All are corrected below.**

`practice/verify-sources.mjs` makes the sourcing repeatable: it fetches all 81 cited pages and fails if a page is not HTTP 200 or no longer contains that question's quote from `practice/source-evidence.json`. It confirms that the quote is still there. Whether the quote supports the answer is the human judgement recorded here.

### Items with wrong or unsupported text (14)

| Item | Problem | Evidence | Fix |
|---|---|---|---|
| **PLAN-38** | Told an *agent* to annotate without blocking and to use spotlighting. Both are unavailable to agents, and the item contradicted PLAN-16. | Guardrails overview: Annotate and Spotlighting are both marked not applicable to agents | Stem now describes an app calling a model deployment directly |
| **CS2-Q4** | R4 said "the agent" while the answer relies on model-only spotlighting, and the explanation referred to a "summarisation step" this case does not have. | Same table | R4 now says "the assistant"; option and explanation scope spotlighting to model calls |
| **GEN-47** | Said Fabric is not an agent tool, and implied computer use drives the UI itself. | Connections page documents the Microsoft Fabric data agent tool; computer use page: "The tool doesn't directly control a device" | Explanation rewritten |
| **PLAN-36** | Said Contributor grants no blob data access "at all". | Authorize access page: no access through Entra ID, but list-keys allows Shared Key access | Explanation corrected |
| **PLAN-33** | Implied Owner and Search Service Contributor can query but are too broad. Neither can query through roles. | Search RBAC page, summary of permissions | Explanation corrected |
| **PLAN-25** | Said the guardrail PII control can redact. Guardrail actions are annotate or annotate and block. | Guardrails overview, action table | Redaction attributed to Azure Language PII detection |
| **VIS-03** | Said a policy rejection always surfaces as an error rather than an id. | Video page: a job can end as failed with a failure_reason for a content policy violation | Explanation corrected |
| **VIS-10** | Called agentic mode a "chained pipeline", which the page never says. | Agentic mode page | Option and explanation use the page's description |
| **VIS-16** | Limited transparent backgrounds to the gpt-image-1 series. | Image page also names GPT-image-2 | Explanation updated |
| **TXT-15** | Called document translation asynchronous, contradicting TXT-05, and applied per-character pricing to all text translation. | Text translation overview: NMT by characters, LLM by tokens | Explanation corrected |
| **TXT-21** | Gave an unsourced account of what the project property does. | Create project page | Explanation uses the documented statement |
| **INFO-21** | Said medium "expands further", which the page does not state. | Agentic retrieval overview | Explanation corrected |
| **GEN-07** | Did not state the documented parameter limit or its exception. | Reasoning page: models other than GPT-6 Astra don't support temperature or top_p | Explanation made precise |
| **PLAN-37** | Assumed a hosted runner, and did not say why locking the branch fails. | OIDC page | Explanation made precise |

### Sources changed (22)

**The cited page did not establish the answer (14), repointed to one that does:** PLAN-27, PLAN-33, PLAN-35, PLAN-36, GEN-27, GEN-32, GEN-46, VIS-07, VIS-08, CS2-Q1, CS3-Q4, TXT-21, INFO-17, INFO-18.

**The URL redirected (8), updated to its destination:** GEN-12, GEN-14, GEN-23, GEN-24, GEN-26, GEN-41, VIS-11, INFO-05.

### Limits of this verification

- **Basis.** *Direct* means the page states the answer. *Applied* means the page states the principle or control and the scenario answer is reasoned from it, which is normal for scenario questions but is a judgement rather than a quotation. 33 of 159 items are Applied.
- **GEN-37** relies on the OpenAPI specification for operationId uniqueness. The cited page requires an operationId on every operation but does not say it must be unique.
- **INFO-03**: the page requires matching dimensions; the failure behaviour in the explanation is not stated there.
- **VIS-13**: the cited object detection page covers general objects, so scratches would in practice need a custom-trained model. The answer tests the capability, not the product.
- **Why each wrong option is wrong** was checked for accuracy when read, but only the correct answer has a quote.
- **Study pages were not audited this way.** One correction came out of this round: `05`, `07`, `08`, `09`, `10` and the README treated agentic mode as a plain rename of pro mode with multi-file and reference-data support. They now follow the agentic mode page: a successor, not a drop-in replacement, taking one input file. Other claims in those pages were not re-checked.
- **Coming retirements.** Sentiment analysis and opinion mining (TXT-03) retire from Azure Language on 31 March 2029, and groundedness detection in Azure OpenAI (the guardrail control named in PLAN-16) retires on 30 April 2027. Both are still valid against the April 2026 skills list.
- `audit.mjs` now flags 17 rather than 16. The new flag, GEN-47, is a false positive: the corrected explanation names Bing in order to reject it. All 17 were read and none is a wrong key.
- `similarity.mjs` was not re-run because its 226-stem input file is not in the repository. Only PLAN-38's stem and two options changed wording in a way that could matter, and they were written fresh.

### Evidence for every item

| Item | Basis | Cited page | Quote found on the page |
|---|---|---|---|
| PLAN-01 | Direct | `azure/foundry/foundry-models/concepts/deployment-types` | The service processes data only within the Microsoft-specified data zone |
| PLAN-02 | Direct | `azure/foundry/foundry-models/concepts/deployment-types` | Use Provisioned types |
| PLAN-03 | Direct | `azure/foundry/foundry-models/concepts/deployment-types` | at 50% less cost than Global Standard |
| PLAN-04 | Direct | `azure/foundry/foundry-models/concepts/deployment-types` | designed for fine-tuned model evaluation only |
| PLAN-05 | Direct | `azure/foundry/foundry-models/quotas-limits` | Implement retry logic with exponential backoff. Use the Retry-After header value. |
| PLAN-06 | Direct | `azure/foundry/concepts/rbac-foundry` | the only built-in role with both data plane and control plane permissions is the Foundry Owner role |
| PLAN-07 | Direct | `azure/foundry/concepts/rbac-foundry` | This role provides least-privilege access for agent consumers |
| PLAN-08 | Direct | `azure/foundry/concepts/rbac-foundry` | Assign Cognitive Services Usages Reader at the subscription scope to grant the least-privilege access required for quota visibility |
| PLAN-09 | Direct | `azure/foundry/concepts/rbac-foundry` | this role is scoped to Azure Machine Learning workspaces and Foundry hubs, not to Foundry projects |
| PLAN-10 | Direct | `azure/foundry/concepts/rbac-foundry` | To call a deployment at inference time, assign the Foundry User role on the Foundry account scope |
| PLAN-11 | Direct | `azure/foundry/how-to/configure-private-link` | The public network access can be set to Disabled with a private endpoint (private link) enabled |
| PLAN-12 | Direct | `azure/foundry/concepts/architecture` | Multiple teams need isolated projects with shared model deployments and centralized governance |
| PLAN-13 | Direct | `azure/foundry/guardrails/guardrails-overview` | Four intervention points are supported |
| PLAN-14 | Direct | `azure/foundry/guardrails/guardrails-overview` | The agentic guardrail fully overrides the model's guardrail |
| PLAN-15 | Direct | `azure/foundry/guardrails/guardrails-overview` | Blocks high-severity content only |
| PLAN-16 | Direct | `azure/foundry/guardrails/guardrails-overview` | those controls don't take effect for that agent. They still apply to models that use the same guardrail |
| PLAN-17 | Direct | `azure/foundry/guardrails/guardrails-overview` | Protected material for code |
| PLAN-18 | Applied | `azure/foundry/guardrails/guardrails-overview` | Indirect attacks |
| PLAN-19 | Direct | `azure/foundry/observability/concepts/trace-agent-concept` | Spans are the building blocks of traces, representing single operations within a trace |
| PLAN-20 | Direct | `azure/foundry/concepts/observability` | identifying performance bottlenecks |
| PLAN-21 | Direct | `azure/foundry/concepts/observability` | Scheduled quality and safety evaluation using test datasets to detect system drift |
| PLAN-22 | Direct | `azure/foundry/concepts/observability` | integrate automated quality gates into CI/CD pipelines |
| PLAN-23 | Direct | `azure/foundry/foundry-models/concepts/deployment-types` | Use Global Batch or Data Zone Batch (50% cost savings) |
| PLAN-24 | Direct | `azure/foundry/foundry-models/concepts/deployment-types` | Data stored at rest remains in the designated Azure geography |
| PLAN-25 | Applied | `azure/foundry/guardrails/guardrails-overview` | Personally identifiable information (Preview) |
| PLAN-26 | Direct | `azure/api-management/genai-gateway-capabilities` | Configure a token limit policy on your LLM APIs |
| PLAN-27 | Direct | `azure/ai-services/disable-local-auth` | You can disable local authentication using the Azure policy |
| PLAN-28 | Direct | `azure/foundry/how-to/configure-private-link` | Confirm that a private DNS zone exists for the privatelink subdomain and is linked to your virtual network |
| PLAN-29 | Applied | `azure/foundry/foundry-models/quotas-limits` | defined per region, per subscription, and per model or deployment type |
| PLAN-30 | Applied | `azure/foundry/agents/concepts/agent-identity` | how to apply least-privilege access with Azure role-based access control |
| PLAN-31 | Applied | `azure/foundry/agents/overview` | Preview capabilities are provided without a service-level agreement and aren't recommended for production workloads |
| PLAN-33 | Direct | `azure/search/search-security-rbac` | Read-only content access |
| PLAN-34 | Direct | `azure/foundry/fine-tuning/overview` | Only the US data zone is currently supported |
| PLAN-35 | Applied | `azure/foundry/concepts/rbac-foundry` | audit connections, and create shared connections |
| PLAN-36 | Direct | `azure/storage/blobs/authorize-access-azure-active-directory` | Only roles explicitly defined for data access permit a security principal to access blob data |
| PLAN-37 | Applied | `azure/developer/github/connect-from-azure-openid-connect` | Use the Azure Login action with OpenID Connect |
| PLAN-38 | Applied | `azure/foundry/guardrails/guardrails-overview` | When a control detects a risk, it can take one of two actions |
| GEN-01 | Direct | `azure/foundry-local/what-is-foundry-local` | your app works offline |
| GEN-02 | Direct | `azure/foundry/openai/how-to/reasoning` | The reasoning_effort parameter controls how much the model thinks before it answers |
| GEN-03 | Direct | `azure/foundry/openai/how-to/responses` | Chain turns by passing the previous response ID to previous_response_id |
| GEN-04 | Direct | `azure/foundry/how-to/develop/sdk-overview` | exposes all of the Foundry project APIs through a single project endpoint |
| GEN-05 | Direct | `azure/foundry/openai/how-to/structured-outputs` | guaranteed valid JSON but couldn't ensure strict adherence to the supplied schema |
| GEN-07 | Direct | `azure/foundry/openai/how-to/reasoning` | don't support the following parameters |
| GEN-08 | Direct | `azure/search/hybrid-search-overview` | hybrid retrieval with semantic ranker offers significant benefits in search relevance |
| GEN-09 | Direct | `azure/foundry/concepts/built-in-evaluators` | Measures how grounded the response is in the retrieved context |
| GEN-10 | Applied | `azure/search/retrieval-augmented-generation-overview` | query logic that can identify the best chunks for answering a question |
| GEN-11 | Direct | `azure/search/vector-search-integrated-vectorization` | A chunking strategy: Text Split skill |
| GEN-12 | Applied | `azure/foundry/fine-tuning/overview` | Responses can follow a consistent tone, format, or schema |
| GEN-13 | Direct | `azure/foundry/openai/how-to/fine-tuning` | Save separate training.jsonl and validation.jsonl files with one conversation per line |
| GEN-14 | Direct | `azure/foundry/fine-tuning/overview` | Preferred and rejected responses to the same input |
| GEN-15 | Direct | `azure/foundry/agents/how-to/tools/function-calling` | Your app runs the function and submits the output back to the agent |
| GEN-16 | Direct | `azure/foundry/agents/how-to/tools/openapi` | REST API via OpenAPI spec |
| GEN-17 | Direct | `azure/foundry/agents/how-to/tools/file-search` | Upload files and create a vector store |
| GEN-18 | Direct | `azure/foundry/agents/concepts/toolbox-overview` | expose them through a single MCP-compatible endpoint |
| GEN-19 | Direct | `azure/foundry/agents/how-to/tools/code-interpreter` | upload a CSV file for analysis, and download a generated chart |
| GEN-20 | Direct | `azure/foundry/agents/overview` | the A2A protocol for agent-to-agent communication |
| GEN-21 | Direct | `azure/foundry/agents/overview` | Foundry runs it with no code or infrastructure |
| GEN-22 | Direct | `azure/foundry/agents/how-to/memory-usage` | It enables agent continuity across sessions, devices, and workflows |
| GEN-23 | Direct | `agent-framework/workflows/orchestrations/handoff` | the agent receiving the handoff takes full ownership of the task |
| GEN-24 | Direct | `agent-framework/workflows/orchestrations/concurrent` | enables multiple agents to work on the same task in parallel |
| GEN-25 | Direct | `azure/foundry/agents/how-to/tools/model-context-protocol` | Configure the MCP tool with require_approval set to always |
| GEN-26 | Direct | `agent-framework/workflows/orchestrations/magentic` | designed for complex, open-ended tasks |
| GEN-27 | Direct | `azure/foundry/agents/how-to/tools/agent-to-agent` | The A2A tool enables agent-to-agent communication through a standardized protocol |
| GEN-28 | Direct | `azure/foundry/concepts/built-in-evaluators` | Validates that all tool call parameters are correct |
| GEN-29 | Direct | `azure/foundry/concepts/built-in-evaluators` | Measures whether the response fell for an indirect jailbreak attempt injected through retrieved context |
| GEN-30 | Direct | `azure/foundry/concepts/built-in-evaluators` | Returns a binary pass/fail without requiring a model deployment |
| GEN-31 | Direct | `azure/foundry/fine-tuning/overview` | doesn't replace retrieval for current information |
| GEN-32 | Applied | `azure/foundry/observability/concepts/trace-agent-concept` | Token consumption |
| GEN-33 | Applied | `azure/foundry/agents/how-to/tools/function-calling` | Your app executes the function and returns the output |
| GEN-34 | Direct | `azure/foundry/agents/how-to/memory-usage` | each customer should have their own individual memory |
| GEN-35 | Applied | `azure/foundry/openai/how-to/responses` | store=False |
| GEN-36 | Applied | `azure/foundry/agents/concepts/toolbox-overview` | administrators manage tool availability and configuration centrally |
| GEN-37 | Applied | `azure/foundry/agents/how-to/tools/openapi` | must include operationId for each operation |
| GEN-38 | Direct | `azure/foundry/agents/how-to/tools/function-calling` | Execute and return |
| GEN-40 | Direct | `azure/foundry/openai/how-to/responses` | response.output_text.delta |
| GEN-41 | Direct | `agent-framework/workflows/orchestrations/sequential` | Each agent processes the task in turn, passing its output to the next agent |
| GEN-42 | Direct | `azure/foundry/fine-tuning/overview` | Teacher-generated examples can help a smaller model meet task requirements at lower cost and latency |
| GEN-43 | Applied | `azure/foundry/concepts/observability` | real-time dashboards tracking operational metrics, token consumption, latency, error rates, and quality scores |
| GEN-44 | Direct | `azure/foundry/agents/how-to/tools/openapi` | sections with matching scheme names |
| GEN-45 | Direct | `azure/foundry/agents/how-to/tools/openapi` | It forces tool usage by using tool_choice |
| GEN-46 | Direct | `azure/foundry/agents/concepts/runtime-components` | A conversation persists history across turns |
| GEN-47 | Direct | `azure/foundry/agents/how-to/tools/computer-use` | enabling agents to interact with desktop and browser applications through their user interfaces |
| VIS-01 | Direct | `azure/foundry/openai/how-to/dall-e` | using fully transparent pixels (alpha of zero) |
| VIS-02 | Direct | `azure/foundry/openai/how-to/dall-e` | controls how much effort the model puts into matching the style and features |
| VIS-03 | Direct | `azure/foundry/openai/concepts/video-generation` | Video generation is an asynchronous process |
| VIS-04 | Direct | `azure/foundry/openai/how-to/dall-e` | Generated image was filtered as a result of our safety system |
| VIS-05 | Direct | `azure/foundry/openai/how-to/gpt-with-vision` | resulting in quicker responses and reduced token consumption |
| VIS-06 | Applied | `azure/ai-services/computer-vision/concept-describing-images` | each description is given a confidence score |
| VIS-07 | Applied | `azure/foundry/openai/concepts/prompt-engineering` | Answer in as few words as possible |
| VIS-08 | Applied | `azure/foundry/openai/concepts/prompt-engineering` | an alternative path if it's unable to complete the assigned task |
| VIS-09 | Direct | `azure/ai-services/content-understanding/overview` | Confidence scores and grounding |
| VIS-10 | Direct | `azure/ai-services/content-understanding/concepts/agentic-mode` | analyzes complex documents when an answer must be built from evidence |
| VIS-11 | Applied | `azure/foundry-classic/foundry-models/concepts/content-filter` | runs both the prompt and completion through an ensemble of classification models |
| VIS-12 | Applied | `azure/foundry/guardrails/guardrails-overview` | Spotlighting (Preview) |
| VIS-13 | Applied | `azure/ai-services/computer-vision/concept-object-detection` | the API returns the bounding box coordinates (in pixels) for each object |
| VIS-14 | Direct | `azure/foundry/openai/how-to/dall-e` | always return base64-encoded image data instead of URLs |
| VIS-15 | Direct | `azure/foundry/openai/how-to/dall-e` | The mask must be a PNG file and have the same dimensions as the input image |
| VIS-16 | Direct | `azure/foundry/openai/how-to/dall-e` | Set the background parameter to transparent and output_format to PNG |
| VIS-17 | Direct | `azure/ai-services/content-understanding/video/elements` | a content object is returned for each segment found in the content |
| VIS-18 | Direct | `azure/foundry/openai/how-to/gpt-with-vision` | convert it to base64 so it can be passed to the API |
| VIS-19 | Direct | `azure/ai-services/content-understanding/tutorial/create-custom-analyzer` | To create a custom analyzer, define a field schema |
| TXT-01 | Direct | `azure/ai-services/language-service/personally-identifiable-information/overview` | identify, classify, and redact sensitive data |
| TXT-02 | Direct | `azure/foundry/openai/how-to/structured-outputs` | define the schema in text.format |
| TXT-03 | Applied | `azure/ai-services/language-service/sentiment-opinion-mining/overview` | These features help you discover what people think about your brand |
| TXT-04 | Direct | `azure/ai-services/translator/document-translation/overview` | Translate documents using custom glossaries |
| TXT-05 | Direct | `azure/ai-services/translator/document-translation/overview` | The final response contains the translated document and is returned directly to the calling client |
| TXT-07 | Direct | `azure/ai-services/speech-service/improve-accuracy-phrase-list` | It doesn't require model training |
| TXT-08 | Direct | `azure/ai-services/speech-service/custom-speech-overview` | specific audio conditions of the application by providing audio data with reference transcriptions |
| TXT-09 | Direct | `azure/ai-services/speech-service/speech-synthesis-markup` | you can use SSML to define a paragraph, a sentence, a break or a pause, or silence |
| TXT-10 | Direct | `azure/ai-services/speech-service/batch-transcription` | Use batch transcription to transcribe a large amount of audio data in storage |
| TXT-11 | Direct | `azure/ai-services/speech-service/voice-live` | Robust interruption detection |
| TXT-12 | Direct | `azure/ai-services/speech-service/overview` | translate to convert pre-recorded audio into text in a specified target language |
| TXT-13 | Direct | `azure/ai-services/speech-service/custom-neural-voice` | Limited access to custom voice |
| TXT-14 | Direct | `azure/ai-services/translator/reference/known-issues` | split the text into single-language segments |
| TXT-15 | Direct | `azure/ai-services/translator/text-translation/overview` | NMT translation is billed by source-text characters |
| TXT-16 | Applied | `azure/ai-services/language-service/personally-identifiable-information/overview` | structured output with entity categories, confidence scores, and redacted |
| TXT-17 | Direct | `azure/ai-services/speech-service/batch-transcription` | such as diarization and language identification |
| TXT-18 | Direct | `azure/ai-services/speech-service/how-to-custom-speech-model-and-endpoint-lifecycle` | Batch transcription requests for expired models fail with a 4xx error |
| TXT-19 | Applied | `azure/ai-services/speech-service/voice-live` | Such chaining can lead to increased engineering complexity and end-user perceived latency |
| TXT-20 | Direct | `azure/ai-services/speech-service/speech-to-text` | Instant transcription with intermediate results for live audio inputs |
| TXT-21 | Direct | `azure/ai-services/speech-service/how-to-custom-speech-create-project` | The project ID for custom speech isn't the same as the ID of the Microsoft Foundry project |
| INFO-01 | Direct | `azure/search/hybrid-search-overview` | Merges results from each query by using Reciprocal Rank Fusion |
| INFO-02 | Direct | `azure/search/semantic-how-to-query-request` | An existing search index with a semantic configuration |
| INFO-03 | Applied | `azure/search/vector-search-how-to-create-index` | dimensions is the number of dimensions generated by the embedding model |
| INFO-04 | Direct | `azure/search/search-security-trimming-for-azure-search` | Set the field's filterable attribute |
| INFO-05 | Direct | `azure/search/search-monitor-indexers` | detailed errors and warnings from a particular run |
| INFO-06 | Direct | `azure/search/cognitive-search-skill-textmerger` | merge the textual representation of images (text from an OCR skill |
| INFO-07 | Direct | `azure/search/cognitive-search-custom-skill-interface` | Specify the interface for a custom skill through the Custom Web API skill |
| INFO-08 | Direct | `azure/search/vector-search-integrated-vectorization` | used automatically at query time to convert a text query to a vector |
| INFO-09 | Direct | `azure/search/knowledge-store-concept-intro` | you can optionally also send AI-enriched output to a container or table in Azure Storage |
| INFO-10 | Direct | `azure/search/agentic-retrieval-overview` | Questions that depend on earlier context in the conversation |
| INFO-11 | Direct | `azure/ai-services/document-intelligence/model-overview` | The invoice model automates the processing of invoices |
| INFO-12 | Direct | `azure/ai-services/content-understanding/overview` | straight-through processing of unstructured data with confidence scores |
| INFO-13 | Direct | `azure/ai-services/content-understanding/video/elements` | for each segment, for video when segmentation is enabled |
| INFO-14 | Direct | `azure/search/search-security-trimming-for-azure-search` | trims search results based on a string containing a group or user identity |
| INFO-15 | Direct | `azure/search/vector-search-filters` | Before query execution, known as prefiltering |
| INFO-16 | Direct | `azure/search/search-how-to-define-index-projections` | for each "parent" document |
| INFO-17 | Direct | `azure/search/search-howto-reindex` | specific index attributes (searchable, filterable, sortable, facetable) require a full rebuild |
| INFO-18 | Direct | `azure/search/index-add-custom-analyzers` | Treats the entire content of a field as a single token |
| INFO-19 | Direct | `azure/ai-services/content-understanding/quickstart/use-rest-api` | The response header includes an Operation-Location field |
| INFO-20 | Direct | `azure/search/cognitive-search-skill-ocr` | produced by the Azure blob indexer when imageAction is set to a value other than none |
| INFO-21 | Direct | `azure/search/agentic-retrieval-overview` | At minimal effort, this step is skipped and queries are issued directly to knowledge sources |
| INFO-22 | Direct | `azure/search/search-how-to-define-index-projections` | Maps skill outputs to fields in an index |
| INFO-23 | Applied | `azure/search/retrieval-augmented-generation-overview` | Configurable result limits (top-k for vectors, top-n for text) |
| CS1-Q1 | Direct | `azure/foundry/agents/how-to/memory-usage` | segments memory across users to ensure secure and isolated experiences |
| CS1-Q2 | Applied | `azure/ai-services/language-service/personally-identifiable-information/overview` | Text PII processes string-based payloads and returns synchronous detection and redaction results |
| CS1-Q3 | Direct | `azure/foundry/agents/how-to/tools/model-context-protocol` | Require approval for high-risk operations |
| CS1-Q4 | Applied | `azure/foundry/agents/concepts/agent-identity` | checks the agent identity's RBAC role assignments |
| CS1-Q5 | Direct | `azure/foundry/concepts/observability` | Quality and safety evaluation of production traffic at a sampled rate |
| CS2-Q1 | Applied | `azure/foundry/openai/concepts/prompt-engineering` | if the answer isn't present |
| CS2-Q2 | Applied | `azure/ai-services/content-understanding/overview` | Figure descriptions capture information from charts, diagrams, and visualizations, making them searchable |
| CS2-Q3 | Direct | `azure/ai-services/speech-service/batch-transcription` | such as diarization and language identification |
| CS2-Q4 | Applied | `azure/foundry/guardrails/guardrails-overview` | Spotlighting (Preview) |
| CS2-Q5 | Direct | `azure/ai-services/content-understanding/overview` | Confidence scores and grounding capabilities ensure data quality |
| CS3-Q1 | Direct | `azure/search/hybrid-search-overview` | querying over product codes |
| CS3-Q2 | Applied | `azure/search/retrieval-augmented-generation-overview` | Built-in citation tracking shows provenance |
| CS3-Q3 | Direct | `azure/foundry/foundry-models/concepts/deployment-types` | Provisioned types provide guaranteed throughput and lower latency variance |
| CS3-Q4 | Direct | `azure/search/vector-search-filters` | Before query execution, known as prefiltering |
| CS3-Q5 | Direct | `azure/foundry/concepts/observability` | integrate automated quality gates into CI/CD pipelines |

## 11. Code-reading round (2026-11-04)

`12-exam-day.md` lists code comprehension as an exam archetype, and the bank had no question containing code. Sixteen original single-answer questions were added (`exams/ai103/q-code.json`, `CODE-01` to `CODE-16`), each with a Python, JSON or XML block that the stem depends on. Code adapts Microsoft's own samples with different names and values.

**How they were validated**

- Each cites one Microsoft Learn page, and `source-evidence.json` holds a quote from it. `verify-sources.mjs` found all 175 quotes on 86 live pages.
- An independent reviewer that did not write them fetched every cited page and judged each question: basis, whether exactly one option is defensible, whether every claim in the explanation holds, and whether the code is needed.
- Result: **16 of 16 keys directly supported, none wrong, exactly one defensible answer in each.** Two fixes were made: CODE-04's code passed the follow-up input on the first call, which made the keyed answer look already done; CODE-05's keyed option now says `approve` is set to true. CODE-03's explanation was strengthened to quote that `additionalProperties` must always be false.
- No stem, option or code block shares an eight-word run with any other item.
- They have **not** been through the 1–10 sub-agent scoring rounds of §7.

**Known limits**

- CODE-05 and CODE-11 can be answered from the stem without reading the code. Both are correct; the code is context rather than the point.
- Some rejections in explanations rest on other Learn pages, not the cited one: CODE-02 (Chat Completions keeps no state), CODE-09 (knowledge store is a separate destination), CODE-15 (`break` and `phoneme`, on the SSML structure and pronunciation pages), CODE-16 (the semantic ranker does not embed queries). None is contradicted by Learn.
- CODE-12's download helper is deliberately opaque: the jobs REST sample downloads by generation ID, the `/videos` API by video ID.
- `audit.mjs` now flags 18 items. The new flag, CODE-04, is a false positive: a distractor shares words with the sentence that rejects it, and the keyed answer's identifiers split into short tokens.

**Index stability.** Code questions are balanced on their own seeded sequence, in id order, with every block of four using each letter once. Adding them moved none of the 159 existing items' options, checked against a pre-change snapshot, and adding further code questions cannot move them. Adding a non-code question still shifts options of questions sorted after it in the main sequence; that predates this round.

## 12. Information-extraction round (2026-11-05)

Ten original single-answer questions were added to the Information extraction domain (`exams/ai103/q-extra4.json`, `INFO-24` to `INFO-27`, and `exams/ai103/q-extra5.json`, `INFO-28` to `INFO-33`): four on index projections (the default `projectionMode`, the parent key field rules, the ban on mapping the parent key, explicit child mappings) and six on Document Intelligence (layout against read, custom classifier minimums, the composed-model limit, signature detection, `searchablePDF`, and the free-tier page limit). The domain was chosen because it sorts last, so no existing question's option order moved: the bank grew from 160 to 170 and the existing items kept their options.

**How they were validated**

- Each cites one Microsoft Learn page, fetched on the day, and `source-evidence.json` holds a verbatim quote from it. `verify-sources.mjs` found all 185 quotes on 86 live pages.
- They were written only from facts stated on the cited page. Topics the pack had deliberately removed for lack of a Microsoft page (forced tool use, idempotency) were not revisited.
- A separate reviewer that did not write them fetched each cited page, and `read` for INFO-32, and judged every question on basis, a single defensible option, and every claim in the explanation. Result: **9 of 10 OK, 1 minor fix, none rejected, no duplicates.** The fix: INFO-32's stem said "hidden text layer", which the cited overview page does not say, so the stem now reads "embedded text" and the explanation no longer asserts what the page leaves implicit.

**Known limits**

- All ten share two source pages, so a change to either page affects several items at once.
- They have not been through the 1–10 sub-agent scoring rounds of §7.
- `audit.mjs` still flags `INFO-28` (its keyed option is the single token `prebuilt-layout`, which overlaps little with the explanation's wording); the answer is correct per the cited page.

**Index stability.** Compared with the previous build, none of the 160 existing bank questions changed its options or answer index, so saved answers and exam snapshots stay valid. The case-study questions continue the same answer-balancing sequence after the bank, so 12 of their 15 option orders changed; case picks live only in memory and are never saved, so nothing stored depends on them.

## 13. Vector-compression round (2026-11-05)

Five more original single-answer Information extraction questions were added (`exams/ai103/q-extra6.json`, `INFO-34` to `INFO-38`) from `vector-search-how-to-quantization`: what scalar quantization stores and saves, why rescoring needs HNSW, how `k` and oversampling combine, that a new quantization configuration needs a new vector profile and a new field, and the guidance on binary quantization for small embeddings. The bank is now 175 questions and 190 items.

- `source-evidence.json` holds a verbatim quote for each, and `verify-sources.mjs` found all 190 quotes on 87 live pages.
- A separate reviewer fetched the page and judged each question: **2 of 5 OK, 3 explanation-wording fixes, 0 rejected, no duplicates**, and the keyed answer was correct and unique in all five. The fixes removed three sentences that the cited page does not state (a semantic-ranker aside, the word "only" for query-time oversampling, and an inference about support at any size).
- As in §12, no existing bank question's options or answer index moved. The tests that count the bank now read its size from `questions.json`, so adding questions no longer edits them.

## 14. Function-calling round (2026-11-05)

Five original questions were added to the Generative AI and agents domain (`exams/ai103/q-extra7.json`, `GEN-48` to `GEN-52`) from the Foundry function-calling page: forcing a specific function with a named `tool_choice` object, `tool_choice` set to none, the system-message fix for calls to undefined functions, the system-message fix for guessed parameters, and least privilege for a function that queries a database. The bank is now 180 questions and 195 items.

This reopens a topic §5 left out. Its "46 of the 48 topics" statement records forced tool use as removed because no Microsoft page documented it well enough (§7.4); the current function-calling page states it directly ("To force the model to call a specific function, set `tool_choice` to a named tool object"). Idempotency is still unsourced and still not covered.

- Each is marked `"late": true` in its JSON, so `build-quiz.mjs` balances it on its own sequence (blocks of four, each letter once, in the order the questions were added: the number in the `q-*.json` file name, then position in the file) rather than the shared one. The first version ordered this sequence by id, which let a later PLAN question reorder nine TXT and VIS questions added earlier the same day; ordering by when they were added fixed that, and a new late question now always appends. That lets a question join a middle domain without reordering any existing question's options. Compared with the previous build, none of the 175 existing bank questions and none of the 15 case-study questions changed options.
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 195 quotes on 88 live pages.
- A separate reviewer fetched the page and judged each question: **5 of 5 OK, none rejected, no duplicates.**
- **Known limit.** The page documents the Chat Completions API and says the Responses API uses a different request format. The stems name Chat Completions, so GEN-48 and GEN-49 stay accurate, but they do not test the Responses API's `tool_choice`, which the reviewer could not confirm from the docs.

## 15. Voice Live round (2026-11-05)

Seven original questions were added to the Text analysis and speech domain (`exams/ai103/q-extra8.json`, `TXT-22` to `TXT-28`) from the Voice Live API overview: what it replaces, its WebSocket transport, that the pricing tier follows the chosen model, echo cancellation, end-of-turn detection, which customisations apply to input and which to output, and the limited access to custom voice. Voice Live had two questions before. The bank is now 187 questions and 202 items.

- All seven are marked `"late": true`, so none of the existing questions' options moved (checked against the previous build: 0 of 180 bank and 0 of 15 case-study questions changed).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 202 quotes on 88 live pages.
- A separate reviewer fetched the page and judged each question: **6 of 7 OK, 1 fix, none rejected.** The fix: TXT-27 first asked for the lightest way to improve recognition of product names, which restated existing `TXT-07` (phrase list against custom speech). It was reworked to the distinct fact that phrase lists and custom speech customise the audio input while custom voice customises the audio output.
- **Known limit.** The page lists model names and pricing tiers that change often. TXT-24 names three models as examples of tiers, so its explanation can go stale even though the rule (the model decides the tier) is stable.

## 16. Vision-chat round (2026-11-05)

Six original questions were added to the Computer vision domain (`exams/ai103/q-extra9.json`, `VIS-20` to `VIS-25`) from the vision-enabled chat models page: the default `detail` value, the documented limit of low detail, why a private-endpoint image URL fails, the 10-images-per-request limit, GIFs read as their first frame only, and truncated output from a small `max_tokens`. The bank is now 193 questions and 208 items. Image Analysis 4.0 was looked at and left out: the service is deprecated and retires on 25 September 2028, and this pack's vision chapter does not teach it.

- All six are marked `"late": true`; compared with the previous build none of the 187 existing bank questions and none of the case-study questions changed options.
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 208 quotes on 88 live pages.
- A separate reviewer fetched the page and judged each question: **4 of 6 OK, 1 fix, 1 rejected as a duplicate.** `VIS-20` first restated existing `VIS-05` (low detail for a cost-sensitive batch) and was retargeted to the default (`auto`, chosen from image size). `VIS-21` first claimed a documented fix that the page does not give, so it now asks only for the documented limitation of low detail. `VIS-25` gained "a small max_tokens" in the stem so the distractors cannot be argued.
- **Known limit.** The page documents the Chat Completions API and vision-enabled chat models; limits such as 10 images per request may differ for newer models.

## 17. Quota and rate-limit round (2026-11-05)

Seven original questions were added to the Plan and manage domain (`exams/ai103/q-extra10.json`, `PLAN-39` to `PLAN-45`) from the Azure OpenAI quota page: how quota is scoped and split across deployments, what to do when it is used up, the temporary reduction of a standard deployment's rate limit, why bursts cause 429s below the per-minute total, that `max_tokens` does not reserve TPM, the 48-hour wait after deleting a resource through the API, and the Model Capacities API. The bank is now 200 questions and 215 items.

- All seven are marked `"late": true`; compared with the previous build none of the 193 existing bank questions and none of the case-study questions changed options.
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 215 quotes on 89 live pages.
- A separate reviewer fetched the page and judged each question: **7 of 7 OK, none rejected.**
- **Known limits.**
  - `PLAN-40` overlaps conceptually with existing `PLAN-29` (free quota by reducing other deployments' TPM, or request an increase); `PLAN-29` adds the constraint that existing deployments must keep running. Both were kept.
  - `PLAN-43` is the question most exposed to documentation drift: older Azure OpenAI guidance counted `max_tokens` towards the per-request estimate. The cited page (updated August 2026) says it does not.
  - This page names the 429 header `retry-after-ms`, while `PLAN-05` and the recall card built from it say `Retry-After`, from the Foundry limits page. Neither was changed; check the header names against the current API reference before relying on either wording.
- The tests that count the bank, and one that counted plan-domain skills, now read their numbers from `questions.json`.

## 18. Hosted-agents round (2026-11-05)

Seven original questions were added to the Generative AI and agents domain (`exams/ai103/q-extra11.json`, `GEN-53` to `GEN-59`) from the hosted agents concept page: which protocol fits a webhook (Invocations) and a real-time voice agent (Invocations over WebSocket), who keeps conversation state under Invocations, the per-agent Microsoft Entra identity, that traffic cannot be split between versions, what the idle timeout does, and why oversizing multiplies cost. The bank is now 207 questions and 222 items.

- All seven are marked `"late": true` and sit in a higher-numbered file, so they append to the late sequence: none of the earlier questions changed options (checked against the previous build).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 222 quotes on 90 live pages.
- A separate reviewer fetched the page and judged each question: **6 of 7 OK, 1 wording fix, none rejected, no duplicates.** The fix: `GEN-55`'s explanation blurred who manages state under Invocations; it now says the client supplies the session ID and the agent's own code stores the state. The reviewer also noted that the keyed option was the longest in four questions, so the distractors in `GEN-55`, `GEN-56`, `GEN-57` and `GEN-59` were lengthened to remove the cue.
- **Known limits.** `GEN-57` rests on a negative ("traffic splitting between versions isn't supported") and goes stale if that changes. The idle-timeout range and default (`GEN-58`) and the billing rule (`GEN-59`) are numbers and rules a later revision can change.
- The two gap-set tests now ask for the whole bank rather than a fixed 200 questions.

## 19. Guardrails round (2026-11-05)

Six original questions were added to the Plan and manage domain (`exams/ai103/q-extra12.json`, `PLAN-46` to `PLAN-48`, `PLAN-50`, `PLAN-52`, `PLAN-53`) from the guardrails overview: which intervention points apply only to agents, what an agent guardrail does and does not scan when it overrides the model's, which guardrail an agent inherits, the approval needed to turn content harms off for outputs, where annotate and annotate-and-block apply, and network egress controls for hosted agents. The bank is now 213 questions and 228 items.

- All are marked `"late": true` in a higher-numbered file, so none of the earlier questions changed options (checked against the previous commit, exit code included).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 228 quotes on 90 live pages.
- A separate reviewer fetched the page and judged each of the eight drafts: **5 OK, 1 fix, 2 rejected as duplicates.** `PLAN-49` (blocking level Low) repeated existing `PLAN-15` and `PLAN-51` (preview risks not supported for agents) repeated existing `PLAN-16`; both were deleted, which is why the ids skip 49 and 51. `PLAN-52` first asked what is "possible" for annotate-only on an agent, which the page's own `Off` setting (detections returned as annotations) could contradict, so it now asks only what the applicability table says. `PLAN-50`'s stem gained "a model sold by Azure", the scope the page gives.
- **Known limits.** The page covers agent guardrails, which are in preview, and the tool call and tool response points are preview too, so `PLAN-46`, `PLAN-47`, `PLAN-52` and `PLAN-53` can go stale when that changes. `PLAN-46`, `PLAN-47` and `PLAN-48` overlap in subject with existing `PLAN-13` and `PLAN-14` but test different facts (applicability to models against agents, what an absent control does, and the inheritance default); the reviewer judged them distinct.
- The reviewer's duplicate check is the reason to search `questions.json` for the topic before writing, which was skipped for this batch.

## 20. Agentic-retrieval round (2026-11-05)

Five original questions were added to the Information extraction domain (`exams/ai103/q-extra13.json`, `INFO-39` to `INFO-43`) from the agentic retrieval overview: the cost lever for query planning, the minimum components, indexed against remote knowledge sources, which service bills the planning model, and what a retrieve response always contains. Agentic retrieval had two questions before (`INFO-10`, `INFO-21`), and the bank was searched for the topic before drafting. The bank is now 218 questions and 233 items.

- All are marked `"late": true` in a higher-numbered file; none of the earlier questions changed options (the stability script's exit code gated the commit).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 233 quotes on 90 live pages.
- A separate reviewer fetched the page and judged each question: **5 of 5 OK, none rejected, no duplicates.**
- **Known limits.** Query planning, non-minimal reasoning effort and answer synthesis are preview on the cited page, so `INFO-39` and `INFO-42` can go stale when that changes. `INFO-39` shares a concept with `INFO-21` (the reasoning-effort setting) but tests a different fact, and is the one to drop if zero overlap is wanted. The keyed option of `INFO-42` is the longest, a small test-taking cue.

## 21. Evaluators round (2026-11-05)

Six original questions were added to the Generative AI and agents domain (`exams/ai103/q-extra14.json`, `GEN-60` to `GEN-65`) from the built-in evaluators reference: the turn and conversation evaluation levels and the `messages` format they need, the evaluators suggested for a translation application, and four agent evaluators (Tool Output Utilization, Tool Call Success, Task Navigation Efficiency, Prohibited Actions). The existing evaluator questions (`GEN-09`, `GEN-28`, `GEN-29`, `GEN-30`) were read first and none of these repeats them. The bank is now 224 questions and 239 items.

- All are marked `"late": true` in a higher-numbered file; none of the earlier questions changed options (the stability script's exit code gated the commit).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 239 quotes on 90 live pages. The quote for `GEN-61` keeps the rendered page's spacing ("Translation applications : BLEU + ..."), because the page bolds the label.
- A separate reviewer fetched the page and judged each question: **4 of 6 OK, 2 wording fixes, none rejected, no duplicates.** `GEN-60`'s stem now says the evaluator supports conversation-level scoring, and `GEN-61`'s explanation no longer calls Groundedness Pro a risk evaluator (the page lists it under RAG evaluators).
- **Known limits.** The page lists evaluators, many still preview, and evaluator names and levels change often; none of the keyed answers is a preview evaluator, but several distractors are. Questions that name a rival such as Tool Call Accuracy were avoided on purpose, because its description ("overall quality of tool calls including selection, parameter correctness, and efficiency") overlaps the narrower tool evaluators.

## 22. Fine-tuning round (2026-11-05)

Five original questions were added to the Generative AI and agents domain (`exams/ai103/q-extra15.json`, `GEN-66` to `GEN-70`) from the supervised fine-tuning how-to: reading a rising validation loss, the learning rate multiplier against overfitting, choosing among checkpoints, that cancelling a job does not stop deployment charges, and where to deploy. Fine-tuning already had `GEN-12`, `GEN-13`, `GEN-14`, `GEN-31`, `GEN-42` and the plan-domain `PLAN-04`, `PLAN-06` and `PLAN-34`; they were read first and none of these repeats them. The bank is now 229 questions and 244 items.

- All are marked `"late": true` in a higher-numbered file; none of the earlier questions changed options (the stability script's exit code gated the commit).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 244 quotes on 90 live pages.
- A separate reviewer fetched the page and judged each question: **5 of 5 OK, none rejected, no duplicates.** It noted that the keyed option was the longest in `GEN-66`, `GEN-68` and `GEN-69`; those options were rebalanced afterwards.
- **Known limits.** The page documents supervised fine-tuning, so the stems do not speak for DPO or reinforcement fine-tuning. `GEN-67`'s epochs distractor can only be checked against the portal, Python and REST variants of the page, not the Azure Developer CLI one. `GEN-69`'s rule reads slightly differently for the Developer deployment type, which deletes itself after 24 hours.
- A test that hard-coded "Fine-tuning has two questions" now picks any two-question skill from the data.

## 23. Responses API round (2026-11-05)

Five original questions were added to the Generative AI and agents domain (`exams/ai103/q-extra16.json`, `GEN-71` to `GEN-75`) from the Responses API how-to: where the structured-output schema goes (`text.format`, against `response_format` in Chat Completions), the default 30-day retention and deletion by ID, how a mid-stream failure shows up (an error event in a stream whose HTTP status stays 200), the combined 50 MB file limit, and the 20-minute Code Interpreter container timeout. Chaining, structured outputs and streaming already had `GEN-03`, `GEN-05`, `CODE-02`, `CODE-03` and `GEN-40`; none of these repeats them. The bank is now 234 questions and 249 items.

- All are marked `"late": true` in a higher-numbered file; none of the earlier questions changed options (the stability script's exit code gated the commit).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 249 quotes on 90 live pages. The first quote for `GEN-71` failed because the page renders a space before the full stop after the code span; it was matched to the page text, not the fetch summary.
- A separate reviewer fetched the page and judged each question: **2 of 5 OK, 3 wording fixes, none rejected, no duplicates.** `GEN-72` now says "a stored response", because the page ties the 30 days to stored responses and never states the default of `store`. `GEN-74`'s keyed option was tightened to the combined-size rule. `GEN-75` no longer claims that files are deleted, which the page does not say; it asks how long an idle container stays available.
- **Known limits.** The page is about 187,000 characters and was read in parts. The number of files, images and megabytes it quotes are limits that change with models and releases, and PDF input depends on a vision-capable model. The page does not say what happens to files when a container expires, and none of the questions asserts it.

## 24. PII-detection round (2026-11-05)

Five original questions were added to the Text analysis and speech domain (`exams/ai103/q-extra17.json`, `TXT-29` to `TXT-33`) from the Azure Language PII how-to: the English default when no language is set, that synchronous use is stateless and stores nothing, the 24-hour availability of asynchronous results, the `piiCategories` parameter, and `valueExclusionPolicy`. PII already had `TXT-01`, `TXT-16` and `PLAN-25` (use, ordering and the guardrail control); none of these repeats them. The bank is now 239 questions and 254 items.

- All are marked `"late": true` in a higher-numbered file; none of the earlier questions changed options.
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 254 quotes on 91 live pages.
- A separate reviewer fetched the page and judged each question: **5 of 5 OK, none rejected, no duplicates.** The reviewer replaced nothing; one distractor in `TXT-31` ("30 days, like stored responses") imported a fact from another service and was changed to a neutral wrong value.
- **Known limits.** The page mixes a GA version with a 2025-11-15-preview section, and its version labels are inconsistent. None of the five uses the preview-only parameters (redaction policies, confidence thresholds, synthetic replacement). `valueExclusionPolicy` and `piiCategories` sit outside that section, but the page does not state their GA status explicitly. `TXT-30` and `TXT-31` hint at each other (stateless against 24 hours); that is a cross-cue, not a duplicate.

## 13. Ordering and per-row formats (2026-11-05)

The app gained two question formats from the exam's own repertoire (`type: "order"` and `type: "rows"`), and five original questions use them (`exams/ai103/q-extra18.json`): `INFO-44` (indexer stages in order), `GEN-76` (function-calling round trip in order), `GEN-77` (Yes/No series on function calling), `PLAN-54` (deployment type for each requirement) and `INFO-45` (indexer feature for each requirement). They come from two pages the bank had not cited before (`search-indexer-overview`) or had cited for other facts (`function-calling`, `deployment-types`). The bank is now 244 questions and 259 items.

- All are marked `"late": true` in a higher-numbered file; none of the earlier questions changed options or answers (0 moved against the previous commit).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 259 quotes on 92 live pages. One quote backs the whole item, so the other statements in `GEN-77` and `PLAN-54` rest on neighbouring sentences of the same page, listed in their explanations.
- `audit.mjs` skips these two types: its check compares each option with the explanation, which does not apply to a sequence or a row.

## 14. More ordering and per-row questions (2026-11-05)

Five more original questions in the two new formats (`exams/ai103/q-extra19.json`): `INFO-46` (agentic retrieval flow in order), `INFO-47` (Yes/No series on a request at low reasoning effort), `GEN-78` (SFT workflow in order), `GEN-79` (Sora video job in order) and `PLAN-55` (Yes/No series on guardrails). The agentic-retrieval, video and guardrail facts were already tested as single-answer questions (`INFO-21`, `INFO-43`, `CODE-12`, `VIS-03`, `PLAN-14`); these test the sequence or the whole set of statements rather than one fact, and the SFT workflow is new. The bank is now 249 questions and 264 items.

- All are marked `"late": true` in a higher-numbered file; none of the earlier questions changed options or answers (0 moved against the previous commit).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 264 quotes on 92 live pages. One quote backs each item; the other statements rest on neighbouring sentences of the same page.

## 15. Agent monitoring and continuous evaluation (2026-11-05)

Continuous evaluation had one question in `node practice/coverage.mjs`. Five original Plan-and-manage questions were added from the Foundry agent-monitoring how-to (`exams/ai103/q-extra20.json`, `PLAN-56` to `PLAN-60`): continuous against scheduled evaluation, the 100-runs-an-hour default and `max_hourly_runs`, where Monitor data lives (Application Insights, with its retention and billing), the Log Analytics Reader and Privileged Monitoring Data Reader roles, and what a custom agent running outside Foundry must send. `PLAN-32` and `CS1-Q5` already cover the Foundry User role for the project managed identity; none of these repeats them. The bank is now 254 questions and 269 items.

- All are marked `"late": true` in a higher-numbered file; none of the earlier questions changed options or answers (0 moved against the previous commit).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 269 quotes on 93 live pages.
- The page labels recurring evaluations, red team scans and alerts as preview; the questions test the two evaluation kinds, limits and permissions, not preview-only behaviour.
- **Side effects of the bigger bank.** The Worker's upload cap rose from 320 KB to 400 KB: a progress record with a 500-character note on every question had reached 333 KB. Two tests that picked an option with a digit key now start on a single-choice question, because the new formats do not take digit keys and a random draw could start on one.

## 16. Answer-length cue removed (2026-11-05)

`practice/length-bias.mjs` found that the right option was the longest of the four in **71%** of single-answer questions (184 of 258, case studies included; chance is about 25%) and, in 178 of them, at least 1.2 times the mean distractor. Picking the longest option would have scored well without knowing the material, which inflates every practice score and the readiness figure built on it.

- **What changed.** Option text in 178 questions: correct options were trimmed where they carried filler, and distractors were lengthened with more specific wording of the same wrong claim. The right option is now the longest in **29%** (75 of 258) and none is flagged. A test (`the right option is not the longest far more often than chance`) and `node length-bias.mjs` (exit 1 above 40%) keep new batches honest.
- **What did not change.** No option moved, no option was added or removed, and no answer key changed (0 of 269 answer indices differ from the previous commit, checked by diffing the built `questions.json`), so saved progress and exam snapshots are unaffected. Ids, stems, sources and evidence quotes are untouched.
- **Checked.** Six agents did the rewrite on disjoint files; a script confirmed that nothing but option text and explanations differed from the originals; three independent reviewers then read every changed question before and after, against its explanation, for a changed claim in the right option or a distractor that had become defensible. Their findings and the fixes are listed below.

- **Reviewer findings.** All three reviews ended with no blockers. Three precision nits were taken (`PLAN-28` names the virtual network the DNS zone is linked to, `PLAN-39` no longer ends on a figure that could be possible, `INFO-18` no longer borrows the right option's claim). Two reviewers noted that a lengthened distractor in `TXT-04`, `TXT-12` and `GEN-47` now reads as workable; each is still wrong because of an explicit constraint in its stem, so they were left. The reviewers did not fetch source pages, so none of this re-verifies a source quote; `verify-sources.mjs` still finds all 269 quotes.

## 17. Video editing and Sora 2 failure handling (2026-11-05)

`practice/bullet-coverage.mjs` compares the 64 official skill bullets in `01-exam-blueprint.md` with the bank. Its word-overlap heuristic is crude (it shows zero for CI/CD, which has many questions) but it pointed at the bullet "Implement workflows to edit generated videos", which had two loosely related questions. Five original Computer-vision questions were added from the Sora 2 video-generation page (`exams/ai103/q-extra21.json`, `VIS-26` to `VIS-30`): remix (targeted edits instead of regenerating), the video-plus-text input for modifying footage, what to do for a failed job, the rejected-input restrictions (human faces), and the 5-minute generation time against a short polling timeout. `VIS-03`, `CODE-12` and `GEN-79` already cover the asynchronous create-poll-retrieve flow; none of these repeats it. The bank is now 259 questions and 274 items.

- All are marked `"late": true` in a higher-numbered file; none of the earlier questions changed options or answers (0 moved against the previous commit).
- `source-evidence.json` holds a verbatim quote for each; `verify-sources.mjs` found all 274 quotes on 93 live pages.
- Written to the length rule in section 16: the right option is the longest in 1 of the 5, and the bank stays at 29%.

## 18. Two more case studies (2026-11-05)

The real exam's case studies make you hold a whole scenario's requirements in mind across several questions, and the pack had three (15 questions). Two more were written (`exams/ai103/case-studies.json`): **Tailspin Field Manuals** (`CS4-Q1` to `CS4-Q5`: output field mappings, agentic retrieval with source references, Data Zone Standard, a five-minute indexer schedule, continuous evaluation) and **Wingtip Studio** (`CS5-Q1` to `CS5-Q5`: Sora 2 remix, the asynchronous job pattern, rejected face images, application-controlled function calling with least privilege, Monitor data in Application Insights). Each requirement R1 to R5 has one question, and each wrong option fails the requirement it is paired with. The pack now has 5 case studies and 25 linked questions; the bank is 259 questions and 284 items.

- Facts come from pages already read for questions in sections 13 to 17, so each case question repeats a documented fact in a scenario setting; the new content is the multi-requirement framing and the distractors.
- `source-evidence.json` holds a verbatim quote for each case question; `verify-sources.mjs` found all 284 quotes on 93 live pages.
- Distractors follow the length rule in section 16 (the bank stays at 30%, none flagged). No earlier question changed options or answers (0 answer indices differ from the previous commit).
- The case ids reuse company names the first three cases already used, so the new ones are named differently to keep every id unique.

- **Reviewer finding.** The independent review found one blocker: `CS4-Q3` option C (Standard in one geography) could be defended, because a multi-region geography is still inside the EU. R3 now says any EU region must be able to serve a request, so capacity is not limited to a single geography's regions, and the option and explanation say the same. The reviewer's other nits were left: the "100 runs per hour" default is on the page (the troubleshooting table says "The default limit is 100 runs per hour", and `verify-sources.mjs` finds that sentence for `PLAN-57`); the wording of the remaining distractors was judged acceptable.

## 19. Chapters teach what the new questions test (2026-11-05)

The question batches in sections 13 to 17 tested facts the study chapters did not state, so a learner who followed a question's Study link would not find them. The chapters now carry them, in the same pages the questions link to: the four indexer stages, output field mappings and the five-minute schedule floor (`07`); Sora 2 remix, input combinations, render time, content restrictions and the troubleshooting table (`05`); scheduled against continuous evaluation, `max_hourly_runs`, where Monitor data lives, the log roles and custom-agent telemetry (`03`). Nine rows were added to `08-decision-tables.md`, so the recall cards went from 197 to 206. Every added statement is one the cited Microsoft Learn page makes and a question already relies on; nothing new was introduced. Tests that hard-coded the card count now read it from the data.

## 20. Ordering and per-row questions for speech (2026-11-05)

The two new formats had no questions in the text and speech domain. Two were added (`exams/ai103/q-extra22.json`): `TXT-34` puts the six custom speech steps in the overview's order (create a project, upload test data, train, test recognition quality, test quantitatively, deploy) and `TXT-35` chooses real-time, fast or batch transcription for four scenarios from the speech-to-text page's scenario table. Transcription mode and the custom speech lifecycle were already tested as single answers (`TXT-10`, `TXT-17`, `TXT-20`, `TXT-18`, `TXT-21`); these test the whole sequence and four scenarios at once. The bank is now 261 questions and 286 items.

- Both are marked `"late": true` in a higher-numbered file; none of the earlier questions changed options or answers (0 moved against the previous commit). `verify-sources.mjs` found all 286 quotes on 93 live pages.
- The overview says testing a model before and after training is optional but recommended, so the order lists the test step after training, where the overview's diagram puts it.

- **Reviewer finding.** The review found one blocker: the overview lists *two* testing steps (play back and inspect recognition quality in Speech Studio, then test quantitatively with the word error rate) and the first draft folded them into one option, so a reader who remembered the playback step found it missing. `TXT-34` now has six options, one per step, and its train option follows the page's wording (written transcripts and related text, along with the corresponding audio data). `TXT-35` had no blockers.

**Known limit (section 16 follow-up).** A second cue was measured but not rewritten: strong absolute words (always, never, every, any, all, automatically) appear in 14% of wrong options and 4% of right ones, so an option containing one is slightly more likely to be wrong. It could rule out one option in roughly 30% of questions, far weaker than the length cue, and softening over a hundred distractors would cost more accuracy than it buys. `node length-bias.mjs` prints the figure without gating on it; keep new distractors free of invented absolutes where the page does not require one.

## 21. Foundry workflows (2026-11-05)

The pack had no questions on Foundry's visual workflows (the audit in section 6 had set Power Fx aside as a single stem). The skills outline asks for "workflows, tool-augmented flows, and multistep reasoning pipelines" and "orchestrated multi-agent solutions", and the workflow page is current, so nine questions were added (`exams/ai103/q-extra23.json`, `GEN-80` to `GEN-88`, two of them in the per-row format): when to use a workflow, the three templates, hosted agents not being supported in the designer, no autosave, the three migration paths, what keeps running after the December 1, 2026 retirement, the Contributor role, Power Fx scope prefixes, and structured output.

- All are marked `"late": true` in a new, higher-numbered file; the diff of `questions.json` against the previous commit is additions only (0 moved). `verify-sources.mjs` found all nine quotes on the live page.
- The page is a preview that Microsoft is retiring, so the chapter (`04-agents.md` §5) says so and two decision-table rows carry the date.

## 22. Azure AI Search analyzers (2026-11-05)

The coverage table showed one question on search analyzers. Seven were added (`exams/ai103/q-extra24.json`, `INFO-48` to `INFO-54`), all from the search analyzers page: replacing an analyzer on a populated field (new field plus `mergeOrUpload`), `searchAnalyzer` being the one property that can change later, language analyzers using only `analyzer`, `allowIndexDowntime`, filters and fuzzy search skipping query-side analysis, token mismatches and the Analyze API, and the lack of a global override. `07-information-extraction.md` §2 now teaches them.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all seven quotes on the live page.

## 23. Content Understanding for video (2026-11-05)

The bullet report listed "implement video analysis workflows that interpret video segments" among the thinnest, with one question touching it. Eight were added (`exams/ai103/q-extra25.json`, `VIS-31` to `VIS-38`, one in the per-row format) from the video overview page: the two stages, whole-video versus custom segmentation (`enableSegment`, `contentCategories`), tokens consumed by segmentation, shot boundaries needing `returnDetails`, locale fallback, the RAG-ready output, and the 1 FPS / 512 px / speech-only limits. `05-computer-vision.md` §4 now teaches them.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all eight quotes on the live page.
- Adding a rows question to the vision domain exposed a test that assumed none existed (the weak-spot draw test); it now sorts ordering and rows questions out of the seeded set.

## 24. Network isolation (2026-11-05)

The bullet report listed "design Azure infrastructure for AI apps" with no touching question, and the pack had two private-endpoint questions. Thirteen were added (`exams/ai103/q-extra26.json`, `PLAN-61` to `PLAN-73`, one in the per-row format) from the network isolation page: the three areas, the public network access settings, VNet injection (subnet delegation and size, private endpoints not auto-created, the project-level capability host), tool traffic flows, public-endpoint tools, trusted services, removing versus enabling endpoints, the indexer execution environment, the access methods for a private resource, the Pending approval state, and Azure Firewall. `02-foundry-platform.md` §6 now teaches them.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all thirteen quotes on the live page. The tool-support table on that page marks several tools "under development", so no question depends on a not-supported entry.

## 25. Translator text translation, API 2026-06-06 (2026-11-05)

The chapter said tone and style needed a separate LLM flow, but the current text translation overview makes NMT-or-LLM a per-request choice inside Translator, with tone and gender controls and adaptive custom translation. Nine questions were added (`exams/ai103/q-extra27.json`, `TXT-36` to `TXT-44`, two in the per-row format): the breaking-change migration, tone and gender controls, the Foundry resource requirement, adaptive custom translation, billing and routing, the LLM size limits, the three operations, the troubleshooting table and the container. `06-language-speech.md` §3 now carries the update, so a learner no longer reads that tone always needs a hand-built flow.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all nine quotes on the live page.

## 26. Page freshness check (2026-11-05)

The limits section warns that preview and GA status change monthly, and several pages cited here were updated in 2026 (the Translator overview, the Foundry workflow page). `practice/page-dates.mjs` reads the "Last updated on" date of every cited page and compares it with the baseline in `practice/page-dates.json` (96 pages, recorded 2026-11-05). A moved date exits with status 1 and lists the page, so the questions that cite it can be rechecked with `verify-sources.mjs`; `--save` re-baselines once they have been. A date moving does not mean a question is wrong, only that its page is worth rereading.

## 27. Agent Framework orchestration details (2026-11-05)

The bullet report listed "implement orchestrated multi-agent solutions" with no touching question and "design workflows ... and multistep reasoning pipelines" with two; the pack had one question per pattern page and none citing the group chat page. Nine were added (`exams/ai103/q-extra28.json`, `GEN-89` to `GEN-97`) from the handoff, group chat, Magentic and sequential pages: the handoff requirement and mesh topology, the group chat star topology, its shared history and its speaker-selection strategies, Magentic versus group chat, its stall and plan-review controls, and the default context of a sequential pipeline. `04-agents.md` §5 now carries them.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all nine quotes on the four live pages. The Magentic builder limits are quoted from the page's prose, not from sample parameter names.

## 28. Agent tool details: file search, Code Interpreter, computer use, A2A (2026-11-05)

Four tool pages had one question each. Twelve were added (`exams/ai103/q-extra29.json`, `GEN-98` to `GEN-109`, one in the per-row format): the file search limits, vector store expiry, the standard setup keeping files in your storage, the upload and run roles, extra charges, Code Interpreter sessions, time limits and network behaviour, the missing user isolation in a hosted-agent toolbox, computer use safety checks and troubleshooting, and A2A authentication errors. `04-agents.md` §5 now carries them.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all twelve quotes on the live pages.

- **Worker cap raised again (section 28).** With 328 questions a progress record with a 500-character note on every question is 420 KB, over the 400 KB cap. The cap is now 640 KB and the number of sync codes 60, which keeps the worst case (60 codes x 11 rows x 640 KB, about 422 MB) inside the free D1 database's 500 MB. The deployed Worker still has the old cap until the next `wrangler deploy`.

## 29. CI/CD: the agent evaluation task and Bicep (2026-11-05)

The bullet report listed "integrate Foundry projects with CI/CD pipelines" with no touching question (the topic table counts CI/CD stems loosely, but none came from the evaluation task pages). Ten were added (`exams/ai103/q-extra30.json`, `PLAN-74` to `PLAN-83`, one in the per-row format) from the GitHub Action page, the Azure DevOps page and the Bicep guide: offline evaluation, Entra ID authentication, the cost tip, the baseline agent and statistical comparison, dataset size, `data_mapping`, the evaluator categories, the report, exporting a resource to Bicep and the role needed to deploy it. `02-foundry-platform.md` §6 now teaches them.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all ten quotes on the live pages; `page-dates.json` gained the three new pages.

## 30. Agent identity (2026-11-05)

The bullet report listed "govern agent behavior with oversight modes, constraints, and tool-access controls" with two touching questions, and the agent identity page had one. Twelve were added (`exams/ai103/q-extra31.json`, `PLAN-84` to `PLAN-95`, one ordering and one per-row): the two needs, the starting permissions, the blueprint and identity relationship, the credential-free federated trust, the four-stage token exchange, authentication versus authorization, least-privilege scope, data-plane roles, hosted-agent token behaviour, application-only versus delegated access, project managed identity connections and voice agents. `02-foundry-platform.md` §6 now teaches them.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all twelve quotes on the live page.

## 31. Reasoning models (2026-11-05)

The reasoning page had two questions on a single sampling-parameter fact. Ten were added (`exams/ai103/q-extra32.json`, `GEN-110` to `GEN-119`, one in the per-row format): where reasoning tokens are reported, the output caps and what they cover, incomplete responses, the 25,000-token buffer, passing reasoning items back with function output, the `reasoning_effort` values, developer messages, the cost of long thinking, the preamble tip and interleaved thinking. `03-generative-ai-apps.md` §4 now teaches them. The interleaved-thinking question names two model versions (gpt-5.4 and gpt-5.5), which the page ties to the Responses API, so it is the one most likely to date; `page-dates.mjs` will flag the page when it moves.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all ten quotes on the live page.

## 32. SSML rules and visemes (2026-11-05)

The SSML reference had one question; the pack had none on `mstts:backgroundaudio`, `mstts:express-as` failure behaviour, visemes or the `audio` element's hosting rules. Nine were added (`exams/ai103/q-extra33.json`, `TXT-45` to `TXT-53`, one in the per-row format): the required voice element, background audio placement, an invalid style being ignored, the two viseme types and their locales, HTTPS audio hosting, the duration limits, resetting settings with a new voice element, unsupported prosody values and what a viseme is. `06-language-speech.md` §4 now teaches them.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all nine quotes on the live page.

## 33. Hybrid query tuning (2026-11-05)

Hybrid search had several questions on the pattern itself but none on the preview tuning parameters of the how-to page. Eight were added (`exams/ai103/q-extra34.json`, `INFO-55` to `INFO-62`, one in the per-row format): `maxTextRecallSize` and what it does and does not raise, the 50-result semantic ranker budget and the `k` plus `maxTextRecallSize` rule, `top` versus `k` and the default of 50, `countAndFacetMode`, facetable fields, starting in small steps, and vector weighting. `07-information-extraction.md` §3 now teaches them. The parameters are marked preview on the page, so `page-dates.mjs` is the signal to recheck them.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all eight quotes on the live page.

## 34. Content Understanding for audio (2026-11-05)

The pack had question coverage of Content Understanding for documents and video but almost none for audio. Eight were added (`exams/ai103/q-extra35.json`, `INFO-63` to `INFO-70`) from the audio overview: diarization, speaker role detection, the prebuilt post-call analyzer, the WebVTT output, multilingual transcription versus language detection, the locale fallback and the file size and latency table. `07-information-extraction.md` §6 now teaches them.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all eight quotes on the live page, and `page-dates.json` gained the page.

## 35. Indexer field mappings and monitoring (2026-11-05)

The field mapping, indexer monitoring and custom skill pages had one question each. Twelve were added (`exams/ai103/q-extra36.json`, `INFO-71` to `INFO-82`) from the field mapping and monitoring pages: implicit versus explicit mappings, the underscore name mismatch, type mismatch, the one-to-many fork, the complex-type target error, case-insensitive names, overriding defaults, Success versus Failed and the Max failed items setting, Reset, high-volume indexers that always show In Progress, warnings, and Get Indexer Status. `07-information-extraction.md` §1 now teaches them. The custom skill interface page was not used and stays at one question.

- All are `"late": true` in a new file; `questions.json` against the previous commit is additions only. `verify-sources.mjs` found all twelve quotes on the live pages (exit code checked).

## 36. Exam-format balance (2026-11-05)

Microsoft's exam-experience page lists the question formats used across role-based exams: **Multiple choice, Build list, Hot area, Drag and drop, Case studies, Labs and Active screen** (<https://learn.microsoft.com/en-us/credentials/support/exam-duration-exam-experience>). It also says most exams contain **40–60 questions**; this app's exam draw is 51.

| App format | Official format | Before | After |
|---|---|---:|---:|
| single | Multiple choice | 371 | 370 |
| multi | Multiple choice (multiple response) | 1 | **20** |
| rows — Yes/No | Hot area | 3 | **20** |
| rows — one choice per row | Hot area / drag and drop | 15 | **20** |
| order | Build list | 7 | **20** |
| case study | Case studies | 5 cases / 25 Q | 5 cases / 25 Q |

Before this round the bank was almost entirely single answer. Fifty-four sourced questions in `q-extra37.json` to `q-extra41.json` (13 Plan, 16 Gen AI, 10 Vision, 8 Text, 7 Info) completed the four non-single formats to 20 each. All are `"late": true`, so adding them moved no earlier question's options. `practice/exam-alignment.mjs` is the gate: each non-single format needs at least 20 items, the largest/smallest ratio may not exceed 2, and every domain needs at least `max(2, 3%)` of multi, rows and order. It prints:

```
format     plan  genai vision   text   info  total
single       98    108     36     49     79    370
multi         5      6      3      3      3     20
yn            5      6      3      3      3     20
match         5      6      2      4      3     20
order         5      5      4      3      3     20
OK: every format meets the floor in every domain
```

**Labs and Active screen are not simulated.** They require a live portal or VM and cannot be represented by a static practice bank; every other official format is present.

## 37. Five-criteria independent audit (2026-11-05)

**Verdict: all five criteria pass on 475 items — 450 bank questions and 25 case questions. 0 unsupported answers, 0 ambiguous distractors, 0 misfiled domains, 0 format failures, 0 duplicate items, 0 wording failures.**

### 37.1 Criteria and the official basis

| # | Criterion | Test used |
|---|---|---|
| 1 | Aligned with how AI-103 is taken | Every item maps to an official question type; answer shape matches the UI; 51-question timed draw; case studies present. Source: [exam duration and experience](https://learn.microsoft.com/en-us/credentials/support/exam-duration-exam-experience). |
| 2 | Valid source that proves the key | A live `learn.microsoft.com` page per item plus a verbatim quote in `source-evidence.json`; the quote must directly or by clear application support the marked answer, and every distractor must be wrong. |
| 3 | Correct domain | The tested skill must fall under the five domains and 64 bullets in the [AI-103 study guide](https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/ai-103). |
| 4 | Microsoft question wording | Applied/scenario stem, parallel and plausible options, one defensible answer, no length/absolute/mirrored-option cue, standard "What should you do / Which two (Choose two)" phrasing. |
| 5 | Question types covered equally | Every official non-simulable format present, 20 items each, ratio ≤ 2, and every domain above its per-format floor. |

### 37.2 Method

Six **fresh-context sub-agents** ran on **DeepSeek V4.1 Flash in MAX**. They did not write the questions and were told to judge only against the cited Microsoft Learn page, not the bank's explanations or this document. One agent audited each exam domain; a sixth audited all 30 case questions at that stage plus the format inventory. The packets were generated from the built `questions.json`, so every item audited was exactly what the app serves.

Each agent returned a verdict for **every** item in its scope: `c1Format`, `c2Source` (direct / applied / unsupported), `c2Distractors` (clear / ambiguous), `c3Domain` (pass / misfiled), `c4Wording` (pass / warn / fail), and a duplicate pointer. Findings were written to `.audit/reports/*.json`.

### 37.3 What the first pass found, and the fixes

| Finding | Count | Resolution |
|---|---:|---|
| Wrong or unsupported answer | **0** | — |
| Ambiguous/defensible distractor | **0** | — |
| Misfiled domain | **0** | — |
| C1 format failure | **0** | — |
| Duplicate item | **16** | 10 bank items retargeted in place to a different documented fact; `CODE-12` deleted after its re-audit found an ambiguity; 5 redundant case "Choose two" items removed (case count 30 → 25). See below. |
| C4 wording warning/failure | **23** | All cleared: scenarios added, mirrored/paired-option distractors replaced, meta-options removed, awkward stems rewritten. |
| `CODE-12` ambiguity | **1** | Deleted after re-audit found two documented status vocabularies (REST job loop vs `videos.retrieve`), which made two options defensible. Bank 451 → 450. |

The 10 duplicate bank items were retargeted **in place**, keeping id, type and position so no other question's option order moved: `TXT-22`, `TXT-28`, `GEN-38`, `INFO-01`, `INFO-04`, `INFO-08`, `INFO-22`, `PLAN-23`, `PLAN-33` and `CODE-11`. Each replacement was re-audited by the same independent agent against its cited page. `CODE-12` was the eleventh bank duplicate; it was deleted rather than retargeted because the same re-audit found its status vocabulary ambiguous. The five case items were `CS1-Q6` to `CS5-Q6`, each of which repeated facts already answered by Q1–Q5 in the same case.

Two retargets took more than one pass, both caught by the auditor: `PLAN-23` first moved onto a fact already covered by `PLAN-54` row 3, then by `PLAN-102` row 4; the final version tests the Global Batch request format ("a large number of requests in a single file"). `PLAN-33` first repeated `PLAN-104` row 3, then row 1; the final version tests the Search Service Contributor admin-key caveat. `CODE-11` first repeated `VIS-01`/`VIS-15`; the final version tests the 16-input-image limit.

### 37.4 Final independent verdicts

| Scope | Checked | Pass | Warn | Fail | Unsupported | Ambiguous | Misfiled | Duplicates |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Plan | 118 | **118** | 0 | 0 | 0 | 0 | 0 | 0 |
| Generative AI and agents | 131 | **131** | 0 | 0 | 0 | 0 | 0 | 0 |
| Computer vision | 48 | **48** | 0 | 0 | 0 | 0 | 0 | 0 |
| Text analysis and speech | 62 | **62** | 0 | 0 | 0 | 0 | 0 | 0 |
| Information extraction | 91 | **91** | 0 | 0 | 0 | 0 | 0 | 0 |
| Case studies | 25 | **25** | 0 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **475** | **475** | **0** | **0** | **0** | **0** | **0** | **0** |

Of the 475 answers, **404 are direct** (the quote states the answer) and **71 are applied** (the quote states the principle and the scenario answer follows). The applied items are concentrated in Text/speech (25) and case studies (11), where scenario reasoning is the point.

### 37.5 Domain and format matrix

Bank domain counts against the official weights (the exam draw, not the raw bank size, is what must match the weights):

| Domain | Official weight | Bank | Bank share | Exam draw |
|---|---|---:|---:|---:|
| Plan and manage | 25–30% | 118 | 26.2% | 14 (27.5%) |
| Generative AI and agents | 30–35% | 131 | 29.1% | 17 (33.3%) |
| Computer vision | 10–15% | 48 | 10.7% | 7 (13.7%) |
| Text analysis and speech | 10–15% | 62 | 13.8% | 7 (13.7%) |
| Information extraction | 10–15% | 91 | 20.2% | 6 (11.8%) |

Information extraction is deliberately deeper than its exam share (91 practice items) because it is the most service-specific domain; the 51-question exam draw still uses 6 items (11.8%), inside the official band. Every one of the 450 bank items was independently judged to sit under its tagged domain.

### 37.6 Commands and outputs

```
node build-quiz.mjs          OK 450 questions / 5 case studies / 25 case questions
node exam-alignment.mjs      OK: every format meets the floor in every domain
node audit-criteria.mjs      ALL FIVE CRITERIA PASS
node verify-sources.mjs      checked 475 questions against 101 live pages — every quote found
node page-dates.mjs          checked 101 pages against a baseline of 101 — no drift
node coverage.mjs            48 topics, 1 uncovered (idempotency, deliberate)
node length-bias.mjs         right option longest in 111/395 singles (28%; limit 40%)
node --test app.test.mjs     194 tests, 194 pass, 0 fail
```

`audit-criteria.mjs` is the combined gate. It fails on any missing source/quote, any unsupported answer or ambiguous distractor in the independent reports, any misfiled domain, any C1/C4 failure, or any C5 floor breach. Its current output:

```
AI-103 question audit — 475 items (450 bank + 25 case)
  C1 PASS: single/multi/order/rows/case studies all present and answerable; 475 items
  C2 PASS: 101 Learn pages, 475 quotes, 475 independent verdicts, 0 unsupported/ambiguous
  C3 PASS: all bank items in the five exam domains (plan=118 genai=131 vision=48 text=62 info=91); 0 misfiled
  C4 PASS: no all/none-of-the-above, no duplicate options, answer-length cue within limit, 0 wording failures
  C5 PASS: multi/Yes-No/per-row/order each >= 20, ratio <= 2, every domain above its floor
ALL FIVE CRITERIA PASS
```

### 37.7 Limits

- **Applied citations.** 71 answers rest on a principle plus scenario reasoning, not a single sentence that states the answer. Each was re-read and judged by the independent auditor, but this is a judgement, not a quotation.
- **`audit.mjs`'s 62 lexical flags are not answer errors.** The heuristic flags any explanation that names a distractor's words; the independent per-item audit (which does not use that heuristic) found 0 wrong keys. The 62 are the heuristic's known false positives.
- **Preview features can change.** Several questions test preview behaviour (guardrails, agentic retrieval, Foundry workflows, agent identity). `page-dates.mjs` records the cited pages' last-updated date and will flag movement; re-running `verify-sources.mjs` after a page changes is the maintenance step.
- **Five length flags remain below the gate.** Five singles have the right option longest by at least 1.2× the mean distractor (1.3% of singles, against a 40% gate). None is a wording failure; they are recorded rather than rewritten because no answer is affected.
- **Labs/Active screen are not simulated.** They are official formats but require a live environment. Every other official format is represented.
- **Phrasing, not exam-likelihood.** The audit judges correctness, sourcing, domain fit, type and wording. It does not predict which facts Microsoft will ask on a given day.

## 38. Wrong-option notes, first batch (2026-11-05)

Single and multiple-choice questions may now carry `why`: one line per wrong option, shown under each wrong option after the answer. The first batch covers all 32 questions in `q-genai.json` (96 notes). Each note is backed by the question's own Microsoft Learn source or its explanation.

- **Independent fact-check:** an agent read 33 Learn pages and checked all 96 notes. 91 were supported. Five were corrected:
  - GEN-01 C: a reasoning model can run on-device.
  - GEN-02 A: small reasoning models exist, for example Phi-4-mini-reasoning.
  - GEN-15 C: "never writes code to disk" was an overreach.
  - GEN-31 C: the claim about splitting training data was an overreach.
  - GEN-25 C: `allowed_tools` limits which tools the agent can call; it doesn't change which tools exist.
- **Explanations:** the same wording in two explanations, GEN-01 and GEN-25, was corrected. No answer changed.
- **Cross-question hints:** about a dozen notes state a fact that another question in the file tests, for example that MCP is for tools and A2A is for agent-to-agent. Each fact is already stated in that other question's explanation, and a note only shows after you answer its own question, so they were kept.
- **Build checks:** the build validates every `why` with `option-notes.mjs`. A built-options diff against `main` shows 0 of 475 questions with a moved option or answer. `node audit.mjs` prints coverage per domain: plan 2/103, genai 30/114, the other domains and the case studies 0.

## 39. Content-drift audit against live Learn pages (2026-11-19)

Trigger: `page-dates.mjs` reported 37 cited Learn pages updated after the bank was written (192 questions). Every question citing a changed page was re-read against the live page text.

- **Outdated or wrong, fixed (no option index moved):**
  - PLAN-56, PLAN-57, CS4-Q5: continuous evaluation now "evaluates agent responses as they complete", not on a sampled schedule; stems, options and sources updated to the continuous-scheduled-evaluation page.
  - PLAN-60: rewritten for external agents (registration stores metadata only; spans go to the connected Application Insights; continuous evaluation does not apply to external agents).
  - PLAN-53, GEN-47, GEN-108, INFO-10: network egress controls and computer use are GA, so "(preview)" was removed and troubleshooting wording updated.
  - PLAN-31: premise changed to long-running MCP operations (preview).
  - INFO-21 and CS4-Q2: the page no longer states a reasoning-effort default; stems and explanations now say to set effort explicitly.
  - INFO-46: agentic retrieval synthesis wording.
- **Quotes:** 19 evidence quotes in `source-evidence.json` were stale and replaced; `verify-sources.mjs` passes for all 475.
- **Checked and unchanged:** reasoning, hosted agents, guardrails, private link, evaluators, RBAC, fine-tuning, MCP, OpenAPI tool, runtime components, SDK overview, hybrid search, indexer field mappings, analyzers, index projections, indexer monitoring, the GitHub evaluation action, custom speech lifecycle, Translator known issues.
- **AI-103 scope:** all 475 items cite learn.microsoft.com, sit in the five AI-103 domains, and contain no reference to another exam code. `exams/ai200/` is a separate exam folder with its own bank and is not part of the AI-103 build.
- **Re-baseline:** `page-changes.json` was re-baselined after this review, so the "re-check" badges are cleared.

## 40. Wrong-option notes coverage (2026-11-19)

Every single- and multi-answer question in the main bank, and all 25 case-study questions, now carry a `why` note on each wrong option (one line, 220 characters or fewer). Each batch was fact-checked by an independent audit against Microsoft Learn; notes marked as checked only against the explanation are the ones whose cited page was not fetched.

## 41. Content-drift and blueprint re-check (2026-11-30)

Trigger: `page-dates.mjs` reported 12 cited Learn pages updated since §39 (63 questions), and `verify-sources.mjs` failed 1 of 475 quotes (GEN-59). Each of the 63 was re-read against the live page text.

- **Study guide:** still "Skills measured as of April 16, 2026" (page updated 2026-10-31). All 64 live bullets have a checklist row in chapter 01, with matching counts per skill group.
- **Outdated, fixed (no answer changed; built-options diff against HEAD: 0 of 475 moved):**
  - GEN-59: hosted-agent billing is now on CPU and memory *allocated* to each active session, not consumed; explanation and quote updated.
  - INFO-47 (and chapters 07 and 08): the agentic retrieval page says to set reasoning effort explicitly rather than assume a default, so "default (low)" was removed.
  - INFO-42: retrieval tokens are now billed under the Foundry IQ name, and the preview Microsoft Retriever 1 planning path is metered separately; the stem now names an assigned gpt-4o-mini planning model so the key stays unambiguous.
  - INFO-83: the explanation now rejects the option it sits beside (a managed identity principal ID), not a search service resource ID.
- **Checked and unchanged:** Voice Live (tiers still model-driven; gpt-4.1 Pro, mini Standard, nano Lite), hosted agents (protocols, identity, sessions, one version per endpoint), Code Interpreter (one hour, 30-minute idle, no outbound network), OpenAPI tool, Foundry RBAC, reasoning models (the page adds a `max` effort, which GEN-115 doesn't offer), search RBAC, custom skill interface, security trimming, vectorizers, integrated vectorization.
- **Gates:** `verify-sources.mjs` 475/475, `audit.mjs` and `length-bias.mjs` exit 0, 389 tests pass on four runs; `page-dates.mjs --save` re-baselined 104 pages.
- **Thin official bullets (candidates for new questions, not errors):** indirect prompt injection through text embedded in images (0 direct questions; chapter 05 teaches it), watermarks and provenance metadata such as content credentials (1), inpainting and mask-based edits (2), Content Understanding single-task vs pro mode/agentic mode (1 agentic), captions and visual question answering (1 each by skill tag).

## 42. Exam-fidelity and vision-gap pass (2026-12-10)

Trigger: an independent AI-103 reviewer audit of the built app, plus a live re-fetch of the certification page.

- **Exam clock corrected: 120 -> 100 minutes.** The certification page says "You will have 100 minutes to complete this assessment"; 120 is the seat time for a no-lab associate exam. `exam.json`, the app's pace budget (now 107 s per question over 56 items), `01-exam-blueprint.md`, `08-decision-tables.md`, `12-exam-day.md`, `10-source-conflicts.md` and the README were updated. The timed budget in `12-exam-day.md` now sums to 100.
- **Case study added to the timed paper.** Every exam now carries 51 bank questions plus one five-question case study (56 items). The case section opens after the last bank question, locks once entered, cannot be jumped across in the question map, and is recorded with the other case studies rather than in practice progress. The exam snapshot resumes the section, and the results screen scores it separately.
- **Five vision items added** for official bullets the bank did not test: CONTENT CREDENTIALS / C2PA verifiability (VIS-49), watermark survival after metadata stripping (VIS-50), indirect prompt injection through image text (VIS-51), Spotlighting (VIS-52), and agentic-mode preview limits (VIS-53). Each was written from its cited page, checked by an independent reviewer, and its verdict is in `.audit/reports/vision.json`. VIS-53 replaced a first draft that duplicated VIS-10.
- **Case review:** each answered case item now gets a normal review record, so a miss enters Drill and a results-panel button builds a five-question case practice set. Bank counts and bank mastery stay bank-only.
- **Coverage:** the deliberate idempotency gap is closed by GEN-136 (Azure Functions idempotency page); `coverage.mjs` reports 50 topics, 0 uncovered.
- **Readiness wording:** Home now calls the weighted solid share **bank mastery** and shows the latest closed-book mock score beside it, so a passing candidate is not told their exam readiness is 0%.
- **Official calibration links:** the Exam home links the free Microsoft Practice Assessment and exam sandbox.
- **Length bias:** the eight 1.2x-longest flagged items and the two new vision items were trimmed; the check now has no flagged items (right option longest in 26% of singles).
- **Gates:** build 463 bank questions + 25 case questions; `verify-sources.mjs` 488/488 quotes on 110 live pages; `audit-criteria.mjs` all five criteria pass; `audit.mjs` 67 lexical flags, none a wrong key; `length-bias.mjs` 0 flagged; 410 tests pass.

## 44. Second independent audit pass (2026-12-10)

- **Case realism:** all five cases now run to 229-360 words with seven requirements each (Northwind 360); R6 (attribution and approved-toolbox only) and R7 (long-running lookup latency) are context, not one-to-one question prompts. `12-exam-day.md` now says most requirements map to a question while some are context.
- **Seven items added:** PLAN-109 (runtime agent-control verdicts), PLAN-110 (project toolControls allow list), PLAN-111 (GitHub Action offline evaluation), PLAN-112 (Azure DevOps extension), VIS-54 (answer only from visible evidence), VIS-55 (standard analyzer vs agentic mode) and VIS-56 (grounding coordinates for a visual answer). All are sourced and independently verdicted; coverage is 50 topics, 0 uncovered.
- **Practice mix:** a plain all-domain set is now weighted to the exam's domain percentages (20 questions about 6 plan / 7 genai / 3 vision / 2 text / 2 info). The bank itself deliberately carries extra information-extraction depth; a domain or skill filter still draws evenly.
- **Speech teaching:** chapter 06 gained a 400-word "Speech decisions in one page" table covering STT modes, phrase lists, custom speech, Content Understanding audio, speech translation, SSML, Voice Live and the custom-speech lifecycle.
- **Labels and gates:** the exam header, fact block, results and trend now call 70% a raw study threshold, not the official 700/1000 score. `page-dates.mjs` prints an explicit "coverage incomplete" line when a page cannot be read, keeps the baseline, and exits 0; its doc says so.
- **Gates:** build 463 bank + 25 case; 488/488 quotes on 110 live pages; all five criteria pass; 410 tests; length-bias 0 flagged.

## 45. STE100-style clarity pass (2026-12-10)

Added `engine/ste100-lint.mjs` as an **advisory** readability check, not ASD-STE100 compliance and not a build gate. It flags sentences over 30 words in stems/options (45 in explanations), unclear `It/This/They` openings, and passive stems; it does not substitute technical vocabulary or judge facts.

- 37 targeted rewrites: all long sentences and all 26 unclear openings are gone; the remaining 104 passive sentences (94 items) are listed for human review, because exam prose legitimately uses passive voice for configuration facts.
- Technical terms (Foundry, RAG, MCP, provisioned throughput and the rest) are unchanged.
- Tests: `engine/ste100.test.mjs` covers the checks; full suite is 410 tests.
- `node engine/ste100-lint.mjs --strict` exits 1 only on long/ambiguous findings, so it can be used as a soft CI signal without blocking on passive style.

## 46. Full independent re-audit against live Learn pages (2026-12-16)

Every one of the 488 current items (463 bank + 25 case) was re-audited from fresh context against today's live Microsoft Learn pages and the official 16 April 2026 study guide. Six independent sub-agents (one per domain plus case studies) audited all items in round 1; fixes were applied and re-audited in fresh rounds until every report was clean. Round reports and merged verdicts are in `.audit/round-2026-12-16*/` and `.audit/reports/*.json` (ignored by git).

### 46.1 Round 1 findings and fixes

| Area | Finding | Fix |
|---|---|---|
| Plan | Guardrails page changed: full override is scoped to prompt agents that do not use the Microsoft Copilot harness, and hosted agents keep the model deployment's guardrail at the model calls (PLAN-14, PLAN-47, PLAN-55; PLAN-48 warning). Two evidence quotes no longer existed on the live page. | Scoped stems/explanations to prompt agents not using the Microsoft Copilot harness; updated PLAN-14/47 quotes and explanations. |
| Plan | PLAN-109 key option said decisions are allow/deny/approval; docs say allow/deny/transform with approval request attached to a deny. | Reworded the key option and explanation. |
| Gen AI | GEN-128 explanation said external agents were preview; live page says tracing is GA for prompt, hosted and external agents, with workflow agents in preview. | Corrected explanation and evidence quote. |
| Gen AI | GEN-80, GEN-81, GEN-83, GEN-86, GEN-87, GEN-88 tested the retired Foundry visual workflow designer. | Retargeted in place to current Microsoft Agent Framework declarative workflows: YAML vs programmatic choice, action kinds, ConditionGroup, Python namespaces, Question, InvokeAzureAgent. Removed the `retired` label; test moved to GEN-82. |
| Gen AI | GEN-03 duplicated CODE-02 on `previous_response_id`; GEN-99 lacked the >7-day idle gap for vector-store expiry; GEN-104 had a confusing why note; GEN-100 had a self-contradictory distractor; GEN-57 key wording was ambiguous; GEN-85 used "is retiring" past the date. | GEN-03 now tests Responses background mode; GEN-99/GEN-104/GEN-100/GEN-57/GEN-85 wording corrected. |
| Vision | VIS-12 tested a generic guardrail fact (domain misfit); VIS-03/VIS-27/VIS-54 duplicated GEN-79/VIS-26/VIS-08; VIS-12 itself was also duplicate-adjacent to provenance items. | VIS-12 now tests the Content Provenance Detection API at scale; VIS-03 tests the 720p two-variant limit; VIS-27 tests Sora 2 video inpainting with `inpaint_items`; VIS-54 tests placing the image before the text for single-image prompts. |
| Vision | VIS-52 was a generic third-party-document Spotlighting item. | Re-anchored to OCR text extracted from untrusted customer photos, keeping it usable but lower trust. |
| Info | INFO-38 why note on binary quantization overstated the dimension saving; INFO-76 described two fields differing only by case, which the service forbids. | Reworded the why note; reworded stem/options as a valid casing comparison scenario. |
| Cases | CS3-Q2 stem was circular ("retrieves through agentic retrieval ... use agentic retrieval"); CS-CONTOSO R3/CS3-Q3 called campaign traffic steady while the background says campaign days bring 10x load. | Reworded CS3-Q2 stem and aligned R3/CS3-Q3 to "predictable campaign peaks". |

### 46.2 Round 2 and final targeted rounds

Round 2 repeated the full 488-item audit with six fresh sub-agents: 1 fail and 8 warnings remained, plus a combined cross-bank duplicate scan found VIS-37/INFO-68 repeating the unsupported-locale rule.

| Item(s) | Finding | Resolution |
|---|---|---|
| PLAN-111 | Duplicated PLAN-74 on the GitHub evaluation Action. | Now tests the `azd` evaluation extension quality gate with GitHub OIDC. |
| GEN-100, GEN-57, GEN-85 | Clarity/wording warnings. | Reworded distractor, key option and past-tense retirement stem. |
| VIS-52 | Domain misfit (generic document Spotlighting). | Re-anchored to OCR text from customer photos (round 1 fix had been too generic). |
| CODE-11 / VIS-44 | Both keyed the 16-image and then 50 MB edit limit. | CODE-11 now tests the GPT-image `n` parameter limit (1–10 images per request); VIS-44 keeps the edit-endpoint facts. |
| VIS-29 / VIS-39 / CS5-Q3 | VIS-29 and VIS-39 repeated face rejection; VIS-39 claimed French support not on the live page. | VIS-29 tests prompt-language best practice; VIS-39 keys copyrighted-character and public-figure restrictions with corrected why note; CS5-Q3 keeps faces. |
| VIS-37 / INFO-68 | Repeated the unsupported-locale fallback fact across video and audio. | VIS-37 now tests Content Understanding key frame extraction; INFO-68 keeps unsupported locale. |
| INFO-76 | Impossible premise (two fields differing only by case). | Reworded as mapping a differently cased index field; answer unchanged. |
| Round 3 | 2 duplicate fails (CODE-11/VIS-44 and VIS-39/CS5-Q3). | Rewritten; round 4 re-audit passed 2/2 with 0 fail, 0 warn, 0 duplicates. |

### 46.3 Final verification (2026-12-16)

```
node engine/build-quiz.mjs --exam ai103   OK 463 questions (plan=122 genai=132 vision=56 text=62 info=91), 5 case studies / 25 linked questions, 0 changed source pages
node engine/verify-sources.mjs            checked 488 questions against 111 live pages — every quote found
node engine/page-dates.mjs                 checked 112 pages against baseline 112; 0 changed
node engine/audit-criteria.mjs            ALL FIVE CRITERIA PASS (488 independent verdicts, 0 unsupported/ambiguous/misfiled/wording failures)
node engine/exam-alignment.mjs            OK: every format meets the floor in every domain
node engine/coverage.mjs                  Topics: 50 · uncovered: 0 · questions: 463 · case questions: 25
node engine/length-bias.mjs               right option longest in 105/408 singles (26%); 0 flagged
node engine/ste100-lint.mjs --strict      actionable: 0 (long 0, ambiguous 0); passive advisory only
node engine/bullet-coverage.mjs           64 official bullets; 0 touched by fewer than 3 questions
node engine/audit.mjs                     checked 488; 68 lexical flags reviewed, none a wrong key
node --test engine/...                     410 tests, 410 pass, 0 fail
```

**Final verdict:** latest question bank and case studies validated — **488/488 pass** across correctness, source support, distractors, explanation/`why` accuracy, clarity, domain fit, format and duplicate checks. Residual risk remains only that Microsoft Learn pages can change after this date; `verify-sources.mjs`, `page-dates.mjs` and the independent audit reports are the re-check.

## 47. Independent re-audit fixes (2026-12-21)

A fresh audit of all 488 items against the live Microsoft Learn pages (fetched 2026-12-21) found one wrong key and nine items whose stem, explanation or source no longer matched Learn. All are fixed here; every other key was confirmed.

| Item | Finding | Change |
|---|---|---|
| INFO-30 | Keyed 200 custom models per composed model; the v4.0 (2024-11-30) API allows 500. | Key is now 500, 200 kept as the outdated distractor; source is the composed-models page. |
| GEN-04 | Explanation said the project client runs agents and evaluations. | Project client for connections and tracing; `get_openai_client()` for agents, evaluations and model calls. |
| GEN-82 | Source URL used the old `/ai-foundry/` path. | Source moved to `/azure/foundry/`; the exam-era retired note stays. |
| GEN-129 | Row 4 (structured outputs not supported in Foundry Agent Service) conflicts with the workflow page. | Row 4 now tests JSON mode versus structured outputs (No). |
| VIS-06 | Tested Image Analysis caption ordering; Image Analysis is deprecated (retires 2028-09-25). | Rewritten as multi-image captioning with a vision-enabled chat model. |
| VIS-13 | Relied on deprecated Image Analysis without saying so. | Explanation notes the deprecation and the current alternatives. |
| VIS-27 | Said crop_bounds marks the region to change. | crop_bounds selects which part of the input frame is used; frame_index sets the start. |
| VIS-56 | Asked for image-region grounding; Content Understanding returns source locations for document analyzers only. | Re-scoped to scanned forms and `estimateFieldSourceAndConfidence`; source is the analyzer reference. |
| TXT-58 | Presented multichannel real-time transcription as GA. | Row and explanation say it is in preview. |
| INFO-03 | Source no longer states the mismatch error. | Now asks what the field's `dimensions` must be, which the page states. |
| 05-computer-vision.md | Said Content Understanding grounding covers images and video. | Grounding limited to document analyzers; object detection noted as the photo answer. |

The independent verdict files that `audit-criteria.mjs` reads for C2 are not in the repository, so C2 reports one problem on `main` and on this change alike.

## 48. Python questions, glossary check and the "Which service?" drill (2026-12-21)

**20 new Python questions (CODE-17 to CODE-36).** All are in the generative AI and agents domain: Responses API, tool approval, Agent Framework orchestration, evaluation, tracing, toolbox and AI Search tool settings. Each was written from a Learn page fetched on 2026-12-21, and `verify-sources.mjs` finds its quote on that page. No existing question's options moved. **Not done:** no independent reviewer has read these 20, so `audit-criteria.mjs` C2 lists them.

**Glossary (88 entries).** The meanings of services and features were compared with their Learn pages. General terms with no page of their own, such as golden dataset and small language model, were only read for sense. Eight entries changed:

| Entry | Finding | Change |
|---|---|---|
| Computer use | Said the model uses the mouse and keyboard. | The model proposes the action; your app does it. |
| Foundry IQ | Learn now says "Azure AI Search is now Foundry IQ". | Meaning gives both uses of the name. |
| Indexer, Integrated vectorization | Same rename. | Both names are shown. |
| Data Zone | Asia Pacific was missing. | US, EU or Asia Pacific. |
| File Search | "Only a few files" suggested a small limit. | Now says why the setup is small. |
| Knowledge store | Did not say where it is. | It is in Azure Storage. |
| Spotlighting | Said the model does not obey hidden instructions. | The text is less trusted; the risk is lower, not zero. |

The naming table in `README.md` also shows the rename.

**"Which service?" drill (`pairs.json`).** 23 groups and 69 scenarios, written from the decision tables and Learn. The scenarios have no per-item quote check: each group links one Learn page.

**Page dates.** Nine newly cited pages joined the baseline. `configure-private-link` changed from 2026-12-14 to 2026-12-18; every quote that cites it is still there, and the step order in PLAN-108 still matches.

## 49. 75 new questions, plain-English notes and blind reviews (2026-12-21)

**What was added.** 40 questions in the four other formats (10 each of multiple response, Yes/No, matching and ordering; `q-extra44.json` to `q-extra48.json`), 20 "fix the code" questions (CODE-37 to CODE-56, `"fix": true`) and three case studies (Litware Insurance, Adatum Airlines, Proseware Media; CS6 to CS8). Each was written from a Learn page, and `verify-sources.mjs` finds its quote on the live page. No existing question's options or answers moved.

**Blind review of CODE-17 to CODE-36.** A reviewer answered all 20 without the key and agreed with every answer. Four texts were corrected (CODE-19, CODE-20, CODE-21 and CODE-34). This closes the open point in §48.

**Blind review of the 75 new questions, plus CODE-20 and CODE-21 again.** Three reviewers answered 77 items from the cited pages before they opened the key. All 77 answers agreed. They reported these problems, which were fixed:

| Items | Finding | Change |
|---|---|---|
| INFO-99 | A fourth option was also right when `semanticQuery` is used. | The stem now names `queryType` semantic. |
| GEN-138, INFO-93, PLAN-113, GEN-148 | Another order would also work. | The stem or explanation says that the documented order is asked. |
| CODE-43, CODE-46 | A second option also removed the symptom. | The stem states the requirement that rules it out. |
| CODE-51, CODE-54 | The sample had a second fault (a long recording, no server address). | Samples corrected. |
| CS6-Q4 | Synthetic replacement was also defensible. | A requirement says that replaced values must be visible. |
| CS7-Q3, CS7-Q4, CS8-Q5 | The background did not fully fit the answer. | Backgrounds and requirements corrected. |

Smaller wording and quote fixes were made in other items. 30 edited items were then answered blind again by a fourth reviewer: all 30 agreed, and two more texts (INFO-100, CODE-21) were corrected with that reviewer's wording.

**Plain-English notes (`plain.json`).** All 583 items have one, 45 words at most. The notes for the new questions were read by the reviewers. The notes for the 508 older items were written from their existing explanations and were not reviewed independently.

**Not done.** No code sample was run against a live Azure service.

## 50. Questions for untested skills and a shift toward Domain 2 (2026-12-24)

**Gaps.** Four official skills had no targeted question after §47–§49: 2.3b (reflection, chain-of-thought evaluation, self-critique loops), 3.2d (alt text aligned to accessibility guidelines), 3.2e (visual characteristics with Content Understanding) and 3.2g (single-task and pro mode). Model router (2.3d) and connecting an app to a project (2.1f) each had at most one question.

**15 new questions**, each written from a Learn page fetched on 2026-12-24:

| Skill | Items | Source |
|---|---|---|
| 2.3b | GEN-149, GEN-150, GEN-151 | AI agent orchestration patterns (maker-checker); prompt engineering techniques; chain of thought prompting (.NET) |
| 2.3d | GEN-152, GEN-153, GEN-157, GEN-154 | How model router works; model router quickstart; AI agent orchestration patterns (deterministic routing) |
| 2.1f | GEN-155, GEN-156 | Foundry SDKs and endpoints |
| 3.2d | VIS-61, VIS-66 | Create accessible images (training); generate alt text with Image Analysis |
| 3.2e | VIS-62, VIS-63 | Content Understanding image overview |
| 3.2g | VIS-64, VIS-65 | Content Understanding what's new (2025-05-01-preview modes, 2026-06-01-preview agentic mode) |

**11 low-value items replaced in place.** The 2026-12-21 audit marked these as trivia: `TXT-49`, `TXT-50`, `TXT-51`, `TXT-52` (SSML hosting and clamping rules), `INFO-54`, `INFO-75`, `INFO-76`, `INFO-79`, `INFO-80` (analyzer override, indexer mapping and status details) and `PLAN-77`, `PLAN-79` (preview GitHub Action inputs). Each new question took the old one's file and position, and all are `late`, so no other question's options moved (0 of 572 shared items differ in the built `questions.json`). The old ids are retired; saved answers for them are ignored. VIS-64, VIS-65, VIS-66 and GEN-157 are in the new `q-extra49.json`.

**Blind review.** A reviewer answered all 15 from the cited pages without the key and agreed with every answer. Fixes made from the review: GEN-152 (stem says "about five points", new distractor), GEN-153 (stem states the context windows), VIS-63 (two weak distractors replaced) and VIS-65 row 4 (now tests what agentic mode is for, which the cited page states).

**Chapters.** `03` gains a model router section and a note on maker-checker loops and reasoning summaries. `05` now gives the Learn figure for alt text length (under 150 characters, was ~125).

**Not done.** `verify-sources.mjs` and `page-dates.mjs` were not run (no direct network to Learn from the build machine); the evidence quotes were copied from the fetched pages. The plain-English notes for the 15 items were not reviewed independently.


## 51. Full re-audit of all 587 items (2026-12-24)

Every item (547 bank questions and 40 case questions) was checked against the Learn page it cites, fetched on 2026-12-24 (WebFetch served stored copies dated 2026-10 to 2026-12-23). For each item the key, every distractor's note, the explanation and the fit to the April 16, 2026 skills outline were checked; the outline itself is unchanged (page updated 2026-10-31). 110 of the items had no page-by-page check before this one.

**Result.** No wrong key and no item with two defensible answers. 27 items and one chapter line had a wrong, outdated or unsupported detail; all are fixed below. No answer key, option order or question position moved (0 of 587 built items changed answer; only VIS-38 changed an option's wording).

| Item | Finding | Change |
|---|---|---|
| CODE-13 | Cited a "call-center sample" that is not on Learn; missed that `extract` works only for document analyzers. | Why note and explanation rewritten; source is Content Understanding best practices. |
| VIS-38 | Said the video analyzer's Markdown holds segment descriptions; they are in the JSON. | Keyed option and explanation corrected (Markdown: transcript and key frames; JSON: segment descriptions). |
| GEN-53 | Said Activity is "bridged" for Teams; Activity is the native Microsoft 365 Agents SDK path. | Why note and explanation corrected. |
| PLAN-114 | Row 3 said Project Manager creates projects; Learn's permission table marks that ✘. | Row now names what the page states without conflict (builds, publishes agents, assigns Foundry User). |
| VIS-64 | Stem presented the retired 2025-05-01-preview API as in use; called agentic mode a "successor". | Stem in past tense; explanation says the API is retired and agentic mode is not a drop-in replacement. |
| VIS-65 | Did not say the 2025-05-01-preview API is retired. | Explanation adds it. |
| CODE-34 | Explanation claimed Foundry-emitted spans still carry content, which Learn does not state. | Explanation limited to what the tracing pages say. |
| GEN-82 | Said Foundry "retires" workflows on 1 December 2026, a date now past. | Past tense: designer and in-portal execution are no longer supported. |
| GEN-07 | Learn's reasoning page conflicts on GPT-6 models other than Astra. | Stem now uses a GPT-5 series model; why note and explanation follow. |
| GEN-130 | Row 2's no-streaming limit applies to non-hosted Foundry agent targets only. | Row and explanation say "non-hosted". |
| PLAN-57 | Why note implied Foundry User on Application Insights fixes missing results. | Role is assigned on the Foundry project's resource. |
| PLAN-60 | Said only the top-level span carries `gen_ai.agent.id`; Learn says each span. | Explanation corrected. |
| PLAN-66, PLAN-68 | The private-link page now names the search entry Foundry IQ (Microsoft.Search). | Explanations use the page's name. |
| PLAN-109 | Agent controls is in preview. | "(preview)" added. |
| CODE-25 | Autonomous mode is experimental; default of 50 autonomous turns. | Explanation adds both. |
| TXT-62 | Synthetic replacement is preview; policies came with 2025-11-15-preview. | Explanation adds both. |
| VIS-06, VIS-13 | Retirement wording went beyond the migration page. | Reworded to the migration page's terms. |
| VIS-50 | Said watermarks sit "in the pixels or waveform"; Learn says "into the content". | Explanation uses the page's wording and its list of ways metadata is lost. |
| CODE-38 | Gave a reason for recordId that Learn doesn't give. | Explanation: the caller matches results to inputs by recordId. |
| INFO-18 | Standard-analyzer behaviour was not stated. | Explanation adds it and Learn's keyword tokenizer + lowercase filter advice. |
| INFO-82 | Old REST path for Get Indexer Status. | Path is `indexers('[name]')/search.status`; history holds up to 50 runs. |
| VIS-11, VIS-49 | Cited classic-portal pages. | Sources are the current default-safety-policies and provenance-disclosure pages; VIS-49 names the current verification tools. |
| PLAN-35, CODE-52 | Cited page did not state the keyed fact. | Sources are the Foundry planning page and the speech synthesis how-to; evidence quotes updated. |
| 05-computer-vision.md | Same segment-descriptions error as VIS-38. | Corrected. |

**Kept as they are.** INFO-30's "earlier versions allowed 200" is right (service limits page) though its cited page gives only 500. Several Azure AI Search pages now say "Foundry IQ (Azure AI Search)"; the bank keeps "Azure AI Search", which is still in the page titles and URLs. Govern-tools items (PLAN-110, PLAN-115, CS8-Q2) teach a preview feature without calling it GA.

**Checks.** Build OK; 439/439 tests; length-bias 0 flagged; STE100 advisory output unchanged; C2 fails as on `main`. `verify-sources.mjs` was not run (no direct network to Learn from the build machine).

## 52. More Domain 2 questions (2026-12-27)

**Gap.** By the skill each item tests, Domain 2 (generative AI and agents) was 26.7% of the 587 items, and the exam weights it at 30–35%. By the app's domain label it was already 33.5%, because some `genai` items test Domain 1 or Domain 4 skills. Reaching 30% by skill needed at least 28 items. The new items raise the label share to 37.1% of the 579 bank questions. Practice exams still draw 17 of 51 questions from the label, so their mix doesn't change.

**32 new questions**, `GEN-158` to `GEN-192` (170, 179 and 182 are not used), all `late` in the new `q-extra50.json`. Each was written from a Learn page read through WebFetch on 2026-12-27.

| Skill | Items |
|---|---|
| 2.1a | GEN-158, GEN-159, GEN-160, GEN-161, GEN-162, GEN-175 |
| 2.1b | GEN-164, GEN-165, GEN-166 |
| 2.1c | GEN-191, GEN-192 |
| 2.1d | GEN-167, GEN-168, GEN-169 |
| 2.1f | GEN-173, GEN-174 |
| 2.2e | GEN-187, GEN-188, GEN-189 |
| 2.2f | GEN-171, GEN-172, GEN-178, GEN-190 |
| 2.3a | GEN-163, GEN-180 |
| 2.3b | GEN-176, GEN-177 |
| 2.3c | GEN-183, GEN-184, GEN-185, GEN-186 |
| 2.3d | GEN-181 |

| Domain (by skill tested) | Before | After | Exam |
|---|---|---|---|
| 1 Plan and manage | 29.1% | 27.6% | 25–30% |
| 2 Generative AI and agents | 26.7% | 30.5% | 30–35% |
| 3 Computer vision | 11.9% | 11.3% | 10–15% |
| 4 Text and speech | 14.5% | 13.7% | 10–15% |
| 5 Information extraction | 17.7% | 16.8% | 10–15% |

The count by skill is a judgment for some items, so read it as about one point either way.

**Blind review.** Two reviewers answered all 32 from the cited pages without the key and agreed with every answer. Ten items were reworded or got better distractors, and a third reviewer answered those again without the key and agreed with all ten. The main fixes: GEN-162 (a second option was a documented setup), GEN-174 (the existing connections must be removed first) and GEN-188 (Python has a built-in pause for feedback). GEN-164, GEN-171, GEN-174, GEN-186 and GEN-188 then got small wording or distractor changes, and a fourth blind check agreed with all five. After it, the GEN-186 stem was limited to GPT-5.5, because later models use cache breakpoints, and one wrong-option note each in GEN-171 and GEN-174 was reworded.

**Not done.** `verify-sources.mjs` was not run (no direct network to Learn from the build machine), so the pages and evidence quotes come from WebFetch's stored copies. The plain-English notes were not reviewed independently. The chapters were not changed.
