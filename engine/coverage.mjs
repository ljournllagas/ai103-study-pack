import { readFile } from "node:fs/promises";
import path from "node:path";
import { runScript } from "./exam.mjs";

await runScript(async exam => {
const gen = exam.generatedDir;
const data = JSON.parse(await readFile(path.join(gen, "questions.json"), "utf8"));

const all = [
  ...data.questions.map(q => ({ id: q.id, text: q.stem + " " + q.options.join(" ") + " " + q.explanation })),
  ...data.cases.flatMap(c => c.questions.map(q => ({ id: q.id, text: q.stem + " " + q.options.join(" ") + " " + q.explanation }))),
];

// The topic checklist is exam content: exams/<id>/coverage-topics.json, a list of { name, pattern } (pattern is a case-insensitive regex).
let topics;
try { topics = JSON.parse(await readFile(path.join(exam.dir, "coverage-topics.json"), "utf8")).map(t => [t.name, new RegExp(t.pattern, "i")]); }
catch (e) { if (e.code !== "ENOENT") throw e; console.log(`No coverage-topics.json in exams/${exam.id}/ - nothing to check.`); process.exit(0); }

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
});
