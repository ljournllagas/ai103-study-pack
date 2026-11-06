// Which official skill bullets (the checklist in the exam's chapter 01) have the fewest questions that plausibly test them?
// Heuristic: a question "touches" a bullet when it shares at least MIN distinctive words with it. A low count is a prompt to
// read the bullet and write a question, not proof of a gap. Needs only the built questions.json. Advisory: always exits 0.
//   node engine/bullet-coverage.mjs [N] [--exam id]   lists bullets with fewer than N touching questions (default limits.minPerBullet, else 3)
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { runScript } from "./exam.mjs";
import { STOP_WORDS as stop } from "./stopwords.mjs";

await runScript(async exam => {
const { dir, generatedDir: gen } = exam;
let data, md;
try {
  data = JSON.parse(await readFile(path.join(gen, "questions.json"), "utf8"));
  // chapter 01 is the first numbered chapter file, as the build orders them
  const first = (await readdir(dir)).filter(f => /^\d{2}-.*\.md$/.test(f)).sort()[0];
  if (!first) throw Object.assign(new Error("no numbered chapter file"), { code: "ENOENT" });
  md = await readFile(path.join(dir, first), "utf8");
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  console.log(`bullet-coverage: ${e.path ? path.relative(process.cwd(), e.path) : "chapter 01"} not found; build ${exam.id} first.`);
  return;
}
const stem = w => w.replace(/(ing|ed|es|s)$/, "");
const toks = s => new Set((s.toLowerCase().match(/[a-z][a-z0-9-]+/g) || []).filter(w => w.length > 2 && !stop.has(w)).map(stem));
const MIN = 2, limit = Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) || exam.limits?.minPerBullet || 3);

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
