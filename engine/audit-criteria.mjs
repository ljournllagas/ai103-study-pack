// Final five-criteria gate for the AI-103 question bank.
// Machine checks cover format shapes, sources/quotes, domain tags and type balance;
// .audit/reports/*.json carry the independent sub-agent verdicts for answer support,
// domain fit and Microsoft wording. Run `node build-quiz.mjs` first.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(await readFile(path.join(here, "questions.json"), "utf8"));
const evidence = JSON.parse(await readFile(path.join(here, "source-evidence.json"), "utf8"));
const bank = data.questions, caseQs = data.cases.flatMap(c => c.questions);
const all = [...bank, ...caseQs];
const failures = [], notes = [];

const fmt = q => {
  if (q.type !== "rows") return q.type;
  return q.options.slice(q.rows[0].start, q.rows[0].start + q.rows[0].n).join() === "Yes,No" ? "yn" : "match";
};
const letter = i => String.fromCharCode(65 + i);

// C1 — format alignment with the official Microsoft exam types.
{
  const problems = [];
  const official = { single: "Multiple choice", multi: "Multiple choice (multiple response)", order: "Build list", yn: "Hot area", match: "Drag and drop / hot area" };
  for (const q of all) {
    if (!official[fmt(q)]) problems.push(`${q.id}: type ${q.type} is not a Microsoft exam type`);
    if (q.type === "single" && q.answer.length !== 1) problems.push(`${q.id}: single needs one answer`);
    if (q.type === "multi") {
      if (q.answer.length < 2) problems.push(`${q.id}: multi needs >= 2 answers`);
      const m = q.stem.match(/\(Choose (two|three|four)/i);
      if (m && { two: 2, three: 3, four: 4 }[m[1].toLowerCase()] !== q.answer.length)
        problems.push(`${q.id}: stem says Choose ${m[1]} but has ${q.answer.length} answers`);
    }
    if (q.type === "order" && (q.options.length < 3 || q.answer.length !== q.options.length))
      problems.push(`${q.id}: order must answer every item`);
    if (q.type === "rows" && (q.answer.length !== q.rows.length || q.answer.some((a, r) => a < q.rows[r].start || a >= q.rows[r].start + q.rows[r].n)))
      problems.push(`${q.id}: rows needs exactly one in-range answer per row`);
  }
  const kinds = new Set(all.map(fmt));
  for (const k of Object.keys(official)) if (!kinds.has(k)) problems.push(`format ${k} not present`);
  if (!data.cases.length) problems.push("no case studies");
  try {
    for (const f of (await readdir(path.join(here, "..", ".audit", "reports"))).filter(f => f.endsWith(".json"))) {
      const r = JSON.parse(await readFile(path.join(here, "..", ".audit", "reports", f), "utf8"));
      for (const v of r.verdicts || r.caseVerdicts || []) if (v.c1Format === "fail") problems.push(`${v.id}: format/UI mismatch`);
    }
  } catch {}
  if (problems.length) failures.push(`C1 format alignment: ${problems.length} problem(s)`), notes.push(...problems);
  else notes.push(`C1 PASS: single/multi/order/rows/case studies all present and answerable; ${all.length} items`);
}

// C2 — every item has a Learn source and an evidence quote; verdicts must support it.
{
  const problems = [];
  for (const q of all) {
    if (!q.source?.startsWith("https://learn.microsoft.com/")) problems.push(`${q.id}: source is not learn.microsoft.com`);
    if (!evidence[q.id]) problems.push(`${q.id}: no evidence quote`);
  }
  const urls = new Set(all.map(q => q.source));
  if (urls.size === 0) problems.push("no cited pages");
  let reports = [];
  try { reports = (await readdir(path.join(here, "..", ".audit", "reports"))).filter(f => f.endsWith(".json")); } catch {}
  const verdicts = new Map();
  for (const f of reports) {
    const r = JSON.parse(await readFile(path.join(here, "..", ".audit", "reports", f), "utf8"));
    for (const v of r.verdicts || r.caseVerdicts || []) verdicts.set(v.id, v);
  }
  const checked = { bank: 0, case: 0, unsupported: 0, ambiguous: 0, missing: 0 };
  for (const q of all) {
    const v = verdicts.get(q.id);
    if (!v) { checked.missing++; continue; }
    if (v.c2Source === "unsupported") { checked.unsupported++; problems.push(`${q.id}: source quote does not support the answer`); }
    if (v.c2Distractors === "ambiguous") { checked.ambiguous++; problems.push(`${q.id}: a distractor is defensible`); }
    if (q.id.startsWith("CS")) checked.case++; else checked.bank++;
  }
  if (checked.missing) problems.push(`${checked.missing} item(s) have no independent verdict`);
  if (problems.length) failures.push(`C2 source support: ${problems.length} problem(s)`), notes.push(...problems.slice(0, 20));
  else notes.push(`C2 PASS: ${urls.size} Learn pages, ${all.length} quotes, ${checked.bank + checked.case} independent verdicts, 0 unsupported/ambiguous`);
}

// C3 — every item sits in a real exam domain, and the independent audit agrees.
{
  const problems = [];
  const ids = new Set(data.domains.map(d => d.id));
  for (const q of bank) if (!ids.has(q.domain)) problems.push(`${q.id}: unknown domain ${q.domain}`);
  const verdicts = new Map();
  try {
    for (const f of (await readdir(path.join(here, "..", ".audit", "reports"))).filter(f => f.endsWith(".json"))) {
      const r = JSON.parse(await readFile(path.join(here, "..", ".audit", "reports", f), "utf8"));
      for (const v of [...(r.verdicts || []), ...(r.caseVerdicts || [])]) verdicts.set(v.id, v);
    }
  } catch {}
  for (const q of bank) {
    const v = verdicts.get(q.id);
    if (v && v.c3Domain === "misfiled") problems.push(`${q.id}: tests another domain`);
  }
  for (const q of caseQs) {
    const v = verdicts.get(q.id);
    if (v && v.c3Domain === "out") problems.push(`${q.id}: fact is outside AI-103`);
  }
  const counts = data.domains.map(d => `${d.id}=${bank.filter(q => q.domain === d.id).length}`).join(" ");
  if (problems.length) failures.push(`C3 domain coverage: ${problems.length} problem(s)`), notes.push(...problems);
  else notes.push(`C3 PASS: all bank items in the five exam domains (${counts}); 0 misfiled by the independent audit`);
}

// C4 — machine style checks; independent audit must not fail any item.
{
  const problems = [];
  for (const q of all) {
    if (!q.stem.trim()) problems.push(`${q.id}: empty stem`);
    if (q.options.some(o => /^(all|none) of the above$/i.test(o.trim()))) problems.push(`${q.id}: all/none-of-the-above option`);
    if (q.type === "rows") {
      for (const r of q.rows) {
        const row = q.options.slice(r.start, r.start + r.n);
        if (new Set(row.map(o => o.trim().toLowerCase())).size !== row.length) problems.push(`${q.id}: duplicate option text in a row`);
      }
    } else if (new Set(q.options.map(o => o.trim().toLowerCase())).size !== q.options.length) problems.push(`${q.id}: duplicate option text`);
  }
  const singles = all.filter(q => q.type === "single");
  const longest = singles.filter(q => q.options[q.answer[0]].length > Math.max(...q.options.filter((_, i) => i !== q.answer[0]).map(o => o.length))).length;
  notes.push(`C4 cue check: right option longest in ${longest}/${singles.length} singles (${Math.round(100 * longest / singles.length)}%, chance ~25%); limit 40%`);
  if (longest / singles.length > 0.4) problems.push(`right option is longest in ${longest}/${singles.length} (> 40%)`);
  let fails = 0;
  try {
    for (const f of (await readdir(path.join(here, "..", ".audit", "reports"))).filter(f => f.endsWith(".json"))) {
      const r = JSON.parse(await readFile(path.join(here, "..", ".audit", "reports", f), "utf8"));
      for (const v of r.verdicts || r.caseVerdicts || []) if (v.c4Wording === "fail") { fails++; problems.push(`${v.id}: wording fails Microsoft style`); }
    }
  } catch {}
  if (problems.length) failures.push(`C4 exam wording: ${problems.length} problem(s)`), notes.push(...problems.slice(0, 20));
  else notes.push("C4 PASS: no all/none-of-the-above, no duplicate options, answer-length cue within limit, 0 wording failures");
}

// C5 — every exam format covered equally enough to test each one in every domain.
{
  const problems = [];
  const four = ["multi", "yn", "match", "order"];
  const total = k => bank.filter(q => fmt(q) === k).length;
  for (const k of four) if (total(k) < 20) problems.push(`${k}: ${total(k)} < 20`);
  const hi = Math.max(...four.map(total)), lo = Math.min(...four.map(total));
  if (hi > 2 * lo) problems.push(`largest/smallest format ${hi}/${lo} > 2`);
  for (const d of data.domains) {
    const size = bank.filter(q => q.domain === d.id).length, floor = Math.max(2, Math.ceil(size * 0.03));
    const at = k => bank.filter(q => q.domain === d.id && fmt(q) === k).length;
    const rows = at("yn") + at("match");
    for (const [name, n] of [["multi", at("multi")], ["rows", rows], ["order", at("order")]])
      if (n < floor) problems.push(`${d.id}: ${name} ${n} < floor ${floor}`);
  }
  const caseMulti = caseQs.filter(q => q.type === "multi").length;
  notes.push(`C5 counts: ` + ["single", "multi", "yn", "match", "order"].map(k => `${k}=${bank.filter(q => fmt(q) === k).length}`).join(" ") + `; cases=${caseQs.length} (${caseMulti} multi)`);
  if (problems.length) failures.push(`C5 type balance: ${problems.length} problem(s)`), notes.push(...problems);
  else notes.push("C5 PASS: multi/Yes-No/per-row/order each >= 20, ratio <= 2, every domain above its floor");
}

console.log(`AI-103 question audit — ${all.length} items (${bank.length} bank + ${caseQs.length} case)\n`);
for (const n of notes) console.log("  " + n);
console.log();
if (failures.length) {
  console.log("FAILED CRITERIA:");
  for (const f of failures) console.log(" - " + f);
  process.exit(1);
}
console.log("ALL FIVE CRITERIA PASS");
