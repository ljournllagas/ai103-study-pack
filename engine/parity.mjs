// Parity baseline: node engine/parity.mjs capture|compare [--stage byte|behavioural]
//   [--out <dir holding quiz.html, sw.js, manifest.webmanifest>] [--questions <file>] [--baseline <file>]
// Hashes the build outputs (LF, generated date fixed) so a refactor can prove nothing changed.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINE_ROOT, loadExam } from "./exam.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));

// Matches questions.json's spaced form and the unspaced copy inlined in quiz.html.
export const normalise = text =>
  text.replace(/\r\n/g, "\n").replace(/"generated"\s*:\s*"\d{4}-\d{2}-\d{2}"/g, '"generated":"DATE"');

const hash = file => createHash("sha256").update(normalise(readFileSync(file, "utf8"))).digest("hex");

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const opt = n => { const i = rest.indexOf("--" + n); return i < 0 ? undefined : rest[i + 1]; };
  const ai103 = loadExam("ai103"), out = opt("out") ?? ai103.siteDir;
  const baselineFile = opt("baseline") ?? path.join(ENGINE_ROOT, "docs/superpowers/plans/2026-11-06-multi-exam-engine-baseline.json");
  const skip = cmd === "compare" && opt("stage") === "behavioural" ? ["quiz", "sw"] : [];
  const files = { questions: opt("questions") ?? path.join(ai103.generatedDir, "questions.json"), quiz: path.join(out, "quiz.html"), manifest: path.join(out, "manifest.webmanifest"), sw: path.join(out, "sw.js") };
  const now = Object.fromEntries(Object.entries(files).filter(([k]) => !skip.includes(k)).map(([k, f]) => [k, hash(f)]));
  if (cmd === "capture") {
    const log = execFileSync(process.execPath, ["--test", path.join(dir, "app.test.mjs"), path.join(dir, "page-dates.test.mjs")], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const testCount = Number(/^ℹ pass (\d+)/m.exec(log)?.[1]);
    if (!testCount) { console.error("could not read the test pass count"); process.exit(1); }
    writeFileSync(baselineFile, JSON.stringify({ ...now, testCount }, null, 2) + "\n");
    console.log("captured", baselineFile);
  } else if (cmd === "compare") {
    const base = JSON.parse(readFileSync(baselineFile, "utf8"));
    const bad = Object.keys(now).filter(k => now[k] !== base[k]);
    if (bad.length) { console.error("parity differs: " + bad.join(", ")); process.exit(1); }
    console.log("parity OK" + (skip.length ? " (behavioural)" : ""));
  } else {
    console.error("usage: parity.mjs capture|compare [--stage byte|behavioural] [--out dir] [--questions file] [--baseline file]");
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
