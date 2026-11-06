import { readFile } from "node:fs/promises";
import path from "node:path";
import { examDir, generatedDir } from "./exam.mjs";

const dir = examDir("ai103"), gen = generatedDir("ai103");
const data = JSON.parse(await readFile(path.join(gen, "questions.json"), "utf8"));

const all = [
  ...data.questions.map(q => ({ id: q.id, text: q.stem + " " + q.options.join(" ") + " " + q.explanation })),
  ...data.cases.flatMap(c => c.questions.map(q => ({ id: q.id, text: q.stem + " " + q.options.join(" ") + " " + q.explanation }))),
];

// Topic checklist derived from the union of the five sources + the official outline.
const topics = [
  ["Deployment types", /deployment type|global standard|data zone|provisioned|batch deployment|developer tier/i],
  ["Quota / 429", /429|quota|tokens per minute|\bTPM\b|retry-after/i],
  ["RBAC roles", /foundry user|foundry owner|foundry agent consumer|project manager|role assignment|least privilege/i],
  ["Managed identity / keyless", /managed identity|defaultazurecredential|keyless|disable local auth/i],
  ["Private networking / DNS", /private endpoint|private dns|public network access/i],
  ["Guardrail intervention points", /guardrail|intervention point|content filter|blocking level/i],
  ["Prompt Shields / spotlighting", /prompt shields|spotlight|indirect attack|XPIA/i],
  ["Groundedness", /groundedness/i],
  ["Evaluator selection", /evaluator|relevance|fluency|coherence|tool call accuracy|task adherence/i],
  ["Hybrid / semantic search", /hybrid|semantic ranker|\bRRF\b|reciprocal rank fusion/i],
  ["Chunking / integrated vectorization", /chunk|integrated vectorization|text split|embedding skill/i],
  ["Index projections", /index projection|parent manual|child chunk/i],
  ["Agentic retrieval", /agentic retrieval|knowledge base|foundry iq/i],
  ["Vector filters", /pre-filter|prefilter|vector filter|filterable/i],
  ["Search analyzers", /keyword analyzer|standard analyzer|token filter|one token/i],
  ["OCR / enrichment skills", /ocr|normalized image|skillset|custom web api skill/i],
  ["Content Understanding", /content understanding|analyzer|field schema|confidence|grounding/i],
  ["Document Intelligence", /document intelligence|prebuilt invoice|custom neural/i],
  ["Image generation", /image generation|gpt-image|b64|base64|transparent background/i],
  ["Inpainting / mask", /inpaint|mask/i],
  ["Video generation", /video generation|sora|poll/i],
  ["Multimodal input", /multimodal|image input|data url|detail high|detail low/i],
  ["Alt text / accessibility", /alt text|accessib/i],
  ["Image safety", /analyze image|image moderation|unsafe image|content safety/i],
  ["Translator — text", /text translation|translator/i],
  ["Translator — document", /document translation/i],
  ["Mixed-language translation", /mixed-language|language-homogeneous|segment/i],
  ["Speech to text modes", /real-time transcription|fast transcription|batch transcription/i],
  ["Custom speech lifecycle", /custom speech|phrase list|expire/i],
  ["TTS / SSML", /ssml|prosody|neural voice|text to speech/i],
  ["Voice Live / voice agents", /voice live|barge-in|turn detection/i],
  ["PII redaction", /pii|redact|personal data/i],
  ["Memory scope", /memory scope|per-user|conversation state|durable memory/i],
  ["Function calling contract", /function call|function calling|executes/i],
  ["OpenAPI / MCP tools", /openapi|mcp|operationid/i],
  ["Forced tool use", /tool choice|require a tool|must use the agent/i],
  ["Orchestration patterns", /sequential|concurrent|handoff|group chat|magentic/i],
  ["Human approval", /approval|require_approval|human-in-the-loop/i],
  ["Continuous evaluation", /continuous evaluation|sampled production|production interactions/i],
  ["Tracing / observability", /trace|span|application insights|latency breakdown/i],
  ["Fine-tuning methods", /\bSFT\b|\bDPO\b|\bRFT\b|preference fine-tuning|reinforcement fine-tuning|supervised fine-tuning/i],
  ["Structured output", /structured output|json schema|strict/i],
  ["Streaming", /streaming|text delta|incremental/i],
  ["Idempotency", /idempotenc/i],
  ["Cost routing / model choice", /router|route|small model|reasoning model|cheaper|cost/i],
  ["CI/CD quality gate", /ci\/cd|pipeline|gate|promotion|release/i],
  ["Preview governance", /documented as preview|preview[^.]{0,60}(SLA|production)|SLA[^.]{0,40}preview/i],
  ["Responsible AI audit", /provenance|c2pa|watermark|audit/i],
];

let gaps = 0;
const rows = [];
for (const [name, re] of topics) {
  const hits = all.filter(q => re.test(q.text));
  if (!hits.length) gaps++;
  rows.push({ name, count: hits.length, sample: hits.slice(0, 3).map(h => h.id).join(", ") });
}

console.log(`| Topic | Questions | Example ids |`);
console.log(`|---|---:|---|`);
for (const r of rows) console.log(`| ${r.name} | ${r.count} | ${r.sample || "**GAP**"} |`);
console.log(`\nTopics: ${topics.length} · uncovered: ${gaps} · questions: ${data.questions.length} · case questions: ${data.cases.reduce((n, c) => n + c.questions.length, 0)}`);
