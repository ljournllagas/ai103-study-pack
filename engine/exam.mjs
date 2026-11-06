// Where an exam's files live, and its exams/<id>/exam.json, validated across every exam before any script uses one.
import path from "node:path";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { unsafePageTexts } from "./substitute.mjs";

/** The engine's own files (template, tailwind/, docs) always come from the real repo. */
export const ENGINE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** exams/, site/ and .draft/ resolve from here; tests point EXAM_ROOT at a fixture root. */
export const ROOT = process.env.EXAM_ROOT ? path.resolve(process.env.EXAM_ROOT) : ENGINE_ROOT;
export const examDir = id => path.join(ROOT, "exams", id);
export const generatedDir = id => path.join(examDir(id), "generated");

const REQUIRED = ["id", "name", "shortName", "prefix", "urlBase", "examMinutes", "questionCount", "passMarkPercent", "domains", "limits", "parts", "files", "cards", "types", "source", "outline", "texts"];
const PARTS = { caseStudies: null, conflicts: "conflicts", labs: "labs", finalWeek: "examDay" };   // part -> the file it reads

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

/** Problems in the build-side blocks (limits, parts, files, cards, types, source, outline, texts, accent, domains' draw and chapters). */
function validateBuildBlocks(c) {
  const e = [], isObj = v => v && typeof v === "object" && !Array.isArray(v), str = v => typeof v === "string" && v.trim() !== "";
  for (const d of Array.isArray(c.domains) ? c.domains : []) {
    if (d.draw != null && !(Number.isInteger(d.draw) && d.draw >= 0)) e.push(`domain ${d.id}: draw must be a whole number`);
    if (d.chapters != null && !(Array.isArray(d.chapters) && d.chapters.every(str))) e.push(`domain ${d.id}: chapters must be a list of file names`);
  }
  if (isObj(c.limits)) { for (const f of ["minQuestions", "chapterCount", "minPerBullet"])
    if (!(Number.isInteger(c.limits[f]) && c.limits[f] > 0)) e.push(`limits.${f} must be a positive whole number`); }
  else if (c.limits != null) e.push("limits must be an object");
  if (isObj(c.parts)) { for (const f of Object.keys(PARTS)) if (typeof c.parts[f] !== "boolean") e.push(`parts.${f} must be true or false`); }
  else if (c.parts != null) e.push("parts must be an object");
  const sections = isObj(c.cards) && Array.isArray(c.cards.sections) ? c.cards.sections : null;
  if (isObj(c.cards)) {
    if (!sections) e.push("cards.sections must be a list (empty to skip the decision tables and README)");
    else for (const s of sections) if (!isObj(s) || !str(s.id) || !str(s.label) || !(str(s.heading) || Number.isInteger(s.n))) e.push("cards.sections entries need id, label and a heading or number");
    for (const f of ["minConflicts", "minRightClaims", "minLabs"]) if (!(Number.isInteger(c.cards[f]) && c.cards[f] >= 0)) e.push(`cards.${f} must be a whole number`);
  } else if (c.cards != null) e.push("cards must be an object");
  if (isObj(c.files)) {
    const need = Object.entries(PARTS).filter(([p, f]) => f && c.parts?.[p]).map(([, f]) => f);
    if (sections?.length) need.push("decisionTables", "readme");
    for (const f of need) if (!str(c.files[f])) e.push(`files.${f} is needed (its part is switched on)`);
  } else if (c.files != null) e.push("files must be an object");
  if (c.requireCostCleanup != null && typeof c.requireCostCleanup !== "boolean") e.push("requireCostCleanup must be true or false");
  if (c.types != null && !(Array.isArray(c.types) && c.types.length && c.types.every(str))) e.push("types must be a non-empty list");
  if (c.standIns != null && !isObj(c.standIns)) e.push("standIns must be an object");
  if (isObj(c.source)) {
    if (!/^[a-z0-9.-]+$/i.test(c.source.host ?? "")) e.push("source.host must be a bare host name such as learn.microsoft.com");
    for (const f of ["searchUrl", "label"]) if (!str(c.source[f])) e.push(`source.${f} is needed`);
    if (!["learn-date", "text-hash"].includes(c.source.adapter)) e.push('source.adapter must be "learn-date" or "text-hash"');
  } else if (c.source != null) e.push("source must be an object");
  if (isObj(c.outline)) {
    if (!/^https:\/\/\S+$/.test(c.outline.url ?? "")) e.push("outline.url must be the study guide's https URL");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.outline.lastUpdated ?? "")) e.push("outline.lastUpdated must be a date such as 2026-10-31");
  } else if (c.outline != null) e.push("outline must be an object");
  if (isObj(c.texts)) { for (const f of ["outlineDate", "fullTitle", "coachTitle"]) if (!str(c.texts[f])) e.push(`texts.${f} is needed`); }
  else if (c.texts != null) e.push("texts must be an object");
  // substituted into the page's CSS as is, so only a plain hex colour
  if (c.accent != null && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.accent)) e.push("accent must be null or a hex colour such as #8a5cf6");
  for (const f of unsafePageTexts(c)) e.push(`${f} may not contain quotes, backslashes, $, < > or line breaks (it is written into the page)`);
  return e;
}

/** Problems with one exam.json; `all` is every exam's config, for the uniqueness checks. */
export function validateExamConfig(cfg, all) {
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return ["exam.json must be a JSON object"];
  const who = cfg.id ?? "exam.json", errors = [];
  for (const f of REQUIRED) if (cfg[f] === undefined || cfg[f] === null) errors.push(`${who}: missing required field "${f}"`);
  // a hyphen would let one exam's `<id>-` cache cleanup match another exam's cache
  if (cfg.id != null && !/^[a-z0-9]+$/.test(cfg.id)) errors.push(`${who}: id "${cfg.id}" must be lower-case letters and digits only`);
  if (cfg.questionCountNote != null && cfg.questionCountNote !== "unconfirmed") errors.push(`${who}: questionCountNote, when present, must be "unconfirmed"`);
  if (cfg.prefix != null && !/^[A-Z0-9]{4,8}$/.test(cfg.prefix)) errors.push(`${who}: prefix "${cfg.prefix}" must be 4 to 8 capital letters or digits`);
  if (cfg.urlBase != null && !/^\/([a-z0-9][a-z0-9-]*\/)*$/i.test(cfg.urlBase))
    errors.push(`${who}: urlBase "${cfg.urlBase}" must start and end with "/" (letters, digits and hyphens between)`);
  for (const f of ["examMinutes", "questionCount", "passMarkPercent"])
    if (cfg[f] != null && !(Number.isFinite(cfg[f]) && cfg[f] > 0)) errors.push(`${who}: ${f} must be a positive number`);
  if (Number.isFinite(cfg.questionCount) && !Number.isInteger(cfg.questionCount)) errors.push(`${who}: questionCount must be a whole number`);
  if (Number.isFinite(cfg.passMarkPercent) && cfg.passMarkPercent > 100) errors.push(`${who}: passMarkPercent must be 100 or less`);
  if (cfg.domains != null && !(Array.isArray(cfg.domains) && cfg.domains.length)) errors.push(`${who}: domains must be a non-empty list`);
  // each sitting draws questionCount questions, split across the domains by draw
  if (Array.isArray(cfg.domains) && Number.isInteger(cfg.questionCount) && cfg.domains.every(d => Number.isInteger(d?.draw))) {
    const total = cfg.domains.reduce((n, d) => n + d.draw, 0);
    if (total !== cfg.questionCount) errors.push(`${who}: domains[].draw adds up to ${total}, not questionCount ${cfg.questionCount}`);
  }
  errors.push(...validateBuildBlocks(cfg).map(e => `${who}: ${e}`));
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

/** The built questions.json; a missing one prints how to build it and exits 1, without a stack trace. */
export function readBuilt(exam) {
  try { return JSON.parse(readFileSync(path.join(exam.generatedDir, "questions.json"), "utf8")); }
  catch (e) {
    if (e.code !== "ENOENT") throw e;
    console.error(`build first: node engine/build-quiz.mjs --exam ${exam.id}`);
    process.exit(1);
  }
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
