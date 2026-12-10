# 08 — Decision tables (the night-before page)

Everything on this page is a lookup, not an explanation. Explanations live in `02`–`07`. If you only read one file before the exam, read this one.

---

## 1. Master table — the question stem tells you the answer

Read the **last sentence** of the question first. It contains the constraint (cheapest / most secure / least effort / must stay in region). Then scan this table.

| The stem says… | Answer |
|---|---|
| "default", "lowest price", "newest model first" | **Global Standard** |
| "data must stay in the EU / US / APAC" | **Data Zone Standard** (or Data Zone Provisioned if throughput too) |
| "must stay in a specific Azure region or geography" | **Standard** / **Regional Provisioned** |
| "predictable latency", "consistent high throughput", "guaranteed" | **Provisioned (PTU)** |
| "millions of documents overnight", "not time-sensitive", "half the cost" | **Global Batch** (or Data Zone Batch) |
| "evaluate a fine-tuned model cheaply" | **Developer** tier |
| "prototype without deploying" | **Instant access** (preview) |
| "429 Too Many Requests" | Honour `Retry-After` → exponential backoff → raise quota → multiple deployments behind APIM |
| "load balance across deployments", "token limits per team", "semantic cache" | **Azure API Management as AI gateway** |
| "no keys", "most secure auth", "no secrets in code" | **Managed identity + Entra ID**, `DefaultAzureCredential` |
| "disable key access" | set `disableLocalAuth`, use Entra |
| "no public internet" | **Private endpoint** + disable public network access |
| "agent must reach a private data source" | **VNet integration / BYO VNet** |
| "who can see quota" | **Cognitive Services Usages Reader** at **subscription** scope |
| "developer needs to build but not deploy models" | **Foundry User** |
| "must publish agents" | **Foundry Project Manager** (minimum) |
| "fine-tune AND deploy the model" | **Foundry Owner** (or Foundry User + Foundry Account Owner) |
| "end users only invoke the agent" | **Foundry Agent Consumer** |
| "isolate two teams' agents" | separate **projects** |
| "separate quota and network per team" | separate **Foundry resources** |
| "agent answers from a few PDFs, least effort" | **File Search** |
| "agent answers from our existing enterprise index" | **Azure AI Search tool** |
| "latest news / current price" | **Web search / Grounding with Bing** |
| "analyse a CSV", "make a chart", "do the maths" | **Code Interpreter** |
| "call our internal service in our own process" | **Function calling** |
| "existing REST API with an OpenAPI 3 spec, no custom code" | **OpenAPI tool** |
| "reuse tools across agents/frameworks" | **MCP tool** (or a **toolbox** if many agents share them) |
| "one toolset for many agents, no duplicated credentials" | **Toolbox** |
| "thousands of tools, context window too small" | **Tool search** inside a toolbox |
| "human must approve before the action" | `require_approval="always"` / approval step / `approval_mode="always_require"` |
| "orchestrator delegates to specialists, keeps ownership" | **Connected agents / agent-as-tool** |
| "transfer the customer to a billing specialist" | **Handoff orchestration** |
| "several agents work in parallel, compare results" | **Concurrent orchestration** |
| "draft then review, fixed order" | **Sequential orchestration** |
| "roundtable, iterative refinement" | **Group chat orchestration** |
| "open-ended goal, unknown subtasks" | **Magentic orchestration** |
| "repeatable multi-agent process, built visually, no code, with approvals" | **Foundry workflow** (not supported for hosted agents; retires 1 Dec 2026) |
| "keep a visual low-code designer after the Foundry workflow designer retires" | **Azure Logic Apps** (code-first: Microsoft Agent Framework) |
| "agents built on different platforms must interoperate" | **A2A** |
| "tools from a third-party server" | **MCP** |
| "reverse the hallucination / fabrication" | **Groundedness** evaluator + groundedness detection; fix retrieval |
| "did retrieval fetch the right chunks" | **Retrieval** evaluator |
| "user tries to jailbreak" | **Prompt Shields — user prompt attack** |
| "instructions hidden in a document/email/image" | **Prompt Shields — indirect attack (XPIA)**; treat content as data; spotlighting |
| "content must stay usable but not be obeyed" | **Spotlighting** |
| "output reproduces lyrics or licensed code" | **Protected material** detection/evaluator |
| "reliable JSON matching a schema" | **Structured outputs** (strict JSON schema) |
| "deterministic, less creative" | lower `temperature` (and don't also change `top_p`) |
| "agent chose the wrong tool" | improve **tool descriptions/schemas**; reduce tool count |
| "agent passes wrong arguments" | **Tool Input Accuracy** evaluator + stricter schema |
| "agent forgets between sessions" | **long-term memory** |
| "conversation history must survive a restart / not be resent" | **Responses API conversations** / service-side state |
| "threads and files must be in our Cosmos DB and Storage" | **Standard agent setup / bring your own resources** |
| "best relevance for RAG" | **hybrid + semantic ranker** |
| "exact part numbers, error codes" | **keyword (BM25)** |
| "paraphrase, multilingual, meaning" | **vector** |
| "least code to chunk and embed on ingest" | **integrated vectorization** |
| "scanned PDFs in the index" | **OCR skill + Text Merge**, or Document Layout, or Content Understanding |
| "custom logic during indexing" | **custom Web API skill** (Azure Function) |
| "multi-part question needing several searches" | **agentic retrieval** / Foundry IQ knowledge base |
| "shared permission-aware knowledge for many agents" | **Foundry IQ** |
| "extract fields + markdown from docs/images/video for agents" | **Content Understanding** |
| "cross-document reasoning / validate against a reference table" | **Content Understanding pro mode** (exam wording; its successor, agentic mode, takes one input file) |
| "invoice / receipt / ID fields" | **Document Intelligence prebuilt** |
| "edit only part of an image" | image edit **with a mask** (inpainting) |
| "keep the product/logo/face identical" | reference image + **`input_fidelity=high`** |
| "generate a video" | **Sora-class model**, async job |
| "small targeted change to a generated clip" | **remix** (not regenerate) |
| "video job failed" | read **`failure_reason`**; reword the prompt if content filtering fired |
| "Sora job rejected; reference photo shows a person" | **input images with human faces are rejected** |
| "redact PII at scale" | **Azure Language PII detection** |
| "translate Word/PDF and keep formatting" | **Translator document translation** (async, Blob) |
| "company terminology in translation" | **glossary / Custom Translator** |
| "speech misrecognises product names, no training data" | **phrase list** |
| "accents and noise still fail" | **custom speech model** |
| "change pronunciation, pauses, speaking style" | **SSML** |
| "low-latency voice agent, barge-in" | **Voice Live** / realtime speech model |
| "transcribe a recorded file quickly" | **fast transcription** |
| "transcribe 10,000 hours asynchronously" | **batch transcription** |
| "trace latency per tool call and token usage" | **tracing** (OpenTelemetry → Application Insights) |
| "run evals automatically before deploy" | **evaluation step in CI/CD** |
| "quality got worse over time" | **continuous evaluation** on production sample / drift detection |
| "evaluator scores on live traffic, capped per hour" | **continuous evaluation rule** + **`max_hourly_runs`** (default 100/h) |
| "enriched skill text must appear in the index" | **output field mappings** (field mappings copy as-is, before enrichment) |
| "index changes searchable within minutes, no push code" | **indexer on a schedule** (as often as every five minutes) |

---

## 2. Deployment types

| | Global | Data Zone (US/EU/APAC) | Regional (geography) |
|---|---|---|---|
| **Pay per token** | Global Standard | Data Zone Standard | Standard |
| **Reserved PTU** | Global Provisioned | Data Zone Provisioned | Regional Provisioned |
| **Batch (−50%, 24 h)** | Global Batch | Data Zone Batch | — |
| **Fine-tune eval only** | Developer tier (any region, 24 h, no SLA) | | |

Memory hooks: **Standard** = shared, pay-as-you-go · **Provisioned** = reserved, predictable · **Batch** = async, cheap · **Global** = max scale · **Data Zone** = zone · **Regional** = geography · **Developer** = testing only.

---

## 3. Roles

| Role | Build in project | Manage models | Publish agents | Invoke agents | Assign roles |
|---|---|---|---|---|---|
| Foundry Agent Consumer | ✘ | ✘ | ✘ | ✔ | ✘ |
| Foundry User | ✔ | ✘ | ✘ | ✔ | ✘ |
| Foundry Project Manager | ✔ | ✘ | ✔ | ✔ | ✔ (Foundry User only) |
| Foundry Account Owner | ✘ | ✔ | ✘ | ✘ | ✔ (limited) |
| Foundry Owner | ✔ | ✔ | ✔ | ✔ | ✔ |
| Contributor | ✘ | ✔ | ✘ | ✘ | ✘ |
| Owner | ✘ | ✔ | ✔ | ✘ | ✔ (any) |

Renamed from *Azure AI User / Owner / Account Owner / Project Manager* — same IDs.

---

## 4. Agent tools

| Need | Tool | Who executes |
|---|---|---|
| A few uploaded files | File Search | service |
| Your own governed index | Azure AI Search | service |
| Public web, current | Web search / Bing grounding | service |
| Maths, data, charts | Code Interpreter | service (sandbox) |
| Your in-process code | Function calling | **your app** |
| REST API with a spec | OpenAPI | service |
| Remote tool server | MCP | MCP server |
| Shared enterprise knowledge | Foundry IQ knowledge base | service |
| M365 docs / collaboration signals | SharePoint / Work IQ | service |
| Fabric analytics | Fabric data agent / Fabric IQ | service |
| Another agent | Connected agents / A2A | service |
| Legacy UI, no API | Browser automation / computer use | service |
| Reusable multi-step workflow | Skills (preview) | service |

---

## 5. Evaluators

| You want to know… | Evaluator |
|---|---|
| Answer supported by context | **Groundedness** (1–5) / **Groundedness Pro** (binary, no model needed) |
| Retrieval quality | **Retrieval**, **Document Retrieval** |
| On-topic answer | **Relevance** |
| Readability / logical flow | **Fluency**, **Coherence** |
| Match to reference | **Similarity**, F1, BLEU, GLEU, ROUGE, METEOR |
| Nothing missing | **Response Completeness** |
| Fell for injected instructions | **Indirect Attack (XPIA)** |
| Copyright leak | **Protected Materials** |
| Vulnerable generated code | **Code Vulnerability** |
| Agent followed instructions | **Task Adherence** |
| Agent finished the task | **Task Completion** |
| Understood the user | **Intent Resolution** |
| Right tool, right args, efficiently | **Tool Call Accuracy** (+ Selection / Input Accuracy / Output Utilization / Success) |
| Whole-conversation quality | **Customer Satisfaction** |
| Custom weighted criteria | **Rubric** |

Canonical bundles: RAG → *Retrieval + Groundedness + Relevance + safety*. Agents → *Output Quality + Tool Use Quality + Rubric + safety*. Translation → *BLEU + METEOR + Fluency + Coherence*.

---

## 6. Search query modes

| Mode | Mechanism | Use |
|---|---|---|
| Simple / full-text | BM25 keyword | exact identifiers, codes, names |
| Vector | cosine on embeddings | meaning, paraphrase, multilingual |
| **Hybrid** | BM25 + vector, **RRF** | **default for RAG** |
| Semantic ranker | **L2** rerank of top results, captions, answers | best relevance; needs semantic config |
| Agentic retrieval | LLM plans subqueries → parallel → rerank → merge + citations | complex/multi-part questions |

---

## 7. Speech

| Requirement | Answer |
|---|---|
| Live microphone | real-time transcription |
| One recorded file, synchronous | fast transcription |
| Translate while transcribing | Azure LLM Speech `translate` |
| Huge volume, async | batch transcription |
| Domain words, instant fix | phrase list |
| Accents/noise, still failing | custom speech model |
| Control pronunciation/pauses/rate/pitch/style | SSML |
| Brand voice | custom neural voice (**limited access**) |
| Speech → other language, spoken | speech translation (speech-to-speech) |
| Low-latency conversation with barge-in | Voice Live / realtime model |
| Score a learner's pronunciation | pronunciation assessment |
| Emotion/tone/environment from audio | multimodal audio reasoning |

---

## 8. Content Understanding vs Document Intelligence

| Requirement | Pick |
|---|---|
| Invoice, receipt, ID, business card | Document Intelligence prebuilt |
| Custom form, fixed layout, few samples | DI custom template |
| Many layouts, many samples | DI custom neural |
| Markdown for RAG **and** schema fields **and** confidence **and** grounding | **Content Understanding** |
| Images, audio, or video | **Content Understanding** |
| Cross-document reasoning / validate vs reference data | **Content Understanding pro mode** (exam wording; its successor, agentic mode, takes one input file) |
| Classify then route to different extraction | Content Understanding classification |

---

## 9. Responsible AI controls

| Risk | Control |
|---|---|
| Harmful text | content harms: hate, sexual, violence, self-harm (severity 0–7 → blocking level) |
| Jailbreak by user | **Prompt Shields — user prompt attack** |
| Injected instructions in content | **Prompt Shields — indirect attack (XPIA)** |
| Model must distrust 3rd-party content but still use it | **Spotlighting** |
| Ungrounded answer | groundedness detection (**retires 30 Apr 2027**) / groundedness evaluator |
| Copyrighted text or code | **protected material** (text / code) |
| Personal data in output | **PII** control / Azure Language redaction |
| Agent drifting from instructions | **task adherence** |
| Unsafe image | analyze image (severity threshold) |
| Generated media provenance | **C2PA content credentials** + watermark |
| Unsafe agent action | approval flow + tool allow-list + scoped identity |

**Intervention points:** user input · tool call · tool response · output. **Actions:** annotate (models) · annotate+block (models and agents). **Blocking levels:** Off < Low (blocks high only) < Medium (medium+high) < High (all).

---

## 10. Numbers worth remembering

| Number | Meaning |
|---|---|
| **700 / 1000** | pass score |
| **100 min** | exam time |
| **25–35%** gen AI + agents / 25–30% plan / 10–15% × 3 | domain weights |
| **50%** | batch discount |
| **24 h** | batch target turnaround · developer-tier lifetime |
| **< 512 MB** | *(legacy limit — current docs make file size model-specific; check the model)* |
| JSONL, one conversation per line | fine-tuning data format (separate training + validation files) |
| **1024², 1024×1536, 1536×1024** | image sizes |
| **1–10** | images per request |
| **720×1280 / 1280×720** | video portrait / landscape |
| **1–5 minutes** | typical Sora render time; raise the polling timeout, do not treat it as a failure |
| **100 per hour** | default cap on continuous evaluation runs (`max_hourly_runs`) |
| **5 minutes** | shortest indexer schedule; faster means the push model |
| **~50** | results the semantic ranker reranks |
| **minimal / low / medium** | agentic retrieval reasoning effort (set it explicitly; don't assume a default) |
| **4** | guardrail intervention points |
| **0–7** | content-safety severity scale |
| **30 Apr 2027** | groundedness detection retirement |

---

## 11. Elimination heuristics when you don't know

1. **Anything with "store the key in code/config" is wrong** when managed identity is offered.
2. **Anything that makes an LLM do deterministic arithmetic or lookup is wrong** when a tool or rule engine is offered.
3. **Anything that uses fine-tuning to add facts is wrong**; RAG is the knowledge answer.
4. **Anything that says "the model executes the function" is wrong.**
5. **Anything that leaves the data zone is wrong** when residency is stated.
6. **Anything that requires public network access is wrong** when "no public internet" is stated.
7. **The option with the most moving parts is usually wrong** when the stem says "least effort" or "minimal code".
8. **Prefer the Foundry-native option** over an old service name when both are offered.
9. **Prefer the option that adds a control** over the one that removes one, in any security or safety question.
10. If two options are technically true, the differentiator is almost always **cost, latency, residency, or operational effort** — re-read the stem for which one is stated.
