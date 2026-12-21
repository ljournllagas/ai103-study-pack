# AI-103 Study Pack — Azure AI Apps and Agents Developer Associate

A complete, self-contained study resource for **Exam AI-103: Developing AI Apps and Agents on Azure**, built from the official Microsoft Learn skills outline (version: **skills measured as of April 16, 2026**) and cross-checked against the five resources listed under **Sources** below.

Everything here is offline-readable Markdown plus one zero-dependency HTML quiz. No account, no build step, no internet required after download.

---

## Start here

| If you have… | Do this |
|---|---|
| **2 days** | Read `08-decision-tables.md` → `12-exam-day.md` → run the quiz in Exam mode twice → read every explanation you got wrong |
| **1 week** | `01` → `08` in order, skimming code. Run quiz per domain. Read `10-source-conflicts.md` so you do not memorise a wrong fact |
| **3–4 weeks** | Full read, then do the labs in `11-labs.md`, then quiz until you score >85% in every domain |
| **Already build on Foundry** | `01-exam-blueprint.md` (check gaps) → `10-source-conflicts.md` → quiz → labs only for weak domains |

**Suggested order:** `01` blueprint → `02` platform → `03` generative apps → `04` agents → `05` vision → `06` language & speech → `07` information extraction → `08` decision tables → `09` code cookbook → `10` conflicts → `11` labs → `12` exam day → `site/`.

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
| `exams/ai103/generated/questions.json` | 543 original questions with answers, explanations and source links, including 55 code-reading questions (20 of them "fix the code"), 30 multiple-response, 30 Yes/No hot-area rows, 30 per-row selection and 30 ordering questions, plus 8 case studies (40 items) — 583 items | all |
| `site/quiz.html` | Offline study app: **practice** (instant feedback), **exam** (51 bank questions plus a locked five-question case study, timed, scored), **case study** (scenario + locked requirement list) and **drill** (spaced repetition of the questions you got wrong) modes, plus **recall cards** (208 flashcards generated from `08-decision-tables.md`, the naming table below, and the 24 claims checked in `10-source-conflicts.md`) a searchable **cheat sheet** of the same material, and a **study** reader for the twelve chapters | all |
| `exams/ai103/generated/question-bank.md` | The questions as readable Markdown, generated from the JSON | all |
| `exams/ai103/generated/case-studies.md` | The eight case studies as readable Markdown | all |
| `exams/ai103/video-ai103-50-extract.md` | Item-by-item triage of the 50-question practice video: what was added, what was already covered, and which answers were wrong | all |
| `13-question-audit.md` | The audit: automated checks, corrections made, and the coverage matrix against all 226 stems from the community practice exam | all |

---

## Sources

### The five resources this pack was built from

| # | Source | Type | How it was used |
|---|---|---|---|
| 1 | [Microsoft Learn — Course AI-103T00](https://learn.microsoft.com/en-us/training/courses/ai-103t00) | Official course | Defines the taught scope: 4 learning paths, 31 modules |
| 2 | [AI-103 practice exam — sefstratiou-ai](https://sefstratiou-ai.github.io/ai-103-practice-exam/) | 226-question community bank | Coverage baseline: all 226 stems extracted and diffed against this bank |
| 3 | [Rishab Kumar — AI-103 notes](https://rishabkumar.com/notes/azure-ai-apps-and-agents-developer-associate/) | Community notes | Question phrasing, decision tables, exam-day tactics |
| 4 | [AI-103 study guide — pratip-bagchi](https://github.com/pratip-bagchi/ai-103-study-guide/tree/main/AI-103-StudyGuide) | Community chapters | Mnemonics and memory hooks; three factual errors found and logged |
| 5 | [CertiAce — AI-103 study guide](https://certiace.com/study-guides/ai-103) | Vendor guide | Exam logistics cross-check, study-plan structure |

### Video extraction (2026-11-04)

| Source | Type | How it was used |
|---|---|---|
| [AI-103 - Exam Prep - Practice 50 Questions (Out of 203)](https://www.youtube.com/watch?v=zMv_tGQ_D40) | 50-question video walkthrough | Captions plus on-screen text recovered and triaged item by item: **11 questions added**, 28 already covered, 11 rejected. The full table is in `exams/ai103/video-ai103-50-extract.md` |

The video's own wording is close to a public exam dump, so nothing was copied: each surviving item was rewritten as an original question and re-sourced to Microsoft Learn. The questions the video gets wrong were rejected, not repaired — `prebuilt-documentFieldSchema` only proposes a schema, `prebuilt-layout` is not the documented barcode analyzer, there is no `image_variation` mode, and "multi-file pro mode" belongs to a retired API version.

### Official Microsoft sources

**Exam and course**

| Source | What it settles |
|---|---|
| [Exam study guide AI-103](https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/ai-103) | **Authoritative scope**: domains, weights, every skill bullet (skills measured 16 Apr 2026) |
| [Certification page](https://learn.microsoft.com/en-us/credentials/certifications/azure-ai-apps-and-agents-developer-associate/) | Pass mark, duration, languages, renewal, retake policy |
| [Official practice assessment](https://aka.ms/AI103-PA) | Microsoft's own practice questions (AI Skills Navigator sign-in) |
| [Exam prep video](https://aka.ms/AI103-ExamPrep) | Microsoft's exam-prep session |
| [Exam sandbox](https://aka.ms/examdemo) | The real exam UI, so the interface holds no surprises |

**The four learning paths behind the course**

| Learning path | Modules |
|---|---|
| [Develop generative AI apps](https://learn.microsoft.com/en-us/training/paths/develop-generative-ai-apps/) | 6 modules — projects, model selection, chat apps, tools, optimisation, responsible AI |
| [Develop AI agents on Azure](https://learn.microsoft.com/en-us/training/paths/develop-ai-agents-azure/) | 10 modules — agent service, custom and MCP tools, Foundry IQ, Web IQ, M365, workflows, Agent Framework, multi-agent, A2A |
| [Develop natural language solutions](https://learn.microsoft.com/en-us/training/paths/develop-language-solutions-azure-ai/) | 7 modules — Language, Language MCP, speech, Speech MCP, Voice Live, translation |
| [Extract insights from visual data](https://learn.microsoft.com/en-us/training/paths/insight-visual-data/) | 8 modules — vision chat, image generation, video, Content Understanding ×3, Document Intelligence, AI Search |

**Free hands-on lab sites** (sandbox provided, no Azure subscription needed)

| Path | Labs |
|---|---|
| Generative AI apps | https://microsoftlearning.github.io/mslearn-ai-studio/ |
| AI agents | https://microsoftlearning.github.io/mslearn-ai-agents/ |
| Language and speech | https://microsoftlearning.github.io/mslearn-ai-language/ |
| Computer vision | https://microsoftlearning.github.io/mslearn-ai-vision/ |

**Product documentation used for the facts** — the hubs, then the pages that decide the most answers

| Topic | Page |
|---|---|
| Foundry (hub) | https://learn.microsoft.com/en-us/azure/foundry/ |
| Agents (hub) | https://learn.microsoft.com/en-us/azure/foundry/agents/overview |
| Deployment types | https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types |
| Roles and RBAC | https://learn.microsoft.com/en-us/azure/foundry/concepts/rbac-foundry |
| Guardrails and controls | https://learn.microsoft.com/en-us/azure/foundry/guardrails/guardrails-overview |
| Evaluators | https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators |
| Foundry IQ (knowledge) | https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/what-is-foundry-iq |
| Fine-tuning | https://learn.microsoft.com/en-us/azure/foundry/fine-tuning/overview |
| Content Understanding | https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/overview |
| Agentic retrieval (Search) | https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview |
| Azure AI Search (hub) | https://learn.microsoft.com/en-us/azure/search/ |
| Azure Speech | https://learn.microsoft.com/en-us/azure/ai-services/speech-service/overview |
| Document translation | https://learn.microsoft.com/en-us/azure/ai-services/translator/document-translation/overview |

Every individual question cites its own exact page in the `source` field of `exams/ai103/generated/questions.json` - **111 unique Microsoft Learn URLs**, all resolving (rechecked 2026-12-16) - and every study page links its sources inline.

### How conflicts between sources were resolved

1. **Microsoft Learn study guide for AI-103** — decides what is *on the exam* (weights, bullet list, date).
2. **Microsoft Learn product documentation** — decides what is *true about the product*.
3. The four community sources — useful for phrasing, mnemonics and question style, but they go stale and occasionally get facts wrong.

`10-source-conflicts.md` records every disagreement found, with the ruling and the Microsoft evidence.

> The exam is written against the **April 16, 2026** skills list. Product docs move faster than that. Where a feature was renamed after April 2026, this pack gives the exam-era name first and the new name in brackets.

*All links in this section were checked on 2026-11-04.*

---

## Naming you must know (the exam mixes old and new)

| Older name (still appears in questions) | Current name |
|---|---|
| Azure AI Foundry / Azure AI Studio | **Microsoft Foundry** |
| Azure AI services / Cognitive Services | **Foundry Tools** |
| Azure AI Search | **Foundry IQ** (new name on Microsoft Learn; the exam can still say Azure AI Search) |
| Azure OpenAI Service | Foundry Models sold by Azure |
| Hub-based project | *(retired concept — one Foundry resource, many projects)* |
| Azure AI User / Azure AI Owner | **Foundry User / Foundry Owner** (renamed 2026, same role IDs) |
| Content filter / RAI policy | **Guardrail** (a named collection of controls) |
| Content Understanding "pro mode" | **Agentic mode** in the 2026-06-01-preview API, the successor rather than a drop-in replacement (exam still says "pro mode") |

---

## Exam facts

| Item | Value |
|---|---|
| Passing score | **700 / 1000** |
| Time | **100 minutes** |
| Typical length | ~40-60 questions, case studies possible, interactive components possible |
| Prerequisites | None formally; audience is a Python developer familiar with Azure |
| Languages | English first; localised versions lag ~8 weeks |
| Renewal | Free online assessment annually |
| Microsoft Learn during exam | **Available**, split screen, timer keeps running, browsing restricted to Learn |
| Case studies | Cannot be revisited once you leave them |

---

## Run the quiz app

**No install, no build step, and no account needed.** Questions, styling and scoring all live inside one self-contained file. Every feature works offline; signing in is optional and only exists for cross-device sync.

1. Open the `site` folder (run `node engine/build-quiz.mjs --exam ai103` first if `site/quiz.html` is missing).
2. Double-click **`quiz.html`** — or right-click it, choose *Open with*, and pick a browser.
3. Pick a destination at the top: **Progress**, **Practice**, **Exam**, **Case study**, **Drill**, **Cheat sheet**, or **Study**. Keys `1`–`9` select an option (not on rows questions), `Enter` submits and advances, `F` flags the current exam question, `G` marks a Practice or Drill answer as a guess before you submit it, `Escape` closes dialogs, and `?` (or the footer link) lists every key in one place. `Ctrl+K` (`Cmd+K` on Mac, or the footer **Jump to…** link) opens a **Jump to** box: type part of a screen or chapter name and press `Enter` for the first match (arrow keys move through the list), or type two or more letters and choose **Practise questions matching …** to start a fresh Practice set on those words. Typing `star`, `mist` or `trouble` also offers **Practise starred questions**, **Practise mistakes** and **Practise trouble spots**, each a fresh set with only that filter on. It stays out of the way while another dialog is open. In **Study**, `[` and `]` step to the previous and next chapter, and `/` on the chapter list jumps to the search box. **Theme** and **Text size** follow your device until you choose otherwise. Printing the current screen gives a clean light-background copy with source URLs.

Answers to the question bank are saved in this browser's local storage — never sent anywhere — so **Drill** knows what you got wrong. Four separate keys are used: `ai103.progress.v1` (answers, notes, recall card history and your newest 20 exam attempts, plus your exam date, lab checklist and chapters read), `ai103.exam.v1` (a live exam snapshot), and `ai103.prefs.v1` (theme and text size), and `ai103.sync.v1` (the remembered sync code or signed-in account). Only progress is exported, imported or uploaded; exam snapshots and preferences never leave the device. Clearing site data or switching machines loses progress; use **Export progress** / **Import** on Progress or Drill to carry it across — **Merge import** combines a file with what this browser already has instead of replacing it (totals are summed, scheduling follows the most recently answered record). Two tabs stay in step: a save in one refreshes the others (if both write at the same moment, the later write wins). Without a sync code or account the page's only network requests are to its own origin: the page itself and, on a secure origin such as the deployed site, `sw.js`; with either it also talks to its own Worker's `/api`.

| Destination | What it does |
|---|---|
| **Progress** | bank mastery (the weighted share of solid questions), the latest closed-book mock score, questions seen, due count, domain bars, weakest skills, **Trouble spots** (questions missed at least twice and not yet made solid, with a one-click practice set), **Review forecast** (questions and recall cards falling due on each of the next seven days and later, overdue counted as today, plus how many tracked questions sit in each Leitner box and how many are unseen; hidden until something is tracked), **Blueprint coverage** (skills never tried, per-domain coverage, and a 20-question gap set that the recommended next step uses until every question is seen), **Your notes** (the 10 most recent notes, a practice set from all of them, and **Export notes (.md)**), **Skills you keep missing** across finished exams, local backup controls, and reading preferences. Set your **exam date** and **Today's plan** gives a fixed daily target of new questions and recall cards so everything is seen by day −7, then shows that day's row of the final-week plan in `12-exam-day.md`, naming your weakest domains, their pages and their labs on the days that ask for them. Every page name in the plan, and in the labs note, opens that chapter in Study. **Reading** counts the chapters you have ticked read in Study and opens the next one: the unread chapter of your weakest domain (lowest share of solid questions; ties go in domain order, so a fresh start opens `02`), then the remaining chapters in pack order. It never changes readiness or the recommended next step. **Readiness trend** (under Domain readiness) plots weighted readiness at your last answer of each day over the last 30 days, with the first-to-latest change in words; it needs answers on two different days and is a study indicator, like readiness itself. It is stored per day (newest 400 days) in your progress, so it exports and syncs; a merge import keeps the larger value for a day both sides recorded. **Ready to book?** (under Domain readiness) is a five-line checklist: three full closed-book exams finished, the last three each at the pass mark plus 10 points, every domain at the pass mark in the latest one, 80% of the bank seen, and no sure-and-wrong questions left. Open-book and weak-spot papers are left out, and it is a checklist, not a predicted score. **Study streak** (side column) counts consecutive days with at least one question, case-study answer or recall card answered, keeps your best run, and draws the last 12 weeks as a calendar; today may still be empty without breaking the streak, and a merge import keeps the larger count for a day both sides recorded. The panel also shows this week's answers (Monday to today) beside last week's. The log is a per-day answer count (newest 400 days) inside your progress, so it exports, imports and syncs with it. The same panel has a **Daily goal** (answers a day: none, 10, 20, 30, 50 or 100): it shows today's count against the goal with a bar and a tick once met. The goal is a number inside your progress (so it exports and syncs, and Merge import takes the incoming one) and does not change what counts as a streak day. **Starred questions**: after you submit an answer in Practice or Drill, **Star for later** marks the question; the **Starred (N)** chip in the Practice filters builds a set from them, and **Export starred (.md)** (Progress, More data options) writes them out like the mistakes export. Case-study questions can be starred too. Stars are a per-question flag inside your progress (so they export and sync, a merge import keeps the stars from both sides, and Reset clears them). **Hands-on labs** is a checklist of the 12 labs in `11-labs.md` with each one's exam link and the date you did it |
| **Home → Cloud sync** | optional cross-device progress in **Cloudflare D1**. The easy way is an account: sign in with a username and password, and every device that signs in shares one cloud copy (the account takes its own 16-character code internally, so it reuses the same conflict, backup and upload rules). Signing in on a device that already holds different progress never replaces either side silently: you choose **Keep this device** or **Pull & replace**. An account's cloud copy is never expired. Without an account you can still create an 80-bit sync code, upload this device, then enter the same code on another device and **Pull & replace** to adopt the cloud copy; the code is a bearer secret, so anyone who has it can read or replace that progress, and one untouched for 90 days may be deleted. While signed in or while a code is set, local saves upload automatically 1.5 seconds later using compare-and-swap; if another device wrote first, the upload stops with a conflict and asks you to pull instead of overwriting. **Cloud backups** keeps the last 10 versions each upload replaces, with **Restore** and **Delete** actions per version in the panel. Exam snapshots and preferences are never uploaded |
| **Practice** | instant feedback, explanation and Microsoft source after each answer, plus a one-line reason under every wrong option (`node engine/audit.mjs` shows coverage); filter by domain, skill, free-text search (question, id, skill, note, or code), only the questions whose latest answer was wrong (**My mistakes**), only those whose latest answer was wrong and not marked **I'm guessing** in Practice or Drill (**Sure & wrong**, the confident misses), only those you got right by marking **I'm guessing** (**My guesses**), only questions missed at least twice and not yet solid (**Trouble spots**), only the 15 **Code reading** questions, or only the 60 **Build list & rows** questions in the exam's ordering and per-row formats. **Quick 10** turns the current filters into a capped ten-question scored set. A plain all-domain set is weighted to the exam domain percentages (a 20-question set draws about 6 plan / 7 genai / 3 vision / 2 text / 2 info); a domain or skill filter draws evenly from that filter. The bank carries extra information-extraction items on purpose, so the weighted set, not the raw bank percentage, is the practice mix to compare with the paper. **Pace (90 s)** shows a timer on each question, warns once at 90 seconds, and lists the slow ones in the summary. Filters and position survive a mode switch |
| **Exam** | 51 bank questions drawn at the real domain weights (14 / 17 / 7 / 7 / 6), then one five-question case study whose section locks once entered (its answers become individual review items, so a miss can enter Drill or a practice set), an absolute 100-minute countdown, and a score plus per-domain breakdown at the end. A live **Pace** badge says whether your answer rate is ahead of or behind the 107-second-per-question budget, with seconds left per unanswered question. Results add **Skills behind the misses**, the weakest eight skills with a link to practise each one, and **Flagged for review**, the questions you flagged and still answered correctly, with **Practise flagged**, and a collapsed **Answered correctly** list of every other right answer with its explanation, so a lucky hit can be checked too. The **First-try score** counts only the questions you had never answered before the paper; trust it more than the full score, because memory cannot help there (fewer than 10 such questions is too few to judge by). It also appears under **Past attempts**; attempts from before this feature do not have it. **Start weak-spot exam** keeps the size, clock and domain weights but fills each domain with the questions you have not answered yet, then those you last missed, then your lowest Leitner boxes (ties are random); its attempt is badged *Weak-spot paper* and the change-since-last comparison uses only papers of the same kind. Exam home also links the free official [Practice Assessment](https://aka.ms/AI103-PA) and [exam sandbox](https://aka.ms/examdemo). The **Open book** toggle (on Exam home and the results page, for this session only) starts the next paper open-book, as the real exam allows: each question gets a **Search Microsoft Learn** box that opens a Learn search for the words you type, never the question's own source page. Time away from the exam window is counted per question, and the clock keeps running. Its answers reach practice progress only when the paper finishes, and any question you searched or left for 10 seconds or more counts as a guess. Results add a **Lookups** panel with your searches, time away, and which lookups changed an answer (wrong → right, right → wrong, and so on). Open-book attempts are badged *Open book*, compared only with other open-book papers, and kept out of Best, Latest, the trend and the weak-spot advice. The snapshot is saved on every answer, flag, and jump, so closing the app and reopening resumes the same paper — or, if the deadline passed, finalises it and reports “time expired while you were away”. Abandoning is explicit. The last question leads to the question map, with your unanswered and flagged counts and **Finish exam**. The results screen shows the change since your previous attempt, overall and per domain. **Past attempts** on Exam and Progress keeps each finished paper's per-domain scores, with **Practise n missed** on each row, and from the second attempt a small score trend against the 70% pass line (the scores are also in the row text, so the chart is only a summary) |
| **Case study** | eight scenarios (support agent, field operations, retail, field-manual search, video generation, insurance claims, airline contact centre, and creative agency) with numbered requirements and five linked questions, scored together, with your best score kept per case. One of them also closes every timed exam as a locked section: once you enter it you cannot return to the bank questions, and its five answers update the same case record. Partial picks survive case and mode switches |
| **Drill** | only questions you have already answered (including a case-study item from a timed paper) and are due today, scheduled 1 / 3 / 7 / 21 days after each correct answer, except that a correct answer marked **I'm guessing** comes back the next day and leaves solid; a miss comes back once more before the set ends. An active drill shows **Resume drill (n left)** and a separate **End drill**. The home screen also ranks your eight weakest skills, starts practice on any of them, and shows the next due date. When you set an exam date, a review that would land on or after it moves into the last 10 days before the exam |
| **Study → Fix the code** | the 20 code questions where one line is wrong or missing: pick the change that makes the code work. The same set is a chip in Practice |
| **Recall cards → Listen** | reads the cards of the chosen section aloud with a five-second pause before each answer; pause, skip or stop at any time. It uses the voice of the browser, saves nothing and grades nothing |
| **Drill → Recall cards** | one row of the decision tables at a time, or a community claim from `10-source-conflicts.md` (**Source traps**: say what the audit rules, right or wrong), with no options to recognise the answer from. `Space` or `Enter` reveals, then key `1` = Missed it and `2` = Got it. Up to 20 cards a set, due ones first, on the same 1 / 3 / 7 / 21-day schedule. Filter by section. Cards do not count toward exam readiness |
| **Study** | the twelve chapters (`01`–`12`) rendered inside the app and available offline, with a **Mark as read** tick per chapter that syncs with the rest of your progress (it never changes readiness). The deployed site serves only `site/`, so this is how the chapters reach it. The chapter list shows a rough reading time for each chapter (word count at 200 words a minute, code and tables included) and **Reading** on Progress totals the minutes left. Chapters `02`–`07` also show how many of their questions are solid (Leitner box 2 or higher, the same measure as readiness), so the list shows where to reread. Each chapter opens with a collapsible **On this page** outline of its sections, and **Search the chapters** matches the text of every section, prose and code included, and a result opens its chapter at that heading (the cheat sheet searches only the decision tables). Chapters are rendered at build time by `engine/markdown.mjs`. Every explanation in Practice, Drill and exam review ends with a **Study:** link to the chapter for its domain (agent, memory, tool and orchestration questions go to `04-agents.md`); case-study questions carry no domain and have no link. Chapters `02`–`07` end with **Practise up to 20 questions from this chapter**, a random Practice set drawn from the questions that chapter's links point to (`03` and `04` split the Generative AI and agents domain) |
| **Cheat sheet** | every decision-table row, the naming table, and the source traps on one searchable page, grouped by section. Filter by section or search the front and back text; **Clear** resets both. Print it for a paper copy. This is the passive reference beside the active recall cards. **Export … (.csv for Anki)** writes the rows the filters show as an Anki text-import file (Front, Back, Tags = section name; `**` and backticks are dropped, and the file starts with Anki's `#separator`/`#tags column` header lines) |

**Question formats.** Most questions are single choice or select-all. The real exam also asks you to put steps in order and to decide row by row, so the bank has two more formats, which Practice, Drill and Exam all support. **Ordering** ("build list"): click the items first step first, click a picked item again to remove it, and keys `1`-`9` click items too. The answer is right only if the whole sequence is right, and after submitting every item shows the step it belongs at. **Rows** (hot area, Yes/No series, complete-the-code): one choice in every row, chosen by mouse or Tab; choosing again in a row replaces that row's pick, and number keys are not used. Both formats need every item or row answered before **Submit answer** is enabled, and an unfinished one in an exam counts as wrong and as unanswered in the question map and the pace badge. They are not used in case studies. In `q-*.json` an ordering question lists its options in the correct order (the build shuffles them) and a rows question gives `rows: [{label, options, answer, fixed?}]` (the build flattens it; `fixed` keeps a Yes/No row in order).

On a wrong answer, Practice, Drill, exam review and case-study feedback show a **Copy re-learn prompt** button. It copies a prompt containing your answer, the correct answer with full text, the explanation and the Microsoft source; paste it into any AI agent for a plain-English explanation, an everyday comparison and a worked scenario. The prompt spells out the main ASD-STE100 Simplified Technical English rules (short sentences, active voice, common words, each technical term explained once), so any AI answers in simple English while exam terms stay exact. An AI follows these rules closely but its answer is not certified STE. The study-coach prompt below carries the same rules.

**In plain English.** After you submit, each question also shows a short reason in everyday words, under the full explanation. The notes are in `plain.json`; they simplify, so the explanation and its source stay the authority.

**Final mock.** On Exam home, **Set aside my final mock** holds back 51 questions you have never answered (at the real domain weights) and one case study you have not opened. They do not appear in Practice, Drill, Study, search, Case studies or other exam papers, so the score is not helped by memory. **Start final mock** is closed book and can be used once: starting it uses it up, even if you abandon it. **Put the questions back** releases them unused. If a topic has too few new questions, the paper is filled with the ones you answered longest ago and the panel says how many. The set is saved in your progress, so it syncs; reload the app on every device before you set it aside, because an older version of the page drops it.

**A new question after a miss.** When you miss a question in Practice or Drill, the next one is a different question on the same topic, marked *same topic as …*. It is the closest question by shared rare words, source page and skill, so it tests the same topic but not always the exact same rule. If nothing is close enough, none is added. A missed follow-up does not bring another one. A set can therefore be longer than the size you chose.

**Plain-English words.** After you answer (never before, and never during an exam), **Words in this question** lists the technical terms in it; choose one to read a short meaning. Study has the full list, and its search finds the words too. The words are in `glossary.json`.

**Why did you miss it?** After a wrong answer (Practice, Drill, and the review lists) choose one reason: *Didn't know it*, *Misread the question*, *Mixed up two services* or *Guessed*. The reason goes into the re-learn and study-coach prompts, and **Why you miss questions** on Progress groups your open misses by reason with a fix and a practice set for each. A reason belongs to the latest miss, so it clears when you answer the question again. The standalone Case study page does not offer it, because that page keeps no per-question record.

**Options move on a repeat.** The first time you see a question its options are in bank order. Each later time they are shuffled, so you cannot answer by remembering a letter. Rows questions keep their order. Saved answers are stored by option, not by letter, so old progress is unaffected, and an exam you reload keeps its order. Letters in the app, prompts and exports follow the order on screen, so they can differ from `question-bank.md`.

**Copy study-coach prompt** (Progress, side column) copies a plain-text snapshot for pasting into an AI chat: exam date and days left, weighted readiness, per-domain solid share, your recent full-exam scores (open-book papers left out), weakest skills, trouble spots, confident misses and guesses, streak, chapters read and labs done, then a request for the week's priorities and a day-by-day plan. It is built from numbers already on Progress and nothing is sent from the app.

**Export mistakes (.md)** on Progress or Drill writes a printable Markdown notebook of every question whose *latest* answer was wrong — stem, options, your pick, the answer, the explanation, your own note if you wrote one, and the source. **Reset history** in the feedback panel clears one question's attempts, wrongs, box, due date, and last-correct flag, keeps your note, and removes the question from Drill. A record that holds only a note (attempts = 0) is not counted as tracked, due, or correct.

### Diagrams

Chapters and questions can carry a flowchart. Write a ```mermaid fence in a chapter, or a `diagram` string on a question in its `q-*.json`; `node engine/build-quiz.mjs` draws it as inline SVG, so the app stays one offline file and ships no Mermaid library. It is a small subset of Mermaid, on purpose: `flowchart LR` or `flowchart TD`, nodes `A`, `A[box]`, `A(round)`, `A{decision}`, edges `A --> B`, `A -->|label| B`, chained on one line, at most 24 nodes. Every arrow must go to the next step (no loops, no arrows that skip over a step), and edge labels are up to 9 characters. Anything else fails the build, so a typo never ships a wrong picture. Case-study questions do not take a diagram. Each diagram has the same facts as a screen-reader sentence. A question's diagram shows only after you submit your answer (Practice, Drill and the exam review). Chapter 03's RAG pipeline, chapter 02's CI/CD flow, chapter 05's Content Understanding pipeline, chapter 07's agentic retrieval call and question `GEN-10` have one each; draw a diagram only for facts the chapter or the question's source already states.

### Deploy on Cloudflare (free)

The app is a Worker that serves static assets and one small JSON API over **Cloudflare D1**. The free Workers and D1 plans are enough; static asset requests are not billed. `wrangler.json` serves `site/` as assets and binds the `ai103-sync` database as `DB`. `engine/worker.mjs` redirects `/` to `/quiz`, serves `/api/progress`, `/api/progress/history` and the `/api/auth/*` routes, and leaves every other path to the assets layer. The question bank, cards and scoring stay inlined, so studying needs no database.

```powershell
npx wrangler login     # first run only
npx wrangler d1 create ai103-sync
# Put the printed database_id into wrangler.json (binding DB). The repo already
# contains the id for the deployed database.
npx wrangler d1 execute ai103-sync --remote --file=engine/schema.sql
npx wrangler secret put REGISTRATION_SECRET   # the setup secret typed to create an account
npx wrangler deploy
```

Open the URL it prints. Cloudflare Pages works for the static app too, but Pages has no root redirect and no Worker API, so cloud sync needs Workers.

**Offline and install.** On the deployed site `site/sw.js` caches `/quiz` after the first visit (network first, so a new deploy appears on the next online load; `/api/*` is never cached), so the app opens with no connection and can be installed from the browser menu using `manifest.webmanifest` and the PNG icons (192/512, plus maskable variants); `icon.svg` is the scalable favicon and `icon-180.png` the iOS home-screen icon. Opening `quiz.html` as a file does not register the worker.

Progress stays in each browser's local storage unless you sign in on Home or create a **sync code**. Signing in with the same username and password on a phone and a laptop gives both devices one cloud copy; **Pull & replace** adopts the cloud copy on the current device, so pulling twice is idempotent rather than doubling your history. Signing in never replaces either side silently: a device whose local progress differs is offered **Keep this device** or **Pull & replace**. Uploads are compare-and-swap: if another device wrote after your last pull, you get a conflict and must pull before uploading instead of silently overwriting newer progress. Passwords are PBKDF2-SHA256 hashes, sessions are an `HttpOnly` cookie lasting 180 days and refreshed on use, and registration can only create an account with the worker's `REGISTRATION_SECRET`. Without a password reset a forgotten password costs the cloud copy, so keep a device signed in or export. Without a code or account the page makes no network requests.

The API is deliberately small: `GET /api/progress` returns the stored document and `PUT /api/progress` replaces it; both accept either `Authorization: Bearer AI103-XXXX-XXXX-XXXX-XXXX` or the `ai103_session` cookie from sign-in. Records are capped at 640 KB and the route rejects a malformed code, JSON or payload shape. Every successful replacement archives the prior copy; `GET /api/progress/history` lists the last 10 versions and `GET /api/progress/history/<id>` returns one, scoped to the same identity. `POST /api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/password` and `GET /api/auth/me` manage the cookie; an account's sync code is generated on the server and never sent to the browser. `GET /api/health` reports whether the D1 binding is present.

### Troubleshooting

| Symptom | Fix |
|---|---|
| Double-click opens Notepad or VS Code | Right-click → *Open with* → Chrome / Edge / Firefox, or drag the file into a browser window |
| The copy button opens a "Copy the prompt" dialog | The browser denied clipboard access. The text is already selected — press `Ctrl+C` (or `Cmd+C`), then Done. The clipboard works normally when the page is served over `http://` instead of opened from disk |
| Nothing responds to clicks | JavaScript is disabled; enable it for local files |
| Layout looks broken | Browsers older than ~2022 are unsupported; use a current Chrome, Edge, Firefox or Safari |

To rebuild after editing the question data (Node 18+):

Run these from the repository root. `--exam ai103` is the default and can be left off.

```powershell
node engine/build-quiz.mjs --exam ai103  # validates + builds site/quiz.html, sw.js, manifest and exams/ai103/generated/ (questions.json and the two .md banks)
node engine/audit.mjs          # answer-key consistency check
node engine/coverage.mjs       # topic coverage table
node engine/verify-sources.mjs # needs internet: each question's quote is still on its cited page
node engine/page-dates.mjs     # needs internet: cited Learn pages whose 'Last updated' date moved since page-dates.json; writes page-changes.json, and the next build shows 'Source changed — re-check' beside those questions' source link (--save re-baselines after you recheck them and clears the list)
node engine/bullet-coverage.mjs # official skill bullets with the fewest questions touching them (a heuristic prompt, not proof of a gap)
node engine/ste100-lint.mjs # advisory STE100-style clarity review (long sentences, unclear pronouns, passive stems)
node engine/length-bias.mjs    # the right option must not be the longest far more often than chance (--list names the offenders)
node --test engine/app.test.mjs engine/page-dates.test.mjs engine/engine.test.mjs engine/parity.test.mjs engine/ste100.test.mjs # app logic (run against the built site/quiz.html) and the engine
```

Editing a row in `08-decision-tables.md` or the naming table updates its recall card on the next build. Changing a card's prompt resets that card's schedule.

---

## How this pack was validated

- Every Microsoft Learn URL cited by a question was fetched — **111/111 resolve, and every evidence quote is still on its page (2026-12-16)**.
- **Per-question source check:** the 159 items before the code-reading round were read against the text of their cited page. No answer key was wrong; 14 items had unsupported text and 14 cited a page that did not establish the answer, all corrected. `engine/verify-sources.mjs` confirms each item's quote from `source-evidence.json` is still on its page. Corrections, limits and the evidence table are in `13-question-audit.md` §10.
- **Independent audit:** the original 148 items were scored 1–10 by fresh-context sub-agents that did not write them, in four rounds, until **148/148 reached 10/10**. The rounds and the errors they caught are recorded in `13-question-audit.md` §7.
- **Fresh independent audit of the 488 items that existed on 2026-12-16:** six fresh-context sub-agents audited every item in the five domains plus all 25 case items against today's live Microsoft Learn pages; fixes were applied and re-audited in fresh rounds until **488/488 passed with 0 fail, 0 warn, 0 duplicate items**. See `13-question-audit.md` §46.
- **The 11 video-derived additions** were validated differently: each answer was checked against the exact Microsoft Learn page it cites, and each was rejected, merged or added on that evidence (`exams/ai103/video-ai103-50-extract.md`). They have not been through the 1–10 sub-agent rounds.
- `engine/build-quiz.mjs` refuses to build on a duplicate id, an out-of-range answer index, a mismatched domain, a missing source link, or a malformed case study.
- **The 20 newer Python questions (CODE-17 to CODE-36, 2026-12-21)** and the 75 questions added the same day (CODE-37 to CODE-56, 40 in the other formats, and three case studies) were each answered blind by an independent reviewer against the cited page. No sample was run against a live Azure service. See `13-question-audit.md` §48 and §49.
- **The first 15 code-reading questions** (`exams/ai103/q-code.json`) were read against their cited pages by an independent reviewer that did not write them. All 15 keys are directly supported; two wording fixes were made. They have not been through the 1–10 rounds either. Details in `13-question-audit.md` §11.
- Options are deterministically shuffled and the correct-answer letter is balanced (105/105/106/107 across the 423 single-answer questions) so that guessing one letter cannot beat chance. Adding a code-reading question, or a question marked `"late": true` in its `q-*.json` file, never moves an existing question's options, because both are balanced on their own sequences (late questions in the order they were added, so put new ones in a new `q-*.json` file with a higher number); adding any other question can reorder the options of the questions after it in domain order, so do that between study cycles, not mid-exam.
- `engine/audit.mjs` cross-checks every marked answer against its explanation; the 68 lexical-overlap flags it raises today were reviewed individually and none is a wrong key.
- `engine/similarity.mjs <stems.txt>` compares the bank with a community-stem export. The original run found **0 of 148 original items** sharing an eight-word run with any of the 226 source stems, and the late additions share no run with another item in the bank. The 226-stem file is not redistributed; export it to a text file with an `== stems ==` heading before rerunning.
- The quiz was exercised in a browser: practice feedback, multi-select scoring, the 56-item exam draw (51 bank questions plus a case study) at the real domain weights, countdown, per-domain results, and case-study scoring.
- `13-question-audit.md` records the full audit, the five corrections it produced, and the coverage matrix against all 226 stems scraped from the community practice exam.

---

## Honest limits of this pack

- Model names and preview/GA status change monthly. Where a specific model is named, the exam is testing the **class**, not the SKU. Learn the decision rule, not the version number.
- The question bank is original and blueprint-aligned, not leaked exam content. Use it to find gaps, not to memorise answers.
- Three community claims are demonstrably outdated (see `10-source-conflicts.md`). Anything that contradicts Microsoft Learn should be treated as suspect, including this pack — every factual page links its Microsoft source.
