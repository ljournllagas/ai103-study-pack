// Engine tests: exam.json loading, validation and the --exam flag. node --test engine/engine.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import path from "node:path";
import vm from "node:vm";
import { loadExam, parseExamArg, validateExamConfig, listExamIds, publishedExams, ENGINE_ROOT } from "./exam.mjs";
import { makeFixtureRoot, runEngine } from "./testkit.mjs";
import { substitute, tokensFor, TOKENS } from "./substitute.mjs";
import { validateCode, CODE_LANGS } from "./validate-code.mjs";
import { parseLabs } from "./cards.mjs";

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
  assert.deepEqual(listExamIds(), ["ai103", "ai200"]);
  assert.deepEqual(publishedExams().map(e => e.id), ["ai103"], "ai200 is a draft");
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

/* ---------- build-side config: limits, types, parts, source host, card sections (R10, R20, R22, R24) ---------- */

const planDomain = { ...ai103.domains[0], draw: 3 };
const buildFixture = (over, edit = () => {}, after = () => {}) => withRoot(root => {
  const dir = path.join(root, "exams", "x");
  edit(dir);
  const r = runEngine("build-quiz.mjs", ["--exam", "x"], root);
  after(dir);
  return r;
}, "x", over);
// three PLAN questions only: the bank, the draw and the minimum shrink together
const threeQuestions = dir => {
  const qs = JSON.parse(readFileSync(path.join(dir, "q-plan.json"), "utf8")).slice(0, 3);
  for (const f of readdirSync(dir).filter(f => /^q-.*\.json$/.test(f))) rmSync(path.join(dir, f));
  rmSync(path.join(dir, "plain.json"), { force: true });   // its notes name the questions that were just removed
  writeFileSync(path.join(dir, "q-plan.json"), JSON.stringify(qs));
};
const tiny = (limits = {}) => ({ questionCount: 3, domains: [planDomain], limits: { ...ai103.limits, minQuestions: 3, ...limits } });

test("limits.minQuestions and domains[].draw decide how small a bank may be", () => {
  const ok = buildFixture(tiny(), threeQuestions);
  assert.equal(ok.status, 0, ok.stderr);
  assert.doesNotMatch(ok.stderr, /need at least 51/);
  const bad = buildFixture(tiny({ minQuestions: 999 }), threeQuestions);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /999/);
});

test("a question whose type is not in types fails with its id", () => {
  const r = buildFixture({ ...tiny(), types: ["multi"] }, threeQuestions);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /PLAN-01: bad type single/);
});

test("parts.caseStudies false builds without case-studies.json", () => {
  let cases;
  const r = buildFixture({ parts: { ...ai103.parts, caseStudies: false } }, dir => rmSync(path.join(dir, "case-studies.json")),
    dir => { cases = JSON.parse(readFileSync(path.join(dir, "generated", "questions.json"), "utf8")).cases; });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(cases, []);
});

test("source.host other than the question's host fails with the question id", () => {
  const r = buildFixture({ ...tiny(), source: { ...ai103.source, host: "docs.example.com" } }, threeQuestions);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /PLAN-01: source must be a docs\.example\.com URL/);
});

test("an empty cards.sections does not read the decision tables or the README", () => {
  const spoil = dir => { writeFileSync(path.join(dir, "08-decision-tables.md"), "# Decision tables\n\nno tables here\n"); rmSync(path.join(dir, "README.md")); };
  assert.equal(buildFixture({}, spoil).status, 1);   // control: the spoiled files do break a build that reads them
  const r = buildFixture({ cards: { ...ai103.cards, sections: [] } }, spoil);
  assert.equal(r.status, 0, r.stderr);
});

test("stand-ins are printed in the build summary", () => {
  const r = buildFixture({ ...tiny(), standIns: { "hot area": "rows" } }, threeQuestions);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /hot area/);
});

test("validateExamConfig checks the build-side blocks", () => {
  const bad = f => validateExamConfig(f(structuredClone(ai103)), []).join("\n");
  assert.match(bad(c => { delete c.limits; return c; }), /limits/);
  assert.match(bad(c => { c.limits.minQuestions = 0; return c; }), /minQuestions/);
  assert.match(bad(c => { c.parts.labs = "yes"; return c; }), /parts\.labs/);
  assert.match(bad(c => { c.types = []; return c; }), /types/);
  assert.match(bad(c => { c.source.host = "https://x.com/"; return c; }), /source\.host/);
  assert.match(bad(c => { delete c.files.labs; return c; }), /files\.labs/);
  assert.match(bad(c => { c.domains[0].draw = -1; return c; }), /draw/);
  assert.match(bad(c => { c.cards.sections[0].id = ""; return c; }), /cards\.sections/);
  assert.match(bad(c => { c.cards.minLabs = "12"; return c; }), /minLabs/);
  assert.equal(bad(c => { c.parts.labs = false; delete c.files.labs; c.cards.sections = []; delete c.files.decisionTables; return c; }), "");
});

/* ---------- text-hash adapter and outline tracking (R14, R15) ---------- */

test("validateExamConfig checks source.adapter and the outline block", () => {
  const bad = f => validateExamConfig(f(structuredClone(ai103)), []).join("\n");
  assert.match(bad(c => { c.source.adapter = "none"; return c; }), /source\.adapter/);
  assert.match(bad(c => { delete c.outline; return c; }), /outline/);
  assert.match(bad(c => { c.outline.url = "http://x.test/guide"; return c; }), /outline\.url/);
  assert.match(bad(c => { c.outline.lastUpdated = "Oct 2026"; return c; }), /outline\.lastUpdated/);
  assert.equal(bad(c => { c.source.adapter = "text-hash"; return c; }), "");
});

test("a page-changes.json hash entry stamps only its question, and an outline entry sets outlineChanged", () => {
  let payload, source;
  const r = buildFixture(tiny(), dir => {
    threeQuestions(dir);
    source = JSON.parse(readFileSync(path.join(dir, "q-plan.json"), "utf8"))[0].source;
    writeFileSync(path.join(dir, "page-changes.json"), JSON.stringify({ [source]: { kind: "hash" }, [ai103.outline.url]: { was: "2026-10-31", now: "2026-11-05" } }));
  }, dir => { payload = JSON.parse(readFileSync(path.join(dir, "generated", "questions.json"), "utf8")); });
  assert.equal(r.status, 0, r.stderr);
  const all = [...payload.questions, ...payload.cases.flatMap(c => c.questions)];
  for (const q of all) {
    if (q.source === source) assert.deepEqual(q.sourceChanged, { kind: "hash" }, q.id);
    else assert.ok(!("sourceChanged" in q), q.id);
  }
  assert.deepEqual(payload.outlineChanged, { was: "2026-10-31", now: "2026-11-05" });
});

test("a malformed page-changes.json entry fails the build naming its url", () => {
  const r = buildFixture(tiny(), dir => { threeQuestions(dir); writeFileSync(path.join(dir, "page-changes.json"), JSON.stringify({ "https://x.test/p": { kind: "other" } })); });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /page-changes\.json: https:\/\/x\.test\/p/);
  noStack(r.stderr);
});

test("AI-103's payload has no outlineChanged and no hash entry", () => {
  const p = JSON.parse(readFileSync(path.join(ENGINE_ROOT, "exams", "ai103", "generated", "questions.json"), "utf8"));
  assert.ok(!("outlineChanged" in p));
  assert.ok([...p.questions, ...p.cases.flatMap(c => c.questions)].every(q => !q.sourceChanged || !("kind" in q.sourceChanged)));
});

/* ---------- Task 5: build-time substitution ---------- */

test("tokensFor ai103 gives today's storage keys, sync pattern and URLs", () => {
  const t = tokensFor(loadExam("ai103"));
  assert.equal(t.keyProgress, "ai103.progress.v1");
  assert.equal(t.keyExam, "ai103.exam.v1");
  assert.equal(t.keyPrefs, "ai103.prefs.v1");
  assert.equal(t.keySync, "ai103.sync.v1");
  assert.equal(t.syncRe, "^AI103(-[A-Z0-9]{4}){4}$");
  assert.equal(t.syncPlaceholder, "AI103-XXXX-XXXX-XXXX-XXXX");
  assert.equal(t.draw, "{ plan: 14, genai: 17, vision: 7, text: 7, info: 6 }");
  assert.deepEqual([t.manifestHref, t.swHref, t.pagePath, t.passMark], ["/manifest.webmanifest", "/sw.js", "/quiz", "70"]);
});

test("substitute replaces every token and throws on an unknown or unreplaced one", () => {
  const exam = loadExam("ai103");
  const out = substitute(TOKENS.map(k => `{{${k}}}`).join("|"), exam);
  assert.doesNotMatch(out, /\{\{/);
  assert.equal(out.split("|").length, TOKENS.length);
  assert.ok(out.startsWith("ai103|AI-103 Study Desk|AI-103|"));
  assert.throws(() => substitute("a {{nope}} b", exam), /nope/);
  assert.equal(substitute("const o = { a: { b: 1 } };", exam), "const o = { a: { b: 1 } };", "plain braces are left alone");
});

test("a non-null accent emits a :root override and null emits none", () => {
  const exam = loadExam("ai103");
  assert.equal(tokensFor(exam).accentCss, "");
  const css = tokensFor({ ...exam, accent: "#8a5cf6" }).accentCss;
  assert.match(css, /^:root/);
  assert.match(css, /--primary:#8a5cf6/);
  assert.match(validateExamConfig({ ...ai103, accent: "red;}body{x" }, []).join("\n"), /accent/);
});

test("the substituted template for ai103 has no {{ left, and texts is required", () => {
  const tpl = readFileSync(path.join(ENGINE_ROOT, "engine", "quiz.template.html"), "utf8");
  assert.ok(tpl.includes("{{keyProgress}}"), "the template uses tokens");
  assert.ok(!substitute(tpl, loadExam("ai103")).includes("{{"), "no token left");
  const other = { ...loadExam("ai103"), id: "cb100", name: "CB-100 Prep Desk", shortName: "CB-100", prefix: "CB100", examMinutes: 90, questionCount: 40,
    domains: [{ id: "core", label: "Core", draw: 25, chapters: ["02-core.md"] }, { id: "ops", label: "Ops", draw: 15, chapters: ["03-ops.md"] }],
    source: { host: "docs.contoso.test", searchUrl: "https://docs.contoso.test/search?q=", label: "Contoso", adapter: "none" },
    texts: { outlineDate: "May 2027", fullTitle: "Cloud Basics", coachTitle: "Cloud Basics Associate" } };
  const page = substitute(tpl, other);
  // Still fixed on purpose (task 5 report): "no Azure background", the 11-labs.md / 12-exam-day.md links, "Study Desk".
  for (const gone of ["AI-103", "AI103", "ai103", "141", "14 / 17"]) assert.ok(!page.includes(gone), `${gone} left in the page`);
  assert.ok(!/microsoft/i.test(page), "Microsoft left in the page");
  for (const want of ["25 / 15", "SECS_PER_QUESTION", "CONTOSO SOURCE: ", "/^CB100(-[A-Z0-9]{4}){4}$/"]) assert.ok(page.includes(want), want);
  assert.match(validateExamConfig({ ...ai103, name: "Pay $5" }, []).join("\n"), /name may not contain/);
  assert.match(validateExamConfig({ ...ai103, name: "a\\b" }, []).join("\n"), /name may not contain/, "a backslash fails at load");
  assert.throws(() => tokensFor({ ...other, texts: { ...other.texts, fullTitle: "a\\b" } }), /fullTitle/, "a backslash fails at build");
  assert.match(validateExamConfig({ ...ai103, texts: { ...ai103.texts, coachTitle: "It's" } }, []).join("\n"), /texts\.coachTitle may not contain/);
  const { texts, ...noTexts } = ai103;
  assert.match(validateExamConfig(noTexts, [noTexts]).join("\n"), /texts/);
  assert.match(validateExamConfig({ ...ai103, texts: { ...ai103.texts, fullTitle: "" } }, []).join("\n"), /texts\.fullTitle/);
});

test("the Worker's literal prefix and redirect lists match the exam.json files", async () => {
  const { EXAM_PREFIXES, REDIRECT_BASES } = await import("./worker.mjs");
  const all = listExamIds().map(id => loadExam(id));
  assert.deepEqual([...EXAM_PREFIXES], all.map(e => e.prefix).sort());
  assert.deepEqual([...REDIRECT_BASES], publishedExams().filter(e => e.urlBase !== "/").map(e => e.urlBase).sort());
});

test("the Worker accepts only known prefixes, keeps the payload shape, and redirects each published base", async () => {
  const { default: worker, REDIRECT_BASES } = await import("./worker.mjs");
  const env = { ASSETS: { fetch: async () => new Response("asset") }, DB: {
    prepare: sql => ({ bind: () => ({ first: async () => null, all: async () => ({ results: [] }), run: async () => ({ meta: { changes: 1 } }) }) }),
    batch: async st => st.map(() => ({ meta: { changes: 1 } })) } };
  const get = code => worker.fetch(new Request("https://x.test/api/progress", { headers: { authorization: "Bearer " + code } }), env);
  assert.equal((await get("AI103-ABCD-EFGH-JKLM-NPQR")).status, 404, "an AI103 code passes validation");
  assert.equal((await get("ZZZZ-ABCD-EFGH-JKLM-NPQR")).status, 400, "an unknown prefix is refused");
  const payload = { v: 1, questions: {}, cases: {}, cards: {}, exams: [] };
  const put = await worker.fetch(new Request("https://x.test/api/progress", { method: "PUT", headers: { authorization: "Bearer AI103-ABCD-EFGH-JKLM-NPQR" }, body: JSON.stringify(payload) }), env);
  assert.equal(put.status, 200, "a payload with no exam field is accepted");
  // no non-root exam is published yet: exercise the redirect with a temporary entry
  REDIRECT_BASES.push("/other/");
  try {
    const r = await worker.fetch(new Request("https://x.test/other/?a=1"), env);
    assert.equal(r.status, 302);
    assert.equal(r.headers.get("location"), "https://x.test/other/quiz?a=1");
  } finally { REDIRECT_BASES.pop(); }
  assert.equal((await worker.fetch(new Request("https://x.test/other/"), env)).status, 200, "an unlisted base falls through to assets");
});

/* ---------- Task 7: per-exam PWA files ---------- */

// Loads the published exams of a fixture root in a child process and renders each exam's worker and manifest.
const renderAll = root => JSON.parse(spawnSync(process.execPath, ["--input-type=module", "-e",
  `import { publishedExams } from ${JSON.stringify(pathToFileURL(path.join(ENGINE_ROOT, "engine", "exam.mjs")).href)};
   import { renderSw, renderManifest } from ${JSON.stringify(pathToFileURL(path.join(ENGINE_ROOT, "engine", "pwa.mjs")).href)};
   const all = publishedExams(); const out = {};
   for (const e of all) out[e.id] = { sw: renderSw(e, all), manifest: renderManifest(e) };
   console.log(JSON.stringify(out));`],
  { cwd: root, env: { ...process.env, EXAM_ROOT: root }, encoding: "utf8", maxBuffer: 1 << 24 }).stdout);
// Runs a worker's activate handler against a fake Cache Storage and returns the cache names it deleted.
const activateDeletes = async (sw, names) => {
  const deleted = []; let handler;
  vm.runInContext(sw, vm.createContext({
    self: { addEventListener: (t, fn) => { if (t === "activate") handler = fn; }, clients: { claim: async () => {} } },
    caches: { keys: async () => names, delete: async k => { deleted.push(k); } },
  }));
  let done; handler({ waitUntil: p => { done = p; } }); await done;
  return deleted;
};

test("renderSw for ai103 alone keeps ai103-v2 and has no ignore rule; renderManifest equals the captured manifest", async () => {
  const { renderSw, renderManifest } = await import("./pwa.mjs");
  const exam = loadExam("ai103"), sw = renderSw(exam, publishedExams());
  assert.match(sw, /const CACHE = "ai103-v2";/);
  assert.doesNotMatch(sw, /\{\{|some\(/, "no leftover token and no ignore rule");
  assert.ok(sw.includes('k.startsWith("ai103-") && k !== CACHE'), "activate is scoped to its own exam");
  assert.deepEqual(renderManifest(exam), JSON.parse(readFileSync(path.join(ENGINE_ROOT, "engine", "fixtures", "ai103-manifest.json"), "utf8")));
});

test("a second published exam gets its own scope and cache, ai103 ignores its base, and neither worker deletes the other's cache", async () => {
  const root = makeFixtureRoot("ai200", { urlBase: "/ai200/", prefix: "AI200X" });
  try {
    addExam(root, ai103);   // the fixture root holds ai200; ai103 joins it so both are published
    const out = renderAll(root);
    assert.match(out.ai103.sw, /const CACHE = "ai103-v2";/);
    assert.ok(out.ai103.sw.includes('["/ai200/"].some(b => url.pathname.startsWith(b))'), "ai103 ignores /ai200/");
    assert.match(out.ai200.sw, /const CACHE = "ai200-v1";/);
    assert.doesNotMatch(out.ai200.sw, /\.some\(/, "the root exam is not a base inside /ai200/");
    assert.equal(out.ai200.manifest.scope, "/ai200/");
    assert.equal(out.ai200.manifest.id, "/ai200/quiz");
    assert.equal(out.ai200.manifest.start_url, "/ai200/quiz#progress");
    assert.ok(out.ai200.manifest.shortcuts.every(s => s.url.startsWith("/ai200/quiz#") && s.icons[0].src === "/ai200/icon-192.png"));
    assert.ok(out.ai200.sw.includes('"/ai200/icon.svg"') && out.ai200.sw.includes('const PAGE = "/ai200/quiz";'));
    const names = ["ai103-v1", "ai103-v2", "ai200-v1", "ai200-v2", "other-v1"];
    assert.deepEqual(await activateDeletes(out.ai103.sw, names), ["ai103-v1"]);
    assert.deepEqual(await activateDeletes(out.ai200.sw, names), ["ai200-v2"]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a published exam ignores a sibling base but never an ancestor base", async () => {
  const { renderSw } = await import("./pwa.mjs");
  const ai200 = { id: "ai200", urlBase: "/ai200/" };
  const sw = renderSw(ai200, [{ id: "ai103", urlBase: "/" }, ai200, { id: "gh300", urlBase: "/gh300/" }]);
  assert.ok(sw.includes('["/gh300/"].some(b => url.pathname.startsWith(b))'), "a sibling exam's base is ignored");
  assert.doesNotMatch(sw, /"\/"/, "the root base is an ancestor: ignoring it would switch this worker off");
  assert.ok(sw.includes('const PAGE = "/ai200/quiz";'), "the worker still caches its own page");
});

test("a manifest does not advertise case studies when the exam has none", async () => {
  const { renderManifestText } = await import("./pwa.mjs");
  assert.match(renderManifestText(loadExam("ai103")), /case studies/);
  assert.doesNotMatch(renderManifestText(loadExam("ai200")), /case studies/);
});

// ---- Task 10: more code languages ----
const codeErr = (lang, code) => validateCode({ id: "Q9", lang, code });
const GOOD_CODE = {
  json: '{"a": [1, 2], "b": "x"}',
  yaml: 'name: demo\nnote: "a: b"\ndesc: don\'t panic\nitems:\n  - [1, 2]\nrun: |\n  echo "it\'s ("\n# done',
  kql: '// recent errors\nTraces\n| where Message contains "failed (retry"\n| summarize count() by bin(Timestamp, 1h)',
  sql: `-- it's a comment\nSELECT "O'Brien" AS name, 'it''s' AS x\nFROM t WHERE (a = 1)`,
  dockerfile: '# base image\nFROM python:3.12\nENV A="b c"\nRUN pip install "x[y]" \\n  && echo ok\nCMD ["python", "app.py"]',
};
const BAD_CODE = {
  json: "{a: 1}",
  yaml: "items:\n\t- a",
  kql: "Traces\n| where (a == 1",
  sql: "SELECT 'oops FROM t",
  dockerfile: "",
};

test("CODE_LANGS is the exact list", () => {
  assert.deepEqual(CODE_LANGS, ["python", "json", "xml", "yaml", "kql", "sql", "dockerfile"]);
});

for (const lang of Object.keys(GOOD_CODE)) {
  test(`validateCode ${lang}: good sample passes, bad sample names the id and language`, () => {
    assert.deepEqual(codeErr(lang, GOOD_CODE[lang]), []);
    const errs = codeErr(lang, BAD_CODE[lang]);
    assert.ok(errs.length >= 1, "bad sample is rejected");
    assert.ok(errs.every(e => e.startsWith("Q9") && e.includes(lang)), errs.join());
  });
}

test("validateCode: more bad shapes for the new languages", () => {
  assert.match(codeErr("dockerfile", "FROM x\n\tRUN y").join(), /tab/);
  assert.match(codeErr("yaml", "a: [1, 2").join(), /unbalanced/);
  assert.match(codeErr("sql", "SELECT (1))").join(), /unbalanced/);
  assert.match(codeErr("kql", "T | where a == \"x").join(), /unterminated/);
  assert.match(codeErr("sql", "  ").join(), /non-empty/);
});

/* ---------- Task 11: lab cost and cleanup (R13) ---------- */

const labMd = extra => `# Labs\n\n## Lab 1 — Deploy a model (domain 1)\n\n**Exam link:** deployment types.\n${extra}\n`;
const labCfg = requireCostCleanup => ({ cards: { minLabs: 0 }, requireCostCleanup });

test("parseLabs reads Cost and Cleanup lines and leaves the keys out when absent", () => {
  const { labs, errors } = parseLabs(labMd("\n**Cost:** about $2 of tokens\n\n**Cleanup:** delete the resource group\n"), labCfg(false));
  assert.deepEqual(errors, []);
  assert.equal(labs[0].cost, "about $2 of tokens");
  assert.equal(labs[0].cleanup, "delete the resource group");
  const bare = parseLabs(labMd(""), labCfg(false));
  assert.deepEqual(bare.errors, []);
  assert.ok(!("cost" in bare.labs[0]) && !("cleanup" in bare.labs[0]), "no empty keys");
});

test("requireCostCleanup makes a lab missing either line an error naming the lab", () => {
  const onlyCost = parseLabs(labMd("\n**Cost:** free\n"), labCfg(true));
  assert.match(onlyCost.errors.join(), /lab 1 has no cleanup/);
  assert.doesNotMatch(onlyCost.errors.join(), /no cost/);
  assert.match(parseLabs(labMd(""), labCfg(true)).errors.join(), /lab 1 has no cost/);
  assert.deepEqual(parseLabs(labMd("\n**Cost:** free\n\n**Cleanup:** none\n"), labCfg(true)).errors, []);
});

test("requireCostCleanup true fails the build naming the lab, and must be a boolean", () => {
  const r = buildFixture({ requireCostCleanup: true });   // ai103's labs have neither line
  assert.equal(r.status, 1);
  assert.match(r.stderr, /VALIDATION FAILED/);
  assert.match(r.stderr, /lab 1 has no cost/);
  assert.match(validateExamConfig({ ...ai103, requireCostCleanup: "yes" }, []).join("\n"), /requireCostCleanup/);
  assert.equal(ai103.requireCostCleanup, false);
});

/* ---------- Task 13: per-exam coverage (R16) ---------- */

// A chapter-01 checklist with two bullets; "zebra quokka" is touched by 2 questions, "walrus pelican" by 3.
const bulletMd = "# Skills\n\n### 1.1 Things\n- [ ] Tune zebra quokka\n- [ ] Rotate walrus pelican\n";
const bq = (id, stem) => ({ id, domain: "d", skill: "s", type: "single", stem, options: ["a", "b"], answer: 0, explanation: "x" });
const bulletData = { domains: [], cases: [], questions: [
  bq("Q1", "zebra quokka one"), bq("Q2", "zebra quokka two"),
  bq("Q3", "walrus pelican one"), bq("Q4", "walrus pelican two"), bq("Q5", "walrus pelican three")] };
const bulletRun = (args, over = {}, { files = true } = {}) => withRoot(root => {
  const dir = path.join(root, "exams", "bul");
  rmSync(path.join(dir, "01-exam-blueprint.md"));
  writeFileSync(path.join(dir, "01-skills.md"), bulletMd);   // chapter 1 under a name the engine must not assume
  if (files) writeFileSync(path.join(dir, "generated", "questions.json"), JSON.stringify(bulletData));
  else rmSync(path.join(dir, "generated", "questions.json"));
  return runEngine("bullet-coverage.mjs", ["--exam", "bul", ...args], root);
}, "bul", over);

test("bullet-coverage lists a bullet touched by fewer questions than minPerBullet, never one at the minimum, and exits 0", () => {
  const r = bulletRun([]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Tune zebra quokka/);
  assert.doesNotMatch(r.stdout, /Rotate walrus pelican/);
  assert.match(r.stdout, /2 official bullets; 1 touched by fewer than 3/);
});

test("bullet-coverage takes its minimum from limits.minPerBullet and an N argument overrides it", () => {
  const cfg = { limits: { ...ai103.limits, minPerBullet: 2 } };
  assert.doesNotMatch(bulletRun([], cfg).stdout, /Tune zebra quokka/);
  const strict = bulletRun(["4"]);
  assert.match(strict.stdout, /Tune zebra quokka/);
  assert.match(strict.stdout, /Rotate walrus pelican/);
  assert.equal(strict.status, 0);
  assert.doesNotMatch(bulletRun(["2"]).stdout, /Tune zebra quokka/);
});

test("bullet-coverage without a built questions.json says so and still exits 0", () => {
  const r = bulletRun([], {}, { files: false });
  assert.equal(r.status, 0);
  assert.match(r.stdout + r.stderr, /questions\.json/);
  noStack(r.stdout + r.stderr);
});

test("exam-alignment flags a question type the exam's types list leaves out", () => {
  const run = types => withRoot(root => runEngine("exam-alignment.mjs", ["--exam", "al"], root), "al", { types });
  const ok = run(ai103.types);
  assert.equal(ok.status, 0, ok.stdout);
  const bad = run(["single", "multi", "rows"]);   // the bank has order questions
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /type "order" is not in this exam's types/);
});

/* ---------- Task 14: draft AI-200 scaffold ---------- */

test("validateExamConfig: an exam id is lower-case letters and digits only", () => {
  for (const id of ["my-exam", "My", "a_b", "a b"]) assert.match(validateExamConfig({ ...ai103, id }, []).join(" "), /id "[^"]*" must be/, id);
  assert.deepEqual(validateExamConfig({ ...ai103, id: "ai103" }, []), []);
  assert.equal(validateExamConfig({ ...ai103, questionCountNote: 5 }, []).filter(e => /questionCountNote/.test(e)).length, 1);
});

test("the Worker's literal prefix list includes AI200", async () => {
  const { EXAM_PREFIXES, REDIRECT_BASES } = await import("./worker.mjs");
  assert.ok(EXAM_PREFIXES.includes("AI200"));
  assert.ok(!REDIRECT_BASES.includes("/ai200/"), "a draft exam is not redirected");
});

test("the draft ai200 exam is unpublished, unconfirmed, and ai103's worker has no rule for its base", async () => {
  const { renderSw } = await import("./pwa.mjs");
  const e = loadExam("ai200");
  assert.equal(e.draft, true);
  assert.equal(e.questionCountNote, "unconfirmed");
  assert.equal(e.siteDir, path.join(ENGINE_ROOT, ".draft", "ai200"));
  const sw = renderSw(loadExam("ai103"), publishedExams());
  assert.doesNotMatch(sw, /ai200/);
  assert.doesNotMatch(sw, /some\(/);
});

test("building the draft ai200 writes only under .draft/ai200 and never touches site/", () => {
  const draft = path.join(ENGINE_ROOT, ".draft", "ai200"), gen = path.join(ENGINE_ROOT, "exams", "ai200", "generated");
  const list = dir => existsSync(dir) ? readdirSync(dir, { recursive: true }).sort() : [];
  const before = list(path.join(ENGINE_ROOT, "site"));
  rmSync(draft, { recursive: true, force: true });
  try {
    const r = runEngine("build-quiz.mjs", ["--exam", "ai200"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    for (const f of ["quiz.html", "sw.js", "manifest.webmanifest", "icon.svg", "icon-192.png"]) assert.ok(existsSync(path.join(draft, f)), f);
    assert.match(readFileSync(path.join(draft, "sw.js"), "utf8"), /const CACHE = "ai200-v1";/);
    const m = JSON.parse(readFileSync(path.join(draft, "manifest.webmanifest"), "utf8"));
    assert.equal(m.scope, "/ai200/");
    assert.equal(m.start_url, "/ai200/quiz#progress");
    assert.ok(!existsSync(path.join(ENGINE_ROOT, "site", "ai200")), "no site/ai200");
    assert.deepEqual(list(path.join(ENGINE_ROOT, "site")), before, "site/ is unchanged");
  } finally { rmSync(draft, { recursive: true, force: true }); rmSync(gen, { recursive: true, force: true }); }
});

/* ---------- final review fixes ---------- */

test("the committed site/sw.js is what renderSw renders now for ai103 (rebuild ai103 after publishing another exam)", async () => {
  const { renderSw } = await import("./pwa.mjs");
  const lf = s => s.replace(/\r\n/g, "\n");
  assert.equal(lf(readFileSync(path.join(ENGINE_ROOT, "site", "sw.js"), "utf8")), lf(renderSw(loadExam("ai103"), publishedExams())));
});

test("length-bias runs on an exam with parts.caseStudies false and no case-studies.json", () => {
  const r = withRoot(root => {
    rmSync(path.join(root, "exams", "lb", "case-studies.json"));
    return runEngine("length-bias.mjs", ["--exam", "lb"], root);
  }, "lb", { parts: { ...ai103.parts, caseStudies: false } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /single-answer questions/);
  noStack(r.stderr);
  const draft = runEngine("length-bias.mjs", ["--exam", "ai200"]);
  assert.doesNotMatch(draft.stderr, /ENOENT/);
});

test("similarity accepts --exam anywhere and still reads its two paths", () => {
  withRoot(root => {
    const stems = path.join(root, "stems.txt"), data = path.join(root, "data.json");
    writeFileSync(stems, "== stems ==\n1. which service should you pick to host the model\n");
    writeFileSync(data, JSON.stringify({ questions: [{ id: "Q1", stem: "which service should you pick to host the model" }], cases: [] }));
    for (const args of [["--exam", "ai200", stems, data], [stems, data, "--exam", "ai200"]]) {
      const r = runEngine("similarity.mjs", args, root);
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /source stems: 1/);
      assert.match(r.stdout, /Q1/);
    }
  }, "sim");
});

test("generated markdown names the exam by shortName and source.label, and ai103's stay as they were", () => {
  let bank, cases;
  const r = buildFixture({ shortName: "ZZ-9", source: { ...ai103.source, label: "Zed" } }, () => {},
    dir => { bank = readFileSync(path.join(dir, "generated", "question-bank.md"), "utf8"); cases = readFileSync(path.join(dir, "generated", "case-studies.md"), "utf8"); });
  assert.equal(r.status, 0, r.stderr);
  assert.match(bank, /^# ZZ-9 question bank\r?\n/);
  assert.match(bank, /\[Zed source\]\(/);
  assert.doesNotMatch(bank, /AI-103|Microsoft source/);
  assert.match(cases, /^# ZZ-9 case studies\r?\n/);
  assert.match(cases, /\[Zed source\]\(/);
});

test("validateExamConfig: pass mark in (0, 100], a whole question count, and draws that add up to it", () => {
  const errs = f => validateExamConfig(f(structuredClone(ai103)), []).join("\n");
  assert.match(errs(c => { c.passMarkPercent = 101; return c; }), /passMarkPercent/);
  assert.match(errs(c => { c.passMarkPercent = 0; return c; }), /passMarkPercent/);
  assert.equal(errs(c => { c.passMarkPercent = 100; return c; }), "");
  assert.match(errs(c => { c.questionCount = 50.5; return c; }), /questionCount must be a whole number/);
  assert.match(errs(c => { c.questionCount = 50; return c; }), /draw adds up to 51, not questionCount 50/);
  assert.equal(errs(c => { c.domains.forEach(d => delete d.draw); return c; }), "", "no draws, nothing to add up");
  assert.deepEqual(validateExamConfig(loadExam("ai200"), []), [], "the ai200 scaffold satisfies it");
});

test("audit and verify-sources on an unbuilt exam say to build first, exit 1, no stack trace", () => {
  for (const script of ["audit.mjs", "verify-sources.mjs"]) {
    const r = withRoot(root => {
      rmSync(path.join(root, "exams", "nb", "generated"), { recursive: true, force: true });
      return runEngine(script, ["--exam", "nb"], root);
    }, "nb");
    assert.equal(r.status, 1, script);
    assert.match(r.stderr, /build first: node engine\/build-quiz\.mjs --exam nb/);
    noStack(r.stderr);
  }
});
