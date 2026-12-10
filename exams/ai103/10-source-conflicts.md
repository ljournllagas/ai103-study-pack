# 10 — Source conflicts audit

The brief was: *check for conflicting truths, but the ultimate truth comes from Microsoft.*

This page records every material disagreement I found between the five sources and Microsoft Learn, states the ruling, and gives the evidence. Read it **before** you memorise anything from a community source — three of the claims below are actively wrong and would cost you marks.

## Sources audited

| # | Source | Type | Date stamp |
|---|---|---|---|
| S1 | [Microsoft Learn — AI-103 study guide](https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/ai-103) | **Authoritative for exam scope** | skills measured 16 Apr 2026; page updated 31 Oct 2026 |
| S2 | [Microsoft Learn — AI-103T00 course](https://learn.microsoft.com/en-us/training/courses/ai-103t00) + its 4 learning paths | Authoritative for taught content | updated Oct 2026 |
| S3 | [pratip-bagchi/ai-103-study-guide](https://github.com/pratip-bagchi/ai-103-study-guide/tree/main/AI-103-StudyGuide) (7 Markdown chapters) | Community study guide | no date in repo |
| S4 | [rishabkumar.com — AI-103 notes](https://rishabkumar.com/notes/azure-ai-apps-and-agents-developer-associate/) | Community notes | 7 Oct 2026 |
| S5 | [certiace.com — AI-103 study guide](https://certiace.com/study-guides/ai-103) | Vendor study guide | references the Apr 2026 outline |
| S6 | [sefstratiou-ai.github.io — practice exam](https://sefstratiou-ai.github.io/ai-103-practice-exam/) | Community question bank (226 questions, 51 per attempt) | "aligned to Microsoft's April 2026 skills outline" |

**Rule applied throughout:** S1 decides *what is examinable*. Microsoft product documentation decides *what is true*. When S3–S6 disagree with either, Microsoft wins. When S1 and the product docs disagree (usually a rename), the **exam-era wording wins for answering**, and the new name is noted so you are not confused by a distractor.

---

## Conflict 1 — What counts as a "small language model" 🔴 wrong

**Claim (S3, Chapter 1):** *"Small Language Models (e.g., `gpt-4.1-nano`)"*.

**Microsoft:** the SLM category is the **Phi family** (and similar compact models), positioned for cost/latency/edge and runnable via **Foundry Local**. `gpt-4.1-nano` is a *small variant of a flagship LLM*, not Microsoft's SLM category. The exam bullet says *"LLMs, small language models, multimodal models, and Foundry Tools"* — four distinct classes.

**Ruling:** answer **Phi / Foundry Local** when the stem says "small language model", "on-device", "edge", "offline", or "cheapest model that runs locally". Answer a *nano/mini flagship* variant when the stem says "cheapest model in the same family with the same API". Do not offer `gpt-4.1-nano` as an example of an SLM.

**Why it matters:** an option like "deploy Phi-3 to Foundry Local" is the intended answer for edge/offline questions, and a candidate who thinks nano = SLM will pick wrong.

---

## Conflict 2 — Which role can fine-tune and deploy 🔴 outdated names, right idea

**Claim (S3, Chapter 1):** *"Fine-tuning requires the **Azure AI Owner** role; AI Users may train models but only AI Owners may deploy them."*

**Microsoft (RBAC for Foundry):** *"To fine-tune a model you need both data plane and control plane permissions. Deploying a fine-tuned model is a control plane permission. Therefore the only built-in role with both is **Foundry Owner**… or assign **Foundry User** for data plane and **Foundry Account Owner** for control plane."* The doc also states the roles were **renamed in 2026** from `Azure AI User/Owner/Account Owner/Project Manager` with **unchanged role IDs**.

**Ruling:** the substance is right, the name is stale. If an option says **Azure AI Owner**, it is the *same role* as **Foundry Owner** and may be the correct answer in older question wording. If both appear, prefer **Foundry Owner**. The two-role combination (Foundry User + Foundry Account Owner) is also valid and is the least-privilege answer.

---

## Conflict 3 — "Speech cannot be translated to text in one step" 🔴 wrong

**Claim (S3, Chapter 4):** *"Direct LLM speech translation (audio in → text out in another language) is not available as a single end-to-end step. Speech must always be transcribed to text first…"*

**Microsoft (What is Azure Speech):** the **Azure LLM Speech** model on the **fast transcription** endpoint *"supports `transcribe` to convert pre-recorded audio into text and **`translate` to convert pre-recorded audio into text in a specified target language**."* Separately, **speech translation** supports speech→speech and speech→text.

**Ruling:** the claim is false. There **is** a single-step audio→foreign-text operation, and a single-step speech→speech translation. Learn this mapping:

| Need | Answer |
|---|---|
| Recorded audio → text in another language, one call | **Azure LLM Speech `translate`** (fast transcription, enhanced mode) |
| Live speech → spoken output in another language | **Speech translation** (speech-to-speech) |
| Maximum control / custom terminology | STT → Translator → (optional) TTS |

---

## Conflict 4 — "Pro mode" vs "agentic mode" 🟡 successor

**Claim (S1 study guide and S3):** *"Configure single-task and **pro-mode** Content Understanding pipelines."*

**Microsoft (Content Understanding overview, Oct 2026):** the preview capability is described as **agentic mode** (API `2026-06-01-preview`), for *"complex reasoning over document evidence"*; GA API `2025-11-01` covers stable multimodal extraction.

**Microsoft (agentic mode, migrate from pro mode):** pro mode exists only in the retired `2025-05-01-preview` API, and agentic mode *"isn't a drop-in replacement"*. The initial preview takes one input file per request, so a workflow that relies on multiple input documents or reference data must confirm support before migrating.

**Ruling:** a successor, not a plain rename. **The exam says "pro mode"** — do not reject an option for using that word, and do not be thrown by "agentic mode" either. The discriminator is the capability: *multistep reasoning over document evidence*, versus *one straightforward extraction task*. Do not carry pro mode's multiple-document and reference-data scenarios over to agentic mode as facts.

---

## Conflict 5 — "Semantic search" conflated with vector search 🟠 imprecise

**Claim (S3, Chapter 1 table):** *"Semantic Search — Intent-based retrieval… ML-driven relevance ranking that understands context/meaning"*, listed alongside vector and hybrid as if they were alternatives.

**Microsoft / Azure AI Search:** three separable mechanisms:

| Mechanism | What it actually is |
|---|---|
| **Vector search** | kNN over embeddings — semantic similarity |
| **Hybrid search** | BM25 **+** vector, fused by **RRF** |
| **Semantic ranker** | an **L2 re-ranking** pass over the top results, requiring a **semantic configuration**, which also produces captions/answers |

**Ruling:** the S3 table blurs vector and semantic. The exam distinguishes them. Memorise: **vector = embeddings; hybrid = RRF fusion; semantic ranker = L2 rerank.** And *hybrid is not semantic* (S4 gets this right, S3 does not).

---

## Conflict 6 — "Foundry retains context across interactions" 🟠 misleading

**Claim (S3, Chapter 1):** *"**Memory** — Foundry retains contextual information across interactions without repeated input."*

**Microsoft:** conversation state is tracked per **conversation/thread** (service-side with the Responses API). **Long-term memory across conversations is a feature you configure** — a memory tool or your own store (Cosmos DB, Redis, vector store). It is not automatic.

**Ruling:** answer "add long-term memory" for cross-session recall, and "conversation state / `previous_response_id`" for within-conversation recall. Never assume memory is on by default.

---

## Conflict 7 — "1,400 tools in the Foundry catalog" 🟠 unverifiable

**Claim (S3, Chapter 1):** *"a catalog of over 1,400 tools through public and private catalogs"*.

**Microsoft:** documents a **tool catalogue** of specific, named tools plus **toolboxes** for curating and sharing them; I could not find a current authoritative count. Counts like this are marketing figures that change monthly.

**Ruling:** never answer a question based on a tool *count*. Answer based on the tool's **function** (`08-decision-tables.md` §4). If an option hinges on a number, it is a distractor.

---

## Conflict 8 — "Classic agents retire 31 March 2027" 🟠 unverified

**Claim (S4):** *"Classic agents are deprecated and retire March 31, 2027, but exam questions may still show thread/run code."*

**Microsoft:** current docs describe **prompt agents / voice agents / hosted agents / ephemeral agents** and the **Responses API** as the forward path; the classic thread→message→run surface still appears in older material. I could not confirm the specific retirement date in current documentation.

**Ruling:** the *advice* is sound — know both vocabularies — but do not memorise the date. If a question shows `threads.create` + `runs.create_and_process`, answer the behavioural question (state ownership, isolation, persistence), not the syntax.

---

## Conflict 9 — DALL·E 3 retirement date 🟠 unverified

**Claim (S3, Chapter 3):** *"The DALL-E 3 model was retired on 4 March 2026."*

**Microsoft:** the image-generation story in current docs and the AI-103 vision learning path is the **gpt-image family** and **Sora 2**; DALL·E does not appear in the current path.

**Ruling:** the direction is right — **answer gpt-image, not DALL·E** — but do not assert the retirement date. Model availability is per-region and changes; the exam tests the class.

---

## Conflict 10 — Exam logistics from a vendor site 🟡 plausible, unofficial

**Claim (S5):** *"Typically 40 to 60 questions… multiple choice, multiple select, drag and drop, build list, hot area, case studies, possibly labs"*, *"Microsoft Learn is available within the exam"*.

**Microsoft:** the certification page confirms **100 minutes**, **700 to pass**, **proctored**, **may contain interactive components**, and 10 languages. Question count and format mix are **not** published per exam.

**Ruling:** treat question count as an estimate, not a fact. The 100-minute and 700/1000 figures are official. "Microsoft Learn available during the exam" is true for role-based exams and is a real strategy lever — but the timer keeps running (see `12-exam-day.md`).

---

## Conflict 11 — Temperature range 🟡 minor

**Claim (S4):** *"Temperature (0.0–1.0)"*.

**Microsoft:** many chat deployments accept **0–2**; reasoning models effectively ignore temperature/top_p. Either way, the exam point is *"low for extraction, higher for creative, and don't tune temperature and top_p together"*.

**Ruling:** the range is not examinable; the behaviour is.

---

## Conflict 12 — Fine-tune model table 🟡 will be stale

**Claim (S3, Chapter 2):** a table of fine-tunable models with methods and GA/preview status.

**Microsoft:** supports SFT, DPO and RFT, uses **LoRA**, accepts **JSONL UTF-8 with BOM, < 512 MB**, and the exact model list changes.

**Ruling:** memorise the **methods and the data-format constraints**, not the SKUs. A question that depends on a specific model's fine-tunability is rare; a question about SFT vs DPO vs RFT or about the file format is common.

---

## Where the community sources are *right* and worth keeping

Not everything outside Microsoft is suspect. These specific claims were checked and hold:

| Claim | Source | Verified against |
|---|---|---|
| Function calling does not execute your code | S4 | Responses/function-calling contract |
| Hybrid = BM25 + vector fused by RRF; semantic ranker is separate | S4 | Azure AI Search docs |
| Vector field dimensions must match the embedding model | S4 | Index schema rules |
| Content filters check input **and** output | S4 | Guardrails intervention points |
| Phrase list first, custom speech model second | S4 | Speech customisation guidance |
| Document translation is async and uses Blob Storage | S4 | Translator document translation |
| Groundedness = supported by retrieved context | S4, S3 | Built-in evaluators reference |
| File Search (managed store) vs AI Search tool (your index) | S4 | Agent tool catalogue |
| Content Understanding outputs markdown + schema fields + confidence | S3, S5 | CU overview |
| Agent Framework replaces Semantic Kernel + AutoGen | S4 | Agent Framework docs |
| Integration tests over mocks; test behaviour | S5 (indirectly, via study plan) | general engineering practice |
| Prompt Shields = jailbreak + indirect attack; spotlighting = lower trust | S4 + S3 `ThingsToRemember` | Guardrails risk table |

---

## How to resolve a conflict *during* the exam

You will not have this page open. Use these five rules:

1. **The option that matches Microsoft's documented behaviour wins**, even if a study guide said otherwise.
2. **Prefer the Foundry-native name** when an old service and a new capability are both offered.
3. **Prefer the mechanism over the marketing word.** "Semantic", "intelligent", "smart" mean nothing; *rerank*, *embed*, *filter*, *chunk* mean something.
4. **If a claim depends on a date, a count, or a SKU, it is probably a distractor.** The exam tests durable behaviour.
5. **If two options are both true, the differentiator is the stated constraint** — cost, latency, residency, security, or effort. Re-read the last sentence of the stem.
