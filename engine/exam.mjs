// Where an exam's files live, and its exams/<id>/exam.json, validated across every exam before any script uses one.
import path from "node:path";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The engine's own files (template, tailwind/, docs) always come from the real repo. */
export const ENGINE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** exams/, site/ and .draft/ resolve from here; tests point EXAM_ROOT at a fixture root. */
export const ROOT = process.env.EXAM_ROOT ? path.resolve(process.env.EXAM_ROOT) : ENGINE_ROOT;
export const examDir = id => path.join(ROOT, "exams", id);
export const generatedDir = id => path.join(examDir(id), "generated");

const REQUIRED = ["id", "name", "shortName", "prefix", "urlBase", "examMinutes", "questionCount", "passMarkPercent", "domains"];

export function parseExamArg(argv) {
  const i = argv.indexOf("--exam");
  if (i < 0) return "ai103";
  if (!argv[i + 1] || argv[i + 1].startsWith("--")) throw new Error("--exam needs an exam id");
  return argv[i + 1];
}

export const listExamIds = () => {
  const dir = path.join(ROOT, "exams");
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter(d => d.isDirectory() && existsSync(path.join(dir, d.name, "exam.json"))).map(d => d.name).sort();
};

/** Problems with one exam.json; `all` is every exam's config, for the uniqueness checks. */
export function validateExamConfig(cfg, all) {
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return ["exam.json must be a JSON object"];
  const who = cfg.id ?? "exam.json", errors = [];
  for (const f of REQUIRED) if (cfg[f] === undefined || cfg[f] === null) errors.push(`${who}: missing required field "${f}"`);
  if (cfg.prefix != null && !/^[A-Z0-9]{4,8}$/.test(cfg.prefix)) errors.push(`${who}: prefix "${cfg.prefix}" must be 4 to 8 capital letters or digits`);
  if (cfg.urlBase != null && !/^\/([a-z0-9][a-z0-9-]*\/)*$/i.test(cfg.urlBase))
    errors.push(`${who}: urlBase "${cfg.urlBase}" must start and end with "/" (letters, digits and hyphens between)`);
  for (const f of ["examMinutes", "questionCount", "passMarkPercent"])
    if (cfg[f] != null && !(Number.isFinite(cfg[f]) && cfg[f] > 0)) errors.push(`${who}: ${f} must be a positive number`);
  if (cfg.domains != null && !(Array.isArray(cfg.domains) && cfg.domains.length)) errors.push(`${who}: domains must be a non-empty list`);
  for (const f of ["id", "prefix", "urlBase"]) {
    if (cfg[f] == null) continue;
    const same = all.filter(o => o && o[f] === cfg[f]);
    if (same.length > 1 || (same.length === 1 && same[0] !== cfg)) {
      const ids = [...new Set([cfg, ...same].map(o => o.id))].sort();
      errors.push(`${f} "${cfg[f]}" is used by more than one exam: ${ids.join(" and ")}`);
    }
  }
  return errors;
}

/** Every exam's config, or one Error listing every problem in any of them. */
function readConfigs() {
  const errors = [], found = [];
  for (const folder of listExamIds()) {
    try { found.push([folder, JSON.parse(readFileSync(path.join(examDir(folder), "exam.json"), "utf8"))]); }
    catch (e) { errors.push(`exams/${folder}/exam.json: ${e.message}`); }
  }
  const all = found.map(([, c]) => c);
  for (const [folder, c] of found) {
    errors.push(...validateExamConfig(c, all));
    if (c?.id != null && c.id !== folder) errors.push(`exams/${folder}/exam.json: id "${c.id}" does not match its folder`);
  }
  if (errors.length) throw new Error("exam.json problems:\n" + [...new Set(errors)].map(e => " - " + e).join("\n"));
  return all;
}

const withPaths = cfg => ({
  ...cfg,
  dir: examDir(cfg.id),
  generatedDir: generatedDir(cfg.id),
  siteDir: cfg.draft ? path.join(ROOT, ".draft", cfg.id) : path.resolve(ROOT, "site", cfg.urlBase.slice(1)),
});

export function loadExam(id) {
  const all = readConfigs(), cfg = all.find(c => c.id === id);
  if (!cfg) throw new Error(`unknown exam "${id}"; valid ids: ${all.map(c => c.id).join(", ") || "(none)"}`);
  return withPaths(cfg);
}

export const publishedExams = () => readConfigs().filter(c => !c.draft).map(withPaths);

/** A script's entry point: a bad --exam or exam.json prints its message and exits 1, without a stack trace. */
export async function runScript(main) {
  let exam;
  try { exam = loadExam(parseExamArg(process.argv.slice(2))); }
  catch (e) { console.error(e.message); process.exit(1); }
  await main(exam);
}
