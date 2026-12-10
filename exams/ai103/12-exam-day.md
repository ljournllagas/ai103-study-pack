# 12 — Exam day

## Logistics (official)

| Item | Value |
|---|---|
| Exam | AI-103: Developing AI Apps and Agents on Azure |
| Credential | Microsoft Certified: Azure AI Apps and Agents Developer Associate |
| Length | **100 minutes** |
| Pass | **700 / 1000** |
| Format | Proctored; may include interactive components; case studies possible |
| Languages | English first; other languages lag ~8 weeks |
| Delivery | Pearson VUE (online proctored or test centre) |
| Prerequisites | None |
| Renewal | Free online assessment, annually |
| Retake | 24 h after a first failure; longer after subsequent attempts |

**Register with a personal Microsoft account.** An organisational (work/school) account loses exam records if you leave the organisation, unrecoverably.

**Before exam week, use both free official tools:** the [Practice Assessment](https://aka.ms/AI103-PA) (AI Skills Navigator sign-in) is the only authoritative calibration of style and difficulty, and the [exam sandbox](https://aka.ms/examdemo) removes interface surprises. One run of each is worth more than a fourth mock in this app.

---

## The 100 minutes

Rough budget for a ~50-question exam:

| Activity | Time |
|---|---|
| Read the intro / any interactive instructions | 5 min |
| First pass, answering everything you know | 50 min |
| Second pass over flagged questions | 25 min |
| Case studies (they lock when you leave) | 15 min |
| Review + submit | 5 min |

Rules that actually move the score:

1. **Read the last sentence of the stem first.** It carries the constraint. The scenario above it is often decoration.
2. **If a question takes > 90 seconds, flag it and move on.** You cannot get partial credit for time spent.
3. **Do the case studies as a block, and finish them before leaving.** Once you move past a case study you cannot return to its questions.
4. **Answer everything.** There is no penalty for a wrong answer; a blank is a guaranteed zero.
5. **On "select two/three", count your selections before submitting.** Over-selecting scores zero on many item types.
6. **Do not change an answer unless you can name the fact you got wrong.** Second-guessing on vibes loses marks.

---

## Using Microsoft Learn during the exam

Microsoft Learn is available in a split screen. It is genuinely useful, and genuinely a trap:

**Use it for** — exact role names, SKU codes for deployment types, a specific evaluator name, a protocol name, an API operation name. Things that are *lookup-shaped*.

**Do not use it for** — reading a whole doc page to understand a concept, or searching for a scenario. The timer runs and the search results are throttled by your own reading speed.

**Efficient pattern:** have a mental list of the 8–10 terms you might need to confirm. Type the term, read the snippet, answer, move on. Do not open a second doc.

> Browsing is restricted to Microsoft Learn. Q&A, practice assessments, your profile, and all other sites are blocked.

---

## Question archetypes and how to attack them

| Archetype | Looks like | Strategy |
|---|---|---|
| **Constraint pick** | "You need the lowest cost…", "…most secure" | Find the constraint, use `08-decision-tables.md` logic, eliminate anything that violates a stated requirement |
| **Least effort** | "minimal development effort", "least administrative effort" | Prefer managed/built-in: prompt agent over hosted, File Search over building a pipeline, integrated vectorization over custom code |
| **Two true, one best** | several plausible answers | The differentiator is cost, latency, residency, or effort — find which one the stem states |
| **Code comprehension** | a Python snippet | Ask "what is missing?" Check the 10-point list at the end of `09-code-cookbook.md` |
| **Drag/drop order** | pipeline stages | Memorise orders: ingest→index→retrieve→prompt; create→poll→download; deploy→evaluate→promote |
| **Hot area / build list** | pick a component per row | Answer row by row independently; do not force a narrative |
| **Case study** | long scenario, then several questions | Read the *requirements* table first, then the questions; most requirements map to one question, while some are context or a constraint |
| **"Which TWO"** | multi-select | Each correct option usually maps to a distinct requirement in the stem |

---

## The 60-second pre-flight (mental checklist)

Before you start, remind yourself of the ten things most likely to be tested:

1. Global Standard ≠ residency. Data Zone = US/EU/APAC. Regional = geography.
2. Batch = 50% cheaper, 24 h, **no real-time SLA**.
3. Fine-tuning → **Foundry Owner** (data + control plane).
4. Function calling: **your app** executes.
5. File Search = managed store; AI Search tool = your index.
6. Hybrid = RRF; semantic ranker = L2 rerank; **not the same thing**.
7. Groundedness = supported by context. Relevance = on-topic. Completeness = nothing missing.
8. Transparent mask = regenerate. `input_fidelity=high` = keep identity.
9. Prompt Shields = detect/block; spotlighting = lower trust.
10. Irreversible action → **human approval**.

---

## Common ways people fail

| Mistake | Fix |
|---|---|
| Memorising SKUs and dates | Learn classes and behaviours; SKUs change quarterly |
| Reading community notes only | They contain three factual errors (see `10-source-conflicts.md`) |
| Skipping agents because it "looks like just tool calling" | It is 30–35% of the exam, and it is where tool-selection nuance lives |
| Never touching the portal | Half the questions describe a configuration blade you have never seen |
| Over-thinking "least privilege" | Sometimes the answer is Contributor, not a custom role |
| Ignoring the safety/evaluation domain as "soft" | It is embedded in domains 1–3 and appears in case studies |
| Practising only easy questions | Practise the ones you get wrong; that is where the marks are |

---

## After the exam

- **Pass:** the certification is valid for one year; renew free on Microsoft Learn by passing the online assessment before it expires. Earning AI-103 also satisfies the prerequisite for the Multi-Agent AI Solutions Expert (AI-500) path.
- **Fail:** you can retake after 24 hours. The score report breaks down performance by domain — study the weakest domain, not the whole syllabus, and re-sit within a week while the rest is still fresh.

---

## Final week plan

| Day | Do |
|---|---|
| −7 | Full quiz in exam mode. Record per-domain scores |
| −6 | Re-read the two weakest domain pages |
| −5 | Labs for the weakest domain only |
| −4 | `08-decision-tables.md` + `10-source-conflicts.md` |
| −3 | Quiz again, exam mode. Target > 80% overall |
| −2 | `09-code-cookbook.md` §14 checklist + re-read every explanation you got wrong |
| −1 | **No new material.** `08-decision-tables.md` only, twice. Sleep |
| Day 0 | The 60-second pre-flight above, then go |
