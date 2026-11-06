// Option length is a test-taking cue: when the right answer is the longest option far more often than chance, a
// learner scores well by picking the longest and the readiness figure stops meaning anything.
// Reads the authored q-*.json and case-studies.json (shuffling never changes lengths).
//   node engine/length-bias.mjs [--exam id]   summary, exits 1 if the right option is the longest in more than MAX_RATE of single-answer questions
//   node engine/length-bias.mjs --list        also lists every flagged question: right option strictly longest and >= 1.2x the mean distractor
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { runScript } from "./exam.mjs";

const MAX_RATE = 0.4;   // chance is ~25% for four options
await runScript(async exam => {
const { dir } = exam;
const files = (await readdir(dir)).filter(f => /^q-.*\.json$/.test(f)).sort();
const items = [];
for (const f of files) for (const q of JSON.parse(await readFile(path.join(dir, f), "utf8"))) items.push({ f, q });
if (exam.parts.caseStudies) for (const c of JSON.parse(await readFile(path.join(dir, "case-studies.json"), "utf8")))
  for (const q of c.questions) items.push({ f: "case-studies.json", q });

let singles = 0, longest = 0;
const flagged = [];
for (const { f, q } of items) {
  if (q.type !== "single") continue;
  const L = q.options.map(o => o.length), right = L[q.answer[0]];
  const others = L.filter((_, i) => i !== q.answer[0]);
  const mean = others.reduce((a, b) => a + b, 0) / others.length;
  singles++;
  if (right > Math.max(...others)) {
    longest++;
    if (right >= 1.2 * mean) flagged.push(`${f}  ${q.id}  right ${right}  distractors ${others.join("/")}`);
  }
}
const rate = longest / singles;
console.log(`right option is the longest in ${longest}/${singles} single-answer questions (${(rate * 100).toFixed(0)}%; chance ~25%, limit ${MAX_RATE * 100}%)`);
console.log(`flagged (longest and >= 1.2x the mean distractor): ${flagged.length}`);
if (process.argv.includes("--list")) for (const l of flagged) console.log(" - " + l);

// Reported, not gated: strong absolutes ("always", "never", "every", "any", "all") sit in wrong options far more often than in right ones.
const absolute = /\b(always|never|every|entirely|completely|none|any|all|cannot|impossible|guarantees?|automatically|regardless)\b/i;
let rightAbs = 0, wrongAbs = 0;
for (const { q } of items) if (q.type === "single") q.options.forEach((o, i) => { if (absolute.test(o)) (i === q.answer[0] ? rightAbs++ : wrongAbs++); });
console.log(`strong absolute words: in ${(100 * rightAbs / singles).toFixed(0)}% of right options and ${(100 * wrongAbs / (singles * 3)).toFixed(0)}% of wrong ones (a mild cue, not gated)`);
process.exit(rate > MAX_RATE ? 1 : 0);
});
