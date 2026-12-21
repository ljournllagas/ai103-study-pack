import { readFile, writeFile, readdir, mkdir, copyFile } from "node:fs/promises";
import { ENGINE_ROOT, runScript, publishedExams } from "./exam.mjs";
import { renderSw, renderManifestText } from "./pwa.mjs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { parseCards, parseFinalWeek, parseTraps, parseLabs } from "./cards.mjs";
import { validateCode } from "./validate-code.mjs";
import { validateWhy, whyByText, relayWhy } from "./option-notes.mjs";
import { parseDiagram, renderDiagram } from "./diagram.mjs";
import { renderMarkdown, chapterTitle } from "./markdown.mjs";
import { substitute } from "./substitute.mjs";

await runScript(async exam => {   // body left unindented: some template literals span lines
const { dir, generatedDir: gen, siteDir: site } = exam;
const read = name => readFile(path.join(dir, name), "utf8");

const { domains: DOMAINS, limits, parts, files, source: src, types: TYPES } = exam;   // all per-exam values live in exam.json
const hostPrefix = `https://${src.host}/`;
const DOMAIN_IDS = new Set(DOMAINS.map(d => d.id));

const errors = [];
const ids = new Set();
const lateOrder = new Map();   // id -> [number in the file name, position in the file]: the order late questions were added
let questions = [];

/* A "rows" question (hot area, Yes/No series, complete-the-code) is written as rows of {label, options, answer}.
   It is stored flat: one options list, q.rows = [{label, start, n}], and one answer index per row. */
function flattenRows(q) {
  const bad = [];
  if (!Array.isArray(q.rows) || q.rows.length < 2) return [`${q.id}: rows needs >= 2 rows`];
  const options = [], rows = [], answer = [];
  q.rows.forEach((row, r) => {
    if (typeof row.label !== "string" || !row.label.trim()) bad.push(`${q.id}: row ${r + 1} needs a label`);
    if (!Array.isArray(row.options) || row.options.length < 2 || !row.options.every(o => typeof o === "string" && o.trim()))
      return bad.push(`${q.id}: row ${r + 1} needs >= 2 non-empty options`);
    if (!Number.isInteger(row.answer) || row.answer < 0 || row.answer >= row.options.length)
      return bad.push(`${q.id}: row ${r + 1} answer out of range`);
    let opts = row.options.slice(), want = row.answer;
    if (!row.fixed) {   // fixed rows (Yes/No) keep their order; the others are shuffled so the key is not always first
      const rand = rng(seedFrom(`${q.id}:${r}`));
      const idx = opts.map((_, i) => i);
      for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      opts = idx.map(i => row.options[i]);
      want = idx.indexOf(row.answer);
    }
    rows.push({ label: row.label, start: options.length, n: opts.length });
    answer.push(options.length + want);
    options.push(...opts);
  });
  if (bad.length) return bad;
  Object.assign(q, { options, rows, answer });
  return [];
}

/* Wrong-option notes follow their option text through every shuffle and rotation below; relaid before the write. */
const whyMaps = new Map();
function noteWhy(q) {
  const bad = validateWhy(q);
  errors.push(...bad);
  if (q.why !== undefined && !bad.length) whyMaps.set(q.id, whyByText(q));
}

// Every q-*.json is loaded; a file may contain any mix of domains.
const qFiles = (await readdir(dir)).filter(f => /^q-.*\.json$/.test(f)).sort();

for (const file of qFiles) {
  const raw = await readFile(path.join(dir, file), "utf8");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    errors.push(`${file}: invalid JSON — ${e.message}`);
    continue;
  }
  parsed.forEach((q, i) => lateOrder.set(q.id, [Number((file.match(/\d+/) || [0])[0]), i]));
  for (const q of parsed) {
    if (!q.id || ids.has(q.id)) errors.push(`${file}: missing or duplicate id ${q.id}`);
    else if (!/^[A-Za-z0-9._-]+$/.test(q.id)) errors.push(`${q.id}: id may only use letters, digits, dot, underscore and hyphen`);
    ids.add(q.id);

    if (!DOMAIN_IDS.has(q.domain)) errors.push(`${q.id}: unknown domain "${q.domain}"`);
    if (q.seqDomain !== undefined && !DOMAIN_IDS.has(q.seqDomain)) errors.push(`${q.id}: unknown seqDomain "${q.seqDomain}"`);
    if (typeof q.stem !== "string" || !q.stem.trim()) errors.push(`${q.id}: missing stem`);
    if (typeof q.skill !== "string" || !q.skill.trim()) errors.push(`${q.id}: missing skill`);
    if (!TYPES.includes(q.type)) errors.push(`${q.id}: bad type ${q.type}`);
    if (q.type === "order" && Array.isArray(q.options)) q.answer ??= q.options.map((_, i) => i);   // options are written in the correct order and shuffled below
    if (q.type === "rows") errors.push(...flattenRows(q));
    if (q.late !== undefined && q.late !== true) errors.push(`${q.id}: late, when present, must be true`);
    if (q.diagram !== undefined) { try { parseDiagram(q.diagram); } catch (e) { errors.push(`${q.id}: diagram: ${e.message}`); } }
    if (!Array.isArray(q.options) || q.options.length < 2) errors.push(`${q.id}: needs >= 2 options`);
    else if (!q.options.every(o => typeof o === "string" && o.trim())) errors.push(`${q.id}: every option must be non-empty text`);
    if (!Array.isArray(q.answer) || q.answer.length === 0) errors.push(`${q.id}: missing answer`);
    else if (new Set(q.answer).size !== q.answer.length) errors.push(`${q.id}: duplicate answer index`);
    if (q.type === "single" && q.answer.length !== 1) errors.push(`${q.id}: single answer expected`);
    if (q.type === "multi" && q.answer.length < 2) errors.push(`${q.id}: multi needs >= 2 answers`);
    if (q.type === "order" && (q.options.length < 3 || q.answer.length !== q.options.length)) errors.push(`${q.id}: order needs >= 3 items, all in the answer`);
    for (const a of q.answer ?? []) {
      if (!Number.isInteger(a) || a < 0 || a >= (q.options?.length ?? 0))
        errors.push(`${q.id}: answer index ${a} out of range`);
    }
    if (!q.explanation || q.explanation.length < 40) errors.push(`${q.id}: explanation too short`);
    if (!q.source || !q.source.startsWith(hostPrefix))
      errors.push(`${q.id}: source must be a ${src.host} URL`);
    errors.push(...validateCode(q));
    noteWhy(q);

    questions.push(q);
  }
}

/* The exam draw is fixed per domain; under-filling silently shortens every paper. */
for (const { id, draw: n } of DOMAINS) {
  if (!n) continue;
  const have = questions.filter(q => q.domain === id).length;
  if (have < n) errors.push(`domain ${id}: ${have} questions, exam draws ${n}`);
}
if (questions.length < limits.minQuestions) errors.push(`need at least ${limits.minQuestions} questions, have ${questions.length}`);

if (errors.length) {
  console.error("VALIDATION FAILED\n" + errors.map(e => " - " + e).join("\n"));
  process.exit(1);
}

const order = Object.fromEntries(DOMAINS.map((d, i) => [d.id, i]));
// seqDomain pins a retagged question to the slot it held, so fixing a domain never shifts the answer-balance sequence below.
const slot = q => order[q.seqDomain ?? q.domain];
questions.sort((a, b) => slot(a) - slot(b) || a.id.localeCompare(b.id));

/* Deterministic option shuffle: removes any answer-position bias without making
   rebuilds unstable. Answer indices are remapped with the options. */
function seedFrom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
for (const q of questions) {
  if (q.type === "rows") continue;
  const rand = rng(seedFrom(q.id));
  const idx = q.options.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  // An ordering question must not be shown already in order.
  if (q.type === "order" && idx.every((v, i) => v === i)) idx.push(idx.shift());
  // idx[newPosition] = oldIndex
  q.options = idx.map(i => q.options[i]);
  const oldToNew = new Map(idx.map((oldI, newI) => [oldI, newI]));
  q.answer = q.answer.map(a => oldToNew.get(a));
  if (q.type !== "order") q.answer.sort((x, y) => x - y);   // an order answer is a sequence
}

/* Balance the correct-answer letter across single-answer questions so that
   guessing one letter cannot beat chance. Rotation keeps option wording intact.
   The target sequence is shuffled so the letters do not cycle in question order. */
const targets = (() => {
  const r = rng(seedFrom("answer-balance-v2"));
  const base = [];
  for (let i = 0; i < 40; i++) base.push(i % 4);
  for (let i = base.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  return Array.from({ length: 8 }, () => base).flat();
})();

/* Code questions, and any question marked "late": true, are skipped here and balanced on their own
   sequences below, so adding one never moves anyone's options. A late question may sit in any domain. Adding any other question still shifts the questions
   after it in this sequence, and saved picks and exam snapshots store option indices. */
let n = 0;
for (const q of questions) {
  if (q.type !== "single" || q.code || q.late) continue;
  const size = q.options.length;
  const want = targets[n] % size;
  const have = q.answer[0];
  const shift = ((have - want) % size + size) % size;
  if (shift) {
    q.options = q.options.map((_, j) => q.options[(j + shift) % size]);
  }
  q.answer = [want];
  n++;
}

/* ---------- case studies ---------- */
let cases = [];
if (parts.caseStudies) {
  cases = JSON.parse(await read("case-studies.json"));
  const caseIds = new Set();
  const qIds = new Set(ids);
  for (const c of cases) {
    if (!c.id || caseIds.has(c.id)) errors.push(`case-studies: missing or duplicate case id ${c.id}`);
    else if (!/^[A-Za-z0-9._-]+$/.test(c.id)) errors.push(`${c.id}: id may only use letters, digits, dot, underscore and hyphen`);
    caseIds.add(c.id);
    if (!c.title || !c.background) errors.push(`${c.id}: needs title and background`);
    if (!Array.isArray(c.requirements) || c.requirements.length < 2) errors.push(`${c.id}: needs requirements`);
    if (!Array.isArray(c.questions) || c.questions.length < 4) errors.push(`${c.id}: needs at least 4 questions`);
    for (const q of c.questions ?? []) {
      if (!q.id || qIds.has(q.id)) errors.push(`case-studies: missing or duplicate qid ${q.id}`);
      else if (!/^[A-Za-z0-9._-]+$/.test(q.id)) errors.push(`${q.id}: id may only use letters, digits, dot, underscore and hyphen`);
      qIds.add(q.id);
      if (!["single", "multi"].includes(q.type)) errors.push(`${q.id}: bad type`);
      if (typeof q.stem !== "string" || !q.stem.trim()) errors.push(`${q.id}: missing stem`);
      if (!Array.isArray(q.options) || q.options.length < 2) errors.push(`${q.id}: needs >= 2 options`);
      else if (!q.options.every(o => typeof o === "string" && o.trim())) errors.push(`${q.id}: every option must be non-empty text`);
      if (!Array.isArray(q.answer) || !q.answer.length) errors.push(`${q.id}: missing answer`);
      else if (new Set(q.answer).size !== q.answer.length) errors.push(`${q.id}: duplicate answer index`);
      for (const a of q.answer ?? []) {
        if (!Number.isInteger(a) || a < 0 || a >= (q.options?.length ?? 0)) errors.push(`${q.id}: answer index ${a} out of range`);
      }
      if (!q.explanation || q.explanation.length < 40) errors.push(`${q.id}: explanation too short`);
      if (q.diagram !== undefined) errors.push(`${q.id}: diagram is not supported on case-study questions`);
      if (!q.source?.startsWith(hostPrefix)) errors.push(`${q.id}: bad source`);
      errors.push(...validateCode(q, { caseStudy: true }));
      noteWhy(q);
    }
  }
  if (errors.length) {
    console.error("VALIDATION FAILED\n" + errors.map(e => " - " + e).join("\n"));
    process.exit(1);
  }

  /* Same shuffling and answer balancing as the main bank. */
  for (const c of cases) {
    for (const q of c.questions) {
      const rand = rng(seedFrom(q.id));
      const idx = q.options.map((_, i) => i);
      for (let i = idx.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
      q.options = idx.map(i => q.options[i]);
      const map = new Map(idx.map((oldI, newI) => [oldI, newI]));
      q.answer = q.answer.map(a => map.get(a)).sort((x, y) => x - y);

      if (q.type === "single") {
        const size = q.options.length;
        const want = targets[n] % size;
        const have = q.answer[0];
        const shift = ((have - want) % size + size) % size;
        if (shift) q.options = q.options.map((_, j) => q.options[(j + shift) % size]);
        q.answer = [want];
        n++;
      }
    }
  }
}

/* ---------- recall cards ---------- */
let cards = [], cardSections = [], cardErrors = [];
if (exam.cards.sections.length) {   // no sections: the decision tables and README are not read
  ({ cards, sections: cardSections, errors: cardErrors } = parseCards(await read(files.decisionTables), await read(files.readme), exam));
}
let traps = { cards: [], errors: [] }, labs = [], labErrors = [], finalWeek = [], weekErrors = [];
if (parts.conflicts) {
  traps = parseTraps(await read(files.conflicts), exam);
  cards.push(...traps.cards);
  cardSections.push(traps.section);
}
if (parts.labs) ({ labs, errors: labErrors } = parseLabs(await read(files.labs), exam));
if (parts.finalWeek) ({ finalWeek, errors: weekErrors } = parseFinalWeek(await read(files.examDay)));
if (cardErrors.length || weekErrors.length || traps.errors.length || labErrors.length) {
  console.error("VALIDATION FAILED\n" + [...cardErrors, ...weekErrors, ...traps.errors, ...labErrors].map(e => " - " + e).join("\n"));
  process.exit(1);
}

/* Each block of four code questions, in id order, uses every letter once. A new question
   appends to the sequence, so earlier code questions never move. */
{
  const r = rng(seedFrom("code-balance-v1"));
  const codeQs = questions.filter(q => q.type === "single" && q.code).sort((a, b) => a.id.localeCompare(b.id));
  let block = [];
  codeQs.forEach((q, i) => {
    if (i % 4 === 0) {
      block = [0, 1, 2, 3];
      for (let k = 3; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [block[k], block[j]] = [block[j], block[k]]; }
    }
    const size = q.options.length;
    const want = block[i % 4] % size;
    const shift = ((q.answer[0] - want) % size + size) % size;
    if (shift) q.options = q.options.map((_, j) => q.options[(j + shift) % size]);
    q.answer = [want];
  });
}

/* Late questions: blocks of four in the order they were added (file number, then position in the file,
   not id, because ids sort by domain), each letter once per block, on their own seed. A new late question
   goes in a new or later file, so it appends to the sequence and earlier ones never move. */
{
  const r = rng(seedFrom("late-balance-v1"));
  const lateQs = questions.filter(q => q.type === "single" && q.late && !q.code)
    .sort((a, b) => lateOrder.get(a.id)[0] - lateOrder.get(b.id)[0] || lateOrder.get(a.id)[1] - lateOrder.get(b.id)[1]);
  let block = [];
  lateQs.forEach((q, i) => {
    if (i % 4 === 0) {
      block = [0, 1, 2, 3];
      for (let k = 3; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [block[k], block[j]] = [block[j], block[k]]; }
    }
    const size = q.options.length;
    const want = block[i % 4] % size;
    const shift = ((q.answer[0] - want) % size + size) % size;
    if (shift) q.options = q.options.map((_, j) => q.options[(j + shift) % size]);
    q.answer = [want];
  });
}

for (const q of [...questions, ...cases.flatMap(c => c.questions)]) {
  if (!whyMaps.has(q.id)) continue;
  relayWhy(q, whyMaps.get(q.id));
  const bad = validateWhy(q);   // a transform that changed option text would leave a note on the wrong option
  if (bad.length){ console.error("INVALID NOTES after balancing: " + bad.join("; ")); process.exit(1); }
}

/* Pages whose date or text moved since verification (written by page-dates.mjs); --save there clears the list. */
let pageChangeList = {};
if (existsSync(path.join(dir, "page-changes.json"))) {
  try { pageChangeList = JSON.parse(await readFile(path.join(dir, "page-changes.json"), "utf8")); }
  catch (e) { console.error(`page-changes.json: invalid JSON — ${e.message}`); process.exit(1); }
  const shape = 'expected { url: { was, now } } with string dates, or { kind: "hash" } for a page whose text changed';
  if (!pageChangeList || typeof pageChangeList !== "object" || Array.isArray(pageChangeList)) { console.error(`page-changes.json: ${shape}`); process.exit(1); }
  const badUrl = Object.keys(pageChangeList).find(u => { const c = pageChangeList[u];
    return !c || (c.kind !== undefined ? c.kind !== "hash" : typeof c.was !== "string" || typeof c.now !== "string"); });
  if (badUrl !== undefined) { console.error(`page-changes.json: ${badUrl}: ${shape}`); process.exit(1); }
}
const changeOf = c => c.kind === "hash" ? { kind: "hash" } : { was: c.was, now: c.now };
let sourceChangedCount = 0;
for (const q of [...questions, ...cases.flatMap(c => c.questions)]) {
  const c = pageChangeList[q.source];
  if (c) { q.sourceChanged = changeOf(c); sourceChangedCount++; }
}
const outlineChange = pageChangeList[exam.outline.url];

const payload = { generated: new Date().toISOString().slice(0, 10), domains: DOMAINS.map(({ id, label, weight }) => ({ id, label, weight })), questions, cases, cards, cardSections, finalWeek, labs, ...(exam.resources && { resources: exam.resources }), ...(Object.values(parts).includes(false) && { parts }), ...(outlineChange && { outlineChanged: changeOf(outlineChange) }) };   // parts and outlineChanged only when set, so ai103's payload is unchanged

/* Post-transform guard: balancing must never leave an invalid answer index. */
for (const q of [...questions, ...cases.flatMap(c => c.questions)]) {
  for (const a of q.answer) {
    if (!Number.isInteger(a) || a < 0 || a >= q.options.length) {
      console.error(`INVALID ANSWER after balancing: ${q.id} -> ${JSON.stringify(q.answer)} of ${q.options.length}`);
      process.exit(1);
    }
  }
}
await mkdir(gen, { recursive: true });
await writeFile(path.join(gen, "questions.json"), JSON.stringify(payload, null, 2) + "\n", "utf8");

/* ---------- markdown bank ---------- */
const letter = i => String.fromCharCode(65 + i);
const lines = [
  `# ${exam.shortName} question bank`,
  "",
  "Generated from the domain JSON files by `build-quiz.mjs`. Do not edit by hand — edit the `q-*.json` files.",
  "",
  `**${questions.length} questions.** ${DOMAINS.map(d => `${d.label}: ${questions.filter(q => q.domain === d.id).length}`).join(" · ")}`,
  "",
  "Answer key convention: one letter = single answer, several = select all that apply, letters joined by → = put in that order, `1B, 2A` = the letter chosen in each numbered row.",
  "",
];

for (const d of DOMAINS) {
  const set = questions.filter(q => q.domain === d.id);
  if (!set.length) continue;
  lines.push(`## ${d.label} (${d.weight})`, "");
  for (const q of set) {
    lines.push(`### ${q.id} · ${q.skill}`, "", q.stem, "");
    if (q.code) lines.push("```" + q.lang, q.code, "```", "");
    if (q.type === "rows") {
      q.rows.forEach((row, r) => {
        lines.push(`- **${r + 1}. ${row.label}**`);
        q.options.slice(row.start, row.start + row.n).forEach((o, i) => lines.push(`  - **${letter(i)}.** ${o}`));
      });
      lines.push("", `**Answer:** ${q.answer.map((a, r) => `${r + 1}${letter(a - q.rows[r].start)}`).join(", ")}`);
    } else {
      if (q.type === "order") lines.push("_Put these in order._", "");
      q.options.forEach((o, i) => lines.push(`- **${letter(i)}.** ${o}`));
      lines.push("", `**Answer:** ${q.answer.map(letter).join(q.type === "order" ? " → " : ", ")}`);
    }
    lines.push("", q.explanation, "", `[${src.label} source](${q.source})`, "");
  }
}
await writeFile(path.join(gen, "question-bank.md"), lines.join("\n"), "utf8");

/* ---------- case-study markdown ---------- */
const caseLines = [
  `# ${exam.shortName} case studies`,
  "",
  "Generated by `build-quiz.mjs` from `case-studies.json`.",
  "",
  "Each case study gives a scenario and a numbered requirement list. On the real exam a case study's questions lock once you leave it, so answer all of them before moving on.",
  "",
];
for (const c of cases) {
  caseLines.push(`## ${c.title}`, "", c.background, "", "**Requirements**", "");
  for (const r of c.requirements) caseLines.push(`- ${r}`);
  caseLines.push("");
  for (const q of c.questions) {
    caseLines.push(`### ${q.id}`, "", q.stem, "");
    q.options.forEach((o, i) => caseLines.push(`- **${letter(i)}.** ${o}`));
    caseLines.push("", `**Answer:** ${q.answer.map(letter).join(", ")}`, "", q.explanation, "", `[${src.label} source](${q.source})`, "");
  }
}
await writeFile(path.join(gen, "case-studies.md"), caseLines.join("\n"), "utf8");

/* ---------- quiz.html ---------- */
// Tokens are filled before the CSS and data go in, so question text can never be read as a {{token}}.
let template;
try { template = substitute(await readFile(path.join(ENGINE_ROOT, "engine", "quiz.template.html"), "utf8"), exam); }
catch (e) { console.error(e.message); process.exit(1); }
if (!parts.caseStudies) template = template.replace(/^.*data-mode="case".*\r?\n/m, "").replace("exam simulation, case studies, and", "exam simulation, and");   // no nav button for a part that is off
if (!template.includes("/*__DATA__*/")) {
  console.error("Template placeholder /*__DATA__*/ not found.");
  process.exit(1);
}
// Escaped and via a replacer: no data value can close the script tag or trigger $-patterns.
// Chapters are inlined in the page only; questions.json stays the question/card data.
const chapterFiles = (await readdir(dir)).filter(f => /^\d{2}-.*\.md$/.test(f) && !f.startsWith("13-")).sort();
const chapterSet = new Set(chapterFiles);
const chapters = [];
for (const f of chapterFiles) {
  const md = await readFile(path.join(dir, f), "utf8");
  chapters.push({ id: f.replace(/\.md$/, ""), title: chapterTitle(md), html: renderMarkdown(md, chapterSet) });
}
if (chapters.length !== limits.chapterCount || chapters.some(c => !c.title || !c.html)) {
  console.error(`VALIDATION FAILED
 - expected ${limits.chapterCount} non-empty chapters, got ${chapters.length}`);
  process.exit(1);
}
// Tailwind v4 stylesheet: rebuilt when tailwind/node_modules exists, otherwise the committed tailwind/out.css is used.
// A fixture root (EXAM_ROOT, tests) always reuses out.css: the rebuild maps a fixed drive letter, so two test files could not build at once.
const twDir = path.join(ENGINE_ROOT, "tailwind");
if (!process.env.EXAM_ROOT && existsSync(path.join(twDir, "node_modules"))) execFileSync(process.execPath, [path.join(twDir, "build.mjs")], { stdio: "inherit" });
const css = await readFile(path.join(twDir, "out.css"), "utf8");
if (!template.includes("/*__CSS__*/")) { console.error("Template placeholder /*__CSS__*/ not found."); process.exit(1); }
// Drawn once here, after questions.json is written: the page ships the SVG, never the Mermaid source or a renderer.
for (const q of [...questions, ...cases.flatMap(c => c.questions)]) if (q.diagram) { q.diagramHtml = renderDiagram(q.diagram, "Diagram"); delete q.diagram; }
// Optional plain-English reason per question, page only: { "ID": "one or two short sentences" }.
if (existsSync(path.join(dir, "plain.json"))) {
  let plain;
  try { plain = JSON.parse(await readFile(path.join(dir, "plain.json"), "utf8")); }
  catch (e) { console.error(`plain.json: invalid JSON — ${e.message}`); process.exit(1); }
  const byId = new Map([...questions, ...cases.flatMap(c => c.questions)].map(q => [q.id, q]));
  for (const [id, note] of Object.entries(plain)) {
    if (!byId.has(id) && !parts.caseStudies) continue;   // the note can belong to a case item that this build leaves out
    const bad = !byId.has(id) ? "is not a question" : typeof note !== "string" || !note.trim() ? "needs text" : note.trim().split(/\s+/).length > 45 ? "is over 45 words" : "";
    if (bad) { console.error(`plain.json: ${id} ${bad}`); process.exit(1); }
    byId.get(id).plain = note;
  }
}
// Optional plain-English word list, page only: [{ term, aliases?, meaning }].
let glossary = [];
if (existsSync(path.join(dir, "glossary.json"))) {
  try { glossary = JSON.parse(await readFile(path.join(dir, "glossary.json"), "utf8")); }
  catch (e) { console.error(`glossary.json: invalid JSON — ${e.message}`); process.exit(1); }
  const words = new Set();
  const text = s => typeof s === "string" && s.trim() !== "";
  const bad = !Array.isArray(glossary) ? "expected an array" : glossary.map(e => {
    if (!e || !text(e.term) || !text(e.meaning) || (e.aliases !== undefined && !(Array.isArray(e.aliases) && e.aliases.every(text)))) return `bad entry ${JSON.stringify(e)}`;
    for (const w of [e.term, ...(e.aliases ?? [])].map(w => w.toLowerCase())) { if (words.has(w)) return `"${w}" is listed twice`; words.add(w); }
    return "";
  }).find(Boolean);
  if (bad) { console.error(`glossary.json: ${bad}`); process.exit(1); }
}
// Optional look-alike services for the "Which service?" drill, page only: [{ title, source, options: [{ name, use }], cases: [{ ask, answer }] }].
let pairs = [];
if (existsSync(path.join(dir, "pairs.json"))) {
  try { pairs = JSON.parse(await readFile(path.join(dir, "pairs.json"), "utf8")); }
  catch (e) { console.error(`pairs.json: invalid JSON — ${e.message}`); process.exit(1); }
  const text = s => typeof s === "string" && s.trim() !== "";
  const bad = !Array.isArray(pairs) ? "expected an array" : pairs.map(g => {
    const at = `group ${JSON.stringify(g?.title)}`;
    if (!g || !text(g.title) || !text(g.source) || !g.source.startsWith("https://")) return `${at} needs a title and an https source`;
    if (!Array.isArray(g.options) || g.options.length < 2 || g.options.length > 3 || !g.options.every(o => text(o?.name) && text(o?.use))) return `${at} needs 2 or 3 options, each with a name and a use`;
    if (!Array.isArray(g.cases) || !g.cases.every(c => text(c?.ask) && Number.isInteger(c.answer) && g.options[c.answer])) return `${at} has a bad case`;
    const never = g.options.find((o, i) => !g.cases.some(c => c.answer === i));
    return never ? `${at}: "${never.name}" is never the answer` : "";
  }).find(Boolean);
  if (bad) { console.error(`pairs.json: ${bad}`); process.exit(1); }
}
const html = template.replace("/*__CSS__*/", () => css.replace(/<\/style/gi, "<\\/style")).replace("/*__DATA__*/", () => JSON.stringify({ ...payload, chapters, glossary, pairs }).replace(/</g, "\\u003c"));
await mkdir(site, { recursive: true });
await writeFile(path.join(site, "quiz.html"), html, "utf8");
// The service worker and manifest are rendered per exam; the icons are the exam's own files, served from its base.
await writeFile(path.join(site, "sw.js"), renderSw(exam, publishedExams()), "utf8");
await writeFile(path.join(site, "manifest.webmanifest"), renderManifestText(exam), "utf8");
for (const f of (await readdir(dir)).filter(f => /^icon.*\.(png|svg)$/.test(f))) await copyFile(path.join(dir, f), path.join(site, f));

/* ---------- report ---------- */
const perDomain = DOMAINS.map(d => {
  const n = questions.filter(q => q.domain === d.id).length;
  return `${d.id}=${n}`;
}).join("  ");

const spread = {};
for (const q of questions) {
  if (q.type !== "single") continue;
  const k = String.fromCharCode(65 + q.answer[0]);
  spread[k] = (spread[k] || 0) + 1;
}
const spreadStr = Object.keys(spread).sort().map(k => `${k}:${spread[k]}`).join(" ");

console.log(`OK  ${questions.length} questions  (${perDomain})`);
console.log(`    ${sourceChangedCount} question(s) with a changed source page (page-changes.json)`);
console.log(`    ${cases.length} case studies, ${cases.reduce((n, c) => n + c.questions.length, 0)} linked questions`);
const standIns = Object.entries(exam.standIns ?? {});
if (standIns.length) console.log(`    stand-ins: ${standIns.map(([k, v]) => `${k} -> ${v}`).join("; ")}`);
console.log(`    ${cards.length} recall cards in ${cardSections.length} sections`);
console.log(`    answer spread (single-answer) ${spreadStr}`);
console.log(`    questions.json   ${(JSON.stringify(payload).length / 1024).toFixed(1)} KB`);
console.log(`    question-bank.md ${(lines.join("\n").length / 1024).toFixed(1)} KB`);
console.log(`    case-studies.md  ${(caseLines.join("\n").length / 1024).toFixed(1)} KB`);
console.log(`    quiz.html        ${(html.length / 1024).toFixed(1)} KB  (self-contained, ${html.includes("/*__DATA__*/") ? "PLACEHOLDER LEFT" : "data inlined"})`);
});
