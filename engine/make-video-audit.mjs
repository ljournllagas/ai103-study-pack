import fs from "node:fs";
import path from "node:path";
import { runScript } from "./exam.mjs";

await runScript(async exam => {
const rows = [
  [1, 151, "Real-time transcription for live call monitoring", "D", "added", "TXT-20"],
  [2, 275, "prebuilt-layout for layout plus QR codes without an LLM", "D", "rejected", "barcode detection is documented for prebuilt-read; prebuilt-layout does not list it"],
  [3, 425, "Prompt shields block plus spotlighting for document attacks", "block + spotlighting", "duplicate", "PLAN-18, PLAN-16"],
  [4, 583, "One shared Azure AI Search connection for several apps", "B", "duplicate", "PLAN-35"],
  [5, 725, "Tracing to inspect per-run LLM and tool sequence", "D", "duplicate", "PLAN-20"],
  [6, 858, "Bing grounding, Code Interpreter, File search matched to needs", "Bing / Code / File", "duplicate", "GEN-17, GEN-19"],
  [7, 1027, "API key security scheme so the connection supplies the header", "C", "added", "GEN-44"],
  [8, 1157, "Workflow for deterministic branching with shared state", "A", "duplicate", "GEN-41"],
  [9, 1294, "CI gate comparing against the latest approved baseline", "latest baseline + fail", "duplicate", "PLAN-22"],
  [10, 1471, "Yes/no set on OpenTelemetry service naming and content recording", "no / yes / no", "rejected", "the tracer and recording switches are not documented on the current tracing pages"],
  [11, 1612, "input_fidelity high to keep product identity", "A", "duplicate", "VIS-02"],
  [12, 1731, "Persistent memory vs session context for payment data", "B", "duplicate", "GEN-34, GEN-35"],
  [13, 1861, "tool_choice required plus an isolated agent identity", "required + distinct identity", "merged", "GEN-45 (tool choice); identity wording not supported"],
  [14, 2032, "Agentic RAG for multi-chunk, multi-turn, parallel retrieval", "B", "duplicate", "INFO-10"],
  [15, 2164, "prebuilt-documentFieldSchema to return structured fields", "C", "rejected", "documentFieldSchema only proposes a schema; it does not extract field values"],
  [16, 2286, "tool_choice required in the run payload", "tool_choice + required", "merged", "GEN-45"],
  [17, 2405, "Exponential backoff with jitter for HTTP 429", "C", "duplicate", "PLAN-05"],
  [18, 2535, "Project connection for a shared model deployment", "A", "duplicate", "PLAN-35"],
  [19, 2653, "Groundedness evaluation as a pull-request gate", "groundedness + require success", "duplicate", "PLAN-22, GEN-30"],
  [20, 2838, "image_variation mode to derive stylistic alternatives", "A", "rejected", "no image_variation mode exists in the current image API; edits use an input image plus input_fidelity"],
  [21, 2975, "Advanced data parsing for OCR plus structure-aware chunks", "A", "rejected", "advanced data parsing is documented for Foundry Local on Azure Arc, not the Foundry knowledge path"],
  [22, 3117, "Computer use plus Code Interpreter for UI download then analysis", "A", "added", "GEN-47"],
  [23, 3244, "AllMetrics plus RequestResponse diagnostics for 429 and empty answers", "AllMetrics + RequestResponse", "rejected", "the RequestResponse category could not be confirmed on the Foundry observability page"],
  [24, 3421, "OpenTelemetry plus Application Insights for an external service", "B and C", "duplicate", "GEN-43, PLAN-20"],
  [25, 3540, "Run independent tool calls in parallel in application code", "A", "rejected", "generic application concurrency; no Foundry control to verify"],
  [26, 3832, "Groundedness metrics vs risk and safety metrics", "groundedness / risk", "duplicate", "GEN-43"],
  [27, 3970, "Mask inpainting to restrict edits to a masked region", "D", "duplicate", "VIS-01"],
  [28, 4099, "Index property set to the search index name", "C", "rejected", "property-name lookup with no decision rule"],
  [29, 4205, "Persistent memory plus File search for uploaded grounding", "persistent memory + file search", "duplicate", "GEN-22, GEN-34"],
  [30, 4345, "Mask inpainting to replace only the sky", "B", "duplicate", "VIS-01"],
  [31, 4460, "Connection to centrally manage Azure AI Search credentials", "C", "duplicate", "PLAN-35"],
  [32, 4568, "Image moderation with severity-based blocking", "D", "duplicate", "VIS-11"],
  [33, 4665, "Ask-question step plus approval condition in a workflow", "ask question + approval equals approved", "duplicate", "GEN-25"],
  [34, 4819, "Groundedness metrics after a content update", "D", "duplicate", "GEN-09, PLAN-21"],
  [35, 4928, "Retrieve more chunks to improve answer completeness", "A", "added", "INFO-23"],
  [36, 5133, "Single-file standard vs multi-file pro Content Understanding pipelines", "single standard / multi pro", "rejected", "multi-file pro mode belongs to the retired 2025-05-01-preview API; agentic mode takes one input file"],
  [37, 5276, "Yes/no: prompt shield for user prompts prevents image-borne injection", "No", "duplicate", "PLAN-18"],
  [38, 5380, "Yes/no: image moderation prevents hidden instructions", "No", "duplicate", "PLAN-18"],
  [39, 5420, "Yes/no: prompt shield for documents prevents image-borne injection", "Yes", "duplicate", "PLAN-18"],
  [40, 5460, "Yes/no: protected material detection prevents injection", "No", "duplicate", "PLAN-18"],
  [41, 5541, "Custom analyzer with declared fields and confidence scores", "B", "added", "VIS-19"],
  [42, 5637, "Annotate plus spotlighting for review-before-block", "C", "added", "PLAN-38"],
  [43, 5750, "Power Fx IsBlank and Upper expressions in a workflow", "Not(IsBlank(...)) + Upper(...)", "rejected", "Power Fx Ask-a-question nodes match Copilot Studio, not Foundry Agent Service"],
  [44, 5889, "Reuse the conversation ID so history reloads", "A", "added", "GEN-46"],
  [45, 6016, "Persist the thread ID to resume a conversation", "B", "duplicate", "GEN-46"],
  [46, 6139, "Single-file standard vs multi-file pro pipelines, second scenario", "single standard / multi pro", "duplicate", "Q36 disposition applies"],
  [47, 6282, "Token usage to explain a cost increase at flat traffic", "D", "duplicate", "GEN-32"],
  [48, 6401, "Storage Blob Data Reader for read-only blob access", "C", "added", "PLAN-36"],
  [49, 6504, "Azure Login with OIDC plus a failing evaluation gate", "OIDC + fail", "added", "PLAN-37"],
  [50, 6630, "Custom speech project ID in the speech-to-text request", "B", "added", "TXT-21"],
];

const fmt = t => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
const payload = rows.map(([q, t, topic, answer, disposition, target]) => ({
  videoQuestion: q,
  timestamp: fmt(t),
  topic,
  videoAnswer: answer,
  disposition,
  target,
}));

fs.writeFileSync(path.join(exam.dir, "video-ai103-50-extract.json"), JSON.stringify(payload, null, 2) + "\n");

const count = d => payload.filter(r => r.disposition === d).length;
const targets = new Set(payload.filter(r => r.disposition === "added" || r.disposition === "merged").map(r => r.target.split(" ")[0]));

const lines = [
  "# Video extraction audit - AI-103 practice exam video (50 questions)",
  "",
  "Source: https://www.youtube.com/watch?v=zMv_tGQ_D40 - *AI-103 - Exam Prep - Practice 50 Questions (Out of 203)* (Cloud & AI Hub, 2026-07-05, 1 h 52 min).",
  "",
  "## How the video was read",
  "",
  "1. **Narration** - the English auto-generated caption track was fetched in full (1,599 segments, 0:00-1:52:12) and used for the stated answer and the reasoning.",
  "2. **Question screens** - the video is a slide deck, so every slide was recovered from the video stream itself: one frame per stable state (116 frames), OCR'd with the Windows text-recognition engine. The screens supply the option text that the narration never reads out.",
  "3. **Alignment** - slide timestamps and caption timestamps agree (Q1 at 2:31, Q50 at 1:50:30), so each screen was paired with the narration that follows it.",
  "",
  "Answers below are what the video says. The disposition says what this pack did with the item.",
  "",
  "| # | Time | Topic | Video answer | Disposition | Where / why |",
  "|---:|---|---|---|---|---|",
  ...payload.map(r => `| ${r.videoQuestion} | ${r.timestamp} | ${r.topic} | ${r.videoAnswer} | ${r.disposition} | ${r.target} |`),
  "",
  "## Result",
  "",
  `- **${count("added")} added** as new questions, and **${count("merged")} merged** into an existing one: ${[...targets].sort().join(", ")}.`,
  `- **${count("duplicate")} were already answered** by a question in the bank, so adding them again would have made the exam draw weaker, not stronger.`,
  `- **${count("rejected")} were rejected** because the stated answer contradicts current Microsoft documentation, or because the product feature could not be verified. Each reason is in the table.`,
  "",
  "The eleven added questions are written fresh rather than copied: the video's wording is close to a public exam dump, and this bank stays original (see `13-question-audit.md`). Each one cites the Microsoft Learn page that decides it.",
  "",
];

fs.writeFileSync(path.join(exam.dir, "video-ai103-50-extract.md"), lines.join("\n"));

console.log("added", count("added"), "merged", count("merged"), "duplicate", count("duplicate"), "rejected", count("rejected"), "total", payload.length);
console.log("targets", [...targets].sort().join(", "));
});
