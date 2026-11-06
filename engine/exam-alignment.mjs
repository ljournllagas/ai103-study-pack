// Gate for exam-format alignment of the built bank (run `node engine/build-quiz.mjs` first).
//   node engine/exam-alignment.mjs [--exam id]   prints format x domain counts, exits 1 when a threshold below fails
// "Covered equally" is defined by independent audit (13-question-audit.md §11): every non-single format has at least
// MIN_EACH questions, the largest format is at most MAX_RATIO times the smallest, and every domain holds at least
// max(2, 3% of the domain) of each of multi, rows and order. Microsoft publishes no ratios; these are the study pack's own bar.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { runScript } from "./exam.mjs";

const MIN_EACH = 20, MAX_RATIO = 2;
await runScript(async exam => {
const gen = exam.generatedDir;
const data = JSON.parse(await readFile(path.join(gen, "questions.json"), "utf8"));

const formatOf = q => {
  if (q.type !== "rows") return q.type;
  const r = q.rows[0];
  return q.options.slice(r.start, r.start + r.n).join() === "Yes,No" ? "yn" : "match";
};
// The table's formats follow the exam's types: "rows" is shown as yn and match.
const has = k => exam.types.includes(k);
const kinds = ["single", "multi", "yn", "match", "order"].filter(k => has(k === "yn" || k === "match" ? "rows" : k));
const domains = data.domains.map(d => d.id);
const count = {};
for (const q of data.questions) {
  const k = `${q.domain}/${formatOf(q)}`;
  count[k] = (count[k] || 0) + 1;
}
const at = (d, k) => count[`${d}/${k}`] || 0;
const total = k => domains.reduce((n, d) => n + at(d, k), 0);

console.log("format".padEnd(8) + domains.map(d => d.padStart(7)).join("") + "  total");
for (const k of kinds) console.log(k.padEnd(8) + domains.map(d => String(at(d, k)).padStart(7)).join("") + String(total(k)).padStart(7));

const problems = [];
const four = kinds.filter(k => k !== "single");
for (const k of four) if (total(k) < MIN_EACH) problems.push(`${k}: ${total(k)} < ${MIN_EACH}`);
const hi = Math.max(...four.map(total)), lo = Math.min(...four.map(total));
if (hi > MAX_RATIO * lo) problems.push(`largest/smallest format ${hi}/${lo} > ${MAX_RATIO}`);
for (const d of domains) {
  const size = data.questions.filter(q => q.domain === d).length, floor = Math.max(2, Math.ceil(size * 0.03));
  const rows = at(d, "yn") + at(d, "match");
  for (const [name, n] of [["multi", at(d, "multi")], ["rows", rows], ["order", at(d, "order")]])
    if (has(name) && n < floor) problems.push(`${d}: ${name} ${n} < ${floor}`);
}
for (const t of new Set(data.questions.map(q => q.type))) if (!has(t)) problems.push(`type "${t}" is not in this exam's types`);
// Case studies may be single-answer; multiple response is covered in the bank.

for (const p of problems) console.log(" - " + p);
console.log(problems.length ? `FAILED: ${problems.length}` : "OK: every format meets the floor in every domain");
process.exit(problems.length ? 1 : 0);
});
