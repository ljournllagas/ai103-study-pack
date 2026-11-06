import fs from "node:fs";

// takes paths, not an exam: --exam <id> is accepted for uniformity with the other scripts and ignored
const args = process.argv.slice(2), at = args.indexOf("--exam");
if (at >= 0) args.splice(at, 2);
const [stemsFile, dataFile] = args;
const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));

const raw = fs.readFileSync(stemsFile, "utf8");
const start = raw.indexOf("== stems ==");
const sourceStems = raw.slice(start).split("\n").slice(1)
  .map(l => l.replace(/^\d+\.\s*/, "").trim())
  .filter(Boolean);

const norm = s => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const grams = (s, n = 8) => {
  const w = norm(s).split(" ");
  const out = new Set();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
};

const src = sourceStems.map(s => ({ s, g: grams(s) }));

const ours = [
  ...data.questions.map(q => ({ id: q.id, s: q.stem })),
  ...data.cases.flatMap(c => c.questions.map(q => ({ id: q.id, s: q.stem }))),
];

let worst = { id: null, score: 0, match: null };
const hits = [];
for (const q of ours) {
  const g = grams(q.s);
  let best = 0, match = null;
  for (const r of src) {
    let n = 0;
    for (const x of g) if (r.g.has(x)) n++;
    if (n > best) { best = n; match = r.s; }
  }
  if (best > 0) hits.push({ id: q.id, shared: best, match });
  if (best > worst.score) worst = { id: q.id, score: best, match };
}

console.log(`source stems: ${sourceStems.length}`);
console.log(`our items:    ${ours.length}`);
console.log(`items sharing any 8-word run with a source stem: ${hits.length}`);
console.log(`worst: ${worst.id} shares ${worst.score} eight-word run(s)`);
if (worst.match) console.log(`  source: "${worst.match}"`);
if (hits.length) {
  console.log("\nall shared runs:");
  for (const h of hits) console.log(`- ${h.id}: ${h.shared} run(s) — "${h.match}"`);
}
