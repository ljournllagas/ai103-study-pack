# AI-103 Study Pack — Azure AI Apps and Agents Developer Associate

A complete, self-contained study resource for **Exam AI-103: Developing AI Apps and Agents on Azure**, built from the official Microsoft Learn skills outline (version: **skills measured as of April 16, 2026**) and cross-checked against four community resources.

Everything here is offline-readable Markdown plus one zero-dependency HTML quiz. No account, no build step, no internet required after download.

---

## Start here

| If you have… | Do this |
|---|---|
| **2 days** | Read `08-decision-tables.md` → `12-exam-day.md` → run the quiz in Exam mode twice → read every explanation you got wrong |
| **1 week** | `01` → `08` in order, skimming code. Run quiz per domain. Read `10-source-conflicts.md` so you do not memorise a wrong fact |
| **3–4 weeks** | Full read, then do the labs in `11-labs.md`, then quiz until you score >85% in every domain |
| **Already build on Foundry** | `01-exam-blueprint.md` (check gaps) → `10-source-conflicts.md` → quiz → labs only for weak domains |

**Suggested order:** `01` blueprint → `02` platform → `03` generative apps → `04` agents → `05` vision → `06` language & speech → `07` information extraction → `08` decision tables → `09` code cookbook → `10` conflicts → `11` labs → `12` exam day → `practice/`.

---

## What's in the pack

| File | What it is | Exam weight it covers |
|---|---|---|
| `01-exam-blueprint.md` | Every official skill bullet, mapped to the page that teaches it, plus exam logistics and the 2026 naming changes | all |
| `02-foundry-platform.md` | Resource/project model, endpoints, SDKs, deployment types, quota, monitoring, RBAC, network, CI/CD, guardrails | 25–30% |
| `03-generative-ai-apps.md` | Models, Responses API, prompting, parameters, structured output, RAG, tools, evaluation, fine-tuning, observability | 30–35% (half) |
| `04-agents.md` | Agent types, tool catalogue, memory, orchestration patterns, MCP/A2A, approval flows, agent evaluation | 30–35% (half) |
| `05-computer-vision.md` | Image/video generation and editing, multimodal understanding, Content Understanding, visual responsible AI | 10–15% |
| `06-language-speech.md` | LLM text analysis vs Foundry Tools, Translator, speech to text / text to speech / Voice Live | 10–15% |
| `07-information-extraction.md` | Azure AI Search pipeline, query modes, enrichment skills, multimodal ingestion, document extraction | 10–15% |
| `08-decision-tables.md` | The "question says X → answer is Y" master tables. Highest value per minute on the night before | all |
| `09-code-cookbook.md` | Python you should be able to read: project client, Responses, RAG, agent + tools, image edit, Content Understanding, speech, indexer | 30–35% |
| `10-source-conflicts.md` | Where the community sources disagree with Microsoft — and which claim wins. Read this before memorising anything | all |
| `11-labs.md` | Hands-on exercises with the exact thing to observe in each, plus free Microsoft lab sites | all |
| `12-exam-day.md` | Logistics, timing, question strategy, in-exam Microsoft Learn use | all |
| `practice/questions.json` | 133 original questions with answers, explanations and source links, plus 3 case studies (148 items) | all |
| `practice/quiz.html` | Offline study app: **practice** (instant feedback), **exam** (51 questions, timed, scored) and **case study** (scenario + locked requirement list) modes | all |
| `practice/question-bank.md` | The questions as readable Markdown, generated from the JSON | all |
| `practice/case-studies.md` | The three case studies as readable Markdown | all |
| `13-question-audit.md` | The audit: automated checks, corrections made, and the coverage matrix against all 226 stems from the community practice exam | all |

---

## Source hierarchy used to build this pack

When two sources disagree, this is the order of authority. `10-source-conflicts.md` records every disagreement found.

1. **Microsoft Learn study guide for AI-103** — defines what is *on the exam* (weights, bullet list, date).
2. **Microsoft Learn product documentation** — defines what is *true about the product*.
3. The five community sources — useful for phrasing, mnemonics and question style, but they go stale and they occasionally get facts wrong.

> The exam is written against the **April 16, 2026** skills list. Product docs move faster than that. Where a feature was renamed after April 2026, this pack gives the exam-era name first and the new name in brackets.

---

## Naming you must know (the exam mixes old and new)

| Older name (still appears in questions) | Current name |
|---|---|
| Azure AI Foundry / Azure AI Studio | **Microsoft Foundry** |
| Azure AI services / Cognitive Services | **Foundry Tools** |
| Azure AI Search | Azure AI Search (unchanged, but now also powers **Foundry IQ**) |
| Azure OpenAI Service | Foundry Models sold by Azure |
| Hub-based project | *(retired concept — one Foundry resource, many projects)* |
| Azure AI User / Azure AI Owner | **Foundry User / Foundry Owner** (renamed 2026, same role IDs) |
| Content filter / RAI policy | **Guardrail** (a named collection of controls) |
| Content Understanding "pro mode" | **Agentic mode** in the 2026-06-01-preview API (exam still says "pro mode") |

---

## Exam facts

| Item | Value |
|---|---|
| Passing score | **700 / 1000** |
| Time | **120 minutes** |
| Typical length | ~40–60 questions, case studies possible, labs possible |
| Prerequisites | None formally; audience is a Python developer familiar with Azure |
| Languages | English first; localised versions lag ~8 weeks |
| Renewal | Free online assessment annually |
| Microsoft Learn during exam | **Available**, split screen, timer keeps running, browsing restricted to Learn |
| Case studies | Cannot be revisited once you leave them |

---

## Run the quiz

Open `practice/quiz.html` in any browser — double-click is enough, it needs no server and no internet.

- **Practice mode** — answer, get the explanation immediately, filter by domain.
- **Exam mode** — 51 questions drawn to the real domain weights, 120-minute timer, score at the end with a per-domain breakdown.
- **Case study mode** — three original scenarios, each with a numbered requirement list and five linked questions, scored together. This mirrors the real format where a case study's questions lock once you leave it.
- **Copy a re-learn prompt** — on every wrong answer (practice, exam review and case study) an *Optional* button copies a ready-made prompt to the clipboard. It includes the question, both your answer and the correct one *with their full text*, the explanation and the Microsoft source — plus, for case studies, the scenario and its requirements. It then asks the AI agent for seven things in order: why your choice is wrong, why the correct one is right, a plain-English version, an "explain it like I'm five" version, a simple worked scenario, a memory hook, and finally one check question. Paste it into any AI agent.

To regenerate the quiz and the Markdown banks after editing the JSON:

```powershell
cd practice
node build-quiz.mjs     # validates + builds questions.json, quiz.html, the two .md banks
node audit.mjs          # answer-key consistency check
node coverage.mjs       # topic coverage table
```

---

## How this pack was validated

- Every Microsoft Learn URL cited in the pages and the question bank was checked with an HTTP request — **75/75 resolve**.
- **Independent audit:** every one of the 148 items was scored 1–10 by fresh-context sub-agents that did not write them, in four rounds, until **148/148 reached 10/10**. The rounds and the errors they caught are recorded in `13-question-audit.md` §7.
- `build-quiz.mjs` refuses to build on a duplicate id, an out-of-range answer index, a mismatched domain, a missing source link, or a malformed case study.
- Options are deterministically shuffled and the correct-answer letter is balanced (34 each) so that guessing one letter cannot beat chance.
- `audit.mjs` cross-checks every marked answer against its explanation; the 16 flags it raises today were reviewed individually and none is a wrong key.
- `similarity.mjs` confirms the bank is original: **0 of 148 items** share an eight-word run with any of the 226 source stems.
- The quiz was exercised in a browser: practice feedback, multi-select scoring, 51-question exam draw at the real domain weights, countdown, per-domain results, and case-study scoring.
- `13-question-audit.md` records the full audit, the five corrections it produced, and the coverage matrix against all 226 stems scraped from the community practice exam.

---

## Honest limits of this pack

- Model names and preview/GA status change monthly. Where a specific model is named, the exam is testing the **class**, not the SKU. Learn the decision rule, not the version number.
- The question bank is original and blueprint-aligned, not leaked exam content. Use it to find gaps, not to memorise answers.
- Three community claims are demonstrably outdated (see `10-source-conflicts.md`). Anything that contradicts Microsoft Learn should be treated as suspect, including this pack — every factual page links its Microsoft source.
