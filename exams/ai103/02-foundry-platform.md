# 02 — Plan and manage an Azure AI solution (25–30%)

**Covers blueprint §1.1 – 1.4.** Microsoft sources: [deployment types](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types) · [RBAC for Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/rbac-foundry) · [guardrails overview](https://learn.microsoft.com/en-us/azure/foundry/guardrails/guardrails-overview) · [Foundry IQ](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/what-is-foundry-iq)

This domain is almost entirely "pick the right option under a constraint". The constraint is always one of: **cost, latency, data residency, security, or operational effort**. Read the question for which constraint is stated, then use the tables here.

---

## 1. The object model

```
Azure subscription
└── Foundry resource          (kind: AIServices)  ← top-level Azure resource
    ├── model deployments     (llm, embedding, image, video, audio)
    ├── Foundry Tools         (Language, Speech, Translator, Vision, Content Understanding, Document Intelligence)
    ├── connections           (Search, Storage, MCP servers, APIs, Bing)
    ├── networking / keys / managed identity / guardrails / policies
    └── Foundry project       ← working boundary
        ├── agents
        ├── evaluations
        ├── traces
        ├── files / datasets
        └── knowledge bases (Foundry IQ)
```

| Thing | What it is | Why the exam cares |
|---|---|---|
| **Foundry resource** | The Azure resource. Holds deployments, tools, connections, identity, network rules. One resource can host many projects. | Security, quota, and billing questions are scoped here. |
| **Foundry project** | A boundary for agents, evaluations, traces, and data. | "Isolate team A's agents from team B's" → **separate projects**, not separate resources (unless they need separate networks/keys). |
| **Connection** | A named, stored way for a project to reach an external resource (Search index, Storage, MCP server, REST API, Bing). | Credentials live **in the connection**, never in code or prompts. The exam loves "where do the credentials go?" |
| **Deployment** | A named endpoint for one model at one version with one deployment type and one capacity. | Almost every cost/latency/residency question resolves to a deployment type. |
| **Agent** | Model + instructions + tools + conversation state. | See `04-agents.md`. |

> **Trap:** "Foundry resource" ≠ "Foundry project". A question that says *"the solution must use a single network boundary and separate cost centres"* wants **one resource with multiple projects** (network is per resource); a question that says *"each team must have independent quota and private endpoints"* wants **separate resources**.

### Endpoints you will see in code

| Endpoint | Shape | Used by |
|---|---|---|
| **Foundry project endpoint** | `https://<resource>.services.ai.azure.com/api/projects/<project>` | `AIProjectClient` — agents, evaluations, connections, Responses API |
| Azure OpenAI endpoint (legacy/compat) | `https://<resource>.openai.azure.com/openai/v1` | plain `openai` SDK, `chat.completions`, images, audio |
| Tool endpoints | per-service (`*.cognitiveservices.azure.com`, `*.search.windows.net`) | direct Foundry Tools calls |

### SDKs

| Package | Gives you |
|---|---|
| `azure-ai-projects` | `AIProjectClient` → project-scoped operations, `.get_openai_client()` for Responses/Chat |
| `openai` | `OpenAI` / `AzureOpenAI` client against the OpenAI-compatible surface |
| `azure-identity` | `DefaultAzureCredential`, `ManagedIdentityCredential` |
| `azure-ai-evaluation` | evaluators, evaluation runs |
| `azure-search-documents` | index, indexer, skillset, query |
| `azure-ai-contentsafety` | text/image analysis, Prompt Shields |
| `azure-cognitiveservices-speech` | Speech SDK (STT, TTS, translation, Voice Live) |
| `azure-ai-contentunderstanding` | Content Understanding analyzers |
| `azure-ai-documentintelligence` | Document Intelligence |

> **Exam phrasing:** "connect the application to the Foundry project with the least code and no stored secrets" → `AIProjectClient(endpoint=..., credential=DefaultAzureCredential())`. That single line answers a surprising number of questions.

---

## 2. Choosing a model

| Need | Class to pick | Why |
|---|---|---|
| General chat, tool calling, strong instruction following | **Flagship LLM** (GPT-4.1 / GPT-5 class) | Best quality per token for open-ended work |
| Hard multi-step reasoning, maths, planning, code | **Reasoning model** (o-series / GPT-5 reasoning) | Spends tokens on internal reasoning; use `reasoning_effort`, not temperature |
| Cheap, fast, high-volume, simple classification/extraction, edge or offline | **Small language model** (Phi family) or a *mini/nano* flagship variant; **Foundry Local** for on-device | Cost and latency dominate |
| Images + text in one call | **Multimodal model** | One call replaces OCR + LLM |
| Vectors for search | **Embedding model** (`text-embedding-3-small/large`) | Dimension count must match the index field |
| Generate/edit images | **Image model** (gpt-image family) | Mask-based edits, reference images |
| Generate video | **Video model** (Sora class) | Async job, text/image/video → video |
| Low-latency spoken conversation | **Realtime / audio model**, or Speech + LLM | Avoid the STT→LLM→TTS latency stack |
| A standard, repeatable task (translate, OCR, PII, STT) | **A Foundry Tool, not an LLM** | Cheaper, faster, deterministic, auditable |

**Rules that decide most model-choice questions**

1. **The smallest model that meets the quality bar wins** any question containing *cost*, *latency*, *throughput*, or *high volume*.
2. **A Foundry Tool beats a prompt** when the output must be deterministic, auditable, or produced at scale.
3. **An LLM beats a tool** when the schema is unknown up front, when several analyses must happen in one call, or when nuance/tone matters.
4. **Fine-tuning is not a knowledge fix.** Knowledge gaps → RAG. Style, format, tone, or shrinking a prompt → fine-tuning.
5. Model names change. Learn the **class**, and treat any named SKU in an option as "the current model of that class".

---

## 3. Deployment types — the single highest-yield table in this domain

| Deployment type | SKU code | Data processed | Billing | Use when |
|---|---|---|---|---|
| **Global Standard** | `GlobalStandard` | any Azure region | pay per token | default; newest models first; highest quota |
| **Global Provisioned** | `GlobalProvisionedManaged` | any Azure region | reserved PTU | predictable latency at sustained volume |
| **Global Batch** | `GlobalBatch` | any Azure region | ~50% cheaper, 24-h target | large async jobs, not time-sensitive |
| **Data Zone Standard** | `DataZoneStandard` | within one data zone (US / EU / APAC) | pay per token | data-zone residency |
| **Data Zone Provisioned** | `DataZoneProvisionedManaged` | within data zone | reserved PTU | residency **and** guaranteed throughput |
| **Data Zone Batch** | `DataZoneBatch` | within data zone | ~50% cheaper | residency + overnight batch |
| **Standard** | `Standard` | within one Azure **geography** | pay per token | geography residency, lower volume |
| **Regional Provisioned** | `ProvisionedManaged` | within one Azure geography | reserved PTU | geography residency + throughput |
| **Developer** | `DeveloperTier` | any region | pay per token | **fine-tuned model evaluation only** — 24-h lifetime, no SLA, no residency guarantee |

### How to read the residency nuance (a classic trick)

- **Data at rest** stays in the designated Azure geography for *all* deployment types.
- **Inference data** is what moves: Global → anywhere; Data Zone → inside the zone; Standard/Regional Provisioned → inside the geography, possibly across regions in it.
- So "the data must never leave the EU" is answered by **Data Zone**, not by "Europe North region" alone. And "must be processed in one specific region" is **Standard**.

### Decision rules

| Question says | Answer |
|---|---|
| "lowest cost", "default", "newest model first" | Global Standard |
| "EU/US/APAC data zone", "EU Data Boundary" | Data Zone Standard (or Data Zone Provisioned if throughput is also required) |
| "must stay in a specific Azure region or geography" | Standard / Regional Provisioned |
| "predictable latency", "consistent high throughput", "99th percentile guarantee" | Provisioned (PTU) — Global or Data Zone or Regional to match residency |
| "millions of documents overnight", "not time sensitive", "half the cost" | Global Batch (or Data Zone Batch) |
| "test a fine-tuned model cheaply" | Developer |
| "prototype without creating a deployment" | Instant access (preview) |

> **PTU sizing is not an exam topic.** You will not be asked to compute PTUs. You will be asked *when* to choose provisioned vs standard.

### Training types are a separate axis from deployment types

Fine-tuning has its own **training type**, which decides where the *training job* runs. Do not confuse it with how you later *serve* the model.

| Training type | Where training runs | Trade-off |
|---|---|---|
| **Standard** | the resource's region | data-residency guarantee; fewer regions |
| **Data Zone** | within a supported data zone | residency at zone level; **only the US data zone is supported today** |
| **Global** | capacity beyond your region | cheaper and faster queueing; data and weights are copied to the training region |
| **Developer** | idle capacity | cheapest; jobs can be **preempted** and resumed; no SLA and no residency guarantee |

So a scenario can legitimately be: *train with Global training type, deploy with Data Zone Standard* — the first decides where training happens, the second where inference happens.

---

## 4. Quota, rate limits, and cost

- Quota is expressed as **TPM** (tokens per minute) and **RPM** (requests per minute), per model, per deployment, per region, per subscription.
- Exceeding quota returns **HTTP 429**. The correct handling, in order: honour `Retry-After` → exponential backoff with jitter → raise quota or add deployments → put multiple deployments behind a gateway.
- **Azure API Management as an AI gateway** is the standard answer when a question wants *load balancing across deployments, token-limit policies, token metrics, or semantic caching*. It is also the answer for "centralise keys and apply per-team rate limits".

### Cost levers, cheapest first

1. Smaller model or a distilled fine-tune.
2. Shorter prompts; cap output with `max_output_tokens`.
3. Batch instead of real-time.
4. Prompt caching for a large, repeated system prompt/context.
5. Semantic cache at the gateway for repeated questions.
6. PTU reservation **only** when load is genuinely steady — otherwise it wastes money.

> **Trap:** "reduce cost" questions often have a *quality-neutral* answer (batch, caching, smaller model) and a *quality-destroying* answer (lower `max_output_tokens` to something absurd, disable grounding). Pick the one that preserves quality.

---

## 5. Monitoring and observability

| What you monitor | Signal | Where |
|---|---|---|
| Model/agent latency, tokens, error rate, 429s | metrics | Azure Monitor → Foundry metrics |
| Per-call traces: model call, tool call, token usage, latency breakdown | traces (OpenTelemetry) | Application Insights, Foundry tracing |
| Quality drift | scheduled/continuous **evaluation** on a golden dataset or production sample | Foundry evaluation |
| Safety events | guardrail hits, blocked prompts/completions | guardrail annotations, Azure Monitor |
| Grounding quality | groundedness score over time | evaluations |
| Indexing health | indexer execution history, warnings, document count | Azure AI Search portal/metrics |
| Retrieval relevance | recall/precision against a labelled set, semantic ranker on/off | evaluation + relevance testing |

**Drift** on this exam means *quality degrading over time* (data changes, model/prompt changes), detected by re-running a fixed evaluation dataset — not statistical drift of features.

> **Trap:** "the team needs to know which tool call is slow" → **tracing**, not metrics. Metrics give aggregates; traces give per-span timing.

---

## 6. Security

### Identity — the default answer

| Requirement | Answer |
|---|---|
| No secrets in code or config | **Microsoft Entra ID + managed identity**, `DefaultAzureCredential` in dev, `ManagedIdentityCredential` in production |
| Call a model from an app | assign the app's identity **Foundry User** on the Foundry resource |
| Let a project read a Search index or Storage account | assign the **project's managed identity** the data-plane role on that resource (e.g. Search Index Data Reader, Storage Blob Data Reader) |
| Disable key access entirely | set `disableLocalAuth` on the resource |
| Keys still required by a legacy component | store in **Key Vault**, reference via the connection |

> `DefaultAzureCredential` is a *dev convenience chain*. In production, prefer a specific credential so a misconfigured environment cannot silently fall back to a developer's CLI identity.

### Agent identity (Microsoft Entra agent identities)

- An **agent identity blueprint** is the parent object and governing template; each **agent identity** is a special service principal created under it. Foundry provisions them with the agent. No client secret or certificate is used: a **federated identity credential** on the blueprint does the work, and neither the project, the agent code nor the project managed identity holds it.
- **A new agent identity has no permissions.** Grant them on the target service (Azure RBAC with the identity's **object ID** as assignee, a service-specific data-plane role such as Cosmos DB's, application permissions, or the service's own policy). **Authenticating is not authorizing**: a valid token is still denied without a role. Prefer **resource or resource-group scope**, not subscription-wide.
- **Runtime exchange (4 stages):** blueprint credentials to Entra, then an agent-identity token, then a token scoped to the downstream **audience**, then the tool call, where the downstream service checks the identity's roles.
- **Application-only** access (the agent's own authority, no signed-in user) versus **delegated** access (on behalf of the signed-in user, who needs access too). Work IQ MCP is on-behalf-of-user only. A tool connection set to **project managed identity** authentication needs the role on the project managed identity instead.
- **Hosted agents:** the token service gives code the **current agent instance's identity** by default; the project managed identity is **not available** to hosted-agent code. The same model covers voice-based prompt agents.

### RBAC — the roles that matter

| Role | Can do | Typical persona |
|---|---|---|
| **Foundry Agent Consumer** | invoke agent endpoints only | end user / calling service |
| **Foundry User** | build and develop in a project, read the resource, call models; no role assignment, no model management | developer |
| **Foundry Project Manager** | build, publish agents, assign **Foundry User** only | team lead |
| **Foundry Account Owner** | create projects/accounts, **manage models**, assign limited roles; cannot build | platform admin |
| **Foundry Owner** | everything: build, manage models, publish, assign | digital-native admin |
| **Contributor** | create resources, deploy models; **no data-plane build** | infra engineer |
| **Owner** | full including any role assignment | subscription owner |

Key facts the exam tests:

- The roles were **renamed in 2026** from *Azure AI User / Azure AI Owner / Azure AI Account Owner / Azure AI Project Manager*. Same IDs, same permissions. Both names may appear in options.
- **Do not** use `Cognitive Services*` roles for Foundry work — except **Cognitive Services Usages Reader**, which is the least-privilege role for *seeing quota*, and must be assigned at **subscription** scope.
- **Azure AI Developer** sounds right but is scoped to Azure ML workspaces and Foundry *hubs* — not Foundry projects. Classic distractor.
- **Fine-tuning needs data plane + control plane.** Only **Foundry Owner** has both built in; or assign **Foundry User** (data) + **Foundry Account Owner** (control).
- To **publish an agent**, the minimum is **Foundry Project Manager**.
- Quota visibility needs a **subscription-scoped** role — resource-group or project scope cannot see it.

### Network

| Requirement | Configuration |
|---|---|
| No public internet | **Private endpoint** on the Foundry resource + **disable public network access** |
| Agent must reach a private data source | **VNet integration / BYO VNet** for agents (hosted agents run in a VM-isolated sandbox connected to your VNet) |
| Outbound control for a hosted agent | **network egress controls** in the agent's guardrail (preview) |
| Data must not leave a zone | Data Zone deployment **and** resources in that zone |

> "Standard agent setup" (bring your own Cosmos DB / Storage / Search) is the answer when the requirement is *your* storage for threads, files, and vectors — for compliance, residency, or private networking. The default ("basic") setup uses Microsoft-managed storage.

#### Network isolation in detail

Three areas: **inbound** to the Foundry resource, **outbound** from the resource to other Azure services (Private Link), and **outbound from the Agent client** (VNet injection).

- **Inbound:** the public network access (PNA) flag is *Disabled* (private endpoint required), *Enabled from selected IP addresses*, or all networks. An unapproved private endpoint stays **Pending** until the resource owner approves it. Without a reachable client network, use a VPN gateway (**point-to-site** for one client, site-to-site for a network), ExpressRoute, or a Bastion jump box.
- **Removing vs enabling:** removing private endpoints does **not** make a project public, and enabling public access does **not** remove private endpoints.
- **Trusted Azure services** (Foundry Tools, Azure AI Search, Azure Machine Learning) get through a restricted project with a **network rule exception** plus a managed identity that holds a role.
- **Agent VNet injection:** the subnet is delegated to `Microsoft.App/environments` and is **/27 or larger**. Private endpoints to Search, Storage and Cosmos DB are **not auto-created**. Tool calls to endpoints outside Foundry also need a **project-level capability host** (account level alone is not enough). Secure egress with **Azure Firewall**, often in a hub-and-spoke layout.
- **Tool traffic:** MCP, OpenAPI, Azure Functions and A2A go through your VNet subnet; File Search through a private endpoint (the page lists Azure AI Search under both the private endpoint and the VNet subnet flows; the search service needs a private endpoint either way); Code Interpreter and function calling stay on the Microsoft backbone; **Bing Grounding, web search and SharePoint grounding use public endpoints** (block them with Azure policy if that is not allowed). An indexer that must use private endpoints needs `executionEnvironment: "Private"`, or it silently indexes nothing.

### CI/CD

The pattern the exam wants:

```
azd / Bicep / Terraform  →  provision resource + deployments + connections
GitHub Actions / Azure DevOps
   1. build + unit tests
   2. deploy to a dev project
   3. run evaluation against a golden dataset  ← quality gate
   4. promote (swap deployment / publish agent version)
   5. smoke test the endpoint
   6. monitor (traces + continuous evaluation)
```

The same flow as a picture:

```mermaid
flowchart TD
  P[Provision with azd, Bicep or Terraform] --> B[Build and unit tests]
  B --> D[Deploy to a dev project]
  D --> E[Evaluation against a golden dataset: the quality gate]
  E --> R[Promote: swap deployment or publish agent version]
  R --> S[Smoke test the endpoint]
  S --> M[Monitor: traces and continuous evaluation]
```

- Agent definitions and prompts belong **in source control**, deployed as code, not clicked together in the portal.
- **Evaluations as a pipeline gate** is the canonical "how do you prevent regressions?" answer.
- Use **versioned agents** and a **stable published endpoint**; clients call the endpoint, not the draft.

#### The Foundry agent evaluation task (GitHub Action / Azure DevOps extension, preview)

- It runs **offline** evaluation in the pipeline: you give a **dataset of test queries and a list of evaluators**; it calls the agents, runs the evaluators and writes a **summary report** (scores per metric, **confidence intervals**, and a **pairwise statistical comparison** when several agents are given). Live traffic is the separate job of continuous evaluation.
- Inputs: project endpoint, a model deployment for the judge, the data file, and `agent-ids` as `agent-name:version` (comma-separated; the first is the baseline unless `baseline-agent-id` is set). A tiny dataset gives no meaningful confidence interval or significance test.
- Data file: `name`, `evaluators`, `data` (a `query`, optional `ground_truth`/`context`); `data_mapping` overrides the column mapping. Categories: agent, RAG, risk and safety, general purpose, OpenAI graders, and custom evaluators (Python or LLM-as-a-judge).
- Authenticate with **Microsoft Entra ID**: Azure Login with OpenID Connect in GitHub, an Azure Resource Manager service connection plus `AzureCLI@2` in Azure DevOps. **Do not evaluate on every commit** (cost).
- **Bicep:** a configured Foundry resource can be **exported to Bicep** (it captures network rules, identity configuration and project associations); deploying needs a role that can create role assignments, such as **Owner**.

---

## 7. Responsible AI — guardrails

A **guardrail** (formerly "RAI policy" / "content filter") is a **named collection of controls**. Each control = *a risk* + *where to scan* + *what to do*.

### Four intervention points

| Point | Models | Agents |
|---|---|---|
| **User input** | ✅ | ✅ |
| **Tool call** (preview) | ❌ | ✅ |
| **Tool response** (preview) | ❌ | ✅ |
| **Output** | ✅ | ✅ |

### Risks you can control

Hate · Sexual · Self-harm · Violence · **User prompt attacks** (jailbreak) · **Indirect attacks** (XPIA, injected via documents/images/tool output) · **Spotlighting** (preview, models only) · **Protected material — text** · **Protected material — code** · **Groundedness** (preview, models only, **retires 30 Apr 2027**) · **PII** (preview) · **Task adherence** (preview)

### Actions and blocking levels

| Action | Meaning | Models | Agents |
|---|---|---|---|
| **Annotate** | record the detection, let it through | ✅ | ❌ |
| **Annotate and block** | record and stop | ✅ | ✅ |

| Blocking level | Blocks | Restrictiveness |
|---|---|---|
| **Off** | nothing (annotations still possible) | none |
| **Low** | high severity only | least |
| **Medium** | medium + high | medium |
| **High** | low + medium + high | most |

### Inheritance — a favourite trick question

- Models default to the **`Microsoft.DefaultV2`** guardrail.
- An agent with **no** guardrail assigned **inherits its model deployment's** guardrail.
- An agent **with** a guardrail assigned uses **only that** guardrail; it fully **overrides** the model's.
- Controls for risks unsupported on agents (Spotlighting, Groundedness) are silently skipped for agents but still apply to models sharing the guardrail.

> "Content filters only check output" — false. They check input **and** output, and for agents also tool calls and tool responses.

### Auditing and oversight

- **Trace logging** — every model call, tool call, and decision, exported to Application Insights.
- **Provenance metadata** — which sources grounded each answer; for generated media, **C2PA content credentials**.
- **Approval workflows** — human approval before an irreversible tool call (`require_approval="always"` on MCP tools, approval steps in workflows, `approval_mode="always_require"` in Agent Framework).
- **Oversight modes / constraints** — max iterations or turn limits, tool allow-lists, per-tool auth, agent identity in Entra, kill switch.

---

## 8. Exam traps in this domain

1. **Global Standard is never the data-residency answer.**
2. **Provisioned is about latency variance and guaranteed throughput**, not about being faster on average.
3. **Batch has no real-time SLA** — never pick it for interactive workloads even if the volume is huge.
4. **Developer tier expires after 24 hours** and has no SLA. It is not a production type.
5. **Contributor can deploy models but cannot build in a project** (no data actions).
6. **`Cognitive Services Usages Reader` at subscription scope** is the only Cognitive Services role the docs tell you to keep.
7. **Quota is per deployment**, so "add a second deployment in the same region" genuinely doubles TPM.
8. **Key-based auth bypasses RBAC entirely** — the key grants full access.
9. **Guardrail for the agent wins**, not the union of agent + model.
10. **PII is not the same control as Prompt Shields** — PII detects personal data; Prompt Shields detects attacks.
