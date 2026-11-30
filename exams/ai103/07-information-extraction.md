# 07 — Information extraction and grounding (10–15%)

**Covers blueprint §5.1 – 5.2.** Microsoft sources: [agentic retrieval overview](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview) · [Content Understanding overview](https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/overview)

This domain is Azure AI Search plumbing plus document extraction. Two things get tested over and over: **the order of the indexing pipeline** and **which query mode to use**.

---

## 1. The indexing pipeline

```
DATA SOURCE          Blob · ADLS Gen2 · SQL · Cosmos DB · SharePoint · OneLake
    ↓
INDEXER              pulls on a schedule; change + deletion detection; field mappings
    ↓
SKILLSET             enrichment: OCR · layout · split · merge · entities · key phrases · language · images · embeddings · custom
    ↓
INDEX                fields with attributes + vector fields + semantic configuration
    ↓
(optional) KNOWLEDGE STORE   projections of enriched data to Blob/Table for other consumers
```

**What each stage is for, in one line:**

| Stage | Job | Fails like this |
|---|---|---|
| Data source | where the bytes are | permission/network errors, unsupported file types |
| Indexer | orchestration, scheduling, change detection, field mapping | execution history shows warnings; documents silently skipped |
| Skillset | adds derived content (text from scans, captions, chunks, vectors) | a skill throws → the whole document can fail unless you allow it to continue |
| Index | the queryable shape | wrong field attributes → filters/sorts/facets silently unavailable |
| Knowledge store | reuse enriched data outside search | misconfigured projections |

**What an indexer does to each document, in order:**

1. **Document cracking** — open the file and extract text (and, if enabled, images and metadata).
2. **Field mappings** — send a source field to an index field. They run *after* cracking and *before* any transformation, and the value is copied **as-is**.
3. **Skillset execution** — optional AI enrichment (OCR, translation, key phrases, chunking, embeddings), the "pipeline within the pipeline".
4. **Output field mappings** — map parts of the skillset's internal *enriched document* into index fields. **Required for any transformed content you want in the index**; plain field mappings cannot carry skill output.

Indexer facts that decide answers:

- One indexer uses **one data source** and writes to **one index**; many indexers can share a data source or write to the same index.
- The **index must already exist** with matching field names and types (or use field mappings); an indexer does not create it.
- A schedule can run **as often as every five minutes**. Anything more frequent means the **push model** (your code adds documents), not an indexer.
- Blob **change detection is automatic**; for Azure SQL and Cosmos DB you must enable it.
- Indexers do not have dedicated resources, so run times are not predictable and a status of idle before running is normal.

> **Monitoring answer:** "the index is missing documents" → check **indexer execution history** first, not the query. "Search returns nothing relevant" → check field attributes, analysers, and the semantic configuration.

### Field mappings and monitoring an indexer

- **Implicit mappings** apply when names and data types are compatible; add **explicit `fieldMappings`** for a name mismatch (`_city` to `city`, since index field names cannot start with an underscore), a type mismatch (an integer into `Edm.String`; the type lives in the index definition), a **one-to-many fork** (one source field, two target fields with different analyzers), Base64 encode/decode and string splitting. More processing than that: Azure Data Factory.
- A mapping **overrides the default** for that source and target; with none, same-name fields map. **Names are matched case-insensitively**, so no two fields may differ only by case. **A target cannot be a complex type** ("target field 'Address/city' doesn't exist"): flatten to a string collection with `outputFieldMappings`, which also maps skill output (in-memory nodes) to index fields.
- **Statuses:** *Success* can still hide document errors (fewer than **Max failed items**); *Failed* means the errors exceeded it and indexing stopped; *Reset* means change tracking was reset, so the next run refreshes **all** documents; a high-volume indexer can show **In Progress** all the time (24-hour runs that restart). **Warnings are not always problems** (for example a PDF with no text).
- Monitor in the portal (execution details list the 50 most recent runs), with **Get Indexer Status** (status, last run, history) or Azure Monitor metrics (documents processed, skill invocations).

---

## 2. Index design — the attributes that matter

| Attribute | Enables | If you forget it |
|---|---|---|
| `key` | unique document identity | cannot update/delete reliably |
| `searchable` | full-text matching | field is invisible to search |
| `filterable` | `$filter` (and security trimming) | cannot restrict by tenant/user/date |
| `sortable` | `$orderby` | cannot sort |
| `facetable` | facets/counts in UI | no drill-down |
| `retrievable` | returned in results | field can be searched but not shown |
| `vector` + `dimensions` | similarity search | dimension mismatch breaks indexing or queries |
| `semantic configuration` | semantic ranker | cannot rerank, no captions/answers |

**Vector rules of thumb**

- `dimensions` **must** equal the embedding model's output size. A mismatch is a hard failure, not a quality issue.
- **HNSW** — approximate, fast, the default for large indexes.
- **Exhaustive KNN** — exact, slower; use for small or evaluation sets where recall must be perfect.
- Store the **same chunk text** alongside the vector so you can pass it to the model.
- A **vectorizer** on the index lets queries be embedded server-side — no client embedding code, and no drift between ingest and query embedding.

### Analyzers (how text becomes tokens)

An analyzer processes strings of `searchable` `Edm.String` fields at indexing time and again at query time. The default is the **standard Lucene analyzer**; override it **per field** with `analyzer` (there is no global override). Built-in choices are language analyzers (35 Lucene, 50 Microsoft), specialized ones such as `keyword`, `pattern`, `whitespace`, and **custom analyzers** (one required tokenizer plus optional char and token filters).

- **Language analyzers use `analyzer` only.** `indexAnalyzer` and `searchAnalyzer` are a pair that replaces `analyzer` (which must then be null) and do not apply to language analyzers.
- **Locked once the field exists:** you cannot assign `analyzer` or `indexAnalyzer` to a physically created field. Recreate the index, or add a **new field** with the new analyzer, fill it with `mergeOrUpload` and switch to it. **`searchAnalyzer` can change at any time.**
- **Adding a custom analyzer to an existing index** needs `allowIndexDowntime=true` on Update Index; the index goes offline for at least a few seconds.
- **Filters and fuzzy search are not analyzed on the query side**; the string is matched as given. No hits although the text is there? Compare tokens with the **Analyze API**; use the same analyzer for indexing and search unless you have a reason not to.

---

## 3. Query modes

| Mode | What it does | Choose when | Cost |
|---|---|---|---|
| **Simple / full-text (BM25)** | keyword scoring with analysers | exact terms, identifiers, error codes, names | lowest |
| **Vector** | cosine similarity on embeddings | paraphrase, multilingual, semantic similarity, images | medium |
| **Hybrid** | runs keyword **and** vector, merges with **Reciprocal Rank Fusion (RRF)** | **default best for RAG** | medium |
| **Semantic ranker** | **L2 rerank** of the top ~50 results with a language model; adds captions and extractive answers | best relevance, answer highlighting | highest |
| **Agentic retrieval** | LLM plans subqueries, runs them in parallel, reranks, merges, returns citations | complex, multi-part, conversational questions | highest (token-billed) |

**The distinction people get wrong:** *hybrid* is **not** semantic. Hybrid = keyword + vector fused by RRF. Semantic ranker is a **separate re-ranking layer** that requires a semantic configuration. The best-quality default is **hybrid + semantic ranker**.

```
query
 ├── keyword (BM25)  ─┐
 └── vector (kNN)    ─┴─► RRF merge ─► [semantic rerank] ─► top-k ─► prompt
```

**Tuning levers:** chunk size and overlap · `top`/`k` · `strictness` for semantic ranker · scoring profiles (field weights, freshness, magnitude) · filters (including security trimming) · query rewriting or synonym maps.

### Tuning a hybrid query (preview parameters)

- **`maxTextRecallSize`** sets how many BM25-ranked results go to the RRF ranker. **Lower it** when vector search outperforms the text side; **raise it** for a large index whose default recall is too small. It raises the BM25 candidates but **does not raise the vector contribution beyond `k`**; **vector weighting** is the separate way to raise the importance of the vector queries.
- **Semantic ranker** takes up to **50** results, so with API 2024-05-01-preview or later set **`k` + `maxTextRecallSize` to at least 50** and trim with `top`.
- **Result size:** `top` for keyword-only and hybrid (with `search`) queries, `k` for vector-only; the default response is **50** results.
- **Counts and facets:** the default `countAllResults` includes text matches outside the recall window; **`countRetrievableResults`** scopes them to what was retrieved for ranking. Facets need **nonvector facetable** fields (**vector fields aren't facetable**).
- **Tune in small steps:** do not start with maximum vector recall, large text recall and semantic reranking in one request.

---

## 4. Enrichment skills

| Skill | Adds | Trigger |
|---|---|---|
| **OCR** | text from images/scanned pages | scanned PDFs, photos of documents |
| **Document Layout** | layout-aware structure, markdown-ish chunks, tables, sections | complex documents; high-quality RAG chunks |
| **Text Split** | chunks pages into passages | before embedding |
| **Text Merge** | merges OCR text back into the content tree | OCR output must become the document's text |
| **Entity Recognition / Key Phrase / Language Detection** | metadata for filtering and faceting | enrich, filter, route |
| **Image Analysis / verbalisation** | captions and tags for images inside documents | images are content, not decoration |
| **Azure OpenAI Embedding** | vectors for chunks | vector/hybrid search |
| **Custom Web API skill** | your own logic (usually an Azure Function) | domain-specific enrichment |

**Custom skill contract:** a Web API skill has a **fixed JSON input/output shape** (values in, values out), a timeout, and a batch size. It must be idempotent and fast, because the indexer retries. If a question says "we need our own classification during indexing", the answer is **custom Web API skill backed by Azure Functions**.

**Integrated vectorization** = Text Split + embedding skill inside the indexer, plus a vectorizer on the index. Choose it for *"least code to chunk and embed"*. Choose a custom pipeline when you need full control of chunking or embedding outside Search.

---

## 5. Agentic retrieval (Foundry IQ knowledge bases)

```
app / agent
  → knowledge base .retrieve(query, conversation history)
      → [query planning by LLM]        ← skipped at "minimal" reasoning effort
      → parallel subqueries over knowledge sources (keyword / vector / hybrid)
      → semantic rerank per subquery
      → merge into one response
  ← merged content + source references + activity log
```

The same call as a picture:

```mermaid
flowchart TD
  A[App or agent calls retrieve with the query and conversation history] --> P[Query planning by the LLM, skipped at minimal effort]
  P --> S[Parallel subqueries over knowledge sources: keyword, vector or hybrid]
  S --> R[Semantic rerank per subquery]
  R --> M[Merge into one response]
  M --> O[Returns merged content, source references and an activity log]
```

| Parameter | Values | Effect |
|---|---|---|
| **retrieval reasoning effort** | `minimal` / `low` / `medium` (set it explicitly; Learn says not to assume a default) | how much LLM planning and expansion; `minimal` skips LLM planning; more = better coverage, more latency and cost |

| Component | Role |
|---|---|
| **Knowledge base** | orchestrates the pipeline and holds retrieval parameters |
| **Knowledge source** | a connection to content — *indexed* (a search index) or *remote* (retrieved at query time, e.g. SharePoint or web) |
| **Search index** | stores text + vectors + semantic configuration (indexed sources only) |
| **Semantic ranker** | used internally for reranking |
| **LLM** | query planning, optional answer synthesis |

Use it when the question is **multi-part**, **depends on earlier turns**, **has typos**, or spans **several sources**. Do not use it for a single simple lookup — it adds latency and is token-billed.

**Billing:** AI Search bills **retrieval tokens** (subqueries + reranking); Azure OpenAI bills **planning and synthesis tokens**. Cost levers: fewer knowledge sources, lower reasoning effort, better-organised content.

---

## 6. Multimodal ingestion

| Content | Pipeline |
|---|---|
| **Scanned PDF** | OCR skill (+ Text Merge) → split → embed · or **Document Layout** for structure · or run **Content Understanding** upstream and index its markdown |
| **Image inside a document** | image verbalisation (caption with a multimodal model) → index the caption text; or multimodal embeddings |
| **Standalone images** | Content Understanding image analyzer → caption/fields → index · or multimodal embedding |
| **Audio** | transcribe (Speech or Content Understanding audio analyzer) → index transcript with timestamps → chunk |
| **Video** | Content Understanding video analyzer → segments/scenes + transcript + per-segment fields → index each segment with its timestamp; retrieval then returns "the bit at 04:12" |

> For video, **segment-level indexing** is what makes "find the moment where the presenter explains pricing" work. Indexing the whole video as one document destroys retrievability.

### Audio through Content Understanding

- **Content extraction** gives a **WebVTT** transcript, **diarization** (who spoke), optional **speaker role detection** (agent versus customer, for contact center calls) and word-level timestamps on request. All prebuilt audio analyzers return the transcript in WebVTT separated by speaker, with multilingual transcription and `returnDetails` on.
- **`prebuilt-callCenter`** (post-call analysis) needs no setup: transcript with roles, a call summary, call sentiment, the top five articles mentioned, companies, people and call categories.
- **Locales:** unset or `auto` means **multilingual transcription** (language per phrase); **several locales** means **language detection** (one dominant language); one locale means single-language. An unsupported locale under multilingual falls back to the **closest supported locale** (possibly wrong), so set locales explicitly outside multilingual.
- **Size and latency:** up to 300 MB and/or 2 hours is **near-real-time**; larger files (up to 4 hours) take the regular path.

---

## 7. Extracting content from documents

| Need | Tool |
|---|---|
| Fields from invoices, receipts, IDs, business cards | **Document Intelligence prebuilt** |
| Your own form layout, few samples | **Document Intelligence custom template** |
| Variable layouts, many samples | **Document Intelligence custom neural** |
| Text + tables + positions, no schema | **Document Intelligence layout** (or Content Understanding) |
| **Markdown for RAG/agents + schema fields + confidence + grounding**, any modality | **Content Understanding** |
| Multistep reasoning over document evidence (exam-era "pro mode" also covered multiple documents and reference data) | **Content Understanding agentic mode** (exam wording: pro mode) |
| Classify then route to the right analyzer | Content Understanding **classification** (`classify` field / segmentation) |

**Confidence handling** is an exam favourite: use `confidence` per field, set a threshold, and **route low-confidence documents to human review**. High confidence → straight-through processing. Grounding tells the reviewer *where* in the document the value came from, which is what makes the review fast.

---

## 8. Connecting retrieval to agents and workflows

| Option | When |
|---|---|
| **Azure AI Search tool** on the agent, via a project connection | you own the index; set index, query type, top-k, filter |
| **Foundry IQ knowledge base** | shared across agents; permission-aware; agentic retrieval |
| **Function/tool that calls Search** | you need custom logic before/after retrieval |
| **Retrieval inside a workflow** | deterministic multi-step pipeline with a retrieval step |
| **File Search** | no index exists and you just want it to work |

Security trimming belongs in the **filter**, driven by the caller's identity (user/tenant/ACL field), not in the prompt. "The agent must not reveal documents the user cannot open" → filter on ACLs at query time; never "tell the model not to".

---

## 9. Traps in this domain

1. **Hybrid ≠ semantic.** RRF fusion vs L2 reranking.
2. **`searchable` ≠ `retrievable`.** A field can be searched but not returned, and vice versa.
3. **Vector dimensions must match the embedding model.** This is a hard error.
4. **Missing documents → indexer execution history**, not query syntax.
5. **`filterable` is required for security trimming.**
6. **Semantic ranker needs a semantic configuration** and only reranks the top results — it cannot rescue bad recall.
7. **Vector search cannot do exact identifier matching**; that is what keyword search is for.
8. **Custom skills are Web API skills** with a fixed contract, not arbitrary Python in the indexer.
9. **Integrated vectorization is the "least code" answer**; a custom pipeline is the "most control" answer.
10. **Content Understanding ≠ Document Intelligence.** Modality and output shape decide.
11. **A knowledge store is optional** and is not the same thing as the search index.
12. **Agentic retrieval costs tokens**, so it is not the default for a simple lookup.
