# Video extraction audit - AI-103 practice exam video (50 questions)

Source: https://www.youtube.com/watch?v=zMv_tGQ_D40 - *AI-103 - Exam Prep - Practice 50 Questions (Out of 203)* (Cloud & AI Hub, 2026-07-05, 1 h 52 min).

## How the video was read

1. **Narration** - the English auto-generated caption track was fetched in full (1,599 segments, 0:00-1:52:12) and used for the stated answer and the reasoning.
2. **Question screens** - the video is a slide deck, so every slide was recovered from the video stream itself: one frame per stable state (116 frames), OCR'd with the Windows text-recognition engine. The screens supply the option text that the narration never reads out.
3. **Alignment** - slide timestamps and caption timestamps agree (Q1 at 2:31, Q50 at 1:50:30), so each screen was paired with the narration that follows it.

Answers below are what the video says. The disposition says what this pack did with the item.

| # | Time | Topic | Video answer | Disposition | Where / why |
|---:|---|---|---|---|---|
| 1 | 02:31 | Real-time transcription for live call monitoring | D | added | TXT-20 |
| 2 | 04:35 | prebuilt-layout for layout plus QR codes without an LLM | D | rejected | barcode detection is documented for prebuilt-read; prebuilt-layout does not list it |
| 3 | 07:05 | Prompt shields block plus spotlighting for document attacks | block + spotlighting | duplicate | PLAN-18, PLAN-16 |
| 4 | 09:43 | One shared Azure AI Search connection for several apps | B | duplicate | PLAN-35 |
| 5 | 12:05 | Tracing to inspect per-run LLM and tool sequence | D | duplicate | PLAN-20 |
| 6 | 14:18 | Bing grounding, Code Interpreter, File search matched to needs | Bing / Code / File | duplicate | GEN-17, GEN-19 |
| 7 | 17:07 | API key security scheme so the connection supplies the header | C | added | GEN-44 |
| 8 | 19:17 | Workflow for deterministic branching with shared state | A | duplicate | GEN-41 |
| 9 | 21:34 | CI gate comparing against the latest approved baseline | latest baseline + fail | duplicate | PLAN-22 |
| 10 | 24:31 | Yes/no set on OpenTelemetry service naming and content recording | no / yes / no | rejected | the tracer and recording switches are not documented on the current tracing pages |
| 11 | 26:52 | input_fidelity high to keep product identity | A | duplicate | VIS-02 |
| 12 | 28:51 | Persistent memory vs session context for payment data | B | duplicate | GEN-34, GEN-35 |
| 13 | 31:01 | tool_choice required plus an isolated agent identity | required + distinct identity | merged | GEN-45 (tool choice); identity wording not supported |
| 14 | 33:52 | Agentic RAG for multi-chunk, multi-turn, parallel retrieval | B | duplicate | INFO-10 |
| 15 | 36:04 | prebuilt-documentFieldSchema to return structured fields | C | rejected | documentFieldSchema only proposes a schema; it does not extract field values |
| 16 | 38:06 | tool_choice required in the run payload | tool_choice + required | merged | GEN-45 |
| 17 | 40:05 | Exponential backoff with jitter for HTTP 429 | C | duplicate | PLAN-05 |
| 18 | 42:15 | Project connection for a shared model deployment | A | duplicate | PLAN-35 |
| 19 | 44:13 | Groundedness evaluation as a pull-request gate | groundedness + require success | duplicate | PLAN-22, GEN-30 |
| 20 | 47:18 | image_variation mode to derive stylistic alternatives | A | rejected | no image_variation mode exists in the current image API; edits use an input image plus input_fidelity |
| 21 | 49:35 | Advanced data parsing for OCR plus structure-aware chunks | A | rejected | advanced data parsing is documented for Foundry Local on Azure Arc, not the Foundry knowledge path |
| 22 | 51:57 | Computer use plus Code Interpreter for UI download then analysis | A | added | GEN-47 |
| 23 | 54:04 | AllMetrics plus RequestResponse diagnostics for 429 and empty answers | AllMetrics + RequestResponse | rejected | the RequestResponse category could not be confirmed on the Foundry observability page |
| 24 | 57:01 | OpenTelemetry plus Application Insights for an external service | B and C | duplicate | GEN-43, PLAN-20 |
| 25 | 59:00 | Run independent tool calls in parallel in application code | A | rejected | generic application concurrency; no Foundry control to verify |
| 26 | 63:52 | Groundedness metrics vs risk and safety metrics | groundedness / risk | duplicate | GEN-43 |
| 27 | 66:10 | Mask inpainting to restrict edits to a masked region | D | duplicate | VIS-01 |
| 28 | 68:19 | Index property set to the search index name | C | rejected | property-name lookup with no decision rule |
| 29 | 70:05 | Persistent memory plus File search for uploaded grounding | persistent memory + file search | duplicate | GEN-22, GEN-34 |
| 30 | 72:25 | Mask inpainting to replace only the sky | B | duplicate | VIS-01 |
| 31 | 74:20 | Connection to centrally manage Azure AI Search credentials | C | duplicate | PLAN-35 |
| 32 | 76:08 | Image moderation with severity-based blocking | D | duplicate | VIS-11 |
| 33 | 77:45 | Ask-question step plus approval condition in a workflow | ask question + approval equals approved | duplicate | GEN-25 |
| 34 | 80:19 | Groundedness metrics after a content update | D | duplicate | GEN-09, PLAN-21 |
| 35 | 82:08 | Retrieve more chunks to improve answer completeness | A | added | INFO-23 |
| 36 | 85:33 | Single-file standard vs multi-file pro Content Understanding pipelines | single standard / multi pro | rejected | multi-file pro mode belongs to the retired 2025-05-01-preview API; agentic mode takes one input file |
| 37 | 87:56 | Yes/no: prompt shield for user prompts prevents image-borne injection | No | duplicate | PLAN-18 |
| 38 | 89:40 | Yes/no: image moderation prevents hidden instructions | No | duplicate | PLAN-18 |
| 39 | 90:20 | Yes/no: prompt shield for documents prevents image-borne injection | Yes | duplicate | PLAN-18 |
| 40 | 91:00 | Yes/no: protected material detection prevents injection | No | duplicate | PLAN-18 |
| 41 | 92:21 | Custom analyzer with declared fields and confidence scores | B | added | VIS-19 |
| 42 | 93:57 | Annotate plus spotlighting for review-before-block | C | added | PLAN-38 |
| 43 | 95:50 | Power Fx IsBlank and Upper expressions in a workflow | Not(IsBlank(...)) + Upper(...) | rejected | Power Fx Ask-a-question nodes match Copilot Studio, not Foundry Agent Service |
| 44 | 98:09 | Reuse the conversation ID so history reloads | A | added | GEN-46 |
| 45 | 100:16 | Persist the thread ID to resume a conversation | B | duplicate | GEN-46 |
| 46 | 102:19 | Single-file standard vs multi-file pro pipelines, second scenario | single standard / multi pro | duplicate | Q36 disposition applies |
| 47 | 104:42 | Token usage to explain a cost increase at flat traffic | D | duplicate | GEN-32 |
| 48 | 106:41 | Storage Blob Data Reader for read-only blob access | C | added | PLAN-36 |
| 49 | 108:24 | Azure Login with OIDC plus a failing evaluation gate | OIDC + fail | added | PLAN-37 |
| 50 | 110:30 | Custom speech project ID in the speech-to-text request | B | added | TXT-21 |

## Result

- **10 added** as new questions, and **2 merged** into an existing one: GEN-44, GEN-45, GEN-46, GEN-47, INFO-23, PLAN-36, PLAN-37, PLAN-38, TXT-20, TXT-21, VIS-19.
- **28 were already answered** by a question in the bank, so adding them again would have made the exam draw weaker, not stronger.
- **10 were rejected** because the stated answer contradicts current Microsoft documentation, or because the product feature could not be verified. Each reason is in the table.

The eleven added questions are written fresh rather than copied: the video's wording is close to a public exam dump, and this bank stays original (see `13-question-audit.md`). Each one cites the Microsoft Learn page that decides it.
