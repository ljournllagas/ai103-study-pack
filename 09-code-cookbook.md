# 09 — Code cookbook (read, don't memorise)

The exam shows code and asks what it does or what is missing. You need to **recognise the shape**, not reproduce it. Every snippet below is annotated with the exam point it demonstrates.

> **Caveat:** Python SDK surfaces move fast (`azure-ai-projects` 2.x, `agent-framework`, Content Understanding preview APIs). Treat exact method signatures as illustrative; the *structure* is what is tested. Where a signature is likely to drift, the exam point is stated in prose above the code.

```bash
pip install azure-identity azure-ai-projects openai azure-ai-evaluation \
            azure-search-documents azure-ai-contentsafety \
            azure-cognitiveservices-speech azure-ai-contentunderstanding \
            azure-ai-documentintelligence
```

---

## 1. Connect to a Foundry project — the one snippet to know cold

```python
import os
from azure.identity import DefaultAzureCredential
from azure.ai.projects import AIProjectClient

project = AIProjectClient(
    endpoint=os.environ["FOUNDRY_PROJECT_ENDPOINT"],   # https://<res>.services.ai.azure.com/api/projects/<proj>
    credential=DefaultAzureCredential(),
)
client = project.get_openai_client()   # OpenAI-compatible surface on the project
```

**Exam point:** project endpoint + `DefaultAzureCredential` = keyless, project-scoped, no secrets stored. If an option uses an API key where this is available, it is the wrong option.

---

## 2. Responses API vs Chat Completions

```python
# Responses — server holds the conversation
r1 = client.responses.create(
    model="gpt-4.1",
    instructions="You are a terse cloud architect.",
    input="What is Reciprocal Rank Fusion?",
)
print(r1.output_text)

r2 = client.responses.create(
    model="gpt-4.1",
    previous_response_id=r1.id,     # only the new turn is sent
    input="Give one concrete example.",
)
```

```python
# Chat Completions — the client resends everything
msgs = [{"role": "system", "content": "You are a terse cloud architect."},
        {"role": "user",   "content": "What is Reciprocal Rank Fusion?"}]
c1 = client.chat.completions.create(model="gpt-4.1", messages=msgs)
msgs.append(c1.choices[0].message)
```

| | Responses | Chat Completions |
|---|---|---|
| State | server (`previous_response_id`) | client (`messages`) |
| System prompt | `instructions=` | `role: "system"` message |
| Output | `response.output_text` | `choices[0].message.content` |
| Payload growth | flat | linear in turns |

---

## 3. Structured output

```python
schema = {
    "type": "object",
    "properties": {
        "category": {"type": "string", "enum": ["billing", "outage", "other"]},
        "urgency":  {"type": "integer"},
        "summary":  {"type": "string"},
    },
    "required": ["category", "urgency", "summary"],
    "additionalProperties": False,
}

resp = client.responses.create(
    model="gpt-4.1",
    temperature=0.1,
    input=f"Classify this ticket:\n{ticket_text}",
    text={"format": {"type": "json_schema", "name": "ticket",
                     "schema": schema, "strict": True}},
)
```

**Exam point:** `strict` + `additionalProperties: false` + all properties required = reliably parseable JSON. Still validate: the schema guarantees shape, not correctness.

---

## 4. RAG against Azure AI Search

```python
from azure.identity import DefaultAzureCredential
from azure.search.documents import SearchClient
from azure.search.documents.models import VectorizableTextQuery

search = SearchClient(
    endpoint=os.environ["SEARCH_ENDPOINT"],
    index_name="policies",
    credential=DefaultAzureCredential(),
)

results = search.search(
    search_text=question,                                   # BM25 half
    vector_queries=[VectorizableTextQuery(                  # vector half
        text=question, k_nearest_neighbors=5, fields="contentVector")],
    query_type="semantic",                                  # semantic ranker (L2)
    semantic_configuration_name="default",
    top=5,
    select=["id", "title", "content", "sourceUrl"],
)

context = "\n\n".join(f"[{r['id']}] {r['content']}" for r in results)

answer = client.responses.create(
    model="gpt-4.1",
    instructions=("Answer only from the context. Cite chunk ids in square brackets. "
                  "If the context does not contain the answer, say so."),
    input=f"<context>\n{context}\n</context>\n\nQuestion: {question}",
)
```

**Exam points:**
- Passing `search_text` **and** `vector_queries` = **hybrid**; adding `query_type="semantic"` = **hybrid + semantic ranker**, the best-quality default.
- `VectorizableTextQuery` means the **index's vectorizer** embeds the query — no client-side embedding, no drift between ingest and query.
- Citations require ids/metadata in `select`.
- The refusal instruction is what makes **groundedness** measurable.

---

## 5. Function calling — who runs what

```python
tools = [{
    "type": "function",
    "name": "get_order_status",
    "description": "Return the current status of a customer order. Use for any order-status question.",
    "parameters": {
        "type": "object",
        "properties": {"order_id": {"type": "string", "description": "e.g. ORD-10482"}},
        "required": ["order_id"],
        "additionalProperties": False,
    },
}]

resp = client.responses.create(model="gpt-4.1", input="Where is ORD-10482?", tools=tools)

for item in resp.output:
    if item.type == "function_call":
        args = json.loads(item.arguments)
        result = get_order_status(**args)          # ← YOUR code executes this
        follow = client.responses.create(
            model="gpt-4.1",
            previous_response_id=resp.id,
            input=[{"type": "function_call_output",
                    "call_id": item.call_id,
                    "output": json.dumps(result)}],
        )
```

**Exam point:** the model returns a `function_call`; **your application** runs it and posts the output back. The service never executes your function.

---

## 6. An agent with instructions and tools (Agent Framework shape)

```python
from agent_framework import Agent
from agent_framework.foundry import FoundryChatClient
from azure.identity import AzureCliCredential

chat = FoundryChatClient(
    project_endpoint=os.environ["FOUNDRY_PROJECT_ENDPOINT"],
    model=os.environ["FOUNDRY_MODEL"],
    credential=AzureCliCredential(),
)

agent = Agent(
    client=chat,
    name="travel_assistant",
    instructions=("You are a travel assistant. Use search_flights for schedules and "
                  "never invent prices. Ask for missing dates before searching."),
    tools=[search_flights],          # a plain Python function becomes a tool
)

result = await agent.run("Find me a flight to Lisbon on 14 March.")
```

**Exam points:** instructions carry role + goal + constraints; tool descriptions drive selection; `AzureCliCredential` is dev-only (production uses `ManagedIdentityCredential`).

### Multimodal input to the same agent

```python
result = await agent.run([
    "What damage is visible?",
    {"type": "image", "url": "https://.../photo.jpg"},   # or a local path
])
```

---

## 7. Orchestration patterns (one line each)

```python
from agent_framework.orchestrations import SequentialBuilder, ConcurrentBuilder

seq  = SequentialBuilder(participants=[writer, reviewer]).build()          # pipeline
conc = ConcurrentBuilder(participants=[fr, es, de]).build()                # fan-out/fan-in
```

| Pattern | Constructor shape | Discriminator |
|---|---|---|
| Sequential | ordered participants | each sees previous output |
| Concurrent | unordered participants | parallel, aggregated |
| Handoff | agents + handoff rules | full context + ownership transfers |
| Group chat | participants + `set_select_speakers_func` **or** `set_manager` (not both) | orchestrator picks speaker |
| Magentic | manager + workers + task ledger | dynamic planning |

---

## 8. Image generation and mask-based editing

```python
img = client.images.generate(
    model="gpt-image-1",
    prompt="A matte ceramic coffee mug on a linen table, soft morning light",
    size="1024x1024",
    quality="high",
    n=2,
)

# Inpainting: the TRANSPARENT area of the mask is regenerated
edited = client.images.edit(
    model="gpt-image-1",
    image=open("product.png", "rb"),
    mask=open("mask.png", "rb"),          # transparent = replace
    prompt="Replace the background with a clean white studio backdrop",
    input_fidelity="high",                # keep the product identical
)
```

**Exam points:** transparent mask = regenerate · `input_fidelity="high"` preserves product/logo/face · a policy violation raises a **`contentFilter`** error, not a retryable one.

---

## 9. Video generation (async job)

```python
job = client.videos.create(model="sora-2", prompt="A paper plane gliding over a city at dusk",
                          size="1280x720", seconds="8")
while job.status not in ("succeeded", "failed"):
    time.sleep(10)
    job = client.videos.retrieve(job.id)
if job.status == "succeeded":
    data = client.videos.download_content(job.id)
```

**Exam point:** create → poll → download. Never a single blocking call, and duration is the main cost lever.

---

## 10. Content Understanding analyzer (the schema is the exam point)

```json
{
  "analyzerId": "invoice-cu",
  "description": "Extract invoice header fields and a markdown rendition",
  "fieldSchema": {
    "fields": {
      "vendorName":  { "type": "string", "method": "extract",
                       "description": "Supplier legal name" },
      "totalAmount": { "type": "number", "method": "extract" },
      "docType":     { "type": "string", "method": "classify",
                       "enum": ["invoice", "credit_note"] },
      "summary":     { "type": "string", "method": "generate" }
    }
  }
}
```

| Method | Meaning |
|---|---|
| `extract` | pull the value as it appears (documents only) |
| `classify` | choose from an enum |
| `generate` | compose a value (summary, scene description) |

**Exam points:** one analyzer = extraction settings + field schema + model deployment, applied consistently to every input. Output is **markdown** (for RAG/agents) **and/or** schema-aligned JSON with **confidence** and **grounding**. Pro mode (exam wording, retired API) and its successor agentic mode are for multistep reasoning; the agentic preview takes one input file per request.

---

## 11. Speech — STT, TTS, translation

```python
import azure.cognitiveservices.speech as speechsdk

cfg = speechsdk.SpeechConfig(subscription=KEY_OR_TOKEN, region=REGION)  # prefer Entra token in prod

# Speech to text (real-time / file)
recognizer = speechsdk.SpeechRecognizer(speech_config=cfg, audio_config=speechsdk.AudioConfig(filename="call.wav"))
result = recognizer.recognize_once()
print(result.text)

# Text to speech with SSML (pronunciation, pauses, rate, style)
ssml = """<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">
  <voice name="en-US-JennyNeural"><prosody rate="-10%">Your appointment is at <break time="300ms"/> nine.</prosody></voice>
</speak>"""
synth = speechsdk.SpeechSynthesizer(speech_config=cfg, audio_config=None)
synth.speak_ssml_async(ssml).get()
```

| Need | API |
|---|---|
| Live audio | real-time transcription |
| One file, synchronous | **fast transcription** |
| File → text **in another language**, one step | Azure LLM Speech `translate` on fast transcription |
| Huge volume, async | batch transcription |
| Speech → speech translation | speech translation |
| Low-latency conversational agent | Voice Live |

---

## 12. Azure AI Search — index, skillset, indexer

```json
{
  "name": "policies-index",
  "fields": [
    { "name": "id",        "type": "Edm.String", "key": true, "filterable": true },
    { "name": "content",   "type": "Edm.String", "searchable": true },
    { "name": "tenantId",  "type": "Edm.String", "filterable": true },
    { "name": "sourceUrl", "type": "Edm.String", "retrievable": true },
    { "name": "contentVector", "type": "Collection(Edm.Single)",
      "searchable": true, "dimensions": 1536,
      "vectorSearchProfile": "hnsw-profile" }
  ],
  "semantic": { "configurations": [
    { "name": "default",
      "prioritizedFields": { "titleField": { "fieldName": "title" },
                             "contentFields": [ { "fieldName": "content" } ] } } ] },
  "vectorSearch": {
    "algorithms": [ { "name": "hnsw", "kind": "hnsw" } ],
    "profiles":   [ { "name": "hnsw-profile", "algorithm": "hnsw" } ],
    "vectorizers": [ { "name": "aoai-embed", "kind": "azureOpenAI",
                       "azureOpenAIParameters": { "deploymentId": "text-embedding-3-small" } } ]
  }
}
```

```json
{
  "name": "policies-indexer",
  "dataSourceName": "policies-blob",
  "targetIndexName": "policies-index",
  "schedule": { "interval": "PT1H" },
  "skillsetName": "policies-skills",
  "fieldMappings": [ { "sourceFieldName": "metadata_storage_path",
                       "targetFieldName": "sourceUrl", "mappingFunction": { "name": "base64Encode" } } ],
  "outputFieldMappings": [ { "sourceFieldName": "/document/chunks/*/contentVector",
                             "targetFieldName": "contentVector" } ]
}
```

**Exam points:** `key` · `filterable` (needed for tenant trimming) · `dimensions` **must** match the embedding model · `semantic` configuration required for the semantic ranker · a `vectorizer` lets queries be embedded server-side (integrated vectorization) · `fieldMappings` vs `outputFieldMappings` (source → index vs enriched node → index).

---

## 13. Evaluation run

```python
from azure.ai.evaluation import GroundednessEvaluator, RelevanceEvaluator, evaluate

result = evaluate(
    data="golden.jsonl",
    evaluators={
        "groundedness": GroundednessEvaluator(model_config=judge),
        "relevance":    RelevanceEvaluator(model_config=judge),
    },
    evaluator_config={
        "groundedness": {"column_mapping": {
            "query": "${data.query}",
            "response": "${data.response}",
            "context": "${data.context}"}},
    },
)
```

**Exam point:** evaluators need a **judge model deployment** (except Groundedness Pro, which uses Content Safety). Run on a golden dataset, compare runs, gate CI/CD.

---

## 14. What "good" looks like in a code question

When you are shown code and asked what to change, check in this order:

1. Is there a **stored secret**? → managed identity.
2. Is the **full history resent**? → Responses API / conversation id.
3. Is JSON parsed from free text? → structured outputs.
4. Is there **no refusal instruction**? → grounded answers.
5. Is retrieval **keyword-only or vector-only**? → hybrid + semantic.
6. Are **chunks missing ids/metadata**? → no citations possible.
7. Is **temperature high** for extraction? → lower it.
8. Is the agent given **every tool**? → allow-list.
9. Is an **irreversible action** unguarded? → approval.
10. Is there **no trace/telemetry**? → OpenTelemetry to Application Insights.
