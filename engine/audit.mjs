import { readFile } from "node:fs/promises";
import path from "node:path";
import { examDir, generatedDir } from "./exam.mjs";

const dir = examDir("ai103"), gen = generatedDir("ai103");
const data = JSON.parse(await readFile(path.join(gen, "questions.json"), "utf8"));

const STOP = new Set(`a an the to of and or in on for with is are be by as that this it its from at into than then
should must can could would will may might do does did not no if when which what who whom whose your you we they
use used using option answer best most least more less only also both each other such same so because while
following correct incorrect question scenario solution service services azure microsoft foundry`.split(/\s+/));

const toks = s =>
  new Set(
    s.toLowerCase()
      .replace(/[^a-z0-9+#./-]+/g, " ")
      .split(/\s+/)
      .filter(t => t.length > 2 && !STOP.has(t))
  );

const overlap = (a, b) => {
  const A = toks(a), B = toks(b);
  let n = 0;
  for (const t of A) if (B.has(t)) n++;
  return n;
};

const all = [
  ...data.questions.map(q => ({ ...q, kind: "bank" })),
  ...data.cases.flatMap(c => c.questions.map(q => ({ ...q, kind: c.id }))),
];

let suspicious = 0;
const rows = [];
for (const q of all.filter(q => q.type === "single" || q.type === "multi")) {   // order and rows answers are not one option per statement
  const scores = q.options.map(o => overlap(o, q.explanation));
  const marked = Math.max(...q.answer.map(i => scores[i]));
  const best = Math.max(...scores);
  // flag when a non-answer option matches the explanation at least as well as the marked one
  const flag = q.answer.every(i => scores[i] < best) || marked === 0;
  if (flag) {
    suspicious++;
    rows.push({
      id: q.id,
      kind: q.kind,
      marked: q.answer.map(i => String.fromCharCode(65 + i)).join(""),
      markedScore: marked,
      bestScore: best,
      bestOptions: scores.map((s, i) => (s === best ? String.fromCharCode(65 + i) : null)).filter(Boolean).join(""),
    });
  }
}

console.log(`checked ${all.length} questions (${data.questions.length} bank + ${all.length - data.questions.length} case)`);
console.log(`flagged for manual review: ${suspicious}`);
const choice = all.filter(q => q.type === "single" || q.type === "multi");
const noteLine = (label, qs) => `  ${label}: ${qs.filter(q => q.why).length}/${qs.length}`;
console.log("wrong-option notes (single and multiple choice):");
for (const d of data.domains) console.log(noteLine(d.id, choice.filter(q => q.kind === "bank" && q.domain === d.id)));
console.log(noteLine("case studies", choice.filter(q => q.kind !== "bank")));
console.log("");
console.log("| id | marked | marked score | best score | best option(s) |");
console.log("|---|---|---:|---:|---|");
for (const r of rows) console.log(`| ${r.id} | ${r.marked} | ${r.markedScore} | ${r.bestScore} | ${r.bestOptions} |`);
