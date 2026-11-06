// Which official skill bullets (the checklist in 01-exam-blueprint.md) have the fewest questions that plausibly test them?
// Heuristic: a question "touches" a bullet when it shares at least MIN distinctive words with it. A low count is a prompt to
// read the bullet and write a question, not proof of a gap. Needs only the built questions.json.
//   node engine/bullet-coverage.mjs [N] [--exam id]   lists bullets with fewer than N touching questions (default 4)
import { readFile } from "node:fs/promises";
import path from "node:path";
import { runScript } from "./exam.mjs";

await runScript(async exam => {
const { dir, generatedDir: gen } = exam;
const data = JSON.parse(await readFile(path.join(gen, "questions.json"), "utf8"));
const md = await readFile(path.join(dir, "01-exam-blueprint.md"), "utf8");
const stop = new Set("the a an of to in for and or is are on with that this it be as by at from which what when how does do not you your can use used using such including appropriate choose configure implement design solutions solution foundry azure ai apps app agent agents based".split(" "));
const stem = w => w.replace(/(ing|ed|es|s)$/, "");
const toks = s => new Set((s.toLowerCase().match(/[a-z][a-z0-9-]+/g) || []).filter(w => w.length > 2 && !stop.has(w)).map(stem));
const MIN = 2, limit = Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) || 4);

const all = [...data.questions, ...data.cases.flatMap(c => c.questions)]
  .map(q => ({ id: q.id, t: toks([q.stem, q.skill, q.explanation, ...(q.options || []), ...(q.rows || []).map(r => r.label)].join(" ")) }));
const bullets = [];
let section = "";
for (const line of md.split(/\r?\n/)) {
  const h = line.match(/^###\s+(\S.*)/);
  if (h) section = h[1];
  const b = line.match(/^- \[ \] (.+)/);
  if (b) bullets.push({ section, text: b[1], t: toks(b[1]) });
}
const rows = bullets.map(b => {
  const hits = all.filter(q => [...b.t].filter(w => q.t.has(w)).length >= Math.min(MIN, b.t.size));
  return { ...b, n: hits.length, ids: hits.slice(0, 3).map(h => h.id) };
}).sort((a, b) => a.n - b.n);
console.log(`${bullets.length} official bullets; ${rows.filter(r => r.n < limit).length} touched by fewer than ${limit} questions`);
for (const r of rows.filter(r => r.n < limit)) console.log(`${r.n}  [${r.section.slice(0, 40)}]  ${r.text}`);
});
