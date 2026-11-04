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
  setAttribute() {}, removeAttribute() {}, addEventListener() {}, focus() {}, select() {},
  getBoundingClientRect: () => ({ top: 0, bottom: 0 }), scrollIntoView() {}, close() {}, showModal() {},
});

/* A fresh app per test. `store` seeds localStorage; `run` evaluates inside the app's scope. */
function load(store = {}) {
  const data = new Map(Object.entries(store));
  const els = new Map();
  const document = {
    documentElement: { dataset: {} },
    querySelector: sel => { if (!els.has(sel)) els.set(sel, stubEl()); return els.get(sel); },
    querySelectorAll: () => [],
    addEventListener() {},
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
    { v: 1, questions: {}, cases: {}, cards: { ${JSON.stringify(a)}: { box: 1, due: 10, attempts: 2, wrongs: 1, lastAnswered: 100 } } },
    { v: 1, questions: {}, cases: {}, cards: {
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
