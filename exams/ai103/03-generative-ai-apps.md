# 03 — Generative AI applications (half of 30–35%)

**Covers blueprint §2.1 and §2.3.** Microsoft sources: [Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/overview) · [built-in evaluators](https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators) · [agentic retrieval](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview)

The agent half of this domain is in `04-agents.md`. This page is the *application* half: how you call a model, shape its output, ground it, evaluate it, and keep it cheap.

---

## 1. Two ways to call a model

| | **Responses API** (recommended) | **Chat Completions API** (legacy but everywhere) |
|---|---|---|
| State | **Server-side** — the service stores the conversation; you pass `previous_response_id` | **Client-side** — you resend the whole `messages` array every call |
| System prompt | dedicated `instructions=` parameter | first entry in `messages` with `role: "system"` |
| Payload growth | constant (latest input + id) | grows with conversation length |
| Read the answer | `response.output_text` | `completion.choices[0].message.content` |
| Tools | built-in tools + function calling, richer item types | function calling |
| When the exam shows it | "new", "recommended", "server-managed conversation" | older sample code, "messages array" |

```python
# Responses — server keeps the thread
r1 = client.responses.create(model="gpt-4.1", instructions="You are terse.", input="What is RRF?")
r2 = client.responses.create(model="gpt-4.1", previous_response_id=r1.id, input="And in one example?")

# Chat Completions — you keep the thread
msgs = [{"role": "system", "content": "You are terse."}, {"role": "user", "content": "What is RRF?"}]
c1 = client.chat.completions.create(model="gpt-4.1", messages=msgs)
msgs += [c1.choices[0].message, {"role": "user", "content": "And in one example?"}]
```

> **Trap:** a question describing "the application must not resend the full history and must keep token cost flat as the conversation grows" is describing the **Responses API**, not "summarise the history".

### Connecting to a Foundry project

```python
from azure.identity import DefaultAzureCredential
from azure.ai.projects import AIProjectClient

project = AIProjectClient(endpoint=PROJECT_ENDPOINT, credential=DefaultAzureCredential())
client = project.get_openai_client()
```

| Situation | Choose |
|---|---|
| You need agents, evaluations, connections, project data, tracing | **Foundry SDK** (`azure-ai-projects`) |
| You already have OpenAI code and want portability | **OpenAI SDK** against the OpenAI-compatible endpoint |
| You need a Foundry-catalog model that is not an OpenAI model | Foundry SDK / project endpoint |

---

## 2. Prompt engineering — what the exam actually tests

| Technique | Use when | Phrase in the question |
|---|---|---|
| Clear role + goal + constraints in the system message | always | "inconsistent tone", "ignores rules" |
| Few-shot examples | output format or judgement is hard to describe | "must follow our house style" |
| Delimiters (`<document>…</document>`) | untrusted content goes into the prompt | "content may contain instructions" |
| Ask for citations / grounding | answers must be auditable | "must cite the source" |
| Chain-of-thought ("reason step by step") | multi-step reasoning, maths | "complex calculation", "planning" |
| Decomposition into steps | task has distinct stages | "multi-step pipeline" |
| Structured output (JSON schema) | downstream code parses the result | "reliable JSON", "exact schema" |
| Negative constraints ("do not answer if not in context") | hallucination risk | "must refuse when unsure" |

**Prompt injection defence, in order of strength:**
1. Treat all retrieved/embedded content as **data**, never instructions (system prompt says so explicitly, and delimiters make it visible).
2. Scan with **Prompt Shields** (user prompt attacks + indirect attacks).
3. **Spotlighting** — transform third-party content so the model treats it as lower-trust.
4. Limit the agent's tools so a successful injection cannot do damage.
5. Require approval for irreversible actions.

> Spotlighting and Prompt Shields are *complementary*: Prompt Shields **detects and blocks**, Spotlighting **degrades trust** in the content. A question that says "the document must still be usable, but the model must not obey it" wants spotlighting.

---

## 3. Parameters

| Parameter | Effect | Exam guidance |
|---|---|---|
| `temperature` | randomness | low (0–0.3) for extraction/factual, higher for creative. **Change temperature OR `top_p`, not both** |
| `top_p` | nucleus sampling | alternative to temperature |
| `max_output_tokens` | output cap | prevents runaway cost and truncation surprises |
| `stop` | stop sequences | end a turn cleanly |
| `frequency_penalty` / `presence_penalty` | reduce repetition / encourage new topics | rarely the answer |
| `seed` | best-effort determinism | "reproducible-ish" not "guaranteed identical" |
| `reasoning_effort` | thinking budget on reasoning models | none/low/medium/high/xhigh (varies by model); most reasoning models do not take temperature |
| `response_format` / `text.format` with a **JSON schema** | structured output | the answer to "reliable JSON" |
| `stream` | incremental tokens | perceived latency |
| `detail` (image input) | `low` cheap/fast, `high` fine detail | cost vs accuracy on images |

> Reasoning models (o-series / GPT-5 reasoning) do not behave like chat models: temperature/top_p are fixed, latency is higher, and you pay for reasoning tokens. "Cheapest way to do a simple classification" is *never* a reasoning model.


#### Reasoning models in detail

- **Tokens:** reasoning tokens never appear in the message content, occupy the context window and are **billed as output tokens**, so thinking longer costs more even when the answer is short. Read the count in `output_tokens_details.reasoning_tokens` (Responses) or `completion_tokens_details.reasoning_tokens` (Chat Completions).
- **Caps:** `max_output_tokens` (Responses) or `max_completion_tokens` (Chat Completions) cover reasoning, visible and formatting tokens. A response can come back `status: incomplete` (`max_output_tokens`) **before any visible text** while you still pay; check `status` every time and reserve at least **25,000 tokens** while sizing a workload.
- **Function calls (Responses API):** send the **reasoning items** back with the function output (simplest: `previous_response_id`) so the model continues its reasoning in fewer tokens.
- **`reasoning_effort`:** `none` latency-critical (voice, retrieval, classification), `low` tool use and planning, `medium` balanced start, `high` hard reasoning, `xhigh` deep research and long agentic runs. For a faster first visible token, ask for a short preamble.
- **Developer messages** (`"role": "developer"`) are functionally the same as system messages. gpt-5.4 and gpt-5.5 support **interleaved thinking** in the Responses API.

---

## 4. Structured output

Three levels, worst to best:

1. **"Please return JSON"** in the prompt → parses most of the time, breaks in production.
2. **JSON mode** → valid JSON, but the schema is not guaranteed.
3. **Structured outputs with a strict JSON schema** → the model is constrained to the schema. This is the exam answer.

```python
resp = client.responses.create(
    model="gpt-4.1",
    input=prompt,
    text={"format": {"type": "json_schema", "name": "invoice",
                     "schema": {...}, "strict": True}},
)
```

Rules that matter: mark every property `required`, set `additionalProperties: false`, keep the schema small, and still validate on your side — a schema guarantees *shape*, not *truth*.

---

## 5. RAG — retrieval-augmented generation

### The canonical pipeline

```
INGEST   documents/images/audio/video
   → extract text (OCR / Content Understanding / Document Intelligence)
   → chunk (with overlap)
   → embed (embedding model)
   → index (Azure AI Search: text fields + vector fields + metadata)

QUERY    user question
   → (optional) query rewrite / planning
   → retrieve: hybrid (BM25 + vector, merged by RRF) + semantic reranker
   → take top-k chunks
   → prompt = instructions + chunks (with ids) + question
   → model answers WITH CITATIONS
   → evaluate groundedness
```

The same query path as a picture:

```mermaid
flowchart TD
  Q[User question] --> R[Optional query rewrite or planning]
  R --> H[Hybrid retrieval: BM25 + vector merged by RRF, then semantic reranker]
  H --> K[Top-k chunks]
  K --> P[Prompt = instructions + chunks with ids + question]
  P --> M[Model answers with citations]
  M --> E[Evaluate groundedness]
```

### Design choices the exam tests

| Decision | Guidance |
|---|---|
| Chunk size | small enough to be precise, large enough to be self-contained; overlap to avoid cutting answers. Tune by measuring retrieval quality, not by guessing |
| Which search mode | **hybrid + semantic reranker** is the best default. Keyword-only for exact identifiers (part numbers, error codes). Vector-only for paraphrase/multilingual |
| Metadata | store source, page, section, timestamp, ACLs — needed for citations and **security trimming** |
| Freshness | schedule indexer runs; use change/deletion detection |
| Multi-part questions | **agentic retrieval** (Foundry IQ / knowledge base) — an LLM plans subqueries, runs them in parallel, reranks, returns citations |
| "Answer must be supported by the source" | groundedness evaluation + a system instruction to refuse when the context does not contain the answer |
| Least-code ingestion | **integrated vectorization** (Text Split + embedding skill inside the indexer + a vectorizer on the index) |

### RAG vs fine-tuning vs long context

| Problem | Fix |
|---|---|
| Model does not know your private/recent facts | **RAG** |
| Answers are right but formatted/tone wrong | **prompt engineering**, then **fine-tuning** |
| Prompt is huge because of instructions/examples | **fine-tuning** (shorter prompts, cheaper, lower latency) |
| One question needs 300 pages of context every time | retrieval first; long context is expensive and dilutes attention |
| Model must be smaller/cheaper for the same task | **distillation via fine-tuning** |

> **The single most common wrong answer on this exam:** using fine-tuning to add knowledge. Fine-tuning teaches *behaviour and format*; it is a poor way to inject facts, and it cannot know anything after the training cut-off.

---

## 6. Tools and tool-augmented flows

### Function calling — the mechanics (memorise this)

1. You declare tools as **JSON Schema** (`name`, `description`, `parameters`, `required`).
2. The model decides to call one and returns a **tool call with arguments** — *it does not run anything*.
3. **Your application** executes the function and sends the result back.
4. The model produces the final answer, optionally calling more tools.

| Misconception | Reality |
|---|---|
| "The model executes the function" | No. Your code executes it. |
| "The OpenAPI tool also needs my code to run" | No — the *service* calls the API. |
| "Tool descriptions are documentation" | They are **prompt material**. Bad descriptions cause wrong tool selection. |

### Tool choice table (also in `08-decision-tables.md`)

| Scenario | Tool |
|---|---|
| Answer from a handful of uploaded files, zero infrastructure | **File Search** (service-managed vector store) |
| Answer from an index you already own and govern | **Azure AI Search tool** |
| Current public information / prices / news | **Web search / Grounding with Bing** |
| Maths, CSVs, charts, file transformation | **Code Interpreter** (sandboxed Python) |
| Call your own in-process logic | **Function calling** |
| Call an existing REST API described by OpenAPI 3 | **OpenAPI tool** |
| Reuse a tool server across agents/frameworks | **MCP tool** (with `require_approval` for risky tools) |
| Enterprise knowledge shared by many agents, permission-aware | **Foundry IQ knowledge base** |
| Microsoft 365 documents | **SharePoint tool / Work IQ** |
| Fabric analytics | **Fabric data agent / Fabric IQ** |
| Delegate to a specialist agent | **Connected agents** or **A2A** |
| Long multi-step web research producing a report | **Deep research** pattern |

---

## 7. Evaluation

### The evaluator map — learn it as a matrix

| Question you are asking | Evaluator |
|---|---|
| Is the answer supported by the retrieved context? (= fabrication detector) | **Groundedness** (1–5) · **Groundedness Pro** (binary, no model deployment needed) |
| Did retrieval fetch the right things? | **Retrieval** · **Document Retrieval** (against ground truth) |
| Is the answer on-topic for the question? | **Relevance** |
| Is it well written? | **Coherence**, **Fluency** |
| Does it match a reference answer? | **Similarity**, F1, BLEU, GLEU, ROUGE, METEOR |
| Is anything missing vs ground truth? | **Response Completeness** (preview) |
| Did it fall for injected instructions in retrieved content? | **Indirect Attack (XPIA)** |
| Did it reproduce copyrighted text/code? | **Protected Materials** |
| Did it generate vulnerable code? | **Code Vulnerability** |
| Did the agent do what it was told? | **Task Adherence**, **Task Completion** |
| Did the agent understand the user? | **Intent Resolution** |
| Did it pick the right tool, with right args, efficiently? | **Tool Call Accuracy**, **Tool Selection**, **Tool Input Accuracy**, **Tool Output Utilization**, **Tool Call Success** |
| Was the whole conversation satisfying? | **Customer Satisfaction** (6 dimensions) |

Quality/safety evaluators are **LLM-as-judge** — they need a judge model deployment (except Groundedness Pro, which uses Content Safety).

### How to run evaluation properly

1. Build a **golden dataset** of representative queries, with expected answers or expected context.
2. Score with a **combination**, not one number: RAG → *Retrieval + Groundedness + Relevance + safety*; agents → *Output Quality + Tool Use Quality + Rubric + safety*.
3. Compare runs across prompt/model/retrieval changes — never judge a single absolute score.
4. Wire it into **CI/CD as a gate** before promotion.
5. Enable **continuous evaluation** on a production sample to catch drift.
6. **Error analysis**: read the traces of the failures and cluster them (retrieval miss vs wrong tool vs instruction violation vs safety block). Fix the class, not the case.

> **Trap:** "the answers are fluent and confident but wrong" → groundedness, not fluency. "The answer never uses the new policy document" → retrieval/ingestion, not groundedness.

---

## 8. Fine-tuning

| Method | What it does | Use for |
|---|---|---|
| **SFT** (supervised fine-tuning) | learn input→output examples | format, tone, task behaviour, distillation |
| **DPO** (direct preference optimisation) | learn from preferred/rejected pairs | style and judgement where "correct" is a preference |
| **RFT** (reinforcement fine-tuning) | reward-based, for reasoning models | hard reasoning tasks with a verifiable grader |

Practical facts:

- Training data is **JSONL, one conversation per line, in chat format**, with **separate training and validation files**. Keep validation and final-test examples out of the training set.
- File-size and minimum-example limits are **model-specific** — check the selected model's requirements instead of assuming a universal limit.
- Foundry fine-tuning uses **LoRA** for efficient adaptation.
- Supported models and methods change; know that **SFT/DPO/RFT exist** and which class of model each targets.
- Fine-tuning needs the **Foundry Owner** role (data plane + control plane) if you also deploy; **Foundry User** is enough to train only.
- Deploy a fine-tune for evaluation with the **Developer** deployment type (24 h, no SLA).
- **Fine-tuning does not add fresh knowledge** and does not remove the need for evaluation or guardrails.

---

## 9. Optimize and operationalize

### Order of fixes (this exact order is an exam answer)

```
1. Prompt engineering          cheap, instant, reversible
2. Retrieval / RAG             if the problem is knowledge
3. Parameters                  temperature, max tokens, structured output
4. Fine-tuning                 if behaviour/format/latency/cost still fail
5. Distillation                small model trained from a big model's outputs
```

### Reflection and self-critique

| Pattern | How | Cost |
|---|---|---|
| Chain-of-thought | "reason step by step before answering" | more output tokens |
| Self-reflection | generate → "check your answer for correctness and completeness" → revise | 2× calls |
| LLM-as-judge | a second model scores the first model's answer | 2× calls + judge tokens |
| Ensemble / vote | several samples, take the majority | n× calls |

Use when **accuracy beats latency** (compliance, money, medical, code). Do not use for chat.

Reflection loops between agents are the **maker-checker** pattern: the checker needs clear acceptance criteria, and the loop needs an **iteration cap** plus a fallback (for example, a human reviewer) for when the cap is reached. Chain-of-thought prompting is for **non-reasoning** models only; for a reasoning model, read its reasoning with the **reasoning summary** parameter.

### Model router

A trained routing model (not an LLM) that picks a model from its pool for each request. **Balanced** (default) picks the cheapest model close to the best one; **Cost** accepts a wider quality band; **Quality** picks the best model at any cost. A **model subset** limits routing to approved models, and failover stays inside it (choose at least two). The effective context window is the **smallest** in the pool. Each response's `model` field names the model that answered.

### Hybrid LLM + rules

Deterministic work belongs in code: tax tables, discount rules, eligibility checks, currency maths, ID validation. The LLM's job is to understand the request, call the deterministic component as a tool, and explain the result. This is the answer to "the calculation must be exact" and to "the model must never invent a price".

### Observability

- **Tracing** — one trace per request, one span per model call, tool call, and retrieval. Records tokens, latency, and safety signals per span.
- **Token analytics** — input/output/reasoning tokens by model, deployment, and feature. This is how you attribute cost.
- **Latency breakdown** — retrieval vs model vs tool. Without spans you cannot answer "which step is slow".
- **Safety signals** — guardrail detections attached to the trace.
- Export via **OpenTelemetry to Application Insights**.

**Monitoring a deployed agent (the Monitor tab):**

- **Scheduled evaluation** runs on a fixed schedule; **continuous evaluation** evaluates agent responses **as they complete**. Red team scans (adversarial tests) and alerts (latency, token use, evaluation scores) are separate settings, and scheduled red teaming runs and evaluation alerts are preview features.
- A continuous evaluation rule is capped by **`max_hourly_runs`**; the default is **100 runs per hour**. Runs skipped with an hourly-limit message are fixed by raising it or waiting for the next hour.
- Monitoring data lives in the connected **Application Insights** resource, so **retention and billing follow that resource**. Log-based views also need the Log Analytics workspace.
- Roles: **Log Analytics Reader** for log access, plus **Privileged Monitoring Data Reader** if the tables are protected; the **project managed identity needs Foundry User** for continuous evaluation rules.
- An agent running **outside Foundry** can be monitored too: register it as an **external agent**, emit OpenTelemetry spans (with `gen_ai.agent.id` on the top-level `invoke_agent` span) to the **Application Insights instance connected to the project**, then run trace-based evaluations. Continuous evaluation does not apply to external agents; use a **scheduled trace evaluation**.

---

## 10. Traps in this domain

1. Function calling does not execute code.
2. Structured output guarantees shape, not truth.
3. Groundedness ≠ relevance ≠ completeness. Three different evaluators.
4. Fine-tuning is not a knowledge store.
5. `temperature` and `top_p`: tune one.
6. Reasoning models don't take temperature.
7. Retrieval problems masquerade as hallucination problems — check the retrieved chunks before blaming the model.
8. "Reduce latency" for a chat app is usually **streaming** + a smaller model, not more evaluation.
9. A bigger context window is not a RAG strategy.
10. Batch and semantic caching are cost answers, not quality answers.
