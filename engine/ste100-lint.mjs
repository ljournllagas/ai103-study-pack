// Advisory STE100-style review: node engine/ste100-lint.mjs [--exam ai103] [--strict]
// Flags long sentences, ambiguous openings and passive stems/options. A human decides.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { runScript } from "./exam.mjs";
import { lintBank, LIMITS } from "./ste100.mjs";

await runScript(async exam => {
  const data = JSON.parse(await readFile(path.join(exam.generatedDir, "questions.json"), "utf8"));
  const findings = lintBank(data.questions, data.cases);
  const by = (key, value) => findings.filter(f => f[key] === value).length;
  const counts = {
    long: by("kind", "long"),
    ambiguous: by("kind", "ambiguous"),
    passive: by("kind", "passive"),
  };
  const actionable = counts.long + counts.ambiguous;
  console.log(`${data.questions.length} bank + ${data.cases.flatMap(c => c.questions).length} case items`);
  console.log(`limits: stem ${LIMITS.stem} words, option ${LIMITS.option}, explanation ${LIMITS.explanation}, why note ${LIMITS.why}`);
  console.log(`actionable: ${actionable} (long ${counts.long}, ambiguous ${counts.ambiguous}); passive review: ${counts.passive}`);
  console.log(`fields: stem ${by("where", "stem")}, option ${by("where", "option")}, explanation ${by("where", "explanation")}, why ${by("where", "why")}`);

  const longest = findings.filter(f => f.kind === "long").sort((a, b) => b.length - a.length).slice(0, 12);
  if (longest.length) {
    console.log("\nLongest sentences:");
    for (const f of longest) console.log(` ${f.id} [${f.where}${f.option != null ? " " + (f.option + 1) : ""}] ${f.length}w: ${f.text.slice(0, 130)}`);
  }
  const ambiguous = findings.filter(f => f.kind === "ambiguous");
  if (ambiguous.length) {
    console.log("\nAmbiguous openings:");
    for (const f of ambiguous.slice(0, 12)) console.log(` ${f.id} [${f.where}]: ${f.text.slice(0, 120)}`);
  }
  const passive = findings.filter(f => f.kind === "passive");
  if (passive.length) {
    console.log("\nPassive stems/options:");
    for (const f of passive.slice(0, 12)) console.log(` ${f.id} [${f.where}]: ${f.text.slice(0, 120)}`);
  }
  console.log("\nAdvisory only: rewrite or keep for exam realism, then rerun. Technical terms are not flagged.");
  if (process.argv.includes("--strict") && actionable) process.exit(1);
});
