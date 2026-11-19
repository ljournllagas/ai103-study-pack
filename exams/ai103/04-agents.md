# 04 — Agents on Foundry (half of 30–35%)

**Covers blueprint §2.2.** Microsoft sources: [Foundry Agent Service overview](https://learn.microsoft.com/en-us/azure/foundry/agents/overview) · [toolbox / supported tools](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/toolbox-overview) · [Foundry IQ](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/what-is-foundry-iq)

The heaviest single topic on the exam. Most agent questions are really **"which tool"** or **"which orchestration pattern"** questions wearing a scenario.

---

## 1. What an agent is

```
agent = model + instructions (role, goal, constraints) + tools + conversation state
```

| Piece | What it decides | Exam phrasing |
|---|---|---|
| **Role / instructions** | persona, boundaries, output style, refusal rules | "the agent must never give legal advice" |
| **Goal** | what "done" looks like | "complete the task end to end" |
| **Model** | reasoning quality, cost, latency, modality | "cheapest model that can still call tools" |
| **Tools** | what it can *do* and *know* | "must look up order status" |
| **Conversation tracking** | how context survives turns | "conversation must survive a service restart" |
| **Memory** | what survives *across* conversations | "remember the customer's preferences next week" |
| **Guardrail** | what it may not say or do | "must not output PII" |

### Tool schemas are prompt engineering

A function tool is a JSON Schema object: `name`, `description`, `parameters`, `required`. The model selects tools by **reading the descriptions**. Consequences the exam tests:

- Vague or overlapping descriptions → **wrong tool selection** → fix the *descriptions*, not the model.
- Too many tools in context → token cost and worse selection → use **tool search** (discovery) or split into specialist agents.
- Parameters must be typed and required-marked, or the model passes garbage.

---

## 2. Agent types — pick by how much you want to manage

| Type | You write | Foundry runs | Best for |
|---|---|---|---|
| **Prompt agent** | instructions + model + tools (config only) | everything | fastest path; internal tools; production agents without custom orchestration |
| **Voice-based prompt agent** | voice config, instructions, tools | voice orchestration via **Voice Live** | real-time spoken agents without hosting voice code |
| **Hosted agent** | your code (Agent Framework, LangGraph, OpenAI Agents SDK, custom) as container or .zip | hosting, scaling, endpoint, identity | custom orchestration, multi-agent systems, custom protocols |
| **Ephemeral agent** | nothing persisted — you call the **Responses API** directly | model + tools only | agent logic that ships with your app and versions with your code |

Rules of thumb:

- "Least operational effort" → **prompt agent**.
- "Must run our existing LangGraph code" → **hosted agent**.
- "Definition must live in source control with the app, no agent resource to manage" → **ephemeral agent via Responses API**.
- "Phone callers, low latency, barge-in" → **voice-based prompt agent** (or Voice Live directly).

### Conversation tracking — two vocabularies, both still appear

| | Current | Legacy ("classic") |
|---|---|---|
| Unit | **conversation** / Responses API with `previous_response_id` | **thread → message → run** |
| Create | `responses.create(previous_response_id=…)` or a conversation object | `agents.create_agent` → `threads.create` → `messages.create` → `runs.create_and_process` |
| State lives | service-side | service-side, per thread |
| Status | recommended | older sample code; may still appear in questions |

> If a question shows `threads.create` / `runs.create_and_process`, it is not wrong — it is the classic API. Answer the *behavioural* question (state ownership, isolation, persistence), not the syntax.

### Memory

| Kind | Scope | Where it lives | Use |
|---|---|---|---|
| **Short-term** | one conversation | conversation/thread state | follow-ups, pronoun resolution |
| **Long-term** | across conversations | a memory store (Foundry memory tool, or your own Cosmos DB / Redis / vector store) | user preferences, prior cases |
| **Knowledge** | shared, authoritative | Foundry IQ knowledge base / AI Search index | policies, product docs, tickets |

- Long conversations must be **trimmed or summarised** to fit the context window — that is a real design step, not an optimisation.
- "The agent forgets between sessions" → add long-term memory.
- "Two users see each other's history" → conversation isolation (per-user conversation id / per-user store partition).
- "Threads and files must be in our own Cosmos DB and Storage" → **standard agent setup / bring your own resources**.

---

## 3. The tool catalogue

| Tool | What it does | Choose when the question says |
|---|---|---|
| **File Search** | service-managed vector store over files you upload | "a few PDFs", "least effort", "no search infrastructure" |
| **Azure AI Search** | queries an index you own, via a project connection | "existing enterprise index", "we already govern the index", "security trimming" |
| **Web search / Grounding with Bing** | live public web results with citations | "current", "latest", "today's price" |
| **Code Interpreter** | sandboxed Python: maths, CSVs, charts, file conversion | "calculate", "analyse this spreadsheet", "plot" |
| **Function calling** | model returns a call; **your app** executes it | "call our internal service", "logic that runs in our process" |
| **OpenAPI tool** | the *service* calls a REST API described by an OpenAPI 3 spec | "existing REST API with a spec", "no custom code" |
| **MCP tool** | remote tool server over Model Context Protocol | "reuse tools across agents/frameworks", "third-party tool server" |
| **Foundry IQ knowledge base** | permission-aware, multi-source, agentic retrieval with citations | "shared knowledge across agents", "permission-aware", "complex multi-part questions" |
| **SharePoint / Work IQ** | Microsoft 365 content and collaboration signals | "documents in SharePoint", "meetings and chats" |
| **Fabric data agent / Fabric IQ** | analytics over OneLake / Power BI semantics | "Power BI", "Fabric", "business metrics" |
| **Azure Functions** | serverless custom logic exposed as a tool | "run our function on a schedule/trigger" |
| **Connected agents / A2A** | delegate to another agent | "orchestrator delegates to specialists", "agent built by another team" |
| **Browser automation** | drive a web UI | "the vendor has no API" |
| **Computer use** | control a desktop UI | "legacy desktop app, no API" |
| **Image generation** | generate images from the agent | "the agent should produce a diagram/image" |
| **Deep research** | multi-step web research producing a report | "compile a research report from many sources" |
| **Memory** | persist facts across conversations | "remember me next time" |
| **Skills** (preview) | packaged multi-step workflow, versioned | "reusable workflow the agent can invoke" |

### Function calling vs OpenAPI vs MCP — the distinction that gets tested

| | Who executes | Where the logic lives | Auth |
|---|---|---|---|
| **Function calling** | **your application** | in your process | whatever your app uses |
| **OpenAPI tool** | **the Foundry service** | an HTTP endpoint | anonymous, API key via connection, or managed identity |
| **MCP tool** | **the MCP server** | remote server | key, Entra (agent/project identity), OAuth passthrough, or anonymous |

> "The agent must call our internal C# service **without us hosting a tool server** and **without the service calling out to the internet**" — function calling, executed in-process. The model only *proposes*.

### Toolbox (new, and a likely distractor-buster)

A **toolbox** curates tools once and exposes them through a **single MCP-compatible endpoint** shared by many agents and frameworks, with:

- centralised **authentication** (credential injection, Entra, OAuth passthrough),
- **guardrails** applied at the toolbox level,
- **versioning** — promote a new default version without redeploying agents,
- **tool search** — hides tools behind `tool_search` + `call_tool` meta-tools so hundreds of tools don't flood the context window.

Choose a toolbox when the question says *"many agents", "same tools", "don't duplicate credentials", "too many tools for the context window"*.

Note: **function calling, Bing grounding, computer use, image generation, SharePoint, Fabric data agent, and Azure Functions are direct-only** — they cannot live in a toolbox.

---

## 4. Knowledge: the four "IQ" layers

| Layer | Scope | Question it answers |
|---|---|---|
| **Foundry IQ** | enterprise data (Blob, SharePoint, OneLake, web) | "what does our organisation know?" — permission-aware, cited, shared across agents |
| **Work IQ** | Microsoft 365 signals (documents, meetings, chats, workflows) | "how does our organisation work?" |
| **Fabric IQ** | Fabric semantics (ontologies, semantic models, graphs, data agents) | "what do our numbers mean?" |
| **Web IQ** | public web | "what is true right now, publicly?" |

**Foundry IQ in one line:** a *knowledge base* = knowledge sources + retrieval parameters, queried with **agentic retrieval** (LLM plans subqueries → runs them in parallel → semantic rerank → merged answer with citations → permissions enforced at query time under the caller's Entra identity).

| Requirement | Answer |
|---|---|
| One knowledge base shared by several agents | **Foundry IQ** |
| Answers must respect the user's file permissions | **Foundry IQ** (ACL sync + query-time enforcement) |
| Complex, multi-part question needing several searches | **agentic retrieval** |
| Simple FAQ over 20 PDFs, least effort | **File Search** |
| You already have a tuned index and security trimming | **Azure AI Search tool** |

---

## 5. Orchestration patterns

### The five Agent Framework patterns

| Pattern | Topology | Behaviour | Trigger words |
|---|---|---|---|
| **Sequential** | pipeline | each agent receives the previous output + full history | "pipeline", "step by step", "draft then review" |
| **Concurrent** | fan-out / fan-in | all agents work in parallel on the same input; results aggregated | "parallel", "multiple perspectives", "ensemble", "vote" |
| **Handoff** | mesh (peer to peer) | control and **full context** transfer to the receiving agent, which takes **ownership** | "escalate", "transfer to a specialist", "triage" |
| **Group chat** | star (orchestrator in the middle) | shared conversation, a manager or function picks the next speaker, iterative refinement | "roundtable", "collaborative review", "debate" |
| **Magentic** | manager + workers | manager builds and revises a **task ledger**, assigns subtasks dynamically | "open-ended", "unknown sub-problems", "plan as you go" |

### Pattern details the exam can ask

- **Handoff** is a **mesh** with **no orchestrator**: each agent decides when to hand off, from rules or message content. It only supports `Agent`, and the agents must support **local tools execution**.
- **Group chat** is a **star** with an orchestrator that picks the next speaker (round-robin, prompt-based, or custom logic); **all agents see the full conversation history**, and a round-robin manager can be capped with a maximum number of turns.
- **Magentic** has the same architecture as group chat, but its manager **plans**. For simpler coordination without complex planning, use **group chat instead**. The builder limits coordination rounds, consecutive stalls before replanning, and plan resets, and has a flag for **human-in-the-loop plan review**.
- **Sequential** agents consume the previous agent's **full conversation** (inputs and responses) by default; configure them to consume only its **response messages** instead.

### Tool details the exam can ask

- **File search:** limits are **10,000 files per vector store**, **512 MB** and **5,000,000 tokens** per file. Vector stores made through a conversation or message attachment **expire seven days after last use** and runs then fail (recreate and reattach). The **standard agent setup** keeps files in your storage and ingests them with your Azure AI Search. Uploading needs **Storage Blob Data Contributor** on the project's storage; creating and running agents needs **Foundry User** (renamed from Azure AI User). No citations? The model skipped the tool; force it with `tool_choice="required"`.
- **Code Interpreter:** one session per conversation (concurrent conversations get separate sessions), active **one hour** by default with a **30-minute idle timeout**, isolated by a Hyper-V boundary; the sandbox **does not inherit your agent subnet** and its sessions make **no outbound requests**.
- **Both** carry charges **beyond token fees**, and **neither supports user isolation when used through a toolbox in a hosted agent**.
- **Computer use:** is **generally available** as the `computer` tool on a computer-use model deployment (the `computer-use-preview` tool is the legacy path); on pending safety checks **pause, have a person review, then send `acknowledged_safety_checks`**; send a fresh screenshot after every action.
- **A2A:** 401/403 means the connection's authentication type does not match the endpoint; if the remote agent is never called, the prompt does not require it or a conflicting tool choice is set.

### Foundry workflows (the visual designer, preview)

A **workflow** is a UI-based, declarative, predefined sequence in Foundry that orchestrates agents and business logic in a visual builder. Use one for a repeatable multi-agent process with if/else branching, variables and human-in-the-loop steps, with no orchestration code. Contributor role or higher on the project is needed to create or edit one.

- **Templates:** *Human in the loop* (asks the user a question and awaits input, e.g. an approval), *Sequential* (passes each result to the next agent in order), *Group chat* (passes control dynamically between agents, e.g. escalation or expert hand-off).
- **Nodes:** Agent (invoke an agent), Logic (`if/else`, go to, for each), Data transformation (set or parse a variable), Basic chat. **Hosted agents are not supported in the designer**; orchestrate from inside a hosted agent with Microsoft Agent Framework workflows.
- **Authoring habits:** Foundry does **not** autosave, so select **Save** after every change (each save is a new, unchangeable version; a YAML view stores the same definition). Power Fx formulas need a scope prefix: `System.` or `Local.` (error "Name isn't valid" means a missing prefix; "Type mismatch" means convert with `Text()` or `Value()`). For structured output set the agent's Text format to **JSON Schema** and save the output as a variable.
- **Retirement:** the visual designer and in-portal execution end on **December 1, 2026**. Export the YAML first; Foundry keeps running YAML workflow definitions deployed as a **hosted agent**. Migration paths: **Microsoft Agent Framework** (code-first, recommended), **Azure Logic Apps** (stays visual and low-code), **A2A** (a lightweight hand-off between two agents).

Handoff vs agent-as-tool is the classic discrimination:

| | **Handoff** | **Agent-as-tool / connected agent** |
|---|---|---|
| Control | passed away permanently | returns to the caller |
| Ownership | receiving agent owns the task | caller keeps ownership |
| Context | full conversation transferred | caller decides what to pass |

### Beyond Agent Framework

| Mechanism | When |
|---|---|
| **Connected agents** (Foundry, no code) | an orchestrator delegates to specialist agents as tools |
| **Workflows** (Foundry, visual/YAML) | multi-step business process with branches, human approval steps, and non-agent components |
| **A2A protocol** | agents built on **different platforms/frameworks** must discover and call each other |
| **MCP** | tools, not agents |

> A2A is for **agent↔agent**; MCP is for **agent↔tool**. A question offering both is testing exactly that.

---

## 6. Safeguards for autonomous behaviour

| Safeguard | What it prevents | How |
|---|---|---|
| **Approval before irreversible action** | sending money, deleting records, emailing a customer | `require_approval="always"` on MCP tools; `approval_mode="always_require"` in Agent Framework; an approval step in a workflow |
| **Iteration / turn limit** | runaway loops and cost blowups | max rounds / max iterations |
| **Tool allow-list** | privilege escalation via a tool the agent should not have | register only required tools; per-tool auth |
| **Scoped identity** | an agent reading data its user cannot see | dedicated Entra agent identity + least-privilege RBAC + OBO |
| **Guardrails** | harmful output, injection, PII leak | controls at user input, tool call, tool response, output |
| **Task adherence check** | agent drifting from its instructions | Task Adherence evaluator / guardrail control |
| **Kill switch / fallback to human** | agent stuck or wrong | escalation path, circuit breaker |
| **Network egress control** (hosted agents) | data exfiltration via outbound calls | egress allow-list in the guardrail |

**Semiautonomous** = the agent proposes, a human disposes. **Autonomous** = the agent acts within limits. Any question about money, deletion, legal commitments, or external communication should resolve to **human approval**.

---

## 7. Monitoring and evaluating agents

| Need | Mechanism |
|---|---|
| See every decision | **tracing** (one trace, a span per model call / tool call / retrieval) |
| Which tool is slow | trace span duration |
| Token cost per conversation | token analytics on traces |
| Did the agent solve the task | **Task Completion**, **Intent Resolution** |
| Did it follow instructions | **Task Adherence** |
| Did it choose tools well | **Tool Call Accuracy** / Selection / Input Accuracy / Output Utilization / Success |
| Did it behave safely | XPIA, Prohibited Actions, Sensitive Data Leakage, content harms |
| Overall conversation quality | **Customer Satisfaction** (helpfulness, completeness, clarity, tone, resolution, adaptability) |
| Custom business criteria | **Rubric** evaluator with weighted dimensions |
| Systematic error analysis | cluster failed traces by failure class, fix the class |

**Error analysis workflow:** pick failing traces → label the failure (retrieval miss / wrong tool / bad args / instruction violation / safety block / timeout) → fix the largest cluster → re-run the same evaluation set → compare.

---

## 8. Publishing

- Agents are **versioned automatically**; you can roll back or diff versions.
- **Publish** promotes a version to a managed resource with a **stable endpoint** (needs **Foundry Project Manager** at minimum).
- Distribution: **Microsoft Teams**, **Microsoft 365 Copilot**, **Entra Agent Registry**, or programmatic invocation.
- Protocols: OpenResponses / Activity for M365 publishing, Invocations for custom apps, **A2A** for agent-to-agent (A2A v1.0 GA, v0.3 preview).

---

## 9. Traps in this domain

1. **More agents is not better.** A single agent with good tools beats a fragile multi-agent system; the exam rewards the simplest architecture that meets the requirement.
2. **Handoff ≠ agent-as-tool.** Ownership transfer is the discriminator.
3. **Group chat needs a speaker-selection strategy**; function-based and manager-based selection are mutually exclusive.
4. **MCP is tools, A2A is agents.**
5. **Memory ≠ conversation history.** One is across sessions, one is within.
6. **Function calling never executes server-side.**
7. **Approval is for irreversible actions**, not for every tool call (that would defeat automation).
8. **A guardrail on the agent overrides the model's guardrail** — it does not merge.
9. **Prompt agents have no code to maintain**; if a scenario needs custom orchestration logic, that is a hosted agent.
10. **"Reuse the same tools across five agents without duplicating credentials"** → toolbox, not five copies of the tool config.
