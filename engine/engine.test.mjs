// Engine tests: exam.json loading, validation and the --exam flag. node --test engine/engine.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { loadExam, parseExamArg, validateExamConfig, listExamIds, publishedExams, ENGINE_ROOT } from "./exam.mjs";
import { makeFixtureRoot, runEngine } from "./testkit.mjs";

const ai103 = JSON.parse(readFileSync(path.join(ENGINE_ROOT, "exams", "ai103", "exam.json"), "utf8"));
const other = { ...ai103, id: "other", prefix: "OTHER1", urlBase: "/other/" };
const withRoot = (fn, ...a) => { const root = makeFixtureRoot(...a); try { return fn(root); } finally { rmSync(root, { recursive: true, force: true }); } };
const addExam = (root, cfg) => { mkdirSync(path.join(root, "exams", cfg.id), { recursive: true }); writeFileSync(path.join(root, "exams", cfg.id, "exam.json"), JSON.stringify(cfg)); };
const noStack = s => assert.doesNotMatch(s, /^\s+at /m, "no stack trace");
// loadExam(id) in a child process whose EXAM_ROOT is `root`
const probe = (root, id) => spawnSync(process.execPath, ["--input-type=module", "-e",
  `import { loadExam } from ${JSON.stringify(pathToFileURL(path.join(ENGINE_ROOT, "engine", "exam.mjs")).href)}; console.log(JSON.stringify(loadExam(process.argv[1])));`, id],
  { cwd: root, env: { ...process.env, EXAM_ROOT: root }, encoding: "utf8" });

test("parseExamArg reads --exam and defaults to ai103", () => {
  assert.equal(parseExamArg(["--exam", "x"]), "x");
  assert.equal(parseExamArg([]), "ai103");
  assert.equal(parseExamArg(["4", "--exam", "y", "--list"]), "y");
  assert.throws(() => parseExamArg(["--exam"]), /--exam/);
});

test("loadExam returns AI-103's config and its folders", () => {
  const e = loadExam("ai103");
  assert.equal(e.prefix, "AI103");
  assert.equal(e.urlBase, "/");
  assert.equal(e.dir, path.join(ENGINE_ROOT, "exams", "ai103"));
  assert.equal(e.generatedDir, path.join(ENGINE_ROOT, "exams", "ai103", "generated"));
  assert.equal(e.siteDir, path.join(ENGINE_ROOT, "site"));
  assert.deepEqual(listExamIds(), ["ai103"]);
  assert.deepEqual(publishedExams().map(e => e.id), ["ai103"]);
});

test("an unknown exam id throws a message listing the valid ids", () => {
  assert.throws(() => loadExam("nope"), e => /nope/.test(e.message) && /ai103/.test(e.message));
});

test("validateExamConfig: duplicate prefix names both exams", () => {
  const a = { ...other, id: "a", urlBase: "/a/" }, b = { ...other, id: "b", urlBase: "/b/" };
  const errs = validateExamConfig(a, [a, b]).join("\n");
  assert.match(errs, /prefix/);
  assert.match(errs, /\ba\b/);
  assert.match(errs, /\bb\b/);
});

test("validateExamConfig: duplicate urlBase and id are errors", () => {
  const a = { ...other, id: "a", prefix: "AAAA" }, b = { ...other, id: "b", prefix: "BBBB" };
  assert.match(validateExamConfig(a, [a, b]).join("\n"), /urlBase/);
  const c = { ...a, urlBase: "/c/", prefix: "CCCC" };
  assert.match(validateExamConfig(a, [a, c]).join("\n"), /\bid\b/);
});

test("validateExamConfig: a missing field, a bad prefix, urlBase or number is named", () => {
  const { examMinutes, ...noMinutes } = ai103;
  assert.match(validateExamConfig(noMinutes, [noMinutes]).join("\n"), /examMinutes/);
  assert.match(validateExamConfig({ ...ai103, prefix: "ai" }, []).join("\n"), /prefix/);
  assert.match(validateExamConfig({ ...ai103, urlBase: "ai200" }, []).join("\n"), /urlBase/);
  assert.match(validateExamConfig({ ...ai103, urlBase: "/../" }, []).join("\n"), /urlBase/);
  assert.match(validateExamConfig({ ...ai103, examMinutes: "120" }, []).join("\n"), /examMinutes/);
  assert.match(validateExamConfig({ ...ai103, domains: [] }, []).join("\n"), /domains/);
  assert.deepEqual(validateExamConfig(ai103, [ai103]), []);
});

test("siteDir is site/ plus urlBase, or .draft/<id>/ for a draft", () => {
  for (const [over, want] of [[{}, ["site", "ai200"]], [{ draft: true }, [".draft", "ai200"]]])
    withRoot(root => {
      const r = probe(root, "ai200");
      assert.equal(r.status, 0, r.stderr);
      assert.equal(JSON.parse(r.stdout).siteDir, path.join(root, ...want));
    }, "ai200", { prefix: "AI200", urlBase: "/ai200/", ...over });
});

/* ---------- exit behaviour: a bad config is a message and exit 1, never a stack trace ---------- */

test("build-quiz --exam nope exits 1 listing the valid ids, no stack trace", () => {
  const r = runEngine("build-quiz.mjs", ["--exam", "nope"], ENGINE_ROOT);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /ai103/);
  noStack(r.stderr);
});

test("build-quiz exits 1 naming both exams when two share a prefix", () => {
  withRoot(root => {
    addExam(root, { ...other, prefix: ai103.prefix });
    const r = runEngine("build-quiz.mjs", ["--exam", "ai103"], root);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /ai103/);
    assert.match(r.stderr, /other/);
    noStack(r.stderr);
  }, "ai103");
});

test("build-quiz exits 1 naming a missing exam.json field", () => {
  withRoot(root => {
    const r = runEngine("build-quiz.mjs", ["--exam", "x"], root);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /examMinutes/);
    noStack(r.stderr);
  }, "x", { examMinutes: undefined });
});

test("a straight copy of ai103 in a fixture root builds into that root's site/", () => {
  withRoot(root => {
    const r = runEngine("build-quiz.mjs", ["--exam", "ai103"], root);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(existsSync(path.join(root, "site", "quiz.html")));
    assert.ok(existsSync(path.join(root, "exams", "ai103", "generated", "questions.json")));
  }, "ai103");
});
