// Run after a build: node --test practice/app.test.mjs
// Loads the script inlined in quiz.html into node:vm with a stubbed DOM and localStorage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";
import { parseCards } from "./cards.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const html = readFileSync(path.join(dir, "quiz.html"), "utf8");
const start = html.indexOf("<script>", html.indexOf("</style>")) + "<script>".length;
const script = html.slice(start, html.lastIndexOf("</script>"));

const stubEl = () => ({
  dataset: {}, style: {}, textContent: "", innerHTML: "", hidden: false, open: false,
  listeners: {},
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
  setAttribute() {}, removeAttribute() {}, focus() {}, select() {},
  getBoundingClientRect: () => ({ top: 0, bottom: 0 }), scrollIntoView() {}, close() {}, showModal() {},
});

/* A fresh app per test. `store` seeds localStorage; `run` evaluates inside the app's scope. */
function load(store = {}) {
  const data = new Map(Object.entries(store));
  const els = new Map();
  const docListeners = {};
  const document = {
    documentElement: { dataset: {} },
    querySelector: sel => {
      if (sel === "dialog[open]") return null;
      if (!els.has(sel)) els.set(sel, stubEl());
      return els.get(sel);
    },
    querySelectorAll: () => [],
    addEventListener(type, fn) { (docListeners[type] ??= []).push(fn); },
    hidden: false,
    activeElement: null,
  };
  const sandbox = {
    document,
    localStorage: {
      getItem: k => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: k => data.delete(k),
    },
    navigator: {},
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    console, Blob: class {}, URL: { createObjectURL: () => "", revokeObjectURL() {} },
  };
  sandbox.window = { addEventListener() {}, scrollTo() {}, innerHeight: 800, isSecureContext: true };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(script, ctx);
  return {
    run: expr => vm.runInContext(expr, ctx),
    // Values cross the vm boundary with foreign prototypes; JSON gives plain objects for deepEqual.
    json: expr => JSON.parse(vm.runInContext(`JSON.stringify(${expr})`, ctx)),
    store: data,
    html: () => document.querySelector("#app").innerHTML,
    // A real keydown through the app's listeners; returns whether the default was prevented.
    key(key, target = null, mods = {}) {
      let prevented = false;
      const e = { key, target, ...mods, preventDefault() { prevented = true; } };
      for (const fn of docListeners.keydown ?? []) fn(e);
      return prevented;
    },
    // A real click through the #app listener, for an element with the given data attributes.
    async click(dataset) {
      const el = { dataset, disabled: false };
      for (const fn of document.querySelector("#app").listeners.click ?? []) {
        await fn({ target: { closest: () => el }, detail: 0 });
      }
    },
  };
}

test("harness boots the app on the Progress view", () => {
  const app = load();
  assert.equal(app.run("S.mode"), "progress");
  assert.match(app.html(), /Domain readiness/);
});

/* ---------- recall cards ---------- */

test("cards come from every section of the decision tables, with the right shapes", () => {
  const app = load();
  const cards = app.json("CARDS");
  const sections = app.json("CARD_SECTIONS");
  assert.equal(sections.length, 11);
  for (const s of sections) assert.ok(s.count > 0, s.id);
  assert.ok(cards.some(c => c.section === "s1" && /429 Too Many Requests/.test(c.front) && /Retry-After/.test(c.back)), "master row");
  assert.ok(cards.some(c => c.section === "s4" && /uploaded files/.test(c.front) && c.back === "Tool: File Search · Who executes: service"), "three-column row");
  assert.ok(cards.some(c => c.section === "s10" && c.front === "pass score" && /700/.test(c.back)), "numbers are flipped");
  assert.ok(!cards.some(c => /\*\(legacy/.test(c.front + c.back)), "legacy row skipped");
  assert.ok(cards.some(c => c.section === "naming" && /Azure AI Studio/.test(c.front)), "naming table");
  assert.equal(new Set(cards.map(c => c.id)).size, cards.length);
});

const table = rows => ["| A | B |", "|---|---|", ...rows].join("\n");
const allSections = Array.from({ length: 10 }, (_, i) => `## ${i + 1}. Sec\n\n${table([`| front ${i} | back |`])}\n`).join("\n");
const naming = `## Naming you must know\n\n${table(["| old | new |"])}\n`;

test("parseCards reports a missing heading, a duplicate row, and an empty cell", () => {
  assert.deepEqual(parseCards(allSections, naming).errors, []);
  assert.match(parseCards(allSections, "# no table").errors.join(), /Naming you must know/);
  assert.match(parseCards(allSections.replace("## 3. Sec", "## Three"), naming).errors.join(), /## 3\. /);
  assert.match(parseCards(allSections.replace("| front 1 | back |", "| same | a |\n| same | b |"), naming).errors.join(), /duplicate/);
  assert.match(parseCards(allSections.replace("| front 1 | back |", "| front 1 |  |"), naming).errors.join(), /empty cell|no cards/);
});

const DAY = 86400000;
function seedCards(app, list) {
  app.run(`saved.cards = ${JSON.stringify(Object.fromEntries(list))}`);
}

test("a session deals due cards first, most-missed then id, then new, capped at 20", () => {
  const app = load();
  const ids = app.json("CARDS.map(c => c.id)").sort();
  const past = Date.now() - DAY;
  seedCards(app, [
    [ids[2], { box: 0, due: past, attempts: 2, wrongs: 1, lastAnswered: 1 }],
    [ids[1], { box: 0, due: past, attempts: 2, wrongs: 1, lastAnswered: 1 }],
    [ids[0], { box: 0, due: past, attempts: 3, wrongs: 3, lastAnswered: 1 }],
    [ids[3], { box: 3, due: Date.now() + 5 * DAY, attempts: 3, wrongs: 0, lastAnswered: 1 }],
  ]);
  app.run("startRecall('all')");
  const queue = app.json("S.recall.queue.map(c => c.id)");
  assert.equal(queue.length, 20);
  assert.deepEqual(queue.slice(0, 3), [ids[0], ids[1], ids[2]]);
  assert.ok(!queue.includes(ids[3]), "future card held back");
  app.run("startRecall('all', true)");
  assert.equal(app.run("S.recall.queue.length"), 3, "due-only draw has no new cards");
});

test("grading follows the Drill schedule and a miss requeues exactly once", () => {
  const app = load();
  const id = app.json("CARDS[0].id");
  app.run("S.recall = { queue: [CARDS[0], CARDS[1]], idx: 0, revealed: false, section: 'all', requeued: {}, firstTry: {}, finished: false }; S.mode = 'recall'");
  app.run("gradeCard(true)");
  assert.equal(app.run("S.recall.idx"), 0, "grading before reveal does nothing");

  app.run("revealCard(); gradeCard(false)");
  let rec = app.json(`saved.cards[${JSON.stringify(id)}]`);
  assert.equal(rec.box, 0);
  assert.equal(rec.wrongs, 1);
  assert.ok(rec.due <= Date.now());
  assert.equal(app.run("S.recall.queue.length"), 3);

  app.run("revealCard(); gradeCard(true)"); // second card
  app.run("revealCard(); gradeCard(false)"); // first card again, missed again
  assert.equal(app.run("S.recall.queue.length"), 3, "no second requeue");
  assert.equal(app.run("S.recall.finished"), true);
  assert.equal(app.json(`saved.cards[${JSON.stringify(id)}].wrongs`), 2);

  const summary = app.run("recallSummary()");
  assert.match(summary, /1 of 2 recalled on the first try/);
  assert.match(summary, /Missed on the first try/);

  app.run("S.recall = { queue: [CARDS[0]], idx: 0, revealed: true, section: 'all', requeued: {}, firstTry: {}, finished: false }");
  app.run("gradeCard(true)");
  rec = app.json(`saved.cards[${JSON.stringify(id)}]`);
  assert.equal(rec.box, 1);
  assert.ok(Math.abs(rec.due - Date.now()) <= DAY * 1.1 && rec.due > Date.now(), "due tomorrow");
});

test("progress without cards loads, bad card records are dropped, and data survives reload", () => {
  const old = { v: 1, questions: {}, cases: {} };
  const app = load({ "ai103.progress.v1": JSON.stringify(old) });
  assert.deepEqual(app.json("saved.cards"), {});

  const id = app.json("CARDS[0].id");
  const clean = app.json(`sanitizeProgress({ v: 1, questions: {}, cards: {
    ${JSON.stringify(id)}: { box: 99, due: 5, attempts: 2.5, wrongs: 9, lastAnswered: 3 },
    "s1-nope": { box: 1, due: 5, attempts: 1, wrongs: 0 },
    ${JSON.stringify(app.json("CARDS[1].id"))}: { box: 1, due: "soon", attempts: 1 }
  } })`);
  assert.deepEqual(clean.cards, { [id]: { box: 4, due: 5, attempts: 2, wrongs: 2, lastAnswered: 3 } });

  app.run("startRecall('all'); revealCard(); gradeCard(true)");
  const stored = app.store.get("ai103.progress.v1");
  const reloaded = load({ "ai103.progress.v1": stored });
  assert.equal(Object.keys(reloaded.json("saved.cards")).length, 1);
});

test("merge sums counts and takes the schedule from the newer record; reset clears cards", () => {
  const app = load();
  const [a, b] = app.json("CARDS.slice(0, 2).map(c => c.id)");
  const merged = app.json(`mergeProgress(
    { v: 1, questions: {}, cases: {}, exams: [], cards: { ${JSON.stringify(a)}: { box: 1, due: 10, attempts: 2, wrongs: 1, lastAnswered: 100 } } },
    { v: 1, questions: {}, cases: {}, exams: [], cards: {
      ${JSON.stringify(a)}: { box: 3, due: 20, attempts: 1, wrongs: 0, lastAnswered: 200 },
      ${JSON.stringify(b)}: { box: 2, due: 30, attempts: 1, wrongs: 0, lastAnswered: 50 } } })`);
  assert.deepEqual(merged.cards[a], { box: 3, due: 20, attempts: 3, wrongs: 1, lastAnswered: 200 });
  assert.equal(merged.cards[b].due, 30);

  app.run("startRecall('all'); revealCard(); gradeCard(true); resetAllProgress()");
  assert.deepEqual(app.json("saved.cards"), {});
  assert.equal(app.run("S.recall"), null);
});

test("cards leave readiness and Drill alone, and nextAction ranks them after due questions", () => {
  const app = load();
  const before = app.json("weightedReadiness()");
  const cardId = app.json("CARDS[0].id");
  seedCards(app, [[cardId, { box: 0, due: 1, attempts: 1, wrongs: 1, lastAnswered: 1 }]]);
  assert.deepEqual(app.json("weightedReadiness()"), before);
  assert.equal(app.run("drillDue().length"), 0);

  assert.equal(app.run("nextAction().mode"), "recall");
  assert.match(app.run("nextAction().label"), /^Start recall \(1\)$/);

  app.run("S.practice = { queue: [QUESTIONS[0]], idx: 0, picked: [], submitted: false, answers: {}, finished: false }");
  assert.equal(app.run("nextAction().mode"), "recall", "due cards beat unfinished practice");

  app.run("startRecall('all', true)");
  assert.match(app.run("nextAction().label"), /^Resume recall/);

  app.run("recordAnswer(QUESTIONS[0].id, [0], false)");
  assert.equal(app.run("nextAction().mode"), "drill", "due questions come first");
});

test("recall runs in memory with a banner when storage is blocked", () => {
  const app = load();
  app.run("localStorage.setItem = () => { throw new Error('blocked'); }");
  app.run("startRecall('all'); revealCard(); gradeCard(true)");
  assert.equal(app.run("storageOk"), false);
  assert.equal(app.run("S.recall.idx"), 1);
  assert.equal(Object.keys(app.json("saved.cards")).length, 1);
  assert.match(app.run("recallHome()"), /blocks local storage/);
});

test("space never scrolls the card view, and resuming announces the position", () => {
  const app = load();
  app.run("S.mode = 'recall'; startRecall('all'); revealCard()");
  app.run("var prevented = 0; recallKey({ key: ' ', target: null, preventDefault() { prevented++; } })");
  assert.equal(app.run("prevented"), 1, "space after reveal is prevented");
  assert.equal(app.run("S.recall.idx"), 0, "and does not grade");

  app.run("announce(''); S.recallAtHome = true; resumeRecall()");
  assert.equal(app.run("document.querySelector('#srStatus').textContent"), "Card 1 of 20.");
});

test("inlineMd converts three marks and shows raw HTML as text", () => {
  const app = load();
  assert.equal(app.run("inlineMd('**a** `b_c` *d*')"), "<strong>a</strong> <code>b_c</code> <em>d</em>");
  assert.equal(app.run("inlineMd('<img src=x onerror=y>')"), "&lt;img src=x onerror=y&gt;");
});

test("recall keys only act on the visible card", () => {
  const app = load();
  const key = k => `recallKey({ key: ${JSON.stringify(k)}, target: null, preventDefault() {} })`;
  app.run("S.mode = 'recall'; startRecall('all')");
  app.run(key("2"));
  assert.equal(app.run("S.recall.idx"), 0, "cannot grade before reveal");
  app.run(key(" "));
  assert.equal(app.run("S.recall.revealed"), true);

  app.run("S.recallAtHome = true");
  app.run(key("2"));
  assert.equal(app.run("S.recall.idx"), 0, "cannot grade a hidden card from Recall home");

  app.run("S.recallAtHome = false; recallKey({ key: 'Enter', target: { tagName: 'BUTTON' }, preventDefault() {} })");
  assert.equal(app.run("S.recall.idx"), 0, "Enter on a button leaves it to the button");
  app.run(key("2"));
  assert.equal(app.run("S.recall.idx"), 1);
});

/* ---------- exam history and review ---------- */

function startExamWith(app, answers = {}) {
  app.run("startExam()");
  for (const [i, kind] of Object.entries(answers)) {
    app.run(`(() => {
      const q = S.exam.queue[${i}];
      S.exam.picks[q.id] = ${kind === "right"} ? q.answer.slice() : [(q.answer[0] + 1) % q.options.length];
    })()`);
  }
}

test("finishing records one attempt with per-domain scores and missed ids", () => {
  const app = load();
  startExamWith(app, { 0: "right", 1: "wrong" });
  app.run("finishExam()");
  const list = app.json("saved.exams");
  assert.equal(list.length, 1);
  const e = list[0];
  assert.equal(e.total, 51);
  assert.equal(e.correct, 1);
  assert.equal(e.answered, 2);
  assert.equal(e.missed.length, 50);
  assert.equal(e.expiredAway, false);
  const sums = Object.values(e.domains).reduce((n, [c, t]) => [n[0] + c, n[1] + t], [0, 0]);
  assert.deepEqual(sums, [1, 51]);
  assert.deepEqual(e.domains.plan.slice(1), [14]);

  app.run("finishExam()");
  assert.equal(app.run("saved.exams.length"), 1, "a second finish adds nothing");
  assert.match(app.run("examResults(S.exam)"), /Past attempts[\s\S]*1 attempt ·/, "results panel includes this attempt");
});

test("abandoning adds nothing, and an exam expired while away is marked", async () => {
  const app = load();
  startExamWith(app);
  app.run("ask = async () => true");
  await app.run("abandonExam()");
  assert.equal(app.run("saved.exams.length"), 0);
  startExamWith(app);
  app.run("finishExam({ expiredAway: true })");
  assert.equal(app.run("saved.exams[0].expiredAway"), true);
  assert.match(app.run("examHistoryPanel()"), /time expired/);
});

test("history keeps the newest 20", () => {
  const app = load();
  startExamWith(app);
  app.run("S.exam.finished = true; for (let i = 0; i < 25; i++) { recordExam(); saved.exams[saved.exams.length - 1].at = i; }");
  assert.equal(app.run("saved.exams.length"), 20);
  assert.equal(app.run("saved.exams[0].at"), 5, "the oldest are the ones dropped");
});

test("sanitize keeps valid attempts and tolerates hostile ones", () => {
  const app = load();
  const q = app.json("QUESTIONS[0].id");
  const clean = app.json(`sanitizeProgress({ v: 1, questions: {}, exams: [
    null, "x", 7,
    { at: 1e300, total: 51, correct: 1 },
    { at: 5, total: 0, correct: 0 },
    { at: 5, total: 51, correct: 52 },
    { at: 9, total: 51, correct: 10, answered: "lots", domains: null, missed: "no" },
    { at: 3, total: 10, correct: 7, answered: 99, expiredAway: 1,
      domains: { plan: [1, 2], genai: [3, 0], nope: [1, 1], text: "bad", vision: [5, 2] },
      missed: [${JSON.stringify(q)}, "GONE-1"] }
  ] })`);
  assert.deepEqual(clean.exams, [
    { at: 3, correct: 7, total: 10, answered: 10, domains: { plan: [1, 2] }, missed: [q], expiredAway: true },
    { at: 9, correct: 10, total: 51, answered: 0, domains: {}, missed: [], expiredAway: false },
  ]);
  assert.deepEqual(app.json("sanitizeProgress({ v: 1, questions: {} }).exams"), []);
  assert.deepEqual(app.json("sanitizeProgress({ v: 1, questions: {}, exams: 'x' }).exams"), []);
  // A bad list must never cost the learner the rest of their progress.
  const stored = load({ "ai103.progress.v1": JSON.stringify({ v: 1, questions: {}, cases: {}, exams: [null, { at: "x" }] }) });
  assert.deepEqual(stored.json("saved.exams"), []);
});

test("merge unions attempts without doubling, and reset clears them", () => {
  const app = load();
  const a = { at: 1, correct: 5, total: 51, answered: 51, domains: {}, missed: [], expiredAway: false };
  const b = { ...a, at: 2 };
  const merged = app.json(`mergeProgress(
    { v: 1, questions: {}, cases: {}, cards: {}, exams: ${JSON.stringify([a, b])} },
    { v: 1, questions: {}, cases: {}, cards: {}, exams: ${JSON.stringify([{ ...b }, { ...a, at: 3 }])} })`);
  assert.deepEqual(merged.exams.map(e => e.at), [1, 2, 3]);
  app.run(`saved.exams = ${JSON.stringify([a])}; resetAllProgress()`);
  assert.deepEqual(app.json("saved.exams"), []);
});

test("the history panel shows rows, totals and the no-prediction footer", () => {
  const app = load();
  assert.match(app.run("examHistoryPanel()"), /Finish a simulation/);
  assert.doesNotMatch(app.run("examHistoryPanel()"), /Best|prediction/);
  assert.doesNotMatch(app.run("progressView()"), /Past attempts/);
  assert.match(app.run("examHome()"), /Past attempts/);

  const q = app.json("QUESTIONS[0].id");
  const at = i => new Date(2026, 0, i + 1, 9).getTime();
  const list = Array.from({ length: 6 }, (_, i) => ({
    at: at(i), correct: 30 + i, total: 50, answered: 50, domains: { plan: [7, 14] }, missed: i === 5 ? [q, "GONE"] : ["GONE"], expiredAway: false,
  }));
  list[5].correct = 35; // exactly 70%
  app.run(`saved.exams = ${JSON.stringify(list)}`);
  const html = app.run("examHistoryPanel()");
  assert.match(html, /6 attempts · Best 70% · Latest 70%/);
  assert.equal(html.match(/class="rowcard"/g).length, 5, "newest 5");
  assert.ok(html.indexOf("2026-01-06") < html.indexOf("2026-01-05"), "newest first");
  assert.ok(!html.includes("2026-01-01"), "oldest not listed");
  assert.match(html, /Pass/);
  assert.match(html, /Below pass/);
  assert.match(html, /Plan and manage 50%/);
  assert.match(html, /Practise 1 missed/);
  assert.equal(html.match(/practise-missed/g).length, 1, "rows with no surviving id have no button");
  assert.match(html, /not a prediction/);
  assert.match(app.run("progressView()"), /Past attempts/);

  app.run("S.exam = { finished: false }");
  assert.doesNotMatch(app.run("examHistoryPanel()"), /practise-missed/, "no leaving a live exam from history");
});

test("review lists show full option text, and Not answered", () => {
  const app = load();
  const mk = (type, answer, picked) => `reviewDetails([{ q: { id: 'X', stem: 's', type: '${type}', options: ['alpha', 'beta <b>', 'gamma'], answer: ${answer}, explanation: 'e', source: '' }, picked: ${picked} }])`;
  const html = app.run(mk("single", "[1]", "[0]"));
  assert.match(html, /Your answer<\/strong><br>A\. alpha/);
  assert.match(html, /Correct<\/strong><br>B\. beta &lt;b&gt;/);
  assert.match(app.run(mk("single", "[1]", "[]")), /Not answered/);
  assert.match(app.run(mk("multi", "[0,2]", "[1,2]")), /B\. beta &lt;b&gt;<br>C\. gamma[\s\S]*A\. alpha<br>C\. gamma/);
});

test("the last question leads to the grid, which holds Finish exam", () => {
  const app = load();
  startExamWith(app);
  app.run("S.exam.idx = S.exam.queue.length - 1; S.exam.picks[S.exam.queue[S.exam.idx].id] = [0]");
  assert.match(app.run("examQuestion(S.exam)"), /Review and finish/);
  app.run("advanceExam()");
  assert.equal(app.run("S.exam.view"), "grid");
  assert.equal(app.run("S.exam.finished"), false);
  assert.equal(app.run("S.exam.recorded[S.exam.queue[S.exam.idx].id]"), 1, "the last answer is recorded");
  assert.equal(JSON.parse(app.store.get("ai103.exam.v1")).idx, 50);

  const grid = app.run("examGrid(S.exam)");
  assert.match(grid, /data-act="finish-exam"/);
  assert.match(grid, /50 unanswered · 0 flagged · unanswered questions count wrong/);
  assert.match(grid, /id="clock"/);
  assert.doesNotMatch(grid, /Time left/);
  app.run("S.exam.queue.forEach(q => { S.exam.picks[q.id] = [0]; })");
  assert.match(app.run("examGrid(S.exam)"), /0 unanswered · 0 flagged</);
});

test("exam keys only act on the question view", () => {
  const app = load();
  startExamWith(app);
  const key = (k, target = "null") => `(() => { let p = false; examKey({ key: ${JSON.stringify(k)}, target: ${target}, preventDefault() { p = true; } }); return p; })()`;
  const picks = () => app.run("Object.keys(S.exam.picks).length");

  app.run(key("1"));
  assert.equal(picks(), 1, "picks on the question view");

  const button = act => `{ tagName: 'BUTTON', dataset: { act: '${act}' } }`;
  assert.equal(app.run(key("Enter", button("grid"))), false, "other buttons keep their own Enter");
  assert.equal(app.run("S.exam.idx"), 0);
  assert.equal(app.run(key("Enter", button("pick"))), true, "a focused option still advances");
  assert.equal(app.run("S.exam.idx"), 1);

  app.run("S.exam.view = 'grid'");
  app.run(key("1"));
  app.run(key("f"));
  assert.equal(app.run(key("Enter", button("finish-exam"))), false, "Enter is left to the grid button");
  assert.equal(picks(), 1);
  assert.equal(app.run("Object.keys(S.exam.flags).length"), 0);

  app.run("finishExam()");
  const before = app.json("S.exam.picks");
  app.run(key("2"));
  assert.deepEqual(app.json("S.exam.picks"), before, "results cannot be changed by a key");
});

test("a recorded attempt survives sanitize and reload unchanged", () => {
  const app = load();
  startExamWith(app, { 0: "right", 1: "wrong" });
  app.run("finishExam()");
  const recorded = app.json("saved.exams");
  assert.deepEqual(app.json(`sanitizeExams(${JSON.stringify(recorded)})`), recorded);
  const reloaded = load({ "ai103.progress.v1": app.store.get("ai103.progress.v1") });
  assert.deepEqual(reloaded.json("saved.exams"), recorded);
});

test("the deadline finishes an exam once, in the app and on return", () => {
  const app = load();
  startExamWith(app);
  app.run("S.exam.endsAt = Date.now() - 1; tick()");
  assert.equal(app.run("S.exam.finished"), true);
  assert.equal(app.run("saved.exams.length"), 1);
  assert.equal(app.run("saved.exams[0].expiredAway"), false);

  const q = app.json("QUESTIONS.slice(0, 51).map(q => q.id)");
  const away = load({ "ai103.exam.v1": JSON.stringify({ v: 1, ids: q, picks: {}, flags: {}, idx: 0, recorded: {}, dwell: {}, endsAt: Date.now() - 1000 }) });
  assert.equal(away.run("S.exam.finished"), true);
  assert.equal(away.run("saved.exams[0].expiredAway"), true);
  assert.match(away.run("S.status"), /time expired while you were away/);
});

test("the real key handler routes exam, grid and practice keys", () => {
  const app = load();
  startExamWith(app);
  app.key("1");
  assert.equal(app.run("Object.keys(S.exam.picks).length"), 1);
  assert.equal(app.key("Enter"), true);
  assert.equal(app.run("S.exam.idx"), 1);

  app.run("S.exam.view = 'grid'");
  app.key("2");
  assert.equal(app.run("Object.keys(S.exam.picks).length"), 1, "digits ignored on the grid");
  app.key("Escape");
  assert.equal(app.run("S.exam.view"), "question", "Escape still leaves the grid");

  const practice = load();
  practice.run("S.mode = 'practice'; ensurePractice()");
  practice.key("1");
  assert.equal(practice.run("S.practice.picked.length"), 1);
  practice.key("Enter");
  assert.equal(practice.run("S.practice.submitted"), true);
  practice.key("2");
  assert.equal(practice.run("S.practice.picked.length"), 1, "digits ignored after submitting");
  practice.key("Enter");
  assert.equal(practice.run("S.practice.idx"), 1);
});

test("Enter on a link is left to the link", () => {
  const link = { tagName: "A", dataset: {} };
  const exam = load();
  startExamWith(exam);
  assert.equal(exam.key("Enter", link), false);
  assert.equal(exam.run("S.exam.idx"), 0, "the skip link does not advance the exam");

  const recall = load();
  recall.run("startRecall('all')");
  assert.equal(recall.key("Enter", link), false);
  assert.equal(recall.run("S.recall.revealed"), false, "the skip link does not reveal a card");
});
