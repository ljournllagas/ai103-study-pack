# 01 — Exam blueprint and coverage map

**Source of truth:** [Study guide for Exam AI-103](https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/ai-103) — *Skills measured as of April 16, 2026*.
**Certification:** Microsoft Certified: Azure AI Apps and Agents Developer Associate.
**Pass:** 700/1000 · **Time:** 120 min · **Level:** Intermediate · **Prerequisites:** none.

Use this page as a checklist. Tick a box only when you can explain the item out loud, without notes, to a colleague. That is a much harder bar than recognising the words, and it is the bar the exam uses.

---

## The five domains

| # | Domain | Weight | Page |
|---|---|---|---|
| 1 | Plan and manage an Azure AI solution | **25–30%** | `02-foundry-platform.md` |
| 2 | Implement generative AI and agentic solutions | **30–35%** | `03-generative-ai-apps.md`, `04-agents.md` |
| 3 | Implement computer vision solutions | **10–15%** | `05-computer-vision.md` |
| 4 | Implement text analysis solutions | **10–15%** | `06-language-speech.md` |
| 5 | Implement information extraction solutions | **10–15%** | `07-information-extraction.md` |

Two domains carry **55–65%** of the score. If you are short on time, that is where the hours go. The three 10–15% domains are also the easiest points per hour, though — they are mostly "pick the right service" questions, which is exactly what `08-decision-tables.md` trains.

---

## Domain 1 — Plan and manage an Azure AI solution (25–30%)

### 1.1 Choose the appropriate Foundry services for generative AI and agents

- [ ] Choose an appropriate model for each task, including LLMs, small language models, multimodal models, and Foundry Tools
- [ ] Choose the appropriate Foundry services for generative tasks, grounding, vector search, agent workflows, or multimodal processing
- [ ] Choose an appropriate method for retrieval and indexing
- [ ] Choose appropriate memory, tool, and knowledge integration services for agent solutions

→ `02-foundry-platform.md` § Model choice, § Retrieval choice · `04-agents.md` § Memory and knowledge

### 1.2 Set up AI solutions in Foundry

- [ ] Design Azure infrastructure for AI apps and agent-based solutions
- [ ] Choose appropriate deployment options
- [ ] Configure model and agent deployments
- [ ] Integrate Foundry projects with CI/CD pipelines

→ `02-foundry-platform.md` § Object model, § Deployment types, § CI/CD

### 1.3 Manage, monitor, and secure AI systems

- [ ] Manage quotas, scaling, rate limits, and cost footprints for model and agent workloads
- [ ] Monitor model performance, drift, safety events, and grounding quality
- [ ] Monitor data ingestion quality, search index health, and relevance performance
- [ ] Configure security: managed identity, private networking, keyless credentials, role policies

→ `02-foundry-platform.md` § Quota and 429, § Monitoring, § Security and RBAC

### 1.4 Implement responsible AI across generative AI and agentic systems

- [ ] Configure safety filters, guardrails, risk detection, and content moderation
- [ ] Apply responsible AI instrumentation: evaluators, safety evaluations, explanation tooling
- [ ] Implement auditing through trace logging, provenance metadata, and approval workflows
- [ ] Govern agent behavior with oversight modes, constraints, and tool-access controls

→ `02-foundry-platform.md` § Guardrails · `04-agents.md` § Human oversight · `05-computer-vision.md` § RAI for multimodal

---

## Domain 2 — Implement generative AI and agentic solutions (30–35%)

### 2.1 Build generative applications by using Foundry

- [ ] Deploy and consume LLMs, small models, code models, and multimodal models
- [ ] Implement retrieval-augmented generation (RAG) in an application
- [ ] Design workflows, tool-augmented flows, and multistep reasoning pipelines
- [ ] Evaluate models and apps, including detecting fabrications, relevance, quality, and safety
- [ ] Integrate generative workflows into applications by using Foundry SDKs and connectors
- [ ] Configure an application to connect to a Foundry project

→ `03-generative-ai-apps.md`

### 2.2 Build agents by using Foundry

- [ ] Define agent roles, goals, conversation-tracking approach, and tool schemas
- [ ] Build agents that integrate retrieval, function-calling, and conversation memory
- [ ] Integrate agent tools: APIs, knowledge stores, search, content understanding, custom functions
- [ ] Implement orchestrated multi-agent solutions
- [ ] Build autonomous or semiautonomous workflows with safeguards and approval flow controls
- [ ] Integrate monitoring into deployed agents, evaluate agent behavior, and perform error analysis

→ `04-agents.md`

### 2.3 Optimize and operationalize generative AI systems

- [ ] Tune generation behavior: prompt engineering and adjusting model parameters
- [ ] Implement model reflection, chain-of-thought evaluations, and self-critique loops
- [ ] Set up observability: tracing, token analytics, safety signals, latency breakdowns
- [ ] Orchestrate multiple models, flows, or hybrid LLM and rules engines

→ `03-generative-ai-apps.md` § Tuning, § Observability

---

## Domain 3 — Implement computer vision solutions (10–15%)

### 3.1 Design and implement image- and video-generation solutions

- [ ] Generate images from text prompts and reference media
- [ ] Generate videos from text prompts and reference media
- [ ] Configure image-editing workflows: inpainting, mask-based edits, prompt-driven modifications
- [ ] Implement workflows to edit generated videos
- [ ] Select and apply appropriate generation and editing controls

### 3.2 Design and implement multimodal understanding workflows

- [ ] Analyze visual context using multimodal models
- [ ] Produce concise or detailed captions for single or multiple images
- [ ] Question-answering grounded in visual evidence
- [ ] Generate alt-text and extended image descriptions aligned to accessibility guidelines
- [ ] Configure Azure Content Understanding to extract visual characteristics
- [ ] Implement video analysis workflows that interpret video segments
- [ ] Configure single-task and pro-mode Content Understanding pipelines
- [ ] Identify objects, components, or regions within images or video

### 3.3 Implement responsible AI for multimodal content

- [ ] Filter unsafe or disallowed visual content
- [ ] Detect and mitigate indirect prompt injection via text embedded in images
- [ ] Enforce visual policy rules: watermarks, prohibited symbols, brand usage, inappropriate content

→ `05-computer-vision.md`

---

## Domain 4 — Implement text analysis solutions (10–15%)

### 4.1 Apply language model text analysis

- [ ] Extract entities, topics, summaries, and structured JSON using generative prompting and Foundry Tools
- [ ] Detect sentiment, tone, safety issues, and sensitive content
- [ ] Translate text with Azure Translator in Foundry Tools or LLM-powered translation flows
- [ ] Customize language model outputs for domain tasks: compliance summarization, domain extraction

### 4.2 Implement speech solutions

- [ ] Convert speech to text and text to speech for agentic interactions
- [ ] Integrate speech as an agent modality, including custom speech models
- [ ] Enable multimodal reasoning from audio inputs
- [ ] Translate speech into other languages using language models and Foundry Tools

→ `06-language-speech.md`

---

## Domain 5 — Implement information extraction solutions (10–15%)

### 5.1 Build retrieval and grounding pipelines

- [ ] Ingest and index content: documents, images, audio, video
- [ ] Configure semantic search, hybrid search, and vector search for grounding
- [ ] Enrich with custom or built-in skills for text, images, and layout
- [ ] Configure RAG ingestion flow, including documents and OCR
- [ ] Connect retrieval pipelines directly to workflows and agent tools

### 5.2 Extract content from documents

- [ ] Extract information using multimodal pipelines that combine OCR, layout analysis, and field extraction
- [ ] Produce clean, grounded representations for agents and RAG using Content Understanding
- [ ] Implement analyzers that generate structured or markdown output for downstream reasoning

→ `07-information-extraction.md`

---

## Gap sweep: the 20 facts people actually lose marks on

If you have one hour left, make sure you can answer all of these. Each is covered in the linked page.

| # | Fact | Page |
|---|---|---|
| 1 | Global Standard is the default; it is **not** a data-residency answer | 02 |
| 2 | Data Zone = US / EU / **APAC**; Standard (regional) = one Azure geography | 02 |
| 3 | Batch = 50% cheaper, 24-hour target, **no real-time SLA** | 02 |
| 4 | Developer tier = fine-tuned model **evaluation only**, 24-hour lifetime, no SLA | 02 |
| 5 | Fine-tuning needs both data-plane and control-plane rights → **Foundry Owner** | 02 |
| 6 | A guardrail has **four intervention points** and overrides the model's guardrail | 02 |
| 7 | Blocking level `Low` blocks **high-severity only** — least restrictive | 02 |
| 8 | Function calling does **not** execute your code; the model returns the call | 03 |
| 9 | File Search (service-managed store) vs Azure AI Search tool (your index) | 04 |
| 10 | Hybrid ≠ semantic: hybrid merges BM25 + vector by **RRF**; semantic ranker is a separate L2 rerank | 07 |
| 11 | Groundedness = "is the answer supported by retrieved context" | 03 |
| 12 | Indirect attack (XPIA) evaluator = did the model fall for injected instructions | 03 |
| 13 | Inpainting mask: the **transparent** area is regenerated | 05 |
| 14 | `input_fidelity=high` preserves a product/logo/face from a reference image | 05 |
| 15 | Content Understanding returns **markdown + schema fields with confidence and grounding** | 05 |
| 16 | Alt text: short, functional, no "image of"; decorative = empty alt | 05 |
| 17 | Phrase list first, custom speech model second | 06 |
| 18 | Document translation is **asynchronous** and uses Blob Storage | 06 |
| 19 | Integrated vectorization = chunk + embed inside the indexer, plus a vectorizer on the index | 07 |
| 20 | Agentic retrieval = LLM plans subqueries, runs in parallel, reranks, returns citations | 07 |

---

## What changed from AI-102 (if you are migrating)

You do not need AI-102 knowledge, but ex-AI-102 candidates tend to over-index on the old service-per-task model. The shift:

| AI-102 thinking | AI-103 thinking |
|---|---|
| "Which Cognitive Service does this?" | "Which Foundry capability, model, or tool does this?" |
| Services are separate resources | Foundry Tools live inside one **Foundry resource** |
| Custom Vision / Video Indexer / QnA Maker | Gone from the outline; replaced by multimodal models + **Content Understanding** |
| LUIS / CLU as the intent answer | Function calling and tool selection by an LLM |
| "Train a model" | "Choose a model, ground it, evaluate it, govern it" |

Older product names still appear as **distractor options** in questions. When both an old and a Foundry-native option are listed, the Foundry-native one is almost always correct.
